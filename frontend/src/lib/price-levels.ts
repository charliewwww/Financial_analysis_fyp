import type { Signal, SignalCard } from "@/types/api";

type SnapshotRow = Record<string, unknown>;

type SignalCardWithSnapshotAliases = SignalCard & {
  prices_snapshot?: SnapshotRow[];
  technicals_snapshot?: SnapshotRow[];
};

export interface ExtractedPriceLevels {
  currency: "USD" | "HKD";
  spotPrice: number | null;
  sma20: number | null;
  sma50: number | null;
  supportPrice: number | null;
  resistancePrice: number | null;
  invalidationPrice: number | null;
  week52Low: number | null;
  week52High: number | null;
}

const SPOT_PRICE_RE =
  /(?:spot|current)\s+price\s*[:=]?\s*(?:(?:at|of|is|near)\s+)?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])/i;

const SMA20_AFTER_RE =
  /(?:20[-\s]?(?:day\s+|d\s+)?(?:SMA|MA|moving\s+average)|SMA\s*-?20)\s*(?:\(|[:=]\s*|(?:at|of|is|near)\s+)?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])/i;

const SMA20_BEFORE_RE =
  /(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\s+(?:20[-\s]?(?:day\s+|d\s+)?(?:SMA|MA|moving\s+average)|SMA\s*-?20)\b/i;

const SMA50_AFTER_RE =
  /(?:50-?(?:day\s+)?SMA|SMA\s*-?50)\s*(?:\(|[:=]\s*|(?:at|of|is|near)\s+)?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])/i;

const SMA50_BEFORE_RE =
  /(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\s+(?:50-?(?:day\s+)?SMA|SMA\s*-?50)\b/i;

const SINGLE_PRICE_SCAN_RE =
  /(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])/gi;

const INVALIDATION_BELOW_RE =
  /(?:\bbelow|\bunder|\bbreak(?:s|ing)?\s+below|\bdrop(?:s|ping)?\s+below|\bclose(?:s|d)?\s+below|\bloss\s+of|\blos(?:e|es|ing)\s+support\s+(?:at|near))\s+(?:(?!above\b|over\b)[\w-]+\s+){0,3}\(?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\)?/i;

const INVALIDATION_ABOVE_RE =
  /(?:\babove|\bover|\bbreakout\s+above|\breclaim(?:s|ing)?(?:\s+of)?|\bmove(?:s|ing)?\s+above|\bclose(?:s|d)?\s+above|\brall(?:y|ies|ying)\s+above|\bsurge(?:s|ing)?\s+above)\s+(?:(?!below\b|under\b)[\w-]+\s+){0,3}\(?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\)?/i;

const SUPPORT_TEXT_RE =
  /(?:(?:\bsupport\s+(?:at|near|around|level(?:\s+of)?)\s+|\bbreakdown\s+below\s+|\bbreak(?:s|ing)?\s+below\s+|\bclose(?:s|d)?\s+below\s+|\bloss\s+of\s+|\bbelow\s+|\bunder\s+)(?:(?!above\b|over\b)[\w-]+\s+){0,3}\(?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\)?|(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\s+support\b)/gi;

const RESISTANCE_TEXT_RE =
  /(?:(?:\bresistance\s+(?:at|near|around|level(?:\s+of)?)\s+|\bbreakout\s+above\s+|\breclaim(?:s|ing)?(?:\s+of)?\s+|\bclose(?:s|d)?\s+above\s+|\bmove(?:s|ing)?\s+above\s+|\brall(?:y|ies|ying)\s+above\s+|\bsurge(?:s|ing)?\s+above\s+|\babove\s+|\bover\s+)(?:(?!below\b|under\b)[\w-]+\s+){0,3}\(?(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\)?|(?:HK|US)?\$([\d,]+(?:\.\d+)?)(?!(?:\s*(?:billion|million|trillion|bn|mn)\b)|[KMBTkmbt])\s+resistance\b)/gi;

const SMA_PHRASE_RE =
  /(?:20|50|200)[-\s]?(?:day|d)?\s*(?:SMA|MA|moving\s+average)|SMA\s*-?(?:20|50|200)\b/i;

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parsePositiveNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replaceAll(",", "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function findMatchingSnapshotRow(
  rows: SnapshotRow[],
  targetTicker: string,
): SnapshotRow | null {
  for (const row of rows) {
    const rowTicker = (asText(row.ticker) || asText(row.symbol)).toUpperCase();
    if (rowTicker && rowTicker === targetTicker) {
      return row;
    }
  }
  if (rows.length === 1) {
    const row = rows[0];
    if (!asText(row.ticker) && !asText(row.symbol)) {
      return row;
    }
  }
  return null;
}

function stripInlineCitations(rawText: string | null | undefined): string {
  return asText(rawText)
    .replace(/\[SOURCE:\s*[^\]]+\]/gi, "")
    .replace(/\[\d+\]/g, "")
    .trim();
}

function parseSma20FromText(text: string): number | null {
  if (!text) return null;
  const afterMatch = text.match(SMA20_AFTER_RE);
  if (afterMatch) {
    const n = parsePositiveNumber(afterMatch[1]);
    if (n != null) return n;
  }
  const beforeMatch = text.match(SMA20_BEFORE_RE);
  if (beforeMatch) {
    const n = parsePositiveNumber(beforeMatch[1]);
    if (n != null) return n;
  }
  return null;
}

function parseSma50FromText(text: string): number | null {
  if (!text) return null;
  const afterMatch = text.match(SMA50_AFTER_RE);
  if (afterMatch) {
    const n = parsePositiveNumber(afterMatch[1]);
    if (n != null) return n;
  }
  const beforeMatch = text.match(SMA50_BEFORE_RE);
  if (beforeMatch) {
    const n = parsePositiveNumber(beforeMatch[1]);
    if (n != null) return n;
  }
  return null;
}

function extractSupportFromText(
  rawText: string | null | undefined,
  spotPrice: number,
): number | null {
  const text = stripInlineCitations(rawText);
  if (!text) return null;

  for (const match of text.matchAll(SUPPORT_TEXT_RE)) {
    if (SMA_PHRASE_RE.test(match[0])) continue;
    const candidate = parsePositiveNumber(match[1] ?? match[2]);
    if (
      candidate != null &&
      candidate < spotPrice &&
      Math.abs(candidate - spotPrice) / spotPrice <= 0.35
    ) {
      return candidate;
    }
  }
  return null;
}

function extractResistanceFromText(
  rawText: string | null | undefined,
  spotPrice: number,
): number | null {
  const text = stripInlineCitations(rawText);
  if (!text) return null;

  for (const match of text.matchAll(RESISTANCE_TEXT_RE)) {
    if (SMA_PHRASE_RE.test(match[0])) continue;
    const candidate = parsePositiveNumber(match[1] ?? match[2]);
    if (
      candidate != null &&
      candidate > spotPrice &&
      Math.abs(candidate - spotPrice) / spotPrice <= 0.35
    ) {
      return candidate;
    }
  }
  return null;
}

function extractInvalidationFromText(
  rawText: string | null | undefined,
  signal: Signal,
  spotPrice: number,
): number | null {
  const text = stripInlineCitations(rawText);
  if (!text) return null;

  // Only plot when an explicit single price trigger is named (avoid dual-sided ranges).
  const distinctPrices = new Set<number>();
  for (const match of text.matchAll(SINGLE_PRICE_SCAN_RE)) {
    const n = parsePositiveNumber(match[1]);
    if (n != null) distinctPrices.add(n);
  }
  if (distinctPrices.size !== 1) return null;

  const belowMatch = text.match(INVALIDATION_BELOW_RE);
  const aboveMatch = text.match(INVALIDATION_ABOVE_RE);
  if (belowMatch && aboveMatch) return null;

  const direction: "below" | "above" | null = belowMatch
    ? "below"
    : aboveMatch
      ? "above"
      : null;
  const candidate = parsePositiveNumber(belowMatch?.[1] ?? aboveMatch?.[1]);
  if (!direction || candidate == null) return null;

  // Reject unrelated figures further than ±35% from spot.
  if (Math.abs(candidate - spotPrice) / spotPrice > 0.35) return null;

  // Validate directionally against the card's stance.
  if (signal === "BULLISH") {
    return direction === "below" && candidate < spotPrice ? candidate : null;
  }
  if (signal === "BEARISH") {
    return direction === "above" && candidate > spotPrice ? candidate : null;
  }
  return (direction === "below" && candidate < spotPrice) ||
    (direction === "above" && candidate > spotPrice)
    ? candidate
    : null;
}

/**
 * Pure helper extracting real numeric price levels from a SignalCard's snapshots,
 * numerical claims, and explicit invalidation text without inventing numbers.
 */
export function extractPriceLevels(
  card: SignalCard | null | undefined,
): ExtractedPriceLevels {
  if (!card) {
    return {
      currency: "USD",
      spotPrice: null,
      sma20: null,
      sma50: null,
      supportPrice: null,
      resistancePrice: null,
      invalidationPrice: null,
      week52Low: null,
      week52High: null,
    };
  }

  const targetTicker = asText(card.ticker).toUpperCase();
  const extended = card as SignalCardWithSnapshotAliases;
  const priceRows = card.price_snapshot?.length
    ? card.price_snapshot
    : (extended.prices_snapshot ?? []);
  const technicalRows = card.technical_snapshot?.length
    ? card.technical_snapshot
    : (extended.technicals_snapshot ?? []);

  const priceRow = findMatchingSnapshotRow(priceRows, targetTicker);
  const techRow = findMatchingSnapshotRow(technicalRows, targetTicker);

  const rawCurrency = asText(priceRow?.currency).toUpperCase();
  const currency: "USD" | "HKD" =
    rawCurrency === "HKD" || targetTicker.endsWith(".HK") ? "HKD" : "USD";

  // Prioritize numerical claims explicitly mentioning this card's ticker.
  const orderedClaims = [...(card.numerical_claims ?? [])].sort((a, b) => {
    const aHas = targetTicker && asText(a.claim).toUpperCase().includes(targetTicker) ? 1 : 0;
    const bHas = targetTicker && asText(b.claim).toUpperCase().includes(targetTicker) ? 1 : 0;
    return bHas - aHas;
  });

  // 1. Spot price: price snapshot -> technical snapshot -> numerical claims.
  let spotPrice =
    parsePositiveNumber(priceRow?.price) ??
    parsePositiveNumber(priceRow?.current_price) ??
    parsePositiveNumber(techRow?.current_price) ??
    parsePositiveNumber(techRow?.price);

  if (spotPrice == null) {
    for (const item of orderedClaims) {
      const claim = asText(item.claim);
      if (!claim) continue;
      const match = claim.match(SPOT_PRICE_RE);
      const parsed = match ? parsePositiveNumber(match[1]) : null;
      if (parsed != null) {
        spotPrice = parsed;
        break;
      }
    }
  }

  // 2. 20-day SMA: technical snapshot -> numerical claims -> risk / horizon / prose text.
  let sma20 =
    parsePositiveNumber(techRow?.sma_20) ??
    parsePositiveNumber(techRow?.sma20);
  if (sma20 == null) {
    const sma20Candidates = [
      ...orderedClaims.map((item) => item.claim),
      card.key_risk,
      card.horizons?.short?.invalidated_if,
      card.horizons?.short?.why,
      card.one_line,
      card.analysis_text,
    ];
    for (const rawText of sma20Candidates) {
      if (!rawText) continue;
      const parsed = parseSma20FromText(rawText);
      if (
        parsed != null &&
        (spotPrice == null || Math.abs(parsed - spotPrice) / spotPrice <= 0.5)
      ) {
        sma20 = parsed;
        break;
      }
    }
  }

  // 3. 50-day SMA: technical snapshot -> numerical claims -> key_risk.
  let sma50 =
    parsePositiveNumber(techRow?.sma_50) ??
    parsePositiveNumber(techRow?.sma50);
  if (sma50 == null) {
    for (const item of orderedClaims) {
      const claim = asText(item.claim);
      if (!claim) continue;
      const parsed = parseSma50FromText(claim);
      if (
        parsed != null &&
        (spotPrice == null || Math.abs(parsed - spotPrice) / spotPrice <= 0.5)
      ) {
        sma50 = parsed;
        break;
      }
    }
  }
  if (sma50 == null && card.key_risk) {
    const parsed = parseSma50FromText(card.key_risk);
    if (
      parsed != null &&
      (spotPrice == null || Math.abs(parsed - spotPrice) / spotPrice <= 0.5)
    ) {
      sma50 = parsed;
    }
  }

  // 4. Directional invalidation trigger validated against spot (±35%).
  let invalidationPrice: number | null = null;
  if (spotPrice != null) {
    invalidationPrice =
      extractInvalidationFromText(card.key_risk, card.signal, spotPrice) ??
      extractInvalidationFromText(
        card.horizons?.short?.invalidated_if,
        card.signal,
        spotPrice,
      );
  }

  // 5. Support & resistance: technical snapshot first, with regex fallback on
  // key_risk / short-horizon invalidation (capturing bearish upside triggers
  // like "above $1,260" and neutral range boundaries).
  let supportPrice =
    parsePositiveNumber(techRow?.support_level) ??
    parsePositiveNumber(techRow?.support);
  let resistancePrice =
    parsePositiveNumber(techRow?.resistance_level) ??
    parsePositiveNumber(techRow?.resistance);

  if (spotPrice != null) {
    if (supportPrice == null) {
      supportPrice =
        extractSupportFromText(card.key_risk, spotPrice) ??
        extractSupportFromText(card.horizons?.short?.invalidated_if, spotPrice);
    }
    if (resistancePrice == null) {
      resistancePrice =
        extractResistanceFromText(card.key_risk, spotPrice) ??
        extractResistanceFromText(
          card.horizons?.short?.invalidated_if,
          spotPrice,
        );
    }
  }

  // 6. Optional 52-week range context from technical/price snapshots.
  const week52Low =
    parsePositiveNumber(techRow?.["52w_low"]) ??
    parsePositiveNumber(techRow?.week_52_low) ??
    parsePositiveNumber(priceRow?.week_52_low) ??
    parsePositiveNumber(priceRow?.["52w_low"]);
  const week52High =
    parsePositiveNumber(techRow?.["52w_high"]) ??
    parsePositiveNumber(techRow?.week_52_high) ??
    parsePositiveNumber(priceRow?.week_52_high) ??
    parsePositiveNumber(priceRow?.["52w_high"]);

  return {
    currency,
    spotPrice,
    sma20,
    sma50,
    supportPrice,
    resistancePrice,
    invalidationPrice,
    week52Low,
    week52High,
  };
}

/**
 * Returns true when the extracted price levels contain a valid spot price and
 * at least one reference level (or valid 52-week range) for PriceLevelRuler.
 */
export function hasRenderablePriceLevels(
  levels: ExtractedPriceLevels | null | undefined,
): boolean {
  if (!levels || levels.spotPrice == null || !Number.isFinite(levels.spotPrice) || levels.spotPrice <= 0) {
    return false;
  }
  return Boolean(
    levels.sma20 != null ||
      levels.sma50 != null ||
      levels.invalidationPrice != null ||
      levels.supportPrice != null ||
      levels.resistancePrice != null ||
      (levels.week52Low != null &&
        levels.week52High != null &&
        levels.week52High > levels.week52Low),
  );
}
