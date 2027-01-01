/**
 * Zero-dependency 1-Click Institutional Share Card (PNG) generator.
 * Renders crisp 1200×630 Retina dark-obsidian (#0c1322) + brushed-gold (#d4af37)
 * Bloomberg/Linear-style SVG cards and rasterizes them 2× via Canvas to PNG,
 * with a graceful crisp .svg Blob download fallback when Canvas rasterization
 * is unavailable (e.g. headless/jsdom environments).
 */

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;
const RETINA_SCALE = 2;

export const SHARE_CARD_WATERMARK =
  "MarketPulse · Institutional US+HKEX Equity Desk · Not financial advice";

export const DISCIPLINE_STREAK_WATERMARK =
  "Process over FOMO · Pre-sleep discipline verified on MarketPulse · Not financial advice";

export const PORTFOLIO_HEALTH_WATERMARK =
  "Disciplined HKEX & US Portfolio Co-Pilot · MarketPulse · Not financial advice";

export const COMPARE_CARD_WATERMARK =
  "Audited 4-Desk Consensus Comparison · MarketPulse · Not financial advice";

export const DAILY_BRIEF_WATERMARK =
  "One-Click Multi-Desk Market Insight · MarketPulse · Not financial advice";

export const WEEKLY_REVIEW_WATERMARK =
  "Privacy-Safe Weekly Process Scorecard · MarketPulse · Not financial advice";

export const PERFORMANCE_PROOF_WATERMARK =
  "Illustrative fixed-slice paper simulation on audited historical calls — not financial advice";

export const PORTFOLIO_STRESS_WATERMARK =
  "marketpulse.app · Stress-tested before the gap opens";

export type ShareCardKind =
  | "plan"
  | "buy-check"
  | "scorecard"
  | "discipline-streak"
  | "portfolio-health"
  | "compare"
  | "daily-brief"
  | "weekly-review"
  | "performance-proof"
  | "stress";

export interface TradePlanShareCardLadderRung {
  multiple: 1 | 2 | 3;
  label: string;
  targetPrice: number;
  profitAmount?: number | null;
  role?: string;
}

export interface TradePlanShareCardGapStress {
  loss3: number;
  pct3: number;
  loss5: number;
  pct5: number;
  gap3Price?: number;
  gap5Price?: number;
  elevated?: boolean;
}

export interface TradePlanShareCardPayload {
  ticker: string;
  direction: "LONG" | "SHORT";
  marketLabel?: string;
  currencyPrefix: string;
  consensusSignal?: string;
  verdictLabel?: string;
  verdictStatus?: "pass" | "caution" | "flag";
  shares: number;
  boardLots?: number | null;
  boardLotSize?: number | null;
  positionCost?: number | null;
  allocationPct?: number | null;
  entryPrice: number;
  anchorLabel: string;
  stopPrice: number;
  stopPct: number;
  stopBasisLabel?: string;
  actualMaxLoss: number;
  actualRiskPct: number;
  baseTarget: number;
  basePct: number;
  rrBase: number;
  rewardBase?: number | null;
  ladderRungs?: readonly TradePlanShareCardLadderRung[];
  gapStress?: TradePlanShareCardGapStress | null;
  now?: Date;
}

export interface BuyCheckShareCardCriterion {
  id: string;
  label: string;
  status: "pass" | "caution" | "fail";
  metric: string;
  detail: string;
}

export interface BuyCheckShareCardPayload {
  ticker: string;
  companyName?: string | null;
  isHk?: boolean;
  currencyPrefix: string;
  verdict: "GO" | "WAIT_PULLBACK" | "DO_NOT_CHASE" | "PASS";
  verdictLabel?: string;
  summary?: string;
  budget: number;
  spot: number | null;
  stop: number | null;
  target: number | null;
  spotRr: number | null;
  recommendedLimitPrice: number | null;
  recommendedLimitBasis?: string | null;
  pullbackRr: number | null;
  lotSize?: number | null;
  minLotCost?: number | null;
  affordableShares: number;
  affordableLots?: number | null;
  deployedCapital: number;
  remainingBuffer: number;
  criteria: readonly BuyCheckShareCardCriterion[];
  now?: Date;
}

export interface JournalScorecardShareCardInsight {
  id?: string;
  kind: "strength" | "leak" | "rule";
  title: string;
  metric: string;
  prescription: string;
}

export interface JournalScorecardShareCardPoint {
  cumulativeR: number;
  status?: string;
}

export interface JournalScorecardShareCardPayload {
  edgeGrade: "A" | "B" | "C" | "D";
  currencyScopeLabel?: string;
  closedCount: number;
  hitTargetCount?: number;
  winRatePct: number | null;
  expectancyR: number | null;
  netR: number;
  definedStopPct: number | null;
  avgRiskPct?: number | null;
  avgPlannedRr?: number | null;
  peakR: number;
  maxDrawdownR: number;
  insights: readonly JournalScorecardShareCardInsight[];
  curvePoints?: readonly JournalScorecardShareCardPoint[];
  now?: Date;
}

export interface DisciplineStreakShareCardCell {
  dateKey: string;
  shortLabel?: string;
  stepsDone?: number;
  completed: boolean;
  level?: 0 | 1 | 2 | 3;
  isToday?: boolean;
}

export interface DisciplineStreakShareCardInput {
  currentStreakDays: number;
  bestStreakDays: number;
  completedLast30Days: number;
  consistencyPct?: number;
  completedLast7Days?: number;
  totalCompletedDays?: number;
  todayCompleted?: boolean;
  todayHktKey?: string;
  traderLabel?: string;
  cells: readonly DisciplineStreakShareCardCell[];
  now?: Date;
}

export interface PortfolioHealthTopHolding {
  ticker: string;
  market?: "HKEX" | "US";
  weightPct: number;
  pnlPct?: number | null;
  hasStop?: boolean;
}

export interface PortfolioHealthShareCardInput {
  displayCurrency: "HKD" | "USD";
  totalEquity: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  hkexPct: number;
  usPct: number;
  cashPct: number;
  protectedCount: number;
  totalHoldingsCount: number;
  overnightShock5Pct: number;
  overnightShock5Amount?: number | null;
  topHoldings: readonly PortfolioHealthTopHolding[];
  maxSingleNameTicker?: string | null;
  maxSingleNamePct?: number | null;
  fxRate?: number | null;
  maskBalances?: boolean;
  now?: Date;
}

export interface CompareSideShareCardLeg {
  ticker: string;
  companyName?: string | null;
  market?: "US" | "HKEX";
  currencyPrefix?: "$" | "HK$";
  signal?:
    | "BULLISH"
    | "NEUTRAL"
    | "BEARISH"
    | "MIXED"
    | "NONE"
    | string
    | null;
  spot?: number | null;
  change1dPct?: number | null;
  move1dLabel?: string | null;
  isGap?: boolean;
  conviction?: number | null;
  evidencePct?: number | null;
  bullishCount?: number;
  neutralCount?: number;
  bearishCount?: number;
  keyCatalyst?: string | null;
  keyEdge?: string | null;
  spotRr?: number | null;
  isWinner?: boolean;
}

export interface CompareShareCardInput {
  legA: CompareSideShareCardLeg;
  legB: CompareSideShareCardLeg;
  winnerTicker?: string | null;
  edgeTag?: string | null;
  edgeHeadline?: string | null;
  now?: Date;
}

export interface DailyBriefShareCardRow {
  ticker: string;
  companyName?: string | null;
  market?: "US" | "HKEX";
  currencyPrefix?: "$" | "HK$";
  bucket: "action" | "watch" | "ignore";
  signal: "BULLISH" | "NEUTRAL" | "BEARISH" | string;
  evidencePct?: number | null;
  spot?: number | null;
  change1dPct?: number | null;
  move1dLabel?: string | null;
  isGap?: boolean;
  thesis?: string | null;
  bullishCount?: number;
  neutralCount?: number;
  bearishCount?: number;
}

export interface DailyBriefShareCardInput {
  marketScopeLabel?: "US + HKEX" | "US" | "HKEX" | string;
  sessionWindowLabel?: string | null;
  macroRegimeLabel?: string | null;
  macroRegimeKey?: "risk_on" | "cautious" | "risk_off" | "neutral" | string | null;
  actionCount: number;
  watchCount: number;
  ignoreCount?: number;
  gapCount?: number;
  reviewedCount?: number;
  totalCount?: number;
  rows: readonly DailyBriefShareCardRow[];
  now?: Date;
}

export interface WeeklyReviewShareCardInput {
  grade: "A" | "B" | "C" | "D";
  gradeLabel: string;
  processScore: number;
  breakdown: {
    discipline: number;
    riskRules: number;
    journal: number;
    portfolio: number;
  };
  /** Optional per-pillar ceilings (defaults to MarketPulse 30/20/30/20 weighting totaling 100). */
  breakdownMax?: {
    discipline?: number;
    riskRules?: number;
    journal?: number;
    portfolio?: number;
  };
  currentStreakDays: number;
  completedLast7Days: number;
  winRatePct: number | null;
  expectancyR: number | null;
  closedTradesCount: number;
  holdingsCount: number;
  stopProtectedCount: number;
  defaultRiskPct: number;
  preferredBroker: string;
  asOfDate: string;
  now?: Date;
}

export interface PerformanceProofShareCardInput {
  marketLabel: string;
  benchmarkLabel: string;
  currencyPrefix: "$" | "HK$";
  startingCapital: number;
  endingEquity: number;
  netReturnPct: number;
  netPnl: number;
  benchmarkReturnPct: number | null;
  alphaReturnPct: number | null;
  winsCount: number;
  lossesCount: number;
  eligibleCount: number;
  maxDrawdownPct: number;
  positionSlicePct: number;
  includeFees: boolean;
  brokerLabel: string;
  totalEstFees: number;
  asOfDate: string;
  now?: Date;
}

export type PortfolioStressSurvivalStatus =
  | "RESILIENT"
  | "CAUTIOUS"
  | "EXPOSED";

export interface PortfolioStressShareCardHolding {
  ticker: string;
  market?: "HKEX" | "US";
  shockPct: number;
  status: "breached" | "no_stop" | "safe";
}

export interface PortfolioStressShareCardPayload {
  scenarioLabel: string;
  scenarioSlug?: string;
  displayCurrency: "HKD" | "USD";
  usShockPct: number;
  hkShockPct: number;
  fxRate: number;
  liveFxRate?: number;
  baseEquity: number;
  stressedEquity: number;
  deltaAmount: number;
  deltaPct: number;
  stressedUnrealizedPnl?: number;
  stressedUnrealizedPnlPct?: number;
  breachedCount: number;
  totalWithStops: number;
  noStopCount: number;
  totalHoldingsCount?: number;
  holdings: readonly PortfolioStressShareCardHolding[];
  maskBalances?: boolean;
  asOfDate?: string;
  now?: Date;
}

const FONT_SANS =
  "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO =
  "'JetBrains Mono', 'SFMono-Regular', ui-monospace, Menlo, Monaco, Consolas, monospace";

const COLORS = {
  bg: "#0c1322",
  panel: "#111a2e",
  panelDeep: "#0e1627",
  frame: "#1e293b",
  frameSoft: "#263449",
  gold: "#d4af37",
  goldSoftBg: "#251f0e",
  goldSoftBorder: "#6b571d",
  goldText: "#f0cf65",
  textPrimary: "#f8fafc",
  textSecondary: "#cbd5e1",
  textMuted: "#94a3b8",
  textSubtle: "#64748b",
  emerald: "#10b981",
  emeraldText: "#34d399",
  emeraldBg: "#072a20",
  emeraldBorder: "#145c44",
  amber: "#f59e0b",
  amberText: "#fbbf24",
  amberBg: "#291d09",
  amberBorder: "#6b4c14",
  crimson: "#f43f5e",
  crimsonText: "#fb7185",
  crimsonBg: "#2b0f18",
  crimsonBorder: "#6e1f37",
  sky: "#38bdf8",
  skyBg: "#0b2236",
  skyBorder: "#1d4f73",
} as const;

/** Escape XML special characters and strip invalid XML control chars. */
export function escapeXml(raw: string): string {
  const sanitized = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  return sanitized
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function truncateAndEscape(raw: string, maxChars: number): string {
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxChars) return escapeXml(collapsed);
  return escapeXml(`${collapsed.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`);
}

function resolveDate(now?: Date): Date {
  return now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
}

/** Format a deterministic Hong Kong Time (UTC+8) stamp: `YYYY-MM-DD · HH:MM HKT`. */
export function formatHktDateStamp(now?: Date): string {
  const base = resolveDate(now);
  const hktMs = base.getTime() + 8 * 60 * 60 * 1000;
  const hkt = new Date(hktMs);
  const yyyy = hkt.getUTCFullYear();
  const mm = String(hkt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(hkt.getUTCDate()).padStart(2, "0");
  const hh = String(hkt.getUTCHours()).padStart(2, "0");
  const min = String(hkt.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} · ${hh}:${min} HKT`;
}

function sanitizeFilenameSlug(slug: string): string {
  const normalized = slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "desk";
}

/** Build a clean download filename: `marketpulse-${kind}-${slug}-${YYYY-MM-DD}.png`. */
export function shareCardFilename(
  kind: ShareCardKind,
  slug: string,
  now?: Date,
): string {
  const safeSlug = sanitizeFilenameSlug(slug);
  const stamp = resolveDate(now).toISOString().slice(0, 10);
  return `marketpulse-${kind}-${safeSlug}-${stamp}.png`;
}

/** Build a clean download filename for the Discipline Streak PNG card: `marketpulse-discipline-streak-YYYY-MM-DD.png`. */
export function disciplineStreakShareCardFilename(
  todayHktKey?: string,
  now?: Date,
): string {
  const trimmed = typeof todayHktKey === "string" ? todayHktKey.trim() : "";
  const safeStamp = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? trimmed
    : formatHktDateStamp(now).slice(0, 10);
  return `marketpulse-discipline-streak-${safeStamp}.png`;
}

/** Build a clean download filename for the Portfolio Health PNG card: `marketpulse-portfolio-health-YYYY-MM-DD.png`. */
export function portfolioHealthShareCardFilename(now?: Date): string {
  const safeStamp = formatHktDateStamp(now).slice(0, 10);
  return `marketpulse-portfolio-health-${safeStamp}.png`;
}

function sanitizeCompareTickerSlug(ticker: string, fallback: string): string {
  const normalized = ticker
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || fallback;
}

/** Build a clean download filename for the Head-to-Head Compare PNG card: `marketpulse-compare-NVDA-vs-0700-HK-YYYY-MM-DD.png`. */
export function compareShareCardFilename(
  tickerA: string,
  tickerB: string,
  now?: Date,
): string {
  const slugA = sanitizeCompareTickerSlug(tickerA, "LEGA");
  const slugB = sanitizeCompareTickerSlug(tickerB, "LEGB");
  const safeStamp = formatHktDateStamp(now).slice(0, 10);
  return `marketpulse-compare-${slugA}-vs-${slugB}-${safeStamp}.png`;
}

/** Build a clean download filename for the Daily Market Brief PNG card: `marketpulse-daily-brief-YYYY-MM-DD.png`. */
export function dailyBriefShareCardFilename(now?: Date): string {
  const safeStamp = formatHktDateStamp(now).slice(0, 10);
  return `marketpulse-daily-brief-${safeStamp}.png`;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const r = Math.round((value + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

function fmtPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtCash(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const abs = round2(Math.abs(value));
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  return `${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function fmtPct(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function fmtSignedR(value: number, fixed2 = false): string {
  if (!Number.isFinite(value)) return fixed2 ? "0.00R" : "0.0R";
  const rounded = round2(value);
  if (rounded === 0) return fixed2 ? "0.00R" : "0.0R";
  const sign = rounded > 0 ? "+" : "-";
  const abs = Math.abs(rounded);
  if (fixed2) {
    return `${sign}${abs.toFixed(2)}R`;
  }
  const formatted =
    Math.abs(abs * 10 - Math.round(abs * 10)) >= 0.01
      ? abs.toFixed(2)
      : abs.toFixed(1);
  return `${sign}${formatted}R`;
}

function renderCardChrome(params: {
  eyebrow: string;
  eyebrowColor?: string;
  hktStamp: string;
  footerLeft?: string;
  footerRight: string;
  bodySvg: string;
}): string {
  const {
    eyebrow,
    eyebrowColor = COLORS.textMuted,
    hktStamp,
    footerLeft = SHARE_CARD_WATERMARK,
    footerRight,
    bodySvg,
  } = params;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" viewBox="0 0 ${SHARE_CARD_WIDTH} ${SHARE_CARD_HEIGHT}" role="img">`,
    `  <defs>`,
    `    <linearGradient id="mp-gold-bar" x1="0" y1="0" x2="1" y2="0">`,
    `      <stop offset="0%" stop-color="${COLORS.gold}" />`,
    `      <stop offset="60%" stop-color="#e7c664" />`,
    `      <stop offset="100%" stop-color="${COLORS.gold}" />`,
    `    </linearGradient>`,
    `    <radialGradient id="mp-ambient" cx="88%" cy="10%" r="55%">`,
    `      <stop offset="0%" stop-color="${COLORS.gold}" stop-opacity="0.09" />`,
    `      <stop offset="100%" stop-color="${COLORS.bg}" stop-opacity="0" />`,
    `    </radialGradient>`,
    `  </defs>`,
    `  <rect x="0" y="0" width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" fill="${COLORS.bg}" />`,
    `  <rect x="0" y="0" width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" fill="url(#mp-ambient)" />`,
    `  <rect x="1" y="1" width="${SHARE_CARD_WIDTH - 2}" height="${SHARE_CARD_HEIGHT - 2}" rx="14" fill="none" stroke="${COLORS.frame}" stroke-width="1.5" />`,
    `  <rect x="0" y="0" width="${SHARE_CARD_WIDTH}" height="3" fill="${COLORS.gold}" />`,
    `  <rect x="0" y="0" width="${SHARE_CARD_WIDTH}" height="3" fill="url(#mp-gold-bar)" />`,
    `  <!-- Header Masthead -->`,
    `  <g>`,
    `    <polygon points="56,30 62,36 56,42 50,36" fill="${COLORS.gold}" />`,
    `    <text x="72" y="40" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="12" font-weight="700" letter-spacing="2.2">MARKETPULSE</text>`,
    `    <text x="206" y="40" fill="${COLORS.textSubtle}" font-family="${FONT_MONO}" font-size="12" font-weight="600">·</text>`,
    `    <text x="220" y="40" fill="${eyebrowColor}" font-family="${FONT_MONO}" font-size="12" font-weight="600" letter-spacing="1.4">${escapeXml(eyebrow)}</text>`,
    `    <rect x="912" y="21" width="240" height="28" rx="14" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `    <text x="1032" y="39" text-anchor="middle" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="11.5" font-weight="600">${escapeXml(hktStamp)}</text>`,
    `  </g>`,
    bodySvg,
    `  <!-- Institutional Footer Watermark -->`,
    `  <line x1="48" y1="572" x2="1152" y2="572" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="48" y="603" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="12.5" font-weight="500">${escapeXml(footerLeft)}</text>`,
    `  <text x="1152" y="603" text-anchor="end" fill="${COLORS.textSubtle}" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" letter-spacing="1"><tspan fill="${COLORS.gold}">◆ </tspan>${escapeXml(footerRight)}</text>`,
    `</svg>`,
  ].join("\n");
}

function renderPill(params: {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  bg: string;
  border: string;
  color: string;
  fontSize?: number;
}): string {
  const {
    x,
    y,
    width,
    height,
    text,
    bg,
    border,
    color,
    fontSize = 12,
  } = params;
  const rx = Math.round(height / 2);
  const textY = y + Math.round(height / 2) + Math.round(fontSize * 0.35);
  return [
    `  <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" fill="${bg}" stroke="${border}" stroke-width="1" />`,
    `  <text x="${x + width / 2}" y="${textY}" text-anchor="middle" fill="${color}" font-family="${FONT_MONO}" font-size="${fontSize}" font-weight="700" letter-spacing="0.6">${escapeXml(text)}</text>`,
  ].join("\n");
}

function estimatePillWidth(text: string, fontSize = 12, padX = 24): number {
  return Math.max(72, Math.round(text.length * fontSize * 0.64) + padX);
}

/**
 * 1. Trade Discipline Planner Institutional Share Card (1200×630 SVG).
 */
export function buildTradePlanShareCardSvg(
  payload: TradePlanShareCardPayload,
): string {
  const ticker = payload.ticker.trim().toUpperCase() || "TICKER";
  const prefix = payload.currencyPrefix || "$";
  const isHk = prefix === "HK$" || ticker.endsWith(".HK");
  const marketText = payload.marketLabel?.trim() || (isHk ? "HKEX · HKD" : "US · USD");
  const directionPillText = `${payload.direction} · ${marketText}`;
  const isShort = payload.direction === "SHORT";

  const positionSizeText =
    payload.boardLots != null && Number.isFinite(payload.boardLots)
      ? `${Math.round(payload.shares).toLocaleString("en-US")} sh · ${payload.boardLots.toLocaleString("en-US")} ${payload.boardLots === 1 ? "lot" : "lots"}`
      : `${Math.round(payload.shares).toLocaleString("en-US")} sh`;

  const positionSubParts: string[] = [];
  if (
    typeof payload.positionCost === "number" &&
    Number.isFinite(payload.positionCost) &&
    payload.positionCost > 0
  ) {
    positionSubParts.push(`Notional ${fmtCash(payload.positionCost, prefix)}`);
  }
  if (
    typeof payload.allocationPct === "number" &&
    Number.isFinite(payload.allocationPct) &&
    payload.allocationPct > 0
  ) {
    positionSubParts.push(`${payload.allocationPct.toFixed(1)}% alloc`);
  }
  if (
    payload.boardLotSize != null &&
    Number.isFinite(payload.boardLotSize) &&
    payload.boardLotSize > 0
  ) {
    positionSubParts.push(`${payload.boardLotSize} sh/lot`);
  }
  const positionSubText =
    positionSubParts.join(" · ") || "Disciplined risk-capped sizing";

  const dirPillW = Math.min(205, estimatePillWidth(directionPillText, 12, 24));
  const verdictText = payload.verdictLabel?.trim() || "";
  const verdictPillW = verdictText
    ? Math.min(205, estimatePillWidth(verdictText, 11.5, 22))
    : 0;
  const verdictTone =
    payload.verdictStatus === "pass"
      ? {
          bg: COLORS.emeraldBg,
          border: COLORS.emeraldBorder,
          color: COLORS.emeraldText,
        }
      : payload.verdictStatus === "flag"
        ? {
            bg: COLORS.crimsonBg,
            border: COLORS.crimsonBorder,
            color: COLORS.crimsonText,
          }
        : {
            bg: COLORS.amberBg,
            border: COLORS.amberBorder,
            color: COLORS.amberText,
          };

  const tickerApproxW = Math.min(290, Math.max(120, ticker.length * 30));
  const dirPillX = Math.min(48 + tickerApproxW + 16, 740 - dirPillW);
  const verdictPillX = dirPillX + dirPillW + 10;
  const showSideVerdictPill =
    Boolean(verdictText) && verdictPillX + verdictPillW <= 744;

  // 4 KPI Cards (x=48..1152, w=264 each, gap=16)
  const kpiY = 186;
  const kpiH = 244;
  const kpiW = 264;
  const kpiGap = 16;
  const kpiX = (idx: number) => 48 + idx * (kpiW + kpiGap);

  const entryPriceStr = fmtPrice(payload.entryPrice, prefix);
  const stopPriceStr = fmtPrice(payload.stopPrice, prefix);
  const targetPriceStr = fmtPrice(payload.baseTarget, prefix);
  const stopPctStr = `-${Math.abs(payload.stopPct).toFixed(1)}%`;
  const maxLossStr = `Max Loss -${fmtCash(payload.actualMaxLoss, prefix)} (-${Math.abs(payload.actualRiskPct).toFixed(1)}%)`;
  const baseUpsideStr = `+${Math.abs(payload.basePct).toFixed(1)}% upside`;
  const rrStr = `${Number.isFinite(payload.rrBase) ? payload.rrBase.toFixed(1) : "0.0"}:1 R:R`;
  const rewardStr =
    typeof payload.rewardBase === "number" &&
    Number.isFinite(payload.rewardBase) &&
    payload.rewardBase > 0
      ? ` · +${fmtCash(payload.rewardBase, prefix)}`
      : "";

  const ladderItems = (payload.ladderRungs ?? []).slice(0, 3);
  const ladderRowsSvg =
    ladderItems.length > 0
      ? ladderItems
          .map((rung, idx) => {
            const rowY = kpiY + 72 + idx * 52;
            const profitStr =
              typeof rung.profitAmount === "number" &&
              Number.isFinite(rung.profitAmount)
                ? `+${fmtCash(Math.round(rung.profitAmount), prefix)}`
                : "";
            return [
              `    <rect x="${kpiX(3) + 18}" y="${rowY}" width="${kpiW - 36}" height="40" rx="8" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
              `    <text x="${kpiX(3) + 30}" y="${rowY + 25}" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="13" font-weight="800">${escapeXml(rung.label)}</text>`,
              `    <text x="${kpiX(3) + 66}" y="${rowY + 25}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="13.5" font-weight="700">${escapeXml(fmtPrice(rung.targetPrice, prefix))}</text>`,
              profitStr
                ? `    <text x="${kpiX(3) + kpiW - 28}" y="${rowY + 25}" text-anchor="end" fill="${COLORS.emeraldText}" font-family="${FONT_MONO}" font-size="12" font-weight="700">${escapeXml(profitStr)}</text>`
                : "",
            ]
              .filter(Boolean)
              .join("\n");
          })
          .join("\n")
      : `    <text x="${kpiX(3) + 20}" y="${kpiY + 110}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="13">1R / 2R / 3R pending</text>`;

  // Overnight Gap Guard Strip (y=452..546)
  const gapY = 452;
  const gapH = 92;
  const gapStress = payload.gapStress ?? null;
  const gapBorder = gapStress?.elevated ? COLORS.amberBorder : COLORS.frame;
  const gap3Text = gapStress
    ? `-3% Gap: -${fmtCash(gapStress.loss3, prefix)} (-${gapStress.pct3.toFixed(1)}%)`
    : "-3% Gap: N/A";
  const gap5Text = gapStress
    ? `-5% Gap: -${fmtCash(gapStress.loss5, prefix)} (-${gapStress.pct5.toFixed(1)}%)`
    : "-5% Gap: N/A";

  const bodySvg = [
    `  <!-- Hero Ticker & Position Size -->`,
    `  <text x="48" y="120" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="46" font-weight="800" letter-spacing="-1">${truncateAndEscape(ticker, 14)}</text>`,
    renderPill({
      x: dirPillX,
      y: 88,
      width: dirPillW,
      height: 30,
      text: directionPillText,
      bg: isShort ? COLORS.crimsonBg : COLORS.emeraldBg,
      border: isShort ? COLORS.crimsonBorder : COLORS.emeraldBorder,
      color: isShort ? COLORS.crimsonText : COLORS.emeraldText,
      fontSize: 12,
    }),
    showSideVerdictPill
      ? renderPill({
          x: verdictPillX,
          y: 88,
          width: verdictPillW,
          height: 30,
          text: verdictText,
          bg: verdictTone.bg,
          border: verdictTone.border,
          color: verdictTone.color,
          fontSize: 11,
        })
      : "",
    payload.consensusSignal
      ? `  <text x="48" y="154" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="14" font-weight="500">Desk Consensus: <tspan fill="${COLORS.textSecondary}" font-weight="700">${escapeXml(payload.consensusSignal.toUpperCase())}</tspan> · Sleep-Well Set-and-Forget Bracket</text>`
      : `  <text x="48" y="154" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="14" font-weight="500">Sleep-Well Set-and-Forget Limit &amp; Stop Bracket</text>`,
    `  <!-- Position Size Callout -->`,
    `  <rect x="756" y="72" width="396" height="90" rx="12" fill="${COLORS.panel}" stroke="${COLORS.goldSoftBorder}" stroke-width="1.2" />`,
    `  <text x="778" y="98" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.5">POSITION SIZE</text>`,
    `  <text x="778" y="131" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="25" font-weight="800">${truncateAndEscape(positionSizeText, 24)}</text>`,
    `  <text x="778" y="151" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="500">${truncateAndEscape(positionSubText, 44)}</text>`,
    ``,
    `  <!-- 4 Institutional KPI Blocks -->`,
    `  <!-- 1. Entry -->`,
    `  <rect x="${kpiX(0)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 32}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.4">ENTRY</text>`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 86}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="30" font-weight="800">${truncateAndEscape(entryPriceStr, 14)}</text>`,
    `  <rect x="${kpiX(0) + 20}" y="${kpiY + 110}" width="${kpiW - 40}" height="1" fill="${COLORS.frame}" />`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 140}" fill="${COLORS.goldText}" font-family="${FONT_MONO}" font-size="13" font-weight="700">Anchor: ${truncateAndEscape(payload.anchorLabel || "Spot", 18)}</text>`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 168}" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="13">Staged GTC limit entry</text>`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 214}" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${truncateAndEscape(positionSizeText, 24)}</text>`,
    ``,
    `  <!-- 2. Hard Stop -->`,
    `  <rect x="${kpiX(1)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 32}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.4">HARD STOP</text>`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 86}" fill="${COLORS.crimsonText}" font-family="${FONT_MONO}" font-size="30" font-weight="800">${truncateAndEscape(stopPriceStr, 14)}</text>`,
    `  <rect x="${kpiX(1) + 20}" y="${kpiY + 110}" width="${kpiW - 40}" height="1" fill="${COLORS.frame}" />`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 140}" fill="${COLORS.crimsonText}" font-family="${FONT_MONO}" font-size="13" font-weight="700">${escapeXml(stopPctStr)} · ${truncateAndEscape(payload.stopBasisLabel || "Invalidation", 18)}</text>`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 168}" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="13">100% hard exit discipline</text>`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 214}" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700">${truncateAndEscape(maxLossStr, 30)}</text>`,
    ``,
    `  <!-- 3. Base Target / R:R -->`,
    `  <rect x="${kpiX(2)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 32}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.4">BASE TARGET / R:R</text>`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 86}" fill="${COLORS.emeraldText}" font-family="${FONT_MONO}" font-size="30" font-weight="800">${truncateAndEscape(targetPriceStr, 14)}</text>`,
    `  <rect x="${kpiX(2) + 20}" y="${kpiY + 110}" width="${kpiW - 40}" height="1" fill="${COLORS.frame}" />`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 140}" fill="${COLORS.emeraldText}" font-family="${FONT_MONO}" font-size="13" font-weight="700">${escapeXml(baseUpsideStr)}</text>`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 168}" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="13">Trim 50% · Move stop to BE</text>`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 214}" fill="${COLORS.goldText}" font-family="${FONT_MONO}" font-size="13" font-weight="800">${truncateAndEscape(`${rrStr}${rewardStr}`, 28)}</text>`,
    ``,
    `  <!-- 4. 1R / 2R / 3R Scale-Out -->`,
    `  <rect x="${kpiX(3)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(3) + 20}" y="${kpiY + 32}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.4">1R / 2R / 3R SCALE-OUT</text>`,
    `  <text x="${kpiX(3) + 20}" y="${kpiY + 54}" fill="${COLORS.textSubtle}" font-family="${FONT_SANS}" font-size="11.5">Partial profit harvest rungs</text>`,
    ladderRowsSvg,
    ``,
    `  <!-- Overnight Gap Guard Strip -->`,
    `  <rect x="48" y="${gapY}" width="1104" height="${gapH}" rx="12" fill="${COLORS.panel}" stroke="${gapBorder}" stroke-width="1.2" />`,
    `  <text x="72" y="${gapY + 36}" fill="${gapStress?.elevated ? COLORS.amberText : COLORS.gold}" font-family="${FONT_MONO}" font-size="12" font-weight="700" letter-spacing="1.4">OVERNIGHT -3% / -5% GAP GUARD</text>`,
    `  <text x="72" y="${gapY + 64}" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="13.5">${gapStress?.elevated ? "Elevated overnight gap drawdown (&gt;2.5% equity) — verify size" : "Stress-tested fill slippage beyond hard stop-loss"}</text>`,
    `  <rect x="632" y="${gapY + 22}" width="242" height="48" rx="10" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="753" y="${gapY + 51}" text-anchor="middle" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="13.5" font-weight="700">${truncateAndEscape(gap3Text, 28)}</text>`,
    `  <rect x="888" y="${gapY + 22}" width="242" height="48" rx="10" fill="${gapStress?.elevated ? COLORS.amberBg : COLORS.panelDeep}" stroke="${gapStress?.elevated ? COLORS.amberBorder : COLORS.frame}" stroke-width="1" />`,
    `  <text x="1009" y="${gapY + 51}" text-anchor="middle" fill="${gapStress?.elevated ? COLORS.amberText : COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="13.5" font-weight="700">${truncateAndEscape(gap5Text, 28)}</text>`,
  ]
    .filter(Boolean)
    .join("\n");

  return renderCardChrome({
    eyebrow: "SLEEP-WELL TRADE PLAN",
    hktStamp: formatHktDateStamp(payload.now),
    footerRight: `${ticker} · ${payload.direction} PLAN`,
    bodySvg,
  });
}

function buyCheckVerdictStyle(verdict: BuyCheckShareCardPayload["verdict"]): {
  label: string;
  bg: string;
  border: string;
  color: string;
} {
  if (verdict === "GO") {
    return {
      label: "GO",
      bg: COLORS.emeraldBg,
      border: COLORS.emerald,
      color: COLORS.emeraldText,
    };
  }
  if (verdict === "WAIT_PULLBACK") {
    return {
      label: "WAIT FOR PULLBACK",
      bg: COLORS.goldSoftBg,
      border: COLORS.gold,
      color: COLORS.goldText,
    };
  }
  if (verdict === "DO_NOT_CHASE") {
    return {
      label: "DO NOT CHASE",
      bg: COLORS.crimsonBg,
      border: COLORS.crimson,
      color: COLORS.crimsonText,
    };
  }
  return {
    label: "PASS",
    bg: COLORS.crimsonBg,
    border: COLORS.crimson,
    color: COLORS.crimsonText,
  };
}

function buyCheckStatusTone(status: "pass" | "caution" | "fail"): {
  label: string;
  bg: string;
  border: string;
  color: string;
} {
  if (status === "pass") {
    return {
      label: "PASS",
      bg: COLORS.emeraldBg,
      border: COLORS.emeraldBorder,
      color: COLORS.emeraldText,
    };
  }
  if (status === "caution") {
    return {
      label: "CAUTION",
      bg: COLORS.amberBg,
      border: COLORS.amberBorder,
      color: COLORS.amberText,
    };
  }
  return {
    label: "FAIL",
    bg: COLORS.crimsonBg,
    border: COLORS.crimsonBorder,
    color: COLORS.crimsonText,
  };
}

/**
 * 2. Anti-FOMO Buy Reality Check Institutional Share Card (1200×630 SVG).
 */
export function buildBuyCheckShareCardSvg(
  payload: BuyCheckShareCardPayload,
): string {
  const ticker = payload.ticker.trim().toUpperCase() || "TICKER";
  const prefix = payload.currencyPrefix || "$";
  const isHk = payload.isHk ?? (prefix === "HK$" || ticker.endsWith(".HK"));
  const marketTag = isHk ? "HKEX · HKD" : "US · USD";
  const verdictTone = buyCheckVerdictStyle(payload.verdict);
  const verdictLabel = payload.verdictLabel?.trim() || verdictTone.label;

  const passedCount = payload.criteria.filter((c) => c.status === "pass").length;
  const totalChecks = payload.criteria.length || 5;
  const spotLabel =
    payload.spot != null ? `Spot ${fmtPrice(payload.spot, prefix)}` : "Spot —";

  // Pullback Limit & R:R upgrade copy
  const spotToLimitLine =
    payload.spot != null && payload.recommendedLimitPrice != null
      ? `Spot ${fmtPrice(payload.spot, prefix)} → Limit ${fmtPrice(payload.recommendedLimitPrice, prefix)}`
      : payload.recommendedLimitPrice != null
        ? `Limit ${fmtPrice(payload.recommendedLimitPrice, prefix)}`
        : "Disciplined limit pending";

  const rrUpgradeLine =
    payload.spotRr != null && payload.pullbackRr != null
      ? `R:R ${payload.spotRr.toFixed(1)}:1 → ${payload.pullbackRr.toFixed(1)}:1${payload.recommendedLimitBasis ? ` · ${payload.recommendedLimitBasis}` : ""}`
      : payload.pullbackRr != null
        ? `Pullback R:R ${payload.pullbackRr.toFixed(1)}:1`
        : payload.spotRr != null
          ? `Spot R:R ${payload.spotRr.toFixed(1)}:1`
          : "Verify stop & target levels";

  const levelsSubLine =
    payload.stop != null && payload.target != null
      ? `Stop ${fmtPrice(payload.stop, prefix)} · Target ${fmtPrice(payload.target, prefix)}`
      : payload.recommendedLimitBasis || "Anti-FOMO pullback anchor";

  // Budget & Lot Sizing copy
  const sizingQtyText =
    isHk && payload.affordableLots != null
      ? `${payload.affordableShares.toLocaleString("en-US")} sh (${payload.affordableLots} ${payload.affordableLots === 1 ? "lot" : "lots"})`
      : `${payload.affordableShares.toLocaleString("en-US")} sh`;
  const budgetHeadline = `Budget ${fmtCash(payload.budget, prefix)} · ${sizingQtyText}`;
  const budgetDetailLine =
    payload.affordableShares > 0
      ? `Deploys ${fmtCash(payload.deployedCapital, prefix)} · ${fmtCash(payload.remainingBuffer, prefix)} buffer${isHk && payload.lotSize ? ` · ${payload.lotSize} sh/lot` : ""}`
      : isHk && payload.minLotCost != null && payload.lotSize != null
        ? `Below 1-lot floor · Need ${fmtCash(payload.minLotCost, prefix)} (${payload.lotSize} sh/lot)`
        : "Budget below minimum 1-share ticket";

  const verdictBoxW = Math.min(370, Math.max(196, estimatePillWidth(verdictLabel, 20, 56)));
  const verdictBoxX = 1152 - verdictBoxW;

  // 5-Row Checklist Table (y=302..552, 5 rows × 50px)
  const listY = 302;
  const rowH = 50;
  const visibleCriteria = payload.criteria.slice(0, 5);
  const rowsSvg = visibleCriteria
    .map((criterion, idx) => {
      const y = listY + idx * rowH;
      const tone = buyCheckStatusTone(criterion.status);
      const divider =
        idx > 0
          ? `    <line x1="68" y1="${y}" x2="1132" y2="${y}" stroke="${COLORS.frame}" stroke-width="1" />`
          : "";
      return [
        divider,
        `    <circle cx="74" cy="${y + 25}" r="4.5" fill="${tone.color}" />`,
        `    <text x="90" y="${y + 30}" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="14.5" font-weight="700">${truncateAndEscape(criterion.label, 24)}</text>`,
        `    <text x="316" y="${y + 30}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="14" font-weight="700">${truncateAndEscape(criterion.metric, 19)}</text>`,
        `    <text x="514" y="${y + 30}" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="13.5">${truncateAndEscape(criterion.detail, 56)}</text>`,
        renderPill({
          x: 1036,
          y: y + 12,
          width: 96,
          height: 26,
          text: tone.label,
          bg: tone.bg,
          border: tone.border,
          color: tone.color,
          fontSize: 11,
        }),
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  const bodySvg = [
    `  <!-- Hero Ticker & Prominent Verdict Badge -->`,
    `  <text x="48" y="118" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="46" font-weight="800" letter-spacing="-1">${truncateAndEscape(ticker, 14)}</text>`,
    `  <text x="48" y="148" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="14.5" font-weight="500">${payload.companyName ? `${truncateAndEscape(payload.companyName, 36)} · ` : ""}<tspan fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-weight="600">${escapeXml(marketTag)}</tspan> · <tspan fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-weight="700">${escapeXml(spotLabel)}</tspan></text>`,
    `  <rect x="${verdictBoxX}" y="72" width="${verdictBoxW}" height="82" rx="14" fill="${verdictTone.bg}" stroke="${verdictTone.border}" stroke-width="1.8" />`,
    `  <text x="${verdictBoxX + verdictBoxW / 2}" y="112" text-anchor="middle" fill="${verdictTone.color}" font-family="${FONT_MONO}" font-size="21" font-weight="800" letter-spacing="1.2">${truncateAndEscape(verdictLabel, 22)}</text>`,
    `  <text x="${verdictBoxX + verdictBoxW / 2}" y="138" text-anchor="middle" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${passedCount}/${totalChecks} CHECKS PASSED</text>`,
    ``,
    `  <!-- Pullback Limit & Budget Sizing Strip -->`,
    `  <rect x="48" y="172" width="544" height="112" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="70" y="199" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">PULLBACK LIMIT &amp; R:R UPGRADE</text>`,
    `  <text x="70" y="231" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="20" font-weight="800">${truncateAndEscape(spotToLimitLine, 36)}</text>`,
    `  <text x="70" y="256" fill="${payload.pullbackRr != null && payload.spotRr != null && payload.pullbackRr > payload.spotRr ? COLORS.emeraldText : COLORS.goldText}" font-family="${FONT_MONO}" font-size="13" font-weight="700">${truncateAndEscape(rrUpgradeLine, 48)}</text>`,
    `  <text x="70" y="274" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5">${truncateAndEscape(levelsSubLine, 52)}</text>`,
    ``,
    `  <rect x="608" y="172" width="544" height="112" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="630" y="199" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">BUDGET &amp; LOT SIZING</text>`,
    `  <text x="630" y="231" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="20" font-weight="800">${truncateAndEscape(budgetHeadline, 36)}</text>`,
    `  <text x="630" y="258" fill="${payload.affordableShares > 0 ? COLORS.textSecondary : COLORS.crimsonText}" font-family="${FONT_SANS}" font-size="13.5" font-weight="600">${truncateAndEscape(budgetDetailLine, 56)}</text>`,
    ``,
    `  <!-- 5 Institutional Check Badges -->`,
    `  <rect x="48" y="${listY}" width="1104" height="${Math.max(50, visibleCriteria.length * rowH)}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    rowsSvg,
  ].join("\n");

  return renderCardChrome({
    eyebrow: "ANTI-FOMO DECISION GATE",
    hktStamp: formatHktDateStamp(payload.now),
    footerRight: `${ticker} · ${verdictLabel}`,
    bodySvg,
  });
}

function scorecardGradeTone(grade: "A" | "B" | "C" | "D"): {
  bg: string;
  border: string;
  color: string;
} {
  if (grade === "A") {
    return {
      bg: COLORS.emeraldBg,
      border: COLORS.emerald,
      color: COLORS.emeraldText,
    };
  }
  if (grade === "B") {
    return {
      bg: COLORS.goldSoftBg,
      border: COLORS.gold,
      color: COLORS.goldText,
    };
  }
  if (grade === "C") {
    return {
      bg: COLORS.amberBg,
      border: COLORS.amber,
      color: COLORS.amberText,
    };
  }
  return {
    bg: COLORS.crimsonBg,
    border: COLORS.crimson,
    color: COLORS.crimsonText,
  };
}

function insightKindTone(kind: "strength" | "leak" | "rule"): {
  tag: string;
  bg: string;
  border: string;
  color: string;
} {
  if (kind === "strength") {
    return {
      tag: "EDGE",
      bg: COLORS.emeraldBg,
      border: COLORS.emeraldBorder,
      color: COLORS.emeraldText,
    };
  }
  if (kind === "leak") {
    return {
      tag: "LEAK",
      bg: COLORS.crimsonBg,
      border: COLORS.crimsonBorder,
      color: COLORS.crimsonText,
    };
  }
  return {
    tag: "RULE",
    bg: COLORS.goldSoftBg,
    border: COLORS.goldSoftBorder,
    color: COLORS.goldText,
  };
}

function renderMiniRCurveSvg(
  points: readonly JournalScorecardShareCardPoint[] | undefined,
  x: number,
  y: number,
  width: number,
  height: number,
): string {
  if (!points || points.length < 2) return "";
  const padX = 8;
  const padY = 6;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const values = points.map((pt) => pt.cumulativeR);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const isFlat = rawMax - rawMin < 1e-6;
  const yMin = isFlat ? rawMin - 1 : rawMin;
  const yMax = isFlat ? rawMax + 1 : rawMax;
  const ySpan = yMax - yMin;
  const xDenom = Math.max(1, points.length - 1);

  const toX = (idx: number) => round2(x + padX + (idx / xDenom) * plotW);
  const toY = (val: number) => round2(y + padY + ((yMax - val) / ySpan) * plotH);
  const zeroY = toY(0);

  const coords = points.map((pt, idx) => ({
    x: toX(idx),
    y: toY(pt.cumulativeR),
    status: pt.status,
  }));
  const poly = coords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");
  const dots = coords
    .slice(1)
    .map((pt) => {
      const fill =
        pt.status === "hit_target"
          ? COLORS.emeraldText
          : pt.status === "stopped"
            ? COLORS.crimsonText
            : COLORS.gold;
      return `    <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3.2" fill="${fill}" stroke="${COLORS.panel}" stroke-width="1" />`;
    })
    .join("\n");

  return [
    `    <line x1="${x + padX}" y1="${zeroY.toFixed(1)}" x2="${x + width - padX}" y2="${zeroY.toFixed(1)}" stroke="${COLORS.frameSoft}" stroke-width="1" stroke-dasharray="3 3" />`,
    `    <polyline points="${poly}" fill="none" stroke="${COLORS.gold}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />`,
    dots,
  ].join("\n");
}

/**
 * 3. Trade Journal Personal Prop-Desk Scorecard Institutional Share Card (1200×630 SVG).
 */
export function buildJournalScorecardShareCardSvg(
  payload: JournalScorecardShareCardPayload,
): string {
  const gradeTone = scorecardGradeTone(payload.edgeGrade);
  const scopeLabel = payload.currencyScopeLabel?.trim() || "All Currencies";

  const winRateStr =
    payload.winRatePct != null && Number.isFinite(payload.winRatePct)
      ? `${fmtPct(payload.winRatePct)}%`
      : "—";
  const winRateColor =
    payload.winRatePct == null
      ? COLORS.textPrimary
      : payload.winRatePct >= 50
        ? COLORS.emeraldText
        : COLORS.crimsonText;
  const winRateSub =
    typeof payload.hitTargetCount === "number" &&
    Number.isFinite(payload.hitTargetCount)
      ? `${payload.hitTargetCount}/${payload.closedCount} hit target`
      : `${payload.closedCount} closed trades`;

  const expStr =
    payload.expectancyR != null && Number.isFinite(payload.expectancyR)
      ? fmtSignedR(payload.expectancyR)
      : "—";
  const expColor =
    payload.expectancyR == null || payload.expectancyR === 0
      ? COLORS.textPrimary
      : payload.expectancyR > 0
        ? COLORS.emeraldText
        : COLORS.crimsonText;

  const netRStr = fmtSignedR(payload.netR, true);
  const netRColor =
    payload.netR === 0
      ? COLORS.textPrimary
      : payload.netR > 0
        ? COLORS.emeraldText
        : COLORS.crimsonText;

  const stopPctStr =
    payload.definedStopPct != null && Number.isFinite(payload.definedStopPct)
      ? `${fmtPct(payload.definedStopPct)}%`
      : "—";
  const stopPctColor =
    payload.definedStopPct === 100
      ? COLORS.emeraldText
      : payload.definedStopPct != null && payload.definedStopPct >= 80
        ? COLORS.goldText
        : COLORS.amberText;
  const stopSubParts: string[] = [];
  if (
    typeof payload.avgRiskPct === "number" &&
    Number.isFinite(payload.avgRiskPct)
  ) {
    stopSubParts.push(`Avg ${fmtPct(payload.avgRiskPct)}% risk`);
  }
  if (
    typeof payload.avgPlannedRr === "number" &&
    Number.isFinite(payload.avgPlannedRr)
  ) {
    stopSubParts.push(`${payload.avgPlannedRr.toFixed(1)}:1 R:R`);
  }
  const stopSubText = stopSubParts.join(" · ") || "Hard-stop adherence";

  const kpiY = 172;
  const kpiH = 134;
  const kpiW = 264;
  const kpiGap = 16;
  const kpiX = (idx: number) => 48 + idx * (kpiW + kpiGap);

  const peakLineText = `Peak ${fmtSignedR(payload.peakR)} · Max DD ${fmtSignedR(payload.maxDrawdownR)} · ${payload.closedCount} Closed`;
  const miniCurveSvg = renderMiniRCurveSvg(payload.curvePoints, 836, 329, 296, 52);

  // Up to 2 Top Edge / Leak Prescriptions (y=406..552)
  const topInsights = payload.insights.slice(0, 2);
  const insY = 406;
  const insH = 144;
  let insightsSvg: string;
  if (topInsights.length === 0) {
    insightsSvg = [
      `  <rect x="48" y="${insY}" width="1104" height="${insH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
      `  <text x="72" y="${insY + 40}" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.4">EDGE AUTOPSY</text>`,
      `  <text x="72" y="${insY + 78}" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="15">Log additional closed trades across US &amp; HKEX setups to unlock comparative edge prescriptions.</text>`,
    ].join("\n");
  } else {
    const cardW = topInsights.length === 1 ? 1104 : 544;
    insightsSvg = topInsights
      .map((insight, idx) => {
        const cardX = 48 + idx * (cardW + 16);
        const tone = insightKindTone(insight.kind);
        const maxTitle = topInsights.length === 1 ? 64 : 34;
        const maxMetric = topInsights.length === 1 ? 92 : 54;
        const maxPresc = topInsights.length === 1 ? 115 : 64;
        return [
          `  <rect x="${cardX}" y="${insY}" width="${cardW}" height="${insH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
          renderPill({
            x: cardX + 20,
            y: insY + 20,
            width: 68,
            height: 24,
            text: tone.tag,
            bg: tone.bg,
            border: tone.border,
            color: tone.color,
            fontSize: 10.5,
          }),
          `  <text x="${cardX + 100}" y="${insY + 37}" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="17" font-weight="800">${truncateAndEscape(insight.title, maxTitle)}</text>`,
          `  <text x="${cardX + 20}" y="${insY + 74}" fill="${COLORS.goldText}" font-family="${FONT_MONO}" font-size="13.5" font-weight="700">${truncateAndEscape(insight.metric, maxMetric)}</text>`,
          `  <text x="${cardX + 20}" y="${insY + 108}" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="13.5">${truncateAndEscape(insight.prescription, maxPresc)}</text>`,
        ].join("\n");
      })
      .join("\n");
  }

  const bodySvg = [
    `  <!-- Hero Title & Discipline Grade -->`,
    `  <text x="48" y="114" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="38" font-weight="800" letter-spacing="-0.8">Personal Prop-Desk Scorecard</text>`,
    `  <text x="48" y="146" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="13.5" font-weight="600">${truncateAndEscape(scopeLabel, 28)} · ${payload.closedCount} Closed Trades Analyzed</text>`,
    `  <rect x="908" y="68" width="244" height="86" rx="14" fill="${gradeTone.bg}" stroke="${gradeTone.border}" stroke-width="1.8" />`,
    `  <text x="932" y="102" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">DISCIPLINE</text>`,
    `  <text x="932" y="124" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">GRADE</text>`,
    `  <text x="1124" y="130" text-anchor="end" fill="${gradeTone.color}" font-family="${FONT_MONO}" font-size="52" font-weight="800">${escapeXml(payload.edgeGrade)}</text>`,
    ``,
    `  <!-- 4 Institutional KPI Blocks -->`,
    `  <!-- 1. Closed Win Rate -->`,
    `  <rect x="${kpiX(0)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 30}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">CLOSED WIN RATE</text>`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 84}" fill="${winRateColor}" font-family="${FONT_MONO}" font-size="36" font-weight="800">${escapeXml(winRateStr)}</text>`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 114}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="12">${truncateAndEscape(winRateSub, 28)}</text>`,
    ``,
    `  <!-- 2. Realized Expectancy -->`,
    `  <rect x="${kpiX(1)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 30}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">REALIZED EXPECTANCY</text>`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 84}" fill="${expColor}" font-family="${FONT_MONO}" font-size="36" font-weight="800">${escapeXml(expStr)}</text>`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 114}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="12">Avg R per closed trade</text>`,
    ``,
    `  <!-- 3. Net R -->`,
    `  <rect x="${kpiX(2)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 30}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">NET R</text>`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 84}" fill="${netRColor}" font-family="${FONT_MONO}" font-size="36" font-weight="800">${escapeXml(netRStr)}</text>`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 114}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="12">Cumulative realized R</text>`,
    ``,
    `  <!-- 4. Defined Stop % -->`,
    `  <rect x="${kpiX(3)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(3) + 20}" y="${kpiY + 30}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">DEFINED STOP %</text>`,
    `  <text x="${kpiX(3) + 20}" y="${kpiY + 84}" fill="${stopPctColor}" font-family="${FONT_MONO}" font-size="36" font-weight="800">${escapeXml(stopPctStr)}</text>`,
    `  <text x="${kpiX(3) + 20}" y="${kpiY + 114}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="12">${truncateAndEscape(stopSubText, 28)}</text>`,
    ``,
    `  <!-- Peak / Max DD Telemetry Bar -->`,
    `  <rect x="48" y="320" width="1104" height="70" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="72" y="346" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">R-CURVE EQUITY TELEMETRY</text>`,
    `  <text x="72" y="374" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="16" font-weight="700">${truncateAndEscape(peakLineText, 64)}</text>`,
    miniCurveSvg,
    ``,
    `  <!-- Top Edge / Leak Prescriptions -->`,
    insightsSvg,
  ]
    .filter(Boolean)
    .join("\n");

  return renderCardChrome({
    eyebrow: "PERSONAL PROP-DESK SCORECARD",
    hktStamp: formatHktDateStamp(payload.now),
    footerRight: `DISCIPLINE GRADE ${payload.edgeGrade}`,
    bodySvg,
  });
}

function clampNonNegativeInt(value: number | undefined, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.round(value));
}

function normalizeDisciplineHeatmapCells(
  cells: readonly DisciplineStreakShareCardCell[],
  todayHktKey?: string,
): Array<{
  dateKey: string;
  shortLabel: string;
  completed: boolean;
  level: 0 | 1 | 2 | 3;
  isToday: boolean;
}> {
  const slice = cells.slice(-30);
  const padCount = Math.max(0, 30 - slice.length);
  const padded: Array<{
    dateKey: string;
    shortLabel: string;
    completed: boolean;
    level: 0 | 1 | 2 | 3;
    isToday: boolean;
  }> = [];

  for (let i = 0; i < padCount; i += 1) {
    padded.push({
      dateKey: "",
      shortLabel: "",
      completed: false,
      level: 0,
      isToday: false,
    });
  }

  for (const raw of slice) {
    const rawLevel =
      typeof raw.level === "number" && Number.isFinite(raw.level)
        ? Math.max(0, Math.min(3, Math.floor(raw.level)))
        : typeof raw.stepsDone === "number" && Number.isFinite(raw.stepsDone)
          ? Math.max(0, Math.min(3, Math.floor(raw.stepsDone)))
          : raw.completed
            ? 3
            : 0;
    const completed = raw.completed === true || rawLevel >= 3;
    const level = (completed ? 3 : rawLevel) as 0 | 1 | 2 | 3;
    padded.push({
      dateKey: typeof raw.dateKey === "string" ? raw.dateKey.trim() : "",
      shortLabel:
        typeof raw.shortLabel === "string" ? raw.shortLabel.trim() : "",
      completed,
      level,
      isToday: raw.isToday === true,
    });
  }

  let todayIdx = padded.findIndex((cell) => cell.isToday);
  if (todayIdx === -1 && todayHktKey) {
    const cleanKey = todayHktKey.trim();
    todayIdx = padded.findIndex((cell) => cell.dateKey === cleanKey);
  }
  if (todayIdx === -1) {
    todayIdx = padded.length - 1;
  }

  return padded.map((cell, idx) => ({
    ...cell,
    isToday: idx === todayIdx,
  }));
}

function disciplineTileVisual(
  completed: boolean,
  level: 0 | 1 | 2 | 3,
): { fill: string; stroke: string } {
  if (completed || level === 3) {
    return { fill: COLORS.gold, stroke: "#f0cf65" };
  }
  if (level === 2) {
    return { fill: "#7c651e", stroke: "#b8942d" };
  }
  if (level === 1) {
    return { fill: "#3d3214", stroke: "#6b571d" };
  }
  return { fill: COLORS.frame, stroke: "#2b3b54" };
}

/**
 * 4. Sleep-Well Discipline Streak Certificate Institutional Share Card (1200×630 SVG).
 */
export function buildDisciplineStreakShareCardSvg(
  input: DisciplineStreakShareCardInput,
): string {
  const normalizedCells = normalizeDisciplineHeatmapCells(
    input.cells ?? [],
    input.todayHktKey,
  );
  const currentStreak = clampNonNegativeInt(input.currentStreakDays, 0);
  const bestStreak = Math.max(
    currentStreak,
    clampNonNegativeInt(input.bestStreakDays, 0),
  );
  const completedLast30 = Math.min(
    30,
    clampNonNegativeInt(input.completedLast30Days, 0),
  );
  const consistencyPct = Math.min(
    100,
    typeof input.consistencyPct === "number" &&
      Number.isFinite(input.consistencyPct)
      ? Math.max(0, Math.round(input.consistencyPct))
      : Math.round((completedLast30 / 30) * 100),
  );
  const computedLast7 = normalizedCells
    .slice(-7)
    .filter((cell) => cell.completed).length;
  const completedLast7 = Math.min(
    7,
    typeof input.completedLast7Days === "number" &&
      Number.isFinite(input.completedLast7Days)
      ? Math.max(0, Math.round(input.completedLast7Days))
      : computedLast7,
  );
  const totalCompletedDays =
    typeof input.totalCompletedDays === "number" &&
    Number.isFinite(input.totalCompletedDays)
      ? Math.max(completedLast30, Math.round(input.totalCompletedDays))
      : null;
  const todayCell =
    normalizedCells.find((cell) => cell.isToday) ??
    normalizedCells[normalizedCells.length - 1];
  const todayCompleted =
    typeof input.todayCompleted === "boolean"
      ? input.todayCompleted
      : Boolean(todayCell?.completed);

  const firstDatedCell = normalizedCells.find(
    (cell) => cell.shortLabel || cell.dateKey,
  );
  const lastDatedCell = [...normalizedCells]
    .reverse()
    .find((cell) => cell.shortLabel || cell.dateKey);
  const rangeStartLabel =
    firstDatedCell?.shortLabel || firstDatedCell?.dateKey || "Day 1";
  const rangeEndLabel =
    lastDatedCell?.shortLabel || lastDatedCell?.dateKey || "Today";
  const rangeSummary = `${rangeStartLabel} → ${rangeEndLabel} · ${completedLast30}/30 complete`;

  const subtitleText = input.traderLabel?.trim()
    ? `${input.traderLabel.trim()} · 30-Day Pre-Sleep Execution Verification`
    : "30-Day Pre-Sleep Execution Verification · Stops, Limits & Anti-FOMO Ritual";

  const statusTone = todayCompleted
    ? {
        bg: COLORS.emeraldBg,
        border: COLORS.emerald,
        titleColor: COLORS.emeraldText,
        title: "✓ TODAY COMPLETE",
      }
    : {
        bg: COLORS.goldSoftBg,
        border: COLORS.gold,
        titleColor: COLORS.goldText,
        title: "SLEEP-WELL RITUAL",
      };

  // 3 Institutional KPI Blocks (x=48..1152, width 356 each, gap 18)
  const kpiY = 170;
  const kpiH = 142;
  const kpiW = 356;
  const kpiGap = 18;
  const kpiX = (idx: number) => 48 + idx * (kpiW + kpiGap);

  const consistencyColor =
    consistencyPct >= 70
      ? COLORS.emeraldText
      : consistencyPct >= 40
        ? COLORS.goldText
        : COLORS.textPrimary;

  // 30-Day Heatmap Grid: 15 columns × 2 rows inside panel (x=48..1152, y=332..552)
  const gridPanelY = 332;
  const gridPanelH = 220;
  const cols = 15;
  const tileW = 58;
  const tileH = 44;
  const gapX = 12;
  const gapY = 14;
  const gridStartX = 81;
  const gridStartY = 392;

  let todayRingSvg = "";
  const tilesSvg = normalizedCells
    .map((cell, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const tx = gridStartX + col * (tileW + gapX);
      const ty = gridStartY + row * (tileH + gapY);
      const tone = disciplineTileVisual(cell.completed, cell.level);
      const dateAttr = cell.dateKey
        ? ` data-date="${escapeXml(cell.dateKey)}"`
        : "";
      const todayAttr = cell.isToday ? ' data-today="true"' : "";

      if (cell.isToday) {
        todayRingSvg = `    <rect x="${tx - 3}" y="${ty - 3}" width="${tileW + 6}" height="${tileH + 6}" rx="10" fill="none" stroke="${COLORS.textPrimary}" stroke-opacity="0.82" stroke-width="2" data-today-ring="true" />`;
      }

      return `    <rect x="${tx}" y="${ty}" width="${tileW}" height="${tileH}" rx="8" fill="${tone.fill}" stroke="${tone.stroke}" stroke-width="1" data-heatmap-tile="true" data-completed="${cell.completed ? "true" : "false"}" data-level="${cell.level}"${todayAttr}${dateAttr} />`;
    })
    .join("\n");

  const bodySvg = [
    `  <!-- Hero Title & Ritual Status -->`,
    `  <text x="48" y="114" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="38" font-weight="800" letter-spacing="-0.8">Discipline Streak Certificate</text>`,
    `  <text x="48" y="146" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="14" font-weight="500">${truncateAndEscape(subtitleText, 78)}</text>`,
    `  <rect x="864" y="72" width="288" height="78" rx="14" fill="${statusTone.bg}" stroke="${statusTone.border}" stroke-width="1.6" />`,
    `  <text x="1008" y="106" text-anchor="middle" fill="${statusTone.titleColor}" font-family="${FONT_MONO}" font-size="15.5" font-weight="800" letter-spacing="1">${escapeXml(statusTone.title)}</text>`,
    `  <text x="1008" y="132" text-anchor="middle" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12.5" font-weight="600">${escapeXml(`Last 7d: ${completedLast7}/7 · 30d: ${consistencyPct}%`)}</text>`,
    ``,
    `  <!-- 3 Bold Institutional KPI Blocks -->`,
    `  <!-- 1. Current Streak -->`,
    `  <rect x="${kpiX(0)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${currentStreak > 0 ? COLORS.goldSoftBorder : COLORS.frame}" stroke-width="1.2" />`,
    `  <text x="${kpiX(0) + 24}" y="${kpiY + 32}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.4">CURRENT STREAK</text>`,
    `  <text x="${kpiX(0) + 24}" y="${kpiY + 90}" fill="${currentStreak > 0 ? COLORS.goldText : COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="44" font-weight="800">${escapeXml(`${currentStreak}d`)}</text>`,
    `  <text x="${kpiX(0) + 24}" y="${kpiY + 122}" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="13">${escapeXml(currentStreak > 0 ? "Consecutive Sleep-Well nights" : "Ready to start today's streak")}</text>`,
    ``,
    `  <!-- 2. Best Streak -->`,
    `  <rect x="${kpiX(1)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.2" />`,
    `  <text x="${kpiX(1) + 24}" y="${kpiY + 32}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.4">BEST STREAK</text>`,
    `  <text x="${kpiX(1) + 24}" y="${kpiY + 90}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="44" font-weight="800">${escapeXml(`${bestStreak}d`)}</text>`,
    `  <text x="${kpiX(1) + 24}" y="${kpiY + 122}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="12.5">${escapeXml(totalCompletedDays != null ? `${totalCompletedDays} total Sleep-Well days` : "All-time consecutive record")}</text>`,
    ``,
    `  <!-- 3. 30-Day Consistency -->`,
    `  <rect x="${kpiX(2)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.2" />`,
    `  <text x="${kpiX(2) + 24}" y="${kpiY + 32}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.4">30-DAY CONSISTENCY</text>`,
    `  <text x="${kpiX(2) + 24}" y="${kpiY + 90}" fill="${consistencyColor}" font-family="${FONT_MONO}" font-size="44" font-weight="800">${escapeXml(`${consistencyPct}%`)}</text>`,
    `  <text x="${kpiX(2) + 24}" y="${kpiY + 122}" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12.5" font-weight="600">${escapeXml(`${completedLast30}/30 days · Last 7d: ${completedLast7}/7`)}</text>`,
    ``,
    `  <!-- 30-Day Inline SVG Heatmap Grid -->`,
    `  <rect x="48" y="${gridPanelY}" width="1104" height="${gridPanelH}" rx="14" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.2" />`,
    `  <text x="81" y="${gridPanelY + 34}" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.4">30-DAY EXECUTION HEATMAP (HKT)</text>`,
    `  <text x="1119" y="${gridPanelY + 34}" text-anchor="end" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${truncateAndEscape(rangeSummary, 54)}</text>`,
    `  <g id="discipline-heatmap-tiles">`,
    tilesSvg,
    `  </g>`,
    `  <g id="discipline-today-ring">`,
    todayRingSvg,
    `  </g>`,
    `  <g id="discipline-heatmap-legend">`,
    `    <circle cx="87" cy="527" r="5" fill="${COLORS.gold}" />`,
    `    <text x="99" y="531" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="12" font-weight="500">Completed (3/3)</text>`,
    `    <circle cx="222" cy="527" r="5" fill="#7c651e" />`,
    `    <text x="234" y="531" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="12" font-weight="500">Partial (1–2/3)</text>`,
    `    <circle cx="348" cy="527" r="5" fill="${COLORS.frame}" stroke="#2b3b54" stroke-width="1" />`,
    `    <text x="360" y="531" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="12" font-weight="500">Missed / Rest</text>`,
    `    <circle cx="468" cy="527" r="5" fill="none" stroke="${COLORS.textPrimary}" stroke-opacity="0.82" stroke-width="1.6" />`,
    `    <text x="480" y="531" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="12" font-weight="500">Today (HKT)</text>`,
    `    <text x="1119" y="531" text-anchor="end" fill="${COLORS.textSubtle}" font-family="${FONT_MONO}" font-size="11.5" font-weight="600">Stops checked · FOMO skipped · GTC staged</text>`,
    `  </g>`,
  ].join("\n");

  return renderCardChrome({
    eyebrow: "SLEEP-WELL DISCIPLINE RECORD",
    eyebrowColor: COLORS.goldText,
    hktStamp: formatHktDateStamp(input.now),
    footerLeft: DISCIPLINE_STREAK_WATERMARK,
    footerRight: `${currentStreak}D STREAK · ${consistencyPct}% 30D`,
    bodySvg,
  });
}

/**
 * Build and download the 1200×630 2× Retina Discipline Streak Certificate PNG
 * (`marketpulse-discipline-streak-YYYY-MM-DD.png`) with graceful `.svg` fallback.
 */
export async function downloadDisciplineStreakShareCardPng(
  input: DisciplineStreakShareCardInput,
): Promise<boolean> {
  const svg = buildDisciplineStreakShareCardSvg(input);
  const filename = disciplineStreakShareCardFilename(
    input.todayHktKey,
    input.now,
  );
  return downloadShareCardPng(svg, filename);
}

function clampPct1(value: number | undefined | null): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  const clamped = Math.max(0, Math.min(100, value));
  const rounded = Math.round((clamped + Number.EPSILON) * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

function fmtSignedPct1(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function fmtWholeCash(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

function fmtSignedCash(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const rounded = round2(value);
  if (rounded === 0) return `${prefix}0.00`;
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${fmtCash(rounded, prefix)}`;
}

/**
 * 5. Privacy-Safe Portfolio Health Institutional Share Card (1200×630 SVG).
 * Supports `maskBalances: true` (% only flex mode that hides exact cash/equity balances)
 * and `maskBalances: false` (full balance + percentage mode).
 */
export function buildPortfolioHealthShareCardSvg(
  input: PortfolioHealthShareCardInput,
): string {
  const maskBalances = input.maskBalances ?? true;
  const currency = input.displayCurrency === "USD" ? "USD" : "HKD";
  const prefix = currency === "HKD" ? "HK$" : "$";

  const hkexPct = clampPct1(input.hkexPct);
  const usPct = clampPct1(input.usPct);
  const cashPct = clampPct1(input.cashPct);

  const normalizedTopHoldings = (input.topHoldings ?? [])
    .filter((item) => item && typeof item.ticker === "string" && item.ticker.trim())
    .slice(0, 4)
    .map((item) => {
      const ticker = item.ticker.trim().toUpperCase();
      const market: "HKEX" | "US" =
        item.market === "HKEX" || item.market === "US"
          ? item.market
          : ticker.endsWith(".HK")
            ? "HKEX"
            : "US";
      const weightPct = clampPct1(item.weightPct);
      const pnlPct =
        typeof item.pnlPct === "number" && Number.isFinite(item.pnlPct)
          ? Math.round((item.pnlPct + Number.EPSILON) * 10) / 10
          : null;
      return {
        ticker,
        market,
        weightPct,
        pnlPct,
        hasStop: item.hasStop === true,
      };
    });

  const totalHoldings = Math.max(
    normalizedTopHoldings.length,
    clampNonNegativeInt(input.totalHoldingsCount, normalizedTopHoldings.length),
  );
  const protectedCount = Math.min(
    totalHoldings,
    clampNonNegativeInt(input.protectedCount, 0),
  );
  const stopCoveragePct =
    totalHoldings > 0 ? Math.round((protectedCount / totalHoldings) * 100) : 0;

  const returnPct = Number.isFinite(input.unrealizedPnlPct)
    ? Math.round((input.unrealizedPnlPct + Number.EPSILON) * 10) / 10
    : 0;
  const returnPctText = fmtSignedPct1(returnPct);
  const returnColor =
    returnPct > 0
      ? COLORS.emeraldText
      : returnPct < 0
        ? COLORS.crimsonText
        : COLORS.textPrimary;

  const stress5PctAbs = Number.isFinite(input.overnightShock5Pct)
    ? Math.round((Math.abs(input.overnightShock5Pct) + Number.EPSILON) * 10) / 10
    : 0;
  const stress5PctText =
    stress5PctAbs === 0 ? "0.0%" : `-${stress5PctAbs.toFixed(1)}%`;

  const topTicker =
    (typeof input.maxSingleNameTicker === "string" &&
      input.maxSingleNameTicker.trim().toUpperCase()) ||
    normalizedTopHoldings[0]?.ticker ||
    "";
  const topWeightPct =
    typeof input.maxSingleNamePct === "number" &&
    Number.isFinite(input.maxSingleNamePct)
      ? clampPct1(input.maxSingleNamePct)
      : (normalizedTopHoldings[0]?.weightPct ?? 0);
  const isOverConcentrated = topWeightPct > 30;

  const fxText =
    typeof input.fxRate === "number" &&
    Number.isFinite(input.fxRate) &&
    input.fxRate > 0
      ? input.fxRate.toFixed(2)
      : null;

  const marketSplitSummary = `HKEX ${fmtPct(hkexPct)}% · US ${fmtPct(usPct)}% · Cash ${fmtPct(cashPct)}%`;
  const topPositionSummary = topTicker
    ? `Top Position: ${topTicker} ${fmtPct(topWeightPct)}%`
    : "No concentrated single-name position";
  const subtitleText = `${marketSplitSummary} · ${protectedCount}/${totalHoldings} Protected`;

  // Header status pill (top-right)
  const badgeSvg = maskBalances
    ? [
        `  <rect x="844" y="70" width="308" height="78" rx="14" fill="${COLORS.goldSoftBg}" stroke="${COLORS.gold}" stroke-width="1.6" />`,
        `  <text x="998" y="104" text-anchor="middle" fill="${COLORS.goldText}" font-family="${FONT_MONO}" font-size="14.5" font-weight="800" letter-spacing="1.1">PRIVACY MODE · % ONLY</text>`,
        `  <text x="998" y="129" text-anchor="middle" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="12" font-weight="500">Exact cash &amp; equity balances hidden</text>`,
      ].join("\n")
    : [
        `  <rect x="844" y="70" width="308" height="78" rx="14" fill="${COLORS.panel}" stroke="${COLORS.goldSoftBorder}" stroke-width="1.4" />`,
        `  <text x="998" y="104" text-anchor="middle" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="14.5" font-weight="800" letter-spacing="1.1">${escapeXml(`${currency} FULL SNAPSHOT`)}</text>`,
        `  <text x="998" y="129" text-anchor="middle" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${escapeXml(fxText ? `USD/HKD ${fxText} · ${totalHoldings} holdings` : `${totalHoldings} active holdings`)}</text>`,
      ].join("\n");

  // Horizontal Allocation Ribbon (x=72..1128, w=1056)
  const ribbonX = 72;
  const ribbonY = 204;
  const ribbonW = 1056;
  const ribbonH = 18;
  const rawSplitSum = hkexPct + usPct + cashPct;
  const hkW = rawSplitSum > 0 ? round2((hkexPct / rawSplitSum) * ribbonW) : 0;
  const usW = rawSplitSum > 0 ? round2((usPct / rawSplitSum) * ribbonW) : 0;
  const cashW =
    rawSplitSum > 0 ? Math.max(0, round2(ribbonW - hkW - usW)) : 0;

  const ribbonSegments = [
    `    <rect x="${ribbonX}" y="${ribbonY}" width="${ribbonW}" height="${ribbonH}" fill="${COLORS.frame}" />`,
    hkW > 0
      ? `    <rect x="${ribbonX}" y="${ribbonY}" width="${hkW}" height="${ribbonH}" fill="${COLORS.gold}" data-allocation-segment="hkex" />`
      : "",
    usW > 0
      ? `    <rect x="${round2(ribbonX + hkW)}" y="${ribbonY}" width="${usW}" height="${ribbonH}" fill="${COLORS.sky}" data-allocation-segment="us" />`
      : "",
    cashW > 0
      ? `    <rect x="${round2(ribbonX + hkW + usW)}" y="${ribbonY}" width="${cashW}" height="${ribbonH}" fill="${COLORS.textSubtle}" data-allocation-segment="cash" />`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  // 4 Institutional KPI Blocks (y=276..414, h=138, w=264, gap=16)
  const kpiY = 276;
  const kpiH = 138;
  const kpiW = 264;
  const kpiGap = 16;
  const kpiX = (idx: number) => 48 + idx * (kpiW + kpiGap);

  const equityValueText = maskBalances
    ? "••• (Hidden)"
    : fmtWholeCash(input.totalEquity, prefix);
  const equitySubText = maskBalances
    ? `Privacy-safe % mode · ${totalHoldings} ${totalHoldings === 1 ? "holding" : "holdings"}`
    : `${currency} book · ${totalHoldings} ${totalHoldings === 1 ? "holding" : "holdings"}${fxText ? ` @ ${fxText}` : ""}`;

  const pnlSubText = maskBalances
    ? "••• (Hidden)"
    : `${fmtSignedCash(input.unrealizedPnl, prefix)} unrealized P&L`;

  const stopColor =
    totalHoldings > 0 && protectedCount === totalHoldings
      ? COLORS.emeraldText
      : stopCoveragePct >= 50
        ? COLORS.goldText
        : COLORS.amberText;

  const stressSubText = maskBalances
    ? "Total equity impact · Cash buffered"
    : typeof input.overnightShock5Amount === "number" &&
        Number.isFinite(input.overnightShock5Amount) &&
        Math.abs(input.overnightShock5Amount) > 0
      ? `-${fmtWholeCash(input.overnightShock5Amount, prefix)} est. drawdown`
      : "Total equity impact · Cash buffered";

  // Top Holdings Bar (y=432..552, h=120)
  const holdingsPanelY = 432;
  const holdingsPanelH = 120;
  const guardStatusText = topTicker
    ? isOverConcentrated
      ? `${topTicker} ${topWeightPct.toFixed(1)}% · Above 30% single-name cap`
      : `Balanced · Max single-name ${topWeightPct.toFixed(1)}%`
    : "Add holdings to monitor concentration";
  const guardStatusColor =
    topTicker && isOverConcentrated
      ? COLORS.amberText
      : topTicker
        ? COLORS.emeraldText
        : COLORS.textMuted;

  const slotCount = Math.max(1, normalizedTopHoldings.length);
  const slotGap = 16;
  const totalSlotsW = 1056;
  const slotW = round2(
    (totalSlotsW - slotGap * (Math.min(4, slotCount) - 1)) /
      Math.min(4, slotCount),
  );

  const topHoldingsSvg =
    normalizedTopHoldings.length === 0
      ? `  <text x="72" y="514" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="14">No active holdings recorded in this snapshot.</text>`
      : normalizedTopHoldings
          .map((holding, idx) => {
            const sx = round2(72 + idx * (slotW + slotGap));
            const sy = 478;
            const sh = 56;
            const isHk = holding.market === "HKEX";
            const accentColor = isHk ? COLORS.gold : COLORS.sky;
            const overCap = holding.weightPct > 30;
            const weightPillText = `${fmtPct(holding.weightPct)}%`;
            const weightPillW = Math.max(66, estimatePillWidth(weightPillText, 12.5, 22));
            const weightPillX = round2(sx + slotW - weightPillW - 14);
            const metaLine =
              holding.pnlPct != null
                ? `${holding.market} · ${fmtSignedPct1(holding.pnlPct)}`
                : `${holding.market} · ${holding.hasStop ? "Stop armed" : "No stop"}`;
            return [
              `    <rect x="${sx}" y="${sy}" width="${slotW}" height="${sh}" rx="10" fill="${COLORS.panelDeep}" stroke="${overCap ? COLORS.amberBorder : COLORS.frame}" stroke-width="1.1" />`,
              `    <rect x="${sx}" y="${sy + 10}" width="3.5" height="${sh - 20}" rx="2" fill="${accentColor}" />`,
              `    <text x="${sx + 16}" y="${sy + 24}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="15.5" font-weight="800">${truncateAndEscape(holding.ticker, 11)}</text>`,
              `    <text x="${sx + 16}" y="${sy + 44}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="600">${truncateAndEscape(metaLine, 20)}</text>`,
              renderPill({
                x: weightPillX,
                y: sy + 14,
                width: weightPillW,
                height: 28,
                text: weightPillText,
                bg: overCap ? COLORS.amberBg : isHk ? COLORS.goldSoftBg : COLORS.skyBg,
                border: overCap
                  ? COLORS.amberBorder
                  : isHk
                    ? COLORS.goldSoftBorder
                    : COLORS.skyBorder,
                color: overCap
                  ? COLORS.amberText
                  : isHk
                    ? COLORS.goldText
                    : COLORS.sky,
                fontSize: 12.5,
              }),
            ].join("\n");
          })
          .join("\n");

  const bodySvg = [
    `  <defs>`,
    `    <clipPath id="mp-portfolio-ribbon-clip">`,
    `      <rect x="${ribbonX}" y="${ribbonY}" width="${ribbonW}" height="${ribbonH}" rx="9" />`,
    `    </clipPath>`,
    `  </defs>`,
    `  <!-- Hero Title & Privacy Badge -->`,
    `  <text x="48" y="114" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="38" font-weight="800" letter-spacing="-0.8">Portfolio Health Snapshot</text>`,
    `  <text x="48" y="146" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="13.5" font-weight="600">${truncateAndEscape(subtitleText, 68)}</text>`,
    badgeSvg,
    ``,
    `  <!-- Horizontal Market & Cash Allocation Ribbon -->`,
    `  <rect x="48" y="168" width="1104" height="90" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="72" y="193" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">MARKET &amp; CASH ALLOCATION RIBBON</text>`,
    `  <text x="1128" y="193" text-anchor="end" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="700">${escapeXml(marketSplitSummary)}</text>`,
    `  <g id="portfolio-allocation-ribbon" clip-path="url(#mp-portfolio-ribbon-clip)">`,
    ribbonSegments,
    `  </g>`,
    `  <g id="portfolio-allocation-legend">`,
    `    <circle cx="78" cy="242" r="5" fill="${COLORS.gold}" />`,
    `    <text x="90" y="246" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${escapeXml(`HKEX ${fmtPct(hkexPct)}%`)}</text>`,
    `    <circle cx="218" cy="242" r="5" fill="${COLORS.sky}" />`,
    `    <text x="230" y="246" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${escapeXml(`US ${fmtPct(usPct)}%`)}</text>`,
    `    <circle cx="342" cy="242" r="5" fill="${COLORS.textSubtle}" />`,
    `    <text x="354" y="246" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${escapeXml(`Idle Cash ${fmtPct(cashPct)}%`)}</text>`,
    `    <text x="1128" y="246" text-anchor="end" fill="${COLORS.goldText}" font-family="${FONT_MONO}" font-size="12" font-weight="700">${truncateAndEscape(topPositionSummary, 34)}</text>`,
    `  </g>`,
    ``,
    `  <!-- 4 Crisp Institutional KPI Cards -->`,
    `  <!-- 1. Portfolio Equity / Mode -->`,
    `  <rect x="${kpiX(0)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${maskBalances ? COLORS.goldSoftBorder : COLORS.frame}" stroke-width="1.1" />`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 30}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">${maskBalances ? "PORTFOLIO EQUITY / MODE" : "PORTFOLIO EQUITY"}</text>`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 84}" fill="${maskBalances ? COLORS.goldText : COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="${maskBalances ? 26 : 30}" font-weight="800">${truncateAndEscape(equityValueText, 16)}</text>`,
    `  <text x="${kpiX(0) + 20}" y="${kpiY + 116}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5">${truncateAndEscape(equitySubText, 30)}</text>`,
    ``,
    `  <!-- 2. Unrealized Return -->`,
    `  <rect x="${kpiX(1)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 30}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">UNREALIZED RETURN</text>`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 84}" fill="${returnColor}" font-family="${FONT_MONO}" font-size="34" font-weight="800">${escapeXml(returnPctText)}</text>`,
    `  <text x="${kpiX(1) + 20}" y="${kpiY + 116}" fill="${maskBalances ? COLORS.textMuted : returnColor}" font-family="${FONT_MONO}" font-size="11.5" font-weight="600">${truncateAndEscape(pnlSubText, 30)}</text>`,
    ``,
    `  <!-- 3. Stop-Loss Protection -->`,
    `  <rect x="${kpiX(2)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 30}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">STOP-LOSS PROTECTION</text>`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 84}" fill="${stopColor}" font-family="${FONT_MONO}" font-size="30" font-weight="800">${escapeXml(`${protectedCount}/${totalHoldings} · ${stopCoveragePct}%`)}</text>`,
    `  <text x="${kpiX(2) + 20}" y="${kpiY + 116}" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="11.5" font-weight="600">${escapeXml(`${protectedCount}/${totalHoldings} Protected`)}</text>`,
    ``,
    `  <!-- 4. Overnight -5% Stress -->`,
    `  <rect x="${kpiX(3)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `  <text x="${kpiX(3) + 20}" y="${kpiY + 30}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">OVERNIGHT -5% STRESS</text>`,
    `  <text x="${kpiX(3) + 20}" y="${kpiY + 84}" fill="${stress5PctAbs > 0 ? COLORS.crimsonText : COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="34" font-weight="800">${escapeXml(stress5PctText)}</text>`,
    `  <text x="${kpiX(3) + 20}" y="${kpiY + 116}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5">${truncateAndEscape(stressSubText, 30)}</text>`,
    ``,
    `  <!-- Top Holdings Weight Bar (Up to 4 Tickers, % Only) -->`,
    `  <rect x="48" y="${holdingsPanelY}" width="1104" height="${holdingsPanelH}" rx="12" fill="${COLORS.panel}" stroke="${isOverConcentrated ? COLORS.amberBorder : COLORS.frame}" stroke-width="1.1" />`,
    `  <text x="72" y="${holdingsPanelY + 30}" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">TOP HOLDINGS WEIGHTS (% OF TOTAL EQUITY)</text>`,
    `  <text x="1128" y="${holdingsPanelY + 30}" text-anchor="end" fill="${guardStatusColor}" font-family="${FONT_MONO}" font-size="12" font-weight="700">${truncateAndEscape(guardStatusText, 52)}</text>`,
    `  <g id="portfolio-top-holdings">`,
    topHoldingsSvg,
    `  </g>`,
  ].join("\n");

  return renderCardChrome({
    eyebrow: "PORTFOLIO HEALTH SNAPSHOT",
    eyebrowColor: COLORS.goldText,
    hktStamp: formatHktDateStamp(input.now),
    footerLeft: PORTFOLIO_HEALTH_WATERMARK,
    footerRight: maskBalances
      ? "PRIVACY MODE · % ONLY"
      : `${currency} PORTFOLIO HEALTH`,
    bodySvg,
  });
}

/**
 * Build and download the 1200×630 2× Retina Privacy-Safe Portfolio Health PNG
 * (`marketpulse-portfolio-health-YYYY-MM-DD.png`) with graceful `.svg` fallback.
 */
export async function downloadPortfolioHealthShareCardPng(
  input: PortfolioHealthShareCardInput,
): Promise<boolean> {
  const svg = buildPortfolioHealthShareCardSvg(input);
  const filename = portfolioHealthShareCardFilename(input.now);
  return downloadShareCardPng(svg, filename);
}

function stripCompareCitations(raw: string): string {
  return raw
    .replace(/\s*\[SOURCE:[^\]]*\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCompareSignalBadge(
  raw: string | null | undefined,
): "BULLISH" | "BEARISH" | "NEUTRAL" | "MIXED" {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  if (upper === "MIXED") return "MIXED";
  return "NEUTRAL";
}

function compareSignalTone(
  signal: "BULLISH" | "BEARISH" | "NEUTRAL" | "MIXED",
): { bg: string; border: string; color: string } {
  if (signal === "BULLISH") {
    return {
      bg: COLORS.emeraldBg,
      border: COLORS.emeraldBorder,
      color: COLORS.emeraldText,
    };
  }
  if (signal === "BEARISH") {
    return {
      bg: COLORS.crimsonBg,
      border: COLORS.crimsonBorder,
      color: COLORS.crimsonText,
    };
  }
  if (signal === "MIXED") {
    return {
      bg: COLORS.amberBg,
      border: COLORS.amberBorder,
      color: COLORS.amberText,
    };
  }
  return {
    bg: COLORS.panelDeep,
    border: COLORS.frameSoft,
    color: COLORS.textSecondary,
  };
}

function resolveCompareMovePill(leg: CompareSideShareCardLeg): {
  label: string;
  bg: string;
  border: string;
  color: string;
} | null {
  const explicitLabel = leg.move1dLabel?.trim();
  if (explicitLabel) {
    const isGap = leg.isGap === true || /^gap\b/i.test(explicitLabel);
    if (isGap) {
      return {
        label: explicitLabel,
        bg: COLORS.amberBg,
        border: COLORS.amberBorder,
        color: COLORS.amberText,
      };
    }
    const isPositive =
      typeof leg.change1dPct === "number" && Number.isFinite(leg.change1dPct)
        ? leg.change1dPct > 0
        : explicitLabel.includes("+");
    const isNegative =
      typeof leg.change1dPct === "number" && Number.isFinite(leg.change1dPct)
        ? leg.change1dPct < 0
        : explicitLabel.includes("-");
    if (isPositive) {
      return {
        label: explicitLabel,
        bg: COLORS.emeraldBg,
        border: COLORS.emeraldBorder,
        color: COLORS.emeraldText,
      };
    }
    if (isNegative) {
      return {
        label: explicitLabel,
        bg: COLORS.crimsonBg,
        border: COLORS.crimsonBorder,
        color: COLORS.crimsonText,
      };
    }
    return {
      label: explicitLabel,
      bg: COLORS.panel,
      border: COLORS.frameSoft,
      color: COLORS.textSecondary,
    };
  }

  if (typeof leg.change1dPct !== "number" || !Number.isFinite(leg.change1dPct)) {
    return null;
  }

  const rounded1 =
    (Math.sign(leg.change1dPct) *
      Math.round((Math.abs(leg.change1dPct) + Number.EPSILON) * 10)) /
    10;
  const normalized = Math.abs(rounded1) < 0.05 ? 0 : rounded1;
  const sign = normalized > 0 ? "+" : normalized < 0 ? "-" : "";
  const absFixed = Math.abs(normalized).toFixed(1);
  const isGap = leg.isGap === true || Math.abs(normalized) >= 3.0;
  const label = isGap ? `Gap ${sign}${absFixed}%` : `1D ${sign}${absFixed}%`;

  if (isGap) {
    return {
      label,
      bg: COLORS.amberBg,
      border: COLORS.amberBorder,
      color: COLORS.amberText,
    };
  }
  if (normalized > 0) {
    return {
      label,
      bg: COLORS.emeraldBg,
      border: COLORS.emeraldBorder,
      color: COLORS.emeraldText,
    };
  }
  if (normalized < 0) {
    return {
      label,
      bg: COLORS.crimsonBg,
      border: COLORS.crimsonBorder,
      color: COLORS.crimsonText,
    };
  }
  return {
    label,
    bg: COLORS.panel,
    border: COLORS.frameSoft,
    color: COLORS.textSecondary,
  };
}

interface NormalizedCompareLeg {
  ticker: string;
  companyName: string;
  market: "US" | "HKEX";
  currencyPrefix: "$" | "HK$";
  signal: "BULLISH" | "BEARISH" | "NEUTRAL" | "MIXED";
  spot: number | null;
  movePill: { label: string; bg: string; border: string; color: string } | null;
  conviction: number | null;
  evidencePct: number | null;
  bullishCount: number;
  neutralCount: number;
  bearishCount: number;
  keyEdge: string;
  spotRr: number | null;
}

function normalizeCompareLeg(
  leg: CompareSideShareCardLeg,
  fallbackTicker: string,
): NormalizedCompareLeg {
  const ticker = leg.ticker?.trim().toUpperCase() || fallbackTicker;
  const market: "US" | "HKEX" =
    leg.market === "HKEX" || leg.market === "US"
      ? leg.market
      : leg.currencyPrefix === "HK$" || ticker.endsWith(".HK")
        ? "HKEX"
        : "US";
  const currencyPrefix: "$" | "HK$" =
    leg.currencyPrefix === "HK$" || leg.currencyPrefix === "$"
      ? leg.currencyPrefix
      : market === "HKEX"
        ? "HK$"
        : "$";
  const companyName =
    leg.companyName?.trim() || (market === "HKEX" ? "HKEX Equity" : "US Equity");
  const signal = normalizeCompareSignalBadge(leg.signal);
  const spot =
    typeof leg.spot === "number" && Number.isFinite(leg.spot) && leg.spot > 0
      ? leg.spot
      : null;
  const conviction =
    typeof leg.conviction === "number" && Number.isFinite(leg.conviction)
      ? Math.max(0, Math.min(5, Math.round(leg.conviction * 10) / 10))
      : null;
  const evidencePct =
    typeof leg.evidencePct === "number" && Number.isFinite(leg.evidencePct)
      ? Math.max(0, Math.min(100, Math.round(leg.evidencePct)))
      : null;
  const spotRr =
    typeof leg.spotRr === "number" &&
    Number.isFinite(leg.spotRr) &&
    leg.spotRr > 0
      ? leg.spotRr
      : null;
  const rawEdge = leg.keyEdge?.trim() || leg.keyCatalyst?.trim() || "";
  const cleanedEdge = rawEdge ? stripCompareCitations(rawEdge) : "";

  return {
    ticker,
    companyName,
    market,
    currencyPrefix,
    signal,
    spot,
    movePill: resolveCompareMovePill(leg),
    conviction,
    evidencePct,
    bullishCount: clampNonNegativeInt(leg.bullishCount, 0),
    neutralCount: clampNonNegativeInt(leg.neutralCount, 0),
    bearishCount: clampNonNegativeInt(leg.bearishCount, 0),
    keyEdge: cleanedEdge || "Awaiting specialist catalyst summary",
    spotRr,
  };
}

function buildDefaultWinnerReason(
  winner: NormalizedCompareLeg,
  loser: NormalizedCompareLeg,
): string {
  const edges: string[] = [];
  if (
    winner.conviction != null &&
    (loser.conviction == null || winner.conviction - loser.conviction >= 0.05)
  ) {
    edges.push("4-Desk Conviction");
  }
  if (
    winner.evidencePct != null &&
    (loser.evidencePct == null || winner.evidencePct > loser.evidencePct)
  ) {
    edges.push("Evidence");
  }
  if (winner.bullishCount > loser.bullishCount) {
    edges.push("Desk Alignment");
  }
  if (edges.length === 0) return "Stronger 4-Desk Consensus";
  if (edges.length === 1) return `Higher ${edges[0]}`;
  if (edges.length === 2) return `Higher ${edges[0]} & ${edges[1]}`;
  return `Higher ${edges[0]}, ${edges[1]} & ${edges[2]}`;
}

function renderCompareLegColumn(params: {
  side: "A" | "B";
  x: number;
  leg: NormalizedCompareLeg;
  isWinner: boolean;
}): string {
  const { side, x, leg, isWinner } = params;
  const cardY = 142;
  const cardW = 534;
  const cardH = 410;
  const innerX = x + 24;
  const innerW = cardW - 48; // 486px
  const rightEdge = innerX + innerW;

  const signalTone = compareSignalTone(leg.signal);
  const marketTone =
    leg.market === "HKEX"
      ? {
          bg: COLORS.goldSoftBg,
          border: COLORS.goldSoftBorder,
          color: COLORS.goldText,
        }
      : {
          bg: COLORS.skyBg,
          border: COLORS.skyBorder,
          color: COLORS.sky,
        };

  const marketPillW = leg.market === "HKEX" ? 64 : 50;
  const marketPillX = rightEdge - marketPillW;

  const winnerPillW = 78;
  const winnerPillX = marketPillX - winnerPillW - 8;

  const stancePillW = Math.max(92, estimatePillWidth(leg.signal, 12, 26));
  const stancePillX = rightEdge - stancePillW;

  const spotText =
    leg.spot != null ? fmtPrice(leg.spot, leg.currencyPrefix) : "—";
  const spotLabel =
    leg.spotRr != null
      ? `LIVE SPOT · R:R ${leg.spotRr.toFixed(1)}:1`
      : "LIVE SPOT";

  const movePillW = leg.movePill
    ? Math.min(144, Math.max(88, estimatePillWidth(leg.movePill.label, 11.5, 22)))
    : 0;
  const movePillX = rightEdge - 14 - movePillW;

  const convText = leg.conviction != null ? `${leg.conviction.toFixed(1)}/5` : "—/5";
  const evText = leg.evidencePct != null ? `${leg.evidencePct}%` : "—";
  const kpiTileW = 237;
  const kpiGap = 12;

  const cardBorder = isWinner ? COLORS.gold : COLORS.frame;
  const cardStrokeWidth = isWinner ? "1.6" : "1.1";

  return [
    `  <g id="compare-leg-${side}" data-compare-leg="${side}" data-ticker="${escapeXml(leg.ticker)}" data-winner="${isWinner ? "true" : "false"}">`,
    `    <rect x="${x}" y="${cardY}" width="${cardW}" height="${cardH}" rx="14" fill="${COLORS.panel}" stroke="${cardBorder}" stroke-width="${cardStrokeWidth}" />`,
    isWinner
      ? `    <rect x="${x + 16}" y="${cardY}" width="${cardW - 32}" height="3" rx="1.5" fill="${COLORS.gold}" />`
      : "",
    `    <!-- Leg Header: Role, Winner Badge, Market Pill -->`,
    `    <text x="${innerX}" y="${cardY + 32}" fill="${isWinner ? COLORS.goldText : COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">${side === "A" ? "LEG A · PRIMARY" : "LEG B · PEER"}</text>`,
    isWinner
      ? renderPill({
          x: winnerPillX,
          y: cardY + 15,
          width: winnerPillW,
          height: 24,
          text: "★ EDGE",
          bg: COLORS.goldSoftBg,
          border: COLORS.gold,
          color: COLORS.goldText,
          fontSize: 10.5,
        })
      : "",
    renderPill({
      x: marketPillX,
      y: cardY + 15,
      width: marketPillW,
      height: 24,
      text: leg.market,
      bg: marketTone.bg,
      border: marketTone.border,
      color: marketTone.color,
      fontSize: 10.5,
    }),
    `    <!-- Ticker + Signal Stance Badge -->`,
    `    <text x="${innerX}" y="${cardY + 78}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="34" font-weight="800" letter-spacing="-0.8">${truncateAndEscape(leg.ticker, 13)}</text>`,
    renderPill({
      x: stancePillX,
      y: cardY + 50,
      width: stancePillW,
      height: 30,
      text: leg.signal,
      bg: signalTone.bg,
      border: signalTone.border,
      color: signalTone.color,
      fontSize: 12,
    }),
    `    <text x="${innerX}" y="${cardY + 104}" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="14" font-weight="600">${truncateAndEscape(leg.companyName, 44)}</text>`,
    ``,
    `    <!-- Live Spot + 1D % / Gap Strip -->`,
    `    <rect x="${innerX}" y="${cardY + 120}" width="${innerW}" height="52" rx="10" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `    <text x="${innerX + 16}" y="${cardY + 138}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10" font-weight="700" letter-spacing="1.2">${escapeXml(spotLabel)}</text>`,
    `    <text x="${innerX + 16}" y="${cardY + 163}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="22" font-weight="800">${truncateAndEscape(spotText, 18)}</text>`,
    leg.movePill
      ? renderPill({
          x: movePillX,
          y: cardY + 133,
          width: movePillW,
          height: 26,
          text: leg.movePill.label,
          bg: leg.movePill.bg,
          border: leg.movePill.border,
          color: leg.movePill.color,
          fontSize: 11.5,
        })
      : "",
    ``,
    `    <!-- 4-Desk Conviction & Audited Evidence -->`,
    `    <rect x="${innerX}" y="${cardY + 184}" width="${kpiTileW}" height="70" rx="10" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `    <text x="${innerX + 16}" y="${cardY + 206}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10" font-weight="700" letter-spacing="1.2">4-DESK CONVICTION</text>`,
    `    <text x="${innerX + 16}" y="${cardY + 240}" fill="${isWinner ? COLORS.goldText : COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="26" font-weight="800">${escapeXml(convText)}</text>`,
    ``,
    `    <rect x="${innerX + kpiTileW + kpiGap}" y="${cardY + 184}" width="${kpiTileW}" height="70" rx="10" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `    <text x="${innerX + kpiTileW + kpiGap + 16}" y="${cardY + 206}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10" font-weight="700" letter-spacing="1.2">AUDITED EVIDENCE</text>`,
    `    <text x="${innerX + kpiTileW + kpiGap + 16}" y="${cardY + 240}" fill="${leg.evidencePct != null && leg.evidencePct >= 80 ? COLORS.emeraldText : COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="26" font-weight="800">${escapeXml(evText)}</text>`,
    ``,
    `    <!-- 4-Desk Split Strip -->`,
    `    <rect x="${innerX}" y="${cardY + 266}" width="${innerW}" height="44" rx="10" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `    <text x="${innerX + 16}" y="${cardY + 292}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.2">4-DESK SPLIT</text>`,
    `    <text x="${rightEdge - 16}" y="${cardY + 292}" text-anchor="end" font-family="${FONT_MONO}" font-size="13.5" font-weight="700"><tspan fill="${COLORS.emeraldText}">${leg.bullishCount} Bull</tspan><tspan fill="${COLORS.textSubtle}"> · </tspan><tspan fill="${COLORS.textSecondary}">${leg.neutralCount} Hold</tspan><tspan fill="${COLORS.textSubtle}"> · </tspan><tspan fill="${COLORS.crimsonText}">${leg.bearishCount} Bear</tspan></text>`,
    ``,
    `    <!-- 1-Line Key Edge / Catalyst -->`,
    `    <rect x="${innerX}" y="${cardY + 322}" width="${innerW}" height="70" rx="10" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `    <rect x="${innerX}" y="${cardY + 332}" width="3.5" height="50" rx="1.75" fill="${isWinner ? COLORS.gold : COLORS.emerald}" />`,
    `    <text x="${innerX + 16}" y="${cardY + 344}" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="10" font-weight="700" letter-spacing="1.2">KEY EDGE / CATALYST</text>`,
    `    <text x="${innerX + 16}" y="${cardY + 373}" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="13.5" font-weight="500">${truncateAndEscape(leg.keyEdge, 56)}</text>`,
    `  </g>`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * 6. Head-to-Head 4-Desk Institutional Compare Share Card (1200×630 SVG).
 */
export function buildCompareShareCardSvg(
  input: CompareShareCardInput,
): string {
  const legA = normalizeCompareLeg(input.legA, "LEGA");
  const legB = normalizeCompareLeg(input.legB, "LEGB");

  let winnerTicker: string | null = null;
  if (typeof input.winnerTicker === "string" && input.winnerTicker.trim()) {
    winnerTicker = input.winnerTicker.trim().toUpperCase();
  } else if (input.winnerTicker === undefined) {
    if (input.legA.isWinner && !input.legB.isWinner) {
      winnerTicker = legA.ticker;
    } else if (input.legB.isWinner && !input.legA.isWinner) {
      winnerTicker = legB.ticker;
    }
  }

  const legAWins = winnerTicker !== null && winnerTicker === legA.ticker;
  const legBWins = winnerTicker !== null && winnerTicker === legB.ticker;
  const hasWinner = winnerTicker !== null;

  const isEvenDecision =
    !hasWinner && Boolean(input.edgeTag && /even/i.test(input.edgeTag));

  const customHeadline = input.edgeHeadline?.trim()
    ? stripCompareCitations(input.edgeHeadline)
    : "";

  let verdictBadgeText: string;
  let verdictDetailText: string;
  if (hasWinner) {
    verdictBadgeText = `EDGE WINNER · ${winnerTicker}`;
    if (customHeadline) {
      verdictDetailText = customHeadline;
    } else {
      const winLeg = legBWins ? legB : legA;
      const loseLeg = legBWins ? legA : legB;
      verdictDetailText = buildDefaultWinnerReason(winLeg, loseLeg);
    }
  } else if (isEvenDecision) {
    verdictBadgeText = "EVENLY MATCHED";
    verdictDetailText = customHeadline || "Review Both Legs";
  } else {
    verdictBadgeText = "SPLIT DECISION";
    verdictDetailText = customHeadline || "Review Both Legs";
  }

  const verdictBadgeW = Math.min(
    330,
    Math.max(154, estimatePillWidth(verdictBadgeText, 12, 28)),
  );
  const verdictDetailX = 68 + verdictBadgeW + 16;
  const verdictMaxChars = Math.max(
    40,
    Math.floor((1132 - verdictDetailX) / 8.8),
  );

  const bannerBg = hasWinner ? COLORS.goldSoftBg : COLORS.panel;
  const bannerBorder = hasWinner ? COLORS.gold : COLORS.goldSoftBorder;
  const bannerAccent = hasWinner ? COLORS.gold : COLORS.amber;

  const bodySvg = [
    `  <!-- Prominent Edge Winner / Split Verdict Banner -->`,
    `  <g id="compare-verdict-banner" data-winner="${escapeXml(winnerTicker ?? "NONE")}">`,
    `    <rect x="48" y="66" width="1104" height="60" rx="12" fill="${bannerBg}" stroke="${bannerBorder}" stroke-width="1.3" />`,
    `    <rect x="48" y="74" width="4" height="44" rx="2" fill="${bannerAccent}" />`,
    renderPill({
      x: 68,
      y: 82,
      width: verdictBadgeW,
      height: 28,
      text: verdictBadgeText,
      bg: hasWinner ? COLORS.panelDeep : COLORS.amberBg,
      border: hasWinner ? COLORS.gold : COLORS.amberBorder,
      color: hasWinner ? COLORS.goldText : COLORS.amberText,
      fontSize: 11.5,
    }),
    `    <text x="${verdictDetailX}" y="101" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="15.5" font-weight="700">${truncateAndEscape(verdictDetailText, verdictMaxChars)}</text>`,
    `  </g>`,
    ``,
    `  <!-- Side-by-Side 2-Column Institutional Scorecard -->`,
    renderCompareLegColumn({ side: "A", x: 48, leg: legA, isWinner: legAWins }),
    renderCompareLegColumn({ side: "B", x: 618, leg: legB, isWinner: legBWins }),
    ``,
    `  <!-- Center Brushed-Gold VS Medallion -->`,
    `  <g id="compare-vs-badge">`,
    `    <circle cx="600" cy="206" r="24" fill="${COLORS.bg}" stroke="${COLORS.gold}" stroke-width="2" />`,
    `    <circle cx="600" cy="206" r="19" fill="${COLORS.goldSoftBg}" stroke="${COLORS.goldSoftBorder}" stroke-width="1" />`,
    `    <text x="600" y="211" text-anchor="middle" fill="${COLORS.goldText}" font-family="${FONT_MONO}" font-size="13.5" font-weight="800" letter-spacing="1.2">VS</text>`,
    `  </g>`,
  ].join("\n");

  return renderCardChrome({
    eyebrow: "4-DESK HEAD-TO-HEAD COMPARISON",
    eyebrowColor: COLORS.goldText,
    hktStamp: formatHktDateStamp(input.now),
    footerLeft: COMPARE_CARD_WATERMARK,
    footerRight: `${legA.ticker} VS ${legB.ticker}`,
    bodySvg,
  });
}

/**
 * Build and download the 1200×630 2× Retina Head-to-Head Compare PNG
 * (`marketpulse-compare-NVDA-vs-0700-HK-YYYY-MM-DD.png`) with graceful `.svg` fallback.
 */
export async function downloadCompareShareCardPng(
  input: CompareShareCardInput,
): Promise<boolean> {
  const svg = buildCompareShareCardSvg(input);
  const filename = compareShareCardFilename(
    input.legA.ticker,
    input.legB.ticker,
    input.now,
  );
  return downloadShareCardPng(svg, filename);
}

const DAILY_BRIEF_BUCKET_ORDER: Record<"action" | "watch" | "ignore", number> = {
  action: 0,
  watch: 1,
  ignore: 2,
};

function sanitizeDailyBriefThesis(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/\s*\[SOURCE:[^\]]*\]/gi, "")
    .replace(/\*\*([^*]*)\*\*/g, "$1")
    .replace(/__([^_]*)__/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function defaultDailyBriefWindowLabel(now?: Date): string {
  const base = resolveDate(now);
  const hktMs = base.getTime() + 8 * 60 * 60 * 1000;
  const hkt = new Date(hktMs);
  const hh = hkt.getUTCHours();
  const mm = hkt.getUTCMinutes();
  const timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} HKT`;
  const mins = hh * 60 + mm;

  if (mins < 9 * 60 + 30) return `${timeStr} · Pre-HKEX Brief`;
  if (mins < 12 * 60) return `${timeStr} · HKEX Morning Brief`;
  if (mins < 13 * 60) return `${timeStr} · HKEX Lunch Brief`;
  if (mins < 16 * 60) return `${timeStr} · HKEX Afternoon Brief`;
  if (mins < 21 * 60 + 30) return `${timeStr} · Pre-US Brief`;
  return `${timeStr} · US Live Session`;
}

function resolveDailyBriefMacroTone(
  regimeKey?: string | null,
  regimeLabel?: string | null,
): { label: string; bg: string; border: string; color: string } | null {
  const cleanLabel = regimeLabel?.trim() || "";
  const cleanKey = (regimeKey ?? "").trim().toLowerCase();
  if (!cleanLabel && !cleanKey) return null;

  const normalizedKey =
    cleanKey ||
    (/risk[\s_-]*on/i.test(cleanLabel)
      ? "risk_on"
      : /risk[\s_-]*off/i.test(cleanLabel)
        ? "risk_off"
        : /cautious/i.test(cleanLabel)
          ? "cautious"
          : "neutral");

  if (normalizedKey === "risk_on") {
    return {
      label: cleanLabel || "Risk-On",
      bg: COLORS.emeraldBg,
      border: COLORS.emeraldBorder,
      color: COLORS.emeraldText,
    };
  }
  if (normalizedKey === "risk_off") {
    return {
      label: cleanLabel || "Risk-Off",
      bg: COLORS.crimsonBg,
      border: COLORS.crimsonBorder,
      color: COLORS.crimsonText,
    };
  }
  if (normalizedKey === "cautious") {
    return {
      label: cleanLabel || "Cautious",
      bg: COLORS.amberBg,
      border: COLORS.amberBorder,
      color: COLORS.amberText,
    };
  }
  return {
    label: cleanLabel || "Neutral",
    bg: COLORS.panelDeep,
    border: COLORS.frameSoft,
    color: COLORS.textSecondary,
  };
}

function dailyBriefBucketStyle(bucket: "action" | "watch" | "ignore"): {
  label: "ACTION" | "WATCH" | "IGNORE";
  accent: string;
  bg: string;
  border: string;
  color: string;
} {
  if (bucket === "action") {
    return {
      label: "ACTION",
      accent: COLORS.gold,
      bg: COLORS.goldSoftBg,
      border: COLORS.gold,
      color: COLORS.goldText,
    };
  }
  if (bucket === "watch") {
    return {
      label: "WATCH",
      accent: COLORS.sky,
      bg: COLORS.skyBg,
      border: COLORS.skyBorder,
      color: COLORS.sky,
    };
  }
  return {
    label: "IGNORE",
    accent: COLORS.textSubtle,
    bg: COLORS.panelDeep,
    border: COLORS.frameSoft,
    color: COLORS.textMuted,
  };
}

function normalizeDailyBriefSignal(
  raw: string | null | undefined,
): "BULLISH" | "BEARISH" | "NEUTRAL" {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function renderDailyBriefSetupRow(
  row: DailyBriefShareCardRow,
  index: number,
): string {
  const rowY = 204 + index * 120;
  const rowH = 106;
  const rowX = 48;
  const rowW = 1104;

  const ticker = row.ticker?.trim().toUpperCase() || "TICKER";
  const market: "US" | "HKEX" =
    row.market === "HKEX" || row.market === "US"
      ? row.market
      : row.currencyPrefix === "HK$" || ticker.endsWith(".HK")
        ? "HKEX"
        : "US";
  const currencyPrefix: "$" | "HK$" =
    row.currencyPrefix === "HK$" || row.currencyPrefix === "$"
      ? row.currencyPrefix
      : market === "HKEX"
        ? "HK$"
        : "$";

  const bucketStyle = dailyBriefBucketStyle(row.bucket);
  const signal = normalizeDailyBriefSignal(row.signal);
  const signalTone = compareSignalTone(signal);

  const evidencePct =
    typeof row.evidencePct === "number" && Number.isFinite(row.evidencePct)
      ? Math.max(0, Math.min(100, Math.round(row.evidencePct)))
      : null;
  const evidenceText = evidencePct != null ? `${evidencePct}% Evid` : "— Evid";

  const spot =
    typeof row.spot === "number" && Number.isFinite(row.spot) && row.spot > 0
      ? row.spot
      : null;
  const spotText = spot != null ? fmtPrice(spot, currencyPrefix) : "—";

  const movePill = resolveCompareMovePill({
    ticker,
    change1dPct: row.change1dPct,
    move1dLabel: row.move1dLabel,
    isGap: row.isGap,
  });

  const companyName = row.companyName?.trim() || "";
  const cleanThesis =
    sanitizeDailyBriefThesis(row.thesis) ||
    "4-desk consensus ready to inspect.";

  const hasDeskSplit =
    typeof row.bullishCount === "number" &&
    typeof row.neutralCount === "number" &&
    typeof row.bearishCount === "number";
  const deskSplitText = hasDeskSplit
    ? `${clampNonNegativeInt(row.bullishCount, 0)}B · ${clampNonNegativeInt(row.neutralCount, 0)}H · ${clampNonNegativeInt(row.bearishCount, 0)}S`
    : null;

  // Layout inside top half (rowY + 14..52)
  const bucketPillX = 68;
  const bucketPillW = 78;
  const tickerX = 160;
  const approxTickerW = Math.min(168, Math.max(76, Math.round(ticker.length * 14.8)));
  const companyX = tickerX + approxTickerW + 12;
  const companyAvailPx = Math.max(0, 540 - companyX);
  const companyMaxChars = Math.max(0, Math.floor(companyAvailPx / 8.5));

  const stancePillX = 552;
  const stancePillW = 92;
  const evidPillX = 656;
  const evidPillW = 96;
  const spotRightX = 964;

  const rightBadgeX = 980;
  const rightBadgeW = 150;
  const thesisMaxChars = deskSplitText ? 84 : 98;

  const marketBadgeTone =
    market === "HKEX"
      ? {
          bg: COLORS.goldSoftBg,
          border: COLORS.goldSoftBorder,
          color: COLORS.goldText,
        }
      : {
          bg: COLORS.skyBg,
          border: COLORS.skyBorder,
          color: COLORS.sky,
        };

  return [
    `  <g id="daily-brief-setup-${index + 1}" data-setup-row="true" data-ticker="${escapeXml(ticker)}" data-bucket="${escapeXml(row.bucket)}">`,
    `    <rect x="${rowX}" y="${rowY}" width="${rowW}" height="${rowH}" rx="12" fill="${COLORS.panel}" stroke="${row.bucket === "action" ? COLORS.goldSoftBorder : COLORS.frame}" stroke-width="${row.bucket === "action" ? "1.3" : "1.1"}" />`,
    `    <rect x="${rowX}" y="${rowY + 12}" width="4" height="${rowH - 24}" rx="2" fill="${bucketStyle.accent}" />`,
    renderPill({
      x: bucketPillX,
      y: rowY + 16,
      width: bucketPillW,
      height: 28,
      text: bucketStyle.label,
      bg: bucketStyle.bg,
      border: bucketStyle.border,
      color: bucketStyle.color,
      fontSize: 11,
    }),
    `    <text x="${tickerX}" y="${rowY + 38}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="24" font-weight="800" letter-spacing="-0.5">${truncateAndEscape(ticker, 12)}</text>`,
    companyName && companyMaxChars >= 4
      ? `    <text x="${companyX}" y="${rowY + 36}" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="14" font-weight="600">${truncateAndEscape(companyName, companyMaxChars)}</text>`
      : "",
    renderPill({
      x: stancePillX,
      y: rowY + 16,
      width: stancePillW,
      height: 28,
      text: signal,
      bg: signalTone.bg,
      border: signalTone.border,
      color: signalTone.color,
      fontSize: 11.5,
    }),
    renderPill({
      x: evidPillX,
      y: rowY + 16,
      width: evidPillW,
      height: 28,
      text: evidenceText,
      bg: COLORS.panelDeep,
      border:
        evidencePct != null && evidencePct >= 80
          ? COLORS.emeraldBorder
          : COLORS.frameSoft,
      color:
        evidencePct != null && evidencePct >= 80
          ? COLORS.emeraldText
          : COLORS.textSecondary,
      fontSize: 11.5,
    }),
    `    <text x="${spotRightX}" y="${rowY + 37}" text-anchor="end" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="20" font-weight="800">${truncateAndEscape(spotText, 16)}</text>`,
    movePill
      ? renderPill({
          x: rightBadgeX,
          y: rowY + 16,
          width: rightBadgeW,
          height: 28,
          text: movePill.label,
          bg: movePill.bg,
          border: movePill.border,
          color: movePill.color,
          fontSize: 11.5,
        })
      : renderPill({
          x: rightBadgeX + 54,
          y: rowY + 16,
          width: 96,
          height: 28,
          text: market,
          bg: marketBadgeTone.bg,
          border: marketBadgeTone.border,
          color: marketBadgeTone.color,
          fontSize: 11,
        }),
    `    <line x1="68" y1="${rowY + 58}" x2="1130" y2="${rowY + 58}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `    <text x="68" y="${rowY + 86}" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.2">THESIS</text>`,
    `    <text x="132" y="${rowY + 86}" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="13.5" font-weight="500">${truncateAndEscape(cleanThesis, thesisMaxChars)}</text>`,
    deskSplitText
      ? `    <text x="1130" y="${rowY + 86}" text-anchor="end" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700">${escapeXml(deskSplitText)}</text>`
      : "",
    `  </g>`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * 7. Daily Market Brief Institutional Share Card (1200×630 SVG).
 * Captures the `/` 60-Second Commute Brief: active market scope, HKT window stamp,
 * macro regime + triage summary strip, and up to 3 prioritized top setup rows.
 */
export function buildDailyBriefShareCardSvg(
  input: DailyBriefShareCardInput,
): string {
  const scopeLabel = input.marketScopeLabel?.trim() || "US + HKEX";
  const windowLabel =
    input.sessionWindowLabel?.trim() || defaultDailyBriefWindowLabel(input.now);

  const actionCount = clampNonNegativeInt(input.actionCount, 0);
  const watchCount = clampNonNegativeInt(input.watchCount, 0);
  const gapCount = clampNonNegativeInt(input.gapCount, 0);
  const totalCount = Math.max(
    clampNonNegativeInt(input.totalCount, input.rows?.length ?? 0),
    0,
  );
  const reviewedCount = Math.min(
    totalCount > 0 ? totalCount : clampNonNegativeInt(input.reviewedCount, 0),
    clampNonNegativeInt(input.reviewedCount, 0),
  );
  const allReviewed = totalCount > 0 && reviewedCount >= totalCount;

  const macroTone = resolveDailyBriefMacroTone(
    input.macroRegimeKey,
    input.macroRegimeLabel,
  );

  // Prioritize Action -> Watch -> Ignore while preserving relative order, capped to top 3
  const topRows = [...(input.rows ?? [])]
    .map((row, idx) => ({ row, idx }))
    .sort((a, b) => {
      const rankDiff =
        (DAILY_BRIEF_BUCKET_ORDER[a.row.bucket] ?? 2) -
        (DAILY_BRIEF_BUCKET_ORDER[b.row.bucket] ?? 2);
      return rankDiff !== 0 ? rankDiff : a.idx - b.idx;
    })
    .slice(0, 3)
    .map((entry) => entry.row);

  const scopePillW = Math.min(
    146,
    Math.max(76, estimatePillWidth(scopeLabel, 11.5, 24)),
  );
  const scopePillX = 368;

  const windowPillW = Math.min(
    360,
    Math.max(210, estimatePillWidth(windowLabel, 12, 28)),
  );
  const windowPillX = 1152 - windowPillW;

  const macroPillText = macroTone ? `MACRO · ${macroTone.label}` : "";
  const macroPillW = macroTone
    ? Math.min(238, Math.max(144, estimatePillWidth(macroPillText, 11.5, 26)))
    : 0;

  // 4 Summary Metric Chips inside Strip (x=330..1134, w=192 each, gap=12)
  const statY = 136;
  const statH = 38;
  const statW = 192;
  const statGap = 12;
  const statX = (idx: number) => 330 + idx * (statW + statGap);

  const gapChipLabel = `${gapCount} ${gapCount === 1 ? "Gap" : "Gaps"} (≥3%)`;
  const reviewedChipLabel = `${reviewedCount} / ${totalCount} reviewed`;

  const setupsSvg =
    topRows.length > 0
      ? topRows.map((row, idx) => renderDailyBriefSetupRow(row, idx)).join("\n")
      : [
          `  <rect x="48" y="204" width="1104" height="346" rx="14" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.2" />`,
          `  <text x="600" y="384" text-anchor="middle" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="16" font-weight="600">No covered setups in this market scope yet.</text>`,
        ].join("\n");

  const bodySvg = [
    `  <!-- Hero Title, Active Market Scope & HKT Window Stamp -->`,
    `  <text x="48" y="102" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="32" font-weight="800" letter-spacing="-0.7">Daily Market Brief</text>`,
    renderPill({
      x: scopePillX,
      y: 77,
      width: scopePillW,
      height: 28,
      text: scopeLabel,
      bg: COLORS.goldSoftBg,
      border: COLORS.goldSoftBorder,
      color: COLORS.goldText,
      fontSize: 11.5,
    }),
    renderPill({
      x: windowPillX,
      y: 77,
      width: windowPillW,
      height: 28,
      text: windowLabel,
      bg: COLORS.panel,
      border: COLORS.frameSoft,
      color: COLORS.textSecondary,
      fontSize: 11.5,
    }),
    ``,
    `  <!-- Macro & Triage Summary Strip -->`,
    `  <g id="daily-brief-summary-strip">`,
    `    <rect x="48" y="124" width="1104" height="62" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.2" />`,
    `    <rect x="48" y="132" width="4" height="46" rx="2" fill="${COLORS.gold}" />`,
    macroTone
      ? renderPill({
          x: 68,
          y: 140,
          width: macroPillW,
          height: 30,
          text: macroPillText,
          bg: macroTone.bg,
          border: macroTone.border,
          color: macroTone.color,
          fontSize: 11.5,
        })
      : `    <text x="70" y="160" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="12" font-weight="700" letter-spacing="1.4">DESK TRIAGE SUMMARY</text>`,
    `    <!-- Action Count -->`,
    `    <rect x="${statX(0)}" y="${statY}" width="${statW}" height="${statH}" rx="9" fill="${actionCount > 0 ? COLORS.goldSoftBg : COLORS.panelDeep}" stroke="${actionCount > 0 ? COLORS.goldSoftBorder : COLORS.frame}" stroke-width="1" />`,
    `    <text x="${statX(0) + statW / 2}" y="${statY + 24}" text-anchor="middle" fill="${actionCount > 0 ? COLORS.goldText : COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="13" font-weight="700">${escapeXml(`${actionCount} Action`)}</text>`,
    `    <!-- Watch Count -->`,
    `    <rect x="${statX(1)}" y="${statY}" width="${statW}" height="${statH}" rx="9" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `    <text x="${statX(1) + statW / 2}" y="${statY + 24}" text-anchor="middle" fill="${COLORS.sky}" font-family="${FONT_MONO}" font-size="13" font-weight="700">${escapeXml(`${watchCount} Watch`)}</text>`,
    `    <!-- Overnight Gaps -->`,
    `    <rect x="${statX(2)}" y="${statY}" width="${statW}" height="${statH}" rx="9" fill="${gapCount > 0 ? COLORS.amberBg : COLORS.panelDeep}" stroke="${gapCount > 0 ? COLORS.amberBorder : COLORS.frame}" stroke-width="1" />`,
    `    <text x="${statX(2) + statW / 2}" y="${statY + 24}" text-anchor="middle" fill="${gapCount > 0 ? COLORS.amberText : COLORS.textMuted}" font-family="${FONT_MONO}" font-size="12.5" font-weight="700">${escapeXml(gapChipLabel)}</text>`,
    `    <!-- Reviewed Progress -->`,
    `    <rect x="${statX(3)}" y="${statY}" width="${statW}" height="${statH}" rx="9" fill="${allReviewed ? COLORS.emeraldBg : COLORS.panelDeep}" stroke="${allReviewed ? COLORS.emeraldBorder : COLORS.frame}" stroke-width="1" />`,
    `    <text x="${statX(3) + statW / 2}" y="${statY + 24}" text-anchor="middle" fill="${allReviewed ? COLORS.emeraldText : COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12.5" font-weight="700">${escapeXml(reviewedChipLabel)}</text>`,
    `  </g>`,
    ``,
    `  <!-- Top Highlighted Setups (Up to 3) -->`,
    `  <g id="daily-brief-setups">`,
    setupsSvg,
    `  </g>`,
  ].join("\n");

  return renderCardChrome({
    eyebrow: "60-SECOND COMMUTE BRIEF",
    eyebrowColor: COLORS.goldText,
    hktStamp: formatHktDateStamp(input.now),
    footerLeft: DAILY_BRIEF_WATERMARK,
    footerRight: `${scopeLabel} · ${topRows.length} ${topRows.length === 1 ? "SETUP" : "SETUPS"}`,
    bodySvg,
  });
}

/**
 * Build and download the 1200×630 2× Retina Daily Market Brief PNG
 * (`marketpulse-daily-brief-YYYY-MM-DD.png`) with graceful `.svg` fallback.
 */
export async function downloadDailyBriefShareCardPng(
  input: DailyBriefShareCardInput,
): Promise<boolean> {
  const svg = buildDailyBriefShareCardSvg(input);
  const filename = dailyBriefShareCardFilename(input.now);
  return downloadShareCardPng(svg, filename);
}

const DEFAULT_WEEKLY_REVIEW_PILLAR_MAX = {
  discipline: 30,
  riskRules: 20,
  journal: 30,
  portfolio: 20,
} as const;

function fmtWeeklyRiskCapPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  const clamped = Math.max(0, value);
  if (Math.abs(clamped * 10 - Math.round(clamped * 10)) >= 0.01) {
    return clamped.toFixed(2);
  }
  return clamped.toFixed(1);
}

function weeklyPillarBarTone(pct: number): {
  fill: string;
  text: string;
} {
  if (pct >= 80) {
    return { fill: COLORS.emerald, text: COLORS.emeraldText };
  }
  if (pct >= 50) {
    return { fill: COLORS.gold, text: COLORS.goldText };
  }
  if (pct > 0) {
    return { fill: COLORS.amber, text: COLORS.amberText };
  }
  return { fill: COLORS.crimson, text: COLORS.textMuted };
}

/**
 * 8. Privacy-Safe Weekly Executive Review Scorecard Share Card (1200×630 SVG).
 * Displays Grade (A–D), Process Score (/100), 4-pillar progress breakdown bars,
 * Discipline Streak, Journal Win Rate / Expectancy, Stop Coverage %, Risk Cap %,
 * and Preferred Broker — with zero private dollar account balances by design.
 */
export function buildWeeklyReviewShareCardSvg(
  input: WeeklyReviewShareCardInput,
): string {
  const grade: "A" | "B" | "C" | "D" =
    input.grade === "A" ||
    input.grade === "B" ||
    input.grade === "C" ||
    input.grade === "D"
      ? input.grade
      : "D";
  const gradeTone = scorecardGradeTone(grade);
  const gradeLabel = input.gradeLabel?.trim() || "Process Review";
  const processScore = Math.max(
    0,
    Math.min(100, clampNonNegativeInt(input.processScore, 0)),
  );
  const cleanAsOfDate =
    input.asOfDate?.trim() || formatHktDateStamp(input.now).slice(0, 10);
  const headerStamp = input.now
    ? formatHktDateStamp(input.now)
    : `${cleanAsOfDate} · HKT`;

  const streakDays = clampNonNegativeInt(input.currentStreakDays, 0);
  const completedLast7 = Math.min(
    7,
    clampNonNegativeInt(input.completedLast7Days, 0),
  );
  const closedTradesCount = clampNonNegativeInt(input.closedTradesCount, 0);
  const holdingsCount = clampNonNegativeInt(input.holdingsCount, 0);
  const stopProtectedCount = Math.min(
    holdingsCount,
    clampNonNegativeInt(input.stopProtectedCount, 0),
  );
  const stopCoveragePct =
    holdingsCount > 0
      ? Math.round((stopProtectedCount / holdingsCount) * 100)
      : 0;
  const riskCapStr = `${fmtWeeklyRiskCapPct(input.defaultRiskPct)}% cap`;
  const preferredBroker = input.preferredBroker?.trim() || "Broker";

  const pillarConfigs: ReadonlyArray<{
    key: "discipline" | "riskRules" | "journal" | "portfolio";
    label: string;
    subtitle: string;
    rawScore: number;
    defaultMax: number;
    overrideMax?: number;
  }> = [
    {
      key: "discipline",
      label: "Discipline",
      subtitle: "Sleep-Well Ritual & Streak",
      rawScore: input.breakdown?.discipline ?? 0,
      defaultMax: DEFAULT_WEEKLY_REVIEW_PILLAR_MAX.discipline,
      overrideMax: input.breakdownMax?.discipline,
    },
    {
      key: "riskRules",
      label: "Risk Rules",
      subtitle: "Per-Trade Cap & Broker Setup",
      rawScore: input.breakdown?.riskRules ?? 0,
      defaultMax: DEFAULT_WEEKLY_REVIEW_PILLAR_MAX.riskRules,
      overrideMax: input.breakdownMax?.riskRules,
    },
    {
      key: "journal",
      label: "Journal",
      subtitle: "Hard Stops & R-Multiple Logging",
      rawScore: input.breakdown?.journal ?? 0,
      defaultMax: DEFAULT_WEEKLY_REVIEW_PILLAR_MAX.journal,
      overrideMax: input.breakdownMax?.journal,
    },
    {
      key: "portfolio",
      label: "Portfolio",
      subtitle: "Book Tracking & Stop Protection",
      rawScore: input.breakdown?.portfolio ?? 0,
      defaultMax: DEFAULT_WEEKLY_REVIEW_PILLAR_MAX.portfolio,
      overrideMax: input.breakdownMax?.portfolio,
    },
  ];

  const barTrackX = 462;
  const barTrackW = 662;
  const barTrackH = 14;

  const pillarsSvg = pillarConfigs
    .map((pillar, idx) => {
      const score = clampNonNegativeInt(pillar.rawScore, 0);
      const baseMax =
        typeof pillar.overrideMax === "number" &&
        Number.isFinite(pillar.overrideMax) &&
        pillar.overrideMax > 0
          ? Math.round(pillar.overrideMax)
          : pillar.defaultMax;
      const max = Math.max(1, baseMax, score);
      const pct = Math.max(0, Math.min(100, Math.round((score / max) * 100)));
      const fillW =
        pct <= 0 ? 0 : Math.max(12, Math.round((pct / 100) * barTrackW));
      const tone = weeklyPillarBarTone(pct);
      const rowY = 144 + idx * 66;

      return [
        `    <g data-weekly-pillar="${pillar.key}" data-score="${score}" data-max="${max}" data-pct="${pct}">`,
        `      <text x="${barTrackX}" y="${rowY + 14}" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="16" font-weight="700">${escapeXml(pillar.label)}<tspan fill="${COLORS.textSubtle}" font-size="12.5" font-weight="500"> · ${escapeXml(pillar.subtitle)}</tspan></text>`,
        `      <text x="${barTrackX + barTrackW}" y="${rowY + 14}" text-anchor="end" fill="${tone.text}" font-family="${FONT_MONO}" font-size="14.5" font-weight="800">${escapeXml(`${score}/${max}`)}<tspan fill="${COLORS.textMuted}" font-size="12" font-weight="600">${escapeXml(` · ${pct}%`)}</tspan></text>`,
        `      <rect x="${barTrackX}" y="${rowY + 26}" width="${barTrackW}" height="${barTrackH}" rx="7" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
        fillW > 0
          ? `      <rect x="${barTrackX}" y="${rowY + 26}" width="${fillW}" height="${barTrackH}" rx="7" fill="${tone.fill}" data-pillar-bar="${pillar.key}" />`
          : "",
        `    </g>`,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  // Bottom 4 Metric Tiles (x=48..1152, width 264 each, gap 16, y=444..552)
  const tileY = 444;
  const tileH = 108;
  const tileW = 264;
  const tileGap = 16;
  const tileX = (idx: number) => 48 + idx * (tileW + tileGap);

  const hasWinRate =
    typeof input.winRatePct === "number" && Number.isFinite(input.winRatePct);
  const hasExpectancy =
    typeof input.expectancyR === "number" && Number.isFinite(input.expectancyR);

  let journalEdgeHero = "—";
  if (hasWinRate && hasExpectancy) {
    journalEdgeHero = `${fmtPct(input.winRatePct!)}% · ${fmtSignedR(input.expectancyR!)}`;
  } else if (hasWinRate) {
    journalEdgeHero = `${fmtPct(input.winRatePct!)}% win`;
  } else if (hasExpectancy) {
    journalEdgeHero = fmtSignedR(input.expectancyR!);
  }
  const journalEdgeColor = hasExpectancy
    ? input.expectancyR! > 0
      ? COLORS.emeraldText
      : input.expectancyR! < 0
        ? COLORS.crimsonText
        : COLORS.textPrimary
    : hasWinRate
      ? input.winRatePct! >= 50
        ? COLORS.emeraldText
        : COLORS.crimsonText
      : COLORS.textMuted;
  const journalEdgeSub = `${closedTradesCount} ${closedTradesCount === 1 ? "closed trade" : "closed trades"}`;

  const stopHero =
    holdingsCount > 0
      ? `${stopProtectedCount}/${holdingsCount} protected`
      : "0 holdings";
  const stopColor =
    holdingsCount === 0
      ? COLORS.textMuted
      : stopCoveragePct === 100
        ? COLORS.emeraldText
        : stopCoveragePct >= 50
          ? COLORS.goldText
          : COLORS.amberText;
  const stopSub =
    holdingsCount > 0
      ? `${stopCoveragePct}% hard-stop coverage`
      : "No tracked positions yet";

  const bodySvg = [
    `  <!-- Left Hero: Luxury Grade Medallion & Process Score -->`,
    `  <g id="weekly-review-hero" data-grade="${grade}" data-process-score="${processScore}">`,
    `    <rect x="48" y="68" width="368" height="356" rx="16" fill="${COLORS.panel}" stroke="${gradeTone.border}" stroke-width="1.5" />`,
    `    <rect x="88" y="68" width="288" height="3" rx="1.5" fill="${gradeTone.border}" />`,
    `    <text x="232" y="102" text-anchor="middle" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.6">WEEKLY PROCESS GRADE</text>`,
    `    <circle cx="232" cy="204" r="76" fill="${gradeTone.bg}" stroke="${gradeTone.border}" stroke-width="2.5" />`,
    `    <circle cx="232" cy="204" r="65" fill="none" stroke="${gradeTone.color}" stroke-opacity="0.4" stroke-width="1.2" stroke-dasharray="4 4" />`,
    `    <text x="232" y="227" text-anchor="middle" fill="${gradeTone.color}" font-family="${FONT_MONO}" font-size="68" font-weight="800">${grade}</text>`,
    `    <text x="232" y="314" text-anchor="middle" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="19" font-weight="800">${truncateAndEscape(gradeLabel, 26)}</text>`,
    `    <rect x="116" y="330" width="232" height="44" rx="10" fill="${COLORS.panelDeep}" stroke="${COLORS.frameSoft}" stroke-width="1" />`,
    `    <text x="232" y="359" text-anchor="middle" fill="${gradeTone.color}" font-family="${FONT_MONO}" font-size="22" font-weight="800">${processScore}<tspan fill="${COLORS.textMuted}" font-size="15" font-weight="600">/100</tspan></text>`,
    `    <text x="232" y="403" text-anchor="middle" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="600">PRIVACY-SAFE · ${truncateAndEscape(cleanAsOfDate, 18)}</text>`,
    `  </g>`,
    ``,
    `  <!-- Right: 4-Pillar Process Score Breakdown Bars -->`,
    `  <g id="weekly-review-pillars">`,
    `    <rect x="434" y="68" width="718" height="356" rx="16" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.2" />`,
    `    <text x="462" y="102" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.5">4-PILLAR PROCESS BREAKDOWN</text>`,
    `    <text x="1124" y="102" text-anchor="end" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="600" letter-spacing="1">PROCESS ONLY · ZERO BALANCES</text>`,
    `    <line x1="462" y1="118" x2="1124" y2="118" stroke="${COLORS.frame}" stroke-width="1" />`,
    pillarsSvg,
    `  </g>`,
    ``,
    `  <!-- Bottom 4 Privacy-Safe Metric Tiles -->`,
    `  <g id="weekly-review-metrics">`,
    `    <!-- 1. Streak -->`,
    `    <rect x="${tileX(0)}" y="${tileY}" width="${tileW}" height="${tileH}" rx="12" fill="${COLORS.panel}" stroke="${streakDays > 0 ? COLORS.goldSoftBorder : COLORS.frame}" stroke-width="1.1" data-metric-tile="streak" />`,
    `    <text x="${tileX(0) + 20}" y="${tileY + 28}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4">STREAK</text>`,
    `    <text x="${tileX(0) + 20}" y="${tileY + 66}" fill="${streakDays > 0 ? COLORS.goldText : COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="26" font-weight="800">${escapeXml(`${streakDays}d`)}</text>`,
    `    <text x="${tileX(0) + 20}" y="${tileY + 92}" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${escapeXml(`${completedLast7}/7d last week`)}</text>`,
    ``,
    `    <!-- 2. Journal Edge -->`,
    `    <rect x="${tileX(1)}" y="${tileY}" width="${tileW}" height="${tileH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.1" data-metric-tile="journal-edge" />`,
    `    <text x="${tileX(1) + 20}" y="${tileY + 28}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4">JOURNAL EDGE</text>`,
    `    <text x="${tileX(1) + 20}" y="${tileY + 66}" fill="${journalEdgeColor}" font-family="${FONT_MONO}" font-size="${journalEdgeHero.length > 11 ? "20" : "24"}" font-weight="800">${truncateAndEscape(journalEdgeHero, 18)}</text>`,
    `    <text x="${tileX(1) + 20}" y="${tileY + 92}" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${escapeXml(journalEdgeSub)}</text>`,
    ``,
    `    <!-- 3. Stop Coverage -->`,
    `    <rect x="${tileX(2)}" y="${tileY}" width="${tileW}" height="${tileH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.1" data-metric-tile="stop-coverage" />`,
    `    <text x="${tileX(2) + 20}" y="${tileY + 28}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4">STOP COVERAGE</text>`,
    `    <text x="${tileX(2) + 20}" y="${tileY + 66}" fill="${stopColor}" font-family="${FONT_MONO}" font-size="21" font-weight="800">${truncateAndEscape(stopHero, 18)}</text>`,
    `    <text x="${tileX(2) + 20}" y="${tileY + 92}" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${truncateAndEscape(stopSub, 28)}</text>`,
    ``,
    `    <!-- 4. Risk Rule -->`,
    `    <rect x="${tileX(3)}" y="${tileY}" width="${tileW}" height="${tileH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.1" data-metric-tile="risk-rule" />`,
    `    <text x="${tileX(3) + 20}" y="${tileY + 28}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4">RISK RULE</text>`,
    `    <text x="${tileX(3) + 20}" y="${tileY + 66}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="24" font-weight="800">${truncateAndEscape(riskCapStr, 14)}</text>`,
    `    <text x="${tileX(3) + 20}" y="${tileY + 92}" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="12.5" font-weight="600">Broker · ${truncateAndEscape(preferredBroker, 20)}</text>`,
    `  </g>`,
  ].join("\n");

  return renderCardChrome({
    eyebrow: "WEEKLY EXECUTIVE REVIEW · PRIVACY-SAFE",
    eyebrowColor: COLORS.goldText,
    hktStamp: headerStamp,
    footerLeft: WEEKLY_REVIEW_WATERMARK,
    footerRight: `GRADE ${grade} · ${processScore}/100 PROCESS`,
    bodySvg,
  });
}

/**
 * Build and download the 1200×630 2× Retina Weekly Executive Review Scorecard PNG
 * (`marketpulse-weekly-review-*.png`) with graceful `.svg` fallback.
 */
export async function downloadWeeklyReviewShareCardPng(
  input: WeeklyReviewShareCardInput,
): Promise<boolean> {
  const svg = buildWeeklyReviewShareCardSvg(input);
  const filename = shareCardFilename(
    "weekly-review",
    input.asOfDate || formatHktDateStamp(input.now).slice(0, 10),
    input.now,
  );
  return downloadShareCardPng(svg, filename);
}

function fmtProofWholeMoney(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const rounded = Math.round(value);
  if (rounded < 0) {
    return `-${prefix}${Math.abs(rounded).toLocaleString("en-US")}`;
  }
  return `${prefix}${rounded.toLocaleString("en-US")}`;
}

function fmtProofSignedMoney(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const rounded = Math.round(value);
  if (rounded === 0) return `${prefix}0`;
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${prefix}${Math.abs(rounded).toLocaleString("en-US")}`;
}

function fmtProofFeeMoney(value: number, prefix: string): string {
  if (!Number.isFinite(value) || value <= 0) return `${prefix}0`;
  if (value < 10) {
    return `${prefix}${value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${prefix}${Math.round(value).toLocaleString("en-US")}`;
}

function fmtProofSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function fmtProofDrawdownPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const mag = Math.abs(Math.round((value + Number.EPSILON) * 10) / 10);
  if (mag === 0) return "0.0%";
  return `-${mag.toFixed(1)}%`;
}

/**
 * 9. Verified Track Record Proof Share Card (1200×630 SVG).
 * Captures the `/performance` Interactive Paper-Equity Simulator state:
 * ending paper equity, net return % & P&L, alpha vs SPY/^HSI, 4 metric tiles
 * (Win Rate, Max Paper Drawdown, Slice Size, Execution Mode), 2-bar visual
 * return comparison, and transparent paper-simulation disclaimer.
 */
export function buildPerformanceProofShareCardSvg(
  input: PerformanceProofShareCardInput,
): string {
  const prefix = input.currencyPrefix === "HK$" ? "HK$" : "$";
  const isHk =
    prefix === "HK$" || input.marketLabel.toUpperCase().includes("HK");
  const marketLabel =
    input.marketLabel?.trim() || (isHk ? "HKEX Equities" : "US Equities");
  const benchmarkLabel =
    input.benchmarkLabel?.trim() || (isHk ? "^HSI" : "SPY");
  const brokerLabel = input.brokerLabel?.trim() || "Broker";

  const startingCapital =
    Number.isFinite(input.startingCapital) && input.startingCapital > 0
      ? input.startingCapital
      : 0;
  const endingEquity =
    Number.isFinite(input.endingEquity) && input.endingEquity >= 0
      ? input.endingEquity
      : 0;
  const netReturnPct = Number.isFinite(input.netReturnPct)
    ? input.netReturnPct
    : 0;
  const netPnl = Number.isFinite(input.netPnl) ? input.netPnl : 0;
  const benchmarkReturnPct =
    typeof input.benchmarkReturnPct === "number" &&
    Number.isFinite(input.benchmarkReturnPct)
      ? input.benchmarkReturnPct
      : null;
  const alphaReturnPct =
    typeof input.alphaReturnPct === "number" &&
    Number.isFinite(input.alphaReturnPct)
      ? input.alphaReturnPct
      : null;

  const winsCount = clampNonNegativeInt(input.winsCount, 0);
  const lossesCount = clampNonNegativeInt(input.lossesCount, 0);
  const eligibleCount = Math.max(
    clampNonNegativeInt(input.eligibleCount, 0),
    winsCount + lossesCount,
  );
  const winRatePct =
    eligibleCount > 0 ? Math.round((winsCount / eligibleCount) * 100) : null;
  const maxDrawdownPct =
    Number.isFinite(input.maxDrawdownPct) && input.maxDrawdownPct > 0
      ? input.maxDrawdownPct
      : 0;
  const positionSlicePct =
    Number.isFinite(input.positionSlicePct) && input.positionSlicePct > 0
      ? Math.round(input.positionSlicePct)
      : 20;
  const totalEstFees =
    Number.isFinite(input.totalEstFees) && input.totalEstFees > 0
      ? input.totalEstFees
      : 0;

  const cleanAsOfDate =
    input.asOfDate?.trim() || formatHktDateStamp(input.now).slice(0, 10);
  const headerStamp = input.now
    ? formatHktDateStamp(input.now)
    : `${cleanAsOfDate} · HKT`;

  const netPositive = netReturnPct > 0.04;
  const netNegative = netReturnPct < -0.04;
  const netTone = netPositive
    ? {
        accent: COLORS.emerald,
        bg: COLORS.emeraldBg,
        border: COLORS.emeraldBorder,
        text: COLORS.emeraldText,
      }
    : netNegative
      ? {
          accent: COLORS.crimson,
          bg: COLORS.crimsonBg,
          border: COLORS.crimsonBorder,
          text: COLORS.crimsonText,
        }
      : {
          accent: COLORS.gold,
          bg: COLORS.panelDeep,
          border: COLORS.frameSoft,
          text: COLORS.textPrimary,
        };

  const alphaPositive = alphaReturnPct !== null && alphaReturnPct > 0.04;
  const alphaNegative = alphaReturnPct !== null && alphaReturnPct < -0.04;
  const alphaTone = alphaPositive
    ? {
        accent: COLORS.emerald,
        border: COLORS.emeraldBorder,
        text: COLORS.emeraldText,
        verdict: `Outperforming ${benchmarkLabel}`,
      }
    : alphaNegative
      ? {
          accent: COLORS.crimson,
          border: COLORS.crimsonBorder,
          text: COLORS.crimsonText,
          verdict: `Trailing ${benchmarkLabel}`,
        }
      : {
          accent: COLORS.gold,
          border: COLORS.goldSoftBorder,
          text:
            alphaReturnPct !== null ? COLORS.textPrimary : COLORS.textMuted,
          verdict:
            benchmarkReturnPct !== null
              ? `Inline with ${benchmarkLabel}`
              : `No ${benchmarkLabel} benchmark in slice`,
        };

  const marketBadgeTone = isHk
    ? {
        bg: COLORS.goldSoftBg,
        border: COLORS.goldSoftBorder,
        color: COLORS.goldText,
      }
    : {
        bg: COLORS.skyBg,
        border: COLORS.skyBorder,
        color: COLORS.sky,
      };

  const marketPillText = marketLabel.toUpperCase();
  const marketPillW = Math.min(
    182,
    Math.max(108, estimatePillWidth(marketPillText, 11.5, 24)),
  );
  const samplePillText = `${eligibleCount} AUDITED ${eligibleCount === 1 ? "CALL" : "CALLS"}`;
  const samplePillW = Math.min(
    180,
    Math.max(122, estimatePillWidth(samplePillText, 11, 22)),
  );
  const samplePillX = 72 + marketPillW + 10;

  const startEquityStr = fmtProofWholeMoney(startingCapital, prefix);
  const endingEquityStr = fmtProofWholeMoney(endingEquity, prefix);
  const endingEquityFontSize = endingEquityStr.length > 10 ? 36 : 44;
  const netReturnStr = fmtProofSignedPct(netReturnPct);
  const netPnlStr = fmtProofSignedMoney(netPnl, prefix);
  const alphaStr =
    alphaReturnPct !== null ? fmtProofSignedPct(alphaReturnPct) : "—";
  const benchmarkStr =
    benchmarkReturnPct !== null
      ? fmtProofSignedPct(benchmarkReturnPct)
      : "Unavailable";

  // 4 Metric Tiles (x=48..1152, w=264 each, gap=16, y=254..366)
  const tileY = 254;
  const tileH = 112;
  const tileW = 264;
  const tileGap = 16;
  const tileX = (idx: number) => 48 + idx * (tileW + tileGap);

  const winRateHero = winRatePct !== null ? `${winRatePct}%` : "—";
  const winRateColor =
    winRatePct === null
      ? COLORS.textMuted
      : winRatePct >= 50
        ? COLORS.emeraldText
        : COLORS.crimsonText;
  const drawdownHero = fmtProofDrawdownPct(maxDrawdownPct);
  const drawdownColor =
    maxDrawdownPct > 0 ? COLORS.crimsonText : COLORS.emeraldText;
  const executionHero = input.includeFees
    ? "Net after Broker Fees"
    : "Gross Paper";
  const executionColor = input.includeFees
    ? COLORS.amberText
    : COLORS.textPrimary;
  const executionSub = input.includeFees
    ? `${brokerLabel} · Est. ${fmtProofFeeMoney(totalEstFees, prefix)}`
    : `Zero-fee paper (${brokerLabel})`;

  // 2-Bar Visual Comparison (y=382..556, track x=72, w=1056)
  const barTrackX = 72;
  const barTrackW = 1056;
  const barTrackH = 16;
  const maxAbsBar = Math.max(
    Math.abs(netReturnPct),
    Math.abs(benchmarkReturnPct ?? 0),
    1,
  );
  const strategyBarW =
    Math.abs(netReturnPct) > 0.01
      ? Math.max(
          28,
          Math.min(
            barTrackW,
            Math.round((Math.abs(netReturnPct) / maxAbsBar) * barTrackW),
          ),
        )
      : 0;
  const benchmarkBarW =
    benchmarkReturnPct !== null && Math.abs(benchmarkReturnPct) > 0.01
      ? Math.max(
          28,
          Math.min(
            barTrackW,
            Math.round((Math.abs(benchmarkReturnPct) / maxAbsBar) * barTrackW),
          ),
        )
      : 0;

  const strategyBarFill = netReturnPct >= 0 ? COLORS.emerald : COLORS.crimson;
  const strategyBarLabel = `MarketPulse Paper (${input.includeFees ? "Net after Broker Fees" : "Gross Paper"})`;
  const benchmarkBarLabel = `${benchmarkLabel} Benchmark (Same ${positionSlicePct}% Slice)`;

  const bodySvg = [
    `  <!-- Row 1: Hero Ending Paper Equity & Alpha vs Benchmark -->`,
    `  <g id="performance-proof-hero" data-market="${escapeXml(marketLabel)}" data-fees="${input.includeFees ? "net" : "gross"}">`,
    `    <rect x="48" y="66" width="706" height="172" rx="16" fill="${COLORS.panel}" stroke="${netTone.border}" stroke-width="1.4" />`,
    `    <rect x="84" y="66" width="634" height="3" rx="1.5" fill="${netTone.accent}" />`,
    renderPill({
      x: 72,
      y: 84,
      width: marketPillW,
      height: 26,
      text: marketPillText,
      bg: marketBadgeTone.bg,
      border: marketBadgeTone.border,
      color: marketBadgeTone.color,
      fontSize: 11,
    }),
    renderPill({
      x: samplePillX,
      y: 84,
      width: samplePillW,
      height: 26,
      text: samplePillText,
      bg: COLORS.panelDeep,
      border: COLORS.frameSoft,
      color: COLORS.textSecondary,
      fontSize: 10.5,
    }),
    `    <text x="730" y="101" text-anchor="end" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="600">${truncateAndEscape(`Start ${startEquityStr}`, 24)}</text>`,
    `    <text x="72" y="132" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.5">ENDING PAPER EQUITY</text>`,
    `    <text x="72" y="180" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="${endingEquityFontSize}" font-weight="800" letter-spacing="-0.8">${truncateAndEscape(endingEquityStr, 16)}</text>`,
    `    <rect x="472" y="122" width="258" height="74" rx="12" fill="${netTone.bg}" stroke="${netTone.border}" stroke-width="1.2" />`,
    `    <text x="601" y="156" text-anchor="middle" fill="${netTone.text}" font-family="${FONT_MONO}" font-size="28" font-weight="800">${escapeXml(netReturnStr)}</text>`,
    `    <text x="601" y="181" text-anchor="middle" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="13" font-weight="700">${truncateAndEscape(`Net P&L ${netPnlStr}`, 26)}</text>`,
    `    <text x="72" y="218" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="13" font-weight="500">${truncateAndEscape(`From ${startEquityStr} starting capital · ${winsCount}W / ${lossesCount}L directional calls`, 66)}</text>`,
    `  </g>`,
    ``,
    `  <!-- Alpha vs Benchmark Callout -->`,
    `  <g id="performance-proof-alpha" data-benchmark="${escapeXml(benchmarkLabel)}">`,
    `    <rect x="770" y="66" width="382" height="172" rx="16" fill="${COLORS.panel}" stroke="${alphaTone.border}" stroke-width="1.4" />`,
    `    <rect x="806" y="66" width="310" height="3" rx="1.5" fill="${alphaTone.accent}" />`,
    `    <text x="794" y="100" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">${truncateAndEscape(`ALPHA VS ${benchmarkLabel.toUpperCase()}`, 26)}</text>`,
    `    <text x="794" y="158" fill="${alphaTone.text}" font-family="${FONT_MONO}" font-size="44" font-weight="800" letter-spacing="-0.8">${escapeXml(alphaStr)}</text>`,
    `    <line x1="794" y1="176" x2="1128" y2="176" stroke="${COLORS.frame}" stroke-width="1" />`,
    `    <text x="794" y="200" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12.5" font-weight="700">${truncateAndEscape(`${benchmarkLabel} Same-Slice: ${benchmarkStr}`, 34)}</text>`,
    `    <text x="794" y="222" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="12.5" font-weight="500">${truncateAndEscape(alphaTone.verdict, 38)}</text>`,
    `  </g>`,
    ``,
    `  <!-- Row 2: 4 Clean Metric Tiles -->`,
    `  <g id="performance-proof-metrics">`,
    `    <!-- 1. Win Rate -->`,
    `    <rect x="${tileX(0)}" y="${tileY}" width="${tileW}" height="${tileH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.1" data-metric-tile="win-rate" />`,
    `    <text x="${tileX(0) + 20}" y="${tileY + 28}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4">WIN RATE</text>`,
    `    <text x="${tileX(0) + 20}" y="${tileY + 68}" fill="${winRateColor}" font-family="${FONT_MONO}" font-size="26" font-weight="800">${escapeXml(winRateHero)}</text>`,
    `    <text x="${tileX(0) + 20}" y="${tileY + 95}" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${escapeXml(`${winsCount}W / ${lossesCount}L (${eligibleCount} calls)`)}</text>`,
    ``,
    `    <!-- 2. Max Paper Drawdown -->`,
    `    <rect x="${tileX(1)}" y="${tileY}" width="${tileW}" height="${tileH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.1" data-metric-tile="max-drawdown" />`,
    `    <text x="${tileX(1) + 20}" y="${tileY + 28}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4">MAX PAPER DRAWDOWN</text>`,
    `    <text x="${tileX(1) + 20}" y="${tileY + 68}" fill="${drawdownColor}" font-family="${FONT_MONO}" font-size="26" font-weight="800">${escapeXml(drawdownHero)}</text>`,
    `    <text x="${tileX(1) + 20}" y="${tileY + 95}" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="12" font-weight="500">Peak-to-trough paper equity</text>`,
    ``,
    `    <!-- 3. Slice Size -->`,
    `    <rect x="${tileX(2)}" y="${tileY}" width="${tileW}" height="${tileH}" rx="12" fill="${COLORS.panel}" stroke="${COLORS.goldSoftBorder}" stroke-width="1.1" data-metric-tile="slice-size" />`,
    `    <text x="${tileX(2) + 20}" y="${tileY + 28}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4">SLICE SIZE</text>`,
    `    <text x="${tileX(2) + 20}" y="${tileY + 68}" fill="${COLORS.goldText}" font-family="${FONT_MONO}" font-size="25" font-weight="800">${escapeXml(`${positionSlicePct}% / call`)}</text>`,
    `    <text x="${tileX(2) + 20}" y="${tileY + 95}" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="12" font-weight="500">Fixed-slice compounding</text>`,
    ``,
    `    <!-- 4. Execution Mode -->`,
    `    <rect x="${tileX(3)}" y="${tileY}" width="${tileW}" height="${tileH}" rx="12" fill="${COLORS.panel}" stroke="${input.includeFees ? COLORS.amberBorder : COLORS.frame}" stroke-width="1.1" data-metric-tile="execution-mode" />`,
    `    <text x="${tileX(3) + 20}" y="${tileY + 28}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4">EXECUTION MODE</text>`,
    `    <text x="${tileX(3) + 20}" y="${tileY + 66}" fill="${executionColor}" font-family="${FONT_SANS}" font-size="${input.includeFees ? "18.5" : "22"}" font-weight="800">${escapeXml(executionHero)}</text>`,
    `    <text x="${tileX(3) + 20}" y="${tileY + 95}" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="11.5" font-weight="600">${truncateAndEscape(executionSub, 30)}</text>`,
    `  </g>`,
    ``,
    `  <!-- Row 3: 2-Bar Visual Comparison -->`,
    `  <g id="performance-proof-comparison">`,
    `    <rect x="48" y="382" width="1104" height="174" rx="14" fill="${COLORS.panel}" stroke="${COLORS.frame}" stroke-width="1.2" />`,
    `    <text x="72" y="410" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.5">SAME-SLICE RETURN COMPARISON</text>`,
    `    <text x="1128" y="410" text-anchor="end" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="600">${truncateAndEscape(`${marketLabel} · ${positionSlicePct}% Slice · ${input.includeFees ? `Net (${brokerLabel})` : "Gross Paper"}`, 52)}</text>`,
    `    <line x1="72" y1="424" x2="1128" y2="424" stroke="${COLORS.frame}" stroke-width="1" />`,
    ``,
    `    <!-- Bar 1: MarketPulse Paper -->`,
    `    <text x="${barTrackX}" y="450" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="14" font-weight="700">${truncateAndEscape(strategyBarLabel, 56)}</text>`,
    `    <text x="${barTrackX + barTrackW}" y="450" text-anchor="end" fill="${netTone.text}" font-family="${FONT_MONO}" font-size="14" font-weight="800">${truncateAndEscape(`${netReturnStr} · ${endingEquityStr}`, 28)}</text>`,
    `    <rect x="${barTrackX}" y="462" width="${barTrackW}" height="${barTrackH}" rx="8" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
    strategyBarW > 0
      ? `    <rect x="${barTrackX}" y="462" width="${strategyBarW}" height="${barTrackH}" rx="8" fill="${strategyBarFill}" data-comparison-bar="strategy" />`
      : "",
    ``,
    `    <!-- Bar 2: Benchmark -->`,
    `    <text x="${barTrackX}" y="506" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="14" font-weight="600">${truncateAndEscape(benchmarkBarLabel, 56)}</text>`,
    `    <text x="${barTrackX + barTrackW}" y="506" text-anchor="end" fill="${benchmarkReturnPct !== null ? COLORS.goldText : COLORS.textMuted}" font-family="${FONT_MONO}" font-size="14" font-weight="700">${escapeXml(benchmarkStr)}</text>`,
    `    <rect x="${barTrackX}" y="518" width="${barTrackW}" height="${barTrackH}" rx="8" fill="${COLORS.panelDeep}" stroke="${COLORS.frame}" stroke-width="1" />`,
    benchmarkBarW > 0
      ? `    <rect x="${barTrackX}" y="518" width="${benchmarkBarW}" height="${barTrackH}" rx="8" fill="${COLORS.gold}" data-comparison-bar="benchmark" />`
      : "",
    `  </g>`,
  ]
    .filter(Boolean)
    .join("\n");

  return renderCardChrome({
    eyebrow: "AUDITED TRACK RECORD PROOF",
    eyebrowColor: COLORS.goldText,
    hktStamp: headerStamp,
    footerLeft: PERFORMANCE_PROOF_WATERMARK,
    footerRight: `${marketLabel.toUpperCase()} · ${eligibleCount} ${eligibleCount === 1 ? "CALL" : "CALLS"}`,
    bodySvg,
  });
}

/**
 * Build and download the 1200×630 2× Retina Verified Track Record Proof PNG
 * (`marketpulse-performance-proof-*.png`) with graceful `.svg` fallback.
 */
export async function downloadPerformanceProofShareCardPng(
  input: PerformanceProofShareCardInput,
): Promise<boolean> {
  const svg = buildPerformanceProofShareCardSvg(input);
  const marketSlug =
    input.currencyPrefix === "HK$" ||
    input.marketLabel.toUpperCase().includes("HK")
      ? "hkex"
      : "us";
  const trimmedDate = input.asOfDate?.trim() ?? "";
  const dateAnchor =
    input.now ??
    (/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)
      ? new Date(`${trimmedDate}T00:00:00Z`)
      : undefined);
  const filename = shareCardFilename(
    "performance-proof",
    marketSlug,
    dateAnchor,
  );
  return downloadShareCardPng(svg, filename);
}

/**
 * Build a clean download filename for the Portfolio Stress-Test Survival Card PNG:
 * `marketpulse-stress-${scenarioSlug}-${YYYY-MM-DD}.png`.
 */
export function portfolioStressShareCardFilename(
  scenarioSlugOrLabel: string,
  asOfDate?: string,
  now?: Date,
): string {
  const trimmedDate = typeof asOfDate === "string" ? asOfDate.trim() : "";
  const dateAnchor =
    now ??
    (/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)
      ? new Date(`${trimmedDate}T00:00:00Z`)
      : undefined);
  return shareCardFilename(
    "stress",
    scenarioSlugOrLabel?.trim() || "custom-stress",
    dateAnchor,
  );
}

function classifyStressSurvivalStatus(params: {
  breachedCount: number;
  totalWithStops: number;
  noStopCount: number;
  deltaPct: number;
}): PortfolioStressSurvivalStatus {
  const { breachedCount, totalWithStops, noStopCount, deltaPct } = params;
  const halfOrMoreBreached =
    totalWithStops > 0 && breachedCount / totalWithStops >= 0.5;
  const unprotectedHeavyDrop =
    totalWithStops === 0 && noStopCount > 0 && deltaPct <= -5;

  if (
    breachedCount >= 2 ||
    halfOrMoreBreached ||
    deltaPct <= -10 ||
    unprotectedHeavyDrop
  ) {
    return "EXPOSED";
  }
  if (breachedCount > 0 || noStopCount > 0 || deltaPct <= -5) {
    return "CAUTIOUS";
  }
  return "RESILIENT";
}

function stressShockChipTone(pct: number): {
  bg: string;
  border: string;
  color: string;
} {
  if (pct < -0.04) {
    return {
      bg: COLORS.crimsonBg,
      border: COLORS.crimsonBorder,
      color: COLORS.crimsonText,
    };
  }
  if (pct > 0.04) {
    return {
      bg: COLORS.emeraldBg,
      border: COLORS.emeraldBorder,
      color: COLORS.emeraldText,
    };
  }
  return {
    bg: COLORS.panel,
    border: COLORS.frameSoft,
    color: COLORS.textSecondary,
  };
}

/**
 * 10. Portfolio Stress-Test Survival Institutional Share Card (1200×630 SVG).
 * Defaults to `maskBalances: true` (strict privacy-safe `% only` mode with ZERO
 * raw dollar/HKD balances anywhere in the SVG) and also supports `maskBalances: false`
 * for full stressed equity & dollar drawdown auditing.
 */
export function buildPortfolioStressShareCardSvg(
  payload: PortfolioStressShareCardPayload,
): string {
  const maskBalances = payload.maskBalances ?? true;
  const currency: "HKD" | "USD" =
    payload.displayCurrency === "USD" ? "USD" : "HKD";
  const prefix = currency === "HKD" ? "HK$" : "$";

  const scenarioTitle =
    payload.scenarioLabel?.trim() || "Custom Split Shock";
  const safeUsShock = Number.isFinite(payload.usShockPct)
    ? payload.usShockPct
    : 0;
  const safeHkShock = Number.isFinite(payload.hkShockPct)
    ? payload.hkShockPct
    : 0;
  const safeFx =
    Number.isFinite(payload.fxRate) && payload.fxRate > 0
      ? payload.fxRate
      : 7.8;

  const deltaPct = Number.isFinite(payload.deltaPct)
    ? Math.round((payload.deltaPct + Number.EPSILON) * 10) / 10
    : 0;
  const deltaPctStr = fmtSignedPct1(deltaPct);

  const baseEquity = Number.isFinite(payload.baseEquity)
    ? Math.max(0, payload.baseEquity)
    : 0;
  const stressedEquity = Number.isFinite(payload.stressedEquity)
    ? Math.max(0, payload.stressedEquity)
    : 0;
  const deltaAmount = Number.isFinite(payload.deltaAmount)
    ? payload.deltaAmount
    : 0;

  const rawBreached = clampNonNegativeInt(payload.breachedCount, 0);
  const totalWithStops = Math.max(
    rawBreached,
    clampNonNegativeInt(payload.totalWithStops, rawBreached),
  );
  const breachedCount = Math.min(totalWithStops, rawBreached);
  const noStopCount = clampNonNegativeInt(payload.noStopCount, 0);

  // Deduplicate & prioritize holdings: breached -> no_stop -> safe (max 4 badges)
  const statusRank: Record<"breached" | "no_stop" | "safe", number> = {
    breached: 0,
    no_stop: 1,
    safe: 2,
  };
  const seenTickers = new Set<string>();
  const normalizedHoldings: Array<{
    ticker: string;
    market: "HKEX" | "US";
    shockPct: number;
    status: "breached" | "no_stop" | "safe";
    order: number;
  }> = [];

  (payload.holdings ?? []).forEach((item, idx) => {
    if (!item || typeof item.ticker !== "string" || !item.ticker.trim()) {
      return;
    }
    const ticker = item.ticker.trim().toUpperCase();
    if (seenTickers.has(ticker)) return;
    seenTickers.add(ticker);
    const market: "HKEX" | "US" =
      item.market === "HKEX" || item.market === "US"
        ? item.market
        : ticker.endsWith(".HK")
          ? "HKEX"
          : "US";
    const shockPct = Number.isFinite(item.shockPct)
      ? item.shockPct
      : market === "HKEX"
        ? safeHkShock
        : safeUsShock;
    const status: "breached" | "no_stop" | "safe" =
      item.status === "breached" ||
      item.status === "no_stop" ||
      item.status === "safe"
        ? item.status
        : "safe";
    normalizedHoldings.push({
      ticker,
      market,
      shockPct,
      status,
      order: idx,
    });
  });

  normalizedHoldings.sort(
    (a, b) => statusRank[a.status] - statusRank[b.status] || a.order - b.order,
  );
  const visibleHoldings = normalizedHoldings.slice(0, 4);

  const totalHoldings = Math.max(
    normalizedHoldings.length,
    totalWithStops + noStopCount,
    clampNonNegativeInt(payload.totalHoldingsCount, 0),
  );

  const survivalStatus = classifyStressSurvivalStatus({
    breachedCount,
    totalWithStops,
    noStopCount,
    deltaPct,
  });

  const survivalTone =
    survivalStatus === "RESILIENT"
      ? {
          accent: COLORS.emerald,
          bg: COLORS.emeraldBg,
          border: COLORS.emeraldBorder,
          color: COLORS.emeraldText,
        }
      : survivalStatus === "CAUTIOUS"
        ? {
            accent: COLORS.amber,
            bg: COLORS.amberBg,
            border: COLORS.amberBorder,
            color: COLORS.amberText,
          }
        : {
            accent: COLORS.crimson,
            bg: COLORS.crimsonBg,
            border: COLORS.crimsonBorder,
            color: COLORS.crimsonText,
          };

  const deltaTone =
    deltaPct < -0.04
      ? {
          accent: COLORS.crimson,
          bg: COLORS.crimsonBg,
          border: COLORS.crimsonBorder,
          color: COLORS.crimsonText,
          badge: "DRAWDOWN",
        }
      : deltaPct > 0.04
        ? {
            accent: COLORS.emerald,
            bg: COLORS.emeraldBg,
            border: COLORS.emeraldBorder,
            color: COLORS.emeraldText,
            badge: "UPSIDE",
          }
        : {
            accent: COLORS.gold,
            bg: COLORS.panelDeep,
            border: COLORS.frameSoft,
            color: COLORS.textPrimary,
            badge: "FLAT",
          };

  const cleanDate =
    payload.asOfDate?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(payload.asOfDate.trim())
      ? payload.asOfDate.trim()
      : resolveDate(payload.now).toISOString().slice(0, 10);
  const headerStamp = payload.now
    ? formatHktDateStamp(payload.now)
    : payload.asOfDate?.trim()
      ? `${payload.asOfDate.trim()} · HKT`
      : formatHktDateStamp(undefined);

  // Shock chips row under scenario title
  const usChipText = `US ${fmtSignedPct1(safeUsShock)}`;
  const hkChipText = `HKEX ${fmtSignedPct1(safeHkShock)}`;
  const fxChipText = `USD/HKD ${safeFx.toFixed(2)}`;
  const usChipTone = stressShockChipTone(safeUsShock);
  const hkChipTone = stressShockChipTone(safeHkShock);
  const usChipW = Math.max(108, estimatePillWidth(usChipText, 12, 24));
  const hkChipW = Math.max(122, estimatePillWidth(hkChipText, 12, 24));
  const fxChipW = Math.max(128, estimatePillWidth(fxChipText, 12, 24));
  const chipY = 136;
  const chipH = 30;
  const usChipX = 48;
  const hkChipX = usChipX + usChipW + 10;
  const fxChipX = hkChipX + hkChipW + 10;

  // Top-right privacy / full-audit badge (x=844..1152, w=308)
  const rightBadgeSvg = maskBalances
    ? [
        `  <g id="stress-privacy-badge" data-privacy-masked="true">`,
        `    <rect x="844" y="70" width="308" height="96" rx="14" fill="${COLORS.goldSoftBg}" stroke="${COLORS.gold}" stroke-width="1.5" />`,
        `    <text x="998" y="102" text-anchor="middle" fill="${COLORS.goldText}" font-family="${FONT_MONO}" font-size="13.5" font-weight="800" letter-spacing="1.2">PRIVACY MODE · % ONLY</text>`,
        `    <text x="998" y="128" text-anchor="middle" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="13" font-weight="700">Masked (% only)</text>`,
        `    <text x="998" y="150" text-anchor="middle" fill="${COLORS.textSecondary}" font-family="${FONT_SANS}" font-size="11.5" font-weight="500">Exact cash &amp; equity balances hidden</text>`,
        `  </g>`,
      ].join("\n")
    : [
        `  <g id="stress-privacy-badge" data-privacy-masked="false">`,
        `    <rect x="844" y="70" width="308" height="96" rx="14" fill="${COLORS.panel}" stroke="${COLORS.goldSoftBorder}" stroke-width="1.4" />`,
        `    <text x="998" y="100" text-anchor="middle" fill="${COLORS.goldText}" font-family="${FONT_MONO}" font-size="12.5" font-weight="800" letter-spacing="1.2">${escapeXml(`${currency} FULL STRESS AUDIT`)}</text>`,
        `    <text x="998" y="128" text-anchor="middle" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="18" font-weight="800">${truncateAndEscape(fmtProofWholeMoney(stressedEquity, prefix), 18)}</text>`,
        `    <text x="998" y="151" text-anchor="middle" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="11.5" font-weight="600">${truncateAndEscape(`Base ${fmtProofWholeMoney(baseEquity, prefix)} · ${totalHoldings} holdings`, 34)}</text>`,
        `  </g>`,
      ].join("\n");

  // 3 Headline KPI Cards (x=48..1152, w=356 each, gap=18, y=194..384)
  const kpiY = 194;
  const kpiH = 190;
  const kpiW = 356;
  const kpiGap = 18;
  const kpiX = (idx: number) => 48 + idx * (kpiW + kpiGap);

  const deltaPillW = Math.max(82, estimatePillWidth(deltaTone.badge, 10.5, 20));
  const survivalPillW = Math.max(
    94,
    estimatePillWidth(survivalStatus, 10.5, 22),
  );
  const noStopBadgeText = noStopCount > 0 ? "NO STOP" : "COVERED";
  const noStopBadgeW = Math.max(82, estimatePillWidth(noStopBadgeText, 10.5, 20));

  const deltaLine1 = maskBalances
    ? "Masked (% only)"
    : `${fmtProofWholeMoney(stressedEquity, prefix)} (${fmtProofSignedMoney(deltaAmount, prefix)})`;
  const deltaLine2 = maskBalances
    ? "Exact equity & delta amounts hidden"
    : `Base ${fmtProofWholeMoney(baseEquity, prefix)} · ${currency} stressed book`;

  const stopsLine1 = `${breachedCount} / ${totalWithStops} stops breached`;
  const stopsLine2 =
    totalWithStops === 0
      ? "No hard stop-loss levels armed"
      : breachedCount === 0
        ? "All armed hard stops hold intact"
        : `${breachedCount} ${breachedCount === 1 ? "position triggers" : "positions trigger"} hard exit`;

  const unprotectedLine1 = `${noStopCount} without hard stop`;
  const unprotectedLine2 =
    noStopCount > 0
      ? "Uncapped overnight gap exposure"
      : "Every holding protected by hard stop";

  // Bottom Holdings Strip (y=402..554, h=152)
  const stripY = 402;
  const stripH = 152;
  const stripBorder =
    breachedCount > 0
      ? COLORS.crimsonBorder
      : noStopCount > 0
        ? COLORS.amberBorder
        : COLORS.frame;
  const stripSummary =
    visibleHoldings.length === 0
      ? "No active holdings recorded"
      : `Top ${visibleHoldings.length} of ${totalHoldings} holdings · ${maskBalances ? "% shock only" : `${currency} stress audit`}`;

  const slotCount = Math.max(1, visibleHoldings.length);
  const slotGap = 16;
  const totalSlotsW = 1056;
  const slotW = round2((totalSlotsW - slotGap * (slotCount - 1)) / slotCount);

  const holdingsBadgesSvg =
    visibleHoldings.length === 0
      ? `    <text x="72" y="502" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="14">No holdings in stress simulation.</text>`
      : visibleHoldings
          .map((item, idx) => {
            const sx = round2(72 + idx * (slotW + slotGap));
            const sy = 452;
            const sh = 82;
            const badgeMeta =
              item.status === "breached"
                ? {
                    label: "BREACHED",
                    accent: COLORS.crimson,
                    bg: COLORS.crimsonBg,
                    border: COLORS.crimsonBorder,
                    color: COLORS.crimsonText,
                    cardBorder: COLORS.crimsonBorder,
                  }
                : item.status === "no_stop"
                  ? {
                      label: "NO STOP",
                      accent: COLORS.amber,
                      bg: COLORS.amberBg,
                      border: COLORS.amberBorder,
                      color: COLORS.amberText,
                      cardBorder: COLORS.amberBorder,
                    }
                  : {
                      label: "SAFE",
                      accent: COLORS.emerald,
                      bg: COLORS.emeraldBg,
                      border: COLORS.emeraldBorder,
                      color: COLORS.emeraldText,
                      cardBorder: COLORS.frame,
                    };
            const pillW = Math.max(
              68,
              estimatePillWidth(badgeMeta.label, 10.5, 18),
            );
            const pillX = round2(sx + slotW - pillW - 14);
            const shockStr = fmtSignedPct1(item.shockPct);
            const shockColor =
              item.shockPct < -0.04
                ? COLORS.crimsonText
                : item.shockPct > 0.04
                  ? COLORS.emeraldText
                  : COLORS.textSecondary;

            return [
              `    <g data-stress-holding="${escapeXml(item.ticker)}" data-holding-status="${item.status}">`,
              `      <rect x="${sx}" y="${sy}" width="${slotW}" height="${sh}" rx="10" fill="${COLORS.panelDeep}" stroke="${badgeMeta.cardBorder}" stroke-width="1.15" />`,
              `      <rect x="${sx}" y="${sy + 12}" width="4" height="${sh - 24}" rx="2" fill="${badgeMeta.accent}" />`,
              `      <text x="${sx + 18}" y="${sy + 33}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="17" font-weight="800">${truncateAndEscape(item.ticker, 11)}</text>`,
              renderPill({
                x: pillX,
                y: sy + 15,
                width: pillW,
                height: 24,
                text: badgeMeta.label,
                bg: badgeMeta.bg,
                border: badgeMeta.border,
                color: badgeMeta.color,
                fontSize: 10.5,
              }),
              `      <text x="${sx + 18}" y="${sy + 63}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="12" font-weight="600">${escapeXml(item.market)} · <tspan fill="${shockColor}" font-weight="700">${escapeXml(`Shock ${shockStr}`)}</tspan></text>`,
              `    </g>`,
            ].join("\n");
          })
          .join("\n");

  const bodySvg = [
    `  <!-- Hero Scenario Title, Shock Chips & Privacy Badge -->`,
    `  <g id="stress-card-hero" data-scenario="${escapeXml(scenarioTitle)}" data-survival="${survivalStatus}">`,
    `    <text x="48" y="114" fill="${COLORS.textPrimary}" font-family="${FONT_SANS}" font-size="38" font-weight="800" letter-spacing="-0.8">${truncateAndEscape(scenarioTitle, 32)}</text>`,
    renderPill({
      x: usChipX,
      y: chipY,
      width: usChipW,
      height: chipH,
      text: usChipText,
      bg: usChipTone.bg,
      border: usChipTone.border,
      color: usChipTone.color,
      fontSize: 12,
    }),
    renderPill({
      x: hkChipX,
      y: chipY,
      width: hkChipW,
      height: chipH,
      text: hkChipText,
      bg: hkChipTone.bg,
      border: hkChipTone.border,
      color: hkChipTone.color,
      fontSize: 12,
    }),
    renderPill({
      x: fxChipX,
      y: chipY,
      width: fxChipW,
      height: chipH,
      text: fxChipText,
      bg: COLORS.goldSoftBg,
      border: COLORS.goldSoftBorder,
      color: COLORS.goldText,
      fontSize: 12,
    }),
    `  </g>`,
    rightBadgeSvg,
    ``,
    `  <!-- 3 Headline Stress-Test KPI Cards -->`,
    `  <g id="stress-card-kpis">`,
    `    <!-- 1. Stressed Drawdown / Equity Delta % -->`,
    `    <g data-stress-kpi="drawdown">`,
    `      <rect x="${kpiX(0)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="14" fill="${COLORS.panel}" stroke="${deltaTone.border}" stroke-width="1.3" />`,
    `      <rect x="${kpiX(0) + 20}" y="${kpiY}" width="${kpiW - 40}" height="3" rx="1.5" fill="${deltaTone.accent}" />`,
    `      <text x="${kpiX(0) + 22}" y="${kpiY + 33}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">STRESSED EQUITY DELTA</text>`,
    renderPill({
      x: kpiX(0) + kpiW - deltaPillW - 18,
      y: kpiY + 16,
      width: deltaPillW,
      height: 24,
      text: deltaTone.badge,
      bg: deltaTone.bg,
      border: deltaTone.border,
      color: deltaTone.color,
      fontSize: 10.5,
    }),
    `      <text x="${kpiX(0) + 22}" y="${kpiY + 102}" fill="${deltaTone.color}" font-family="${FONT_MONO}" font-size="48" font-weight="800" letter-spacing="-1">${escapeXml(deltaPctStr)}</text>`,
    `      <line x1="${kpiX(0) + 22}" y1="${kpiY + 122}" x2="${kpiX(0) + kpiW - 22}" y2="${kpiY + 122}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `      <text x="${kpiX(0) + 22}" y="${kpiY + 148}" fill="${maskBalances ? COLORS.goldText : COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="13" font-weight="700">${truncateAndEscape(deltaLine1, 34)}</text>`,
    `      <text x="${kpiX(0) + 22}" y="${kpiY + 171}" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="12">${truncateAndEscape(deltaLine2, 42)}</text>`,
    `    </g>`,
    ``,
    `    <!-- 2. Hard Stops Triggered + Survival Status Pill -->`,
    `    <g data-stress-kpi="stops" data-survival-status="${survivalStatus}">`,
    `      <rect x="${kpiX(1)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="14" fill="${COLORS.panel}" stroke="${survivalTone.border}" stroke-width="1.3" />`,
    `      <rect x="${kpiX(1) + 20}" y="${kpiY}" width="${kpiW - 40}" height="3" rx="1.5" fill="${survivalTone.accent}" />`,
    `      <text x="${kpiX(1) + 22}" y="${kpiY + 33}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">HARD STOPS TRIGGERED</text>`,
    renderPill({
      x: kpiX(1) + kpiW - survivalPillW - 18,
      y: kpiY + 16,
      width: survivalPillW,
      height: 24,
      text: survivalStatus,
      bg: survivalTone.bg,
      border: survivalTone.border,
      color: survivalTone.color,
      fontSize: 10.5,
    }),
    `      <text x="${kpiX(1) + 22}" y="${kpiY + 102}" fill="${survivalTone.color}" font-family="${FONT_MONO}" font-size="46" font-weight="800" letter-spacing="-0.8">${escapeXml(`${breachedCount} / ${totalWithStops}`)}</text>`,
    `      <line x1="${kpiX(1) + 22}" y1="${kpiY + 122}" x2="${kpiX(1) + kpiW - 22}" y2="${kpiY + 122}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `      <text x="${kpiX(1) + 22}" y="${kpiY + 148}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="13" font-weight="700">${escapeXml(stopsLine1)}</text>`,
    `      <text x="${kpiX(1) + 22}" y="${kpiY + 171}" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="12">${truncateAndEscape(stopsLine2, 42)}</text>`,
    `    </g>`,
    ``,
    `    <!-- 3. Unprotected Holdings -->`,
    `    <g data-stress-kpi="unprotected">`,
    `      <rect x="${kpiX(2)}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="14" fill="${COLORS.panel}" stroke="${noStopCount > 0 ? COLORS.amberBorder : COLORS.frame}" stroke-width="1.3" />`,
    `      <rect x="${kpiX(2) + 20}" y="${kpiY}" width="${kpiW - 40}" height="3" rx="1.5" fill="${noStopCount > 0 ? COLORS.amber : COLORS.emerald}" />`,
    `      <text x="${kpiX(2) + 22}" y="${kpiY + 33}" fill="${COLORS.textMuted}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.3">UNPROTECTED HOLDINGS</text>`,
    renderPill({
      x: kpiX(2) + kpiW - noStopBadgeW - 18,
      y: kpiY + 16,
      width: noStopBadgeW,
      height: 24,
      text: noStopBadgeText,
      bg: noStopCount > 0 ? COLORS.amberBg : COLORS.emeraldBg,
      border: noStopCount > 0 ? COLORS.amberBorder : COLORS.emeraldBorder,
      color: noStopCount > 0 ? COLORS.amberText : COLORS.emeraldText,
      fontSize: 10.5,
    }),
    `      <text x="${kpiX(2) + 22}" y="${kpiY + 102}" fill="${noStopCount > 0 ? COLORS.amberText : COLORS.emeraldText}" font-family="${FONT_MONO}" font-size="46" font-weight="800" letter-spacing="-0.8">${escapeXml(String(noStopCount))}</text>`,
    `      <line x1="${kpiX(2) + 22}" y1="${kpiY + 122}" x2="${kpiX(2) + kpiW - 22}" y2="${kpiY + 122}" stroke="${COLORS.frame}" stroke-width="1" />`,
    `      <text x="${kpiX(2) + 22}" y="${kpiY + 148}" fill="${COLORS.textPrimary}" font-family="${FONT_MONO}" font-size="13" font-weight="700">${escapeXml(unprotectedLine1)}</text>`,
    `      <text x="${kpiX(2) + 22}" y="${kpiY + 171}" fill="${COLORS.textMuted}" font-family="${FONT_SANS}" font-size="12">${truncateAndEscape(unprotectedLine2, 42)}</text>`,
    `    </g>`,
    `  </g>`,
    ``,
    `  <!-- Breached & Watched Holdings Strip (Up to 4 Ticker Badges) -->`,
    `  <g id="stress-holdings-strip">`,
    `    <rect x="48" y="${stripY}" width="1104" height="${stripH}" rx="14" fill="${COLORS.panel}" stroke="${stripBorder}" stroke-width="1.2" />`,
    `    <text x="72" y="${stripY + 30}" fill="${COLORS.gold}" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.4">BREACHED &amp; WATCHED HOLDINGS</text>`,
    `    <text x="1128" y="${stripY + 30}" text-anchor="end" fill="${COLORS.textSecondary}" font-family="${FONT_MONO}" font-size="11.5" font-weight="600">${truncateAndEscape(stripSummary, 54)}</text>`,
    `    <g id="stress-holdings-badges">`,
    holdingsBadgesSvg,
    `    </g>`,
    `  </g>`,
  ].join("\n");

  return renderCardChrome({
    eyebrow: "PORTFOLIO STRESS-TEST SURVIVAL CARD",
    eyebrowColor: COLORS.goldText,
    hktStamp: headerStamp,
    footerLeft: `${cleanDate} · ${PORTFOLIO_STRESS_WATERMARK}`,
    footerRight: maskBalances
      ? `PRIVACY MODE · ${survivalStatus}`
      : `${currency} STRESS · ${survivalStatus}`,
    bodySvg,
  });
}

/**
 * Build and download the 1200×630 2× Retina Portfolio Stress-Test Survival Card PNG
 * (`marketpulse-stress-${scenarioSlug}-${date}.png`) with graceful `.svg` fallback.
 */
export async function downloadPortfolioStressShareCardPng(
  payload: PortfolioStressShareCardPayload,
): Promise<boolean> {
  const svg = buildPortfolioStressShareCardSvg(payload);
  const filename = portfolioStressShareCardFilename(
    payload.scenarioSlug?.trim() || payload.scenarioLabel || "custom-stress",
    payload.asOfDate,
    payload.now,
  );
  return downloadShareCardPng(svg, filename);
}

function revokeObjectUrlSafely(url: string): void {
  try {
    if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  } catch {
    /* ignore revoke failures */
  }
}

function triggerBlobDownload(blob: Blob, downloadFilename: string): boolean {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = downloadFilename;
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    window.setTimeout(() => {
      revokeObjectUrlSafely(objectUrl);
    }, 1000);
  }
  return true;
}

function toSvgFallbackFilename(filename: string): string {
  const trimmed = filename.trim() || "marketpulse-share-card.svg";
  if (trimmed.toLowerCase().endsWith(".svg")) return trimmed;
  if (trimmed.toLowerCase().endsWith(".png")) {
    return `${trimmed.slice(0, -4)}.svg`;
  }
  return `${trimmed}.svg`;
}

/**
 * Rasterize SVG markup 2× onto an offscreen HTMLCanvasElement and trigger a
 * crisp PNG file download via Blob URL. If Canvas/Image rasterization is
 * unavailable (e.g. headless/jsdom environments), gracefully falls back to
 * downloading the crisp `.svg` Blob so export never throws or fails silently.
 */
export async function downloadShareCardPng(
  svgMarkup: string,
  filename: string,
): Promise<boolean> {
  if (
    !svgMarkup ||
    !svgMarkup.trim() ||
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }

  const svgBlob = new Blob([svgMarkup], {
    type: "image/svg+xml;charset=utf-8",
  });

  // Attempt 2× Retina Canvas -> PNG rasterization when supported
  let ctx: CanvasRenderingContext2D | null = null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    canvas = document.createElement("canvas");
    if (typeof canvas.getContext === "function") {
      ctx = canvas.getContext("2d");
    }
  } catch {
    ctx = null;
  }

  if (
    canvas != null &&
    ctx != null &&
    typeof ctx.drawImage === "function" &&
    typeof canvas.toBlob === "function" &&
    typeof Image === "function"
  ) {
    const svgUrl = URL.createObjectURL(svgBlob);
    try {
      const loadedImg = await new Promise<HTMLImageElement | null>(
        (resolve) => {
          const img = new Image();
          let settled = false;
          const finish = (result: HTMLImageElement | null) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeoutId);
            img.onload = null;
            img.onerror = null;
            resolve(result);
          };
          const timeoutId = window.setTimeout(() => finish(null), 3000);
          img.onload = () => finish(img);
          img.onerror = () => finish(null);
          img.decoding = "async";
          img.src = svgUrl;
        },
      );

      if (loadedImg != null) {
        canvas.width = SHARE_CARD_WIDTH * RETINA_SCALE;
        canvas.height = SHARE_CARD_HEIGHT * RETINA_SCALE;
        if (typeof ctx.scale === "function") {
          ctx.scale(RETINA_SCALE, RETINA_SCALE);
        }
        ctx.fillStyle = COLORS.bg;
        if (typeof ctx.fillRect === "function") {
          ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
        }
        ctx.drawImage(loadedImg, 0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

        const pngBlob = await new Promise<Blob | null>((resolve) => {
          try {
            canvas!.toBlob((blob) => resolve(blob), "image/png");
          } catch {
            resolve(null);
          }
        });

        if (pngBlob != null) {
          return triggerBlobDownload(pngBlob, filename);
        }
      }
    } catch {
      /* fall through to crisp SVG blob download */
    } finally {
      revokeObjectUrlSafely(svgUrl);
    }
  }

  // Graceful fallback: download crisp standalone SVG blob
  try {
    return triggerBlobDownload(svgBlob, toSvgFallbackFilename(filename));
  } catch {
    return false;
  }
}
