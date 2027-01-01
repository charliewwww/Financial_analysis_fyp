import { stripCitationTags } from "@/lib/citations";
import { confidenceToTen, formatScore } from "@/lib/format";
import {
  extractSignals,
  extractThesis,
  splitNamedSections,
} from "@/lib/parse-analysis";
import { extractPriceLevels, type ExtractedPriceLevels } from "@/lib/price-levels";
import { friendlyValidationStatus } from "@/components/primitives";
import type { RichSource } from "@/components/CitationDrawer";
import type {
  ChiefVerdict,
  HorizonCall,
  HorizonMap,
  ReportDetail,
  SignalCard,
} from "@/types/api";

export interface TearSheetOptions {
  agentName?: string | null;
}

export interface TearSheetSourceItem {
  title: string;
  domain: string;
  url: string;
  sectionPath: string | null;
  pageNumber: number | null;
  quote: string | null;
}

export interface DeskTearSheetInput {
  ticker: string;
  companyName?: string | null;
  postureLabel: string;
  trustScorePct?: number | null;
  avgEvidencePct?: number | null;
  avgConviction?: number | null;
  readinessPassed?: number | null;
  readinessTotal?: number | null;
  cards: Array<{ agentName: string; card: SignalCard }>;
  verdict?: ChiefVerdict | null;
}

interface ComputedTearSheetRR {
  ratio: number;
  upsidePct: number;
  downsidePct: number;
  stopLabel: string;
  targetLabel: string;
}

const HORIZON_ROWS: Array<{
  key: keyof HorizonMap;
  label: string;
}> = [
  { key: "short", label: "Short (5d)" },
  { key: "medium", label: "Medium (1–3m)" },
  { key: "long", label: "Long (6–12m)" },
];

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function isHkSectorId(sectorId: string | null | undefined): boolean {
  const norm = asText(sectorId).toLowerCase();
  return norm.startsWith("hk_") || norm.startsWith("hk-");
}

function cleanMarkdownSectionCitations(text: string): string {
  if (!text) return "";
  return text
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/[ \t]*\[SOURCE:\s*[^\]]+\]/gi, "")
        .replace(/[ \t]+([.,;:!?])/g, "$1")
        .replace(/[ \t]{2,}/g, " ")
        .trimEnd(),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function escapeTableCell(text: string): string {
  return collapseWhitespace(text).replaceAll("|", "\\|");
}

function normalizeEvidencePct(confidence: number | null | undefined): number | null {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) return null;
  if (confidence <= 1) return Math.round(Math.max(0, confidence) * 100);
  if (confidence <= 10) return Math.round(confidence * 10);
  return Math.round(Math.min(100, confidence));
}

function formatUtcTimestamp(iso: string | null | undefined): string {
  const raw = asText(iso);
  if (!raw) return "Unknown date";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const isoStr = date.toISOString();
  return `${isoStr.slice(0, 10)} ${isoStr.slice(11, 16)} UTC`;
}

function formatCurrency(value: number, currency: "USD" | "HKD"): string {
  const prefix = currency === "HKD" ? "HK$" : "$";
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatSignedPct(pct: number): string {
  if (!Number.isFinite(pct) || Math.abs(pct) < 0.05) return "0.0%";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

function formatValidationLabel(status: string | null | undefined): string {
  const raw = asText(status);
  if (!raw) return "Pending";
  const friendly = friendlyValidationStatus(raw);
  if (friendly) {
    return `${friendly.label} (${raw})`;
  }
  return raw;
}

function computeRiskRewardForBrief(
  levels: ExtractedPriceLevels,
  signal: SignalCard["signal"],
): ComputedTearSheetRR | null {
  const { spotPrice, invalidationPrice, supportPrice, resistancePrice } = levels;
  if (spotPrice == null || !Number.isFinite(spotPrice) || spotPrice <= 0) {
    return null;
  }

  // Primary long/neutral geometry matching PriceLevelRuler: Resistance > Spot > Stop
  const longStop = invalidationPrice ?? supportPrice;
  const longStopLabel = invalidationPrice != null ? "Invalidation" : "Support";
  if (
    longStop != null &&
    resistancePrice != null &&
    spotPrice > longStop &&
    resistancePrice > spotPrice
  ) {
    const upsidePct = ((resistancePrice - spotPrice) / spotPrice) * 100;
    const downsidePct = ((spotPrice - longStop) / spotPrice) * 100;
    if (downsidePct > 0 && upsidePct > 0) {
      return {
        ratio: upsidePct / downsidePct,
        upsidePct,
        downsidePct,
        stopLabel: longStopLabel,
        targetLabel: "Resistance",
      };
    }
  }

  // Bearish geometry fallback: Invalidation > Spot > Support
  if (
    signal === "BEARISH" &&
    invalidationPrice != null &&
    supportPrice != null &&
    invalidationPrice > spotPrice &&
    spotPrice > supportPrice
  ) {
    const rewardPct = ((spotPrice - supportPrice) / spotPrice) * 100;
    const riskPct = ((invalidationPrice - spotPrice) / spotPrice) * 100;
    if (riskPct > 0 && rewardPct > 0) {
      return {
        ratio: rewardPct / riskPct,
        upsidePct: rewardPct,
        downsidePct: riskPct,
        stopLabel: "Invalidation",
        targetLabel: "Support",
      };
    }
  }

  return null;
}

/** Merge structured card.sources and raw article_evidence into clean provenance entries. */
export function collectTearSheetSources(card: SignalCard): TearSheetSourceItem[] {
  const out: TearSheetSourceItem[] = [];
  const seen = new Set<string>();

  for (const [idx, s] of (card.sources ?? []).entries()) {
    const title = asText(s.title) || asText(s.domain) || `Source ${idx + 1}`;
    const url = asText(s.url);
    const domain = asText(s.domain);
    const key = `${asText(s.id)}|${url}|${title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const quoteRaw = asText(s.quote) || asText(s.summary);
    out.push({
      title,
      domain,
      url,
      sectionPath: asText(s.section_path) || null,
      pageNumber:
        typeof s.page_number === "number" && Number.isFinite(s.page_number)
          ? s.page_number
          : null,
      quote: quoteRaw ? collapseWhitespace(quoteRaw) : null,
    });
  }

  for (const [idx, a] of (card.article_evidence ?? []).entries()) {
    const url = asText(a.link) || asText(a.url);
    const title = asText(a.title) || asText(a.source) || `Article ${idx + 1}`;
    const domain = asText(a.source) || asText(a.domain);
    const key = `|${url}|${title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const quoteRaw = asText(a.condensed_summary) || asText(a.raw_summary);
    out.push({
      title,
      domain,
      url,
      sectionPath: null,
      pageNumber: null,
      quote: quoteRaw ? collapseWhitespace(quoteRaw) : null,
    });
  }

  return out;
}

function formatHorizonRationale(call: HorizonCall): string {
  const why = stripCitationTags(call.why);
  const invalidation = stripCitationTags(call.invalidated_if);
  if (why && invalidation) {
    return `${why} (Invalidated if: ${invalidation})`;
  }
  if (why) return why;
  if (invalidation) return `Invalidated if: ${invalidation}`;
  return "—";
}

function slugifyTicker(ticker: string, fallback = "SIGNAL"): string {
  return (
    asText(ticker)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || fallback
  );
}

function getActiveHorizonRows(horizons: HorizonMap | null | undefined): Array<{
  label: string;
  call: HorizonCall;
}> {
  return HORIZON_ROWS.flatMap(({ key, label }) => {
    const call = horizons?.[key];
    if (!call?.stance) return [];
    return [{ label, call }];
  });
}

function renderMultiHorizonSection(horizons: HorizonMap | null | undefined): string[] {
  const activeHorizons = getActiveHorizonRows(horizons);
  if (activeHorizons.length === 0) return [];
  const out: string[] = [];
  out.push("## Multi-Horizon Trajectory");
  out.push("");
  out.push("| Horizon | Stance | Conviction | Rationale |");
  out.push("| --- | --- | --- | --- |");
  for (const { label, call } of activeHorizons) {
    const conv =
      typeof call.conviction === "number" && Number.isFinite(call.conviction)
        ? `${Math.round(call.conviction)}/5`
        : "—";
    const rationale = escapeTableCell(formatHorizonRationale(call));
    out.push(
      `| ${label} | ${escapeTableCell(call.stance)} | ${conv} | ${rationale} |`,
    );
  }
  out.push("");
  return out;
}

function renderPriceLevelSection(
  levels: ExtractedPriceLevels,
  signal: SignalCard["signal"],
): string[] {
  const levelEntries: Array<{ label: string; value: number }> = [];
  if (levels.spotPrice != null) levelEntries.push({ label: "Spot", value: levels.spotPrice });
  if (levels.sma20 != null) levelEntries.push({ label: "20d SMA", value: levels.sma20 });
  if (levels.sma50 != null) levelEntries.push({ label: "50d SMA", value: levels.sma50 });
  if (levels.supportPrice != null) {
    levelEntries.push({ label: "Support", value: levels.supportPrice });
  }
  if (levels.invalidationPrice != null) {
    levelEntries.push({ label: "Invalidation", value: levels.invalidationPrice });
  }
  if (levels.resistancePrice != null) {
    levelEntries.push({ label: "Resistance", value: levels.resistancePrice });
  }

  if (levelEntries.length === 0) return [];

  const rr = computeRiskRewardForBrief(levels, signal);
  const out: string[] = [];
  out.push("## Price-Level Geometry & R:R");
  out.push("");
  out.push("| Level | Value | Context |");
  out.push("| --- | --- | --- |");
  for (const entry of levelEntries) {
    const priceText = formatCurrency(entry.value, levels.currency);
    let context = "—";
    if (entry.label === "Spot") {
      context = "Reference price";
    } else if (levels.spotPrice != null && levels.spotPrice > 0) {
      const pct = ((entry.value - levels.spotPrice) / levels.spotPrice) * 100;
      context = `${formatSignedPct(pct)} vs Spot`;
    }
    out.push(`| ${entry.label} | ${priceText} | ${context} |`);
  }
  if (
    levels.week52Low != null &&
    levels.week52High != null &&
    levels.week52High > levels.week52Low
  ) {
    out.push(
      `| 52-Week Range | ${formatCurrency(levels.week52Low, levels.currency)} – ${formatCurrency(levels.week52High, levels.currency)} | Trailing range |`,
    );
  }
  if (rr != null) {
    out.push(
      `| Reward/Risk Ratio | ${rr.ratio.toFixed(1)}:1 | +${rr.upsidePct.toFixed(1)}% to ${rr.targetLabel} vs -${rr.downsidePct.toFixed(1)}% to ${rr.stopLabel} |`,
    );
  }
  out.push("");
  return out;
}

function formatSourceLine(src: TearSheetSourceItem, index: number): string {
  const parts: string[] = [`[${index + 1}] ${src.title}`];
  const locParts: string[] = [];
  if (src.sectionPath) locParts.push(src.sectionPath);
  if (src.pageNumber != null) locParts.push(`(p. ${src.pageNumber})`);
  if (locParts.length > 0) {
    parts.push(locParts.join(" "));
  }
  if (src.quote) {
    parts.push(`"${src.quote}"`);
  }
  if (src.url && /^https?:\/\//i.test(src.url)) {
    parts.push(src.url);
  }
  return parts.join(" — ");
}

/**
 * Generate a safe, filesystem-friendly Markdown filename for a signal card tear sheet.
 * Examples:
 * - { ticker: "NVDA", id: 121 } -> "NVDA-signal-121.md"
 * - { ticker: "0700.HK", id: 125 } -> "0700-HK-signal-125.md"
 */
export function tearSheetFilename(card: Pick<SignalCard, "ticker" | "id">): string {
  const slug = slugifyTicker(card.ticker, "SIGNAL");
  const safeId = Number.isFinite(card.id) ? Math.trunc(card.id) : 0;
  return `${slug}-signal-${safeId}.md`;
}

/**
 * Generate a safe, filesystem-friendly Markdown filename for a Decision Desk executive brief.
 * Examples:
 * - "NVDA" -> "NVDA-decision-desk-brief.md"
 * - "0700.HK" -> "0700-HK-decision-desk-brief.md"
 */
export function deskTearSheetFilename(ticker: string): string {
  const slug = slugifyTicker(ticker, "DESK");
  return `${slug}-decision-desk-brief.md`;
}

function slugifySector(value: string | null | undefined): string {
  return asText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Generate a safe, filesystem-friendly Markdown filename for a sector synthesis report.
 * Examples:
 * - { sector_id: "hk_china_tech", sector_name: "HK China Tech", id: 3 } -> "hk-china-tech-report-3.md"
 * - { sector_id: "ai_semiconductors", sector_name: "AI & Semiconductors", id: 1 } -> "ai-semiconductors-report-1.md"
 */
export function reportTearSheetFilename(
  report: Pick<ReportDetail, "sector_id" | "sector_name" | "id">,
): string {
  const slug =
    slugifySector(report.sector_id) || slugifySector(report.sector_name) || "sector";
  const safeId = Number.isFinite(report.id) ? Math.trunc(report.id) : 0;
  return `${slug}-report-${safeId}.md`;
}

/**
 * Merge a report's filings_snapshot and news_snapshot into ordered RichSource items
 * matching inline [1]..[N] citations and the CitationDrawer provenance list.
 */
export function buildReportRichSources(report: ReportDetail): RichSource[] {
  const out: RichSource[] = [];
  const seen = new Set<string>();
  const hkSector = isHkSectorId(report.sector_id);

  for (const [idx, filing] of (report.filings_snapshot ?? []).entries()) {
    const url = asText(filing.url) || asText(filing.link) || asText(filing.filing_url);
    const ticker = asText(filing.ticker) || asText(filing.symbol);
    const form = asText(filing.form_type) || asText(filing.form);
    const fallbackTitle = [ticker, form].filter(Boolean).join(" ") || `Filing ${idx + 1}`;
    const title = asText(filing.title) || fallbackTitle;
    const key = `filing|${url}|${title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const excerpt =
      asText(filing.quote) ||
      asText(filing.summary) ||
      asText(filing.excerpt) ||
      asText(filing.text);

    const isHkFiling =
      hkSector ||
      ticker.toUpperCase().endsWith(".HK") ||
      url.toLowerCase().includes("hkex");

    out.push({
      id: asText(filing.id) || `filing-${idx + 1}`,
      url,
      title,
      domain:
        asText(filing.domain) ||
        asText(filing.source) ||
        (isHkFiling ? "hkexnews.hk" : "sec.gov"),
      summary: excerpt,
      quote: excerpt || null,
      source_type:
        asText(filing.source_type) || (isHkFiling ? "hkex_filing" : "sec_filing"),
      section_path: asText(filing.section_path) || asText(filing.section) || null,
      page_number: asFiniteNumber(filing.page_number),
      retrieval_method: asText(filing.retrieval_method) || "page_index",
      published:
        asText(filing.published) ||
        asText(filing.filing_date) ||
        asText(filing.date) ||
        null,
      verified: filing.verified !== false,
    });
  }

  for (const [idx, article] of (report.news_snapshot ?? []).entries()) {
    const url = asText(article.url) || asText(article.link);
    const title =
      asText(article.title) ||
      asText(article.headline) ||
      asText(article.source) ||
      `Article ${idx + 1}`;
    const key = `news|${url}|${title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const excerpt =
      asText(article.quote) ||
      asText(article.condensed_summary) ||
      asText(article.summary) ||
      asText(article.raw_summary);

    out.push({
      id: asText(article.id) || `news-${idx + 1}`,
      url,
      title,
      domain:
        asText(article.domain) ||
        asText(article.source) ||
        asText(article.publisher),
      summary: excerpt,
      quote: excerpt || null,
      source_type: asText(article.source_type) || "web_news",
      section_path: asText(article.section_path) || null,
      page_number: asFiniteNumber(article.page_number),
      retrieval_method: asText(article.retrieval_method) || "hybrid_rrf",
      published:
        asText(article.published) ||
        asText(article.published_at) ||
        asText(article.date) ||
        null,
      verified: article.verified !== false,
    });
  }

  return out;
}

/**
 * Build an institutional Portfolio Manager research brief in Markdown from a SignalCard.
 * Pure & deterministic: performs no network I/O and invents no figures.
 */
export function buildSignalTearSheetMarkdown(
  card: SignalCard,
  options?: TearSheetOptions,
): string {
  const ticker = asText(card.ticker).toUpperCase() || "UNKNOWN";
  const signal = card.signal;
  const hasConviction =
    card.conviction_stated !== false &&
    typeof card.conviction === "number" &&
    Number.isFinite(card.conviction);
  const convictionStr = hasConviction
    ? `Conviction ${Math.round(card.conviction as number)}/5`
    : "Conviction Not stated";
  const evidencePct = normalizeEvidencePct(card.confidence);
  const headerMetrics = [
    convictionStr,
    evidencePct != null ? `Evidence ${evidencePct}%` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const lines: string[] = [];

  // Title
  lines.push(`# ${ticker} — ${signal} (${headerMetrics})`);
  lines.push("");

  // Metadata line
  const metaParts: string[] = [];
  const agentName = asText(options?.agentName);
  if (agentName) {
    metaParts.push(`**Analyst Desk:** ${agentName}`);
  }
  metaParts.push(`**Signal Date:** ${formatUtcTimestamp(card.created_at)}`);
  metaParts.push(`**Validation:** ${formatValidationLabel(card.validation_score)}`);
  metaParts.push(`**Signal ID:** #${card.id}`);
  lines.push(metaParts.join(" · "));
  lines.push("");

  // Executive Thesis
  const rawThesis = extractThesis(card.analysis_text ?? "") || card.one_line || "";
  const cleanThesis = stripCitationTags(rawThesis);
  lines.push("## Executive Thesis");
  lines.push("");
  lines.push(cleanThesis || "_No executive thesis stated._");
  lines.push("");

  // Key Catalyst
  const cleanCatalyst = stripCitationTags(card.key_catalyst);
  lines.push("## Key Catalyst");
  lines.push("");
  lines.push(cleanCatalyst || "_No primary catalyst stated._");
  lines.push("");

  // Invalidation Risk
  const cleanRisk = stripCitationTags(card.key_risk);
  lines.push("## Invalidation Risk");
  lines.push("");
  lines.push(cleanRisk || "_No invalidation risk stated._");
  lines.push("");

  // Multi-Horizon Trajectory (when card.horizons has at least one active stance)
  lines.push(...renderMultiHorizonSection(card.horizons));

  // Price-Level Geometry & R:R
  const levels = extractPriceLevels(card);
  lines.push(...renderPriceLevelSection(levels, signal));

  // Numerical Claim Verification
  const claims = card.numerical_claims ?? [];
  const verifiedClaims = claims.filter((c) => c.verified).length;
  lines.push("## Numerical Claim Verification");
  lines.push("");
  if (claims.length > 0) {
    const passPct = Math.round((verifiedClaims / claims.length) * 100);
    lines.push(`**${verifiedClaims}/${claims.length} verified** (${passPct}% pass rate)`);
    lines.push("");
    for (const claim of claims) {
      const tag = claim.verified ? "Verified" : "Flagged";
      const srcSuffix = asText(claim.source) ? ` _(${asText(claim.source)})_` : "";
      lines.push(`- **[${tag}]** ${collapseWhitespace(claim.claim)}${srcSuffix}`);
    }
  } else {
    lines.push("0/0 verified — no quantitative claims recorded on this card.");
  }
  lines.push("");

  // Grounded Citations & Provenance
  const sources = collectTearSheetSources(card);
  lines.push("## Grounded Citations & Provenance");
  lines.push("");
  if (sources.length > 0) {
    sources.forEach((src, idx) => {
      lines.push(formatSourceLine(src, idx));
    });
  } else {
    lines.push("_No grounded citations attached._");
  }
  lines.push("");

  // Footer disclaimer
  lines.push(
    "> Not financial advice. Generated by MarketPulse for research & educational use.",
  );

  return lines.join("\n");
}

function inferDeskSignal(
  postureLabel: string,
  cards: SignalCard[],
): SignalCard["signal"] {
  const lower = postureLabel.toLowerCase();
  if (lower.includes("bearish")) return "BEARISH";
  if (lower.includes("bullish")) return "BULLISH";
  if (lower.includes("neutral")) return "NEUTRAL";
  return cards[0]?.signal ?? "NEUTRAL";
}

function mergeDeskPriceLevels(
  cards: SignalCard[],
  ticker: string,
  deskSignal: SignalCard["signal"],
): ExtractedPriceLevels {
  const merged: ExtractedPriceLevels = {
    currency: ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD",
    spotPrice: null,
    sma20: null,
    sma50: null,
    supportPrice: null,
    resistancePrice: null,
    invalidationPrice: null,
    week52Low: null,
    week52High: null,
  };

  if (cards.length === 0) return merged;

  // Prefer cards aligned with the desk posture first when resolving directional invalidation.
  const orderedCards = [
    ...cards.filter((c) => c.signal === deskSignal),
    ...cards.filter((c) => c.signal !== deskSignal),
  ];

  const extracted = orderedCards.map((card) => ({
    card,
    levels: extractPriceLevels(card),
  }));

  for (const { levels } of extracted) {
    if (levels.currency === "HKD") merged.currency = "HKD";
    if (merged.spotPrice == null && levels.spotPrice != null) merged.spotPrice = levels.spotPrice;
    if (merged.sma20 == null && levels.sma20 != null) merged.sma20 = levels.sma20;
    if (merged.sma50 == null && levels.sma50 != null) merged.sma50 = levels.sma50;
    if (merged.supportPrice == null && levels.supportPrice != null) {
      merged.supportPrice = levels.supportPrice;
    }
    if (merged.invalidationPrice == null && levels.invalidationPrice != null) {
      merged.invalidationPrice = levels.invalidationPrice;
    }
    if (merged.resistancePrice == null && levels.resistancePrice != null) {
      merged.resistancePrice = levels.resistancePrice;
    }
    if (merged.week52Low == null && levels.week52Low != null) {
      merged.week52Low = levels.week52Low;
    }
    if (merged.week52High == null && levels.week52High != null) {
      merged.week52High = levels.week52High;
    }
  }

  // Secondary pass: if spotPrice was extracted from one card while invalidation/support/resistance
  // lives in another card's text without an attached price_snapshot, re-evaluate with shared spot.
  if (
    merged.spotPrice != null &&
    (merged.invalidationPrice == null ||
      merged.supportPrice == null ||
      merged.resistancePrice == null)
  ) {
    for (const { card, levels } of extracted) {
      if (levels.spotPrice != null) continue;
      const supplemented = extractPriceLevels({
        ...card,
        price_snapshot: [
          {
            ticker: card.ticker || ticker,
            price: merged.spotPrice,
            currency: merged.currency,
          },
        ],
      });
      if (merged.invalidationPrice == null && supplemented.invalidationPrice != null) {
        merged.invalidationPrice = supplemented.invalidationPrice;
      }
      if (merged.supportPrice == null && supplemented.supportPrice != null) {
        merged.supportPrice = supplemented.supportPrice;
      }
      if (merged.resistancePrice == null && supplemented.resistancePrice != null) {
        merged.resistancePrice = supplemented.resistancePrice;
      }
    }
  }

  return merged;
}

function cardThesisText(card: SignalCard): string {
  const raw = asText(card.one_line) || extractThesis(card.analysis_text ?? "");
  return collapseWhitespace(stripCitationTags(raw));
}

function cardInvalidationText(card: SignalCard): string {
  const raw = asText(card.key_risk) || asText(card.horizons?.short?.invalidated_if);
  return collapseWhitespace(stripCitationTags(raw));
}

function pickStrongestCardBySignal(
  entries: DeskTearSheetInput["cards"],
  target: "BULLISH" | "BEARISH",
): { agentName: string; card: SignalCard } | null {
  const candidates = entries.filter((entry) => entry.card.signal === target);
  if (candidates.length === 0) return null;

  return [...candidates].sort((a, b) => {
    const convA =
      a.card.conviction_stated !== false &&
      typeof a.card.conviction === "number" &&
      Number.isFinite(a.card.conviction)
        ? a.card.conviction
        : -1;
    const convB =
      b.card.conviction_stated !== false &&
      typeof b.card.conviction === "number" &&
      Number.isFinite(b.card.conviction)
        ? b.card.conviction
        : -1;
    if (convA !== convB) return convB - convA;

    const confA = normalizeEvidencePct(a.card.confidence) ?? -1;
    const confB = normalizeEvidencePct(b.card.confidence) ?? -1;
    if (confA !== confB) return confB - confA;

    const thesisA = cardThesisText(a.card) ? 1 : 0;
    const thesisB = cardThesisText(b.card) ? 1 : 0;
    if (thesisA !== thesisB) return thesisB - thesisA;

    const tA = Date.parse(a.card.created_at);
    const tB = Date.parse(b.card.created_at);
    if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) return tB - tA;
    return b.card.id - a.card.id;
  })[0];
}

function latestDeskTimestampIso(
  cards: SignalCard[],
  verdict: ChiefVerdict | null | undefined,
): string | null {
  const candidates: Array<{ iso: string; ms: number }> = [];
  const push = (iso: string | null | undefined) => {
    const cleaned = asText(iso);
    if (!cleaned) return;
    const ms = Date.parse(cleaned);
    if (Number.isFinite(ms)) {
      candidates.push({ iso: cleaned, ms });
    }
  };

  push(verdict?.generated_at);
  for (const card of cards) push(card.created_at);

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.ms - a.ms);
  return candidates[0].iso;
}

/** Deduplicate grounded citations across all specialist cards while preserving PageIndex paths & page numbers. */
export function collectDeskTearSheetSources(cards: SignalCard[]): TearSheetSourceItem[] {
  const out: TearSheetSourceItem[] = [];
  const exactIndex = new Map<string, number>();
  const urlToIndices = new Map<string, number[]>();

  for (const card of cards) {
    for (const src of collectTearSheetSources(card)) {
      const normUrl = src.url.trim().toLowerCase().replace(/\/+$/, "");
      const normTitle = collapseWhitespace(src.title).toLowerCase();
      const normSection = src.sectionPath
        ? collapseWhitespace(src.sectionPath).toLowerCase()
        : "";
      const pageKey = src.pageNumber != null ? String(src.pageNumber) : "";
      const baseKey = normUrl || normTitle;
      const exactKey = `${baseKey}|${normSection}|${pageKey}`;

      const existingIdx = exactIndex.get(exactKey);
      if (existingIdx !== undefined) {
        const existing = out[existingIdx];
        if (!existing.quote && src.quote) existing.quote = src.quote;
        if (!existing.domain && src.domain) existing.domain = src.domain;
        continue;
      }

      const isBare = !normSection && !pageKey;
      if (normUrl && urlToIndices.has(normUrl)) {
        const existingIndices = urlToIndices.get(normUrl)!;
        if (isBare) {
          const first = out[existingIndices[0]];
          if (!first.quote && src.quote) first.quote = src.quote;
          continue;
        }
        const bareIdx = existingIndices.find(
          (i) => !out[i].sectionPath && out[i].pageNumber == null,
        );
        if (bareIdx !== undefined) {
          const bare = out[bareIdx];
          exactIndex.delete(`${normUrl}||`);
          bare.sectionPath = src.sectionPath;
          bare.pageNumber = src.pageNumber;
          if (!bare.quote && src.quote) bare.quote = src.quote;
          if (src.title && (!bare.title || bare.title === bare.domain)) {
            bare.title = src.title;
          }
          exactIndex.set(exactKey, bareIdx);
          continue;
        }
      }

      const idx = out.length;
      out.push({ ...src });
      exactIndex.set(exactKey, idx);
      if (normUrl) {
        const list = urlToIndices.get(normUrl) ?? [];
        list.push(idx);
        urlToIndices.set(normUrl, list);
      }
    }
  }

  return out;
}

/**
 * Build a full-board institutional Decision Desk Executive Brief in Markdown across all
 * specialist analyst cards and optional Chief Strategist verdict.
 * Pure & deterministic: performs no network I/O and invents no figures.
 */
export function buildDeskTearSheetMarkdown(input: DeskTearSheetInput): string {
  const ticker = asText(input.ticker).toUpperCase() || "UNKNOWN";
  const companyName = asText(input.companyName);
  const postureLabel = asText(input.postureLabel) || "Unknown";
  const cardEntries = input.cards ?? [];
  const rawCards = cardEntries.map((entry) => entry.card);

  // Derived fallback metrics if caller omits them
  const statedConvictions = rawCards
    .filter(
      (c) =>
        c.conviction_stated !== false &&
        typeof c.conviction === "number" &&
        Number.isFinite(c.conviction),
    )
    .map((c) => c.conviction as number);
  const avgConviction =
    typeof input.avgConviction === "number" && Number.isFinite(input.avgConviction)
      ? input.avgConviction
      : statedConvictions.length > 0
        ? statedConvictions.reduce((sum, v) => sum + v, 0) / statedConvictions.length
        : null;

  const evidenceValues = rawCards
    .map((c) => normalizeEvidencePct(c.confidence))
    .filter((v): v is number => v != null);
  const avgEvidencePct =
    typeof input.avgEvidencePct === "number" && Number.isFinite(input.avgEvidencePct)
      ? Math.round(input.avgEvidencePct)
      : evidenceValues.length > 0
        ? Math.round(evidenceValues.reduce((sum, v) => sum + v, 0) / evidenceValues.length)
        : null;

  const trustScorePct =
    typeof input.trustScorePct === "number" && Number.isFinite(input.trustScorePct)
      ? Math.round(input.trustScorePct)
      : null;

  const hasReadiness =
    typeof input.readinessPassed === "number" && Number.isFinite(input.readinessPassed);
  const readinessTotal =
    typeof input.readinessTotal === "number" &&
    Number.isFinite(input.readinessTotal) &&
    input.readinessTotal > 0
      ? Math.round(input.readinessTotal)
      : 5;

  const latestTimestamp = formatUtcTimestamp(
    latestDeskTimestampIso(rawCards, input.verdict),
  );

  const lines: string[] = [];

  // 1. Header
  lines.push(
    `# ${ticker}${companyName ? ` (${companyName})` : ""} — Decision Desk Executive Brief`,
  );
  lines.push("");

  // 2. Summary metrics line
  const summaryParts: string[] = [`**Posture:** ${postureLabel}`];
  summaryParts.push(
    avgConviction != null
      ? `**Avg Conviction:** ${avgConviction.toFixed(1)}/5`
      : "**Avg Conviction:** Not stated",
  );
  if (avgEvidencePct != null) {
    summaryParts.push(`**Avg Evidence:** ${avgEvidencePct}%`);
  }
  if (trustScorePct != null) {
    summaryParts.push(`**Trust Score:** ${trustScorePct}%`);
  }
  if (hasReadiness) {
    summaryParts.push(
      `**Readiness Gate:** ${Math.round(input.readinessPassed as number)}/${readinessTotal}`,
    );
  }
  summaryParts.push(`**Updated:** ${latestTimestamp}`);
  lines.push(summaryParts.join(" · "));
  lines.push("");

  // 3. Price-Level Geometry & R:R
  const deskSignal = inferDeskSignal(postureLabel, rawCards);
  const mergedLevels = mergeDeskPriceLevels(rawCards, ticker, deskSignal);
  lines.push(...renderPriceLevelSection(mergedLevels, deskSignal));

  // 4. Bull vs Bear Clash (when both Bullish and Bearish cards are present)
  const topBull = pickStrongestCardBySignal(cardEntries, "BULLISH");
  const topBear = pickStrongestCardBySignal(cardEntries, "BEARISH");
  if (topBull && topBear) {
    const bullConv =
      topBull.card.conviction_stated !== false &&
      typeof topBull.card.conviction === "number" &&
      Number.isFinite(topBull.card.conviction)
        ? `${Math.round(topBull.card.conviction)}/5`
        : null;
    const bearConv =
      topBear.card.conviction_stated !== false &&
      typeof topBear.card.conviction === "number" &&
      Number.isFinite(topBear.card.conviction)
        ? `${Math.round(topBear.card.conviction)}/5`
        : null;
    const bullDesk = asText(topBull.agentName) || "Bull Desk";
    const bearDesk = asText(topBear.agentName) || "Bear Desk";
    const bullThesis = cardThesisText(topBull.card) || "No concise thesis stated.";
    const bearThesis = cardThesisText(topBear.card) || "No concise thesis stated.";

    lines.push("## Bull vs Bear Clash");
    lines.push("");
    lines.push(
      `- **Strongest Bull Case (${bullDesk}${bullConv ? ` · ${bullConv}` : ""}):** ${bullThesis}`,
    );
    lines.push(
      `- **Strongest Bear Case (${bearDesk}${bearConv ? ` · ${bearConv}` : ""}):** ${bearThesis}`,
    );
    lines.push("");
  }

  // 5. 4-Specialist Debate Matrix
  lines.push("## 4-Specialist Debate Matrix");
  lines.push("");
  if (cardEntries.length > 0) {
    lines.push("| Desk | Stance | Conviction | Evidence | 1-Line Thesis | Invalidation |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const entry of cardEntries) {
      const desk = escapeTableCell(asText(entry.agentName) || "Specialist");
      const stance = escapeTableCell(entry.card.signal);
      const conv =
        entry.card.conviction_stated !== false &&
        typeof entry.card.conviction === "number" &&
        Number.isFinite(entry.card.conviction)
          ? `${Math.round(entry.card.conviction)}/5`
          : "—";
      const evPct = normalizeEvidencePct(entry.card.confidence);
      const evidence = evPct != null ? `${evPct}%` : "—";
      const thesis = escapeTableCell(cardThesisText(entry.card) || "—");
      const invalidation = escapeTableCell(cardInvalidationText(entry.card) || "—");
      lines.push(
        `| ${desk} | ${stance} | ${conv} | ${evidence} | ${thesis} | ${invalidation} |`,
      );
    }
  } else {
    lines.push("_No specialist cards published yet._");
  }
  lines.push("");

  // 6. Multi-Horizon Trajectory (verdict horizons take precedence, else lead card horizons)
  const deskHorizons =
    getActiveHorizonRows(input.verdict?.horizons).length > 0
      ? input.verdict?.horizons
      : cardEntries.find((entry) => getActiveHorizonRows(entry.card.horizons).length > 0)?.card
          .horizons;
  lines.push(...renderMultiHorizonSection(deskHorizons));

  // 7. Chief Strategist House Verdict (when verdict is present)
  if (input.verdict) {
    const verdict = input.verdict;
    lines.push("## Chief Strategist House Verdict");
    lines.push("");
    const verdictMeta: string[] = [
      `**Action:** ${verdict.action}`,
      `**Conviction:** ${Math.round(verdict.conviction)}/5`,
      `**Agreement:** ${verdict.agreement}`,
    ];
    if (asText(verdict.generated_at)) {
      verdictMeta.push(`**Generated:** ${formatUtcTimestamp(verdict.generated_at)}`);
    }
    lines.push(verdictMeta.join(" · "));
    lines.push("");
    const decidingReason = collapseWhitespace(stripCitationTags(verdict.deciding_reason));
    if (decidingReason) {
      lines.push(`**Deciding Reason:** ${decidingReason}`);
      lines.push("");
    }
    const summary = collapseWhitespace(stripCitationTags(verdict.summary));
    if (summary) {
      lines.push(`**Summary:** ${summary}`);
      lines.push("");
    }
    const riskAssessment = collapseWhitespace(stripCitationTags(verdict.risk_assessment));
    if (riskAssessment) {
      lines.push(`**Risk Assessment:** ${riskAssessment}`);
      lines.push("");
    }
    const dissent = collapseWhitespace(stripCitationTags(verdict.dissent));
    if (dissent) {
      lines.push(`**Strongest Dissent:** ${dissent}`);
      lines.push("");
    }
  }

  // 8. Deduplicated Grounded Citations
  const deskSources = collectDeskTearSheetSources(rawCards);
  lines.push("## Deduplicated Grounded Citations");
  lines.push("");
  if (deskSources.length > 0) {
    deskSources.forEach((src, idx) => {
      lines.push(formatSourceLine(src, idx));
    });
  } else {
    lines.push("_No grounded citations attached._");
  }
  lines.push("");

  // 9. Footer disclaimer
  lines.push(
    "> Not financial advice. Generated by MarketPulse for research & educational use.",
  );

  return lines.join("\n");
}

interface ReportPriceEntry {
  price: number | null;
  targetPrice: number | null;
  change1wPct: number | null;
  currency: "USD" | "HKD";
}

function buildReportPriceMap(
  report: ReportDetail,
  hkSector: boolean,
): Map<string, ReportPriceEntry> {
  const map = new Map<string, ReportPriceEntry>();
  for (const row of report.prices_snapshot ?? []) {
    const ticker = (asText(row.ticker) || asText(row.symbol)).toUpperCase();
    if (!ticker) continue;
    const price =
      asFiniteNumber(row.price) ??
      asFiniteNumber(row.current_price) ??
      asFiniteNumber(row.close) ??
      asFiniteNumber(row.last);
    const targetPrice =
      asFiniteNumber(row.target_price) ?? asFiniteNumber(row.price_target);
    const change1wPct =
      asFiniteNumber(row.change_1w_pct) ?? asFiniteNumber(row.change_1w);
    const rawCurrency = asText(row.currency).toUpperCase();
    const currency: "USD" | "HKD" =
      rawCurrency === "HKD" || ticker.endsWith(".HK") || hkSector ? "HKD" : "USD";
    map.set(ticker, { price, targetPrice, change1wPct, currency });
  }
  return map;
}

/**
 * Build an institutional Sector Synthesis Report brief in Markdown from a ReportDetail.
 * Pure & deterministic: performs no network I/O and invents no figures.
 */
export function buildReportTearSheetMarkdown(
  report: ReportDetail,
  richSources?: RichSource[],
): string {
  const rawReportText =
    asText(report.analysis) ||
    asText((report as ReportDetail & { report_text?: unknown }).report_text);
  const sectorName =
    asText(report.sector_name) || asText(report.sector_id) || "Sector";
  const hkSector = isHkSectorId(report.sector_id);

  const lines: string[] = [];

  // 1. Title
  lines.push(`# ${sectorName} — Sector Synthesis Report`);
  lines.push("");

  // 2. Metadata line
  const score = confidenceToTen(report.confidence_score);
  const confidenceStr = score != null ? `${formatScore(score)}/10` : "—";
  const newsCount =
    typeof report.news_used === "number" &&
    Number.isFinite(report.news_used) &&
    report.news_used > 0
      ? Math.round(report.news_used)
      : (report.news_snapshot?.length ?? 0);

  const metaParts: string[] = [
    `**Confidence:** ${confidenceStr}`,
    `**Validation:** ${formatValidationLabel(report.validation_status)}`,
    `**News Analyzed:** ${newsCount}`,
    `**Date:** ${formatUtcTimestamp(report.created_at)}`,
    `**Report ID:** #${report.id}`,
  ];
  lines.push(metaParts.join(" · "));
  lines.push("");

  // 3. Executive Thesis
  const thesis = stripCitationTags(extractThesis(rawReportText));
  lines.push("## Executive Thesis");
  lines.push("");
  lines.push(thesis || "_No executive thesis stated._");
  lines.push("");

  // 4. Named Analytical Sections (with [SOURCE: ...] stripped cleanly)
  const namedSections = splitNamedSections(rawReportText);
  if (namedSections.length > 0) {
    for (const section of namedSections) {
      const cleanedContent = cleanMarkdownSectionCitations(section.content);
      if (!cleanedContent) continue;
      lines.push(`## ${collapseWhitespace(section.heading)}`);
      lines.push("");
      lines.push(cleanedContent);
      lines.push("");
    }
  } else if (rawReportText && !thesis) {
    const cleanedBody = cleanMarkdownSectionCitations(rawReportText);
    if (cleanedBody) {
      lines.push("## Analysis");
      lines.push("");
      lines.push(cleanedBody);
      lines.push("");
    }
  }

  // 5. Directional Calls & Price Targets
  const priceMap = buildReportPriceMap(report, hkSector);
  const extractedSignals = extractSignals(rawReportText);
  const signalMap = new Map(
    extractedSignals.map((sig) => [sig.ticker.toUpperCase(), sig]),
  );

  const directionalRows: Array<{
    ticker: string;
    direction: string;
    price: string;
    expectedMove: string;
    rationale: string;
  }> = [];

  if ((report.predictions ?? []).length > 0) {
    for (const pred of report.predictions) {
      const ticker = asText(pred.ticker).toUpperCase() || "—";
      const snap = priceMap.get(ticker);
      const sig = signalMap.get(ticker);
      const currency: "USD" | "HKD" =
        snap?.currency === "HKD" || ticker.endsWith(".HK") || hkSector
          ? "HKD"
          : "USD";
      const direction =
        asText(pred.ai_direction).toUpperCase() || sig?.direction || "NEUTRAL";
      const spot = pred.price_at_report ?? snap?.price ?? null;
      let priceCell = "—";
      if (spot != null && pred.price_1w_later != null) {
        priceCell = `${formatCurrency(spot, currency)} → ${formatCurrency(pred.price_1w_later, currency)}`;
      } else if (spot != null) {
        priceCell = formatCurrency(spot, currency);
      }

      const moveRaw = stripCitationTags(pred.ai_predicted_change || sig?.move);
      const expectedMove =
        moveRaw ||
        (pred.actual_change_1w != null
          ? `${formatSignedPct(pred.actual_change_1w)} actual`
          : "—");

      const reasoning = stripCitationTags(pred.ai_reasoning || sig?.reasoning);
      const risk = stripCitationTags(pred.ai_risk || sig?.risk);
      const rationaleParts = [
        reasoning,
        risk ? `Risk: ${risk}` : "",
      ].filter(Boolean);

      directionalRows.push({
        ticker,
        direction,
        price: priceCell,
        expectedMove,
        rationale: rationaleParts.join(" ") || "—",
      });
    }
  } else if (extractedSignals.length > 0) {
    for (const sig of extractedSignals) {
      const ticker = sig.ticker.toUpperCase();
      const snap = priceMap.get(ticker);
      const currency: "USD" | "HKD" =
        snap?.currency === "HKD" || ticker.endsWith(".HK") || hkSector
          ? "HKD"
          : "USD";
      const priceCell =
        snap?.price != null ? formatCurrency(snap.price, currency) : "—";
      const expectedMove = stripCitationTags(sig.move) || "—";
      const reasoning = stripCitationTags(sig.reasoning);
      const risk = stripCitationTags(sig.risk);
      const rationaleParts = [
        reasoning,
        risk ? `Risk: ${risk}` : "",
      ].filter(Boolean);

      directionalRows.push({
        ticker,
        direction: sig.direction,
        price: priceCell,
        expectedMove,
        rationale: rationaleParts.join(" ") || "—",
      });
    }
  } else if (priceMap.size > 0) {
    for (const [ticker, snap] of priceMap.entries()) {
      const priceCell =
        snap.price != null ? formatCurrency(snap.price, snap.currency) : "—";
      const expectedMove =
        snap.targetPrice != null
          ? `Target ${formatCurrency(snap.targetPrice, snap.currency)}`
          : snap.change1wPct != null
            ? `${formatSignedPct(snap.change1wPct)} (1w)`
            : "—";

      directionalRows.push({
        ticker,
        direction: "—",
        price: priceCell,
        expectedMove,
        rationale: "Price snapshot",
      });
    }
  }

  lines.push("## Directional Calls & Price Targets");
  lines.push("");
  if (directionalRows.length > 0) {
    lines.push("| Ticker | Direction | Price | Expected Move | Rationale |");
    lines.push("| --- | --- | --- | --- | --- |");
    for (const row of directionalRows) {
      lines.push(
        `| ${escapeTableCell(row.ticker)} | ${escapeTableCell(row.direction)} | ${escapeTableCell(row.price)} | ${escapeTableCell(row.expectedMove)} | ${escapeTableCell(row.rationale)} |`,
      );
    }
  } else {
    lines.push("_No directional calls or price targets recorded._");
  }
  lines.push("");

  // 6. Grounded Citations & Provenance
  const resolvedSources =
    richSources && richSources.length > 0
      ? richSources
      : buildReportRichSources(report);
  const citationItems: TearSheetSourceItem[] = resolvedSources.map((src, idx) => {
    const title = asText(src.title) || asText(src.domain) || `Source ${idx + 1}`;
    const quoteRaw = asText(src.quote) || asText(src.summary);
    return {
      title,
      domain: asText(src.domain),
      url: asText(src.url),
      sectionPath: asText(src.section_path) || null,
      pageNumber:
        typeof src.page_number === "number" && Number.isFinite(src.page_number)
          ? src.page_number
          : null,
      quote: quoteRaw ? collapseWhitespace(quoteRaw) : null,
    };
  });

  lines.push("## Grounded Citations & Provenance");
  lines.push("");
  if (citationItems.length > 0) {
    citationItems.forEach((src, idx) => {
      lines.push(formatSourceLine(src, idx));
    });
  } else {
    lines.push("_No grounded citations attached._");
  }
  lines.push("");

  // 7. Disclaimer footer
  lines.push(
    "> Not financial advice. Generated by MarketPulse for research & educational use.",
  );

  return lines.join("\n");
}

/** Copy plain text / Markdown to clipboard with graceful execCommand fallback. */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  let copiedOk = false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      copiedOk = true;
    }
  } catch {
    copiedOk = false;
  }

  if (!copiedOk && typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      copiedOk =
        typeof document.execCommand === "function"
          ? document.execCommand("copy")
          : false;
      document.body.removeChild(textarea);
    } catch {
      copiedOk = false;
    }
  }

  return copiedOk;
}

/** Trigger a clean client-side Markdown file download via Blob URL. */
export function downloadMarkdownFile(filename: string, content: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
