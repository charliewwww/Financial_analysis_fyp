/**
 * Cycle 247 — Track 247B (`370th` Vitest Suite, EXACTLY `20` tests):
 * Backend `dossier_service.py` HKEX Canonicalization, Citation URL XSS Hardening
 * & Zero-DeepSeek Static Contracts + Frontend `CitationDrawer.tsx` Pure
 * `isSafeHttpCitationUrl(...)` Guard, Safe External Links, Sanitized Markdown
 * Copy Exports (`Copy All (.md)` / `Copy Quote`) & Full 13-Layer CI Fortress Audits.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CitationDrawer,
  ProvenanceSummaryBar,
  buildCitationsBundleMarkdown,
  buildSingleCitationQuoteMarkdown,
  isSafeHttpCitationUrl,
  type RichSource,
} from "@/components/CitationDrawer";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

const REPO_ROOT = path.resolve(__dirname, "../../..");
const DOSSIER_SERVICE_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "services",
  "dossier_service.py",
);
const BACKEND_TEST_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_dossier_hkex_and_url_security.py",
);
const CITATION_DRAWER_TSX_PATH = path.resolve(
  __dirname,
  "../components/CitationDrawer.tsx",
);
const SELF_TEST_TSX_PATH = path.resolve(
  __dirname,
  "dossier-hkex-security-and-citation-safe-links.test.tsx",
);

// 13-Layer CI Fortress regexes (constructed dynamically so this suite stays 100% clean)
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const SLASH_ALPHA_RE = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let body = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      if (depth > 0) body += ch;
      idx += 1;
    }
    bodies.push(body);
  }
  return bodies;
}

function findNonScrimAlphaTokens(text: string): string[] {
  const matches: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text)) !== null) {
    const token = m[1] ?? "";
    if (token && !ALLOWED_SCRIM_RE.test(token)) {
      matches.push(token);
    }
  }
  return matches;
}

function assertDomThirteenLayerFortress(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(RGBA_HSLA_RE);
    expect(cls).not.toMatch(HEX_ALPHA_RE);
    expect(cls).not.toMatch(SLASH_ALPHA_RE);
    expect(findNonScrimAlphaTokens(cls)).toEqual([]);

    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(RGBA_HSLA_RE);
    expect(styleAttr).not.toMatch(HEX_ALPHA_RE);
    expect(styleAttr).not.toMatch(SLASH_ALPHA_RE);
  }
}

const SAFE_US_FILING: RichSource = {
  id: "safe-us-10q",
  url: "  https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm  ",
  title: "NVIDIA FY2027 Form 10-Q (SEC EDGAR)",
  domain: "sec.gov",
  source_type: "sec_filing",
  section_path: "Part I > Item 2 — MD&A > Data Center",
  page_number: 14,
  quote: "Data Center revenue expanded 42% YoY on Blackwell rack shipments.",
  retrieval_method: "page_index",
  published: "2026-05-28",
  verified: true,
};

const SAFE_HKEX_FILING: RichSource = {
  id: "safe-hkex-0700",
  url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
  title: "Tencent Holdings (0700.HK) 2026 Interim Results",
  domain: "www1.hkexnews.hk",
  source_type: "hkex_filing",
  section_path: "Interim Results > AI Advertising",
  page_number: 8,
  quote: "Video Accounts AI ad ranking lifted gross margin to 54.1%.",
  retrieval_method: "page_index",
  published: "2026-08-14",
  verified: true,
};

const SAFE_HTTP_WIRE: RichSource = {
  id: "safe-http-news",
  url: "http://feeds.reuters.com/technology/nvda-cowos",
  title: "Reuters Packaging Capacity Dispatch",
  domain: "reuters.com",
  source_type: "web_news",
  quote: "Advanced packaging capacity remains booked through year-end.",
  retrieval_method: "hybrid_rrf",
  published: "2026-12-20",
  verified: true,
};

const UNSAFE_JS_SOURCE: RichSource = {
  id: "unsafe-js",
  url: "javascript:alert(1)",
  title: "Injected JavaScript Source",
  domain: "javascript:alert(1)",
  source_type: "web_news",
  quote: "Unsafe JavaScript href must never render as a clickable link.",
  retrieval_method: "hybrid_rrf",
  published: "2026-12-21",
  verified: false,
};

const UNSAFE_UPPER_JS_SOURCE: RichSource = {
  id: "unsafe-upper-js",
  url: "  JAVASCRIPT:void(document.cookie)  ",
  title: "Uppercase JavaScript Source",
  domain: "rumorwire.example",
  source_type: "web_news",
  quote: "Uppercase JavaScript URI must be rejected.",
  retrieval_method: "hybrid_rrf",
  published: "2026-12-21",
  verified: false,
};

const UNSAFE_DATA_SOURCE: RichSource = {
  id: "unsafe-data",
  url: "data:text/html,<script>alert(1)</script>",
  title: "Injected Data URI Source",
  domain: "data:text/html,bad",
  source_type: "web_news",
  quote: "Data URI must be stripped from anchors and Markdown exports.",
  retrieval_method: "hybrid_rrf",
  published: "2026-12-21",
  verified: false,
};

const UNSAFE_VBSCRIPT_SOURCE: RichSource = {
  id: "unsafe-vbs",
  url: "vbscript:msgbox(1)",
  title: "Injected VBScript Source",
  domain: "legacy.example",
  source_type: "web_news",
  quote: "VBScript URI must be rejected cleanly.",
  retrieval_method: "hybrid_rrf",
  published: "2026-12-21",
  verified: false,
};

const UNSAFE_FILE_SOURCE: RichSource = {
  id: "unsafe-file",
  url: "file:///etc/passwd",
  title: "Local File URI Source",
  domain: "local.example",
  source_type: "web_news",
  quote: "File URI must never render as an external anchor.",
  retrieval_method: "hybrid_rrf",
  published: "2026-12-21",
  verified: false,
};

const MALFORMED_URL_SOURCE: RichSource = {
  id: "unsafe-malformed",
  url: "https://",
  title: "Malformed Empty-Host Source",
  domain: "malformed.example",
  source_type: "web_news",
  quote: "Malformed http(s) URL without a host must be rejected.",
  retrieval_method: "hybrid_rrf",
  published: "2026-12-21",
  verified: false,
};

const SECURITY_MIX_SOURCES: RichSource[] = [
  SAFE_US_FILING,
  SAFE_HKEX_FILING,
  SAFE_HTTP_WIRE,
  UNSAFE_JS_SOURCE,
  UNSAFE_UPPER_JS_SOURCE,
  UNSAFE_DATA_SOURCE,
  UNSAFE_VBSCRIPT_SOURCE,
  UNSAFE_FILE_SOURCE,
  MALFORMED_URL_SOURCE,
];

beforeEach(() => {
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── Block 1: Backend dossier_service.py Static Security & HKEX Contracts (5 tests)

describe("Block 1 — Backend dossier_service.py HKEX canonicalization & URL XSS contracts", () => {
  // 1
  it("1. imports _canonicalize_ticker & _safe_http_url and canonicalizes tickers in generate_ticker_dossier and _fetch_outcome_receipt", () => {
    const src = fs.readFileSync(DOSSIER_SERVICE_PY_PATH, "utf8");
    expect(src).toContain(
      "from app.services.prediction_resolver import _canonicalize_ticker",
    );
    expect(src).toContain(
      "from app.pipeline.signal_extractor import _safe_http_url",
    );

    const outcomeSlice = src.slice(
      src.indexOf("async def _fetch_outcome_receipt("),
      src.indexOf("def _render_section_markdown("),
    );
    expect(outcomeSlice).toContain("symbol = _canonicalize_ticker(ticker)");
    expect(outcomeSlice).toContain("if not symbol:\n        return None");

    const generateSlice = src.slice(
      src.indexOf("async def generate_ticker_dossier("),
    );
    expect(generateSlice).toContain("symbol = _canonicalize_ticker(ticker)");
    expect(generateSlice).toContain("if not symbol:\n        return None");
  });

  // 2
  it("2. routes source, article, audit-claim, raw-data-locker, and full-markdown citation URLs through _safe_http_url", () => {
    const src = fs.readFileSync(DOSSIER_SERVICE_PY_PATH, "utf8");

    const sourcesSlice = src.slice(
      src.indexOf("def _build_unified_sources("),
      src.indexOf("def _build_audit_claims("),
    );
    expect(sourcesSlice).toContain("_safe_http_url(src.url)");
    expect(sourcesSlice).toContain("_safe_http_url(art.get(\"link\"))");
    expect(sourcesSlice).toContain('data["url"] = _safe_http_url(data.get("url"))');

    const auditSlice = src.slice(
      src.indexOf("def _build_audit_claims("),
      src.indexOf("def _build_evidence_math("),
    );
    expect(auditSlice).toContain("_sanitize_claim_source(");

    const claimHelperSlice = src.slice(
      src.indexOf("def _sanitize_claim_source("),
      src.indexOf("def _normalize_prose_punctuation("),
    );
    expect(claimHelperSlice).toContain("_safe_http_url(");

    const lockerSlice = src.slice(
      src.indexOf("def _build_raw_data_locker("),
      src.indexOf("async def _fetch_outcome_receipt("),
    );
    expect(lockerSlice).toContain('"url": _safe_http_url(src.url)');

    const mdSlice = src.slice(
      src.indexOf("def _compose_full_markdown("),
      src.indexOf("def _is_safe_byo_llm("),
    );
    expect(mdSlice).toContain("safe_url = _safe_http_url(src.url)");
  });

  // 3
  it("3. enforces strict zero-DeepSeek block in _is_safe_byo_llm and _optional_byo_enrich_executive_summary", () => {
    const src = fs.readFileSync(DOSSIER_SERVICE_PY_PATH, "utf8");
    const byoSlice = src.slice(
      src.indexOf("def _is_safe_byo_llm("),
      src.indexOf("async def generate_ticker_dossier("),
    );
    expect(byoSlice).toContain('if "deepseek" in combined:');
    expect(byoSlice).toContain("if not _is_safe_byo_llm(llm_creds):");
    expect(byoSlice).toContain('if model and "deepseek" in model.lower():');
  });

  // 4
  it("4. canonicalizes HKEX snapshot lookups and preserves canonical HKEX company names (0700.HK & 0005.HK)", () => {
    const src = fs.readFileSync(DOSSIER_SERVICE_PY_PATH, "utf8");
    expect(src).toContain('"0700.HK": "Tencent Holdings Limited');
    expect(src).toContain('"0005.HK": "HSBC Holdings plc');

    const snapSlice = src.slice(
      src.indexOf("def _card_snapshot_row("),
      src.indexOf("def _snapshot_spot("),
    );
    expect(snapSlice).toContain("target = _canonicalize_ticker(ticker)");
    expect(snapSlice).toContain(
      'row_ticker = _canonicalize_ticker(row.get("ticker") or row.get("symbol") or "")',
    );
  });

  // 5
  it("5. pairs with backend/tests/test_dossier_hkex_and_url_security.py containing exactly 5 pytest tests", () => {
    const pyTestSrc = fs.readFileSync(BACKEND_TEST_PY_PATH, "utf8");
    const testDefs =
      pyTestSrc.match(/^(?:async\s+)?def test_[a-zA-Z0-9_]+\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(pyTestSrc).toContain("generate_ticker_dossier");
    expect(pyTestSrc).toContain("_fetch_outcome_receipt");
    expect(pyTestSrc).toContain("_optional_byo_enrich_executive_summary");
    expect(pyTestSrc).toContain("0700.HK");
    expect(pyTestSrc).toContain("javascript:alert(1)");
    expect(pyTestSrc).toContain("deepseek-chat");
  });
});

// ── Block 2: isSafeHttpCitationUrl Pure Helper Unit Tests (5 tests) ──────────

describe("Block 2 — isSafeHttpCitationUrl pure URL safety guard", () => {
  // 6
  it("6. accepts valid http:// and https:// URLs including trimmed, uppercase, query/hash, port, SEC, and HKEXnews URLs", () => {
    const validUrls = [
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
      "http://finance.yahoo.com/quote/0700.HK?p=0700.HK",
      "  https://www.reuters.com/markets/us/#top  ",
      "HTTPS://FRED.STLOUISFEd.ORG/series/DGS10",
      "http://127.0.0.1:8000/api/v1/health",
    ];
    for (const url of validUrls) {
      expect(isSafeHttpCitationUrl(url), `expected valid: ${url}`).toBe(true);
    }
  });

  // 7
  it("7. rejects javascript:, JAVASCRIPT:, mixed-case/padded javascript:, and vbscript: payloads", () => {
    const scriptUrls = [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(document.cookie)",
      "  JaVaScRiPt:void(0)  ",
      "javascript://comment%0aalert(1)",
      "vbscript:msgbox(1)",
      "VBSCRIPT:CreateObject('WScript.Shell')",
    ];
    for (const url of scriptUrls) {
      expect(isSafeHttpCitationUrl(url), `expected rejected: ${url}`).toBe(
        false,
      );
    }
  });

  // 8
  it("8. rejects data:, file:, blob:, ftp:, and mailto: URI schemes", () => {
    const nonHttpSchemes = [
      "data:text/html,<script>alert(1)</script>",
      "DATA:image/svg+xml;base64,PHN2Zz4=",
      "file:///etc/passwd",
      "FILE:///Windows/win.ini",
      "blob:https://example.com/550e8400-e29b-41d4-a716-446655440000",
      "ftp://files.example.com/report.pdf",
      "mailto:desk@example.com",
    ];
    for (const url of nonHttpSchemes) {
      expect(isSafeHttpCitationUrl(url), `expected rejected: ${url}`).toBe(
        false,
      );
    }
  });

  // 9
  it("9. rejects relative paths, protocol-relative URLs, schemeless paths, malformed URLs, and embedded whitespace/control chars", () => {
    const malformedUrls = [
      "/signals/42",
      "./filing.pdf",
      "../secret",
      "//evil.example/payload",
      "sec.gov/nvda-10q",
      "https://",
      "http://",
      "http:///no-host",
      "https://...",
      "http://example.com:99999/bad-port",
      "https://example.com\njavascript:alert(1)",
      "https://example.com/path with spaces",
      "https://example.com/\tbad",
    ];
    for (const url of malformedUrls) {
      expect(isSafeHttpCitationUrl(url), `expected rejected: ${url}`).toBe(
        false,
      );
    }
  });

  // 10
  it("10. rejects empty, whitespace-only, null, undefined, and non-string runtime values cleanly", () => {
    expect(isSafeHttpCitationUrl("")).toBe(false);
    expect(isSafeHttpCitationUrl("   \t\r\n  ")).toBe(false);
    expect(isSafeHttpCitationUrl(null)).toBe(false);
    expect(isSafeHttpCitationUrl(undefined)).toBe(false);
    expect(isSafeHttpCitationUrl(123 as unknown as string)).toBe(false);
    expect(isSafeHttpCitationUrl({} as unknown as string)).toBe(false);
  });
});

// ── Block 3: <CitationDrawer /> Safe Links & Sanitized Markdown Copies (6 tests)

describe("Block 3 — CitationDrawer safe external links & sanitized Markdown exports", () => {
  // 11
  it("11. renders trimmed safe https:// & http:// external links with target='_blank' and rel='noopener noreferrer' across US and HKEX filings", () => {
    const { rerender } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[SAFE_US_FILING, SAFE_HKEX_FILING, SAFE_HTTP_WIRE]}
        activeSourceId="safe-us-10q"
        ticker="NVDA"
      />,
    );

    const usLink = screen.getByRole("link", { name: /open original source/i });
    expect(usLink).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(usLink).toHaveAttribute("target", "_blank");
    expect(usLink).toHaveAttribute("rel", "noopener noreferrer");

    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[SAFE_US_FILING, SAFE_HKEX_FILING, SAFE_HTTP_WIRE]}
        activeSourceId="safe-hkex-0700"
        ticker="0700.HK"
      />,
    );
    const hkLink = screen.getByRole("link", { name: /open original source/i });
    expect(hkLink).toHaveAttribute(
      "href",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
    );

    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[SAFE_US_FILING, SAFE_HKEX_FILING, SAFE_HTTP_WIRE]}
        activeSourceId="safe-http-news"
        ticker="NVDA"
      />,
    );
    const httpLink = screen.getByRole("link", {
      name: /open original source/i,
    });
    expect(httpLink).toHaveAttribute(
      "href",
      "http://feeds.reuters.com/technology/nvda-cowos",
    );
  });

  // 12
  it("12. suppresses external <a> links completely for javascript:, JAVASCRIPT:, data:, vbscript:, file:, and malformed URLs while keeping drawer usable", () => {
    const unsafeList: RichSource[] = [
      UNSAFE_JS_SOURCE,
      UNSAFE_UPPER_JS_SOURCE,
      UNSAFE_DATA_SOURCE,
      UNSAFE_VBSCRIPT_SOURCE,
      UNSAFE_FILE_SOURCE,
      MALFORMED_URL_SOURCE,
    ];

    const { rerender } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={unsafeList}
        activeSourceId={unsafeList[0].id}
        ticker="NVDA"
      />,
    );

    for (const badSrc of unsafeList) {
      rerender(
        <CitationDrawer
          open
          onClose={vi.fn()}
          sources={unsafeList}
          activeSourceId={badSrc.id}
          ticker="NVDA"
        />,
      );

      const dialog = screen.getByRole("dialog", {
        name: /evidence & source provenance/i,
      });
      expect(dialog.querySelectorAll("a")).toHaveLength(0);
      expect(
        screen.queryByRole("link", { name: /open original source/i }),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("citation-inspected-card")).toHaveTextContent(
        badSrc.title,
      );
      expect(screen.getByTestId("citation-ask-chat-btn")).toBeInTheDocument();
    }
  });

  // 13
  it("13. toggles external link presence cleanly while stepping between safe https:// and unsafe citations", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[SAFE_US_FILING, UNSAFE_JS_SOURCE, SAFE_HKEX_FILING]}
        activeSourceId="safe-us-10q"
        ticker="NVDA"
      />,
    );

    const inspected = screen.getByTestId("citation-inspected-card");
    expect(
      within(inspected).getByRole("link", { name: /open original source/i }),
    ).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );

    // Step forward to unsafe javascript: source -> anchor omitted
    fireEvent.click(
      within(inspected).getByRole("button", { name: /next source/i }),
    );
    expect(within(inspected).queryAllByRole("link")).toHaveLength(0);
    expect(inspected).toHaveTextContent("Injected JavaScript Source");

    // Step forward to safe HKEX filing -> safe anchor restored
    fireEvent.click(
      within(inspected).getByRole("button", { name: /next source/i }),
    );
    expect(
      within(inspected).getByRole("link", { name: /open original source/i }),
    ).toHaveAttribute(
      "href",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
    );
  });

  // 14
  it("14. Copy All (.md) and buildCitationsBundleMarkdown omit all unsafe URLs/schemes while preserving safe http(s) URLs", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const directMd = buildCitationsBundleMarkdown(SECURITY_MIX_SOURCES);
    expect(directMd).toContain(
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(directMd).toContain(
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
    );
    expect(directMd).toContain("http://feeds.reuters.com/technology/nvda-cowos");

    const lowerDirect = directMd.toLowerCase();
    expect(lowerDirect).not.toContain("javascript:");
    expect(lowerDirect).not.toContain("data:text/html");
    expect(lowerDirect).not.toContain("vbscript:");
    expect(lowerDirect).not.toContain("file:///");
    expect(directMd).not.toContain("**URL:** https://\n");
    expect(directMd).not.toMatch(/\]\s*\(\s*javascript:/i);

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={SECURITY_MIX_SOURCES}
        activeSourceId="safe-us-10q"
        ticker="NVDA"
      />,
    );

    const copyAllBtn = screen.getByTestId("citation-copy-all-btn");
    await act(async () => {
      fireEvent.click(copyAllBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedPayload = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copiedPayload.toLowerCase()).not.toContain("javascript:");
    expect(copiedPayload.toLowerCase()).not.toContain("data:text/html");
    expect(copiedPayload.toLowerCase()).not.toContain("vbscript:");
    expect(copiedPayload.toLowerCase()).not.toContain("file:///");
    expect(copiedPayload).toContain(
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(copyAllBtn).toHaveTextContent("Copied all");
  });

  // 15
  it("15. Copy Quote (per-card) and buildSingleCitationQuoteMarkdown strip unsafe URLs while preserving valid https:// URLs", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const safeExcerpt = buildSingleCitationQuoteMarkdown(SAFE_US_FILING, 0);
    expect(safeExcerpt).toContain(
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );

    for (const badSrc of [
      UNSAFE_JS_SOURCE,
      UNSAFE_DATA_SOURCE,
      UNSAFE_VBSCRIPT_SOURCE,
      UNSAFE_FILE_SOURCE,
    ]) {
      const badExcerpt = buildSingleCitationQuoteMarkdown(badSrc, 1);
      const lower = badExcerpt.toLowerCase();
      expect(lower).not.toContain("javascript:");
      expect(lower).not.toContain("data:text/html");
      expect(lower).not.toContain("vbscript:");
      expect(lower).not.toContain("file:///");
      expect(badExcerpt).toContain(badSrc.title);
    }

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[SAFE_US_FILING, UNSAFE_JS_SOURCE, UNSAFE_DATA_SOURCE]}
        activeSourceId="safe-us-10q"
        ticker="NVDA"
      />,
    );

    const copyUnsafeCardBtn = screen.getByTestId("citation-copy-quote-1");
    await act(async () => {
      fireEvent.click(copyUnsafeCardBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedCardMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copiedCardMd.toLowerCase()).not.toContain("javascript:");
    expect(copiedCardMd).toContain("Injected JavaScript Source");
    expect(copyUnsafeCardBtn).toHaveAttribute("data-copied", "true");
    expect(copyUnsafeCardBtn).toHaveTextContent("Copied");
  });

  // 16
  it("16. inspected-card Copy quote copies verbatim quote cleanly without leaking unsafe URL schemes", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[UNSAFE_JS_SOURCE]}
        activeSourceId="unsafe-js"
        ticker="NVDA"
      />,
    );

    const copyQuoteBtn = screen.getByTestId("citation-inspected-copy-quote-btn");
    await act(async () => {
      fireEvent.click(copyQuoteBtn);
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledWith(
      "Unsafe JavaScript href must never render as a clickable link.",
    );
    expect(writeTextMock.mock.calls[0]?.[0].toLowerCase()).not.toContain(
      "javascript:",
    );
    expect(copyQuoteBtn).toHaveTextContent("Copied");
  });
});

// ── Block 4: 13-Layer CI Fortress, Mobile Wrap & Privacy Hygiene (4 tests) ───

describe("Block 4 — 13-Layer CI Fortress static + DOM audits & privacy hygiene", () => {
  // 17
  it("17. passes full static 13-Layer CI Fortress audit on CitationDrawer.tsx (0 glass/blur/color-mix/non-scrim alpha/rgba/hsla/hex-alpha/slash-alpha)", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(CITATION_DRAWER_TSX_PATH, "utf8"),
    );

    expect(stripped).not.toMatch(AL_GLASS_RE);
    expect(stripped).not.toMatch(BACKDROP_BLUR_RE);
    expect(stripped).not.toMatch(COLOR_MIX_RE);
    expect(stripped).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(stripped).not.toMatch(RGBA_HSLA_RE);
    expect(stripped).not.toMatch(HEX_ALPHA_RE);
    expect(stripped).not.toMatch(SLASH_ALPHA_RE);
    expect(findNonScrimAlphaTokens(stripped)).toEqual([]);

    // Intentional modal backdrop scrim stays preserved
    expect(stripped).toContain("bg-black/45 dark:bg-black/65");

    // Zero synchronous setState in useEffect hooks
    const effectBodies = extractUseEffectBodies(stripped);
    expect(effectBodies.length).toBeGreaterThanOrEqual(2);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  // 18
  it("18. passes full rendered DOM 13-Layer CI Fortress audit & 0 nested interactives across CitationDrawer and ProvenanceSummaryBar", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <div>
        <ProvenanceSummaryBar
          sources={SECURITY_MIX_SOURCES}
          onInspect={vi.fn()}
        />
        <CitationDrawer
          open
          onClose={vi.fn()}
          sources={SECURITY_MIX_SOURCES}
          activeSourceId="safe-us-10q"
          ticker="NVDA"
        />
      </div>,
    );

    const backdrop = screen.getByTestId("citation-drawer-backdrop");
    assertDomThirteenLayerFortress(container);
    assertDomThirteenLayerFortress(backdrop);

    // Exercise active copy & filter states and re-audit full DOM
    await act(async () => {
      fireEvent.click(screen.getByTestId("citation-copy-all-btn"));
      await Promise.resolve();
    });
    fireEvent.click(screen.getByTestId("citation-verified-only-btn"));
    assertDomThirteenLayerFortress(backdrop);
  });

  // 19
  it("19. enforces mobile 390x844 wrap safety and print-hide attributes on inspected controls and safe external link", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[SAFE_US_FILING, SAFE_HKEX_FILING]}
        activeSourceId="safe-us-10q"
        ticker="NVDA"
      />,
    );

    const backdrop = screen.getByTestId("citation-drawer-backdrop");
    expect(backdrop.className).toContain("al-print-hide");
    expect(backdrop.className).toContain("print:hidden");

    const dialog = screen.getByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    expect(dialog.className).toContain("min-w-0");
    expect(dialog.className).toContain("overflow-x-hidden");

    const externalLink = screen.getByRole("link", {
      name: /open original source/i,
    });
    expect(externalLink.className).toContain("min-w-0");
    expect(externalLink.className).toContain("max-w-full");
    expect(externalLink.className).toContain("whitespace-nowrap");

    const askBtn = screen.getByTestId("citation-ask-chat-btn");
    expect(askBtn.className).toContain("al-print-hide");
    expect(askBtn.className).toContain("print:hidden");
    expect(askBtn.className).toContain("min-w-0");
    expect(askBtn.className).toContain("max-w-full");
  });

  // 20
  it("20. enforces privacy and copy hygiene (0 local host paths, 0 personal handles, 0 double checkmarks) across all Track 247B files", () => {
    const ownedFiles = [
      DOSSIER_SERVICE_PY_PATH,
      BACKEND_TEST_PY_PATH,
      CITATION_DRAWER_TSX_PATH,
      SELF_TEST_TSX_PATH,
    ];

    for (const filePath of ownedFiles) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, `${path.basename(filePath)} Win path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${path.basename(filePath)} macOS path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${path.basename(filePath)} Linux path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(
        raw.toLowerCase(),
        `${path.basename(filePath)} handle`,
      ).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${path.basename(filePath)} double check`).not.toContain(
        DOUBLE_CHECK,
      );
    }
  });
});
