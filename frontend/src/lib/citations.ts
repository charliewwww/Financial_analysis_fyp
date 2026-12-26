/**
 * Inline citation helpers.
 *
 * Analyst prose carries `[SOURCE: ...]` markers and numbered `[1]` / `[2]`
 * evidence indices. These utilities turn markers into interactive citation
 * links that either resolve directly to a matched source URL or emit an
 * internal `#cite:...` href intercepted by the Signal Detail page to open
 * the slide-over Citation & PageIndex Provenance Drawer.
 */

export interface CitationEntry {
  id?: unknown;
  title?: unknown;
  url?: unknown;
  link?: unknown;
  source?: unknown;
  domain?: unknown;
  section_path?: unknown;
  page_number?: unknown;
  verified?: unknown;
}

export interface ResolvedCitationMatch {
  label: string;
  sourceId: string | null;
  url: string | null;
  verified: boolean;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function resolveCitationEntry(
  cite: string,
  entries: CitationEntry[],
): ResolvedCitationMatch {
  const cleanLabel = cite.trim().replace(/\s+/g, " ");
  const list = entries ?? [];
  if (!cleanLabel || list.length === 0) {
    return { label: cleanLabel, sourceId: null, url: null, verified: false };
  }

  // 1. Exact numeric index match (`[1]`, `1`, `S1`, `[S1]`)
  const numMatch = cleanLabel.match(/^(?:\[S?(\d+)\]|S?(\d+))$/i);
  if (numMatch) {
    const idx = Number(numMatch[1] ?? numMatch[2]) - 1;
    if (idx >= 0 && idx < list.length) {
      const target = list[idx];
      return {
        label: cleanLabel,
        sourceId: asText(target.id) || `src-${idx}`,
        url: asText(target.url) || asText(target.link) || null,
        verified: target.verified !== false,
      };
    }
    const exactId = cleanLabel.replace(/^\[|\]$/g, "").toLowerCase();
    for (let idx = 0; idx < list.length; idx += 1) {
      const entry = list[idx];
      if (asText(entry.id).toLowerCase() === exactId) {
        return {
          label: cleanLabel,
          sourceId: asText(entry.id) || `src-${idx}`,
          url: asText(entry.url) || asText(entry.link) || null,
          verified: entry.verified !== false,
        };
      }
    }
    return { label: cleanLabel, sourceId: null, url: null, verified: false };
  }

  const needle = cleanLabel.toLowerCase();
  for (let idx = 0; idx < list.length; idx += 1) {
    const entry = list[idx];
    const fields = [
      asText(entry.id),
      asText(entry.title),
      asText(entry.source),
      asText(entry.domain),
      asText(entry.section_path),
    ]
      .filter(Boolean)
      .map((f) => f.toLowerCase());

    if (fields.some((f) => needle.includes(f) || f.includes(needle))) {
      return {
        label: cleanLabel,
        sourceId: asText(entry.id) || `src-${idx}`,
        url: asText(entry.url) || asText(entry.link) || null,
        verified: entry.verified !== false,
      };
    }
  }

  // Token overlap fallback for compound labels like "SEC NVDA 10-Q · p.14"
  const tokens = needle
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (tokens.length > 0) {
    let bestIdx = -1;
    let bestScore = 0;
    for (let idx = 0; idx < list.length; idx += 1) {
      const entry = list[idx];
      const hay = [
        asText(entry.title),
        asText(entry.source),
        asText(entry.domain),
        asText(entry.section_path),
      ]
        .join(" ")
        .toLowerCase();
      const hits = tokens.filter((t) => hay.includes(t)).length;
      const ratio = hits / tokens.length;
      if (hits >= 1 && ratio > bestScore) {
        bestScore = ratio;
        bestIdx = idx;
      }
    }
    if (bestIdx >= 0 && bestScore >= 0.4) {
      const target = list[bestIdx];
      return {
        label: cleanLabel,
        sourceId: asText(target.id) || `src-${bestIdx}`,
        url: asText(target.url) || asText(target.link) || null,
        verified: target.verified !== false,
      };
    }
  }

  return { label: cleanLabel, sourceId: null, url: null, verified: false };
}

export function buildCitationResolver(
  entries: CitationEntry[],
  anchor = "#source-pack",
): (cite: string) => string {
  const list = entries ?? [];
  return (cite: string) => {
    const match = resolveCitationEntry(cite, list);
    if (match.url) return match.url;
    return anchor;
  };
}

/**
 * Build a drawer-aware resolver returning `#cite:<encoded-label>` URIs so
 * Markdown links can open the CitationDrawer directly on click.
 */
export function buildInteractiveCitationHref(cite: string): string {
  const clean = cite.trim().replace(/\s+/g, " ");
  return `#cite:${encodeURIComponent(clean)}`;
}

/** Decode a `#cite:<encoded-label>` URI back to the raw citation label, or null. */
export function parseInteractiveCitationHref(href: string): string | null {
  if (!href.startsWith("#cite:")) return null;
  try {
    return decodeURIComponent(href.slice("#cite:".length));
  } catch {
    return href.slice("#cite:".length);
  }
}

/**
 * Replace inline `[SOURCE: x]` markers (and standalone numeric `[1]` badges
 * not immediately followed by `(` markdown link syntax) with clickable markdown links.
 */
export function linkifyCitations(
  markdown: string,
  resolve: (cite: string) => string,
  options?: { includeNumeric?: boolean },
): string {
  if (!markdown) return markdown;
  let result = markdown.replace(/\[SOURCE:\s*([^\]]+)\]/gi, (_match, cite: string) => {
    const label = cite.trim().replace(/\s+/g, " ");
    return `[↗ ${label}](${resolve(label)})`;
  });

  if (options?.includeNumeric) {
    result = result.replace(/(?<!\]|\[)\[(\d{1,2})\](?!\()/g, (_match, num: string) => {
      return `[↗ [${num}]](${resolve(num)})`;
    });
  }
  return result;
}

/**
 * Remove inline `[SOURCE: ...]` markers for compact plain-text previews
 * where interactive Markdown citation pills are not rendered.
 */
export function stripCitationTags(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/\s*\[SOURCE:\s*[^\]]+\]/gi, "")
    .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Remove inline `[SOURCE: ...]` markers (including defensively truncated
 * trailing `[SOURCE: ...` tags), unwrap markdown bold/italic formatting,
 * strip stray `**` / bullet markers, collapse whitespace, and fix orphaned
 * punctuation (`" ."` -> `"."`).
 */
export function stripInlineMarkupAndSourceTags(
  raw: string | null | undefined,
): string {
  const base = stripCitationTags(raw);
  if (!base) return "";
  return base
    .replace(/\s*\[SOURCE:\s*[^\]]*(?:\]|$)/gi, "")
    .replace(/^\s*[*•]\s+/gm, "")
    .replace(/\*\*([^*]+?)\*\*/g, "$1")
    .replace(/(?<!\w)__([^_]+?)__(?!\w)/g, "$1")
    .replace(/(?<!\*)\*(?!\s)([^*]+?)(?<!\s)\*(?!\*)/g, "$1")
    .replace(/(?<!\w)_(?!\s)([^_]+?)(?<!\s)_(?!\w)/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .replace(/([:=])\s*\*+(?=\s|$)/g, "$1")
    .replace(/(?:^\s*\*+\s+|\s+\*+$)/g, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const DEGENERATE_METADATA_STUB_RE =
  /^(?:ticker|symbol|company|stock|signal|verdict|posture|conviction|horizon|price|date|analyst|author|source|report|sector|role|objective|rating|confidence|market|exchange|currency)\s*(?:[:=–—]\s*|\s+-\s+|\s*-\s+)(?:(?:[^.!?\n]|\.(?=\S)){0,40}\.?)$/i;

const BARE_METADATA_LABEL_RE =
  /^(?:ticker|symbol|company|stock|signal|verdict|posture|conviction|horizon|price|date|analyst|author|source|report|sector|role|objective|rating|confidence|market|exchange|currency|summary|thesis)\s*[:=\-–—]?$/i;

const BARE_STANCE_OR_PLACEHOLDER_RE =
  /^(?:bullish|bearish|neutral|buy|sell|hold|outperform|underperform|overweight|underweight|strong\s+buy|strong\s+sell|long|short|none|none\s+verified|n\/a|na|null|unknown|tbd|pending)\.?$/i;

const BARE_HK_OR_NUMERIC_TICKER_RE = /^\$?\d{4,6}\.[A-Za-z]{1,3}\.?$/;
const BARE_ALPHA_TICKER_RE = /^\$?[A-Z]{1,5}(?:\.[A-Z]{1,3})?\.?$/;

function cleanThesisCandidate(raw: string | null | undefined): string {
  const stripped = stripInlineMarkupAndSourceTags(raw);
  if (!stripped) return "";
  return stripped
    .replace(/^\s*(?:#{1,6}\s+|>\s+|[-*•–—]\s+)+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Returns `true` when a thesis preview candidate is blank, a raw metadata header
 * stub (e.g. `"Ticker:** NVDA"`, `"**Symbol:** 0700.HK"`, `"**Signal:** BULLISH"`),
 * or solely a bare ticker/stance token (`"NVDA"`, `"0700.HK"`, `"BULLISH"`).
 *
 * Preserves concise real investor theses (English or CJK).
 */
export function isDegenerateThesisStub(
  text: string | null | undefined,
): boolean {
  const cleaned = cleanThesisCandidate(text);
  if (!cleaned) return true;
  if (!/[A-Za-z0-9\u4e00-\u9fff]/.test(cleaned)) return true;
  if (DEGENERATE_METADATA_STUB_RE.test(cleaned)) return true;
  if (BARE_METADATA_LABEL_RE.test(cleaned)) return true;
  if (BARE_STANCE_OR_PLACEHOLDER_RE.test(cleaned)) return true;
  if (BARE_HK_OR_NUMERIC_TICKER_RE.test(cleaned)) return true;
  if (BARE_ALPHA_TICKER_RE.test(cleaned)) return true;
  return false;
}

/**
 * Sanitize a thesis preview across a primary string and ordered fallbacks.
 * Strips `[SOURCE: ...]` markers, paired/stray Markdown emphasis, and leading
 * list/heading syntax; collapses whitespace; and returns the first candidate
 * that is not a degenerate metadata stub (or `""` if none qualify).
 */
export function sanitizeThesisPreview(
  primary: string | null | undefined,
  ...fallbacks: Array<string | null | undefined>
): string {
  const candidates = [primary, ...fallbacks];
  for (const candidate of candidates) {
    const cleaned = cleanThesisCandidate(candidate);
    if (cleaned && !isDegenerateThesisStub(cleaned)) {
      return cleaned;
    }
  }
  return "";
}

export type SupplyChainRippleDirection = "positive" | "negative" | "neutral";

export interface SupplyChainRippleInput {
  ticker?: string | null;
  direction?: string | null;
  reason?: string | null;
  detail?: string | null;
}

export interface NormalizedSupplyChainRipple {
  ticker: string;
  direction: SupplyChainRippleDirection;
  reason: string;
}

function normalizeRippleDirection(
  direction: string | null | undefined,
): SupplyChainRippleDirection {
  const raw = (direction ?? "").trim();
  if (!raw) return "neutral";
  if (raw.includes("▲")) return "positive";
  if (raw.includes("▼")) return "negative";
  if (raw.includes("◆")) return "neutral";
  const lower = raw.toLowerCase();
  if (
    lower === "positive" ||
    lower === "up" ||
    lower === "bullish" ||
    lower === "tailwind" ||
    lower === "+"
  ) {
    return "positive";
  }
  if (
    lower === "negative" ||
    lower === "down" ||
    lower === "bearish" ||
    lower === "headwind" ||
    lower === "-"
  ) {
    return "negative";
  }
  return "neutral";
}

function trimUnbalancedTrailingCloseParens(text: string): string {
  let result = text.trim();
  const countChar = (str: string, ch: string) => {
    let count = 0;
    for (let i = 0; i < str.length; i += 1) {
      if (str[i] === ch) count += 1;
    }
    return count;
  };
  const openCount = countChar(result, "(");
  let closeCount = countChar(result, ")");
  while (closeCount > openCount) {
    if (result.endsWith(")")) {
      result = result.slice(0, -1).trimEnd();
      closeCount -= 1;
    } else if (/\)[.,;:!?。，；：！？]$/.test(result)) {
      result = `${result.slice(0, -2).trimEnd()}${result.slice(-1)}`;
      closeCount -= 1;
    } else {
      break;
    }
  }
  return result;
}

/**
 * Clean and normalize a supply-chain ripple entry so legacy persisted cards
 * never split multi-word entities (`SK` + `Hynix` -> `SK Hynix`), duplicate
 * directional arrows (`▼`), leak raw `[SOURCE: ...]` / markdown markup, or
 * keep stray leading slashes (`relies on /AMD`) / dangling unbalanced `)`.
 */
export function normalizeSupplyChainRipple(
  item: SupplyChainRippleInput,
): NormalizedSupplyChainRipple {
  let ticker = stripInlineMarkupAndSourceTags(item.ticker)
    .replace(/[▼▲◆]+/g, " ")
    .replace(/^[\s—–\-:·•|]+|[\s—–\-:·•|]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  const cleanedReason = stripInlineMarkupAndSourceTags(item.reason);
  const rawReason =
    cleanedReason.length > 0
      ? cleanedReason
      : stripInlineMarkupAndSourceTags(item.detail);

  let reason = rawReason.replace(/^[\s—–\-:·•|▼▲◆]+/, "").trim();

  if (ticker.toUpperCase() === "SK" && /^Hynix\b/i.test(reason)) {
    ticker = "SK Hynix";
    reason = reason.replace(/^Hynix\b[\s—–\-:·•|▼▲◆]*/i, "");
  } else if (ticker.toUpperCase() === "SK" && /^Telecom\b/i.test(reason)) {
    ticker = "SK Telecom";
    reason = reason.replace(/^Telecom\b[\s—–\-:·•|▼▲◆]*/i, "");
  }

  reason = reason
    .replace(/\s*[▼▲◆]+\s*/g, " ")
    .replace(/^[\s—–\-:·•|]+/, "")
    .replace(/(^|\s)\/(?=[A-Za-z]|\d{4}\.HK\b)/g, "$1")
    .replace(/\s+([.,;:!?。，；：！？])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  reason = trimUnbalancedTrailingCloseParens(reason);

  return {
    ticker,
    direction: normalizeRippleDirection(item.direction),
    reason,
  };
}
