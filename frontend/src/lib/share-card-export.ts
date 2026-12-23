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

export type ShareCardKind =
  | "plan"
  | "buy-check"
  | "scorecard"
  | "discipline-streak";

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
