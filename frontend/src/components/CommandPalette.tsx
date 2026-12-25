"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Activity,
  Archive,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  Calculator,
  CalendarClock,
  ClipboardCheck,
  Clock,
  Coins,
  Compass,
  CornerDownLeft,
  FileText,
  Flame,
  Globe,
  LayoutDashboard,
  Minus,
  Moon,
  NotebookPen,
  PieChart,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  TrendingDown,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";

import { fetchSignals } from "@/lib/api";
import {
  resetGuidedDemoWorkspace,
  seedGuidedHkUsDemoWorkspace,
  useGuidedDemoActive,
} from "@/lib/demo-workspace-seed";
import {
  playDeskSound,
  toggleDeskSound,
  useDeskSoundEnabled,
} from "@/lib/desk-audio";
import {
  useLevelAlerts,
  type LevelAlertKind,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { marketForTicker, useMarket, type MarketId } from "@/lib/market-context";
import {
  clearPinnedTickers,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  useTickerNotes,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";
import {
  getServerThemeSnapshot,
  getThemeSnapshot,
  subscribeTheme,
  toggleTheme,
} from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { Signal } from "@/types/api";

export interface CommandPaletteProps {
  className?: string;
}

type CommandGroupId =
  | "recent"
  | "book"
  | "portfolio"
  | "pinned"
  | "compare"
  | "notes"
  | "alerts"
  | "workflows"
  | "workspaces"
  | "tickers"
  | "actions";
type PaletteActionId =
  | "switch-market"
  | "toggle-theme"
  | "toggle-audio"
  | "start-guided-demo"
  | "reset-guided-demo";

export const RECENT_CMDK_STORAGE_KEY = "marketpulse-recent-cmdk";
const MAX_RECENT_ITEMS = 4;

const PORTFOLIO_HOLDINGS_STORAGE_KEY = "marketpulse-portfolio-holdings-v1";
const PORTFOLIO_HOLDINGS_CHANGE_EVENT = "mp-portfolio-change";
const MAX_PORTFOLIO_CMDK_ITEMS = 4;
const MAX_PINNED_CMDK_ITEMS = 6;
const MAX_NOTES_CMDK_ITEMS = 6;
const MAX_ALERTS_CMDK_ITEMS = 6;

const NOTE_QUERY_TRIGGERS = [
  "note",
  "notes",
  "memo",
  "notebook",
  "筆記",
  "備忘",
] as const;

const ALERT_GENERAL_TRIGGERS = [
  "alert",
  "alerts",
  "trigger",
  "triggers",
  "提醒",
  "價位",
  "价位",
  "預警",
  "预警",
] as const;

const ALERT_STOP_TRIGGERS = [
  "stop",
  "stops",
  "止損",
  "止损",
] as const;

const ALERT_TARGET_TRIGGERS = [
  "target",
  "targets",
  "目標價",
  "目标价",
] as const;

const ALERT_PULLBACK_TRIGGERS = [
  "pullback",
] as const;

const ALERT_INTENT_TRIGGERS = [
  ...ALERT_GENERAL_TRIGGERS,
  ...ALERT_STOP_TRIGGERS,
  ...ALERT_TARGET_TRIGGERS,
  ...ALERT_PULLBACK_TRIGGERS,
  "entry",
] as const;

const PINNED_QUERY_TRIGGERS = [
  "pinned",
  "pin",
  "bookmark",
  "bookmarks",
  "stalk",
  "書籤",
  "收藏",
] as const;

const PINNED_IDEA_KEYWORDS = [
  ...PINNED_QUERY_TRIGGERS,
  "ideas",
] as const;

const BOOK_FILTER_QUERIES = new Set<string>([
  "book",
  "in book",
  "my book",
  "held",
  "holdings",
  "持倉",
  "持股",
  "持仓",
]);

export function isBookFilterQuery(query: string): boolean {
  const normalized = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return false;
  return BOOK_FILTER_QUERIES.has(normalized);
}

function canonicalizePortfolioTicker(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  const withoutSuffix = cleaned.endsWith(".HK") ? cleaned.slice(0, -3) : cleaned;
  if (/^\d{1,5}$/.test(withoutSuffix)) {
    const num = Number.parseInt(withoutSuffix, 10);
    if (!Number.isFinite(num) || num <= 0) return "";
    return `${String(num).padStart(4, "0")}.HK`;
  }
  return cleaned;
}

interface PortfolioHoldingSummary {
  ticker: string;
  shares: number;
  avgCost: number | null;
  currency: "USD" | "HKD";
}

const EMPTY_PORTFOLIO_HOLDINGS: readonly PortfolioHoldingSummary[] = Object.freeze([]);
let cachedPortfolioRaw: string | null | undefined = undefined;
let cachedPortfolioHoldings: readonly PortfolioHoldingSummary[] = EMPTY_PORTFOLIO_HOLDINGS;

function parsePortfolioHoldings(raw: string): readonly PortfolioHoldingSummary[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === "object" &&
          Array.isArray((parsed as { holdings?: unknown }).holdings)
        ? (parsed as { holdings: unknown[] }).holdings
        : null;
    if (!list || list.length === 0) return EMPTY_PORTFOLIO_HOLDINGS;

    const seen = new Set<string>();
    const out: PortfolioHoldingSummary[] = [];

    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const rawTicker =
        typeof rec.ticker === "string"
          ? rec.ticker
          : typeof rec.symbol === "string"
            ? rec.symbol
            : "";
      const ticker = canonicalizePortfolioTicker(rawTicker);
      if (!ticker || seen.has(ticker)) continue;

      const rawShares =
        typeof rec.shares === "number"
          ? rec.shares
          : typeof rec.quantity === "number"
            ? rec.quantity
            : null;
      if (rawShares == null || !Number.isFinite(rawShares) || rawShares <= 0) {
        continue;
      }

      seen.add(ticker);
      const avgCost =
        typeof rec.avgCost === "number" &&
        Number.isFinite(rec.avgCost) &&
        rec.avgCost > 0
          ? rec.avgCost
          : null;
      const currency: "USD" | "HKD" = ticker.endsWith(".HK")
        ? "HKD"
        : rec.currency === "HKD"
          ? "HKD"
          : "USD";

      out.push({
        ticker,
        shares: rawShares,
        avgCost,
        currency,
      });
    }

    return out.length > 0 ? Object.freeze(out) : EMPTY_PORTFOLIO_HOLDINGS;
  } catch {
    return EMPTY_PORTFOLIO_HOLDINGS;
  }
}

function getPortfolioHoldingsSnapshot(): readonly PortfolioHoldingSummary[] {
  if (typeof window === "undefined") return EMPTY_PORTFOLIO_HOLDINGS;
  try {
    const raw = window.localStorage.getItem(PORTFOLIO_HOLDINGS_STORAGE_KEY);
    if (raw === cachedPortfolioRaw) return cachedPortfolioHoldings;
    cachedPortfolioRaw = raw;
    cachedPortfolioHoldings = raw
      ? parsePortfolioHoldings(raw)
      : EMPTY_PORTFOLIO_HOLDINGS;
    return cachedPortfolioHoldings;
  } catch {
    return EMPTY_PORTFOLIO_HOLDINGS;
  }
}

function getServerPortfolioHoldingsSnapshot(): readonly PortfolioHoldingSummary[] {
  return EMPTY_PORTFOLIO_HOLDINGS;
}

function subscribePortfolioHoldings(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === PORTFOLIO_HOLDINGS_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(PORTFOLIO_HOLDINGS_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(PORTFOLIO_HOLDINGS_CHANGE_EVENT, handleCustom);
  };
}

function usePortfolioHoldings(): readonly PortfolioHoldingSummary[] {
  return React.useSyncExternalStore(
    subscribePortfolioHoldings,
    getPortfolioHoldingsSnapshot,
    getServerPortfolioHoldingsSnapshot,
  );
}

function formatHoldingShares(shares: number): string {
  return shares.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export interface RecentCommandEntry {
  id: string;
  label: string;
  subtitle?: string;
  href: string;
  badge?: string;
  targetMarket?: MarketId;
}

export interface PairCompareQuery {
  left: string;
  right: string;
}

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
  testId?: string;
  tickerSymbol?: string;
  comparePair?: readonly [string, string];
  alertRule?: LevelAlertRule;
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

export interface BilingualTickerAlias {
  symbol: string;
  name: string;
  exchange: "US" | "HKEX";
  aliases: string[];
  keywords: string[];
}

const QUICK_TICKERS: BilingualTickerAlias[] = [
  {
    symbol: "NVDA",
    name: "NVIDIA",
    exchange: "US",
    aliases: ["nvidia", "英偉達", "輝達", "英伟达"],
    keywords: ["gpu", "ai", "semiconductor", "chips"],
  },
  {
    symbol: "MSFT",
    name: "Microsoft",
    exchange: "US",
    aliases: ["microsoft", "微軟", "微软"],
    keywords: ["cloud", "azure", "ai", "software"],
  },
  {
    symbol: "LLY",
    name: "Eli Lilly",
    exchange: "US",
    aliases: ["eli lilly", "lilly", "禮來", "礼来"],
    keywords: ["pharma", "glp-1", "healthcare", "biotech"],
  },
  {
    symbol: "TSLA",
    name: "Tesla",
    exchange: "US",
    aliases: ["tesla", "特斯拉"],
    keywords: ["ev", "auto", "robotics", "energy"],
  },
  {
    symbol: "AAPL",
    name: "Apple",
    exchange: "US",
    aliases: ["apple", "蘋果", "苹果"],
    keywords: ["iphone", "consumer", "hardware", "tech"],
  },
  {
    symbol: "TSM",
    name: "TSMC",
    exchange: "US",
    aliases: ["tsmc", "台積電", "台积电", "taiwan semiconductor"],
    keywords: ["foundry", "chips", "taiwan", "semiconductor"],
  },
  {
    symbol: "0700.HK",
    name: "Tencent 騰訊",
    exchange: "HKEX",
    aliases: ["tencent", "騰訊", "腾讯", "騰訊控股", "0700", "700"],
    keywords: ["gaming", "wechat", "微信", "hk", "china"],
  },
  {
    symbol: "9988.HK",
    name: "Alibaba 阿里巴巴",
    exchange: "HKEX",
    aliases: ["alibaba", "阿里", "阿里巴巴", "baba", "9988"],
    keywords: ["ecommerce", "cloud", "taobao", "淘寶", "hk", "china"],
  },
  {
    symbol: "1299.HK",
    name: "AIA 友邦",
    exchange: "HKEX",
    aliases: ["aia", "友邦", "友邦保險", "1299"],
    keywords: ["insurance", "保險", "hk"],
  },
  {
    symbol: "0005.HK",
    name: "HSBC 滙豐",
    exchange: "HKEX",
    aliases: ["hsbc", "滙豐", "匯豐", "汇丰", "滙豐控股", "0005", "5.hk"],
    keywords: ["bank", "銀行", "finance", "hk"],
  },
  {
    symbol: "3690.HK",
    name: "Meituan 美團",
    exchange: "HKEX",
    aliases: ["meituan", "美團", "美团", "3690"],
    keywords: ["delivery", "外賣", "consumer", "hk", "china"],
  },
];

const EXTENDED_TICKER_ALIASES: BilingualTickerAlias[] = [
  {
    symbol: "1810.HK",
    name: "Xiaomi 小米",
    exchange: "HKEX",
    aliases: ["xiaomi", "小米", "小米集團", "1810"],
    keywords: ["smartphone", "手機", "ev"],
  },
  {
    symbol: "0981.HK",
    name: "SMIC 中芯國際",
    exchange: "HKEX",
    aliases: ["smic", "中芯", "中芯國際", "中芯国际", "0981", "981"],
    keywords: ["foundry", "chips", "半導體", "semiconductor"],
  },
  {
    symbol: "1211.HK",
    name: "BYD 比亞迪",
    exchange: "HKEX",
    aliases: ["byd", "比亞迪", "比亚迪", "1211"],
    keywords: ["ev", "電動車", "auto"],
  },
  {
    symbol: "0388.HK",
    name: "HKEX 港交所",
    exchange: "HKEX",
    aliases: ["hkex", "港交所", "香港交易所", "0388", "388"],
    keywords: ["exchange", "交易所"],
  },
  {
    symbol: "0941.HK",
    name: "China Mobile 中移動",
    exchange: "HKEX",
    aliases: ["china mobile", "中移動", "中國移動", "中移动", "中国移动", "cmcc", "0941", "941"],
    keywords: ["telecom", "電訊"],
  },
  {
    symbol: "9618.HK",
    name: "JD.com 京東",
    exchange: "HKEX",
    aliases: ["jd", "jd.com", "京東", "京东", "9618"],
    keywords: ["ecommerce", "retail"],
  },
  {
    symbol: "9888.HK",
    name: "Baidu 百度",
    exchange: "HKEX",
    aliases: ["baidu", "bidu", "百度", "9888"],
    keywords: ["search", "ai"],
  },
  {
    symbol: "9999.HK",
    name: "NetEase 網易",
    exchange: "HKEX",
    aliases: ["netease", "ntes", "網易", "网易", "9999"],
    keywords: ["gaming"],
  },
  {
    symbol: "2318.HK",
    name: "Ping An 中國平安",
    exchange: "HKEX",
    aliases: ["ping an", "pingan", "平安", "中國平安", "中国平安", "2318"],
    keywords: ["insurance", "保險"],
  },
  {
    symbol: "1398.HK",
    name: "ICBC 工商銀行",
    exchange: "HKEX",
    aliases: ["icbc", "工行", "工商銀行", "工商银行", "1398"],
    keywords: ["bank", "銀行"],
  },
  {
    symbol: "2020.HK",
    name: "ANTA 安踏",
    exchange: "HKEX",
    aliases: ["anta", "安踏", "2020"],
    keywords: ["sportswear", "consumer"],
  },
  {
    symbol: "AVGO",
    name: "Broadcom",
    exchange: "US",
    aliases: ["broadcom", "博通"],
    keywords: ["asic", "networking", "chips", "semiconductor"],
  },
  {
    symbol: "AMD",
    name: "AMD",
    exchange: "US",
    aliases: ["advanced micro devices", "超微"],
    keywords: ["gpu", "cpu", "chips", "semiconductor"],
  },
  {
    symbol: "AMZN",
    name: "Amazon",
    exchange: "US",
    aliases: ["amazon", "亞馬遜", "亚马逊"],
    keywords: ["aws", "cloud", "ecommerce"],
  },
  {
    symbol: "GOOGL",
    name: "Alphabet",
    exchange: "US",
    aliases: ["alphabet", "google", "谷歌"],
    keywords: ["search", "cloud", "ai"],
  },
  {
    symbol: "META",
    name: "Meta",
    exchange: "US",
    aliases: ["meta platforms", "facebook", "臉書"],
    keywords: ["social", "ads", "ai"],
  },
];

export const BILINGUAL_TICKER_ALIASES: readonly BilingualTickerAlias[] = [
  ...QUICK_TICKERS,
  ...EXTENDED_TICKER_ALIASES,
];

const TICKER_ALIAS_BY_SYMBOL: ReadonlyMap<string, BilingualTickerAlias> = new Map(
  BILINGUAL_TICKER_ALIASES.map((def) => [def.symbol.toUpperCase(), def]),
);

const TICKER_NAME_BY_SYMBOL: ReadonlyMap<string, string> = new Map(
  BILINGUAL_TICKER_ALIASES.map((def) => [def.symbol.toUpperCase(), def.name]),
);

const EXACT_ALIAS_LOOKUP: ReadonlyMap<string, BilingualTickerAlias> = (() => {
  const map = new Map<string, BilingualTickerAlias>();
  for (const def of QUICK_TICKERS) {
    map.set(def.symbol.toLowerCase(), def);
    map.set(def.name.toLowerCase(), def);
    for (const alias of def.aliases) {
      const key = alias.trim().toLowerCase();
      if (key && !map.has(key)) map.set(key, def);
    }
  }
  for (const def of EXTENDED_TICKER_ALIASES) {
    if (def.exchange === "HKEX") {
      map.set(def.symbol.toLowerCase(), def);
    }
    const lowerName = def.name.toLowerCase();
    if (lowerName !== def.symbol.toLowerCase() && !map.has(lowerName)) {
      map.set(lowerName, def);
    }
    for (const alias of def.aliases) {
      const key = alias.trim().toLowerCase();
      if (key && !map.has(key)) map.set(key, def);
    }
  }
  return map;
})();

export function resolveBilingualTickerAlias(raw: string): BilingualTickerAlias | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return EXACT_ALIAS_LOOKUP.get(key) ?? null;
}

function tickerDefToCommandItem(t: BilingualTickerAlias): LinkCommandItem {
  return {
    id: `ticker-${t.symbol}`,
    kind: "link",
    group: "tickers",
    label: t.symbol,
    subtitle: t.name,
    badge: t.exchange,
    tickerSymbol: t.symbol.toUpperCase(),
    href: `/tickers?ticker=${encodeURIComponent(t.symbol)}`,
    keywords: [t.symbol, t.name, t.exchange, ...t.aliases, ...t.keywords],
    icon: TrendingUp,
    targetMarket: marketForTicker(t.symbol),
  };
}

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
    subtitle: "Multi-analyst verdicts, 4-point flight check, trade plan & live runs",
    badge: "Hub",
    href: "/tickers",
    keywords: [
      "stocks",
      "tickers",
      "decision",
      "verdict",
      "analyze",
      "board",
      "trade plan",
      "flight check",
      "ticket",
      "起飛檢查",
      "落盤",
      "交易計劃",
    ],
    icon: Compass,
  },
  {
    id: "hub-signals",
    group: "workspaces",
    label: "Research",
    subtitle: "Signal cards, sector memos & grounded citations",
    badge: "Hub",
    href: "/signals",
    keywords: ["research", "signals", "memos", "cards", "citations", "evidence"],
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
    label: "Pipeline Health & Telemetry",
    subtitle: "Judgement rate, reliability, and failed-run retry.",
    badge: "Hub",
    href: "/observability",
    keywords: [
      "system",
      "console",
      "observability",
      "telemetry",
      "rag",
      "logs",
      "pipeline",
      "health",
      "pipeline health",
      "reliability",
      "judgement",
      "judgment",
      "judgement rate",
      "judgment rate",
      "retry",
      "failed",
      "retry failed",
      "error",
      "diagnostics",
      "管線",
      "健康",
      "管線健康",
      "可靠",
      "重試",
      "錯誤",
      "監控",
    ],
    icon: Activity,
  },
  {
    id: "hub-plans",
    group: "workspaces",
    label: "Plans & Proof",
    subtitle: "Zero-lookahead proof, $0 local stack & workspace plans",
    badge: "Proof",
    href: "/plans",
    keywords: ["plans", "proof", "pricing", "benchmark", "eval", "tiers", "free", "pro", "why", "audit", "rationale"],
    icon: ShieldCheck,
  },
];

export interface WorkflowShortcutDef {
  id: string;
  label: string;
  subtitle: string;
  badge: string;
  href: string;
  keywords: string[];
  icon: LucideIcon;
}

const WORKFLOW_SHORTCUT_ITEMS: readonly WorkflowShortcutDef[] = [
  {
    id: "workflow-portfolio-copilot",
    label: "Portfolio Co-Pilot · 持倉行動處方",
    subtitle:
      "Personal holdings prescriptions, crash stress lab & Futu/IBKR CSV import · 持倉體檢、壓力測試與券商匯入",
    badge: "PORTFOLIO",
    href: "/portfolio",
    keywords: [
      "portfolio",
      "holdings",
      "positions",
      "cash",
      "trim",
      "rebalance",
      "hold",
      "stress",
      "shock",
      "csv",
      "futu",
      "ibkr",
      "持倉",
      "投資組合",
      "現金",
      "部署",
      "減倉",
      "止蝕",
      "壓力測試",
      "匯入",
    ],
    icon: Briefcase,
  },
  {
    id: "workflow-discipline-heatmap",
    label: "Discipline Streak & Heatmap · 紀律打卡",
    subtitle:
      "30-day Sleep-Well execution consistency heatmap & shareable streak card · 30日執行紀律熱力圖與打卡",
    badge: "Discipline",
    href: "/profile#discipline-heatmap",
    keywords: [
      "streak",
      "heatmap",
      "discipline",
      "sleep-well",
      "打卡",
      "紀律",
      "熱力圖",
      "習慣",
    ],
    icon: Flame,
  },
  {
    id: "workflow-anti-fomo-buy-check",
    label: "Should I Buy Now? · 防追高體檢",
    subtitle:
      "1-click Anti-FOMO buy reality check, pullback entry zones & chase guard · 買唔買體檢、防追高與回調買點",
    badge: "Buy Check",
    href: "/tickers",
    keywords: [
      "should i buy",
      "should i buy now",
      "fomo",
      "anti-fomo",
      "chase",
      "pullback",
      "買唔買",
      "應唔應該買",
      "追高",
      "回調",
    ],
    icon: ShieldAlert,
  },
  {
    id: "workflow-trade-journal",
    label: "Trade Journal · 交易日記",
    subtitle:
      "Recorded entries, USD/HKD FX exposure, live P&L, expectancy & Mistake Autopsy · 交易日誌、盈虧與復盤",
    badge: "Journal",
    href: "/profile#trade-journal",
    keywords: [
      "journal",
      "trade journal",
      "trade",
      "pnl",
      "p&l",
      "expectancy",
      "r-multiple",
      "lessons",
      "autopsy",
      "mistake",
      "fx",
      "usdhkd",
      "usd/hkd",
      "日記",
      "交易日記",
      "日誌",
      "交易日誌",
      "交易紀錄",
      "盈虧",
      "期望值",
      "持倉",
      "匯率",
      "復盤",
      "覆盤",
    ],
    icon: BookOpen,
  },
  {
    id: "workflow-morning-readiness",
    label: "Morning Readiness & Overnight Gaps · 開市前準備",
    subtitle:
      "Pre-market readiness, overnight US/HK gaps & 60s commute brief · 晨報、隔夜跳空與開市準備度",
    badge: "Readiness",
    href: "/",
    keywords: [
      "readiness",
      "gaps",
      "overnight",
      "commute",
      "brief",
      "晨報",
      "跳空",
      "開市前",
      "準備度",
    ],
    icon: LayoutDashboard,
  },
  {
    id: "workflow-ticket-allocator",
    label: "Portfolio Ticket Allocator · 倉位計算",
    subtitle:
      "Position sizing, board lots, USD/HKD FX lens, portfolio heat & gap shock stress test",
    badge: "Sizing",
    href: "/list",
    keywords: [
      "allocator",
      "position size",
      "board lot",
      "heat",
      "gap shock",
      "stress test",
      "sizing",
      "portfolio",
      "ticket",
      "fx",
      "usdhkd",
      "usd/hkd",
      "倉位",
      "一手",
      "風險",
      "匯率",
    ],
    icon: Calculator,
  },
  {
    id: "workflow-upcoming-catalysts",
    label: "Upcoming Catalysts & Commute Brief · 業績日曆",
    subtitle:
      "60s morning commute brief, print sheet, earnings countdowns & ex-dividend watch",
    badge: "Catalysts",
    href: "/#commute-brief",
    keywords: [
      "earnings",
      "dividend",
      "catalyst",
      "catalysts",
      "commute",
      "commute brief",
      "morning brief",
      "print sheet",
      "print",
      "列印",
      "晨間簡報",
      "業績",
      "派息",
      "日曆",
    ],
    icon: CalendarClock,
  },
  {
    id: "workflow-sector-rotation",
    label: "Sector Rotation · 板塊輪動",
    subtitle: "Cap-weighted breadth, sector leaders & laggards rotation · 板塊寬度與輪動",
    badge: "Rotation",
    href: "/sectors",
    keywords: [
      "sector",
      "sectors",
      "rotation",
      "breadth",
      "leader",
      "laggard",
      "板塊",
      "輪動",
      "寬度",
    ],
    icon: PieChart,
  },
  {
    id: "workflow-supply-chain-shocks",
    label: "Supply-Chain Shocks · 供應鏈衝擊",
    subtitle: "Component bottlenecks, tariff ripple effects & supply shock exposure",
    badge: "Shocks",
    href: "/supply-chain",
    keywords: [
      "supply chain",
      "supply-chain",
      "shock",
      "shocks",
      "bottleneck",
      "tariff",
      "供應鏈",
      "衝擊",
    ],
    icon: Workflow,
  },
  {
    id: "workflow-macro-regime",
    label: "Overnight Macro Regime & Sectors · 宏觀風險",
    subtitle: "VIX volatility, S&P 500, Nasdaq, Hang Seng & macro regime cues · 環球大市與恐慌指數",
    badge: "Regime",
    href: "/sectors",
    keywords: [
      "regime",
      "vix",
      "macro",
      "s&p",
      "sp500",
      "nasdaq",
      "hang seng",
      "hsi",
      "宏觀",
      "大市",
      "恐慌指數",
      "恆指",
    ],
    icon: Activity,
  },
  {
    id: "workflow-local-ollama",
    label: "Local Ollama & Model Settings · 本地模型",
    subtitle:
      "Local $0.00 Ollama probe, .env zero-key setup & Qwen3.5 routing.",
    badge: "Settings",
    href: "/settings",
    keywords: [
      "ollama",
      "local",
      "env",
      ".env",
      "zero key",
      "zero-key",
      "qwen",
      "qwen3.5",
      "本地模型",
      "免費",
    ],
    icon: Settings,
  },
  {
    id: "workflow-plans-proof",
    label: "Plans & Verified Proof · 方案與實績",
    subtitle: "Plans & Proof · zero-lookahead benchmarks, ROI & workspace tiers",
    badge: "Plans",
    href: "/plans",
    keywords: [
      "pricing",
      "plans",
      "proof",
      "roi",
      "billing",
      "upgrade",
      "方案",
      "收費",
      "實績",
    ],
    icon: ShieldCheck,
  },
];

const GROUP_LABELS: Record<CommandGroupId, string> = {
  recent: "Recent",
  book: "YOUR PORTFOLIO BOOK",
  portfolio: "Your Portfolio",
  pinned: "Pinned Ideas",
  compare: "Head-to-Head Compare",
  notes: "YOUR NOTES",
  alerts: "YOUR ARMED ALERTS",
  workflows: "Workflows",
  workspaces: "Workspaces",
  tickers: "Quick Tickers (US & HKEX)",
  actions: "Quick Actions",
};

const GROUP_ORDER: CommandGroupId[] = [
  "recent",
  "book",
  "portfolio",
  "pinned",
  "compare",
  "notes",
  "alerts",
  "workflows",
  "workspaces",
  "tickers",
  "actions",
];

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

function normalizeCustomTicker(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || cleaned.includes(" ")) return null;
  if (!TICKER_PATTERN.test(cleaned)) return null;
  return cleaned;
}

function resolvePairLeg(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const alias = resolveBilingualTickerAlias(trimmed);
  if (alias) return alias.symbol;
  const upper = trimmed.toUpperCase();
  return TICKER_PATTERN.test(upper) ? upper : null;
}

export function parsePairCompareQuery(raw: string): PairCompareQuery | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasComparePrefix = /^compare\s+/i.test(trimmed);
  const body = hasComparePrefix
    ? trimmed.replace(/^compare\s+/i, "").trim()
    : trimmed;
  if (!body) return null;

  let leftRaw: string | null = null;
  let rightRaw: string | null = null;

  // Explicit separators: "vs", "vs.", "v", "v.", or "/"
  const separatorMatch = body.match(
    /^(.+?)(?:\s+vs?\.?\s+|\s*\/\s*)(.+)$/i,
  );
  if (separatorMatch) {
    leftRaw = separatorMatch[1];
    rightRaw = separatorMatch[2];
  } else if (hasComparePrefix) {
    // Natural "compare LEFT RIGHT" or "compare LEFT, RIGHT"
    const spaceMatch = body.match(/^([^\s,]+)(?:\s*,\s*|\s+)([^\s,]+)$/);
    if (spaceMatch) {
      const candidateLeft = spaceMatch[1];
      const candidateRight = spaceMatch[2];
      const isConnector = (token: string) =>
        /^(?:vs?\.?|and|&|\/|compare)$/i.test(token);
      if (!isConnector(candidateLeft) && !isConnector(candidateRight)) {
        leftRaw = candidateLeft;
        rightRaw = candidateRight;
      }
    }
  }

  if (!leftRaw || !rightRaw) return null;

  const left = resolvePairLeg(leftRaw);
  const right = resolvePairLeg(rightRaw);
  if (!left || !right) return null;
  if (left === right) return null;

  return { left, right };
}

export function defaultComparePeer(ticker: string): string {
  const upper = ticker.trim().toUpperCase();
  if (marketForTicker(upper) === "hk") {
    return upper === "0700.HK" ? "9988.HK" : "0700.HK";
  }
  return upper === "NVDA" ? "MSFT" : "NVDA";
}

function buildCompareHref(left: string, right: string): string {
  return `/tickers?ticker=${encodeURIComponent(left)}&compare=${encodeURIComponent(right)}`;
}

function readRecentCommands(): RecentCommandEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const valid: RecentCommandEntry[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const obj = entry as Record<string, unknown>;
      const id = typeof obj.id === "string" ? obj.id.trim() : "";
      const label = typeof obj.label === "string" ? obj.label.trim() : "";
      const href = typeof obj.href === "string" ? obj.href.trim() : "";
      if (!id || !label || !href || seen.has(href)) continue;
      seen.add(href);
      const subtitle =
        typeof obj.subtitle === "string" && obj.subtitle.trim()
          ? obj.subtitle.trim()
          : undefined;
      const badge =
        typeof obj.badge === "string" && obj.badge.trim()
          ? obj.badge.trim()
          : undefined;
      const targetMarket: MarketId | undefined =
        obj.targetMarket === "us" || obj.targetMarket === "hk"
          ? obj.targetMarket
          : undefined;
      valid.push({
        id,
        label,
        ...(subtitle !== undefined ? { subtitle } : {}),
        href,
        ...(badge !== undefined ? { badge } : {}),
        ...(targetMarket !== undefined ? { targetMarket } : {}),
      });
      if (valid.length >= MAX_RECENT_ITEMS) break;
    }
    return valid;
  } catch {
    return [];
  }
}

function writeRecentCommands(entries: RecentCommandEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    if (entries.length === 0) {
      window.localStorage.removeItem(RECENT_CMDK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        RECENT_CMDK_STORAGE_KEY,
        JSON.stringify(entries.slice(0, MAX_RECENT_ITEMS)),
      );
    }
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function parseRecentTickerMetadata(href: string): {
  tickerSymbol?: string;
  comparePair?: readonly [string, string];
} {
  const qIdx = href.indexOf("?");
  if (qIdx < 0) return {};
  try {
    const params = new URLSearchParams(href.slice(qIdx + 1));
    const ticker = params.get("ticker")?.trim().toUpperCase();
    const compare = params.get("compare")?.trim().toUpperCase();
    if (ticker && compare) {
      return { comparePair: [ticker, compare] as const };
    }
    if (ticker) {
      return { tickerSymbol: ticker };
    }
  } catch {
    // Ignore malformed URL query parameters.
  }
  return {};
}

function toRecentEntry(item: LinkCommandItem): RecentCommandEntry | null {
  if (item.group === "alerts") return null;
  if (item.group === "recent") {
    const cleanId = item.id.replace(/^recent-\d+-/, "") || item.href;
    return {
      id: cleanId,
      label: item.label,
      ...(item.subtitle !== undefined ? { subtitle: item.subtitle } : {}),
      href: item.href,
      ...(item.badge !== undefined ? { badge: item.badge } : {}),
      ...(item.targetMarket !== undefined ? { targetMarket: item.targetMarket } : {}),
    };
  }
  if (item.comparePair) {
    const [left, right] = item.comparePair;
    return {
      id: `pair-${left}-${right}`,
      label: `${left} vs ${right}`,
      ...(item.subtitle !== undefined ? { subtitle: item.subtitle } : {}),
      href: item.href,
      badge: item.badge ?? "Compare",
      ...(item.targetMarket !== undefined ? { targetMarket: item.targetMarket } : {}),
    };
  }
  if (item.tickerSymbol) {
    const recentSubtitle =
      item.group === "book" ||
      item.group === "portfolio" ||
      item.group === "pinned" ||
      item.group === "notes"
        ? (TICKER_NAME_BY_SYMBOL.get(item.tickerSymbol) ?? item.subtitle)
        : item.subtitle;
    const recentBadge =
      item.group === "book" ||
      item.group === "portfolio" ||
      item.group === "pinned" ||
      item.group === "notes"
        ? item.targetMarket === "hk"
          ? "HKEX"
          : "US"
        : item.badge;
    return {
      id: `ticker-${item.tickerSymbol}`,
      label: item.tickerSymbol,
      ...(recentSubtitle !== undefined ? { subtitle: recentSubtitle } : {}),
      href: item.href,
      ...(recentBadge !== undefined ? { badge: recentBadge } : {}),
      ...(item.targetMarket !== undefined ? { targetMarket: item.targetMarket } : {}),
    };
  }
  return null;
}

const GUIDED_DEMO_START_KEYWORDS = [
  "demo",
  "guided",
  "sample",
  "示範",
  "範例",
  "示范",
  "范例",
  "試玩",
  "體驗",
  "一鍵體驗示範",
] as const;

const GUIDED_DEMO_RESET_KEYWORDS = [
  "demo",
  "guided",
  "sample",
  "reset",
  "clear",
  "示範",
  "範例",
  "示范",
  "范例",
  "試玩",
  "重置",
  "重置示範",
  "重置示範資料",
  "清除示範",
] as const;

function matchesGuidedDemoQuery(
  normalizedQuery: string,
  demoActive: boolean,
): boolean {
  if (!normalizedQuery) return false;
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  const keywords: readonly string[] = demoActive
    ? GUIDED_DEMO_RESET_KEYWORDS
    : GUIDED_DEMO_START_KEYWORDS;

  return tokens.every((token) => {
    const isNonAscii = /[^\x00-\x7F]/.test(token);
    if (isNonAscii) {
      if (token.length < 2) return false;
      return keywords.some((kw) => kw.includes(token));
    }
    if (token.length < 4) return false;
    return keywords.some((kw) => kw.startsWith(token));
  });
}

function matchesPinnedIdeasQuery(normalizedQuery: string): boolean {
  if (!normalizedQuery) return false;
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  return tokens.some((token) => {
    const isNonAscii = /[^\x00-\x7F]/.test(token);
    if (isNonAscii) {
      if (token.length < 2) return false;
      return PINNED_QUERY_TRIGGERS.some((kw) => kw.includes(token));
    }
    if (token === "pin") return true;
    return PINNED_QUERY_TRIGGERS.some(
      (kw) =>
        kw === token ||
        (kw !== "pin" &&
          token.length >= (kw.startsWith("bookmark") ? 5 : 4) &&
          kw.startsWith(token)),
    );
  });
}

function matchesNoteTriggerQuery(normalizedQuery: string): boolean {
  if (!normalizedQuery) return false;
  const isNonAscii = /[^\x00-\x7F]/.test(normalizedQuery);
  return NOTE_QUERY_TRIGGERS.some((trigger) => {
    if (trigger === normalizedQuery) return true;
    if (isNonAscii) {
      return normalizedQuery.length >= 2 && trigger.startsWith(normalizedQuery);
    }
    return normalizedQuery.length >= 4 && trigger.startsWith(normalizedQuery);
  });
}

function matchesTriggerToken(token: string, triggers: readonly string[]): boolean {
  if (!token) return false;
  const isNonAscii = /[^\x00-\x7F]/.test(token);
  return triggers.some((trigger) => {
    if (trigger === token) return true;
    if (isNonAscii) {
      return token.length >= 2 && trigger.startsWith(token);
    }
    return token.length >= 4 && trigger.startsWith(token);
  });
}

function matchesAlertIntentQuery(normalizedQuery: string): boolean {
  if (!normalizedQuery) return false;
  return matchesTriggerToken(normalizedQuery, ALERT_INTENT_TRIGGERS);
}

function normalizeHkAlertTickerToken(token: string): string | null {
  const cleaned = token.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return null;
  const withoutSuffix = cleaned.endsWith(".HK") ? cleaned.slice(0, -3) : cleaned;
  if (!/^\d{1,5}$/.test(withoutSuffix)) return null;
  const num = Number.parseInt(withoutSuffix, 10);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `${String(num).padStart(4, "0")}.HK`;
}

function alertKindBadgeMeta(kind: LevelAlertKind): {
  label: "STOP" | "ENTRY" | "TARGET";
  bg: string;
  fg: string;
  border: string;
  iconColor: string;
} {
  if (kind === "stop") {
    return {
      label: "STOP",
      bg: "var(--al-red-bg)",
      fg: "var(--al-red-fg)",
      border: "color-mix(in srgb, var(--al-bearish) 34%, transparent)",
      iconColor: "var(--al-red-fg)",
    };
  }
  if (kind === "target") {
    return {
      label: "TARGET",
      bg: "var(--al-green-bg)",
      fg: "var(--al-green-fg)",
      border: "color-mix(in srgb, var(--al-bullish) 34%, transparent)",
      iconColor: "var(--al-green-fg)",
    };
  }
  return {
    label: "ENTRY",
    bg: "var(--al-gold-container)",
    fg: "var(--al-amber-fg)",
    border: "color-mix(in srgb, var(--al-gold) 42%, transparent)",
    iconColor: "var(--al-gold)",
  };
}

function formatAlertDirectionPrice(alert: LevelAlertRule): string {
  const dirSymbol = alert.direction === "above" ? "≥" : "≤";
  const formattedPrice = Number.isFinite(alert.price)
    ? alert.price.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "0.00";
  return `${dirSymbol} ${alert.currencyPrefix}${formattedPrice}`;
}

function alertMatchesToken(alert: LevelAlertRule, token: string): boolean {
  const lowerTicker = alert.ticker.toLowerCase();
  if (lowerTicker.includes(token)) return true;

  const normalizedHk = normalizeHkAlertTickerToken(token);
  if (normalizedHk && normalizedHk.toLowerCase() === lowerTicker) return true;

  if (alert.label.toLowerCase().includes(token)) return true;

  if (
    alert.kind === token ||
    (token.length >= 4 && alert.kind.startsWith(token))
  ) {
    return true;
  }

  if (matchesTriggerToken(token, ALERT_GENERAL_TRIGGERS)) return true;
  if (matchesTriggerToken(token, ALERT_STOP_TRIGGERS)) {
    return (
      alert.kind === "stop" ||
      alert.label.toLowerCase().includes("stop") ||
      alert.label.includes("止損") ||
      alert.label.includes("止损")
    );
  }
  if (matchesTriggerToken(token, ALERT_TARGET_TRIGGERS)) {
    return (
      alert.kind === "target" ||
      alert.label.toLowerCase().includes("target") ||
      alert.label.includes("目標") ||
      alert.label.includes("目标")
    );
  }
  if (matchesTriggerToken(token, ALERT_PULLBACK_TRIGGERS)) {
    return (
      alert.kind === "entry" ||
      alert.label.toLowerCase().includes("pullback")
    );
  }

  if (token.length >= 2) {
    const aliasDef = TICKER_ALIAS_BY_SYMBOL.get(alert.ticker.toUpperCase());
    if (aliasDef) {
      if (aliasDef.name.toLowerCase().includes(token)) return true;
      if (aliasDef.aliases.some((alias) => alias.toLowerCase().includes(token))) {
        return true;
      }
    }
  }

  return false;
}

function matchArmedAlerts(
  alerts: readonly LevelAlertRule[],
  normalizedQuery: string,
): LevelAlertRule[] {
  if (!normalizedQuery || alerts.length === 0) return [];

  if (matchesTriggerToken(normalizedQuery, ALERT_GENERAL_TRIGGERS)) {
    return alerts.slice(0, MAX_ALERTS_CMDK_ITEMS);
  }

  if (matchesTriggerToken(normalizedQuery, ALERT_STOP_TRIGGERS)) {
    const stopMatches = alerts.filter(
      (a) =>
        a.kind === "stop" ||
        a.label.toLowerCase().includes("stop") ||
        a.label.includes("止損") ||
        a.label.includes("止损"),
    );
    return (stopMatches.length > 0 ? stopMatches : alerts).slice(
      0,
      MAX_ALERTS_CMDK_ITEMS,
    );
  }

  if (matchesTriggerToken(normalizedQuery, ALERT_TARGET_TRIGGERS)) {
    const targetMatches = alerts.filter(
      (a) =>
        a.kind === "target" ||
        a.label.toLowerCase().includes("target") ||
        a.label.includes("目標") ||
        a.label.includes("目标"),
    );
    return (targetMatches.length > 0 ? targetMatches : alerts).slice(
      0,
      MAX_ALERTS_CMDK_ITEMS,
    );
  }

  if (matchesTriggerToken(normalizedQuery, ALERT_PULLBACK_TRIGGERS)) {
    const entryMatches = alerts.filter(
      (a) =>
        a.kind === "entry" ||
        a.label.toLowerCase().includes("pullback"),
    );
    return (entryMatches.length > 0 ? entryMatches : alerts).slice(
      0,
      MAX_ALERTS_CMDK_ITEMS,
    );
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const normalizedHkFull = normalizeHkAlertTickerToken(normalizedQuery);
  const matched = alerts.filter((alert) =>
    tokens.every((token) => alertMatchesToken(alert, token)),
  );

  if (matched.length <= 1) return matched;

  return [...matched]
    .sort((a, b) => {
      const aExact =
        a.ticker.toLowerCase() === normalizedQuery ||
        (normalizedHkFull !== null &&
          a.ticker.toUpperCase() === normalizedHkFull);
      const bExact =
        b.ticker.toLowerCase() === normalizedQuery ||
        (normalizedHkFull !== null &&
          b.ticker.toUpperCase() === normalizedHkFull);
      if (aExact === bExact) return 0;
      return aExact ? -1 : 1;
    })
    .slice(0, MAX_ALERTS_CMDK_ITEMS);
}

function alertRuleToCommandItem(alert: LevelAlertRule): LinkCommandItem {
  const targetMarket = marketForTicker(alert.ticker);
  const kindMeta = alertKindBadgeMeta(alert.kind);
  const labelTokens = alert.label
    .split(/\s+/)
    .map((tok) => tok.trim())
    .filter(
      (tok) => tok.length > 0 && tok.toLowerCase() !== alert.ticker.toLowerCase(),
    );

  return {
    id: `alert-${alert.id}`,
    kind: "link",
    group: "alerts",
    label: alert.ticker,
    subtitle: `${formatAlertDirectionPrice(alert)} · ${alert.label}`,
    badge: kindMeta.label,
    testId: `cmdk-alert-row-${alert.id}`,
    alertRule: alert,
    href: `/tickers?ticker=${encodeURIComponent(alert.ticker)}#trade-discipline-planner`,
    keywords: [alert.label, alert.kind, ...labelTokens],
    icon: Bell,
    targetMarket,
  };
}

function noteEntryToCommandItem(entry: TickerNoteEntry): LinkCommandItem {
  const targetMarket = marketForTicker(entry.ticker);
  const exchangeLabel = targetMarket === "hk" ? "HKEX" : "US";

  return {
    id: `note-${entry.ticker}`,
    kind: "link",
    group: "notes",
    label: `${entry.ticker} · Private Note`,
    subtitle: entry.note,
    badge: exchangeLabel,
    testId: `cmdk-note-${entry.ticker}`,
    tickerSymbol: entry.ticker,
    href: `/tickers?ticker=${encodeURIComponent(entry.ticker)}`,
    keywords: [
      entry.ticker,
      entry.note,
      exchangeLabel,
      ...NOTE_QUERY_TRIGGERS,
    ],
    icon: NotebookPen,
    targetMarket,
  };
}

function bookHoldingToCommandItem(
  holding: PortfolioHoldingSummary,
): LinkCommandItem {
  const ticker = holding.ticker;
  const aliasDef = TICKER_ALIAS_BY_SYMBOL.get(ticker);
  const companyName = aliasDef?.name ?? TICKER_NAME_BY_SYMBOL.get(ticker);
  const targetMarket = marketForTicker(ticker);
  const exchangeLabel = targetMarket === "hk" ? "HKEX" : "US";
  const sharesLabel = `${formatHoldingShares(holding.shares)} sh`;
  const prefix = holding.currency === "HKD" ? "HK$" : "$";
  const avgPart =
    holding.avgCost != null
      ? `Avg ${prefix}${holding.avgCost.toLocaleString("en-US", {
          maximumFractionDigits: 2,
        })}`
      : null;
  const subtitleParts = [companyName, sharesLabel, avgPart].filter(
    (part): part is string => Boolean(part),
  );

  return {
    id: `book-holding-${ticker}`,
    kind: "link",
    group: "book",
    label: ticker,
    subtitle: subtitleParts.join(" · "),
    badge: exchangeLabel,
    testId: `cmdk-book-row-${ticker}`,
    tickerSymbol: ticker,
    href: `/tickers?ticker=${encodeURIComponent(ticker)}`,
    keywords: [
      ticker,
      companyName ?? "",
      exchangeLabel,
      sharesLabel,
      "book",
      "in book",
      "my book",
      "held",
      "holdings",
      "持倉",
      "持股",
      "持仓",
      ...(aliasDef ? [...aliasDef.aliases, ...aliasDef.keywords] : []),
    ],
    icon: Briefcase,
    targetMarket,
  };
}

function pinnedTickerToCommandItem(ticker: string): LinkCommandItem {
  const aliasDef = TICKER_ALIAS_BY_SYMBOL.get(ticker);
  const companyName = aliasDef?.name ?? TICKER_NAME_BY_SYMBOL.get(ticker);
  const targetMarket = marketForTicker(ticker);
  const exchangeLabel = targetMarket === "hk" ? "HKEX" : "US";

  return {
    id: `pinned-ticker-${ticker}`,
    kind: "link",
    group: "pinned",
    label: `★ ${ticker}`,
    subtitle: companyName
      ? `${companyName} · Pinned idea`
      : `Pinned ${exchangeLabel} stock idea`,
    badge: exchangeLabel,
    tickerSymbol: ticker,
    href: `/tickers?ticker=${encodeURIComponent(ticker)}`,
    keywords: [
      ticker,
      companyName ?? "",
      exchangeLabel,
      ...(aliasDef ? [...aliasDef.aliases, ...aliasDef.keywords] : []),
      ...PINNED_IDEA_KEYWORDS,
    ],
    icon: Star,
    targetMarket,
  };
}

function matchesTokenWithAsciiWordStart(
  haystack: string,
  token: string,
): boolean {
  if (!token) return true;
  if (/[^\x00-\x7F]/.test(token)) {
    return haystack.includes(token);
  }
  let idx = haystack.indexOf(token);
  while (idx !== -1) {
    if (idx === 0 || !/[a-z0-9]/.test(haystack[idx - 1])) {
      return true;
    }
    idx = haystack.indexOf(token, idx + 1);
  }
  return false;
}

function matchesWorkflowQuery(
  item: CommandItem,
  normalizedQuery: string,
): boolean {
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

  return tokens.every((token) =>
    matchesTokenWithAsciiWordStart(haystack, token),
  );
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

function matchesExtendedTickerAlias(
  def: BilingualTickerAlias,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return false;
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const parts = [
    def.name,
    ...def.aliases,
    ...def.keywords,
    ...(def.exchange === "HKEX" ? [def.symbol] : []),
  ];
  const haystack = parts.join(" ").toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

function hasExactNonTickerKeywordMatch(
  items: CommandItem[],
  normalizedQuery: string,
): boolean {
  return items.some((item) => {
    if (item.group === "tickers") return false;
    if (item.group === "alerts") {
      return item.keywords.some((kw) => kw.toLowerCase() === normalizedQuery);
    }
    if (item.label.toLowerCase() === normalizedQuery) return true;
    return item.keywords.some((kw) => kw.toLowerCase() === normalizedQuery);
  });
}

function matchPriorityScore(item: CommandItem, normalizedQuery: string): number {
  const label = item.label.toLowerCase();
  const subtitle = (item.subtitle ?? "").toLowerCase();
  const hasExactKeyword = item.keywords.some(
    (kw) => kw.toLowerCase() === normalizedQuery,
  );
  if (label === normalizedQuery) return 0;
  if (label.includes(normalizedQuery) && hasExactKeyword) return 1;
  if (hasExactKeyword) return 2;
  if (label.includes(normalizedQuery)) return 3;
  if (subtitle.includes(normalizedQuery)) return 4;
  return 5;
}

export function CommandPalette({ className }: CommandPaletteProps) {
  const isClient = useIsClient();
  const { market, setMarket } = useMarket();
  const portfolioHoldings = usePortfolioHoldings();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();
  const levelAlerts = useLevelAlerts();
  const guidedDemoActive = useGuidedDemoActive();
  const soundOn = useDeskSoundEnabled();
  const savedNotesCount = Object.keys(tickerNotes).length;
  const theme = React.useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
  const isDark = theme === "dark";

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [recentItems, setRecentItems] = React.useState<RecentCommandEntry[]>([]);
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
    setRecentItems(readRecentCommands());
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

  const recordRecentItem = React.useCallback((item: LinkCommandItem) => {
    const entry = toRecentEntry(item);
    if (!entry) return;
    const existing = readRecentCommands();
    const next = [entry, ...existing.filter((r) => r.href !== entry.href)].slice(
      0,
      MAX_RECENT_ITEMS,
    );
    writeRecentCommands(next);
    setRecentItems(next);
  }, []);

  const clearRecentItems = React.useCallback(() => {
    writeRecentCommands([]);
    setRecentItems([]);
    setActiveIndex(0);
    inputRef.current?.focus();
  }, []);

  const handleClearPinnedItems = React.useCallback(() => {
    clearPinnedTickers();
    playDeskSound("tick");
    if (matchesPinnedIdeasQuery(query.trim().toLowerCase())) {
      setQuery("");
    }
    setActiveIndex(0);
    inputRef.current?.focus();
  }, [query]);

  const handleClearBookFilter = React.useCallback(() => {
    setQuery("");
    setActiveIndex(0);
    playDeskSound("tick");
    inputRef.current?.focus();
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
        playDeskSound("tick");
        const next: MarketId = market === "us" ? "hk" : "us";
        setMarket(next);
        closePalette();
      } else if (action === "toggle-theme") {
        playDeskSound("tick");
        toggleTheme();
        closePalette();
      } else if (action === "toggle-audio") {
        const next = toggleDeskSound();
        if (next) playDeskSound("tick");
        closePalette();
      } else if (action === "start-guided-demo") {
        seedGuidedHkUsDemoWorkspace();
        playDeskSound("complete");
        closePalette();
      } else if (action === "reset-guided-demo") {
        resetGuidedDemoWorkspace();
        playDeskSound("tick");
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

    const tickerEntries: LinkCommandItem[] = QUICK_TICKERS.map(tickerDefToCommandItem);

    const nextMarketLabel = market === "us" ? "HK (HKEX)" : "US";
    const actionEntries: CommandItem[] = [
      {
        id: "action-compare-featured",
        kind: "link",
        group: "actions",
        label: "Head-to-Head Compare (NVDA vs 0700.HK)",
        subtitle: "Side-by-side 4-desk consensus, compass & catalysts",
        badge: "Compare",
        comparePair: ["NVDA", "0700.HK"],
        href: buildCompareHref("NVDA", "0700.HK"),
        keywords: [
          "compare",
          "head-to-head",
          "pair",
          "versus",
          "vs",
          "nvda",
          "0700.hk",
          "nvidia",
          "tencent",
        ],
        icon: ArrowLeftRight,
        highlight: true,
        targetMarket: marketForTicker("NVDA"),
      },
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
        id: "action-toggle-audio",
        kind: "action",
        group: "actions",
        label: soundOn ? "Mute Desk Audio Cues" : "Enable Desk Audio Cues",
        subtitle: soundOn
          ? "Subtle Web Audio feedback is active"
          : "Currently muted — turn on subtle tactile cues",
        badge: soundOn ? "On → Mute" : "Muted → On",
        testId: "action-toggle-audio",
        keywords: [
          "sound",
          "audio",
          "mute",
          "unmute",
          "chime",
          "tactile",
          "音效",
          "靜音",
          "聲音",
          "静音",
          "声音",
        ],
        icon: soundOn ? VolumeX : Volume2,
        action: "toggle-audio",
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
        id: "action-sectors",
        kind: "link",
        group: "actions",
        label: "Sectors",
        subtitle: "Sector breadth, cap-weighted performance & movers",
        badge: "Desk",
        href: "/sectors",
        keywords: ["sectors", "breadth", "etf", "movers", "rotation", "industry", "desk"],
        icon: PieChart,
      },
      {
        id: "action-reports-archive",
        kind: "link",
        group: "actions",
        label: "Reports Archive",
        subtitle: "Archived full pipeline memos and validation audits",
        badge: "Archive",
        href: "/reports",
        keywords: ["reports", "archive", "memos", "briefs", "audits", "history", "research"],
        icon: Archive,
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
      {
        id: "action-track-record",
        kind: "link",
        group: "actions",
        label: "Track Record",
        subtitle: "Per-signal verification ledger, house calls & ablation",
        badge: "Audit",
        href: "/accuracy",
        keywords: ["track record", "accuracy", "verification", "ledger", "house calls", "ablation"],
        icon: ClipboardCheck,
      },
      {
        id: "action-token-spend",
        kind: "link",
        group: "actions",
        label: "Token Spend",
        subtitle: "Per-run token accounting and estimated provider cost",
        badge: "Spend",
        href: "/spend",
        keywords: ["token", "spend", "cost", "budget", "usage", "billing", "ollama", "llm", "system"],
        icon: Coins,
      },
      {
        id: "action-model-settings",
        kind: "link",
        group: "actions",
        label: "Model & Engine Settings",
        subtitle: "Test connection, switch provider, or configure Ollama.",
        badge: "Settings",
        href: "/settings",
        keywords: [
          "local",
          "ollama",
          "qwen",
          "qwen3.5",
          "model",
          "settings",
          "config",
          "engine",
          "offline",
          "engine offline",
          "test connection",
          "connection",
          "openrouter",
          "api key",
          "provider",
          "llm",
          "openai",
          "gemini",
          "system",
          "離線",
          "連線",
          "引擎",
          "設定",
          "模型",
          "引擎離線",
          "測試連線",
          "模型設定",
          "引擎設定",
        ],
        icon: Settings,
      },
    ];

    return [...workspaceEntries, ...tickerEntries, ...actionEntries];
  }, [market, isDark, soundOn]);

  const recentCommandItems = React.useMemo<LinkCommandItem[]>(() => {
    if (query.trim() !== "" || recentItems.length === 0) return [];
    return recentItems.map((entry, idx) => {
      const meta = parseRecentTickerMetadata(entry.href);
      const isCompare = Boolean(meta.comparePair);
      return {
        id: `recent-${idx}-${entry.id}`,
        kind: "link",
        group: "recent",
        label: entry.label,
        subtitle: entry.subtitle,
        badge: entry.badge,
        href: entry.href,
        targetMarket: entry.targetMarket,
        tickerSymbol: meta.tickerSymbol,
        comparePair: meta.comparePair,
        keywords: [entry.label, entry.subtitle ?? "", entry.badge ?? ""],
        icon: isCompare ? ArrowLeftRight : Clock,
      };
    });
  }, [query, recentItems]);

  const portfolioCommandItems = React.useMemo<LinkCommandItem[]>(() => {
    if (query.trim() !== "" || portfolioHoldings.length === 0) return [];

    const holdingLinks: LinkCommandItem[] = portfolioHoldings
      .slice(0, MAX_PORTFOLIO_CMDK_ITEMS)
      .map((holding) => {
        const companyName = TICKER_NAME_BY_SYMBOL.get(holding.ticker);
        const prefix = holding.currency === "HKD" ? "HK$" : "$";
        const avgPart =
          holding.avgCost != null
            ? `Avg ${prefix}${holding.avgCost.toLocaleString("en-US", {
                maximumFractionDigits: 2,
              })}`
            : "Held position";
        const subtitle = companyName ? `${companyName} · ${avgPart}` : avgPart;
        const targetMarket = marketForTicker(holding.ticker);

        return {
          id: `portfolio-holding-${holding.ticker}`,
          kind: "link",
          group: "portfolio",
          label: `${holding.ticker} · ${formatHoldingShares(holding.shares)} sh → Decision Desk`,
          subtitle,
          badge: "HELD",
          tickerSymbol: holding.ticker,
          href: `/tickers?ticker=${encodeURIComponent(holding.ticker)}`,
          keywords: [holding.ticker, companyName ?? "", "portfolio", "held"],
          icon: Briefcase,
          targetMarket,
        };
      });

    const copilotJump: LinkCommandItem = {
      id: "portfolio-jump-copilot",
      kind: "link",
      group: "portfolio",
      label: "Open Portfolio Co-Pilot →",
      subtitle: `Hold, trim, add prescriptions & stress lab (${portfolioHoldings.length} ${portfolioHoldings.length === 1 ? "position" : "positions"})`,
      badge: "PORTFOLIO",
      href: "/portfolio",
      keywords: ["portfolio", "holdings", "copilot"],
      icon: Briefcase,
      highlight: true,
    };

    return [...holdingLinks, copilotJump];
  }, [query, portfolioHoldings]);

  const filteredItems = React.useMemo<CommandItem[]>(() => {
    const normalized = query.trim().toLowerCase();
    const baseMatched = allItems.filter((item) => matchesQuery(item, normalized));
    if (!normalized) {
      const portfolioHrefs = new Set(portfolioCommandItems.map((item) => item.href));
      const pinnedEmptyItems = pinnedTickers
        .map(pinnedTickerToCommandItem)
        .filter((item) => !portfolioHrefs.has(item.href))
        .slice(0, MAX_PINNED_CMDK_ITEMS);
      const occupiedHrefs = new Set<string>([
        ...portfolioHrefs,
        ...pinnedEmptyItems.map((item) => item.href),
      ]);
      const dedupedRecent =
        occupiedHrefs.size > 0
          ? recentCommandItems.filter((item) => !occupiedHrefs.has(item.href))
          : recentCommandItems;
      const dedupedBase =
        occupiedHrefs.size > 0
          ? baseMatched.filter(
              (item) => !(item.kind === "link" && occupiedHrefs.has(item.href)),
            )
          : baseMatched;
      return [
        ...dedupedRecent,
        ...portfolioCommandItems,
        ...pinnedEmptyItems,
        ...dedupedBase,
      ];
    }

    const isBookQuery = isBookFilterQuery(normalized);
    const bookQueryMatches: LinkCommandItem[] =
      isBookQuery && portfolioHoldings.length > 0
        ? portfolioHoldings.map(bookHoldingToCommandItem)
        : [];
    const bookQueryHrefs = new Set(bookQueryMatches.map((item) => item.href));

    const isPinnedQuery = matchesPinnedIdeasQuery(normalized);
    const pinnedQueryMatches: LinkCommandItem[] =
      isPinnedQuery && pinnedTickers.length > 0
        ? pinnedTickers
            .map(pinnedTickerToCommandItem)
            .filter((item) => matchesQuery(item, normalized))
            .slice(0, MAX_PINNED_CMDK_ITEMS)
        : [];
    const pinnedQueryHrefs = new Set(pinnedQueryMatches.map((item) => item.href));

    const isNoteTriggerQuery = matchesNoteTriggerQuery(normalized);
    const allSavedNotes = Object.values(tickerNotes);
    const noteQueryMatches: LinkCommandItem[] =
      allSavedNotes.length > 0 && bookQueryMatches.length === 0
        ? (() => {
            const sortedNotes = [...allSavedNotes].sort((a, b) => {
              const tA = Date.parse(a.updatedAt);
              const tB = Date.parse(b.updatedAt);
              const validA = Number.isFinite(tA) ? tA : 0;
              const validB = Number.isFinite(tB) ? tB : 0;
              if (validA !== validB) return validB - validA;
              return a.ticker.localeCompare(b.ticker);
            });
            const matchedEntries = isNoteTriggerQuery
              ? sortedNotes.slice(0, MAX_NOTES_CMDK_ITEMS)
              : sortedNotes
                  .filter((entry) => {
                    const lowerNote = entry.note.toLowerCase();
                    const lowerTicker = entry.ticker.toLowerCase();
                    if (
                      lowerNote.includes(normalized) ||
                      lowerTicker.includes(normalized)
                    ) {
                      return true;
                    }
                    const tokens = normalized.split(/\s+/).filter(Boolean);
                    if (tokens.length > 1) {
                      const combined = `${lowerTicker} ${lowerNote}`;
                      return tokens.every((tok) => combined.includes(tok));
                    }
                    return false;
                  })
                  .slice(0, MAX_NOTES_CMDK_ITEMS);
            return matchedEntries.map(noteEntryToCommandItem);
          })()
        : [];

    const isAlertIntentQuery = matchesAlertIntentQuery(normalized);
    const alertQueryMatches: LinkCommandItem[] =
      levelAlerts.length > 0 && bookQueryMatches.length === 0
        ? matchArmedAlerts(levelAlerts, normalized).map(alertRuleToCommandItem)
        : [];

    const rawWorkflowMatches: LinkCommandItem[] = WORKFLOW_SHORTCUT_ITEMS.map((item) => ({
      ...item,
      kind: "link" as const,
      group: "workflows" as const,
    }))
      .filter((item) => matchesWorkflowQuery(item, normalized))
      .sort((a, b) => matchPriorityScore(a, normalized) - matchPriorityScore(b, normalized));

    const workflowHrefs = new Set<string>();
    const workflowMatches: LinkCommandItem[] = [];
    for (const item of rawWorkflowMatches) {
      if (workflowHrefs.has(item.href)) continue;
      workflowHrefs.add(item.href);
      workflowMatches.push(item);
    }

    const dedupedBaseMatched = isBookQuery
      ? []
      : baseMatched.filter(
          (item) =>
            !(
              item.kind === "link" &&
              (pinnedQueryHrefs.has(item.href) ||
                bookQueryHrefs.has(item.href) ||
                ((item.group === "actions" || item.group === "workspaces") &&
                  workflowHrefs.has(item.href)))
            ),
        );

    const existingTickers = new Set(
      [...bookQueryMatches, ...pinnedQueryMatches, ...dedupedBaseMatched]
        .map((item) => item.tickerSymbol)
        .filter((sym): sym is string => Boolean(sym)),
    );
    const extendedTickerMatches = isBookQuery
      ? []
      : EXTENDED_TICKER_ALIASES.filter(
          (def) =>
            !existingTickers.has(def.symbol.toUpperCase()) &&
            matchesExtendedTickerAlias(def, normalized),
        ).map(tickerDefToCommandItem);

    const demoActionMatches: ActionCommandItem[] = matchesGuidedDemoQuery(
      normalized,
      guidedDemoActive,
    )
      ? [
          guidedDemoActive
            ? {
                id: "action-reset-guided-demo",
                kind: "action",
                group: "actions",
                label: "Reset Guided Demo · 重置示範資料",
                subtitle:
                  "Clear sample HK/US portfolio, trade journal, streak, risk rules & stop alerts",
                badge: "Reset",
                testId: "cmdk-action-reset-demo",
                keywords: [...GUIDED_DEMO_RESET_KEYWORDS, "reset demo"],
                icon: RotateCcw,
                highlight: true,
                action: "reset-guided-demo",
              }
            : {
                id: "action-start-guided-demo",
                kind: "action",
                group: "actions",
                label: "Try Guided HK/US Demo · 一鍵體驗示範",
                subtitle:
                  "Populate HK/US Portfolio Co-Pilot, 4 journal trades, 5-day streak & stop alerts in 1 click",
                badge: "Demo",
                testId: "cmdk-action-start-demo",
                keywords: [...GUIDED_DEMO_START_KEYWORDS, "guided demo"],
                icon: Sparkles,
                highlight: true,
                action: "start-guided-demo",
              },
        ]
      : [];

    const matched = [
      ...bookQueryMatches,
      ...pinnedQueryMatches,
      ...noteQueryMatches,
      ...alertQueryMatches,
      ...workflowMatches,
      ...demoActionMatches,
      ...dedupedBaseMatched,
      ...extendedTickerMatches,
    ].sort(
      (a, b) => {
        if (
          a.group !== b.group ||
          a.group === "book" ||
          a.group === "notes" ||
          a.group === "alerts"
        ) {
          return 0;
        }
        return matchPriorityScore(a, normalized) - matchPriorityScore(b, normalized);
      },
    );

    const pairQuery = parsePairCompareQuery(query);
    if (pairQuery) {
      const pairHref = buildCompareHref(pairQuery.left, pairQuery.right);
      const pairEntry: LinkCommandItem = {
        id: `pair-compare-${pairQuery.left}-${pairQuery.right}`,
        kind: "link",
        group: "compare",
        label: `Compare ${pairQuery.left} vs ${pairQuery.right} on Decision Desk →`,
        subtitle: "Side-by-side 4-desk consensus, compass & catalysts",
        badge: "Compare",
        comparePair: [pairQuery.left, pairQuery.right],
        href: pairHref,
        keywords: [pairQuery.left, pairQuery.right, "compare", "vs"],
        icon: ArrowLeftRight,
        highlight: true,
        targetMarket: marketForTicker(pairQuery.left),
      };

      const dedupedMatched = matched.filter(
        (item) => !(item.kind === "link" && item.href === pairHref),
      );
      return [pairEntry, ...dedupedMatched];
    }

    const exactAliasDef = resolveBilingualTickerAlias(normalized);
    if (exactAliasDef) {
      const sym = exactAliasDef.symbol.toUpperCase();
      const inferredMarket = marketForTicker(sym);
      const peer = defaultComparePeer(sym);
      const quickCompareEntry: LinkCommandItem = {
        id: `quick-compare-${sym}-${peer}`,
        kind: "link",
        group: "tickers",
        label: `Compare ${sym} vs ${peer} →`,
        subtitle: "Side-by-side 4-desk consensus, compass & catalysts",
        badge: "Compare",
        comparePair: [sym, peer],
        href: buildCompareHref(sym, peer),
        keywords: [sym, peer, "compare", "vs"],
        icon: ArrowLeftRight,
        highlight: true,
        targetMarket: inferredMarket,
      };

      const aliasTickerIdx = matched.findIndex(
        (item) => item.group === "tickers" && item.tickerSymbol === sym,
      );
      const primaryItem =
        aliasTickerIdx >= 0
          ? matched[aliasTickerIdx]
          : tickerDefToCommandItem(exactAliasDef);
      const remaining =
        aliasTickerIdx >= 0
          ? matched.filter((_, idx) => idx !== aliasTickerIdx)
          : matched;
      const firstTickerIdx = remaining.findIndex((i) => i.group === "tickers");
      if (firstTickerIdx >= 0) {
        return [
          ...remaining.slice(0, firstTickerIdx),
          primaryItem,
          quickCompareEntry,
          ...remaining.slice(firstTickerIdx),
        ];
      }
      return [primaryItem, quickCompareEntry, ...remaining];
    }

    const customTicker = normalizeCustomTicker(query);
    if (
      customTicker &&
      !hasExactNonTickerKeywordMatch(matched, normalized) &&
      !isBookQuery &&
      !isPinnedQuery &&
      !isNoteTriggerQuery &&
      !isAlertIntentQuery
    ) {
      const inferredMarket = marketForTicker(customTicker);
      const peer = defaultComparePeer(customTicker);
      const quickCompareEntry: LinkCommandItem = {
        id: `quick-compare-${customTicker}-${peer}`,
        kind: "link",
        group: "tickers",
        label: `Compare ${customTicker} vs ${peer} →`,
        subtitle: "Side-by-side 4-desk consensus, compass & catalysts",
        badge: "Compare",
        comparePair: [customTicker, peer],
        href: buildCompareHref(customTicker, peer),
        keywords: [customTicker, peer, "compare", "vs"],
        icon: ArrowLeftRight,
        highlight: true,
        targetMarket: inferredMarket,
      };

      const exactTickerIdx = matched.findIndex(
        (item) => item.group === "tickers" && item.tickerSymbol === customTicker,
      );

      if (exactTickerIdx >= 0) {
        return [
          ...matched.slice(0, exactTickerIdx + 1),
          quickCompareEntry,
          ...matched.slice(exactTickerIdx + 1),
        ];
      }

      const knownCompanyName = TICKER_NAME_BY_SYMBOL.get(customTicker);
      const customEntry: LinkCommandItem = {
        id: `custom-ticker-${customTicker}`,
        kind: "link",
        group: "tickers",
        label: `Analyze ${customTicker} on Decision Desk →`,
        subtitle: knownCompanyName
          ? `${knownCompanyName} · Run or inspect multi-analyst coverage (${inferredMarket === "hk" ? "HKEX" : "US"})`
          : `Run or inspect multi-analyst coverage (${inferredMarket === "hk" ? "HKEX" : "US"})`,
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
          quickCompareEntry,
          ...matched.slice(firstTickerIdx),
        ];
      }
      return [customEntry, quickCompareEntry, ...matched];
    }

    return matched;
  }, [
    allItems,
    query,
    recentCommandItems,
    portfolioHoldings,
    portfolioCommandItems,
    pinnedTickers,
    tickerNotes,
    levelAlerts,
    guidedDemoActive,
  ]);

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
          label:
            groupId === "portfolio"
              ? `YOUR PORTFOLIO (${portfolioHoldings.length})`
              : groupId === "pinned"
                ? `PINNED IDEAS (${pinnedTickers.length})`
                : GROUP_LABELS[groupId],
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
  }, [filteredItems, portfolioHoldings.length, pinnedTickers.length]);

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
  const normalizedQuery = query.trim().toLowerCase();
  const isPinnedFilterActive =
    pinnedTickers.length > 0 && matchesPinnedIdeasQuery(normalizedQuery);
  const isBookFilterActive =
    portfolioHoldings.length > 0 && isBookFilterQuery(normalizedQuery);
  const showQuickChips =
    (portfolioHoldings.length > 0 ||
      levelAlerts.length > 0 ||
      savedNotesCount > 0 ||
      pinnedTickers.length > 0) &&
    (normalizedQuery === "" || isPinnedFilterActive || isBookFilterActive);
  const showEmptyDemoStrip =
    normalizedQuery === "" &&
    !guidedDemoActive &&
    portfolioHoldings.length === 0 &&
    levelAlerts.length === 0 &&
    pinnedTickers.length === 0 &&
    savedNotesCount === 0;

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
            data-testid="cmdk-backdrop"
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-3 pt-[10vh] dark:bg-black/65 sm:px-4"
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
              className="w-full min-w-0 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-slate-200 bg-[var(--al-surface-elevated)] bg-white text-[var(--al-on-surface)] shadow-[var(--al-shadow-premium)] dark:border-slate-700 dark:bg-[#161e2e] sm:max-w-xl"
              style={{ opacity: 1, isolation: "isolate" }}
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
              <div className="flex min-w-0 items-center gap-2.5 border-b border-[var(--al-outline)] px-4 py-3">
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
                  placeholder="Jump to workspace, ticker (NVDA, 0700.HK), or pair (NVDA vs MSFT)…"
                  aria-label="Search commands and tickers"
                  aria-controls="command-palette-listbox"
                  aria-activedescendant={activeItemId ? `cmd-opt-${activeItemId}` : undefined}
                  autoComplete="off"
                  spellCheck={false}
                  className={cn(
                    "min-w-0 w-full flex-1 bg-transparent text-sm text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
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

              {/* Contextual Personal Quick-Filter Chips Bar (book, alerts, notes, or pinned ideas) */}
              {showQuickChips && (
                <div
                  data-testid="cmdk-quick-chips"
                  role="toolbar"
                  aria-label="Quick desk filters"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-700 dark:bg-[#0f172a]"
                >
                  {portfolioHoldings.length > 0 && (
                    <button
                      type="button"
                      data-testid="cmdk-chip-book"
                      aria-pressed={isBookFilterActive}
                      data-active={isBookFilterActive ? "true" : "false"}
                      onClick={() => {
                        setQuery(isBookFilterActive ? "" : "book");
                        setActiveIndex(0);
                        playDeskSound("tick");
                        inputRef.current?.focus();
                      }}
                      className={cn(
                        "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
                        "transition-colors duration-150 active:scale-[0.985]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                        isBookFilterActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-slate-200 bg-white text-slate-700 hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-200 dark:hover:border-[var(--al-gold)]/60 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                      )}
                    >
                      <Briefcase
                        className={cn(
                          "size-3 shrink-0",
                          isBookFilterActive ? "text-current" : "text-[var(--al-gold)]",
                        )}
                        aria-hidden="true"
                      />
                      <span>In Book ({portfolioHoldings.length})</span>
                    </button>
                  )}

                  {levelAlerts.length > 0 && (
                    <button
                      type="button"
                      data-testid="cmdk-chip-alerts"
                      onClick={() => {
                        setQuery("alert");
                        setActiveIndex(0);
                        playDeskSound("tick");
                        inputRef.current?.focus();
                      }}
                      className={cn(
                        "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
                        "transition-colors duration-150 active:scale-[0.985]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                        "border-slate-200 bg-white text-slate-700 hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] hover:text-[#7c5a00]",
                        "dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-200 dark:hover:border-[var(--al-gold)]/60 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                      )}
                    >
                      <BellRing className="size-3 shrink-0 text-[var(--al-gold)]" aria-hidden />
                      <span>Alerts ({levelAlerts.length})</span>
                    </button>
                  )}

                  {savedNotesCount > 0 && (
                    <button
                      type="button"
                      data-testid="cmdk-chip-notes"
                      onClick={() => {
                        setQuery("note");
                        setActiveIndex(0);
                        playDeskSound("tick");
                        inputRef.current?.focus();
                      }}
                      className={cn(
                        "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
                        "transition-colors duration-150 active:scale-[0.985]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                        "border-slate-200 bg-white text-slate-700 hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] hover:text-[#7c5a00]",
                        "dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-200 dark:hover:border-[var(--al-gold)]/60 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                      )}
                    >
                      <NotebookPen className="size-3 shrink-0 text-[var(--al-gold)]" aria-hidden />
                      <span>Notes ({savedNotesCount})</span>
                    </button>
                  )}

                  {pinnedTickers.length > 0 && (
                    <button
                      type="button"
                      data-testid="cmdk-chip-pinned"
                      aria-pressed={isPinnedFilterActive}
                      onClick={() => {
                        setQuery(isPinnedFilterActive ? "" : "pinned");
                        setActiveIndex(0);
                        playDeskSound("tick");
                        inputRef.current?.focus();
                      }}
                      className={cn(
                        "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
                        "transition-colors duration-150 active:scale-[0.985]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                        isPinnedFilterActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-slate-200 bg-white text-slate-700 hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-200 dark:hover:border-[var(--al-gold)]/60 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                      )}
                    >
                      <Star
                        className={cn(
                          "size-3 shrink-0",
                          isPinnedFilterActive ? "fill-current" : "text-[var(--al-gold)]",
                        )}
                        aria-hidden="true"
                      />
                      <span>Pinned ({pinnedTickers.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="cmdk-chip-audio"
                    aria-pressed={soundOn}
                    title={soundOn ? "Mute desk audio cues" : "Enable desk audio cues"}
                    onClick={() => {
                      const next = toggleDeskSound();
                      if (next) playDeskSound("tick");
                    }}
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none sm:ml-auto",
                      "transition-colors duration-150 active:scale-[0.985]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                      soundOn
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-slate-200 bg-white text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:border-[var(--al-gold)]/55 dark:hover:text-slate-100",
                    )}
                  >
                    {soundOn ? (
                      <Volume2 className="size-3 shrink-0" aria-hidden />
                    ) : (
                      <VolumeX className="size-3 shrink-0" aria-hidden />
                    )}
                    <span>{soundOn ? "Audio: On" : "Audio: Muted"}</span>
                  </button>
                </div>
              )}

              {/* Contextual Empty-Workspace Guided Demo Quick Strip (only when workspace is completely empty) */}
              {showEmptyDemoStrip && (
                <div
                  data-testid="cmdk-empty-demo-strip"
                  role="toolbar"
                  aria-label="Guided demo quick start"
                  className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-700 dark:bg-[#0f172a]"
                >
                  <span className="min-w-0 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    First time here? Explore sample HK/US desk data
                  </span>
                  <button
                    type="button"
                    data-testid="cmdk-chip-demo"
                    onClick={() => executeAction("start-guided-demo")}
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
                      "transition-colors duration-150 active:scale-[0.985]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fcf2d2]",
                      "dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710]",
                    )}
                  >
                    <Sparkles className="size-3 shrink-0" aria-hidden="true" />
                    <span>Try Guided Demo</span>
                  </button>
                </div>
              )}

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
                      Try a hub like &ldquo;Plans &amp; Proof&rdquo;, a stock like{" "}
                      <span className="font-mono font-semibold text-[var(--al-gold)]">騰訊</span> or{" "}
                      <span className="font-mono font-semibold text-[var(--al-gold)]">AMD</span>, or a pair like{" "}
                      <span className="font-mono font-semibold text-[var(--al-gold)]">NVDA vs MSFT</span>.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {groupedSections.map((section) => (
                      <div
                        key={section.id}
                        role="group"
                        aria-label={section.label}
                        data-testid={
                          section.id === "book"
                            ? "cmdk-group-book"
                            : section.id === "portfolio"
                              ? "cmdk-portfolio-group"
                              : section.id === "pinned"
                                ? "cmdk-pinned-group"
                                : section.id === "notes"
                                  ? "cmdk-notes-group"
                                  : section.id === "alerts"
                                    ? "cmdk-alerts-section"
                                    : undefined
                        }
                      >
                        <div className="flex items-center justify-between gap-2 px-2.5 pb-1 pt-1">
                          <div className="al-eyebrow">{section.label}</div>
                          {section.id === "recent" ? (
                            <button
                              type="button"
                              onClick={clearRecentItems}
                              title="Clear recent inspections"
                              className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:bg-[var(--al-hover)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                            >
                              Clear
                            </button>
                          ) : section.id === "book" ? (
                            <button
                              type="button"
                              data-testid="cmdk-book-clear-btn"
                              onClick={handleClearBookFilter}
                              title="Clear portfolio book filter"
                              className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:bg-[var(--al-hover)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                            >
                              Clear
                            </button>
                          ) : section.id === "pinned" ? (
                            <button
                              type="button"
                              data-testid="cmdk-pinned-clear-btn"
                              onClick={handleClearPinnedItems}
                              title="Clear all pinned stock ideas"
                              className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:bg-[var(--al-hover)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                            >
                              Clear
                            </button>
                          ) : null}
                        </div>
                        <div className="space-y-1">
                          {section.entries.map(({ item, flatIndex }) => {
                            const selected = flatIndex === clampedIndex;
                            const Icon = item.icon;
                            const isBookItem = item.group === "book";
                            const isPinnedItem = item.group === "pinned";
                            const isNoteItem = item.group === "notes";
                            const isAlertItem =
                              item.group === "alerts" && Boolean(item.alertRule);
                            const alertMeta = item.alertRule
                              ? alertKindBadgeMeta(item.alertRule.kind)
                              : null;
                            const isTicker =
                              (item.group === "tickers" && !item.highlight) ||
                              (item.group === "recent" && Boolean(item.tickerSymbol)) ||
                              (item.group === "book" && Boolean(item.tickerSymbol)) ||
                              (item.group === "portfolio" && Boolean(item.tickerSymbol)) ||
                              (item.group === "pinned" && Boolean(item.tickerSymbol)) ||
                              isAlertItem;
                            const liveSnapshot = item.tickerSymbol
                              ? signalSnapshots.get(item.tickerSymbol)
                              : undefined;
                            const liveBadgeMeta = liveSnapshot
                              ? signalBadgeStyle(liveSnapshot.signal)
                              : null;
                            const LiveSignalIcon = liveBadgeMeta?.icon ?? null;
                            const pairSnapshots = item.comparePair
                              ? item.comparePair
                                  .map((symbol) => {
                                    const snapshot = signalSnapshots.get(symbol);
                                    return snapshot ? { symbol, snapshot } : null;
                                  })
                                  .filter(
                                    (
                                      entry,
                                    ): entry is { symbol: string; snapshot: SignalSnapshot } =>
                                      entry !== null,
                                  )
                              : [];

                            const rowClasses = cn(
                              "group flex w-full min-w-0 items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left",
                              "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                              selected
                                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] shadow-sm dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                : item.highlight
                                  ? "border-[var(--al-gold)]/45 bg-[#fef9eb]/60 text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] dark:bg-[#241d0c]/60 dark:hover:bg-[#241d0c]"
                                  : "border-transparent bg-transparent text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/45 hover:bg-[var(--al-hover)]",
                            );

                            const innerContent = (
                              <>
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                  <span
                                    className={cn(
                                      "flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150",
                                      isAlertItem
                                        ? ""
                                        : selected ||
                                            item.highlight ||
                                            isBookItem ||
                                            isPinnedItem ||
                                            isNoteItem
                                          ? "border-[var(--al-gold)]/55 bg-white text-[#7c5a00] dark:bg-[#161e2e] dark:text-[#f5d57a]"
                                          : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] group-hover:border-[var(--al-gold)]/40 group-hover:text-[var(--al-gold)]",
                                    )}
                                    style={
                                      isAlertItem && alertMeta
                                        ? {
                                            backgroundColor: alertMeta.bg,
                                            color: alertMeta.iconColor,
                                            borderColor: alertMeta.border,
                                          }
                                        : undefined
                                    }
                                  >
                                    <Icon
                                      className={cn(
                                        "size-4",
                                        isPinnedItem && "fill-current",
                                      )}
                                      style={
                                        isBookItem || isPinnedItem || isNoteItem
                                          ? { color: "var(--al-gold)" }
                                          : undefined
                                      }
                                      aria-hidden
                                    />
                                  </span>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={cn(
                                          "truncate text-sm font-semibold",
                                          isTicker && "font-mono tracking-tight",
                                          item.highlight && !selected && "text-[var(--al-gold)]",
                                        )}
                                      >
                                        {item.label}
                                      </span>
                                      {isAlertItem && alertMeta ? (
                                        <span
                                          className="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wider"
                                          style={{
                                            backgroundColor: alertMeta.bg,
                                            color: alertMeta.fg,
                                            borderColor: alertMeta.border,
                                          }}
                                        >
                                          {alertMeta.label}
                                        </span>
                                      ) : (
                                        item.badge && (
                                          <span
                                            className={cn(
                                              "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                                              item.badge === "HKEX" ||
                                                item.badge === "Compare" ||
                                                item.badge === "PORTFOLIO" ||
                                                item.badge === "HELD" ||
                                                item.badge === "Demo" ||
                                                item.badge === "Reset"
                                                ? "border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] text-[var(--al-gold)]"
                                                : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                                            )}
                                          >
                                            {item.badge}
                                          </span>
                                        )
                                      )}
                                      {liveSnapshot && liveBadgeMeta && LiveSignalIcon && (
                                        <span
                                          data-testid={
                                            item.tickerSymbol
                                              ? `cmd-ticker-signal-${item.tickerSymbol}`
                                              : undefined
                                          }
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
                                      {pairSnapshots.map(({ symbol, snapshot }) => {
                                        const pairMeta = signalBadgeStyle(snapshot.signal);
                                        const PairIcon = pairMeta.icon;
                                        return (
                                          <span
                                            key={symbol}
                                            data-testid={`cmd-pair-signal-${symbol}`}
                                            title={
                                              snapshot.confidence != null
                                                ? `${symbol} latest signal: ${snapshot.signal}${snapshot.conviction != null ? ` · Conviction ${Math.round(snapshot.conviction)}/5` : ""} · ${Math.round(snapshot.confidence <= 1 ? snapshot.confidence * 100 : snapshot.confidence)}% evidence`
                                                : `${symbol} latest signal: ${snapshot.signal}`
                                            }
                                            className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase leading-none tracking-wider"
                                            style={{
                                              backgroundColor: pairMeta.bg,
                                              color: pairMeta.fg,
                                              borderColor: pairMeta.border,
                                            }}
                                          >
                                            <PairIcon className="size-2.5 shrink-0" aria-hidden />
                                            <span>
                                              {symbol} {snapshot.signal}
                                            </span>
                                            {snapshot.conviction != null ? (
                                              <span className="tabular-nums opacity-85">
                                                · {Math.round(snapshot.conviction)}/5
                                              </span>
                                            ) : null}
                                          </span>
                                        );
                                      })}
                                    </div>
                                    {isAlertItem && item.alertRule ? (
                                      <p className="flex items-center gap-1.5 truncate text-xs text-[var(--al-on-surface-muted)]">
                                        <span className="shrink-0 font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                                          {formatAlertDirectionPrice(item.alertRule)}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span className="truncate">
                                          {item.alertRule.label}
                                        </span>
                                      </p>
                                    ) : (
                                      item.subtitle && (
                                        <p
                                          className={cn(
                                            "truncate text-xs",
                                            selected
                                              ? "text-[#7c5a00]/85 dark:text-[#f5d57a]/85"
                                              : "text-[var(--al-on-surface-muted)]",
                                          )}
                                        >
                                          {item.subtitle}
                                        </p>
                                      )
                                    )}
                                  </div>
                                </div>

                                <span
                                  className={cn(
                                    "flex shrink-0 items-center transition-all duration-150",
                                    selected
                                      ? "translate-x-0 text-[#7c5a00] opacity-100 dark:text-[#f5d57a]"
                                      : "text-[var(--al-on-surface-muted)] opacity-40 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)] group-hover:opacity-100",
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
                                  data-testid={item.testId}
                                  href={item.href}
                                  onMouseEnter={() => setActiveIndex(flatIndex)}
                                  onClick={() => {
                                    playDeskSound("tick");
                                    recordRecentItem(item);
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
                                data-testid={item.testId}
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
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-[var(--al-on-surface-muted)] dark:border-slate-700 dark:bg-[#0f172a]">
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
                    Try{" "}
                    <span className="font-mono font-semibold text-[var(--al-gold)]">
                      AVGO
                    </span>{" "}
                    or{" "}
                    <span className="font-mono font-semibold text-[var(--al-gold)]">
                      NVDA vs MSFT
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
