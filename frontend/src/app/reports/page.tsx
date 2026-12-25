"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Briefcase,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  Gauge,
  NotebookPen,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";

import * as api from "@/lib/api";
import type { MarketSectorCatalogItem } from "@/lib/api";
import type { ReportSummary, Signal, SignalCard } from "@/types/api";
import {
  sanitizeThesisPreview,
  stripInlineMarkupAndSourceTags,
} from "@/lib/citations";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { playDeskSound } from "@/lib/desk-audio";
import {
  useMagneticPointerProps,
  type MagneticPointerProps,
} from "@/lib/magnetic-hover";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
  type PortfolioHolding,
} from "@/lib/portfolio-store";
import {
  normalizePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  normalizeNoteTicker,
  useTickerNotes,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";
import { InstantThesisPulseModal } from "@/components/InstantThesisPulseModal";
import {
  sortReportSummaries,
  type ReportTableSortMode,
} from "@/components/ReportTable";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/StateMessage";
import { Pill, type PillVariant } from "@/components/primitives";
import { HubSubNav } from "@/components/HubSubNav";
import { RESEARCH_SUB_NAV } from "@/lib/hub-nav";
import {
  useMarket,
  MARKET_LABELS,
  marketForTicker,
  type MarketId,
} from "@/lib/market-context";

const PAGE_SIZE = 15;
const DEFAULT_VISIBLE_REPORT_CARDS = 6;

type ArchiveScope = "all" | MarketId;
type ValidationFilter = "all" | "passed" | "warnings" | "failed";

const SCOPE_OPTIONS: ReadonlyArray<{
  key: ArchiveScope;
  label: string;
  testId: string;
}> = [
  { key: "all", label: "All", testId: "reports-scope-all" },
  { key: "us", label: "US", testId: "reports-scope-us" },
  { key: "hk", label: "HKEX", testId: "reports-scope-hk" },
];

const ARCHIVE_SORT_OPTIONS: ReadonlyArray<{
  mode: ReportTableSortMode;
  label: string;
  testId: string;
}> = [
  { mode: "newest", label: "Newest", testId: "reports-page-sort-newest" },
  {
    mode: "confidence",
    label: "Confidence",
    testId: "reports-page-sort-confidence",
  },
  { mode: "news", label: "News", testId: "reports-page-sort-news" },
];

const STANCE_DOT_COLOR: Record<Signal, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-neutral)",
};

interface SectorTickerRule {
  market: MarketId;
  ids: readonly string[];
  keywords: readonly string[];
  tickers: readonly string[];
}

const SECTOR_TICKER_RULES: readonly SectorTickerRule[] = [
  {
    market: "us",
    ids: ["ai_semiconductors", "us_semiconductors", "semiconductors", "ai_compute"],
    keywords: ["semiconductor", "chip", "gpu", "foundry", "ai & semi"],
    tickers: [
      "NVDA",
      "TSM",
      "AVGO",
      "AMD",
      "ASML",
      "SMCI",
      "ARM",
      "MU",
      "QCOM",
      "INTC",
      "TXN",
      "MRVL",
      "CEG",
    ],
  },
  {
    market: "us",
    ids: ["cloud_enterprise", "cloud_software", "software", "cloud"],
    keywords: ["cloud", "software", "enterprise", "saas", "cybersecurity"],
    tickers: [
      "MSFT",
      "ORCL",
      "CRM",
      "ADBE",
      "AMZN",
      "GOOGL",
      "PLTR",
      "CRWD",
      "PANW",
      "NET",
      "IBM",
      "SAP",
      "TEAM",
      "NOW",
      "SNOW",
      "DDOG",
    ],
  },
  {
    market: "us",
    ids: ["us_technology", "technology"],
    keywords: ["technology", "big tech"],
    tickers: [
      "AAPL",
      "MSFT",
      "NVDA",
      "AVGO",
      "ORCL",
      "CRM",
      "AMD",
      "ADBE",
      "CSCO",
      "DELL",
      "IBM",
      "PLTR",
      "CRWD",
      "PANW",
    ],
  },
  {
    market: "us",
    ids: ["us_health_care", "healthcare_biotech", "healthcare", "biotech", "pharma"],
    keywords: ["health", "biotech", "pharma", "glp", "medical", "life science"],
    tickers: [
      "LLY",
      "UNH",
      "JNJ",
      "MRK",
      "ABBV",
      "PFE",
      "TMO",
      "NVO",
      "MRNA",
      "BSX",
      "HIMS",
      "TEM",
      "RXRX",
    ],
  },
  {
    market: "us",
    ids: ["us_communication", "communication", "media"],
    keywords: ["communication", "telecom", "media", "social", "streaming"],
    tickers: ["META", "GOOGL", "GOOG", "NFLX", "DIS", "TMUS", "VZ", "T", "RDDT", "ASTS"],
  },
  {
    market: "us",
    ids: [
      "us_consumer_discretionary",
      "consumer_discretionary",
      "ev_autonomy",
      "consumer",
    ],
    keywords: ["consumer", "discretionary", "retail", "ev", "autonomy", "auto"],
    tickers: ["AMZN", "TSLA", "HD", "MCD", "NKE", "LOW", "SBUX", "COST", "WMT"],
  },
  {
    market: "us",
    ids: ["us_financials", "financials", "banks"],
    keywords: ["financial", "bank", "fintech", "insurance", "capital market"],
    tickers: ["JPM", "BAC", "GS", "MS", "WFC", "BLK", "C", "V", "MA", "COIN", "CB"],
  },
  {
    market: "us",
    ids: ["us_energy", "energy", "utilities"],
    keywords: ["energy", "oil", "gas", "nuclear", "power", "utilit"],
    tickers: [
      "XOM",
      "CVX",
      "COP",
      "SLB",
      "EOG",
      "MPC",
      "PSX",
      "CEG",
      "VST",
      "NEE",
      "CCJ",
      "OKLO",
      "SMR",
    ],
  },
  {
    market: "us",
    ids: ["us_industrials", "industrials", "space_rockets", "aerospace"],
    keywords: ["industrial", "space", "rocket", "aerospace", "defense"],
    tickers: [
      "RKLB",
      "LMT",
      "BA",
      "NOC",
      "GE",
      "CAT",
      "RTX",
      "HON",
      "UNP",
      "DE",
      "ASTS",
      "GSAT",
      "SPCE",
    ],
  },
  {
    market: "us",
    ids: ["optical_communications", "optical"],
    keywords: ["optical", "photonics", "fiber", "transceiver", "light comm"],
    tickers: ["LITE", "COHR", "CIEN", "ANET", "KEYS", "VIAV"],
  },
  {
    market: "hk",
    ids: ["hk_tech", "hk_internet", "hstech"],
    keywords: [
      "internet",
      "tech",
      "hang seng tech",
      "hstech",
      "platform",
      "gaming",
      "semiconductor",
    ],
    tickers: [
      "0700.HK",
      "9988.HK",
      "3690.HK",
      "9618.HK",
      "1810.HK",
      "9999.HK",
      "9888.HK",
      "0981.HK",
      "1211.HK",
    ],
  },
  {
    market: "hk",
    ids: ["hk_financials", "hk_banks", "hk_insurance"],
    keywords: ["financial", "bank", "insurance", "exchange", "hsce"],
    tickers: [
      "1299.HK",
      "0005.HK",
      "0388.HK",
      "2318.HK",
      "1398.HK",
      "0939.HK",
      "3988.HK",
      "1288.HK",
    ],
  },
  {
    market: "hk",
    ids: ["hk_consumer", "hk_ev", "hk_auto"],
    keywords: ["consumer", "retail", "ev", "auto", "beverage", "sport"],
    tickers: ["1211.HK", "2020.HK", "1876.HK", "0288.HK", "6862.HK", "1929.HK"],
  },
  {
    market: "hk",
    ids: ["hk_property", "hk_real_estate"],
    keywords: ["property", "real estate", "reit", "developer"],
    tickers: ["0016.HK", "0001.HK", "0688.HK", "0823.HK", "0012.HK"],
  },
  {
    market: "hk",
    ids: ["hk_energy", "hk_utilities", "hk_telecom"],
    keywords: ["energy", "utilit", "telecom", "oil", "mobile"],
    tickers: ["0883.HK", "0386.HK", "0857.HK", "0941.HK", "0002.HK", "0003.HK"],
  },
];

interface TickerDeskCoverage {
  ticker: string;
  signal: Signal;
  desks: number;
  maxConviction: number | null;
  avgConfidence: number | null;
  deskCards: SignalCard[];
  sectorContexts: string[];
}

interface ReportRowCoverage {
  market: MarketId;
  covered: TickerDeskCoverage[];
  excerpt: {
    ticker: string;
    text: string;
  } | null;
}

function normalizeSignal(raw: string | null | undefined): Signal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function statedConviction(card: SignalCard): number | null {
  if (
    card.conviction_stated === false ||
    typeof card.conviction !== "number" ||
    !Number.isFinite(card.conviction)
  ) {
    return null;
  }
  return card.conviction;
}

function confidenceToPct(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const normalized = value <= 1 ? value * 100 : value <= 10 ? value * 10 : value;
  return Math.max(0, Math.min(Math.round(normalized), 100));
}

function compareCardPriority(a: SignalCard, b: SignalCard): number {
  const convA = statedConviction(a) ?? -1;
  const convB = statedConviction(b) ?? -1;
  if (convA !== convB) return convB - convA;

  const confA = confidenceToPct(a.confidence) ?? -1;
  const confB = confidenceToPct(b.confidence) ?? -1;
  if (confA !== confB) return confB - confA;

  const tA = Date.parse(a.created_at);
  const tB = Date.parse(b.created_at);
  if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
    return tB - tA;
  }
  return b.id - a.id;
}

function inferReportMarket(report: ReportSummary): MarketId {
  const id = (report.sector_id ?? "").trim().toLowerCase();
  const name = (report.sector_name ?? "").trim().toLowerCase();
  if (
    id.startsWith("hk_") ||
    id.startsWith("hk-") ||
    id === "hstech" ||
    id === "hsi" ||
    /^hk(\b|_|-)/.test(name) ||
    name.includes("hkex") ||
    name.includes("hang seng") ||
    name.includes("hong kong")
  ) {
    return "hk";
  }
  return "us";
}

function scopeDisplayLabel(scope: ArchiveScope): string {
  if (scope === "all") return "All Markets";
  if (scope === "hk") return "HKEX";
  return MARKET_LABELS[scope].short;
}

function printScopeDisplayLabel(scope: ArchiveScope): string {
  if (scope === "all") return "All Markets";
  return scope === "hk" ? "Hong Kong (HKEX)" : "US Equities";
}

const VALIDATION_FILTER_LABELS: Record<ValidationFilter, string> = {
  all: "All statuses",
  passed: "Passed",
  warnings: "Warnings",
  failed: "Failed",
};

function buildCoverageByTicker(
  items: SignalCard[] | undefined,
): {
  coverageByTicker: Map<string, TickerDeskCoverage>;
  cardsByTicker: Map<string, SignalCard[]>;
} {
  const cardsByTicker = new Map<string, SignalCard[]>();
  for (const card of items ?? []) {
    const sym = card.ticker?.trim().toUpperCase();
    if (!sym) continue;
    const bucket = cardsByTicker.get(sym);
    if (bucket) bucket.push(card);
    else cardsByTicker.set(sym, [card]);
  }

  const coverageByTicker = new Map<string, TickerDeskCoverage>();
  for (const [ticker, cards] of cardsByTicker.entries()) {
    const sorted = [...cards].sort((a, b) => {
      const tA = Date.parse(a.created_at);
      const tB = Date.parse(b.created_at);
      if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
        return tB - tA;
      }
      return b.id - a.id;
    });

    const seenAgents = new Set<number>();
    const deskCards: SignalCard[] = [];
    for (const card of sorted) {
      if (card.agent_id != null) {
        if (seenAgents.has(card.agent_id)) continue;
        seenAgents.add(card.agent_id);
      }
      deskCards.push(card);
    }

    let bullish = 0;
    let neutral = 0;
    let bearish = 0;
    let maxConviction: number | null = null;
    let confSum = 0;
    let confCount = 0;
    const sectorContexts = new Set<string>();

    for (const card of deskCards) {
      const sig = normalizeSignal(card.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;

      const conv = statedConviction(card);
      if (conv != null && (maxConviction == null || conv > maxConviction)) {
        maxConviction = conv;
      }

      const conf = confidenceToPct(card.confidence);
      if (conf != null) {
        confSum += conf;
        confCount += 1;
      }
    }

    for (const card of cards) {
      const ctx = card.sector_context?.trim().toLowerCase();
      if (ctx) sectorContexts.add(ctx);
    }

    const signal: Signal =
      bullish > bearish && bullish >= neutral
        ? "BULLISH"
        : bearish > bullish && bearish >= neutral
          ? "BEARISH"
          : "NEUTRAL";

    coverageByTicker.set(ticker, {
      ticker,
      signal,
      desks: deskCards.length,
      maxConviction,
      avgConfidence: confCount > 0 ? Math.round(confSum / confCount) : null,
      deskCards,
      sectorContexts: [...sectorContexts],
    });
  }

  return { coverageByTicker, cardsByTicker };
}

function resolveReportCoverage(
  report: ReportSummary,
  coverageByTicker: Map<string, TickerDeskCoverage>,
  catalogByMarket: Record<MarketId, MarketSectorCatalogItem[]>,
): ReportRowCoverage {
  const reportMarket = inferReportMarket(report);
  if (coverageByTicker.size === 0) {
    return { market: reportMarket, covered: [], excerpt: null };
  }

  const sectorIdLower = (report.sector_id ?? "").trim().toLowerCase();
  const sectorNameLower = (report.sector_name ?? "").trim().toLowerCase();
  const sectorIdWords = sectorIdLower.replace(/[_-]+/g, " ");
  const haystack = `${sectorIdWords} ${sectorNameLower}`.trim();

  const candidateTickers: string[] = [];
  const seen = new Set<string>();
  const pushCandidate = (raw: string | null | undefined) => {
    const sym = (raw ?? "").trim().toUpperCase();
    if (!sym || seen.has(sym)) return;
    seen.add(sym);
    candidateTickers.push(sym);
  };

  // 1. Live sector catalog match (exact id, exact name, or clean name overlap)
  const catalogItems = catalogByMarket[reportMarket] ?? [];
  for (const item of catalogItems) {
    const catId = item.id.trim().toLowerCase();
    const catName = item.name.trim().toLowerCase();
    const exactMatch = catId === sectorIdLower || catName === sectorNameLower;
    const overlapMatch =
      !exactMatch &&
      catName.length >= 4 &&
      (sectorNameLower.includes(catName) || catName.includes(sectorNameLower));
    if (exactMatch || overlapMatch) {
      for (const sym of item.constituents ?? []) {
        pushCandidate(sym);
      }
    }
  }

  // 2. Curated sector ID match (exact)
  for (const rule of SECTOR_TICKER_RULES) {
    if (rule.market !== reportMarket) continue;
    if (rule.ids.includes(sectorIdLower)) {
      for (const sym of rule.tickers) pushCandidate(sym);
    }
  }

  // 3. Curated keyword match across sector_id and sector_name
  for (const rule of SECTOR_TICKER_RULES) {
    if (rule.market !== reportMarket) continue;
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      for (const sym of rule.tickers) pushCandidate(sym);
    }
  }

  // 4. Signal card sector_context or direct symbol mention match
  for (const [ticker, cov] of coverageByTicker.entries()) {
    if (marketForTicker(ticker) !== reportMarket) continue;
    const lowerTicker = ticker.toLowerCase();
    if (
      (sectorNameLower.includes(lowerTicker) ||
        sectorIdLower.includes(lowerTicker)) &&
      lowerTicker.length >= 3
    ) {
      pushCandidate(ticker);
      continue;
    }
    const ctxMatch = cov.sectorContexts.some((ctx) => {
      if (
        (sectorIdLower && ctx.includes(sectorIdLower)) ||
        (sectorIdWords.length >= 4 && ctx.includes(sectorIdWords)) ||
        (sectorNameLower.length >= 4 && ctx.includes(sectorNameLower))
      ) {
        return true;
      }
      return ctx.length >= 4 && haystack.includes(ctx);
    });
    if (ctxMatch) pushCandidate(ticker);
  }

  // Keep only covered tickers matching this report's market, ranked by desk depth & conviction
  const ranked = candidateTickers
    .map((ticker, discoveryIndex) => {
      if (marketForTicker(ticker) !== reportMarket) return null;
      const cov = coverageByTicker.get(ticker);
      return cov ? { cov, discoveryIndex } : null;
    })
    .filter(
      (
        item,
      ): item is { cov: TickerDeskCoverage; discoveryIndex: number } =>
        item !== null,
    )
    .sort(
      (a, b) =>
        b.cov.desks - a.cov.desks ||
        (b.cov.maxConviction ?? -1) - (a.cov.maxConviction ?? -1) ||
        (b.cov.avgConfidence ?? -1) - (a.cov.avgConfidence ?? -1) ||
        a.discoveryIndex - b.discoveryIndex,
    )
    .map(({ cov }) => cov);

  const covered = ranked.slice(0, 3);

  // Pick the highest-conviction covered card for the 1-line desk thesis excerpt
  const excerptPool = (covered.length > 0 ? covered : ranked)
    .flatMap((cov) => cov.deskCards)
    .sort(compareCardPriority);

  let excerpt: ReportRowCoverage["excerpt"] = null;
  for (const card of excerptPool) {
    const cleaned = sanitizeThesisPreview(card.one_line);
    if (cleaned) {
      excerpt = {
        ticker: card.ticker.trim().toUpperCase(),
        text: cleaned,
      };
      break;
    }
  }
  if (!excerpt) {
    for (const card of excerptPool) {
      const cleaned = sanitizeThesisPreview(card.key_catalyst);
      if (cleaned) {
        excerpt = {
          ticker: card.ticker.trim().toUpperCase(),
          text: cleaned,
        };
        break;
      }
    }
  }

  return {
    market: reportMarket,
    covered,
    excerpt,
  };
}

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function validationBucket(
  status: string | null,
): "passed" | "warnings" | "failed" | "other" {
  if (!status) return "other";
  const s = status.toLowerCase();
  if (s.includes("fail")) return "failed";
  if (s.includes("warn")) return "warnings";
  if (s.includes("pass")) return "passed";
  return "other";
}

function validationVariant(status: string | null): PillVariant {
  const bucket = validationBucket(status);
  if (bucket === "passed") return "green";
  if (bucket === "warnings") return "amber";
  if (bucket === "failed") return "red";
  return "gray";
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function formatIsoDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const trimmed = iso.trim();
  if (!trimmed) return "—";
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toISOString().slice(0, 10);
}

function buildArchiveDigestMarkdown(params: {
  scopeLabel: string;
  reports: ReportSummary[];
  coverageById: Map<number, ReportRowCoverage>;
  snapshotDate: string;
}): string {
  const { scopeLabel, reports, coverageById, snapshotDate } = params;
  let passedCount = 0;
  let warningCount = 0;
  for (const report of reports) {
    const bucket = validationBucket(report.validation_status);
    if (bucket === "passed") passedCount += 1;
    else if (bucket === "warnings") warningCount += 1;
  }

  const countLabel = `${reports.length} ${reports.length === 1 ? "report" : "reports"}`;
  const lines: string[] = [
    `# MarketPulse Research Archive Digest (${scopeLabel} · ${snapshotDate})`,
    "",
    `${countLabel} · ${passedCount} passed · ${warningCount} with warnings`,
    "",
    "| Date | Market | Sector / Title | Validation | Covered Tickers |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const report of reports) {
    const coverage = coverageById.get(report.id);
    const rowMarket = coverage?.market ?? inferReportMarket(report);
    const marketCell = rowMarket === "hk" ? "HKEX" : "US";
    const dateCell = escapeMarkdownCell(formatIsoDate(report.created_at));
    const titleRaw =
      stripInlineMarkupAndSourceTags(report.sector_name) ||
      stripInlineMarkupAndSourceTags(report.sector_id.replaceAll("_", " ")) ||
      `Report #${report.id}`;
    const titleCell = escapeMarkdownCell(titleRaw);

    const statusLabel =
      stripInlineMarkupAndSourceTags(report.validation_status) || "unvalidated";
    const scoreSuffix =
      typeof report.confidence_score === "number" &&
      Number.isFinite(report.confidence_score)
        ? ` · ${report.confidence_score}/10`
        : "";
    const validationCell = escapeMarkdownCell(`${statusLabel}${scoreSuffix}`);

    const covered = coverage?.covered ?? [];
    const tickersCell =
      covered.length > 0
        ? escapeMarkdownCell(
            covered
              .map((item) => `${item.ticker} (${item.signal})`)
              .join(", "),
          )
        : "—";

    lines.push(
      `| ${dateCell} | ${marketCell} | ${titleCell} | ${validationCell} | ${tickersCell} |`,
    );
  }

  lines.push("");
  lines.push(
    "> Generated by MarketPulse · Citation-audited research archive · Not financial advice.",
  );

  return lines.join("\n");
}

function confidenceBarColor(score: number | null): string {
  if (score == null) return "var(--al-on-surface-muted)";
  if (score >= 7) return "var(--al-green-bold)";
  if (score >= 5) return "var(--al-amber-bold)";
  return "var(--al-red-bold)";
}

function ConfidenceMicroBar({ score }: { score: number | null }) {
  const pct =
    score != null ? Math.max(0, Math.min(100, (score / 10) * 100)) : 0;

  return (
    <div className="inline-flex items-center gap-2">
      <div
        className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full"
        style={{ background: "var(--al-bar-track)" }}
        aria-hidden
      >
        <div
          className="al-bar-fill-smooth h-full rounded-full"
          style={{
            width: `${pct}%`,
            background: confidenceBarColor(score),
          }}
        />
      </div>
      <span
        className="tabular-nums text-xs font-semibold"
        style={{
          color:
            score != null
              ? "var(--al-on-surface)"
              : "var(--al-on-surface-muted)",
        }}
      >
        {score != null ? `${score}/10` : "no score"}
      </span>
    </div>
  );
}

function ArchiveScopeToggle({
  activeScope,
  onChange,
}: {
  activeScope: ArchiveScope;
  onChange: (next: ArchiveScope) => void;
}) {
  return (
    <div
      data-testid="reports-market-scope"
      role="group"
      aria-label="Filter reports by market scope"
      className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-0.5"
    >
      {SCOPE_OPTIONS.map((option) => {
        const active = activeScope === option.key;
        return (
          <button
            key={option.key}
            type="button"
            data-testid={option.testId}
            aria-pressed={active}
            data-active={active ? "true" : "false"}
            onClick={() => onChange(option.key)}
            className={
              active
                ? "cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                : "cursor-pointer rounded-full border border-transparent px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            }
            style={
              active
                ? {
                    color: "var(--al-gold)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                    background:
                      "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-elevated))",
                  }
                : undefined
            }
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function normalizeReportTickerKey(raw: string): string {
  const norm = normalizePortfolioTicker(raw);
  if (!norm) return "";
  const hkShort = /^(\d{1,3})\.HK$/.exec(norm);
  return hkShort ? `${hkShort[1].padStart(4, "0")}.HK` : norm;
}

function formatHoldingShares(shares: number): string {
  return Number.isInteger(shares)
    ? shares.toLocaleString("en-US")
    : shares.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function ReportRow({
  report,
  coverage,
  showMarketBadge,
  reviewedTickers,
  holdingByTicker,
  pinnedTickerSet,
  noteByTicker,
  onOpenBrief,
  onTogglePin,
  staggerIndex,
  magneticProps,
}: {
  report: ReportSummary;
  coverage: ReportRowCoverage;
  showMarketBadge: boolean;
  reviewedTickers: ReadonlySet<string>;
  holdingByTicker: ReadonlyMap<string, PortfolioHolding>;
  pinnedTickerSet: ReadonlySet<string>;
  noteByTicker: ReadonlyMap<string, TickerNoteEntry>;
  onOpenBrief: (ticker: string) => void;
  onTogglePin: (ticker: string) => void;
  staggerIndex: number;
  magneticProps: MagneticPointerProps<HTMLDivElement>;
}) {
  const { covered, excerpt, market: rowMarket } = coverage;
  const cappedStaggerIdx = Math.min(Math.max(0, staggerIndex), 8);

  return (
    <div
      data-testid="report-archive-row"
      data-report-id={report.id}
      {...magneticProps}
      className="al-magnetic-card al-stagger-in al-print-block min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] transition-colors duration-150"
      style={{ "--stagger-idx": cappedStaggerIdx } as CSSProperties}
    >
      <Link
        href={`/reports/${report.id}`}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-[var(--al-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--al-gold)]/55 sm:grid-cols-[minmax(0,1fr)_148px_124px_auto]"
      >
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-semibold transition-colors group-hover:text-[var(--al-gold)]">
              {report.sector_name}
            </span>
            {showMarketBadge ? (
              <span className="shrink-0 rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                {rowMarket === "hk" ? "HKEX" : "US"}
              </span>
            ) : null}
          </div>
          <div
            className="mt-0.5 text-xs"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {fmtDateTime(report.created_at)}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 sm:hidden">
            <ConfidenceMicroBar score={report.confidence_score} />
            <Pill variant={validationVariant(report.validation_status)}>
              {report.validation_status ?? "unvalidated"}
            </Pill>
            <span
              className="tabular-nums text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {report.news_used} news
            </span>
          </div>
        </div>

        <div className="hidden sm:flex sm:items-center">
          <ConfidenceMicroBar score={report.confidence_score} />
        </div>

        <div className="hidden sm:flex sm:items-center">
          <Pill variant={validationVariant(report.validation_status)}>
            {report.validation_status ?? "unvalidated"}
          </Pill>
        </div>

        <div
          className="flex items-center justify-end gap-2 text-xs"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <span className="hidden tabular-nums sm:inline">
            {report.news_used} news
          </span>
          <Pill variant="gray">{report.status}</Pill>
          <ChevronRight
            className="size-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
            aria-hidden
          />
        </div>
      </Link>

      {covered.length > 0 ? (
        <div
          className="flex min-w-0 max-w-full flex-col gap-2 border-t px-4 py-2.5"
          style={{
            borderColor:
              "color-mix(in srgb, var(--al-outline) 70%, transparent)",
            background:
              "color-mix(in srgb, var(--al-surface-elevated) 45%, transparent)",
          }}
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1.5">
            {covered.map((item) => {
              const reviewed = reviewedTickers.has(item.ticker);
              const dotColor = STANCE_DOT_COLOR[item.signal];
              const tickerKey = normalizeReportTickerKey(item.ticker);
              const holding = tickerKey
                ? holdingByTicker.get(tickerKey)
                : undefined;
              const savedNote = tickerKey
                ? noteByTicker.get(tickerKey)
                : undefined;
              const isPinned = Boolean(
                tickerKey && pinnedTickerSet.has(tickerKey),
              );

              return (
                <div
                  key={item.ticker}
                  className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1"
                >
                  <button
                    type="button"
                    data-testid={`report-row-brief-${report.id}-${item.ticker}`}
                    data-signal={item.signal}
                    data-reviewed={reviewed ? "true" : "false"}
                    onClick={() => onOpenBrief(item.ticker)}
                    aria-label={`Open 30-second instant brief for ${item.ticker} (${item.signal} consensus${reviewed ? ", reviewed today" : ""})`}
                    title={`Open 30s brief for ${item.ticker} · ${item.signal} (${item.desks} ${item.desks === 1 ? "desk" : "desks"})${reviewed ? " · Reviewed today" : ""}`}
                    className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-0.5 text-[11px] transition-all duration-150 hover:border-[var(--al-gold)]/60 hover:bg-[var(--al-surface-elevated)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                  >
                    <span
                      aria-hidden="true"
                      data-stance-dot={item.signal}
                      className="inline-block size-2 shrink-0 rounded-full"
                      style={{
                        background: dotColor,
                        boxShadow: `0 0 0 2px color-mix(in srgb, ${dotColor} 20%, transparent)`,
                      }}
                    />
                    <span className="font-mono font-bold text-[var(--al-on-surface)]">
                      {item.ticker}
                    </span>
                    {reviewed ? (
                      <span
                        data-testid={`report-row-reviewed-${report.id}-${item.ticker}`}
                        aria-hidden="true"
                        className="text-[10px] font-bold leading-none text-[var(--al-on-surface-muted)]"
                      >
                        ✓
                      </span>
                    ) : null}
                    <span
                      className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold"
                      style={{ color: "var(--al-gold)" }}
                    >
                      <Zap className="size-2.5 shrink-0" aria-hidden="true" />
                      30s
                    </span>
                  </button>

                  {holding ? (
                    <span
                      data-testid={`report-in-book-${item.ticker}`}
                      title={`${item.ticker} held in Personal Portfolio (${formatHoldingShares(holding.shares)} sh)`}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/40 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-emerald-800 dark:border-emerald-500/40 dark:bg-[#10261f] dark:text-emerald-300"
                    >
                      <Briefcase
                        className="size-2.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{`In Book · ${formatHoldingShares(holding.shares)} sh`}</span>
                    </span>
                  ) : null}

                  {savedNote ? (
                    <span
                      data-testid={`report-note-badge-${item.ticker}`}
                      title={savedNote.note}
                      aria-label={`Private note for ${item.ticker}: ${savedNote.note}`}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[10px] font-semibold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    >
                      <NotebookPen
                        className="size-2.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Note</span>
                    </span>
                  ) : null}

                  <button
                    type="button"
                    data-testid={`report-pin-btn-${item.ticker}`}
                    aria-pressed={isPinned}
                    aria-label={
                      isPinned
                        ? `Unpin ${item.ticker} from Pinned Ideas`
                        : `Pin ${item.ticker} to Pinned Ideas`
                    }
                    title={
                      isPinned
                        ? `Unpin ${item.ticker} from Pinned Ideas`
                        : `Pin ${item.ticker} to Pinned Ideas`
                    }
                    onClick={() => onTogglePin(item.ticker)}
                    className={cn(
                      "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold leading-none transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                      isPinned
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                    )}
                  >
                    <span>{isPinned ? "★ Pinned" : "★ Pin"}</span>
                  </button>
                </div>
              );
            })}
          </div>

          {excerpt ? (
            <p
              data-testid={`report-row-excerpt-${report.id}`}
              className="min-w-0 max-w-full truncate text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
              title={`${excerpt.ticker}: ${excerpt.text}`}
            >
              <span className="font-mono font-semibold text-[var(--al-on-surface)]">
                {excerpt.ticker}:
              </span>{" "}
              {excerpt.text}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function ReportsPage() {
  const { market } = useMarket();
  const [scopeOverride, setScopeOverride] = useState<{
    baseMarket: MarketId;
    scope: ArchiveScope;
  } | null>(null);
  const activeScope: ArchiveScope =
    scopeOverride && scopeOverride.baseMarket === market
      ? scopeOverride.scope
      : market;

  const currentScopeKey = `${market}:${activeScope}`;
  const [pagination, setPagination] = useState<{
    scopeKey: string;
    page: number;
  }>({ scopeKey: currentScopeKey, page: 1 });
  const [validationFilter, setValidationFilter] =
    useState<ValidationFilter>("all");
  const [sortMode, setSortMode] = useState<ReportTableSortMode>("newest");
  const [searchQuery, setSearchQuery] = useState("");
  const [inBookOnly, setInBookOnly] = useState(false);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [notedOnly, setNotedOnly] = useState(false);
  const [expandedCardsForFilter, setExpandedCardsForFilter] = useState<
    string | null
  >(null);
  const [activeBriefTicker, setActiveBriefTicker] = useState<string | null>(
    null,
  );
  const [blitzTickerQueue, setBlitzTickerQueue] = useState<string[] | null>(
    null,
  );
  const [copiedDigest, setCopiedDigest] = useState(false);
  const copyDigestTimerRef = useRef<number | null>(null);
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const portfolioState = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();
  const magneticRowProps = useMagneticPointerProps<HTMLDivElement>();

  const holdingByTicker = useMemo(() => {
    const map = new Map<string, PortfolioHolding>();
    for (const holding of portfolioState.holdings) {
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const key = normalizeReportTickerKey(holding.ticker);
      if (key && !map.has(key)) {
        map.set(key, holding);
      }
    }
    return map;
  }, [portfolioState.holdings]);

  const pinnedTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const raw of pinnedTickers) {
      const key = normalizeReportTickerKey(normalizePinnedTicker(raw));
      if (key) set.add(key);
    }
    return set;
  }, [pinnedTickers]);

  const noteByTicker = useMemo(() => {
    const map = new Map<string, TickerNoteEntry>();
    for (const [rawKey, entry] of Object.entries(tickerNotes)) {
      if (!entry?.note?.trim()) continue;
      const key = normalizeReportTickerKey(
        normalizeNoteTicker(entry.ticker || rawKey),
      );
      if (key && !map.has(key)) {
        map.set(key, entry);
      }
    }
    return map;
  }, [tickerNotes]);

  useEffect(() => {
    return () => {
      if (copyDigestTimerRef.current !== null) {
        window.clearTimeout(copyDigestTimerRef.current);
        copyDigestTimerRef.current = null;
      }
    };
  }, []);

  const page = pagination.scopeKey === currentScopeKey ? pagination.page : 1;
  const queryMarket: MarketId | undefined =
    activeScope === "all" ? undefined : activeScope;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["reports", { page, market: queryMarket ?? "all" }],
    queryFn: () =>
      api.fetchReports({
        page,
        page_size: PAGE_SIZE,
        market: queryMarket,
      }),
  });

  const canFetchSignals = typeof api.fetchSignals === "function";
  const { data: liveSignals } = useQuery({
    queryKey: ["reports", "live-signals"],
    queryFn: () => api.fetchSignals({ page: 1, page_size: 100 }),
    enabled: canFetchSignals,
    staleTime: 60_000,
    retry: false,
  });

  const canFetchCatalog = typeof api.fetchMarketSectorCatalog === "function";
  const { data: usCatalog } = useQuery({
    queryKey: ["market-sector-catalog", "us"],
    queryFn: () => api.fetchMarketSectorCatalog("us"),
    enabled: canFetchCatalog && (activeScope === "us" || activeScope === "all"),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const { data: hkCatalog } = useQuery({
    queryKey: ["market-sector-catalog", "hk"],
    queryFn: () => api.fetchMarketSectorCatalog("hk"),
    enabled: canFetchCatalog && (activeScope === "hk" || activeScope === "all"),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const canFetchAgents = typeof api.fetchAgents === "function";
  const { data: agentsData } = useQuery({
    queryKey: ["agents"],
    queryFn: () => api.fetchAgents(),
    enabled: canFetchAgents,
    staleTime: 60_000,
    retry: false,
  });

  const { coverageByTicker, cardsByTicker } = useMemo(
    () => buildCoverageByTicker(liveSignals?.items),
    [liveSignals?.items],
  );

  const agentNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const agent of agentsData ?? []) {
      if (agent.id != null && agent.name) {
        map.set(agent.id, agent.name);
      }
    }
    return map;
  }, [agentsData]);

  const catalogByMarket = useMemo<Record<MarketId, MarketSectorCatalogItem[]>>(
    () => ({
      us: usCatalog?.sectors ?? [],
      hk: hkCatalog?.sectors ?? [],
    }),
    [usCatalog?.sectors, hkCatalog?.sectors],
  );

  const reportCoverageById = useMemo(() => {
    const map = new Map<number, ReportRowCoverage>();
    for (const report of data?.items ?? []) {
      map.set(
        report.id,
        resolveReportCoverage(report, coverageByTicker, catalogByMarket),
      );
    }
    return map;
  }, [data?.items, coverageByTicker, catalogByMarket]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const health = useMemo(() => {
    const items = data?.items ?? [];
    let passed = 0;
    let warnings = 0;
    let failed = 0;
    let scoreSum = 0;
    let scoredCount = 0;

    for (const report of items) {
      const bucket = validationBucket(report.validation_status);
      if (bucket === "passed") passed += 1;
      else if (bucket === "warnings") warnings += 1;
      else if (bucket === "failed") failed += 1;

      if (typeof report.confidence_score === "number") {
        scoreSum += report.confidence_score;
        scoredCount += 1;
      }
    }

    const passedPct =
      items.length > 0 ? Math.round((passed / items.length) * 100) : 0;
    const avgConfidence = scoredCount > 0 ? scoreSum / scoredCount : null;

    return {
      totalOnPage: items.length,
      passed,
      warnings,
      failed,
      passedPct,
      avgConfidence,
      scoredCount,
    };
  }, [data]);

  const {
    inBookReportCount,
    pinnedReportCount,
    notedReportCount,
    reportPersonalMetaById,
  } = useMemo(() => {
    const items = data?.items ?? [];
    let ownedReports = 0;
    let pinnedReports = 0;
    let notedReports = 0;
    const metaMap = new Map<
      number,
      { hasInBook: boolean; hasPinned: boolean; hasNoted: boolean }
    >();

    for (const report of items) {
      const covered = reportCoverageById.get(report.id)?.covered ?? [];
      let hasInBook = false;
      let hasPinned = false;
      let hasNoted = false;

      for (const item of covered) {
        const key = normalizeReportTickerKey(item.ticker);
        const noteKey = normalizeReportTickerKey(
          normalizeNoteTicker(item.ticker),
        );
        if (key && !hasInBook && holdingByTicker.has(key)) {
          hasInBook = true;
        }
        if (key && !hasPinned && pinnedTickerSet.has(key)) {
          hasPinned = true;
        }
        if (noteKey && !hasNoted && noteByTicker.has(noteKey)) {
          hasNoted = true;
        }
        if (hasInBook && hasPinned && hasNoted) break;
      }

      if (hasInBook) ownedReports += 1;
      if (hasPinned) pinnedReports += 1;
      if (hasNoted) notedReports += 1;
      metaMap.set(report.id, { hasInBook, hasPinned, hasNoted });
    }

    return {
      inBookReportCount: ownedReports,
      pinnedReportCount: pinnedReports,
      notedReportCount: notedReports,
      reportPersonalMetaById: metaMap,
    };
  }, [
    data?.items,
    reportCoverageById,
    holdingByTicker,
    pinnedTickerSet,
    noteByTicker,
  ]);

  const effectiveInBookOnly = inBookOnly && inBookReportCount > 0;
  const effectivePinnedOnly = pinnedOnly && pinnedReportCount > 0;
  const effectiveNotedOnly = notedOnly && notedReportCount > 0;

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    return items.filter((report) => {
      if (
        validationFilter !== "all" &&
        validationBucket(report.validation_status) !== validationFilter
      ) {
        return false;
      }
      const personalMeta = reportPersonalMetaById.get(report.id);
      if (effectiveInBookOnly && !personalMeta?.hasInBook) {
        return false;
      }
      if (effectivePinnedOnly && !personalMeta?.hasPinned) {
        return false;
      }
      if (effectiveNotedOnly && !personalMeta?.hasNoted) {
        return false;
      }
      if (!normalizedQuery) return true;
      const coveredTickers =
        reportCoverageById
          .get(report.id)
          ?.covered.map((item) => item.ticker) ?? [];
      const haystack = [
        report.sector_name,
        report.sector_id.replaceAll("_", " "),
        report.validation_status ?? "",
        report.status ?? "",
        ...coveredTickers,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [
    data,
    validationFilter,
    effectiveInBookOnly,
    effectivePinnedOnly,
    effectiveNotedOnly,
    normalizedQuery,
    reportCoverageById,
    reportPersonalMetaById,
  ]);

  const sortedFilteredItems = useMemo(() => {
    if (sortMode === "newest") {
      let alreadyChronologicalDesc = true;
      for (let i = 1; i < filteredItems.length; i += 1) {
        const prevMs = Date.parse(filteredItems[i - 1].created_at ?? "");
        const currMs = Date.parse(filteredItems[i].created_at ?? "");
        const prevScore = Number.isFinite(prevMs)
          ? prevMs
          : Number.NEGATIVE_INFINITY;
        const currScore = Number.isFinite(currMs)
          ? currMs
          : Number.NEGATIVE_INFINITY;
        if (prevScore < currScore) {
          alreadyChronologicalDesc = false;
          break;
        }
      }
      if (alreadyChronologicalDesc) {
        return filteredItems;
      }
    }
    return sortReportSummaries(filteredItems, sortMode);
  }, [filteredItems, sortMode]);

  const cardsFilterSignature = [
    activeScope,
    validationFilter,
    sortMode,
    effectiveInBookOnly,
    effectivePinnedOnly,
    effectiveNotedOnly,
    normalizedQuery,
    page,
    sortedFilteredItems.length,
  ].join("|");

  const showAllCards = expandedCardsForFilter === cardsFilterSignature;

  const visibleReportItems = useMemo(
    () =>
      showAllCards ||
      sortedFilteredItems.length <= DEFAULT_VISIBLE_REPORT_CARDS
        ? sortedFilteredItems
        : sortedFilteredItems.slice(0, DEFAULT_VISIBLE_REPORT_CARDS),
    [sortedFilteredItems, showAllCards],
  );

  const filteredCoveredTickers = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const report of sortedFilteredItems) {
      const meta = reportCoverageById.get(report.id);
      for (const item of meta?.covered ?? []) {
        const sym = item.ticker.trim().toUpperCase();
        if (!sym || seen.has(sym) || !cardsByTicker.has(sym)) continue;
        seen.add(sym);
        out.push(sym);
      }
    }
    return out;
  }, [sortedFilteredItems, reportCoverageById, cardsByTicker]);

  const filterChips: ReadonlyArray<{
    key: ValidationFilter;
    label: string;
    count: number;
  }> = [
    { key: "all", label: "All", count: health.totalOnPage },
    { key: "passed", label: "Passed", count: health.passed },
    { key: "warnings", label: "Warnings", count: health.warnings },
    { key: "failed", label: "Failed", count: health.failed },
  ];

  const defaultTicker =
    (activeScope === "all" ? market : activeScope) === "hk"
      ? "0700.HK"
      : "NVDA";

  function handleScopeChange(nextScope: ArchiveScope) {
    if (nextScope !== activeScope) {
      playDeskSound("tick");
    }
    setScopeOverride({ baseMarket: market, scope: nextScope });
    setPagination({ scopeKey: `${market}:${nextScope}`, page: 1 });
    setExpandedCardsForFilter(null);
  }

  function setPageForScope(nextPage: number) {
    if (nextPage !== page) {
      playDeskSound("tick");
    }
    setPagination({ scopeKey: currentScopeKey, page: nextPage });
    setExpandedCardsForFilter(null);
  }

  function handleToggleShowAllCards() {
    playDeskSound("tick");
    setExpandedCardsForFilter((prev) =>
      prev === cardsFilterSignature ? null : cardsFilterSignature,
    );
  }

  function handleOpenBrief(ticker: string) {
    const sym = ticker.trim().toUpperCase();
    if (!sym) return;
    setBlitzTickerQueue(null);
    setActiveBriefTicker(sym);
  }

  function handleBlitzFiltered() {
    if (filteredCoveredTickers.length === 0) return;
    const snapshot = [...filteredCoveredTickers];
    playDeskSound("tick");
    setBlitzTickerQueue(snapshot);
    setActiveBriefTicker(snapshot[0]);
  }

  function handleCloseBrief() {
    setActiveBriefTicker(null);
    setBlitzTickerQueue(null);
  }

  function handleTogglePin(ticker: string) {
    const sym = normalizeReportTickerKey(normalizePinnedTicker(ticker));
    if (!sym) return;
    togglePinnedTicker(sym);
    playDeskSound("tick");
  }

  const activeScopeLabel = scopeDisplayLabel(activeScope);
  const printScopeLabel = printScopeDisplayLabel(activeScope);
  const printValidationLabel = VALIDATION_FILTER_LABELS[validationFilter];
  const printDateStamp = new Date().toISOString().slice(0, 10);

  function handlePrintReports() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  function clearCopiedDigestFeedback() {
    if (copyDigestTimerRef.current !== null) {
      window.clearTimeout(copyDigestTimerRef.current);
      copyDigestTimerRef.current = null;
    }
    setCopiedDigest(false);
  }

  function handleSortChange(nextMode: ReportTableSortMode) {
    setSortMode(nextMode);
    setExpandedCardsForFilter(null);
    clearCopiedDigestFeedback();
    playDeskSound("tick");
  }

  async function handleCopyDigest() {
    if (sortedFilteredItems.length === 0) return;
    const snapshotDate = new Date().toISOString().slice(0, 10);
    const markdown = buildArchiveDigestMarkdown({
      scopeLabel: activeScopeLabel,
      reports: sortedFilteredItems,
      coverageById: reportCoverageById,
      snapshotDate,
    });
    const copied = await copyTextToClipboard(markdown);
    if (copied) {
      setCopiedDigest(true);
      if (copyDigestTimerRef.current !== null) {
        window.clearTimeout(copyDigestTimerRef.current);
      }
      copyDigestTimerRef.current = window.setTimeout(() => {
        setCopiedDigest(false);
        copyDigestTimerRef.current = null;
      }, 2000);
    }
  }

  return (
    <div className="min-w-0 max-w-full space-y-6">
      {/* Print-Only Institutional Archive Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="reports-print-masthead"
        aria-label="Research reports archive print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Research Reports Archive
          </div>
          <span
            suppressHydrationWarning
            className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
          >
            {printDateStamp}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Market:
            </strong>{" "}
            {printScopeLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Validation:
            </strong>{" "}
            {printValidationLabel}
            {effectiveInBookOnly ? " · In Book" : ""}
            {effectivePinnedOnly ? " · Pinned" : ""}
            {effectiveNotedOnly ? " · Noted" : ""}
            {searchQuery.trim() ? ` · "${searchQuery.trim()}"` : ""}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Visible:
            </strong>{" "}
            {sortedFilteredItems.length}{" "}
            {sortedFilteredItems.length === 1 ? "report" : "reports"}
            {totalPages > 1 ? ` · Page ${page}/${totalPages}` : ""}
          </span>
        </div>
      </section>

      <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow">Report archive</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Recent Reports</h1>
          <p
            data-testid="reports-header-subtitle"
            className="mt-2 max-w-3xl text-sm leading-6"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Archived runs with validation status and confidence.
          </p>
        </div>
        <Pill variant="gold" className="shrink-0 self-start md:self-auto">
          <FileText className="size-3.5" aria-hidden /> {activeScopeLabel} ·{" "}
          {data?.total ?? "—"} archived
        </Pill>
      </header>

      {isError ? (
        <ErrorState
          title="Failed to load reports"
          detail={String(error)}
          onRetry={() => refetch()}
        />
      ) : null}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : data && data.items.length > 0 ? (
        <div className="space-y-4">
          {/* Compact Archive Health Strip */}
          <section
            aria-label="Archive health"
            className="al-print-block grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <div className="flex items-center justify-between gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-3 shadow-[var(--al-shadow-premium)]">
              <div className="min-w-0">
                <div className="al-metric-chip-label">Total archived</div>
                <div className="al-metric-chip-value mt-0.5 tabular-nums">
                  {data.total}
                </div>
                <div className="al-metric-chip-sub">
                  {totalPages > 1
                    ? `${data.items.length} on page ${page}`
                    : activeScope === "all"
                      ? "US & HKEX runs"
                      : `${activeScopeLabel} runs`}
                </div>
              </div>
              <FileText
                className="size-5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-3 shadow-[var(--al-shadow-premium)]">
              <div className="min-w-0">
                <div className="al-metric-chip-label">Passed validation</div>
                <div className="al-metric-chip-value mt-0.5 flex items-baseline gap-1.5 tabular-nums">
                  <span>{health.passed}</span>
                  <span
                    className="text-xs font-semibold"
                    style={{ color: "var(--al-green-bold)" }}
                  >
                    {health.passedPct}%
                  </span>
                </div>
                <div className="al-metric-chip-sub">
                  {health.passed} of {health.totalOnPage} on page
                </div>
              </div>
              <ShieldCheck
                className="size-5 shrink-0"
                style={{ color: "var(--al-green-bold)" }}
                aria-hidden
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-3 shadow-[var(--al-shadow-premium)]">
              <div className="min-w-0">
                <div className="al-metric-chip-label">Avg confidence</div>
                <div className="al-metric-chip-value mt-0.5 tabular-nums">
                  {health.avgConfidence != null
                    ? `${health.avgConfidence.toFixed(1)}/10`
                    : "—"}
                </div>
                <div className="al-metric-chip-sub">
                  {health.scoredCount > 0
                    ? `${health.scoredCount} scored`
                    : "No scores"}
                </div>
              </div>
              <Gauge
                className="size-5 shrink-0"
                style={{ color: confidenceBarColor(health.avgConfidence) }}
                aria-hidden
              />
            </div>
          </section>

          {/* Archive Search, Market Scope Toggle & Quick Validation Filter Chips */}
          <div className="flex min-w-0 max-w-full flex-col gap-3 print:hidden lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative w-full min-w-0 sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2"
                  style={{ color: "var(--al-on-surface-muted)" }}
                  aria-hidden
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setExpandedCardsForFilter(null);
                  }}
                  placeholder="Search archived memos by sector..."
                  aria-label="Search archived memos by sector"
                  className="w-full min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] py-2 pl-9 pr-8 text-xs text-[var(--al-on-surface)] outline-none transition-colors placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)]/25 sm:text-sm"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setExpandedCardsForFilter(null);
                    }}
                    aria-label="Clear archive search"
                    className="absolute right-2 top-1/2 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center">
                <ArchiveScopeToggle
                  activeScope={activeScope}
                  onChange={handleScopeChange}
                />
              </div>
            </div>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Filter reports by validation status"
              >
                {filterChips.map((chip) => {
                  const active = validationFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => {
                        if (validationFilter !== chip.key) {
                          playDeskSound("tick");
                        }
                        setValidationFilter(chip.key);
                        setExpandedCardsForFilter(null);
                      }}
                      data-active={active ? "true" : undefined}
                      aria-pressed={active}
                      className="al-chip-btn"
                    >
                      <span>{chip.label}</span>
                      <span
                        className="tabular-nums opacity-80"
                        aria-label={`${chip.count} reports`}
                      >
                        {chip.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {data.items.length > 1 ? (
                <div
                  data-testid="reports-page-sort-bar"
                  role="group"
                  aria-label="Sort report archive"
                  className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  <span className="mr-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                    Sort
                  </span>
                  {ARCHIVE_SORT_OPTIONS.map((option) => {
                    const active = sortMode === option.mode;
                    return (
                      <button
                        key={option.mode}
                        type="button"
                        data-testid={option.testId}
                        data-active={active ? "true" : "false"}
                        aria-pressed={active}
                        onClick={() => handleSortChange(option.mode)}
                        className={cn(
                          "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                          active
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {inBookReportCount > 0 ||
              pinnedReportCount > 0 ||
              notedReportCount > 0 ? (
                <div
                  data-testid="reports-personal-filters"
                  role="group"
                  aria-label="Filter reports by personal workspace"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
                >
                  {inBookReportCount > 0 ? (
                    <button
                      type="button"
                      data-testid="reports-filter-in-book"
                      data-active={effectiveInBookOnly ? "true" : "false"}
                      aria-pressed={effectiveInBookOnly}
                      title="Show only reports covering holdings in your Personal Portfolio"
                      onClick={() => {
                        playDeskSound("tick");
                        setInBookOnly((prev) => !prev);
                        setExpandedCardsForFilter(null);
                      }}
                      className={cn(
                        "print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                        effectiveInBookOnly
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                      )}
                    >
                      <Briefcase
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{`In Book (${inBookReportCount})`}</span>
                    </button>
                  ) : null}

                  {pinnedReportCount > 0 ? (
                    <button
                      type="button"
                      data-testid="reports-filter-pinned"
                      data-active={effectivePinnedOnly ? "true" : "false"}
                      aria-pressed={effectivePinnedOnly}
                      title="Show only reports covering your Pinned Stock Ideas"
                      onClick={() => {
                        playDeskSound("tick");
                        setPinnedOnly((prev) => !prev);
                        setExpandedCardsForFilter(null);
                      }}
                      className={cn(
                        "print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                        effectivePinnedOnly
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                      )}
                    >
                      <span>{`★ Pinned (${pinnedReportCount})`}</span>
                    </button>
                  ) : null}

                  {notedReportCount > 0 ? (
                    <button
                      type="button"
                      data-testid="reports-filter-noted"
                      data-active={effectiveNotedOnly ? "true" : "false"}
                      aria-pressed={effectiveNotedOnly}
                      title="Show only reports covering tickers with your saved Private Notes"
                      onClick={() => {
                        playDeskSound("tick");
                        setNotedOnly((prev) => !prev);
                        setExpandedCardsForFilter(null);
                      }}
                      className={cn(
                        "print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                        effectiveNotedOnly
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                      )}
                    >
                      <NotebookPen
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{`Noted (${notedReportCount})`}</span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              {filteredCoveredTickers.length > 0 ? (
                <button
                  type="button"
                  data-testid="reports-blitz-filtered-btn"
                  onClick={handleBlitzFiltered}
                  title={`Open 30s Instant Thesis Blitz across ${filteredCoveredTickers.length} unique covered ${filteredCoveredTickers.length === 1 ? "ticker" : "tickers"} in the filtered reports`}
                  className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
                >
                  <Zap className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{`Blitz Filtered (${filteredCoveredTickers.length})`}</span>
                </button>
              ) : null}

              <button
                type="button"
                data-testid="reports-copy-digest-btn"
                onClick={handleCopyDigest}
                disabled={sortedFilteredItems.length === 0}
                title={
                  sortedFilteredItems.length === 0
                    ? "No visible reports to copy"
                    : `Copy ${sortedFilteredItems.length} visible ${sortedFilteredItems.length === 1 ? "report" : "reports"} as Markdown archive digest`
                }
                className="al-chip-btn max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                style={
                  copiedDigest
                    ? {
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {copiedDigest ? (
                  <span>✓ Copied digest</span>
                ) : (
                  <>
                    <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Copy Archive Digest</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="reports-print-btn"
                onClick={handlePrintReports}
                disabled={sortedFilteredItems.length === 0}
                title={
                  sortedFilteredItems.length === 0
                    ? "No visible reports to print"
                    : `Print or save ${sortedFilteredItems.length} visible ${sortedFilteredItems.length === 1 ? "report" : "reports"} as PDF`
                }
                className="al-chip-btn max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              >
                <Printer className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Print / PDF</span>
              </button>
            </div>
          </div>

          {/* Report List */}
          {sortedFilteredItems.length > 0 ? (
            <div className="min-w-0 max-w-full space-y-3">
              <section
                key={`${activeScope}:${validationFilter}:${sortMode}:${effectiveInBookOnly}:${effectivePinnedOnly}:${effectiveNotedOnly}:${page}`}
                className="space-y-2.5"
              >
                {visibleReportItems.map((report, idx) => (
                  <ReportRow
                    key={report.id}
                    report={report}
                    coverage={
                      reportCoverageById.get(report.id) ?? {
                        market: inferReportMarket(report),
                        covered: [],
                        excerpt: null,
                      }
                    }
                    showMarketBadge={activeScope === "all"}
                    reviewedTickers={reviewedTickers}
                    holdingByTicker={holdingByTicker}
                    pinnedTickerSet={pinnedTickerSet}
                    noteByTicker={noteByTicker}
                    onOpenBrief={handleOpenBrief}
                    onTogglePin={handleTogglePin}
                    staggerIndex={idx}
                    magneticProps={magneticRowProps}
                  />
                ))}
              </section>

              {sortedFilteredItems.length > DEFAULT_VISIBLE_REPORT_CARDS ? (
                <div
                  data-testid="reports-cards-pagination-bar"
                  className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-white px-4 py-2.5 text-xs shadow-xs dark:bg-[#161e2e]"
                >
                  <span
                    className="min-w-0 font-medium tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {`Showing ${visibleReportItems.length} of ${sortedFilteredItems.length} reports`}
                  </span>
                  <button
                    type="button"
                    data-testid="reports-toggle-all-cards"
                    aria-expanded={showAllCards}
                    onClick={handleToggleShowAllCards}
                    className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
                  >
                    <span>
                      {showAllCards
                        ? `Show top ${DEFAULT_VISIBLE_REPORT_CARDS}`
                        : `Show all ${sortedFilteredItems.length}`}
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-3.5 shrink-0 transition-transform duration-150",
                        showAllCards && "rotate-180",
                      )}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-6 py-10 text-center shadow-[var(--al-shadow-premium)]">
              <p
                className="text-sm"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {effectiveInBookOnly ||
                effectivePinnedOnly ||
                effectiveNotedOnly ? (
                  <>
                    No reports match{" "}
                    <strong className="text-foreground">
                      {[
                        effectiveInBookOnly ? "In Book" : null,
                        effectivePinnedOnly ? "Pinned" : null,
                        effectiveNotedOnly ? "Noted" : null,
                        validationFilter !== "all" ? validationFilter : null,
                        searchQuery.trim()
                          ? `"${searchQuery.trim()}"`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" + ")}
                    </strong>
                    .
                  </>
                ) : searchQuery.trim() && validationFilter !== "all" ? (
                  <>
                    No reports match{" "}
                    <strong className="text-foreground">
                      &ldquo;{searchQuery.trim()}&rdquo;
                    </strong>{" "}
                    ({validationFilter}).
                  </>
                ) : searchQuery.trim() ? (
                  <>
                    No reports match{" "}
                    <strong className="text-foreground">
                      &ldquo;{searchQuery.trim()}&rdquo;
                    </strong>
                    .
                  </>
                ) : (
                  <>
                    No reports match the{" "}
                    <strong className="text-foreground">
                      {validationFilter}
                    </strong>{" "}
                    filter.
                  </>
                )}
              </p>
              <button
                type="button"
                data-testid="reports-reset-filters-btn"
                onClick={() => {
                  playDeskSound("tick");
                  setValidationFilter("all");
                  setSearchQuery("");
                  setInBookOnly(false);
                  setPinnedOnly(false);
                  setNotedOnly(false);
                  setExpandedCardsForFilter(null);
                  clearCopiedDigestFeedback();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors duration-150 hover:bg-[#fdf1cf] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#322810]"
              >
                {effectiveInBookOnly ||
                effectivePinnedOnly ||
                effectiveNotedOnly
                  ? "Reset Filters"
                  : "Show all reports"}
              </button>
            </div>
          )}
        </div>
      ) : !isError ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ArchiveScopeToggle
              activeScope={activeScope}
              onChange={handleScopeChange}
            />
          </div>

          <section
            role="status"
            aria-label="Empty report archive"
            className="al-signal-glow-gold flex flex-col items-center gap-5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-6 py-10 text-center shadow-[var(--al-shadow-premium)] sm:px-10 sm:py-12"
          >
            <div
              className="flex size-12 items-center justify-center rounded-2xl border"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 40%, var(--al-outline))",
                background:
                  "color-mix(in srgb, var(--al-gold) 12%, transparent)",
              }}
            >
              <FileText
                className="size-5"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
            </div>

            <div className="max-w-md space-y-1.5">
              <div className="al-eyebrow">{activeScopeLabel} Archive</div>
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                No reports yet
              </h2>
              <p
                data-testid="reports-empty-subtitle"
                className="text-sm leading-relaxed"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Finished analyses archive here automatically.
              </p>
            </div>

            <div
              className="grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-3"
              aria-label="What gets archived in each report"
            >
              <div
                className="flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
                style={{
                  borderColor: "var(--al-outline)",
                  background: "var(--al-surface-card)",
                  color: "var(--al-on-surface)",
                }}
              >
                <Gauge
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span>Confidence Score</span>
              </div>
              <div
                className="flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
                style={{
                  borderColor: "var(--al-outline)",
                  background: "var(--al-surface-card)",
                  color: "var(--al-on-surface)",
                }}
              >
                <ShieldCheck
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-green-bold)" }}
                  aria-hidden
                />
                <span>Validation Status</span>
              </div>
              <div
                className="flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
                style={{
                  borderColor: "var(--al-outline)",
                  background: "var(--al-surface-card)",
                  color: "var(--al-on-surface)",
                }}
              >
                <FileText
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span>Evidence Count</span>
              </div>
            </div>

            <Link
              href={`/tickers?ticker=${encodeURIComponent(defaultTicker)}`}
              className="al-gold-gradient inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <Sparkles className="size-4 shrink-0" aria-hidden />
              <span>Analyze {defaultTicker} →</span>
            </Link>
          </section>
        </div>
      ) : null}

      {totalPages > 1 ? (
        <div className="flex items-center justify-center gap-4 pt-2 print:hidden">
          <button
            type="button"
            onClick={() => setPageForScope(Math.max(1, page - 1))}
            disabled={page === 1}
            className="text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="tabular-nums text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPageForScope(Math.min(totalPages, page + 1))}
            disabled={page === totalPages}
            className="text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      ) : null}

      <InstantThesisPulseModal
        ticker={activeBriefTicker}
        cards={
          activeBriefTicker
            ? (cardsByTicker.get(activeBriefTicker) ?? [])
            : []
        }
        agentNames={agentNameById.size > 0 ? agentNameById : undefined}
        tickerQueue={blitzTickerQueue ?? filteredCoveredTickers}
        reviewedTickers={reviewedTickers}
        onToggleReviewed={toggleReviewed}
        onNavigateTicker={(next) =>
          setActiveBriefTicker(next.trim().toUpperCase())
        }
        onClose={handleCloseBrief}
      />
    </div>
  );
}
