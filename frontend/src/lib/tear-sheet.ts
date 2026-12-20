import { stripCitationTags } from "@/lib/citations";
import { extractThesis } from "@/lib/parse-analysis";
import { extractPriceLevels, type ExtractedPriceLevels } from "@/lib/price-levels";
import { friendlyValidationStatus } from "@/components/primitives";
import type { HorizonCall, HorizonMap, SignalCard } from "@/types/api";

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

/**
 * Generate a safe, filesystem-friendly Markdown filename for a signal card tear sheet.
 * Examples:
 * - { ticker: "NVDA", id: 121 } -> "NVDA-signal-121.md"
 * - { ticker: "0700.HK", id: 125 } -> "0700-HK-signal-125.md"
 */
export function tearSheetFilename(card: Pick<SignalCard, "ticker" | "id">): string {
  const slug =
    asText(card.ticker)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "SIGNAL";
  const safeId = Number.isFinite(card.id) ? Math.trunc(card.id) : 0;
  return `${slug}-signal-${safeId}.md`;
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
  const activeHorizons = HORIZON_ROWS.flatMap(({ key, label }) => {
    const call = card.horizons?.[key];
    if (!call?.stance) return [];
    return [{ label, call }];
  });
  if (activeHorizons.length > 0) {
    lines.push("## Multi-Horizon Trajectory");
    lines.push("");
    lines.push("| Horizon | Stance | Conviction | Rationale |");
    lines.push("| --- | --- | --- | --- |");
    for (const { label, call } of activeHorizons) {
      const conv =
        typeof call.conviction === "number" && Number.isFinite(call.conviction)
          ? `${Math.round(call.conviction)}/5`
          : "—";
      const rationale = escapeTableCell(formatHorizonRationale(call));
      lines.push(
        `| ${label} | ${escapeTableCell(call.stance)} | ${conv} | ${rationale} |`,
      );
    }
    lines.push("");
  }

  // Price-Level Geometry & R:R
  const levels = extractPriceLevels(card);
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

  const rr = computeRiskRewardForBrief(levels, signal);
  if (levelEntries.length > 0) {
    lines.push("## Price-Level Geometry & R:R");
    lines.push("");
    lines.push("| Level | Value | Context |");
    lines.push("| --- | --- | --- |");
    for (const entry of levelEntries) {
      const priceText = formatCurrency(entry.value, levels.currency);
      let context = "—";
      if (entry.label === "Spot") {
        context = "Reference price";
      } else if (levels.spotPrice != null && levels.spotPrice > 0) {
        const pct = ((entry.value - levels.spotPrice) / levels.spotPrice) * 100;
        context = `${formatSignedPct(pct)} vs Spot`;
      }
      lines.push(`| ${entry.label} | ${priceText} | ${context} |`);
    }
    if (
      levels.week52Low != null &&
      levels.week52High != null &&
      levels.week52High > levels.week52Low
    ) {
      lines.push(
        `| 52-Week Range | ${formatCurrency(levels.week52Low, levels.currency)} – ${formatCurrency(levels.week52High, levels.currency)} | Trailing range |`,
      );
    }
    if (rr != null) {
      lines.push(
        `| Reward/Risk Ratio | ${rr.ratio.toFixed(1)}:1 | +${rr.upsidePct.toFixed(1)}% to ${rr.targetLabel} vs -${rr.downsidePct.toFixed(1)}% to ${rr.stopLabel} |`,
      );
    }
    lines.push("");
  }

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
      const parts: string[] = [`[${idx + 1}] ${src.title}`];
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
      lines.push(parts.join(" — "));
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
