"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { BellRing, NotebookPen } from "lucide-react";

import {
  sanitizeThesisPreview,
  stripInlineMarkupAndSourceTags,
} from "@/lib/citations";
import {
  type LevelAlertRule,
  useLevelAlerts,
} from "@/lib/level-alerts-store";
import { marketForTicker } from "@/lib/market-context";
import {
  normalizePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
} from "@/lib/portfolio-store";
import { useTickerNote } from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

const HOVER_INTENT_DELAY_MS = 250;
const PEEK_CARD_WIDTH = 320;
const PEEK_ESTIMATED_HEIGHT = 180;
const PEEK_VIEWPORT_MARGIN = 12;
const PEEK_ANCHOR_GAP = 8;
const GAP_THRESHOLD_PCT = 3.0;
const ALERT_PROXIMITY_THRESHOLD = 0.02;
const FLOAT_EPSILON = 1e-9;

const KNOWN_COMPANY_NAMES: Record<string, string> = {
  NVDA: "NVIDIA",
  MSFT: "Microsoft",
  LLY: "Eli Lilly",
  TSLA: "Tesla",
  TSM: "TSMC",
  AMD: "AMD",
  AAPL: "Apple",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  GOOG: "Alphabet",
  META: "Meta",
  AVGO: "Broadcom",
  NFLX: "Netflix",
  JPM: "JPMorgan Chase",
  INTC: "Intel",
  XOM: "ExxonMobil",
  SLB: "SLB",
  BAC: "Bank of America",
  SMCI: "Super Micro Computer",
  CEG: "Constellation Energy",
  KEYS: "Keysight Technologies",
  LITE: "Lumentum Holdings",
  ANET: "Arista Networks",
  "0700.HK": "Tencent 騰訊",
  "9988.HK": "Alibaba 阿里巴巴",
  "1299.HK": "AIA 友邦",
  "0005.HK": "HSBC 滙豐",
  "3690.HK": "Meituan 美團",
  "9618.HK": "JD.com 京東",
  "1810.HK": "Xiaomi 小米",
  "1398.HK": "ICBC 工商銀行",
  "0388.HK": "HKEX 香港交易所",
  "0941.HK": "China Mobile 中國移動",
  "9999.HK": "NetEase 網易",
  "2318.HK": "Ping An 中國平安",
  "1211.HK": "BYD 比亞迪",
  "0981.HK": "SMIC 中芯國際",
  "9888.HK": "Baidu 百度",
};

export interface TickerHoverPeekProps {
  ticker: string;
  displayName?: string | null;
  market?: "us" | "hk" | string;
  signal?: string | null;
  conviction?: number | null;
  evidenceScore?: number | null;
  spotPrice?: number | null;
  changePct?: number | null;
  thesis?: string | null;
  deskSummary?: string | null;
  disabled?: boolean;
  className?: string;
  footerHint?: string;
  children: React.ReactNode;
}

export interface HoverPeekPosition {
  top: number;
  left: number;
  placement: "below" | "above";
}

type SignalTone = "bullish" | "bearish" | "muted";

function resolveSignalTone(
  raw: string | null | undefined,
): { label: string; tone: SignalTone } | null {
  const upper = (raw ?? "").trim().toUpperCase();
  if (!upper) return null;
  if (upper === "BULLISH" || upper === "BUY") {
    return { label: upper, tone: "bullish" };
  }
  if (upper === "BEARISH" || upper === "SELL") {
    return { label: upper, tone: "bearish" };
  }
  return { label: upper, tone: "muted" };
}

function signalBadgeBorderClass(tone: SignalTone): string {
  if (tone === "bullish") {
    return "border-emerald-300 dark:border-emerald-800";
  }
  if (tone === "bearish") {
    return "border-rose-300 dark:border-rose-800";
  }
  return "border-[var(--al-outline)]";
}

function signalBadgeStyle(tone: SignalTone): React.CSSProperties {
  if (tone === "bullish") {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
    };
  }
  if (tone === "bearish") {
    return {
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
    };
  }
  return {
    backgroundColor: "var(--al-gray-bg)",
    color: "var(--al-gray-fg)",
  };
}

export function normalizeEvidencePct(
  score: number | null | undefined,
): number | null {
  if (typeof score !== "number" || !Number.isFinite(score) || score < 0) {
    return null;
  }
  const pct = score <= 1 ? score * 100 : score;
  return Math.round(Math.max(0, Math.min(100, pct)));
}

const PEEK_METADATA_FIELD_PATTERN =
  "(?:ticker|symbol|company|stock|signal|verdict|action|posture|conviction|horizon|price|date|analyst|author|source|report|sector|role|objective|rating|confidence|market|exchange|currency)";

const PEEK_LEADING_FIELD_PREFIX_RE = new RegExp(
  `^${PEEK_METADATA_FIELD_PATTERN}\\s*[:=]\\s*[^—–|;·\\n]{1,40}?(?:\\s*[—–|;·]\\s*|\\s+-\\s+|:\\s+)`,
  "i",
);

const PEEK_LEADING_SECTION_PREFIX_RE =
  /^(?:analysis|thesis|summary|overview|headline|one[- ]line|takeaway|conclusion|rationale)\s*(?:[:=–—]\s*|\s+-\s+)/i;

const PEEK_EXTRA_METADATA_STUB_RE =
  /^(?:action|analysis)\s*(?:[:=–—]\s*|\s+-\s+|\s*-\s+)(?:(?:[^.!?\n]|\.(?=\S)){0,40}\.?)$/i;

const PEEK_BARE_EXTRA_LABEL_RE =
  /^(?:action|analysis|overview|headline|one[- ]line|takeaway|conclusion|rationale)\s*[:=\-–—]?$/i;

const PEEK_DESK_SUMMARY_STUB_RE = new RegExp(
  `^${PEEK_METADATA_FIELD_PATTERN}\\s*[:=–—]`,
  "i",
);

function unwrapPeekMarkdown(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/|#)[^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s*(?<!\[)\[S?\d{1,2}\](?!\()/gi, "");
}

function sanitizePeekThesisLine(line: string): string {
  let current = stripInlineMarkupAndSourceTags(unwrapPeekMarkdown(line))
    .replace(/^\s*(?:#{1,6}\s+|>\s+|[-*•–—]\s+)+/, "")
    .trim();

  for (let pass = 0; pass < 4 && current; pass += 1) {
    const afterField = current.replace(PEEK_LEADING_FIELD_PREFIX_RE, "").trim();
    if (afterField !== current) {
      current = afterField.replace(/^(?:\s*[—–|;·:]\s*|\s*-\s+)+/, "").trim();
      continue;
    }
    const afterSection = current
      .replace(PEEK_LEADING_SECTION_PREFIX_RE, "")
      .trim();
    if (afterSection !== current) {
      current = afterSection
        .replace(/^(?:\s*[—–|;·:]\s*|\s*-\s+)+/, "")
        .trim();
      continue;
    }
    break;
  }

  if (
    !current ||
    PEEK_EXTRA_METADATA_STUB_RE.test(current) ||
    PEEK_BARE_EXTRA_LABEL_RE.test(current)
  ) {
    return "";
  }
  return sanitizeThesisPreview(current);
}

export function sanitizePeekThesis(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleanedLines = raw
    .split(/\r?\n/)
    .map((line) => sanitizePeekThesisLine(line))
    .filter(Boolean);
  if (cleanedLines.length === 0) return "";
  return sanitizeThesisPreview(cleanedLines.join(" "));
}

function roundToOneDecimal(value: number): number {
  return (
    (Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 10)) /
    10
  );
}

function formatChangeMetric(
  changePct: number | null | undefined,
): { text: string; isGap: boolean } | null {
  if (typeof changePct !== "number" || !Number.isFinite(changePct)) {
    return null;
  }
  const rounded1 = roundToOneDecimal(changePct);
  if (rounded1 === 0) {
    return { text: "0.0%", isGap: false };
  }
  const sign = rounded1 > 0 ? "+" : "-";
  const text = `${sign}${Math.abs(rounded1).toFixed(1)}%`;
  return {
    text,
    isGap: Math.abs(rounded1) >= GAP_THRESHOLD_PCT,
  };
}

function resolveIsHkMarket(
  normalizedTicker: string,
  market?: string,
): boolean {
  const m = (market ?? "").trim().toLowerCase();
  if (m === "hk" || m === "hkex" || m === "hkd") return true;
  if (m === "us" || m === "usd") return normalizedTicker.endsWith(".HK");
  return marketForTicker(normalizedTicker) === "hk";
}

function canonicalizePersonalTicker(raw: string): string {
  const compact = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!compact) return "";
  const hkNumericMatch = compact.match(/^(\d{1,5})(?:\.HK)?$/);
  if (hkNumericMatch) {
    const num = Number.parseInt(hkNumericMatch[1], 10);
    if (Number.isFinite(num) && num > 0 && num <= 99999) {
      const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
      return `${padded}.HK`;
    }
  }
  return compact;
}

function formatSpotPrice(
  spotPrice: number | null | undefined,
  isHk: boolean,
): string | null {
  if (typeof spotPrice !== "number" || !Number.isFinite(spotPrice)) {
    return null;
  }
  const prefix = isHk ? "HK$" : "$";
  const formatted = spotPrice.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${prefix}${formatted}`;
}

export type HoverPeekBookPnlTone = "gain" | "loss" | "flat";

export interface HoverPeekBookPnl {
  pct: number;
  text: string;
  tone: HoverPeekBookPnlTone;
}

/**
 * Pure helper computing strictly percentage-only unrealized book P&L
 * (zero dollar amounts for office-screen privacy).
 */
export function computeHoverPeekBookPnl(
  avgCost: number | null | undefined,
  spotPrice: number | null | undefined,
): HoverPeekBookPnl | null {
  if (
    typeof avgCost !== "number" ||
    !Number.isFinite(avgCost) ||
    avgCost <= 0 ||
    typeof spotPrice !== "number" ||
    !Number.isFinite(spotPrice) ||
    spotPrice <= 0
  ) {
    return null;
  }
  const rawPct = ((spotPrice - avgCost) / avgCost) * 100;
  const rounded = roundToOneDecimal(rawPct);
  const pct = rounded === 0 ? 0 : rounded;
  if (pct > 0) {
    return {
      pct,
      text: `+${pct.toFixed(1)}%`,
      tone: "gain",
    };
  }
  if (pct < 0) {
    return {
      pct,
      text: `-${Math.abs(pct).toFixed(1)}%`,
      tone: "loss",
    };
  }
  return {
    pct: 0,
    text: "0.0%",
    tone: "flat",
  };
}

export type HoverPeekAlertStatus =
  | "stop_hit"
  | "target_hit"
  | "near_stop"
  | "near_target";

export interface HoverPeekAlertsSummary {
  count: number;
  stopPrice: number | null;
  targetPrice: number | null;
  levelsText: string | null;
  status: HoverPeekAlertStatus | null;
  statusLabel: string | null;
}

const ALERT_STATUS_LABEL: Readonly<Record<HoverPeekAlertStatus, string>> = {
  stop_hit: "Stop Hit",
  target_hit: "Target Hit",
  near_stop: "Near Stop",
  near_target: "Near Target",
};

const ALERT_STATUS_PILL_CLASS: Readonly<Record<HoverPeekAlertStatus, string>> = {
  stop_hit:
    "border-rose-500/45 bg-rose-50 text-rose-800 dark:border-rose-400/45 dark:bg-[#2a1219] dark:text-rose-200",
  target_hit:
    "border-emerald-500/45 bg-emerald-50 text-emerald-800 dark:border-emerald-400/45 dark:bg-[#0d241b] dark:text-emerald-200",
  near_stop:
    "border-amber-500/45 bg-amber-50 text-amber-800 dark:border-amber-400/45 dark:bg-[#241d0c] dark:text-amber-200",
  near_target:
    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
};

/**
 * Pure helper summarizing armed Stop/Target levels and live proximity/trigger
 * status for a canonical ticker using local level alerts (zero API calls).
 */
export function summarizeHoverPeekAlerts(
  alerts: readonly LevelAlertRule[],
  canonicalTicker: string,
  isHk: boolean,
  spotPrice?: number | null,
): HoverPeekAlertsSummary | null {
  const targetCanonical = canonicalizePersonalTicker(canonicalTicker);
  if (!targetCanonical || alerts.length === 0) return null;

  let count = 0;
  let stopPrice: number | null = null;
  let targetPrice: number | null = null;

  for (const alert of alerts) {
    if (canonicalizePersonalTicker(alert.ticker) !== targetCanonical) {
      continue;
    }
    count += 1;

    const price = alert.price;
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
      continue;
    }

    if (alert.kind === "stop") {
      if (stopPrice === null || price > stopPrice) {
        stopPrice = price;
      }
    } else if (alert.kind === "target") {
      if (targetPrice === null || price < targetPrice) {
        targetPrice = price;
      }
    }
  }

  if (count === 0) return null;

  const parts: string[] = [];
  if (stopPrice !== null) {
    const formattedStop = formatSpotPrice(stopPrice, isHk);
    if (formattedStop) parts.push(`Stop ${formattedStop}`);
  }
  if (targetPrice !== null) {
    const formattedTarget = formatSpotPrice(targetPrice, isHk);
    if (formattedTarget) parts.push(`Target ${formattedTarget}`);
  }
  const levelsText = parts.length > 0 ? parts.join(" · ") : null;

  let status: HoverPeekAlertStatus | null = null;
  const hasValidSpot =
    typeof spotPrice === "number" &&
    Number.isFinite(spotPrice) &&
    spotPrice > 0;

  if (hasValidSpot) {
    if (stopPrice !== null && spotPrice <= stopPrice) {
      status = "stop_hit";
    } else if (targetPrice !== null && spotPrice >= targetPrice) {
      status = "target_hit";
    } else if (
      stopPrice !== null &&
      stopPrice < spotPrice &&
      (spotPrice - stopPrice) / spotPrice <=
        ALERT_PROXIMITY_THRESHOLD + FLOAT_EPSILON
    ) {
      status = "near_stop";
    } else if (
      targetPrice !== null &&
      spotPrice < targetPrice &&
      (targetPrice - spotPrice) / spotPrice <=
        ALERT_PROXIMITY_THRESHOLD + FLOAT_EPSILON
    ) {
      status = "near_target";
    }
  }

  return {
    count,
    stopPrice,
    targetPrice,
    levelsText,
    status,
    statusLabel: status ? ALERT_STATUS_LABEL[status] : null,
  };
}

export function computeHoverPeekPosition(
  rect: Pick<DOMRect, "top" | "bottom" | "left" | "width">,
  viewportWidth: number,
  viewportHeight: number,
  cardHeight: number = PEEK_ESTIMATED_HEIGHT,
): HoverPeekPosition {
  const maxLeft = Math.max(
    PEEK_VIEWPORT_MARGIN,
    viewportWidth - PEEK_CARD_WIDTH - PEEK_VIEWPORT_MARGIN,
  );
  const left = Math.min(Math.max(rect.left, PEEK_VIEWPORT_MARGIN), maxLeft);

  const belowTop = rect.bottom + PEEK_ANCHOR_GAP;
  const overflowsBottom =
    belowTop + cardHeight > viewportHeight - PEEK_VIEWPORT_MARGIN;

  if (overflowsBottom) {
    const aboveTop = rect.top - cardHeight - PEEK_ANCHOR_GAP;
    return {
      top: Math.round(Math.max(PEEK_VIEWPORT_MARGIN, aboveTop)),
      left: Math.round(left),
      placement: "above",
    };
  }

  return {
    top: Math.round(Math.max(PEEK_VIEWPORT_MARGIN, belowTop)),
    left: Math.round(left),
    placement: "below",
  };
}

function measureAnchorRect(el: HTMLElement | null): DOMRect | null {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (
    rect.width === 0 &&
    rect.height === 0 &&
    rect.top === 0 &&
    rect.left === 0 &&
    el.firstElementChild
  ) {
    const childRect = el.firstElementChild.getBoundingClientRect();
    if (
      childRect.width !== 0 ||
      childRect.height !== 0 ||
      childRect.top !== 0 ||
      childRect.left !== 0
    ) {
      return childRect;
    }
  }
  return rect;
}

function isCoarsePointerDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

function ConvictionSegments({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(5, value));
  const label = Number.isInteger(clamped)
    ? `${clamped}/5`
    : `${clamped.toFixed(1)}/5`;

  return (
    <span
      data-testid="ticker-hover-peek-conviction"
      aria-label={`Conviction ${label}`}
      className="inline-flex shrink-0 items-center gap-1"
    >
      <svg
        width="34"
        height="6"
        viewBox="0 0 34 6"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {[0, 1, 2, 3, 4].map((idx) => {
          const isFull = idx + 1 <= clamped;
          const isPartial = !isFull && idx < clamped;
          return (
            <rect
              key={idx}
              x={idx * 7}
              y={0.5}
              width={5.5}
              height={5}
              rx={1.5}
              fill={
                isFull || isPartial
                  ? "var(--al-gold)"
                  : "var(--al-outline)"
              }
              opacity={isFull ? 1 : isPartial ? 0.55 : 0.6}
            />
          );
        })}
      </svg>
      <span className="font-mono text-[10.5px] font-semibold tabular-nums text-[var(--al-on-surface)]">
        {label}
      </span>
    </span>
  );
}

export function TickerHoverPeek({
  ticker,
  displayName,
  market,
  signal,
  conviction,
  evidenceScore,
  spotPrice,
  changePct,
  thesis,
  deskSummary,
  disabled = false,
  className,
  footerHint = "Open Desk →",
  children,
}: TickerHoverPeekProps) {
  const triggerRef = React.useRef<HTMLSpanElement | null>(null);
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const timerRef = React.useRef<number | null>(null);

  const [open, setOpen] = React.useState(false);
  const [position, setPosition] = React.useState<HoverPeekPosition | null>(
    null,
  );

  const normalizedTicker = ticker.trim().toUpperCase();
  const canonicalTicker = canonicalizePersonalTicker(normalizedTicker);
  const isHk = resolveIsHkMarket(normalizedTicker, market);
  const savedNote = useTickerNote(normalizedTicker);
  const portfolioState = usePortfolioState();
  const levelAlerts = useLevelAlerts();
  const pinnedTickers = usePinnedTickers();

  const ownedHolding = React.useMemo(() => {
    if (!canonicalTicker || portfolioState.holdings.length === 0) return null;
    const exactMatch = portfolioState.holdings.find(
      (holding) =>
        holding.shares > 0 &&
        normalizePortfolioTicker(holding.ticker) === normalizedTicker,
    );
    if (exactMatch) return exactMatch;
    return (
      portfolioState.holdings.find(
        (holding) =>
          holding.shares > 0 &&
          canonicalizePersonalTicker(normalizePortfolioTicker(holding.ticker)) ===
            canonicalTicker,
      ) ?? null
    );
  }, [portfolioState.holdings, normalizedTicker, canonicalTicker]);

  const bookPnl = React.useMemo(
    () =>
      ownedHolding
        ? computeHoverPeekBookPnl(ownedHolding.avgCost, spotPrice)
        : null,
    [ownedHolding, spotPrice],
  );

  const alertsSummary = React.useMemo(
    () =>
      summarizeHoverPeekAlerts(levelAlerts, canonicalTicker, isHk, spotPrice),
    [levelAlerts, canonicalTicker, isHk, spotPrice],
  );

  const tickerAlertsCount = alertsSummary?.count ?? 0;

  const isPinned = React.useMemo(() => {
    if (!canonicalTicker || pinnedTickers.length === 0) return false;
    return pinnedTickers.some((sym) => {
      const normalized = normalizePinnedTicker(sym);
      return (
        normalized === normalizedTicker ||
        canonicalizePersonalTicker(normalized) === canonicalTicker
      );
    });
  }, [pinnedTickers, normalizedTicker, canonicalTicker]);

  const hasPersonalContext = Boolean(
    ownedHolding || tickerAlertsCount > 0 || isPinned,
  );

  const signalTone = resolveSignalTone(signal);
  const cleanThesis = sanitizePeekThesis(thesis);
  const hasSpotPrice =
    typeof spotPrice === "number" && Number.isFinite(spotPrice);
  const shouldRenderPeek =
    !disabled &&
    normalizedTicker.length > 0 &&
    (Boolean(signalTone) || cleanThesis.length > 0 || hasSpotPrice);

  const clearPendingTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismiss = React.useCallback(() => {
    clearPendingTimer();
    setOpen(false);
  }, [clearPendingTimer]);

  const handleMouseEnter = React.useCallback(() => {
    if (!shouldRenderPeek) return;
    if (isCoarsePointerDevice()) return;
    clearPendingTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      const rect = measureAnchorRect(triggerRef.current);
      if (!rect) return;
      const nextPos = computeHoverPeekPosition(
        rect,
        window.innerWidth,
        window.innerHeight,
      );
      setPosition(nextPos);
      setOpen(true);
    }, HOVER_INTENT_DELAY_MS);
  }, [shouldRenderPeek, clearPendingTimer]);

  React.useEffect(() => {
    if (!shouldRenderPeek) {
      clearPendingTimer();
    }
  }, [shouldRenderPeek, clearPendingTimer]);

  React.useEffect(() => () => clearPendingTimer(), [clearPendingTimer]);

  const isVisible = open && shouldRenderPeek && position !== null;

  React.useEffect(() => {
    if (!isVisible) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismiss();
      }
    };
    const handleScrollOrResize = () => {
      dismiss();
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScrollOrResize, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", handleScrollOrResize, {
      passive: true,
    });
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [isVisible, dismiss]);

  // Refine vertical flip once the actual card height is measurable in browsers
  // (skipped in jsdom where offsetHeight is 0 so unit tests stay deterministic).
  React.useLayoutEffect(() => {
    if (!isVisible) return;
    const cardEl = cardRef.current;
    const anchorRect = measureAnchorRect(triggerRef.current);
    if (!cardEl || !anchorRect) return;
    const measuredHeight = cardEl.offsetHeight;
    if (measuredHeight <= 0 || measuredHeight === PEEK_ESTIMATED_HEIGHT) return;
    const refined = computeHoverPeekPosition(
      anchorRect,
      window.innerWidth,
      window.innerHeight,
      measuredHeight,
    );
    cardEl.style.top = `${refined.top}px`;
    cardEl.style.left = `${refined.left}px`;
    cardEl.dataset.placement = refined.placement;
  }, [
    isVisible,
    savedNote?.note,
    hasPersonalContext,
    alertsSummary?.levelsText,
    alertsSummary?.status,
    bookPnl?.text,
  ]);

  if (!shouldRenderPeek) {
    return <>{children}</>;
  }

  const marketBadge = isHk ? "HKEX" : "US";
  const resolvedDisplayName =
    (typeof displayName === "string" ? displayName.trim() : "") ||
    KNOWN_COMPANY_NAMES[normalizedTicker] ||
    null;

  const formattedSpot = formatSpotPrice(spotPrice, isHk);
  const changeMetric = formatChangeMetric(changePct);
  const hasConviction =
    typeof conviction === "number" &&
    Number.isFinite(conviction) &&
    conviction > 0;
  const evidencePct = normalizeEvidencePct(evidenceScore);
  const hasMetricsRow = Boolean(
    formattedSpot || changeMetric || hasConviction || evidencePct != null,
  );
  const cleanDeskSummary = (() => {
    const stripped = stripInlineMarkupAndSourceTags(deskSummary);
    if (!stripped || PEEK_DESK_SUMMARY_STUB_RE.test(stripped)) return null;
    return stripped;
  })();

  const cardPortal =
    isVisible && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={cardRef}
            data-testid="ticker-hover-peek"
            data-ticker={normalizedTicker}
            data-placement={position.placement}
            role="tooltip"
            className="fixed z-[75] w-80 overflow-hidden rounded-xl border border-slate-200 bg-white p-3 text-[var(--al-on-surface)] opacity-100 shadow-2xl dark:border-slate-700 dark:bg-[#161e2e] pointer-events-none print:hidden"
            style={{
              top: position.top,
              left: position.left,
              opacity: 1,
              isolation: "isolate",
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
              style={{
                background:
                  "linear-gradient(90deg, var(--al-gold), var(--al-gold-light))",
              }}
            />

            {/* Row 1: Identity + Market Badge + Restrained Signal Pill */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-mono text-sm font-bold tracking-tight text-[var(--al-on-surface)]">
                    {normalizedTicker}
                  </span>
                  <span
                    data-testid="ticker-hover-peek-market"
                    className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)] dark:border-slate-700 dark:bg-[#1e293b]"
                  >
                    {marketBadge}
                  </span>
                </div>
                {resolvedDisplayName ? (
                  <div className="mt-0.5 truncate text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                    {resolvedDisplayName}
                  </div>
                ) : null}
              </div>
              {signalTone ? (
                <span
                  data-testid="ticker-hover-peek-signal"
                  data-signal-tone={signalTone.tone}
                  className={cn(
                    "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase leading-tight tracking-wider",
                    signalBadgeBorderClass(signalTone.tone),
                  )}
                  style={signalBadgeStyle(signalTone.tone)}
                >
                  {signalTone.label}
                </span>
              ) : null}
            </div>

            {/* Row 2: Metrics Strip */}
            {hasMetricsRow ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-[#1e293b]">
                <div className="flex items-center gap-1.5">
                  {formattedSpot ? (
                    <span
                      data-testid="ticker-hover-peek-spot"
                      className="font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]"
                    >
                      {formattedSpot}
                    </span>
                  ) : null}
                  {changeMetric ? (
                    changeMetric.isGap ? (
                      <span
                        data-testid="ticker-hover-peek-gap"
                        className="inline-flex shrink-0 items-center rounded-full border border-amber-300 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums dark:border-amber-800"
                        style={{
                          backgroundColor: "var(--al-amber-bg)",
                          color: "var(--al-amber-fg)",
                        }}
                      >
                        {`Gap ${changeMetric.text}`}
                      </span>
                    ) : (
                      <span
                        data-testid="ticker-hover-peek-change"
                        className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
                      >
                        {changeMetric.text}
                      </span>
                    )
                  ) : null}
                </div>
                {hasConviction || evidencePct != null ? (
                  <div className="flex items-center gap-2">
                    {hasConviction && typeof conviction === "number" ? (
                      <ConvictionSegments value={conviction} />
                    ) : null}
                    {evidencePct != null ? (
                      <span
                        data-testid="ticker-hover-peek-evidence"
                        className="font-mono text-[10.5px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
                      >
                        {`Evid ${evidencePct}%`}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Row 2.5: Zero-API-call Personal Portfolio, Alerts & Pin Context Strip */}
            {hasPersonalContext ? (
              <div
                data-testid="hover-peek-personal-strip"
                className="mt-2 flex flex-wrap items-center gap-1.5"
              >
                {ownedHolding ? (
                  <span
                    data-testid="hover-peek-in-book"
                    className="inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/35 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-emerald-800 dark:border-emerald-400/35 dark:bg-[#0f2922] dark:text-emerald-200"
                  >
                    {`In Book · ${ownedHolding.shares.toLocaleString("en-US")} sh`}
                    {bookPnl ? (
                      <>
                        {" "}
                        <span
                          data-testid="hover-peek-in-book-pnl"
                          data-tone={bookPnl.tone}
                          className={cn(
                            "font-mono font-bold tabular-nums",
                            bookPnl.tone === "gain"
                              ? "text-emerald-700 dark:text-emerald-300"
                              : bookPnl.tone === "loss"
                                ? "text-rose-700 dark:text-rose-300"
                                : "text-slate-600 dark:text-slate-300",
                          )}
                        >
                          {`· ${bookPnl.text}`}
                        </span>
                      </>
                    ) : null}
                  </span>
                ) : null}
                {tickerAlertsCount > 0 ? (
                  <span
                    data-testid="hover-peek-alerts"
                    className="inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  >
                    <BellRing className="size-2.5 shrink-0" aria-hidden="true" />
                    <span>
                      {`${tickerAlertsCount} ${tickerAlertsCount === 1 ? "Alert" : "Alerts"}`}
                    </span>
                  </span>
                ) : null}
                {alertsSummary?.status && alertsSummary.statusLabel ? (
                  <span
                    data-testid="hover-peek-alert-status"
                    data-status={alertsSummary.status}
                    className={cn(
                      "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none",
                      ALERT_STATUS_PILL_CLASS[alertsSummary.status],
                    )}
                  >
                    {alertsSummary.statusLabel}
                  </span>
                ) : null}
                {isPinned ? (
                  <span
                    data-testid="hover-peek-pinned"
                    className="inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  >
                    ★ Pinned
                  </span>
                ) : null}
                {alertsSummary?.levelsText ? (
                  <span
                    data-testid="hover-peek-alerts-levels"
                    className="basis-full truncate font-mono text-[10px] font-semibold leading-tight tabular-nums text-[var(--al-on-surface-muted)]"
                  >
                    {alertsSummary.levelsText}
                  </span>
                ) : null}
              </div>
            ) : null}

            {/* Row 3: Sanitized 1-2 line thesis preview */}
            {cleanThesis ? (
              <p
                data-testid="ticker-hover-peek-thesis"
                className="mt-2 line-clamp-2 text-[11.5px] leading-snug text-[var(--al-on-surface-muted)]"
              >
                {cleanThesis}
              </p>
            ) : null}

            {/* Row 4: Private personal investment note snippet (when saved) */}
            {savedNote ? (
              <div
                data-testid="hover-peek-note"
                className="mt-2 flex min-w-0 items-center gap-1.5 rounded-lg border border-amber-600/35 bg-[#fef9eb] px-2 py-1 text-[11px] leading-snug text-[var(--al-on-surface)] dark:border-[#d4af37]/40 dark:bg-[#241d0c]"
              >
                <NotebookPen
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 line-clamp-1 break-words">
                  <span className="font-semibold text-[var(--al-on-surface)]">
                    My note:
                  </span>{" "}
                  <span className="text-[var(--al-on-surface-muted)]">
                    {savedNote.note}
                  </span>
                </span>
              </div>
            ) : null}

            {/* Footer */}
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200 pt-1.5 text-[10px] text-[var(--al-on-surface-muted)] dark:border-slate-700">
              {cleanDeskSummary ? (
                <span
                  data-testid="ticker-hover-peek-desk-summary"
                  className="min-w-0 truncate font-mono font-medium"
                >
                  {cleanDeskSummary}
                </span>
              ) : null}
              <span
                data-testid="ticker-hover-peek-footer-hint"
                className={cn(
                  "shrink-0 whitespace-nowrap font-medium",
                  !cleanDeskSummary && "ml-auto",
                )}
              >
                {footerHint}
              </span>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={dismiss}
        onMouseDown={dismiss}
        onClick={dismiss}
        className={cn("inline-flex max-w-full", className)}
      >
        {children}
      </span>
      {cardPortal}
    </>
  );
}
