"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Clock,
  Compass,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  Flame,
  Globe,
  Moon,
  NotebookPen,
  Pencil,
  RotateCcw,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Target,
  Users,
  X,
} from "lucide-react";

import {
  fetchAgents,
  fetchAuthConfig,
  fetchMe,
  fetchPerformance,
  fetchSignals,
  fetchWatchlist,
  updateMe,
} from "@/lib/api";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import {
  EMPTY_LLM_CREDS,
  LLM_CREDS_STORAGE_KEY,
  readLlmCreds,
  type LlmCreds,
} from "@/lib/llm-creds";
import { marketForTicker, useMarket, type MarketId } from "@/lib/market-context";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  applyTheme,
  getServerThemeSnapshot,
  getThemeSnapshot,
  subscribeTheme,
} from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { Signal, UserUpdateRequest, WatchlistItem } from "@/types/api";
import { DisciplineHeatmapCard } from "@/components/DisciplineHeatmapCard";
import { PersonalRiskDefaultsCard } from "@/components/PersonalRiskDefaultsCard";
import { Pill } from "@/components/primitives";
import { ProfileNotebookCard } from "@/components/ProfileNotebookCard";
import { TradeJournalPanel } from "@/components/TradeJournalPanel";
import { WeeklyReviewPacketCard } from "@/components/WeeklyReviewPacketCard";
import { WorkspaceBackupCard } from "@/components/WorkspaceBackupCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const TICKER_SHORT_LABELS: Record<string, string> = {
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

const TRADE_SIZER_STORAGE_KEY = "marketpulse-trade-sizer";
const TRADE_SIZER_EVENT = "marketpulse-trade-sizer-change";
const OVERNIGHT_HEAT_RISK_STORAGE_KEY = "mp_watchlist_risk_per_trade_pct_v1";
const OVERNIGHT_HEAT_RISK_EVENT = "mp-watchlist-heat-risk-change";
const SLEEP_WELL_CEILING_PCT = 5;

type TradeRiskPct = 0.5 | 1 | 2;

interface TradeSizerPrefs {
  accountUsd: number;
  accountHkd: number;
  riskPct: TradeRiskPct;
}

const DEFAULT_TRADE_SIZER: TradeSizerPrefs = {
  accountUsd: 25_000,
  accountHkd: 250_000,
  riskPct: 1,
};

const DEFAULT_TRADE_SIZER_JSON = JSON.stringify(DEFAULT_TRADE_SIZER);
const DEFAULT_TRADE_SIZER_BY_RISK: Record<TradeRiskPct, string> = {
  0.5: JSON.stringify({ ...DEFAULT_TRADE_SIZER, riskPct: 0.5 }),
  1: DEFAULT_TRADE_SIZER_JSON,
  2: JSON.stringify({ ...DEFAULT_TRADE_SIZER, riskPct: 2 }),
};
let memoryTradeSizerJson: string = DEFAULT_TRADE_SIZER_JSON;

const US_ACCOUNT_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "$10k", value: 10_000 },
  { label: "$25k", value: 25_000 },
  { label: "$50k", value: 50_000 },
  { label: "$100k", value: 100_000 },
];

const HK_ACCOUNT_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "HK$100k", value: 100_000 },
  { label: "HK$250k", value: 250_000 },
  { label: "HK$500k", value: 500_000 },
  { label: "HK$1M", value: 1_000_000 },
];

const RISK_PCT_OPTIONS: ReadonlyArray<{
  value: TradeRiskPct;
  label: string;
  tag: string;
}> = [
  { value: 0.5, label: "0.5%", tag: "Conservative" },
  { value: 1, label: "1.0%", tag: "Standard" },
  { value: 2, label: "2.0%", tag: "Active" },
];

const COMMUTE_ROUTINE_STORAGE_KEY = "marketpulse-commute-routine";
const COMMUTE_ROUTINE_EVENT = "marketpulse-commute-routine-change";

interface CommuteRoutineState {
  post_us_close: boolean;
  hkex_lunch: boolean;
  pre_us_open: boolean;
}

const DEFAULT_COMMUTE_ROUTINE: CommuteRoutineState = {
  post_us_close: true,
  hkex_lunch: true,
  pre_us_open: false,
};

const DEFAULT_COMMUTE_ROUTINE_JSON = JSON.stringify(DEFAULT_COMMUTE_ROUTINE);
let memoryRoutineJson: string = DEFAULT_COMMUTE_ROUTINE_JSON;

interface CommuteRoutinePreset {
  key: keyof CommuteRoutineState;
  shortTime: string;
  label: string;
  description: string;
}

const COMMUTE_ROUTINE_PRESETS: readonly CommuteRoutinePreset[] = [
  {
    key: "post_us_close",
    shortTime: "08:15 HKT",
    label: "08:15 HKT · Post-US Close Brief",
    description: "Overnight US moves on morning commute.",
  },
  {
    key: "hkex_lunch",
    shortTime: "12:15 HKT",
    label: "12:15 HKT · HKEX Lunch Check",
    description: "Morning HKEX setups at midday break.",
  },
  {
    key: "pre_us_open",
    shortTime: "21:00 HKT",
    label: "21:00 HKT · Pre-US Open Plan",
    description: "Alerts and limits before US open.",
  },
] as const;

type ProfileWorkspaceTab = "defaults" | "journal" | "notes";

const PROFILE_WORKSPACE_TABS: ReadonlyArray<{
  id: ProfileWorkspaceTab;
  label: string;
  testId: string;
}> = [
  {
    id: "defaults",
    label: "Defaults & Risk",
    testId: "profile-tab-defaults",
  },
  {
    id: "journal",
    label: "Journal & Streaks",
    testId: "profile-tab-journal",
  },
  {
    id: "notes",
    label: "Notes & Backup",
    testId: "profile-tab-notes",
  },
] as const;

function resolveProfileTabFromHash(
  hash: string | null | undefined,
): ProfileWorkspaceTab | null {
  const clean = (hash ?? "").trim().replace(/^#/, "").toLowerCase();
  if (!clean) return null;
  if (
    clean === "discipline-heatmap" ||
    clean === "weekly-review" ||
    clean === "weekly-review-packet" ||
    clean === "trade-journal"
  ) {
    return "journal";
  }
  if (
    clean === "pinned-ideas" ||
    clean === "saved-watchlist" ||
    clean === "private-notebook" ||
    clean === "workspace-backup"
  ) {
    return "notes";
  }
  if (
    clean === "risk-defaults" ||
    clean === "commuter-defaults" ||
    clean === "workspace-preferences"
  ) {
    return "defaults";
  }
  return null;
}

let locationHashChangeSeq = 0;

function subscribeLocationHash(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleChange = () => {
    locationHashChangeSeq += 1;
    onStoreChange();
  };
  window.addEventListener("hashchange", handleChange);
  window.addEventListener("popstate", handleChange);
  return () => {
    window.removeEventListener("hashchange", handleChange);
    window.removeEventListener("popstate", handleChange);
  };
}

function getLocationHashSnapshot(): string {
  if (typeof window === "undefined") return "";
  return `${locationHashChangeSeq}|${window.location.hash ?? ""}`;
}

function getLocationHashServerSnapshot(): string {
  return "";
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isValidRiskPct(value: unknown): value is TradeRiskPct {
  return value === 0.5 || value === 1 || value === 2;
}

function fmtCash(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const abs = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  return `${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function subscribeTradeSizer(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === TRADE_SIZER_STORAGE_KEY ||
      event.key === OVERNIGHT_HEAT_RISK_STORAGE_KEY
    ) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(TRADE_SIZER_EVENT, handleCustom);
  window.addEventListener(OVERNIGHT_HEAT_RISK_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(TRADE_SIZER_EVENT, handleCustom);
    window.removeEventListener(OVERNIGHT_HEAT_RISK_EVENT, handleCustom);
  };
}

function getTradeSizerSnapshot(): string {
  if (typeof window === "undefined") return DEFAULT_TRADE_SIZER_JSON;
  try {
    const raw = window.localStorage.getItem(TRADE_SIZER_STORAGE_KEY);
    if (raw != null) return raw;
    const heatRaw = window.localStorage.getItem(OVERNIGHT_HEAT_RISK_STORAGE_KEY);
    if (heatRaw != null) {
      const parsedHeat = Number(heatRaw.trim());
      if (isValidRiskPct(parsedHeat)) {
        return DEFAULT_TRADE_SIZER_BY_RISK[parsedHeat];
      }
    }
    return DEFAULT_TRADE_SIZER_JSON;
  } catch {
    return memoryTradeSizerJson;
  }
}

function getServerTradeSizerSnapshot(): string {
  return DEFAULT_TRADE_SIZER_JSON;
}

function parseTradeSizer(raw: string): TradeSizerPrefs {
  try {
    const parsed = JSON.parse(raw) as Partial<TradeSizerPrefs> & {
      accountSize?: number;
    };
    return {
      accountUsd: isPositiveFinite(parsed.accountUsd)
        ? parsed.accountUsd
        : isPositiveFinite(parsed.accountSize)
          ? parsed.accountSize
          : DEFAULT_TRADE_SIZER.accountUsd,
      accountHkd: isPositiveFinite(parsed.accountHkd)
        ? parsed.accountHkd
        : DEFAULT_TRADE_SIZER.accountHkd,
      riskPct: isValidRiskPct(parsed.riskPct)
        ? parsed.riskPct
        : DEFAULT_TRADE_SIZER.riskPct,
    };
  } catch {
    return { ...DEFAULT_TRADE_SIZER };
  }
}

function writeTradeSizerPrefs(
  patch: Partial<TradeSizerPrefs>,
  syncOvernightHeatRisk: boolean,
): void {
  const current = parseTradeSizer(getTradeSizerSnapshot());
  const next: TradeSizerPrefs = {
    accountUsd: isPositiveFinite(patch.accountUsd)
      ? patch.accountUsd
      : current.accountUsd,
    accountHkd: isPositiveFinite(patch.accountHkd)
      ? patch.accountHkd
      : current.accountHkd,
    riskPct: isValidRiskPct(patch.riskPct) ? patch.riskPct : current.riskPct,
  };
  const serialized = JSON.stringify(next);
  memoryTradeSizerJson = serialized;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TRADE_SIZER_STORAGE_KEY, serialized);
    if (syncOvernightHeatRisk) {
      window.localStorage.setItem(
        OVERNIGHT_HEAT_RISK_STORAGE_KEY,
        String(next.riskPct),
      );
    }
  } catch {
    /* ignore storage quota / private browsing failures */
  }
  window.dispatchEvent(new Event(TRADE_SIZER_EVENT));
  if (syncOvernightHeatRisk) {
    window.dispatchEvent(new Event(OVERNIGHT_HEAT_RISK_EVENT));
  }
}

function subscribeCommuteRoutine(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === COMMUTE_ROUTINE_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(COMMUTE_ROUTINE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(COMMUTE_ROUTINE_EVENT, handleCustom);
  };
}

function getCommuteRoutineSnapshot(): string {
  if (typeof window === "undefined") return DEFAULT_COMMUTE_ROUTINE_JSON;
  try {
    return (
      window.localStorage.getItem(COMMUTE_ROUTINE_STORAGE_KEY) ??
      DEFAULT_COMMUTE_ROUTINE_JSON
    );
  } catch {
    return memoryRoutineJson;
  }
}

function getServerCommuteRoutineSnapshot(): string {
  return DEFAULT_COMMUTE_ROUTINE_JSON;
}

function parseCommuteRoutine(raw: string): CommuteRoutineState {
  try {
    const parsed = JSON.parse(raw) as Partial<CommuteRoutineState>;
    return {
      post_us_close:
        typeof parsed.post_us_close === "boolean"
          ? parsed.post_us_close
          : DEFAULT_COMMUTE_ROUTINE.post_us_close,
      hkex_lunch:
        typeof parsed.hkex_lunch === "boolean"
          ? parsed.hkex_lunch
          : DEFAULT_COMMUTE_ROUTINE.hkex_lunch,
      pre_us_open:
        typeof parsed.pre_us_open === "boolean"
          ? parsed.pre_us_open
          : DEFAULT_COMMUTE_ROUTINE.pre_us_open,
    };
  } catch {
    return { ...DEFAULT_COMMUTE_ROUTINE };
  }
}

function writeCommuteRoutine(next: CommuteRoutineState): void {
  const serialized = JSON.stringify(next);
  memoryRoutineJson = serialized;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COMMUTE_ROUTINE_STORAGE_KEY, serialized);
  } catch {
    /* ignore storage quota / private browsing failures */
  }
  window.dispatchEvent(new Event(COMMUTE_ROUTINE_EVENT));
}

function subscribeLlmCreds(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === LLM_CREDS_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function getLlmCredsSnapshot(): string {
  if (typeof window === "undefined") return "";
  const creds = readLlmCreds();
  if (!creds.apiKey.trim() && !creds.baseUrl.trim() && !creds.model.trim()) {
    return "";
  }
  return JSON.stringify(creds);
}

function getServerLlmCredsSnapshot(): string {
  return "";
}

function formatHost(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) return "Custom API";
  try {
    const parsed = new URL(trimmed);
    return parsed.host || trimmed;
  } catch {
    return trimmed;
  }
}

function buildMonogram(username: string | null | undefined, email: string): string {
  const name = (username ?? "").trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  const local = email.split("@")[0]?.trim() ?? "";
  return (local.slice(0, 2) || "MP").toUpperCase();
}

function formatMemberSince(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function resolveRoleLabel(role: string | null | undefined): string {
  const normalized = (role ?? "").trim().toLowerCase();
  if (normalized === "admin") return "Admin";
  if (!normalized || normalized === "user") return "Researcher";
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function buildAccountPosture(profile: {
  status?: string | null;
  role?: string | null;
  saved_sectors?: string[] | null;
}): {
  status: string;
  role: string;
  sectorCount: number;
  label: string;
} {
  const normStatus = (profile.status ?? "active").trim().toLowerCase() || "active";
  const statusLabel =
    normStatus === "suspended"
      ? "Suspended"
      : normStatus === "active"
        ? "Active"
        : normStatus.charAt(0).toUpperCase() + normStatus.slice(1);

  const normRole = (profile.role ?? "user").trim().toLowerCase() || "user";
  const postureRole =
    normRole === "admin"
      ? "Admin"
      : normRole === "user"
        ? "Member"
        : normRole.charAt(0).toUpperCase() + normRole.slice(1);

  const uniqueSectors = new Set(
    (Array.isArray(profile.saved_sectors) ? profile.saved_sectors : [])
      .filter((sector): sector is string => typeof sector === "string")
      .map((sector) => sector.trim())
      .filter(Boolean),
  );
  const sectorCount = uniqueSectors.size;

  const parts = [statusLabel, postureRole];
  if (sectorCount > 0) {
    parts.push(`${sectorCount} ${sectorCount === 1 ? "sector" : "sectors"}`);
  }

  return {
    status: normStatus,
    role: normRole,
    sectorCount,
    label: parts.join(" · "),
  };
}

function resolveAuthLabel(
  email: string,
  devLoginAvailable?: boolean,
): "Local Dev" | "Cloudflare Access" {
  const normalized = email.trim().toLowerCase();
  if (
    devLoginAvailable === true ||
    normalized === "test@example.com" ||
    normalized.endsWith("@local") ||
    normalized.endsWith("@localhost")
  ) {
    return "Local Dev";
  }
  return "Cloudflare Access";
}

function signalDotClass(signal: Signal | undefined): string {
  if (signal === "BULLISH") return "bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-900";
  if (signal === "BEARISH") return "bg-rose-500 ring-2 ring-rose-200 dark:ring-rose-900";
  if (signal === "NEUTRAL") return "bg-amber-500 ring-2 ring-amber-200 dark:ring-amber-900";
  return "bg-slate-400 dark:bg-slate-500";
}

function escapeMarkdownTableCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function copyWithFocusedTextareaFallback(text: string): boolean {
  if (typeof document === "undefined" || !text) return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function"
      ? document.execCommand("copy")
      : false;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

interface WorkspaceProfileMarkdownInput {
  market: MarketId;
  tradeSizer: TradeSizerPrefs;
  byoActive: boolean;
  savedCreds: LlmCreds;
  commuteRoutine: CommuteRoutineState;
  watchlist: readonly WatchlistItem[];
  latestSignalByTicker: ReadonlyMap<
    string,
    { signal: Signal; conviction: number | null }
  >;
  hideAmounts?: boolean;
  now?: Date;
}

function buildWorkspaceProfileMarkdown({
  market,
  tradeSizer,
  byoActive,
  savedCreds,
  commuteRoutine,
  watchlist,
  latestSignalByTicker,
  hideAmounts = false,
  now,
}: WorkspaceProfileMarkdownInput): string {
  const dateStamp = (now ?? new Date()).toISOString().slice(0, 10);
  const defaultMarketLabel = market === "hk" ? "HK · HKEX" : "US · USD";
  const accountBudgetLabel = hideAmounts
    ? "•••• (US) · •••• (HKEX)"
    : `${fmtCash(tradeSizer.accountUsd, "$")} (US) · ${fmtCash(tradeSizer.accountHkd, "HK$")} (HKEX)`;

  const riskOption = RISK_PCT_OPTIONS.find(
    (opt) => opt.value === tradeSizer.riskPct,
  );
  const riskPctLabel = riskOption?.label ?? `${tradeSizer.riskPct.toFixed(1)}%`;
  const usMaxRisk = tradeSizer.accountUsd * (tradeSizer.riskPct / 100);
  const hkMaxRisk = tradeSizer.accountHkd * (tradeSizer.riskPct / 100);
  const riskPerTradeLabel = hideAmounts
    ? `${riskPctLabel} (${riskOption ? `${riskOption.tag} · ` : ""}•••• US / •••• HKEX max)`
    : `${riskPctLabel} (${riskOption ? `${riskOption.tag} · ` : ""}${fmtCash(usMaxRisk, "$")} US / ${fmtCash(hkMaxRisk, "HK$")} HKEX max)`;

  let modelRoutingLabel = "Platform Default";
  if (byoActive) {
    const host = formatHost(savedCreds.baseUrl);
    const model = savedCreds.model.trim();
    modelRoutingLabel = model ? `BYO (${host} · ${model})` : `BYO (${host})`;
  }

  const activeRoutineWindows = COMMUTE_ROUTINE_PRESETS.filter(
    (preset) => commuteRoutine[preset.key],
  ).map((preset) => preset.shortTime);
  const commuteRoutineLabel =
    activeRoutineWindows.length > 0
      ? activeRoutineWindows.join(" · ")
      : "None enabled";

  let watchlistLabel = "0 saved";
  if (watchlist.length > 0) {
    const formattedTickers = watchlist.map((item) => {
      const symbol = item.ticker.trim().toUpperCase();
      const latest = latestSignalByTicker.get(symbol);
      if (!latest) return symbol;
      return latest.conviction != null
        ? `${symbol} (${latest.signal} ${Math.round(latest.conviction)}/5)`
        : `${symbol} (${latest.signal})`;
    });
    watchlistLabel = `${watchlist.length} saved — ${formattedTickers.join(", ")}`;
  }

  const rows: ReadonlyArray<[string, string]> = [
    ["Default Market", defaultMarketLabel],
    ["Account Sizing Budget", accountBudgetLabel],
    ["Risk Per Trade", riskPerTradeLabel],
    ["Model Routing", modelRoutingLabel],
    ["Active Commute Routine", commuteRoutineLabel],
    ["Watchlist Tickers", watchlistLabel],
  ];

  const lines = [
    `# MarketPulse Workspace Profile & Routine (${dateStamp})`,
    "",
    "| Setting | Value |",
    "| --- | --- |",
    ...rows.map(
      ([setting, value]) =>
        `| ${escapeMarkdownTableCell(setting)} | ${escapeMarkdownTableCell(value)} |`,
    ),
    "",
    "> Generated by MarketPulse · Personal Workspace Configuration.",
  ];

  return lines.join("\n");
}

export default function ProfilePage() {
  const qc = useQueryClient();
  const { market, setMarket } = useMarket();
  const magneticIdentityProps = useMagneticPointerProps<HTMLElement>();
  const magneticKpiProps = useMagneticPointerProps<HTMLAnchorElement>();

  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  const rawCreds = useSyncExternalStore(
    subscribeLlmCreds,
    getLlmCredsSnapshot,
    getServerLlmCredsSnapshot,
  );

  const rawTradeSizer = useSyncExternalStore(
    subscribeTradeSizer,
    getTradeSizerSnapshot,
    getServerTradeSizerSnapshot,
  );

  const tradeSizer = useMemo<TradeSizerPrefs>(
    () => parseTradeSizer(rawTradeSizer),
    [rawTradeSizer],
  );

  const rawRoutine = useSyncExternalStore(
    subscribeCommuteRoutine,
    getCommuteRoutineSnapshot,
    getServerCommuteRoutineSnapshot,
  );

  const commuteRoutine = useMemo<CommuteRoutineState>(
    () => parseCommuteRoutine(rawRoutine),
    [rawRoutine],
  );

  const locationHashSnapshot = useSyncExternalStore(
    subscribeLocationHash,
    getLocationHashSnapshot,
    getLocationHashServerSnapshot,
  );

  const rawLocationHash = useMemo(() => {
    const sep = locationHashSnapshot.indexOf("|");
    return sep >= 0 ? locationHashSnapshot.slice(sep + 1) : locationHashSnapshot;
  }, [locationHashSnapshot]);

  const [manualTabSelection, setManualTabSelection] = useState<{
    tab: ProfileWorkspaceTab;
    snapshotAtSelection: string;
  } | null>(null);

  const hashRequestedTab = resolveProfileTabFromHash(rawLocationHash);
  const activeTab: ProfileWorkspaceTab =
    manualTabSelection &&
    manualTabSelection.snapshotAtSelection === locationHashSnapshot
      ? manualTabSelection.tab
      : (hashRequestedTab ?? manualTabSelection?.tab ?? "defaults");

  const tabButtonRefs = useRef<
    Record<ProfileWorkspaceTab, HTMLButtonElement | null>
  >({
    defaults: null,
    journal: null,
    notes: null,
  });

  const { reviewedTickers, clearReviewed } = useCommuteReviewed();
  const reviewedCount = reviewedTickers.size;
  const reviewedPreviewList = useMemo(() => {
    const items = Array.from(reviewedTickers);
    if (items.length <= 4) return items.join(", ");
    return `${items.slice(0, 4).join(", ")} +${items.length - 4} more`;
  }, [reviewedTickers]);

  const savedCreds = useMemo<LlmCreds>(() => {
    if (!rawCreds) return EMPTY_LLM_CREDS;
    try {
      const parsed = JSON.parse(rawCreds) as Partial<LlmCreds>;
      return {
        apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
        baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : "",
        model: typeof parsed.model === "string" ? parsed.model : "",
      };
    } catch {
      return readLlmCreds();
    }
  }, [rawCreds]);

  const byoActive = Boolean(
    savedCreds.apiKey.trim() || savedCreds.baseUrl.trim() || savedCreds.model.trim(),
  );

  const {
    data: profile,
    isLoading,
    isError,
  } = useQuery({ queryKey: ["me"], queryFn: fetchMe, staleTime: 60_000 });

  const authConfigQuery = useQuery({
    queryKey: ["auth-config"],
    queryFn: fetchAuthConfig,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const watchlistQuery = useQuery({
    queryKey: ["watchlist"],
    queryFn: fetchWatchlist,
    staleTime: 30_000,
    retry: false,
  });

  const agentsQuery = useQuery({
    queryKey: ["agents"],
    queryFn: fetchAgents,
    staleTime: 60_000,
    retry: false,
  });

  const perfQuery = useQuery({
    queryKey: ["performance", "profile-5d"],
    queryFn: () => fetchPerformance({ horizon: "5" }),
    staleTime: 60_000,
    retry: false,
  });

  const recentSignalsQuery = useQuery({
    queryKey: ["signals", "profile-watchlist-dots"],
    queryFn: () => fetchSignals({ page: 1, page_size: 40 }),
    staleTime: 60_000,
    retry: false,
  });

  const [username, setUsername] = useState<string>("");
  const [usernameEditing, setUsernameEditing] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hideAmounts, setHideAmounts] = useState(false);
  const [copiedProfile, setCopiedProfile] = useState(false);
  const copyProfileTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyProfileTimerRef.current !== null) {
        window.clearTimeout(copyProfileTimerRef.current);
        copyProfileTimerRef.current = null;
      }
    };
  }, []);

  const isProfileReady = !isLoading && !isError && Boolean(profile);

  useEffect(() => {
    if (!isProfileReady || typeof document === "undefined") return;
    const targetId = rawLocationHash.trim().replace(/^#/, "");
    if (!targetId) return;
    const resolvedId =
      targetId.toLowerCase() === "weekly-review"
        ? "weekly-review-packet"
        : targetId;
    const targetEl = document.getElementById(resolvedId);
    if (targetEl && typeof targetEl.scrollIntoView === "function") {
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [isProfileReady, rawLocationHash, activeTab]);

  const mutation = useMutation({
    mutationFn: (body: UserUpdateRequest) => updateMe(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["users", "me"] });
      setUsernameEditing(false);
      setSaveError(null);
    },
    onError: (err: Error) => {
      setSaveError(err.message || "Could not update display name.");
    },
  });

  const latestSignalByTicker = useMemo(() => {
    const map = new Map<string, { signal: Signal; conviction: number | null }>();
    for (const card of recentSignalsQuery.data?.items ?? []) {
      const key = card.ticker.trim().toUpperCase();
      if (!key || map.has(key)) continue;
      map.set(key, {
        signal: card.signal,
        conviction:
          card.conviction_stated !== false &&
          typeof card.conviction === "number" &&
          Number.isFinite(card.conviction)
            ? card.conviction
            : null,
      });
    }
    return map;
  }, [recentSignalsQuery.data?.items]);

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-4xl min-w-0 space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-9 w-64 max-w-full" />
        </div>
        <Skeleton className="h-40 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-52 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <div className="mx-auto w-full max-w-4xl min-w-0">
        <section className="rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-6 shadow-[var(--al-shadow-premium)]">
          <p className="text-sm font-medium text-destructive" role="alert">
            Failed to load profile. Make sure you are authenticated.
          </p>
        </section>
      </div>
    );
  }

  const watchlist = watchlistQuery.data ?? [];
  const agents = agentsQuery.data ?? [];
  const customAgentCount = agents.filter((agent) => !agent.is_builtin).length;
  const builtinAgentCount = agents.length - customAgentCount;

  const perf = perfQuery.data;
  const hitRate = perf?.directional_hit_rate ?? perf?.hit_rate ?? null;
  const scoredCalls = perf?.counts?.scored ?? 0;
  const hitRateDisplay =
    perfQuery.isLoading || hitRate == null || Number.isNaN(hitRate)
      ? "—"
      : `${(hitRate * 100).toFixed(1)}%`;

  const monogram = buildMonogram(profile.username, profile.email);
  const roleLabel = resolveRoleLabel(profile.role);
  const accountPosture = buildAccountPosture(profile);
  const authLabel = resolveAuthLabel(
    profile.email,
    authConfigQuery.data?.dev_login_available,
  );
  const memberSince = formatMemberSince(profile.created_at);
  const hasUsername = Boolean(profile.username?.trim());

  const usMaxRisk = tradeSizer.accountUsd * (tradeSizer.riskPct / 100);
  const hkMaxRisk = tradeSizer.accountHkd * (tradeSizer.riskPct / 100);
  const maxConcurrentTrades = Math.max(
    1,
    Math.floor(SLEEP_WELL_CEILING_PCT / tradeSizer.riskPct),
  );
  const isCustomUsAccount = !US_ACCOUNT_PRESETS.some(
    (preset) => preset.value === tradeSizer.accountUsd,
  );
  const isCustomHkAccount = !HK_ACCOUNT_PRESETS.some(
    (preset) => preset.value === tradeSizer.accountHkd,
  );
  const enabledRoutineCount = COMMUTE_ROUTINE_PRESETS.reduce(
    (count, preset) => count + (commuteRoutine[preset.key] ? 1 : 0),
    0,
  );

  function handleToggleRoutineWindow(key: keyof CommuteRoutineState) {
    const current = parseCommuteRoutine(getCommuteRoutineSnapshot());
    writeCommuteRoutine({
      ...current,
      [key]: !current[key],
    });
  }

  function startEditingName() {
    setUsername(profile?.username ?? "");
    setSaveError(null);
    setUsernameEditing(true);
  }

  function cancelEditingName() {
    setUsernameEditing(false);
    setSaveError(null);
  }

  function handleUsernameSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) {
      setSaveError("Display name cannot be empty.");
      return;
    }
    setSaveError(null);
    mutation.mutate({ username: trimmed });
  }

  function handleToggleHideAmounts() {
    setHideAmounts((prev) => !prev);
    playDeskSound("tick");
  }

  function handleSelectWorkspaceTab(tab: ProfileWorkspaceTab) {
    if (tab === activeTab) return;
    setManualTabSelection({
      tab,
      snapshotAtSelection: locationHashSnapshot,
    });
    playDeskSound("tick");
  }

  function handleWorkspaceTabKeyDown(
    event: React.KeyboardEvent<HTMLDivElement>,
  ) {
    const currentIdx = PROFILE_WORKSPACE_TABS.findIndex(
      (tab) => tab.id === activeTab,
    );
    if (currentIdx === -1) return;

    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % PROFILE_WORKSPACE_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx =
        (currentIdx - 1 + PROFILE_WORKSPACE_TABS.length) %
        PROFILE_WORKSPACE_TABS.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = PROFILE_WORKSPACE_TABS.length - 1;
    }

    if (nextIdx === null) return;
    event.preventDefault();
    const nextTab = PROFILE_WORKSPACE_TABS[nextIdx];
    handleSelectWorkspaceTab(nextTab.id);
    tabButtonRefs.current[nextTab.id]?.focus();
  }

  async function handleCopyProfile() {
    const markdown = buildWorkspaceProfileMarkdown({
      market,
      tradeSizer,
      byoActive,
      savedCreds,
      commuteRoutine,
      watchlist,
      latestSignalByTicker,
      hideAmounts,
    });
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!mountedRef.current) return;
    setCopiedProfile(true);
    if (copyProfileTimerRef.current !== null) {
      window.clearTimeout(copyProfileTimerRef.current);
    }
    copyProfileTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedProfile(false);
      }
      copyProfileTimerRef.current = null;
    }, 2000);
  }

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 space-y-6">
      <header className="space-y-1">
        <div className="al-eyebrow">Researcher workspace</div>
        <h1 className="text-2xl sm:text-3xl">Profile &amp; Workspace Hub</h1>
        <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
          Identity, risk defaults, journal, and workspace backup.
        </p>
      </header>

      {/* 1. Identity Hero Card */}
      <section
        aria-label="Researcher identity"
        {...magneticIdentityProps}
        className="al-magnetic-card relative min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
      >
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{
            background: "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
          }}
        />

        <div className="flex min-w-0 max-w-full flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 max-w-full flex-1 items-start gap-4">
            <div
              aria-hidden
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl text-base font-extrabold tracking-tight shadow-[var(--al-shadow-gold)]"
              style={{
                background:
                  "linear-gradient(135deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
                color: "var(--al-gold-on)",
              }}
            >
              {monogram}
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="al-eyebrow">Display name</span>
                <Pill variant={profile.role === "admin" ? "gold" : "gray"} className="normal-case">
                  {roleLabel}
                </Pill>
                <Pill
                  variant={authLabel === "Local Dev" ? "amber" : "green"}
                  className="normal-case"
                >
                  <ShieldCheck className="size-3 shrink-0" aria-hidden />
                  {authLabel}
                </Pill>
                <span
                  data-testid="profile-account-posture-pill"
                  data-status={accountPosture.status}
                  data-role={accountPosture.role}
                  data-sector-count={accountPosture.sectorCount}
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
                >
                  {accountPosture.label}
                </span>
              </div>

              {usernameEditing ? (
                <form
                  onSubmit={handleUsernameSubmit}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    autoFocus
                    type="text"
                    aria-label="Display name"
                    value={username}
                    maxLength={64}
                    onChange={(e) => setUsername(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        cancelEditingName();
                      }
                    }}
                    placeholder="Enter display name…"
                    className={cn(
                      "h-9 min-w-0 flex-1 basis-48 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 text-sm",
                      "text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
                      "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]",
                    )}
                  />
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={mutation.isPending}
                      className="al-gold-gradient rounded-full border-0 px-3.5 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)]"
                    >
                      <Check data-icon="inline-start" className="size-3.5" aria-hidden />
                      {mutation.isPending ? "Saving…" : "Save"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={cancelEditingName}
                      disabled={mutation.isPending}
                      className="rounded-full px-3"
                    >
                      <X data-icon="inline-start" className="size-3.5" aria-hidden />
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <div
                  data-testid="profile-display-name-row"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2"
                >
                  <h2
                    className={cn(
                      "text-xl leading-snug text-[var(--al-on-surface)]",
                      hasUsername
                        ? "min-w-0 truncate font-bold tracking-tight"
                        : "shrink-0 pr-1.5 font-normal italic tracking-normal",
                    )}
                  >
                    {hasUsername ? (
                      profile.username
                    ) : (
                      <span
                        className="inline-block pr-0.5 font-normal italic"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Not set
                      </span>
                    )}
                  </h2>
                  {hasUsername ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={startEditingName}
                      className="h-7 shrink-0 whitespace-nowrap rounded-full px-3 text-xs"
                    >
                      <Pencil data-icon="inline-start" className="size-3" aria-hidden />
                      Edit
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={startEditingName}
                      aria-label="Add display name (edit)"
                      className="h-7 shrink-0 whitespace-nowrap rounded-full border-[var(--al-gold)] bg-[#fef9eb] px-3 text-xs font-medium text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[var(--al-gold-container)]"
                    >
                      <Pencil
                        data-icon="inline-start"
                        className="size-3"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                      Add display name
                    </Button>
                  )}
                </div>
              )}

              {saveError ? (
                <p className="text-xs font-medium text-destructive" role="alert">
                  {saveError}
                </p>
              ) : null}

              <div
                className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                <span className="min-w-0 break-all font-medium text-[var(--al-on-surface)]">
                  {profile.email}
                </span>
                <span aria-hidden className="hidden sm:inline">
                  ·
                </span>
                <span>
                  Member since{" "}
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    {memberSince}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              data-testid="profile-copy-summary-btn"
              onClick={() => void handleCopyProfile()}
              title="Copy workspace profile, risk defaults, routine, and watchlist as Markdown"
              className={cn(
                "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                copiedProfile &&
                  "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
              )}
              style={
                copiedProfile
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                    }
                  : undefined
              }
            >
              {copiedProfile ? (
                <span>✓ Copied profile</span>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Profile</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* 2. Live Workspace Snapshot Row */}
      <section aria-label="Workspace snapshot" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link
          href="/list"
          {...magneticKpiProps}
          className="al-magnetic-card al-card-interactive group flex min-w-0 flex-col justify-between gap-2 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="al-eyebrow">Saved Watchlist</span>
            <span className="inline-flex items-center gap-1" style={{ color: "var(--al-gold)" }}>
              <Bookmark className="size-4 shrink-0" aria-hidden />
              <ArrowUpRight
                className="size-3.5 shrink-0 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                aria-hidden
              />
            </span>
          </div>
          <div
            className="font-heading text-2xl font-extrabold tracking-tight tabular-nums"
            style={{ color: "var(--al-on-surface)" }}
          >
            {watchlistQuery.isLoading ? "—" : watchlist.length}
          </div>
          <div className="truncate text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            {watchlistQuery.isLoading
              ? "Loading…"
              : watchlist.length === 1
                ? "1 pinned · Open list"
                : `${watchlist.length} pinned · Open list`}
          </div>
        </Link>

        <Link
          href="/agents"
          {...magneticKpiProps}
          className="al-magnetic-card al-card-interactive group flex min-w-0 flex-col justify-between gap-2 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="al-eyebrow">Specialist Desks</span>
            <span className="inline-flex items-center gap-1" style={{ color: "var(--al-gold)" }}>
              <Users className="size-4 shrink-0" aria-hidden />
              <ArrowUpRight
                className="size-3.5 shrink-0 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                aria-hidden
              />
            </span>
          </div>
          <div
            className="font-heading text-2xl font-extrabold tracking-tight tabular-nums"
            style={{ color: "var(--al-on-surface)" }}
          >
            {agentsQuery.isLoading ? "—" : agents.length}
          </div>
          <div className="truncate text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            {agentsQuery.isLoading
              ? "Loading…"
              : customAgentCount > 0
                ? `${builtinAgentCount} core · ${customAgentCount} custom`
                : `${agents.length} active desks`}
          </div>
        </Link>

        <Link
          href="/performance"
          {...magneticKpiProps}
          className="al-magnetic-card al-card-interactive group flex min-w-0 flex-col justify-between gap-2 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="al-eyebrow">5d Track Record</span>
            <span className="inline-flex items-center gap-1" style={{ color: "var(--al-gold)" }}>
              <Target className="size-4 shrink-0" aria-hidden />
              <ArrowUpRight
                className="size-3.5 shrink-0 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                aria-hidden
              />
            </span>
          </div>
          <div
            className="font-heading text-2xl font-extrabold tracking-tight tabular-nums"
            style={{ color: "var(--al-on-surface)" }}
          >
            {hitRateDisplay}
          </div>
          <div className="truncate text-xs tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
            {perfQuery.isLoading
              ? "Loading…"
              : scoredCalls > 0
                ? `${scoredCalls} scored ${scoredCalls === 1 ? "call" : "calls"}`
                : "No scored calls yet"}
          </div>
        </Link>
      </section>

      {/* 3-Tab Profile Workspace Hub Navigation */}
      <div
        data-testid="profile-workspace-tabs"
        role="tablist"
        aria-label="Profile workspace sections"
        onKeyDown={handleWorkspaceTabKeyDown}
        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-1.5 shadow-[var(--al-shadow-premium)]"
      >
        {PROFILE_WORKSPACE_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabButtonRefs.current[tab.id] = node;
              }}
              id={`profile-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`profile-tabpanel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              data-testid={tab.testId}
              data-active={active ? "true" : "false"}
              onClick={() => handleSelectWorkspaceTab(tab.id)}
              className={cn(
                "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:text-sm",
                active
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-transparent bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
              )}
            >
              {tab.id === "defaults" ? (
                <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
              ) : tab.id === "journal" ? (
                <Flame className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <NotebookPen className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Workspace Tab Panel */}
      <div
        role="tabpanel"
        id={`profile-tabpanel-${activeTab}`}
        aria-labelledby={`profile-tab-${activeTab}`}
        data-testid={`profile-tabpanel-${activeTab}`}
        data-active-tab={activeTab}
        className="min-w-0 max-w-full space-y-6"
      >
        {activeTab === "defaults" ? (
          <>
            {/* Tab 1A. Unified Commuter & Trade-Plan Defaults Control Center */}
            <section
              id="commuter-defaults"
              data-testid="profile-commuter-defaults"
              aria-label="Commuter and trade-plan defaults"
              className="min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] sm:p-6"
            >
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <Scale
                    className="mt-0.5 size-4 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <div className="al-eyebrow">Commuter routine &amp; trade discipline</div>
                    <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
                      Commuter &amp; Trade-Plan Defaults
                    </h2>
                    <p className="mt-0.5 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      Synced live across brief, watchlist, and sizer.
                    </p>
                  </div>
                </div>
                <div className="al-print-hide print:hidden flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="profile-defaults-privacy-btn"
                    aria-pressed={hideAmounts}
                    data-active={hideAmounts ? "true" : "false"}
                    aria-label={hideAmounts ? "Show dollar amounts" : "Hide dollar amounts"}
                    title={
                      hideAmounts
                        ? "Show dollar amounts and Markdown figures"
                        : "Hide dollar amounts for commute privacy"
                    }
                    onClick={handleToggleHideAmounts}
                    className={cn(
                      "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      hideAmounts
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    {hideAmounts ? (
                      <>
                        <Eye className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Show $</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Hide $</span>
                      </>
                    )}
                  </button>
                  <Pill variant="gold" className="shrink-0 normal-case">
                    Live Synced
                  </Pill>
                </div>
              </div>

              <div className="divide-y divide-[var(--al-outline)]">
                {/* A. Trade-Sizer & Overnight Risk Budget Sync */}
                <div className="min-w-0 space-y-4 py-4 first:pt-1">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--al-on-surface)]">
                      <ShieldCheck
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                      Trade-Sizer &amp; Overnight Risk Budget
                    </div>
                    <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      Default US/HKEX sizes and stop-loss cap.
                    </p>
                  </div>

                  <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                    {/* US Account Size */}
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="al-eyebrow">US Account Size</span>
                        <span
                          data-testid="profile-us-account-readout"
                          className="font-mono text-[11px] font-semibold tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {hideAmounts ? "••••" : fmtCash(tradeSizer.accountUsd, "$")}
                          {isCustomUsAccount ? " · Custom" : ""}
                        </span>
                      </div>
                      <div
                        role="group"
                        aria-label="US account size"
                        className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                      >
                        {US_ACCOUNT_PRESETS.map((preset) => {
                          const active = tradeSizer.accountUsd === preset.value;
                          return (
                            <button
                              key={preset.value}
                              type="button"
                              data-testid={`profile-us-account-${preset.value}`}
                              aria-pressed={active}
                              data-active={active ? "true" : "false"}
                              onClick={() =>
                                writeTradeSizerPrefs({ accountUsd: preset.value }, false)
                              }
                              className="al-chip-btn px-3 py-1 font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* HK Account Size */}
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="al-eyebrow">HK Account Size</span>
                        <span
                          data-testid="profile-hk-account-readout"
                          className="font-mono text-[11px] font-semibold tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {hideAmounts ? "••••" : fmtCash(tradeSizer.accountHkd, "HK$")}
                          {isCustomHkAccount ? " · Custom" : ""}
                        </span>
                      </div>
                      <div
                        role="group"
                        aria-label="HK account size"
                        className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                      >
                        {HK_ACCOUNT_PRESETS.map((preset) => {
                          const active = tradeSizer.accountHkd === preset.value;
                          return (
                            <button
                              key={preset.value}
                              type="button"
                              data-testid={`profile-hk-account-${preset.value}`}
                              aria-pressed={active}
                              data-active={active ? "true" : "false"}
                              onClick={() =>
                                writeTradeSizerPrefs({ accountHkd: preset.value }, false)
                              }
                              className="al-chip-btn px-3 py-1 font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Default Risk per Trade */}
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="al-eyebrow">Default Risk per Trade</span>
                      <span
                        className="text-[11px]"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Syncs Sizer and Heat Budget
                      </span>
                    </div>
                    <div
                      role="group"
                      aria-label="Default risk per trade"
                      className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
                    >
                      {RISK_PCT_OPTIONS.map((opt) => {
                        const active = tradeSizer.riskPct === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            data-testid={`profile-risk-pct-${opt.value}`}
                            aria-pressed={active}
                            data-active={active ? "true" : "false"}
                            onClick={() =>
                              writeTradeSizerPrefs({ riskPct: opt.value }, true)
                            }
                            className="al-chip-btn px-3 py-1.5 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                          >
                            <span className="font-mono font-bold">{opt.label}</span>
                            <span className="font-medium opacity-85">{opt.tag}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Risk & Sleep-Well Preview Line */}
                  <div
                    data-testid="profile-risk-preview"
                    className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3.5 py-2.5 text-xs leading-5 tabular-nums text-[var(--al-on-surface-muted)]"
                  >
                    Max risk per trade:{" "}
                    <strong className="font-mono font-semibold text-[var(--al-on-surface)]">
                      {hideAmounts ? "••••" : fmtCash(usMaxRisk, "$")} (US)
                    </strong>{" "}
                    ·{" "}
                    <strong className="font-mono font-semibold text-[var(--al-on-surface)]">
                      {hideAmounts ? "••••" : fmtCash(hkMaxRisk, "HK$")} (HKEX)
                    </strong>{" "}
                    · 5% Sleep-Well cap ={" "}
                    <strong className="font-semibold text-[var(--al-on-surface)]">
                      {maxConcurrentTrades}{" "}
                      {maxConcurrentTrades === 1 ? "concurrent trade" : "concurrent trades"}
                    </strong>
                  </div>
                </div>

                {/* B. HKT Auto-Brief Routine Sync */}
                <div className="min-w-0 space-y-3 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--al-on-surface)]">
                        <Clock
                          className="size-3.5 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden
                        />
                        HKT Auto-Brief Routine
                      </div>
                      <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                        Preferred HKT check-in windows.
                      </p>
                    </div>
                    <Pill variant="gray" className="shrink-0 normal-case tabular-nums">
                      {enabledRoutineCount}/3 active
                    </Pill>
                  </div>

                  <div className="grid min-w-0 max-w-full grid-cols-1 gap-2">
                    {COMMUTE_ROUTINE_PRESETS.map((preset) => {
                      const enabled = commuteRoutine[preset.key];
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          data-testid={`profile-routine-${preset.key}`}
                          data-active={enabled ? "true" : "false"}
                          onClick={() => handleToggleRoutineWindow(preset.key)}
                          className={cn(
                            "flex w-full min-w-0 max-w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-150",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                            enabled
                              ? "border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]"
                              : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] hover:border-[var(--al-gold)]",
                          )}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-semibold text-[var(--al-on-surface)] sm:text-sm">
                              {preset.label}
                            </div>
                            <p
                              className="text-xs leading-4"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {preset.description}
                            </p>
                          </div>

                          <span
                            aria-hidden="true"
                            className={cn(
                              "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150",
                              enabled
                                ? "border-transparent bg-[var(--al-gold)]"
                                : "border-[var(--al-outline)] bg-[var(--al-bar-track)]",
                            )}
                          >
                            <span
                              className={cn(
                                "inline-block size-3.5 rounded-full bg-white shadow-xs transition-transform duration-150",
                                enabled ? "translate-x-4.5" : "translate-x-0.5",
                              )}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* C. Today's Commute Triage Progress Strip */}
                <div
                  data-testid="profile-triage-progress"
                  className="flex min-w-0 max-w-full flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--al-on-surface)]">
                        <Check
                          className="size-3.5 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden
                        />
                        Today&apos;s Commute Triage
                      </span>
                      <Pill
                        variant={reviewedCount > 0 ? "gold" : "gray"}
                        data-testid="profile-reviewed-count"
                        className="normal-case tabular-nums"
                      >
                        {reviewedCount} reviewed today
                      </Pill>
                    </div>
                    <p
                      className="min-w-0 break-words text-xs"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {reviewedCount > 0
                        ? `Reviewed today: ${reviewedPreviewList}.`
                        : "Daily HKT triage checkmarks reset automatically."}
                    </p>
                  </div>

                  <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      data-testid="profile-reset-reviewed-btn"
                      onClick={clearReviewed}
                      disabled={reviewedCount === 0}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        reviewedCount === 0
                          ? "cursor-not-allowed opacity-45"
                          : "cursor-pointer hover:border-[var(--al-gold)]",
                      )}
                    >
                      <RotateCcw className="size-3 shrink-0" aria-hidden />
                      Reset today&apos;s checkmarks
                    </button>
                    <Link
                      href="/"
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                      style={{ color: "var(--al-gold)" }}
                    >
                      Open Commute Brief →
                    </Link>
                  </div>
                </div>
              </div>
            </section>

            {/* Tab 1B. Personal Risk & Broker Defaults Synced to Trade Planner */}
            <PersonalRiskDefaultsCard
              hideMoney={hideAmounts}
              onToggleHideMoney={handleToggleHideAmounts}
            />

            {/* Tab 1C. Workspace Preferences & Model Routing Card */}
            <section
              id="workspace-preferences"
              aria-label="Workspace preferences and model routing"
              className="min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] sm:p-6"
            >
              <div className="mb-4 flex items-center gap-2">
                <SlidersHorizontal
                  className="size-4 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <div>
                  <div className="al-eyebrow">Preferences &amp; runtime</div>
                  <h2 className="text-base font-bold text-[var(--al-on-surface)]">
                    Workspace Preferences &amp; Model Routing
                  </h2>
                </div>
              </div>

              <div className="divide-y divide-[var(--al-outline)]">
                {/* Default Market */}
                <div className="flex flex-col gap-3 py-4 first:pt-1 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--al-on-surface)]">
                      <Globe className="size-3.5 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
                      Default Market
                    </div>
                    <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      Default exchange for quick-picks and boards.
                    </p>
                  </div>

                  <div
                    role="group"
                    aria-label="Default market"
                    className="inline-flex w-fit shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface)] p-1"
                  >
                    {(
                      [
                        ["us", "US · USD"],
                        ["hk", "HK · HKEX"],
                      ] as const
                    ).map(([id, label]) => {
                      const active = market === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setMarket(id)}
                          className={cn(
                            "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                            active
                              ? "al-gold-gradient shadow-xs"
                              : "text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
                          )}
                          style={active ? { color: "var(--al-gold-on)" } : undefined}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Appearance */}
                <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--al-on-surface)]">
                      {theme === "dark" ? (
                        <Moon className="size-3.5 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
                      ) : (
                        <Sun className="size-3.5 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
                      )}
                      Appearance
                    </div>
                    <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      Light or dark surface theme.
                    </p>
                  </div>

                  <div
                    role="group"
                    aria-label="Appearance"
                    className="inline-flex w-fit shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface)] p-1"
                  >
                    {(
                      [
                        ["light", "Light", Sun],
                        ["dark", "Dark", Moon],
                      ] as const
                    ).map(([mode, label, Icon]) => {
                      const active = theme === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={active}
                          onClick={() => applyTheme(mode)}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                            active
                              ? "al-gold-gradient shadow-xs"
                              : "text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
                          )}
                          style={active ? { color: "var(--al-gold-on)" } : undefined}
                        >
                          <Icon className="size-3.5 shrink-0" aria-hidden />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Active Model Routing */}
                <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--al-on-surface)]">
                        <Cpu className="size-3.5 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
                        Active Model Routing
                      </span>
                      {byoActive ? (
                        <Pill variant="gold" className="max-w-full truncate normal-case">
                          {formatHost(savedCreds.baseUrl)}
                          {savedCreds.model.trim() ? ` · ${savedCreds.model.trim()}` : ""}
                        </Pill>
                      ) : (
                        <Pill variant="green" className="normal-case">
                          Server Default
                        </Pill>
                      )}
                    </div>
                    <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      {byoActive
                        ? "Browser-local BYO API routing active."
                        : "Managed platform model routing active."}
                    </p>
                  </div>

                  <Link
                    href="/settings"
                    className={cn(
                      "al-chip-btn w-fit max-w-full shrink-0 px-4 py-2 text-xs font-semibold",
                      "text-[var(--al-on-surface)] hover:border-[var(--al-gold)]",
                    )}
                  >
                    Configure Model Routing →
                  </Link>
                </div>
              </div>
            </section>
          </>
        ) : null}

        {activeTab === "journal" ? (
          <>
            {/* Tab 2A. Sleep-Well Discipline Ritual & 30-Day Heatmap */}
            <DisciplineHeatmapCard />

            {/* Tab 2B. 1-Click Weekly Review Executive Packet */}
            <WeeklyReviewPacketCard />

            {/* Tab 2C. Personal Trade Plan Journal & Discipline Ledger */}
            <TradeJournalPanel />
          </>
        ) : null}

        {activeTab === "notes" ? (
          <>
            {/* Tab 3A. Pinned Ideas / Saved Watchlist Quick-Jump Strip */}
            <section
              id="pinned-ideas"
              aria-label="Saved watchlist quick jump"
              className="min-w-0 max-w-full space-y-3.5 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
            >
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="al-eyebrow">Quick jump</div>
                  <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
                    Saved Watchlist Strip
                  </h2>
                </div>
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                  <Pill variant="gold" className="normal-case tabular-nums">
                    {watchlistQuery.isLoading ? "…" : `${watchlist.length} saved`}
                  </Pill>
                  <Link
                    href="/list"
                    className="text-xs font-semibold transition-colors hover:underline"
                    style={{ color: "var(--al-gold)" }}
                  >
                    Manage →
                  </Link>
                </div>
              </div>

              {watchlistQuery.isLoading ? (
                <div className="grid min-w-0 max-w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                </div>
              ) : watchlist.length > 0 ? (
                <div
                  data-testid="watchlist-strip-grid"
                  className="grid min-w-0 max-w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {watchlist.map((item) => {
                    const normalized = item.ticker.trim().toUpperCase();
                    const latest = latestSignalByTicker.get(normalized);
                    const companyLabel = TICKER_SHORT_LABELS[normalized];
                    const signalTitle = latest
                      ? `${normalized}${companyLabel ? ` (${companyLabel})` : ""}: ${latest.signal}${latest.conviction != null ? ` (${Math.round(latest.conviction)}/5)` : ""}`
                      : `${normalized}${companyLabel ? ` (${companyLabel})` : ""}: No signal card yet`;

                    return (
                      <Link
                        key={item.id ?? normalized}
                        href={`/tickers?ticker=${encodeURIComponent(normalized)}`}
                        onClick={() => setMarket(marketForTicker(normalized))}
                        title={signalTitle}
                        className={cn(
                          "group flex min-w-0 max-w-full items-center justify-between gap-2 overflow-hidden rounded-xl border px-3.5 py-2 text-xs font-medium",
                          "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
                          "transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[#fef9eb] dark:hover:bg-[#241d0c] active:scale-[0.98]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        )}
                      >
                        <span className="flex min-w-0 max-w-full flex-1 items-center gap-2 overflow-hidden">
                          <span
                            data-signal={latest?.signal ?? "NONE"}
                            aria-label={latest ? `${latest.signal} signal` : "No signal"}
                            className={cn("size-2 shrink-0 rounded-full", signalDotClass(latest?.signal))}
                          />
                          <span className="max-w-full shrink-0 truncate font-mono font-bold tracking-tight">
                            {normalized}
                          </span>
                          {companyLabel ? (
                            <span
                              className="min-w-0 truncate text-[11px] font-normal"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {companyLabel}
                            </span>
                          ) : null}
                        </span>
                        <ArrowUpRight
                          className="size-3.5 shrink-0 opacity-45 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--al-gold)] group-hover:opacity-100"
                          aria-hidden
                        />
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div
                  className="flex min-w-0 max-w-full flex-col items-start justify-between gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center"
                  style={{ borderColor: "var(--al-outline)" }}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-[var(--al-on-surface)]">
                      No tickers pinned yet
                    </p>
                    <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      Pin US or HKEX names for quick-jump.
                    </p>
                  </div>
                  <Link
                    href="/tickers"
                    className="al-gold-gradient inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                    style={{ color: "var(--al-gold-on)" }}
                  >
                    <Compass className="size-3.5 shrink-0" aria-hidden />
                    Explore Decision Desk →
                  </Link>
                </div>
              )}
            </section>

            {/* Tab 3B. Private Investment Notebook Manager */}
            <ProfileNotebookCard />

            {/* Tab 3C. Private Full-Workspace Backup & Instant Restore */}
            <WorkspaceBackupCard />
          </>
        ) : null}
      </div>
    </div>
  );
}
