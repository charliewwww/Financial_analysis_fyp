/**
 * Cycle 229 — Track 229B (`317th` Vitest Suite, EXACTLY `20` tests):
 * `CitationDrawer` & `ProvenanceSummaryBar` Solid Museum-Editorial Craft,
 * US + HKEX (`0700.HK`) Provenance Parity, Mobile Wrap Safety & Full 9-Layer
 * CI Hygiene Fortress.
 *
 * - Block 1 (4 static hygiene tests on `CitationDrawer.tsx` — exporting both
 *   `CitationDrawer` and `ProvenanceSummaryBar`):
 *   1. Full 9-layer CI Hygiene Fortress (`color-mix(`, `.al-glass`, `backdrop-blur`,
 *      `backdrop-filter`, `/10|/15|/20`, `dark:bg-*-950/`, non-scrim translucent
 *      `bg-<color>/[3-9][05]`, `ring-foreground/\d+`, semantic translucent
 *      `bg-(background|muted|card|popover|secondary|accent|primary|destructive|input)/\d+`)
 *      PLUS `0` translucent `border-<token>/\d+` modifiers and crisp solid
 *      `focus-visible:ring-[var(--al-gold)]` / `focus:ring-[var(--al-gold)]` across
 *      all non-legacy-contracted controls.
 *   2. `0` synchronous `setState` inside `useEffect` hooks in `CitationDrawer.tsx`
 *      and `0` `useEffect` hooks inside `ProvenanceSummaryBar`.
 *   3. `0` private host paths, `0` personal handles, and `0` raw/duplicate checkmarks
 *      across `CitationDrawer.tsx` and this suite.
 *   4. Crisp solid Light/Dark editorial tokens, `min-w-0 max-w-full`, `tabular-nums`,
 *      and `al-print-hide print:hidden`.
 *
 * - Block 2 (8 behavioral RTL tests on `CitationDrawer`):
 *   5. Open/closed drawer lifecycle, portal rendering, and body scroll lock/restore.
 *   6. US (`NVDA` Form 10-K) citation excerpt, PageIndex breadcrumb, `p. 42` gold badge,
 *      and `Ask Chat on Source` prompt dispatch.
 *   7. HKEX (`0700.HK` HKEXnews filing) citation excerpt, Filings classification,
 *      `p. 11` gold badge, and row selection parity.
 *   8. Page badges & external link safety (`target="_blank"`, `rel="noopener noreferrer"`,
 *      unsafe `javascript:`/blank URLs omitted).
 *   9. `Copy Quote` & `Copy All (.md)` solid emerald confirmation, 2s/1.8s reset,
 *      single Lucide `<Check />` (zero raw checkmark glyph), and timer cleanup on unmount.
 *  10. Escape key, Close button (`focus-visible:ring-[var(--al-gold)]`), & backdrop
 *      scrim dismissal (dialog interior clicks stay open).
 *  11. `al-print-hide print:hidden` print safety & mobile `390×844` wrap/break-words safety.
 *  12. Full 9-layer DOM audit & `0` nested interactives across US, HKEX, filtered,
 *      sorted, copied, and empty states.
 *
 * - Block 3 (8 behavioral RTL tests on `ProvenanceSummaryBar`):
 *  13. Verified citations ratio & explicit `ragMetadata` metrics (incl. numeric strings).
 *  14. PageIndex filing count accuracy (SEC 10-K, HKEXnews, page-only, section-only,
 *      ignoring whitespace-only sections).
 *  15. Source mix classification across Filings, Web News, Market/FRED, and Memory +
 *      `onInspect` click handling & print-hide CTA.
 *  16. US (`NVDA`) provenance strip solid Light/Dark surfaces & brushed-gold CTA.
 *  17. HKEX (`0700.HK`) provenance strip pairing cleanly with `CitationDrawer`.
 *  18. Zero & minimal unverified provenance fallback (`0` counts, no `NaN`).
 *  19. `tabular-nums` alignment on all 4 counters & mobile `390×844` wrap safety +
 *      `className` merge.
 *  20. Full 9-layer DOM audit & `0` nested interactives across standalone & paired
 *      `ProvenanceSummaryBar` states.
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
  buildCitationAskChatPrompt,
  buildCitationsBundleMarkdown,
  buildSingleCitationQuoteMarkdown,
  type RichSource,
} from "@/components/CitationDrawer";
import * as chatEvents from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

// ── Static 9-Layer CI Hygiene Fortress Constants & Scanners ──────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const CITATION_DRAWER_PATH = path.join(
  SRC_ROOT,
  "components",
  "CitationDrawer.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "citation-drawer-and-provenance-solid-craft.test.tsx",
);

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const TRANSLUCENT_10_15_20_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const TRANSLUCENT_BORDER_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*border-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/;
const NON_CONTRACT_TRANSLUCENT_RING_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*ring-(?:[a-z0-9-]+|\[[^\]]+\])\/(?!50\b)\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const HEAVY_CHECK_GLYPH = "\u2714";
const DOUBLE_CHECK = [CHECK_GLYPH, CHECK_GLYPH].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanLines(filePath: string, pattern: RegExp): string[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = stripCommentsPreserveLines(raw).split(/\r?\n/);
  const base = path.basename(filePath);
  const hits: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (pattern.test(line)) {
      hits.push(`${base}:${i + 1}: ${line.trim()}`);
    }
  }
  return hits;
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

function assertDomNineLayerSolid(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(CHECK_GLYPH);
  expect(text).not.toContain(HEAVY_CHECK_GLYPH);

  const elements = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of elements) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(TRANSLUCENT_BORDER_RE);
    expect(cls).not.toMatch(NON_CONTRACT_TRANSLUCENT_RING_RE);
  }
}

// ── Shared US & HKEX Citation Fixtures ───────────────────────────────────────

const US_NVDA_10K: RichSource = {
  id: "us-nvda-10k",
  url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-fy2026-10k.htm",
  title: "NVIDIA FY2026 Annual Report (Form 10-K)",
  domain: "sec.gov",
  source_type: "sec_filing",
  section_path: "Item 7 > Results of Operations > Data Center",
  page_number: 42,
  quote:
    "Data Center revenue reached $115.2B on accelerated Blackwell rack deployments.",
  retrieval_method: "page_index",
  published: "2026-02-26",
  verified: true,
};

const HKEX_TENCENT_FILING: RichSource = {
  id: "hk-0700-hkex",
  url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700-interim.pdf",
  title: "Tencent Holdings (0700.HK) 2026 Interim Results Announcement",
  domain: "www1.hkexnews.hk",
  source_type: "hkex_filing",
  section_path: "Interim Results > AI Cloud Capex",
  page_number: 11,
  quote:
    "WeChat Video Accounts AI ad conversion lifted gross margin to 54.1% in Hong Kong reporting.",
  retrieval_method: "page_index",
  published: "2026-08-14",
  verified: true,
};

const WEB_NEWS_REUTERS: RichSource = {
  id: "web-reuters-cowos",
  url: "https://www.reuters.com/technology/cowos-allocation-2026",
  title: "TSMC CoWoS Advanced Packaging Fully Booked Through FY2027",
  domain: "reuters.com",
  source_type: "web_news",
  quote: "Hyperscaler orders expanded CoWoS wafer allocation by 38% YoY.",
  retrieval_method: "hybrid_rrf",
  published: "2026-12-18",
  verified: true,
};

const MARKET_YAHOO_SNAPSHOT: RichSource = {
  id: "mkt-nvda-quote",
  url: "https://finance.yahoo.com/quote/NVDA",
  title: "NVDA Live Quote & Technical Snapshot",
  domain: "finance.yahoo.com",
  source_type: "market_data",
  quote: "Price held above 20d SMA with 1.35x relative volume.",
  retrieval_method: "live_snapshot",
  published: "2026-12-20",
  verified: true,
};

const FRED_MACRO_YIELD: RichSource = {
  id: "macro-fred-dgs10",
  url: "https://fred.stlouisfed.org/series/DGS10",
  title: "10-Year Treasury Constant Maturity Yield (DGS10)",
  domain: "fred.stlouisfed.org",
  source_type: "fred_macro",
  quote: "Benchmark 10Y yield eased 7 bps week-over-week.",
  retrieval_method: "live_snapshot",
  published: "2026-12-19",
  verified: true,
};

const AGENT_MEMORY_EPISODE: RichSource = {
  id: "mem-prior-episode",
  url: "",
  title: "Prior Supply Chain Analyst Memory Episode",
  domain: "agent_memory",
  source_type: "episodic_memory",
  quote: "Prior BULLISH call hit +4.4% over 10 trading days.",
  retrieval_method: "episodic_memory",
  published: "2026-12-10",
  verified: true,
};

const UNVERIFIED_RUMOR: RichSource = {
  id: "web-unverified-rumor",
  url: "javascript:alert('xss')",
  title: "Unverified Channel Supply Whisper",
  domain: "rumorwire.example",
  source_type: "web_news",
  quote: "Unconfirmed channel check claiming substrate bottleneck.",
  retrieval_method: "hybrid_rrf",
  published: "2026-12-21",
  verified: false,
};

const MIXED_CORPUS: RichSource[] = [
  US_NVDA_10K,
  HKEX_TENCENT_FILING,
  WEB_NEWS_REUTERS,
  MARKET_YAHOO_SNAPSHOT,
  FRED_MACRO_YIELD,
  AGENT_MEMORY_EPISODE,
  UNVERIFIED_RUMOR,
];

const HKEX_CORPUS: RichSource[] = [
  HKEX_TENCENT_FILING,
  {
    id: "hk-0700-quote",
    url: "https://finance.yahoo.com/quote/0700.HK",
    title: "0700.HK Hang Seng Live Price Snapshot",
    domain: "finance.yahoo.com",
    source_type: "market_data",
    quote: "Spot closed at HK$518.00 above 50d SMA.",
    retrieval_method: "live_snapshot",
    published: "2026-12-20",
    verified: true,
  },
  {
    id: "hk-reuters-ai",
    url: "https://www.reuters.com/technology/tencent-ai-ads-hkex",
    title: "Reuters: Tencent AI Ad Ranking Lifts Monetization",
    domain: "reuters.com",
    source_type: "web_news",
    quote: "Advertiser click-through rates accelerated across Video Accounts.",
    retrieval_method: "hybrid_rrf",
    published: "2026-12-19",
    verified: true,
  },
];

beforeEach(() => {
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static 9-Layer CI Hygiene Fortress & Solid Craft Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — CitationDrawer & ProvenanceSummaryBar 9-Layer CI Hygiene Fortress (4 tests)", () => {
  it("1. enforces all 9 CI Hygiene Fortress layers, 0 translucent border modifiers, and crisp solid gold focus rings on CitationDrawer.tsx", () => {
    const cm = ["color", "mix"].join("-");
    expect(COLOR_MIX_RE.test(`${cm}(in srgb, white 50%, transparent)`)).toBe(true);
    expect(AL_GLASS_RE.test(`panel ${["al", "glass"].join("-")}`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(true);
    expect(BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(6px)`)).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/20")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-background/50")).toBe(true);
    expect(TRANSLUCENT_BORDER_RE.test("border-[var(--al-gold)]/40")).toBe(true);
    expect(
      NON_CONTRACT_TRANSLUCENT_RING_RE.test("focus-visible:ring-[var(--al-gold)]/55"),
    ).toBe(true);
    expect(
      NON_CONTRACT_TRANSLUCENT_RING_RE.test("focus:ring-[var(--al-gold)]/30"),
    ).toBe(true);
    expect(
      NON_CONTRACT_TRANSLUCENT_RING_RE.test("focus-visible:ring-[var(--al-gold)]"),
    ).toBe(false);

    expect(scanLines(CITATION_DRAWER_PATH, COLOR_MIX_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, AL_GLASS_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, BACKDROP_BLUR_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, BACKDROP_FILTER_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, TRANSLUCENT_10_15_20_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, DARK_950_TRANSLUCENT_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, NON_SCRIM_TRANSLUCENT_BG_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, RING_FOREGROUND_ALPHA_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, SEMANTIC_TRANSLUCENT_BG_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, TRANSLUCENT_BORDER_RE)).toEqual([]);
    expect(scanLines(CITATION_DRAWER_PATH, NON_CONTRACT_TRANSLUCENT_RING_RE)).toEqual([]);

    // Confirm crisp solid gold focus rings are used across polished interactive controls
    const raw = stripCommentsPreserveLines(
      fs.readFileSync(CITATION_DRAWER_PATH, "utf8"),
    );
    const solidRingMatches = raw.match(/focus(?:-visible)?:ring-\[var\(--al-gold\)\](?!\/)/g) ?? [];
    expect(solidRingMatches.length).toBeGreaterThanOrEqual(15);
    // Intentional modal backdrop scrim stays intact
    expect(raw).toContain("bg-black/45 dark:bg-black/65");
  });

  it("2. enforces 0 synchronous setState calls inside useEffect across CitationDrawer.tsx and 0 useEffect in ProvenanceSummaryBar", () => {
    const badEffect = extractUseEffectBodies(
      "React.useEffect(() => { setCategory('filings'); }, []);",
    );
    expect(badEffect).toHaveLength(1);
    expect(badEffect[0]).toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);

    const code = stripCommentsPreserveLines(
      fs.readFileSync(CITATION_DRAWER_PATH, "utf8"),
    );

    const barStart = code.indexOf("export function ProvenanceSummaryBar(");
    const drawerStart = code.indexOf("export function CitationDrawer(");
    expect(barStart).toBeGreaterThan(-1);
    expect(drawerStart).toBeGreaterThan(barStart);
    expect(code.slice(barStart, drawerStart)).not.toMatch(/\buseEffect\s*\(/);

    const effectBodies = extractUseEffectBodies(code);
    expect(effectBodies.length).toBeGreaterThanOrEqual(2);
    for (const body of effectBodies) {
      const withoutHandlers = body.replace(
        /function\s+\w+\s*\([^)]*\)\s*\{[\s\S]*?\n\s*\}/g,
        "",
      );
      expect(withoutHandlers).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("3. enforces 0 private host paths, 0 personal handles, and 0 raw or duplicate checkmarks across CitationDrawer.tsx and this suite", () => {
    expect(`path ${FORBIDDEN_WIN_PATH}\\workspace`).toContain(FORBIDDEN_WIN_PATH);
    expect(`glyph ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [CITATION_DRAWER_PATH, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${base} double checkmark`).not.toContain(DOUBLE_CHECK);
      expect(raw, `${base} raw checkmark`).not.toContain(CHECK_GLYPH);
      expect(raw, `${base} heavy checkmark`).not.toContain(HEAVY_CHECK_GLYPH);
    }
  });

  it("4. locks solid Light/Dark editorial tokens, min-w-0 max-w-full, tabular-nums, and al-print-hide print:hidden across both components", () => {
    const raw = fs.readFileSync(CITATION_DRAWER_PATH, "utf8");

    for (const token of [
      "bg-white",
      "dark:bg-[#161e2e]",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "text-[#7c5a00]",
      "dark:text-[#f5d57a]",
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
      "bg-rose-50",
      "dark:bg-[#2a1219]",
      "focus-visible:ring-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
      "min-w-0 max-w-full",
      "tabular-nums",
      "al-print-hide print:hidden",
    ]) {
      expect(raw).toContain(token);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification on CitationDrawer (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — CitationDrawer Behavioral RTL Verification (8 tests)", () => {
  it("5. toggles open/closed portal cleanly and locks then restores document body scroll overflow", () => {
    document.body.style.overflow = "auto";
    const { rerender, unmount } = render(
      <CitationDrawer open={false} onClose={vi.fn()} sources={MIXED_CORPUS} />,
    );

    expect(
      screen.queryByRole("dialog", { name: /evidence & source provenance/i }),
    ).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("auto");

    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_CORPUS}
        activeSourceId="us-nvda-10k"
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveClass("bg-white", "dark:bg-[#161e2e]");
    expect(document.body.style.overflow).toBe("hidden");

    unmount();
    expect(document.body.style.overflow).toBe("auto");
  });

  it("6. renders US (NVDA Form 10-K) citation excerpt with breadcrumb, p. 42 gold badge, and Ask Chat prompt dispatch", () => {
    const onClose = vi.fn();
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    render(
      <CitationDrawer
        open
        onClose={onClose}
        sources={MIXED_CORPUS}
        activeSourceId="us-nvda-10k"
        activeLabel="SEC NVDA 10-K · p.42"
        ticker="nvda"
      />,
    );

    const inspected = screen.getByTestId("citation-inspected-card");
    expect(within(inspected).getByText("SEC NVDA 10-K · p.42")).toBeInTheDocument();
    expect(
      within(inspected).getByText("NVIDIA FY2026 Annual Report (Form 10-K)"),
    ).toBeInTheDocument();
    expect(within(inspected).getByText("SEC Filing")).toBeInTheDocument();
    expect(within(inspected).getByText("PageIndex")).toBeInTheDocument();
    expect(within(inspected).getByText("Item 7")).toBeInTheDocument();
    expect(within(inspected).getByText("Results of Operations")).toBeInTheDocument();
    expect(within(inspected).getByText("Data Center")).toBeInTheDocument();
    expect(within(inspected).getByText("p. 42")).toHaveClass(
      "tabular-nums",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );
    expect(
      within(inspected).getByText(/Data Center revenue reached \$115\.2B/),
    ).toBeInTheDocument();

    fireEvent.click(within(inspected).getByTestId("citation-ask-chat-btn"));
    expect(openChatSpy).toHaveBeenCalledWith({
      ticker: "NVDA",
      prompt: buildCitationAskChatPrompt(US_NVDA_10K, "NVDA"),
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("7. renders HKEX (0700.HK HKEXnews filing) excerpt, classifies under Filings, and updates inspected view on row click", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_CORPUS}
        activeSourceId="us-nvda-10k"
        ticker="0700.HK"
      />,
    );

    // Filter to Filings -> strictly US 10-K (idx 0) and HKEX 0700.HK filing (idx 1)
    fireEvent.click(screen.getByRole("tab", { name: /filings/i }));
    const rows = screen.getAllByTestId("citation-source-row");
    expect(rows).toHaveLength(2);

    // Select HKEX 0700.HK row
    fireEvent.click(
      within(rows[1]).getByRole("button", {
        name: /Tencent Holdings \(0700\.HK\)/i,
      }),
    );

    const inspected = screen.getByTestId("citation-inspected-card");
    expect(
      within(inspected).getByText(
        "Tencent Holdings (0700.HK) 2026 Interim Results Announcement",
      ),
    ).toBeInTheDocument();
    expect(within(inspected).getByText("www1.hkexnews.hk")).toBeInTheDocument();
    expect(within(inspected).getByText("AI Cloud Capex")).toBeInTheDocument();
    expect(within(inspected).getByText("p. 11")).toBeInTheDocument();
    expect(
      within(inspected).getByText(/WeChat Video Accounts AI ad conversion/),
    ).toBeInTheDocument();
  });

  it("8. enforces safe external links (target=_blank, rel='noopener noreferrer') and strips unsafe javascript:/empty URLs", () => {
    const { rerender } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_CORPUS}
        activeSourceId="hk-0700-hkex"
      />,
    );

    const inspected = screen.getByTestId("citation-inspected-card");
    const link = within(inspected).getByRole("link", {
      name: /open original source/i,
    });
    expect(link).toHaveAttribute("href", HKEX_TENCENT_FILING.url);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(link.className).not.toContain("focus-visible:ring-[var(--al-gold)]/50");

    // Switch to unsafe javascript: URL source -> anchor must NOT render
    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_CORPUS}
        activeSourceId="web-unverified-rumor"
      />,
    );
    expect(
      within(screen.getByTestId("citation-inspected-card")).queryByRole("link", {
        name: /open original source/i,
      }),
    ).not.toBeInTheDocument();

    // Switch to blank-URL episodic memory -> anchor must NOT render
    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_CORPUS}
        activeSourceId="mem-prior-episode"
      />,
    );
    expect(
      within(screen.getByTestId("citation-inspected-card")).queryByRole("link", {
        name: /open original source/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("9. copies single citation quote and Copy All (.md) with 2s/1.8s emerald reset and clears timers on unmount", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    const { unmount } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_CORPUS}
        activeSourceId="us-nvda-10k"
      />,
    );

    const cardBtn = screen.getByTestId("citation-copy-quote-0");
    expect(cardBtn).toHaveTextContent("Copy Quote");
    expect(cardBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    await act(async () => {
      fireEvent.click(cardBtn);
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildSingleCitationQuoteMarkdown(US_NVDA_10K, 0),
    );
    expect(cardBtn).toHaveAttribute("data-copied", "true");
    expect(cardBtn).toHaveTextContent("Copied");
    expect(cardBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(cardBtn.textContent).not.toContain(CHECK_GLYPH);

    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(cardBtn).toHaveAttribute("data-copied", "false");
    expect(cardBtn).toHaveTextContent("Copy Quote");

    // Copy again and trigger Copy All (.md), then unmount before timers fire
    await act(async () => {
      fireEvent.click(cardBtn);
      fireEvent.click(screen.getByTestId("citation-copy-all-btn"));
    });
    expect(copySpy).toHaveBeenLastCalledWith(
      buildCitationsBundleMarkdown(MIXED_CORPUS),
    );
    expect(screen.getByTestId("citation-copy-all-btn")).toHaveTextContent(
      "Copied all",
    );

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("10. dismisses cleanly via Escape key, Close button, and backdrop scrim mousedown while keeping interior clicks open", () => {
    const onClose = vi.fn();
    render(
      <CitationDrawer
        open
        onClose={onClose}
        sources={MIXED_CORPUS}
        activeSourceId="us-nvda-10k"
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    const backdrop = screen.getByTestId("citation-drawer-backdrop");

    // Clicking inside dialog must NOT dismiss
    fireEvent.mouseDown(dialog);
    expect(onClose).not.toHaveBeenCalled();

    // Backdrop scrim mousedown dismisses
    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Close button dismisses and uses crisp solid gold focus ring
    const closeBtn = screen.getByRole("button", {
      name: /close provenance drawer/i,
    });
    expect(closeBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(closeBtn.className).not.toContain("focus-visible:ring-[var(--al-gold)]/50");
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(2);

    // Escape key dismisses
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("11. enforces print-hidden drawer chrome & action buttons plus mobile 390×844 wrap and break-words safety", () => {
    const mobileLongSource: RichSource = {
      ...US_NVDA_10K,
      id: "mobile-long-source",
      title:
        "Consolidated_Form_10K_Annual_Report_UnbrokenLongHeaderSegmentFor390pxGuard",
      domain: "extremely-long-edgar-archive-hostname.sec.gov",
      quote:
        "UnbrokenLongQuoteTokenForMobileDrawerOverflowVerificationFY2026Blackwell",
    };

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[mobileLongSource, HKEX_TENCENT_FILING]}
        activeSourceId="mobile-long-source"
      />,
    );

    const backdrop = screen.getByTestId("citation-drawer-backdrop");
    expect(backdrop).toHaveClass("al-print-hide", "print:hidden", "bg-black/45");

    expect(screen.getByTestId("citation-ask-chat-btn")).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "whitespace-nowrap",
    );
    expect(screen.getByTestId("citation-sort-group")).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("citation-copy-quote-0")).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "whitespace-nowrap",
    );

    const dialog = screen.getByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    expect(dialog).toHaveClass("min-w-0", "w-full", "max-w-lg", "overflow-x-hidden");

    const inspected = screen.getByTestId("citation-inspected-card");
    expect(inspected).toHaveClass("min-w-0", "max-w-full");
    expect(inspected.querySelector("h3")?.className).toContain("break-words");
    expect(inspected.querySelector("blockquote")?.className).toContain("break-words");
  });

  it("12. passes full 9-layer DOM audit and 0 nested interactives across US, HKEX, filtered, sorted, copied, and empty states", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { rerender } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_CORPUS}
        activeSourceId="us-nvda-10k"
      />,
    );

    const backdrop = screen.getByTestId("citation-drawer-backdrop");
    assertDomNineLayerSolid(backdrop);

    // Filter to Filings + Verified Only + Sort PageIndex First + Copy Quote
    fireEvent.click(screen.getByRole("tab", { name: /filings/i }));
    fireEvent.click(screen.getByTestId("citation-verified-only-btn"));
    fireEvent.click(screen.getByTestId("citation-sort-pageindex"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("citation-copy-quote-1"));
    });
    assertDomNineLayerSolid(backdrop);

    // HKEX-only corpus state
    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={HKEX_CORPUS}
        activeSourceId="hk-0700-hkex"
        ticker="0700.HK"
      />,
    );
    assertDomNineLayerSolid(screen.getByTestId("citation-drawer-backdrop"));

    // Empty search / zero-sources state
    rerender(<CitationDrawer open onClose={vi.fn()} sources={[]} />);
    assertDomNineLayerSolid(screen.getByTestId("citation-drawer-backdrop"));
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Verification on ProvenanceSummaryBar (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — ProvenanceSummaryBar Behavioral RTL Verification (8 tests)", () => {
  it("13. displays verified citations count and explicit ragMetadata counts (including stringified numeric metadata)", () => {
    const { rerender } = render(
      <ProvenanceSummaryBar
        sources={MIXED_CORPUS}
        ragMetadata={{ page_index_hits: 5, hybrid_hits: 9, memory_hits: 3 }}
        onInspect={vi.fn()}
      />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    expect(within(bar).getByText("Verified Citations")).toBeInTheDocument();
    expect(within(bar).getByText("6")).toBeInTheDocument(); // 6 of 7 verified
    expect(within(bar).getByText("PageIndex Sections")).toBeInTheDocument();
    expect(within(bar).getByText("5")).toBeInTheDocument();
    expect(within(bar).getByText("Hybrid RAG Hits")).toBeInTheDocument();
    expect(within(bar).getByText("9")).toBeInTheDocument();
    expect(within(bar).getByText("Memory Context")).toBeInTheDocument();
    expect(within(bar).getByText("3")).toBeInTheDocument();

    // Numeric string keys from serialized JSONB metadata also parse cleanly
    rerender(
      <ProvenanceSummaryBar
        sources={MIXED_CORPUS}
        ragMetadata={{
          pageindex_sections: "7",
          hybrid_rrf_hits: "12",
          episodic_memory_hits: "4",
        }}
        onInspect={vi.fn()}
      />,
    );
    expect(within(bar).getByText("7")).toBeInTheDocument();
    expect(within(bar).getByText("12")).toBeInTheDocument();
    expect(within(bar).getByText("4")).toBeInTheDocument();
  });

  it("14. derives accurate PageIndex filing counts for US 10-K, HKEXnews, page-only, and section-only sources", () => {
    const filingFocusedSources: RichSource[] = [
      US_NVDA_10K,
      HKEX_TENCENT_FILING,
      {
        id: "page-only-ref",
        url: "https://www.sec.gov/Archives/edgar/data/1/page.htm",
        title: "Footnote Schedule",
        domain: "sec.gov",
        page_number: 19,
        section_path: null,
        verified: true,
      },
      {
        id: "section-only-ref",
        url: "https://www.reuters.com/excerpt",
        title: "Transcript Section Excerpt",
        domain: "reuters.com",
        section_path: "Q&A > Gross Margin",
        page_number: null,
        verified: true,
      },
      {
        ...WEB_NEWS_REUTERS,
        section_path: "",
        page_number: null,
      },
    ];

    render(
      <ProvenanceSummaryBar sources={filingFocusedSources} onInspect={vi.fn()} />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    const metricLabels = within(bar).getAllByText(
      /Verified Citations|PageIndex Sections|Hybrid RAG Hits|Memory Context/,
    );
    const values = metricLabels.map(
      (label) => label.previousElementSibling?.textContent?.trim() ?? "",
    );

    // 5 verified, 4 PageIndex, 1 Hybrid RRF (WEB_NEWS_REUTERS), 0 Memory
    expect(values).toEqual(["5", "4", "1", "0"]);
  });

  it("15. derives balanced source mix across Filings, Web News, Market/FRED, and Memory and fires onInspect CTA", () => {
    const onInspect = vi.fn();
    render(
      <ProvenanceSummaryBar sources={MIXED_CORPUS} onInspect={onInspect} />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    const metricLabels = within(bar).getAllByText(
      /Verified Citations|PageIndex Sections|Hybrid RAG Hits|Memory Context/,
    );
    const values = metricLabels.map(
      (label) => label.previousElementSibling?.textContent?.trim() ?? "",
    );

    // MIXED_CORPUS: 6 verified, 2 PageIndex (10-K + HKEX), 2 Hybrid RRF (Reuters + Rumor), 1 Memory
    expect(values).toEqual(["6", "2", "2", "1"]);

    const inspectBtn = screen.getByTestId("provenance-inspect-btn");
    expect(inspectBtn).toHaveTextContent("Inspect Evidence");
    expect(inspectBtn).toHaveClass("al-print-hide", "print:hidden");
    fireEvent.click(inspectBtn);
    expect(onInspect).toHaveBeenCalledTimes(1);
  });

  it("16. renders US (NVDA) provenance strip with solid Light/Dark editorial surfaces and brushed-gold CTA", () => {
    render(
      <ProvenanceSummaryBar
        sources={[
          US_NVDA_10K,
          WEB_NEWS_REUTERS,
          MARKET_YAHOO_SNAPSHOT,
          AGENT_MEMORY_EPISODE,
        ]}
        onInspect={vi.fn()}
      />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    expect(bar).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    );

    const iconTiles = Array.from(bar.querySelectorAll("span.size-7"));
    expect(iconTiles).toHaveLength(4);
    for (const tile of iconTiles) {
      expect(tile).toHaveClass(
        "border-[var(--al-outline)]",
        "bg-slate-50",
        "dark:bg-[#0f172a]",
      );
    }

    const inspectBtn = screen.getByTestId("provenance-inspect-btn");
    expect(inspectBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
  });

  it("17. pairs HKEX (0700.HK) ProvenanceSummaryBar with CitationDrawer seamlessly on Inspect Evidence click", () => {
    function HkexProvenanceHarness() {
      const [open, setOpen] = React.useState(false);
      return (
        <div>
          <ProvenanceSummaryBar
            sources={HKEX_CORPUS}
            ragMetadata={{ page_index_hits: 1, hybrid_hits: 1, memory_hits: 0 }}
            onInspect={() => setOpen(true)}
          />
          <CitationDrawer
            open={open}
            onClose={() => setOpen(false)}
            sources={HKEX_CORPUS}
            activeSourceId="hk-0700-hkex"
            ticker="0700.HK"
          />
        </div>
      );
    }

    render(<HkexProvenanceHarness />);

    const bar = screen.getByTestId("provenance-summary-bar");
    expect(within(bar).getByText("3")).toBeInTheDocument(); // 3 verified HKEX sources
    expect(
      screen.queryByRole("dialog", { name: /evidence & source provenance/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("provenance-inspect-btn"));

    const dialog = screen.getByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    expect(
      within(dialog).getAllByText(
        "Tencent Holdings (0700.HK) 2026 Interim Results Announcement",
      ).length,
    ).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getAllByText("p. 11").length).toBeGreaterThanOrEqual(1);
  });

  it("18. handles zero-source and single-unverified provenance fallbacks cleanly without NaN or errors", () => {
    const { rerender } = render(
      <ProvenanceSummaryBar sources={[]} onInspect={vi.fn()} />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    expect(within(bar).getAllByText("0")).toHaveLength(4);
    expect(bar.textContent).not.toContain("NaN");

    rerender(
      <ProvenanceSummaryBar
        sources={[UNVERIFIED_RUMOR]}
        ragMetadata={null}
        onInspect={vi.fn()}
      />,
    );
    const metricLabels = within(bar).getAllByText(
      /Verified Citations|PageIndex Sections|Hybrid RAG Hits|Memory Context/,
    );
    const values = metricLabels.map(
      (label) => label.previousElementSibling?.textContent?.trim() ?? "",
    );
    // 0 verified, 0 PageIndex, 1 Hybrid RRF, 0 Memory
    expect(values).toEqual(["0", "0", "1", "0"]);
  });

  it("19. enforces tabular-nums on all 4 counters, mobile 390×844 flex-wrap safety, and custom className merging", () => {
    render(
      <ProvenanceSummaryBar
        sources={MIXED_CORPUS}
        onInspect={vi.fn()}
        className="mt-6"
      />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    expect(bar).toHaveClass("min-w-0", "max-w-full", "flex-wrap", "mt-6");

    const metricLabels = within(bar).getAllByText(
      /Verified Citations|PageIndex Sections|Hybrid RAG Hits|Memory Context/,
    );
    expect(metricLabels).toHaveLength(4);
    for (const label of metricLabels) {
      const valueEl = label.previousElementSibling as HTMLElement | null;
      expect(valueEl).not.toBeNull();
      expect(valueEl?.className).toContain("tabular-nums");
    }

    const inspectBtn = screen.getByTestId("provenance-inspect-btn");
    expect(inspectBtn).toHaveClass(
      "min-w-0",
      "max-w-full",
      "shrink-0",
      "whitespace-nowrap",
    );
  });

  it("20. passes full 9-layer DOM audit and 0 nested interactives across US, HKEX, empty, and paired drawer states", () => {
    const { container, rerender } = render(
      <ProvenanceSummaryBar
        sources={MIXED_CORPUS}
        ragMetadata={{ page_index_hits: 2, hybrid_hits: 2, memory_hits: 1 }}
        onInspect={vi.fn()}
      />,
    );
    assertDomNineLayerSolid(container);

    rerender(
      <ProvenanceSummaryBar sources={HKEX_CORPUS} onInspect={vi.fn()} />,
    );
    assertDomNineLayerSolid(container);

    rerender(<ProvenanceSummaryBar sources={[]} onInspect={vi.fn()} />);
    assertDomNineLayerSolid(container);

    rerender(
      <div>
        <ProvenanceSummaryBar sources={HKEX_CORPUS} onInspect={vi.fn()} />
        <CitationDrawer
          open
          onClose={vi.fn()}
          sources={HKEX_CORPUS}
          activeSourceId="hk-0700-hkex"
          ticker="0700.HK"
        />
      </div>,
    );
    assertDomNineLayerSolid(container);
    assertDomNineLayerSolid(screen.getByTestId("citation-drawer-backdrop"));
  });
});
