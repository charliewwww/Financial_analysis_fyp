/**
 * Unit tests for terms dictionary / smart lookup (`src/lib/terms.ts`)
 * and shared date, clock, confidence, and score formatters (`src/lib/format.ts`).
 */

import { describe, expect, it } from "vitest";
import { TERMS, lookupTerm } from "@/lib/terms";
import {
  confidenceToTen,
  formatClock,
  formatDateTime,
  formatDay,
  formatScore,
} from "@/lib/format";

// ── terms.ts ─────────────────────────────────────────────────────────────────

describe("TERMS dictionary & lookupTerm", () => {
  it("enforces dictionary integrity across every entry (non-empty definition, valid kind/href, unique keys)", () => {
    const entries = Object.entries(TERMS);
    expect(entries.length).toBeGreaterThanOrEqual(60);

    const validKinds = new Set(["ticker", "concept", "product"]);
    const seenLower = new Set<string>();

    for (const [key, entry] of entries) {
      expect(key.trim()).toBe(key);
      expect(entry.definition.trim().length).toBeGreaterThan(10);
      expect(entry.definition.includes("\n")).toBe(false);
      expect(entry.definition.endsWith(".")).toBe(true);

      if (entry.kind !== undefined) {
        expect(validKinds.has(entry.kind)).toBe(true);
      }
      if (entry.href !== undefined) {
        expect(entry.href.startsWith("/")).toBe(true);
      }
      if (entry.kind === "ticker") {
        expect(entry.href).toBe("/tickers");
      }

      const lower = key.toLowerCase();
      expect(seenLower.has(lower)).toBe(false);
      seenLower.add(lower);
    }
  });

  it("preserves legacy US tickers, finance concepts, and product terms", () => {
    expect(lookupTerm("NVDA")).toEqual(TERMS.NVDA);
    expect(lookupTerm("TSM")?.kind).toBe("ticker");
    expect(lookupTerm("RKLB")?.href).toBe("/tickers");
    expect(lookupTerm("ANET")?.kind).toBe("ticker");
    expect(lookupTerm("BULLISH")?.kind).toBe("concept");
    expect(lookupTerm("second-order reasoning")?.kind).toBe("concept");
    expect(lookupTerm("Decision Desk")).toEqual({
      definition:
        "The page where you pick a stock and run a multi-analyst debate to get an evidence-gated recommendation.",
      kind: "product",
      href: "/tickers",
    });
    expect(lookupTerm("Track Record")?.href).toBe("/accuracy");
  });

  it("includes LLY and all 8 flagship HKEX bilingual tickers with ticker metadata", () => {
    const lly = lookupTerm("LLY");
    expect(lly?.kind).toBe("ticker");
    expect(lly?.href).toBe("/tickers");
    expect(lly?.definition).toContain("Eli Lilly");

    const hkexExpectations: Array<[string, string, string]> = [
      ["0700.HK", "騰訊", "100 sh/lot"],
      ["9988.HK", "阿里巴巴", "100 sh/lot"],
      ["1299.HK", "友邦保險", "200 sh/lot"],
      ["0005.HK", "滙豐控股", "400 sh/lot"],
      ["3690.HK", "美團", "100 sh/lot"],
      ["0981.HK", "中芯國際", "500 sh/lot"],
      ["1810.HK", "小米集團", "200 sh/lot"],
      ["3033.HK", "南方恒生科技", "ETF"],
    ];

    for (const [symbol, zhName, detail] of hkexExpectations) {
      const def = lookupTerm(symbol);
      expect(def).not.toBeNull();
      expect(def?.kind).toBe("ticker");
      expect(def?.href).toBe("/tickers");
      expect(def?.definition).toContain(zhName);
      expect(def?.definition).toContain(detail);
    }
  });

  it("includes all 6 institutional HKEX & risk-discipline concepts", () => {
    const concepts: Array<[string, string]> = [
      ["board lot", "0700.HK"],
      ["Rule 501", "spread table"],
      ["stamp duty", "0.10%"],
      ["R-multiple", "1R"],
      ["Anti-FOMO", "5-point"],
      ["PageIndex", "SEC or HKEX"],
    ];

    for (const [key, snippet] of concepts) {
      const def = lookupTerm(key);
      expect(def).not.toBeNull();
      expect(def?.kind).toBe("concept");
      expect(def?.href).toBeUndefined();
      expect(def?.definition).toContain(snippet);
    }
  });

  it("supports exact lookups for mixed-case keys", () => {
    expect(lookupTerm("Rule 501")).toBe(TERMS["Rule 501"]);
    expect(lookupTerm("Anti-FOMO")).toBe(TERMS["Anti-FOMO"]);
    expect(lookupTerm("PageIndex")).toBe(TERMS.PageIndex);
    expect(lookupTerm("0700.HK")).toBe(TERMS["0700.HK"]);
  });

  it("supports case-insensitive lookup across tickers, HKEX symbols, and concepts", () => {
    expect(lookupTerm("0700.hk")).toBe(TERMS["0700.HK"]);
    expect(lookupTerm("rule 501")).toBe(TERMS["Rule 501"]);
    expect(lookupTerm("bullish")).toBe(TERMS.BULLISH);
    expect(lookupTerm("anti-fomo")).toBe(TERMS["Anti-FOMO"]);
    expect(lookupTerm("PAGEINDEX")).toBe(TERMS.PageIndex);
    expect(lookupTerm("r-multiple")).toBe(TERMS["R-multiple"]);
    expect(lookupTerm("lly")).toBe(TERMS.LLY);
    expect(lookupTerm("decision desk")).toBe(TERMS["Decision Desk"]);
  });

  it("trims surrounding whitespace before resolving terms", () => {
    expect(lookupTerm("  BULLISH  ")).toBe(TERMS.BULLISH);
    expect(lookupTerm("  nvda  ")).toBe(TERMS.NVDA);
    expect(lookupTerm("\t0700.hk\n")).toBe(TERMS["0700.HK"]);
    expect(lookupTerm("   Rule 501   ")).toBe(TERMS["Rule 501"]);
  });

  it("is immune to Object.prototype key lookups (prototype-pollution safety)", () => {
    expect(lookupTerm("toString")).toBeNull();
    expect(lookupTerm("constructor")).toBeNull();
    expect(lookupTerm("__proto__")).toBeNull();
    expect(lookupTerm("valueOf")).toBeNull();
    expect(lookupTerm("hasOwnProperty")).toBeNull();
    expect(lookupTerm("TOSTRING")).toBeNull();
  });

  it("returns null for unknown, empty, or whitespace-only keys", () => {
    expect(lookupTerm("")).toBeNull();
    expect(lookupTerm("   ")).toBeNull();
    expect(lookupTerm("\t\n")).toBeNull();
    expect(lookupTerm("NOT_A_REAL_TERM")).toBeNull();
    expect(lookupTerm("9999.HK")).toBeNull();
  });
});

// ── format.ts ────────────────────────────────────────────────────────────────

describe("formatDateTime", () => {
  it("formats a valid ISO timestamp with month, day, and clock time", () => {
    const localIso = "2026-05-28T16:30:00";
    expect(formatDateTime(localIso)).toBe("May 28, 04:30 PM");

    const utcIso = "2026-05-28T16:30:00Z";
    const expected = new Date(utcIso).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    expect(formatDateTime(utcIso)).toBe(expected);
  });

  it("returns an em-dash placeholder for null, undefined, empty, or invalid inputs", () => {
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime(undefined)).toBe("—");
    expect(formatDateTime("")).toBe("—");
    expect(formatDateTime("not-a-date")).toBe("—");
  });
});

describe("formatDay", () => {
  it("formats a valid ISO date string with month, day, and year", () => {
    expect(formatDay("2026-05-28T16:30:00")).toBe("May 28, 2026");
  });

  it("returns an em-dash placeholder for null, undefined, empty, or invalid inputs", () => {
    expect(formatDay(null)).toBe("—");
    expect(formatDay(undefined)).toBe("—");
    expect(formatDay("")).toBe("—");
    expect(formatDay("invalid")).toBe("—");
  });
});

describe("formatClock", () => {
  it("formats valid ISO strings and finite epoch millisecond values including 0", () => {
    expect(formatClock("2026-05-28T16:30:00")).toBe("04:30 PM");

    const epochMs = new Date(2026, 4, 28, 9, 5, 0).getTime();
    expect(formatClock(epochMs)).toBe("09:05 AM");

    expect(formatClock(0)).toMatch(/^\d{2}:\d{2}\s+[AP]M$/);
  });

  it("returns an em-dash placeholder for null, undefined, invalid strings, and non-finite numbers", () => {
    expect(formatClock(null)).toBe("—");
    expect(formatClock(undefined)).toBe("—");
    expect(formatClock("")).toBe("—");
    expect(formatClock("not-a-timestamp")).toBe("—");
    expect(formatClock(Number.NaN)).toBe("—");
    expect(formatClock(Number.POSITIVE_INFINITY)).toBe("—");
    expect(formatClock(Number.NEGATIVE_INFINITY)).toBe("—");
    expect(formatClock(1e20)).toBe("—");
  });
});

describe("confidenceToTen", () => {
  it("scales 0..1 confidence values onto the 0..10 analyst scale", () => {
    expect(confidenceToTen(0)).toBe(0);
    expect(confidenceToTen(0.65)).toBe(6.5);
    expect(confidenceToTen(1)).toBe(10);
  });

  it("preserves confidence values already on the 0..10 scale", () => {
    expect(confidenceToTen(1.5)).toBe(1.5);
    expect(confidenceToTen(7.8)).toBe(7.8);
    expect(confidenceToTen(10)).toBe(10);
  });

  it("clamps negative values to 0 and values above 10 to 10", () => {
    expect(confidenceToTen(-0.25)).toBe(0);
    expect(confidenceToTen(-5)).toBe(0);
    expect(confidenceToTen(12.5)).toBe(10);
    expect(confidenceToTen(100)).toBe(10);
  });

  it("returns null for null, undefined, NaN, Infinity, and -Infinity", () => {
    expect(confidenceToTen(null)).toBeNull();
    expect(confidenceToTen(undefined)).toBeNull();
    expect(confidenceToTen(Number.NaN)).toBeNull();
    expect(confidenceToTen(Number.POSITIVE_INFINITY)).toBeNull();
    expect(confidenceToTen(Number.NEGATIVE_INFINITY)).toBeNull();
  });
});

describe("formatScore", () => {
  it("strips floating-point noise and trailing .0 decimals", () => {
    expect(formatScore(7.800000000001)).toBe("7.8");
    expect(formatScore(8)).toBe("8");
    expect(formatScore(0)).toBe("0");
    expect(formatScore(9.96)).toBe("10");
  });

  it("rounds finite decimals to at most one decimal place and normalizes -0", () => {
    expect(formatScore(6.24)).toBe("6.2");
    expect(formatScore(-3.46)).toBe("-3.5");
    expect(formatScore(-0.04)).toBe("0");
  });

  it("returns an em-dash placeholder for null, undefined, NaN, Infinity, and -Infinity", () => {
    expect(formatScore(null)).toBe("—");
    expect(formatScore(undefined)).toBe("—");
    expect(formatScore(Number.NaN)).toBe("—");
    expect(formatScore(Number.POSITIVE_INFINITY)).toBe("—");
    expect(formatScore(Number.NEGATIVE_INFINITY)).toBe("—");
  });
});
