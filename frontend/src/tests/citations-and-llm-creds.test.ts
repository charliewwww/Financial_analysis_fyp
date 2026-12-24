import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCitationResolver,
  buildInteractiveCitationHref,
  linkifyCitations,
  normalizeSupplyChainRipple,
  parseInteractiveCitationHref,
  resolveCitationEntry,
  stripCitationTags,
  stripInlineMarkupAndSourceTags,
  type CitationEntry,
} from "@/lib/citations";
import {
  clearLlmCreds,
  EMPTY_LLM_CREDS,
  LLM_CREDS_STORAGE_KEY,
  readLlmCreds,
  withLlmCreds,
  writeLlmCreds,
} from "@/lib/llm-creds";

const SAMPLE_ENTRIES: CitationEntry[] = [
  {
    id: "sec-nvda-10q",
    title: "NVIDIA Form 10-Q Q2 FY2026",
    url: "https://www.sec.gov/edgar/nvda-10q",
    source: "SEC EDGAR",
    domain: "sec.gov",
    section_path: "Item 2 / Data Center / p.14",
    verified: true,
  },
  {
    title: "Reuters Supply Chain Check",
    link: "https://www.reuters.com/technology/cowos-packaging",
    source: "Reuters",
    domain: "reuters.com",
    section_path: "Foundry Capacity",
  },
  {
    id: "hkex-0700-interim",
    title: "騰訊控股 2026年中期業績公告",
    url: "https://www.hkexnews.hk/listedco/0700-interim.pdf",
    source: "HKEXnews",
    domain: "hkexnews.hk",
    section_path: "財務摘要 / 雲業務",
    verified: false,
  },
];

describe("citations provenance helpers", () => {
  describe("resolveCitationEntry", () => {
    it("resolves 1-based numeric markers [1], 1, S2, s2, and [S2] with url/link and fallback sourceId", () => {
      expect(resolveCitationEntry("[1]", SAMPLE_ENTRIES)).toEqual({
        label: "[1]",
        sourceId: "sec-nvda-10q",
        url: "https://www.sec.gov/edgar/nvda-10q",
        verified: true,
      });

      expect(resolveCitationEntry("1", SAMPLE_ENTRIES)).toEqual({
        label: "1",
        sourceId: "sec-nvda-10q",
        url: "https://www.sec.gov/edgar/nvda-10q",
        verified: true,
      });

      expect(resolveCitationEntry("S2", SAMPLE_ENTRIES)).toEqual({
        label: "S2",
        sourceId: "src-1",
        url: "https://www.reuters.com/technology/cowos-packaging",
        verified: true,
      });

      expect(resolveCitationEntry("[s2]", SAMPLE_ENTRIES)).toEqual({
        label: "[s2]",
        sourceId: "src-1",
        url: "https://www.reuters.com/technology/cowos-packaging",
        verified: true,
      });
    });

    it("returns unresolved for out-of-bounds numeric indices without false-positive substring matches", () => {
      // "10" must NOT falsely match "10-Q" inside entry title when out of bounds
      expect(resolveCitationEntry("10", SAMPLE_ENTRIES)).toEqual({
        label: "10",
        sourceId: null,
        url: null,
        verified: false,
      });
      expect(resolveCitationEntry("0", SAMPLE_ENTRIES)).toEqual({
        label: "0",
        sourceId: null,
        url: null,
        verified: false,
      });
      expect(resolveCitationEntry("[99]", SAMPLE_ENTRIES)).toEqual({
        label: "[99]",
        sourceId: null,
        url: null,
        verified: false,
      });
      expect(resolveCitationEntry("S9", SAMPLE_ENTRIES)).toEqual({
        label: "S9",
        sourceId: null,
        url: null,
        verified: false,
      });

      // Exact explicit id match (e.g. filtered list retaining id: "S9") still resolves
      expect(
        resolveCitationEntry("S9", [
          { id: "S9", title: "Pinned Filing", url: "https://example.com/s9" },
        ]),
      ).toEqual({
        label: "S9",
        sourceId: "S9",
        url: "https://example.com/s9",
        verified: true,
      });
    });

    it("matches entries by exact or substring match on id, title, source, domain, and section_path", () => {
      expect(resolveCitationEntry("sec-nvda-10q", SAMPLE_ENTRIES).sourceId).toBe("sec-nvda-10q");
      expect(resolveCitationEntry("  Supply   Chain  Check ", SAMPLE_ENTRIES).sourceId).toBe(
        "src-1",
      );
      expect(resolveCitationEntry("Reuters", SAMPLE_ENTRIES).url).toBe(
        "https://www.reuters.com/technology/cowos-packaging",
      );
      expect(resolveCitationEntry("hkexnews.hk", SAMPLE_ENTRIES).sourceId).toBe(
        "hkex-0700-interim",
      );
      expect(resolveCitationEntry("Data Center / p.14", SAMPLE_ENTRIES).sourceId).toBe(
        "sec-nvda-10q",
      );
    });

    it("resolves compound English labels via token-overlap fallback and rejects weak overlap", () => {
      const matched = resolveCitationEntry("SEC NVDA 10-Q · p.14", SAMPLE_ENTRIES);
      expect(matched).toEqual({
        label: "SEC NVDA 10-Q · p.14",
        sourceId: "sec-nvda-10q",
        url: "https://www.sec.gov/edgar/nvda-10q",
        verified: true,
      });

      // Only 1 of 4 tokens ("sec") hits -> 0.25 < 0.4 threshold -> unresolved
      const weak = resolveCitationEntry("SEC Unrelated Biotech Pipeline", SAMPLE_ENTRIES);
      expect(weak).toEqual({
        label: "SEC Unrelated Biotech Pipeline",
        sourceId: null,
        url: null,
        verified: false,
      });
    });

    it("resolves bilingual Chinese compound labels via token-overlap fallback", () => {
      const matched = resolveCitationEntry("騰訊 業績 公告", SAMPLE_ENTRIES);
      expect(matched).toEqual({
        label: "騰訊 業績 公告",
        sourceId: "hkex-0700-interim",
        url: "https://www.hkexnews.hk/listedco/0700-interim.pdf",
        verified: false,
      });

      const unrelated = resolveCitationEntry("阿里巴巴 季度 指引", SAMPLE_ENTRIES);
      expect(unrelated).toEqual({
        label: "阿里巴巴 季度 指引",
        sourceId: null,
        url: null,
        verified: false,
      });
    });

    it("propagates verified: false explicitly and defaults omitted verified to true", () => {
      const unverifiedByIndex = resolveCitationEntry("3", SAMPLE_ENTRIES);
      expect(unverifiedByIndex.sourceId).toBe("hkex-0700-interim");
      expect(unverifiedByIndex.verified).toBe(false);

      const defaultVerified = resolveCitationEntry("2", SAMPLE_ENTRIES);
      expect(defaultVerified.verified).toBe(true);
    });

    it("returns unresolved match for empty entries or blank labels", () => {
      expect(resolveCitationEntry("SEC EDGAR", [])).toEqual({
        label: "SEC EDGAR",
        sourceId: null,
        url: null,
        verified: false,
      });
      expect(resolveCitationEntry("   ", SAMPLE_ENTRIES)).toEqual({
        label: "",
        sourceId: null,
        url: null,
        verified: false,
      });
    });
  });

  describe("buildCitationResolver", () => {
    it("returns matched url or link fallback and defaults to #source-pack when unresolved", () => {
      const entries: CitationEntry[] = [
        { id: "a", title: "Primary Filing", url: "https://sec.gov/a" },
        { id: "b", title: "Link-Only Brief", url: "   ", link: "https://reuters.com/b" },
        { id: "c", title: "No-URL Memo" },
      ];
      const resolve = buildCitationResolver(entries);

      expect(resolve("Primary Filing")).toBe("https://sec.gov/a");
      expect(resolve("Link-Only Brief")).toBe("https://reuters.com/b");
      expect(resolve("No-URL Memo")).toBe("#source-pack");
      expect(resolve("Unknown Source")).toBe("#source-pack");
    });

    it("uses a custom fallback anchor when unresolved or when entry has no URL", () => {
      const resolve = buildCitationResolver(
        [{ id: "memo-1", title: "Internal Note" }],
        "#evidence-pack",
      );

      expect(resolve("Internal Note")).toBe("#evidence-pack");
      expect(resolve("Missing Reference")).toBe("#evidence-pack");
    });
  });

  describe("buildInteractiveCitationHref & parseInteractiveCitationHref", () => {
    it("round-trips English, punctuation, and CJK labels while collapsing whitespace", () => {
      const englishHref = buildInteractiveCitationHref("  SEC   NVDA  10-Q · p.14  ");
      expect(englishHref).toBe("#cite:SEC%20NVDA%2010-Q%20%C2%B7%20p.14");
      expect(parseInteractiveCitationHref(englishHref)).toBe("SEC NVDA 10-Q · p.14");

      const cjkHref = buildInteractiveCitationHref("  騰訊\t業績\n公告 ");
      expect(cjkHref.startsWith("#cite:")).toBe(true);
      expect(parseInteractiveCitationHref(cjkHref)).toBe("騰訊 業績 公告");
    });

    it("returns null for hrefs that do not start with #cite:", () => {
      expect(parseInteractiveCitationHref("https://sec.gov/10q")).toBeNull();
      expect(parseInteractiveCitationHref("#source-pack")).toBeNull();
      expect(parseInteractiveCitationHref("cite:1")).toBeNull();
      expect(parseInteractiveCitationHref("")).toBeNull();
    });

    it("falls back safely to the raw payload on malformed percent-encoding", () => {
      expect(parseInteractiveCitationHref("#cite:%E0%A4%A")).toBe("%E0%A4%A");
      expect(parseInteractiveCitationHref("#cite:100%raw")).toBe("100%raw");
    });
  });

  describe("linkifyCitations", () => {
    it("converts [SOURCE: ...] markers case-insensitively and preserves empty strings", () => {
      expect(linkifyCitations("", buildInteractiveCitationHref)).toBe("");

      const output = linkifyCitations(
        "Gross margin hit 75% [SOURCE:  SEC   10-Q ] with steady orders [source: Reuters].",
        buildInteractiveCitationHref,
      );
      expect(output).toBe(
        "Gross margin hit 75% [↗ SEC 10-Q](#cite:SEC%2010-Q) with steady orders [↗ Reuters](#cite:Reuters).",
      );
    });

    it("leaves standalone [1] untouched unless includeNumeric is true", () => {
      const input = "Demand accelerated [1] alongside wafer expansion [12].";

      expect(linkifyCitations(input, buildInteractiveCitationHref)).toBe(input);
      expect(
        linkifyCitations(input, buildInteractiveCitationHref, { includeNumeric: false }),
      ).toBe(input);

      expect(
        linkifyCitations(input, buildInteractiveCitationHref, { includeNumeric: true }),
      ).toBe(
        "Demand accelerated [↗ [1]](#cite:1) alongside wafer expansion [↗ [12]](#cite:12).",
      );
    });

    it("never breaks existing Markdown [1](https://...) links or nested brackets when includeNumeric is true", () => {
      const input =
        "Compare [1](https://sec.gov/10q) and [2](https://reuters.com/nvda) with inline [3], ref [note][4], and wiki [[5]].";
      const output = linkifyCitations(input, buildInteractiveCitationHref, {
        includeNumeric: true,
      });

      expect(output).toContain("[1](https://sec.gov/10q)");
      expect(output).toContain("[2](https://reuters.com/nvda)");
      expect(output).toContain("[↗ [3]](#cite:3)");
      expect(output).toContain("[note][4]");
      expect(output).toContain("[[5]]");
    });
  });

  describe("stripCitationTags & stripInlineMarkupAndSourceTags", () => {
    it("strips [SOURCE: ...] tags and fixes orphaned spaces before English and CJK punctuation", () => {
      expect(stripCitationTags(null)).toBe("");
      expect(stripCitationTags(undefined)).toBe("");
      expect(
        stripCitationTags(
          "AI capex rose 18% [SOURCE: SEC 10-Q] , while cloud margins held [source: Reuters] .",
        ),
      ).toBe("AI capex rose 18%, while cloud margins held.");
      expect(stripCitationTags("騰訊雲端收入回升 [SOURCE: HKEX] 。")).toBe(
        "騰訊雲端收入回升。",
      );
    });

    it("strips truncated trailing [SOURCE: ... tags and unwraps bold/italic while preserving snake_case", () => {
      const raw =
        "**Blackwell** and __CoWoS__ ramp drove *strong* _steady_ gross_margin_pct expansion [SOURCE: SEC 10-Q p.14";
      expect(stripInlineMarkupAndSourceTags(raw)).toBe(
        "Blackwell and CoWoS ramp drove strong steady gross_margin_pct expansion",
      );
    });

    it("cleans leading bullets, stray asterisks, empty parens, and English/CJK punctuation spacing", () => {
      const raw =
        "• **Cloud growth** accelerated ([SOURCE: TIKR]) , 騰訊 業績 穩健 。\n* Stray ** token *";
      expect(stripInlineMarkupAndSourceTags(raw)).toBe(
        "Cloud growth accelerated, 騰訊 業績 穩健。\nStray token",
      );
    });

    it("returns empty string for nullish, whitespace, or parenthesized tag-only input", () => {
      expect(stripInlineMarkupAndSourceTags(null)).toBe("");
      expect(stripInlineMarkupAndSourceTags(undefined)).toBe("");
      expect(stripInlineMarkupAndSourceTags("   ")).toBe("");
      expect(stripInlineMarkupAndSourceTags("([SOURCE: Reuters])")).toBe("");
    });
  });

  describe("normalizeSupplyChainRipple", () => {
    it("merges split SK + Hynix and SK + Telecom entities and cleans markup/delimiters", () => {
      expect(
        normalizeSupplyChainRipple({
          ticker: " **SK** — ",
          direction: "▼",
          reason: "Hynix — ▼ HBM3E supply tightness [SOURCE: TIKR]",
        }),
      ).toEqual({
        ticker: "SK Hynix",
        direction: "negative",
        reason: "HBM3E supply tightness",
      });

      expect(
        normalizeSupplyChainRipple({
          ticker: "sk",
          direction: "bullish",
          reason: "Telecom: ▲ Sovereign AI cluster buildout",
        }),
      ).toEqual({
        ticker: "SK Telecom",
        direction: "positive",
        reason: "Sovereign AI cluster buildout",
      });
    });

    it("normalizes arrow glyphs and textual sentiment aliases into positive, negative, and neutral", () => {
      for (const dir of ["▲", "▲ Up", "bullish", "BULLISH", "tailwind", "positive", "up", "+"]) {
        expect(normalizeSupplyChainRipple({ ticker: "TSM", direction: dir, reason: "ok" }).direction).toBe(
          "positive",
        );
      }

      for (const dir of ["▼", "▼ Down", "headwind", "BEARISH", "negative", "down", "-"]) {
        expect(normalizeSupplyChainRipple({ ticker: "INTC", direction: dir, reason: "ok" }).direction).toBe(
          "negative",
        );
      }

      for (const dir of ["◆", "neutral", "mixed", "", null, undefined]) {
        expect(normalizeSupplyChainRipple({ ticker: "AVGO", direction: dir, reason: "ok" }).direction).toBe(
          "neutral",
        );
      }
    });

    it("strips stray leading slashes on tickers while preserving P/E, pairs, and URLs", () => {
      expect(
        normalizeSupplyChainRipple({
          ticker: "MSFT",
          direction: "neutral",
          reason:
            "relies on /AMD and /0700.HK exposure at 24x P/E via Tencent/Alibaba per https://sec.gov/edgar",
        }),
      ).toEqual({
        ticker: "MSFT",
        direction: "neutral",
        reason:
          "relies on AMD and 0700.HK exposure at 24x P/E via Tencent/Alibaba per https://sec.gov/edgar",
      });
    });

    it("trims unbalanced trailing close parentheses including before English and CJK punctuation", () => {
      expect(
        normalizeSupplyChainRipple({
          ticker: "NVDA",
          direction: "positive",
          reason: "Foundry partner (TSMC)) supports ramp.",
        }).reason,
      ).toBe("Foundry partner (TSMC)) supports ramp.");

      expect(
        normalizeSupplyChainRipple({
          ticker: "NVDA",
          direction: "positive",
          reason: "Co-packaging at foundry partner (TSMC))).",
        }).reason,
      ).toBe("Co-packaging at foundry partner (TSMC).");

      expect(
        normalizeSupplyChainRipple({
          ticker: "0700.HK",
          direction: "positive",
          reason: "雲端晶片供應穩定 (台積電))。",
        }).reason,
      ).toBe("雲端晶片供應穩定 (台積電)。");
    });

    it("falls back to detail when reason is missing, blank, or tag-only", () => {
      expect(
        normalizeSupplyChainRipple({
          ticker: "MU",
          direction: "positive",
          reason: "   ",
          detail: "▲ **HBM** allocation fully booked [SOURCE: Earnings Call]",
        }),
      ).toEqual({
        ticker: "MU",
        direction: "positive",
        reason: "HBM allocation fully booked",
      });

      expect(
        normalizeSupplyChainRipple({
          ticker: "ASML",
          direction: "neutral",
          reason: "[SOURCE: Reuters]",
          detail: "EUV backlog steady into FY2027)",
        }),
      ).toEqual({
        ticker: "ASML",
        direction: "neutral",
        reason: "EUV backlog steady into FY2027",
      });
    });
  });
});

describe("BYO LLM credentials helpers", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("returns empty defaults and recovers safely from malformed, null, primitive, array, or partial JSON", () => {
    expect(readLlmCreds()).toEqual(EMPTY_LLM_CREDS);

    for (const corrupt of ["{not-json", "null", "123", '"plain-string"', "true", '["a","b"]']) {
      window.localStorage.setItem(LLM_CREDS_STORAGE_KEY, corrupt);
      expect(readLlmCreds()).toEqual(EMPTY_LLM_CREDS);
    }

    window.localStorage.setItem(
      LLM_CREDS_STORAGE_KEY,
      JSON.stringify({ apiKey: 12345, baseUrl: null, model: "  gpt-4o-mini  " }),
    );
    expect(readLlmCreds()).toEqual({
      apiKey: "",
      baseUrl: "",
      model: "gpt-4o-mini",
    });
  });

  it("writeLlmCreds trims whitespace on persist and removes storage key when all 3 fields are blank", () => {
    writeLlmCreds({
      apiKey: "  sk-test-token-123  ",
      baseUrl: "  https://openrouter.ai/api/v1  ",
      model: "  google/gemini-2.5-flash  ",
    });

    expect(window.localStorage.getItem(LLM_CREDS_STORAGE_KEY)).toBe(
      JSON.stringify({
        apiKey: "sk-test-token-123",
        baseUrl: "https://openrouter.ai/api/v1",
        model: "google/gemini-2.5-flash",
      }),
    );
    expect(readLlmCreds()).toEqual({
      apiKey: "sk-test-token-123",
      baseUrl: "https://openrouter.ai/api/v1",
      model: "google/gemini-2.5-flash",
    });

    writeLlmCreds({ apiKey: "   ", baseUrl: "\t", model: "\n " });
    expect(window.localStorage.getItem(LLM_CREDS_STORAGE_KEY)).toBeNull();
    expect(readLlmCreds()).toEqual(EMPTY_LLM_CREDS);
  });

  it("clearLlmCreds deletes the persisted storage key", () => {
    writeLlmCreds({
      apiKey: "sk-live-temp",
      baseUrl: "",
      model: "gpt-4.1-mini",
    });
    expect(window.localStorage.getItem(LLM_CREDS_STORAGE_KEY)).not.toBeNull();

    clearLlmCreds();
    expect(window.localStorage.getItem(LLM_CREDS_STORAGE_KEY)).toBeNull();
    expect(readLlmCreds()).toEqual(EMPTY_LLM_CREDS);
  });

  it("withLlmCreds merges only non-empty api_key, base_url, and model fields without mutating input", () => {
    writeLlmCreds({
      apiKey: "sk-custom-777",
      baseUrl: "",
      model: "anthropic/claude-sonnet-4",
    });

    const payload = { ticker: "NVDA", depth: "full" };
    const enriched = withLlmCreds(payload);

    expect(enriched).toEqual({
      ticker: "NVDA",
      depth: "full",
      api_key: "sk-custom-777",
      model: "anthropic/claude-sonnet-4",
    });
    expect("base_url" in enriched).toBe(false);
    expect(enriched).not.toBe(payload);
    expect(payload).toEqual({ ticker: "NVDA", depth: "full" });
  });

  it("withLlmCreds returns the exact original object reference when no credentials are set", () => {
    const payload = { tickers: ["NVDA", "0700.HK"] };
    const result = withLlmCreds(payload);
    expect(result).toBe(payload);
  });

  it("degrades gracefully without throwing when localStorage throws quota or access errors", () => {
    const storageProto = Object.getPrototypeOf(window.localStorage) as Storage;
    const quotaError = new DOMException("Storage quota exceeded", "QuotaExceededError");
    const accessError = new DOMException("Storage disabled", "SecurityError");

    vi.spyOn(storageProto, "setItem").mockImplementation(() => {
      throw quotaError;
    });
    vi.spyOn(storageProto, "removeItem").mockImplementation(() => {
      throw accessError;
    });
    vi.spyOn(storageProto, "getItem").mockImplementation(() => {
      throw accessError;
    });

    expect(() =>
      writeLlmCreds({ apiKey: "sk-1", baseUrl: "https://api.example/v1", model: "m1" }),
    ).not.toThrow();
    expect(() => writeLlmCreds({ apiKey: "", baseUrl: "", model: "" })).not.toThrow();
    expect(() => clearLlmCreds()).not.toThrow();
    expect(readLlmCreds()).toEqual(EMPTY_LLM_CREDS);

    const body = { ticker: "TSM" };
    expect(withLlmCreds(body)).toBe(body);
  });
});
