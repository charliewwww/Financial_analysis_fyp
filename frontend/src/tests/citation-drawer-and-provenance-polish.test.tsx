/**
 * Cycle 212 — Track 212B (`269th` Vitest Suite, EXACTLY 20 focused tests):
 * `CitationDrawer` & `ProvenanceSummaryBar` Solid Opaque Light/Dark Surfaces,
 * High-Contrast Brushed-Gold Active Pills, Concise Editorial Copy & Mobile Craft:
 * - Behavioral RTL tests on `<CitationDrawer />` (12 tests):
 *   solid opaque drawer chrome & concise 5–10 word subtitle, category filter
 *   brushed-gold tabs, `PageIndex (N)` & `Verified only` toggle pills + Grounded/
 *   Unverified solid semantic badges, 3-lens sort (`Order` / `PageIndex First` /
 *   `Newest`), inspected `Copy quote` / per-card `Copy Quote` / `Copy All (.md)`
 *   solid emerald feedback (`bg-emerald-50 dark:bg-[#0d241b]`) with single Lucide
 *   `<Check />` & zero raw `✓`, keyboard prev/next + Escape + input guard, HKEX
 *   `0700.HK` filing citation parity + Ask Chat dispatch, 5-type semantic badges,
 *   concise empty search & zero-source states, mobile `390×844` wrapping & zero
 *   nested interactive controls
 * - Behavioral RTL tests on `<ProvenanceSummaryBar />` (4 tests):
 *   ragMetadata & derived counts, `onInspect` click + brushed-gold hover/focus,
 *   solid opaque card/icon surfaces + `className` merge, mobile safety & zero
 *   nested interactives
 * - Static source hygiene guards on `CitationDrawer.tsx` (4 tests):
 *   zero `.al-glass`, zero `backdrop-blur`, zero `color-mix`, zero `/10`/`/12`/
 *   `/15`/`/20`, zero translucent `/60`/`/70`/`/80`/`/85` surface fills, zero
 *   `dark:bg-(emerald|rose|red|amber|green)-950/`, solid semantic palette contract,
 *   zero private host paths / duplicate checkmarks, and zero synchronous `setState`
 *   in `useEffect`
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
  buildCitationAskChatPrompt,
  buildSingleCitationQuoteMarkdown,
  type RichSource,
} from "@/components/CitationDrawer";
import * as chatEvents from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

const CITATION_DRAWER_PATH = path.resolve(
  __dirname,
  "../components/CitationDrawer.tsx",
);

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const DARK_TRANSLUCENT_SEMANTIC_RE =
  /\bdark:bg-(?:emerald|rose|red|amber|green)-950\/\d+\b/;
const SEMANTIC_ALPHA_FILL_RE =
  /\bbg-(?:red|rose|amber|emerald|green)-500\/(?:10|12|15|20)\b/;
const TRANSLUCENT_SURFACE_FILL_RE =
  /\b(?:dark:|hover:)?bg-\[var\(--al-(?:surface-elevated|surface-card|gold-container)\)\]\/(?:30|60|70|80|85)\b/;
const BORDER_ALPHA_60_RE = /\bborder-\[var\(--al-outline\)\]\/60\b/;

const RICH_SOURCES: RichSource[] = [
  {
    id: "src-nvda-10q",
    url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-q1-fy27-10q.htm",
    title: "NVIDIA Q1 FY2027 Form 10-Q",
    domain: "sec.gov",
    source_type: "sec_filing",
    section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
    page_number: 14,
    quote:
      "Data Center revenue rose 42% YoY on rack-scale Blackwell shipments.",
    retrieval_method: "page_index",
    published: "2026-05-28",
    verified: true,
  },
  {
    id: "src-hkex-0700",
    url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0601/0700-interim.pdf",
    title: "Tencent 0700.HK 2026 Interim Filing",
    domain: "www1.hkexnews.hk",
    source_type: "hkex_filing",
    section_path: "MD&A > Cloud & AI Capex",
    page_number: 8,
    quote:
      "AI infrastructure capital expenditure expanded 55% YoY in Hong Kong reporting.",
    retrieval_method: "page_index",
    published: "2026-06-01",
    verified: true,
  },
  {
    id: "src-reuters-web",
    url: "https://www.reuters.com/technology/cowos-packaging-2026",
    title: "Reuters CoWoS Packaging Utilization Update",
    domain: "reuters.com",
    source_type: "web_news",
    quote: "Advanced packaging capacity remains fully booked through Q4.",
    retrieval_method: "hybrid_rrf",
    published: "2026-06-15",
    verified: true,
  },
  {
    id: "src-market-quote",
    url: "https://finance.yahoo.com/quote/NVDA",
    title: "NVDA Live Market Snapshot",
    domain: "finance.yahoo.com",
    source_type: "market_data",
    quote: "Spot closed above 20d SMA with 1.4x relative volume.",
    retrieval_method: "live_snapshot",
    published: "2026-06-14",
    verified: true,
  },
  {
    id: "src-fred-macro",
    url: "https://fred.stlouisfed.org/series/DGS10",
    title: "10-Year Treasury Yield (DGS10)",
    domain: "fred.stlouisfed.org",
    source_type: "fred_macro",
    quote: "10-year constant maturity Treasury yield eased 8 bps WoW.",
    retrieval_method: "live_snapshot",
    published: "2026-06-12",
    verified: true,
  },
  {
    id: "src-agent-memory",
    url: "",
    title: "Prior Supply Chain Episode (2026-06-04)",
    domain: "agent_memory",
    source_type: "episodic_memory",
    quote: "Prior BULLISH call gained +3.8%; confirm breakout volume > 1.0x.",
    retrieval_method: "episodic_memory",
    published: "2026-06-04",
    verified: true,
  },
  {
    id: "src-unverified-rumor",
    url: "https://channelwire.example/whisper-note",
    title: "Unverified Channel Whisper Note",
    domain: "channelwire.example",
    source_type: "web_news",
    quote: null,
    summary: undefined,
    retrieval_method: "hybrid_rrf",
    published: "invalid-date",
    verified: false,
  },
];

function countWords(text: string | null | undefined): number {
  const cleaned = (text ?? "").replace(/[—–·→←↗()]/g, " ").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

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

function assertGoldActive(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of GOLD_ACTIVE_CLASSES) {
    expect(cls).toContain(token);
  }
}

function assertZeroForbiddenSurfaceClasses(root: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  expect(root.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    expect(cls).not.toMatch(glassRe);
    expect(cls).not.toMatch(blurRe);
    expect(cls).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
    expect(cls).not.toMatch(SEMANTIC_ALPHA_FILL_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SURFACE_FILL_RE);
    expect(cls).not.toMatch(BORDER_ALPHA_60_RE);
    expect(styleAttr).not.toContain("color-mix");
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertNoDuplicateCheckmark(root: HTMLElement): void {
  for (const el of Array.from(root.querySelectorAll("button, span, div"))) {
    const text = el.textContent ?? "";
    expect(text).not.toContain(DOUBLE_CHECK);
    if (el.tagName === "BUTTON") {
      const hasRawCheck = text.includes("✓") || text.includes("✔");
      if (hasRawCheck) {
        const svgs = Array.from(el.querySelectorAll("svg"));
        const hasLucideCheck = svgs.some((svg) =>
          (svg.getAttribute("class") ?? "").includes("lucide-check"),
        );
        expect(hasLucideCheck).toBe(false);
      }
    }
  }
}

function getRenderedRowIndices(): number[] {
  return screen
    .getAllByTestId("citation-source-row")
    .map((el) => Number(el.getAttribute("data-source-idx")));
}

beforeEach(() => {
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. <CitationDrawer /> Behavioral RTL Tests (12 tests) ────────────────────

describe("CitationDrawer — solid opaque editorial polish & interactive behavior", () => {
  it("1. renders solid opaque drawer panel, concise 5–10 word subtitle, solid verified header pill, and brushed-gold inspected card with zero color-mix", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={RICH_SOURCES}
        activeSourceId="src-nvda-10q"
        activeLabel="SEC NVDA 10-Q · p.14"
        ragMetadata={{ page_index_hits: 2, hybrid_hits: 2, memory_hits: 1 }}
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    expect(dialog).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const subtitle = screen.getByTestId("citation-drawer-subtitle");
    const subtitleWords = countWords(subtitle.textContent);
    expect(subtitleWords).toBeGreaterThanOrEqual(5);
    expect(subtitleWords).toBeLessThanOrEqual(10);

    const verifiedPill = screen.getByTestId("citation-verified-header-pill");
    expect(verifiedPill).toHaveTextContent("6 Verified");
    expect(verifiedPill).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");

    const inspectedCard = screen.getByTestId("citation-inspected-card");
    expect(inspectedCard).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );
    expect(inspectedCard.getAttribute("style")).toBeNull();

    assertZeroForbiddenSurfaceClasses(dialog);
  });

  it("2. applies exclusive brushed-gold active styling across category filter tabs and filters sources accurately", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={RICH_SOURCES}
        activeSourceId="src-nvda-10q"
      />,
    );

    const allTab = screen.getByRole("tab", { name: /^all/i });
    const filingsTab = screen.getByRole("tab", { name: /filings/i });
    const webTab = screen.getByRole("tab", { name: /^web/i });
    const marketTab = screen.getByRole("tab", { name: /market\/macro/i });
    const memoryTab = screen.getByRole("tab", { name: /memory/i });

    assertGoldActive(allTab);
    expect(allTab).toHaveAttribute("aria-selected", "true");
    expect(allTab).toHaveAttribute("data-active", "true");
    expect(filingsTab).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");

    // Filings: indices [0, 1]
    fireEvent.click(filingsTab);
    assertGoldActive(filingsTab);
    expect(allTab).toHaveAttribute("aria-selected", "false");
    expect(allTab.className).not.toContain("bg-[#fef9eb]");
    expect(getRenderedRowIndices()).toEqual([0, 1]);

    // Web: indices [2, 6]
    fireEvent.click(webTab);
    assertGoldActive(webTab);
    expect(getRenderedRowIndices()).toEqual([2, 6]);

    // Market/Macro: indices [3, 4]
    fireEvent.click(marketTab);
    assertGoldActive(marketTab);
    expect(getRenderedRowIndices()).toEqual([3, 4]);

    // Memory: index [5]
    fireEvent.click(memoryTab);
    assertGoldActive(memoryTab);
    expect(getRenderedRowIndices()).toEqual([5]);
  });

  it("3. toggles PageIndex (N) & Verified only pills with brushed-gold styling and renders solid Grounded/Unverified status badges", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={RICH_SOURCES}
        activeSourceId="src-nvda-10q"
      />,
    );

    // Verified active source shows solid emerald Grounded badge
    const groundedBadge = screen.getByTestId("citation-inspected-status");
    expect(groundedBadge).toHaveTextContent("Grounded");
    expect(groundedBadge).toHaveClass(
      "bg-emerald-50",
      "text-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );

    // Click unverified source row -> solid rose Unverified badge
    fireEvent.click(
      screen.getByRole("button", { name: /unverified channel whisper note/i }),
    );
    const unverifiedBadge = screen.getByTestId("citation-inspected-status");
    expect(unverifiedBadge).toHaveTextContent("Unverified");
    expect(unverifiedBadge).toHaveClass(
      "bg-rose-50",
      "text-rose-800",
      "dark:bg-[#2a1219]",
      "dark:text-rose-300",
    );

    // Toggle PageIndex (2) pill -> brushed gold & strictly filing excerpts [0, 1]
    const pageIndexBtn = screen.getByTestId("citation-filter-pageindex");
    expect(pageIndexBtn).toHaveTextContent("PageIndex (2)");
    fireEvent.click(pageIndexBtn);
    assertGoldActive(pageIndexBtn);
    expect(pageIndexBtn).toHaveAttribute("aria-pressed", "true");
    expect(pageIndexBtn).toHaveAttribute("data-active", "true");
    expect(getRenderedRowIndices()).toEqual([0, 1]);

    // Toggle off PageIndex and enable Verified only -> drops index 6
    fireEvent.click(pageIndexBtn);
    const verifiedBtn = screen.getByTestId("citation-verified-only-btn");
    fireEvent.click(verifiedBtn);
    assertGoldActive(verifiedBtn);
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "true");
    expect(verifiedBtn).toHaveAttribute("data-active", "true");
    expect(getRenderedRowIndices()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
  });

  it("4. switches 3-lens sort pills (Order / PageIndex First / Newest) with exclusive brushed-gold active craft and exact row order", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={RICH_SOURCES}
        activeSourceId="src-reuters-web"
      />,
    );

    const orderBtn = screen.getByTestId("citation-sort-default");
    const pageIndexBtn = screen.getByTestId("citation-sort-pageindex");
    const newestBtn = screen.getByTestId("citation-sort-newest");

    assertGoldActive(orderBtn);
    expect(getRenderedRowIndices()).toEqual([0, 1, 2, 3, 4, 5, 6]);

    // PageIndex First: Tencent p.8 (idx 1), NVIDIA p.14 (idx 0), then non-PageIndex [2,3,4,5,6]
    fireEvent.click(pageIndexBtn);
    assertGoldActive(pageIndexBtn);
    expect(orderBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedRowIndices()).toEqual([1, 0, 2, 3, 4, 5, 6]);

    // Newest: 2026-06-15 (2), 06-14 (3), 06-12 (4), 06-04 (5), 06-01 (1), 05-28 (0), invalid-date (6)
    fireEvent.click(newestBtn);
    assertGoldActive(newestBtn);
    expect(pageIndexBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedRowIndices()).toEqual([2, 3, 4, 5, 1, 0, 6]);
  });

  it("5. copies inspected verbatim quote with solid emerald Light/Dark feedback, single Lucide <Check />, zero duplicate ✓, and 1800ms reset", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={RICH_SOURCES}
        activeSourceId="src-nvda-10q"
      />,
    );

    const copyBtn = screen.getByTestId("citation-inspected-copy-quote-btn");
    expect(copyBtn).toHaveTextContent("Copy quote");

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledWith(RICH_SOURCES[0].quote);
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveClass(
      "border-emerald-600",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
    expect(copyBtn.className).not.toMatch(SEMANTIC_ALPHA_FILL_RE);
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    assertNoDuplicateCheckmark(
      screen.getByRole("dialog", { name: /evidence & source provenance/i }),
    );

    act(() => {
      vi.advanceTimersByTime(1850);
    });
    expect(copyBtn).toHaveTextContent("Copy quote");
  });

  it("6. copies per-card Markdown quote with solid dark:bg-[#0d241b] feedback, single <Check />, zero duplicate ✓, and isolated sibling state", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={RICH_SOURCES}
        activeSourceId="src-nvda-10q"
      />,
    );

    const card0Btn = screen.getByTestId("citation-copy-quote-0");
    const card1Btn = screen.getByTestId("citation-copy-quote-1");

    await act(async () => {
      fireEvent.click(card0Btn);
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildSingleCitationQuoteMarkdown(RICH_SOURCES[0], 0),
    );
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");
    expect(card0Btn).toHaveAttribute("data-copied", "true");
    expect(card0Btn).toHaveTextContent("Copied");
    expect(card0Btn).toHaveClass(
      "border-emerald-600",
      "bg-[var(--al-green-bg)]",
      "text-[var(--al-green-fg)]",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
    expect(card0Btn.textContent).not.toContain("✓");
    expect(card0Btn.querySelectorAll("svg")).toHaveLength(1);

    // Sibling card remains idle
    expect(card1Btn).toHaveAttribute("data-copied", "false");
    expect(card1Btn).toHaveTextContent("Copy Quote");

    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(card0Btn).toHaveAttribute("data-copied", "false");
    expect(card0Btn).toHaveTextContent("Copy Quote");
  });

  it("7. exports Copy All (.md) with solid emerald Light/Dark confirmation, single <Check />, zero duplicate ✓, and filtered ledger content", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={RICH_SOURCES}
        activeSourceId="src-nvda-10q"
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: /filings/i }));
    fireEvent.click(screen.getByTestId("citation-verified-only-btn"));

    const copyAllBtn = screen.getByTestId("citation-copy-all-btn");
    await act(async () => {
      fireEvent.click(copyAllBtn);
    });

    const expectedMd = buildCitationsBundleMarkdown(
      [RICH_SOURCES[0], RICH_SOURCES[1]],
      undefined,
      { filterLabel: "Filings", verifiedOnly: true },
    );
    expect(copySpy).toHaveBeenCalledWith(expectedMd);
    expect(copyAllBtn).toHaveTextContent("Copied all");
    expect(copyAllBtn).toHaveClass(
      "border-emerald-600",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
    expect(copyAllBtn.className).not.toMatch(SEMANTIC_ALPHA_FILL_RE);
    expect(copyAllBtn.textContent).not.toContain("✓");
    expect(copyAllBtn.querySelectorAll("svg")).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(1850);
    });
    expect(copyAllBtn).toHaveTextContent("Copy All (.md)");
  });

  it("8. supports ArrowLeft/ArrowRight stepping, protects focused search input from arrow hijacking, and closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <CitationDrawer
        open
        onClose={onClose}
        sources={RICH_SOURCES}
        activeSourceId="src-nvda-10q"
      />,
    );

    const inspected = screen.getByTestId("citation-inspected-card");
    expect(within(inspected).getByText("1 / 7")).toBeInTheDocument();

    // ArrowRight -> source 2 (Tencent 0700.HK)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(inspected).getByText("2 / 7")).toBeInTheDocument();
    expect(
      within(inspected).getByText("Tencent 0700.HK 2026 Interim Filing"),
    ).toBeInTheDocument();

    // ArrowLeft -> source 1 (NVIDIA 10-Q)
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(within(inspected).getByText("1 / 7")).toBeInTheDocument();

    // ArrowLeft wraps to 7 / 7
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(within(inspected).getByText("7 / 7")).toBeInTheDocument();

    // Focused search input must suppress ArrowRight
    const searchInput = screen.getByLabelText(/filter sources/i);
    searchInput.focus();
    fireEvent.keyDown(searchInput, { key: "ArrowRight" });
    expect(within(inspected).getByText("7 / 7")).toBeInTheDocument();

    // Escape closes the drawer cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("9. delivers full HKEX 0700.HK filing parity with brushed-gold p. 8 badge, solid external link, and Ask Chat event dispatch", () => {
    const onClose = vi.fn();
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    render(
      <CitationDrawer
        open
        onClose={onClose}
        sources={RICH_SOURCES}
        activeSourceId="src-hkex-0700"
        ticker="0700.hk"
      />,
    );

    const inspected = screen.getByTestId("citation-inspected-card");
    expect(
      within(inspected).getByText("Tencent 0700.HK 2026 Interim Filing"),
    ).toBeInTheDocument();
    expect(within(inspected).getByText("www1.hkexnews.hk")).toBeInTheDocument();
    expect(within(inspected).getByText("Cloud & AI Capex")).toBeInTheDocument();

    const pageBadge = within(inspected).getByText("p. 8");
    assertGoldActive(pageBadge);

    const externalLink = within(inspected).getByRole("link", {
      name: /open original source/i,
    });
    expect(externalLink).toHaveAttribute("href", RICH_SOURCES[1].url);
    expect(externalLink).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    );
    expect(externalLink.className).not.toContain("/70");

    fireEvent.click(within(inspected).getByTestId("citation-ask-chat-btn"));
    expect(openChatSpy).toHaveBeenCalledWith({
      ticker: "0700.HK",
      prompt: buildCitationAskChatPrompt(RICH_SOURCES[1], "0700.HK"),
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("10. renders solid opaque semantic source-type pills (emerald, amber, gold, slate) and brushed-gold selected row surface", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={RICH_SOURCES}
        activeSourceId="src-nvda-10q"
      />,
    );

    const rows = screen.getAllByTestId("citation-source-row");
    // Row 0 is active -> brushed-gold solid fill
    expect(rows[0]).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );
    // Row 2 is inactive -> solid neutral slate fill
    expect(rows[2]).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");

    // Market Data row (idx 3) -> solid emerald pill
    const marketPill = within(rows[3]).getByText("Market Data");
    expect(marketPill).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");

    // FRED Macro row (idx 4) -> solid amber pill
    const macroPill = within(rows[4]).getByText("FRED Macro");
    expect(macroPill).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");

    // Web News row (idx 2) -> solid slate pill
    const webPill = within(rows[2]).getByText("Web News");
    expect(webPill).toHaveClass("bg-slate-100", "dark:bg-[#1e293b]");

    // Agent Memory row (idx 5) -> solid brushed-gold pill
    const memoryPill = within(rows[5]).getByText("Agent Memory");
    assertGoldActive(memoryPill);
  });

  it("11. renders concise 5–10 word empty-search & empty-source states on solid surfaces and recovers via Reset filters", () => {
    const { rerender } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={RICH_SOURCES}
        activeSourceId="src-nvda-10q"
      />,
    );

    fireEvent.change(screen.getByLabelText(/filter sources/i), {
      target: { value: "ZZZZ_NONEXISTENT_QUERY" },
    });

    const emptyBox = screen.getByTestId("citation-empty-state");
    expect(emptyBox).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");
    expect(screen.getByTestId("citation-copy-all-btn")).toBeDisabled();

    const filteredHelper = screen.getByTestId("citation-empty-helper");
    const filteredWords = countWords(filteredHelper.textContent);
    expect(filteredWords).toBeGreaterThanOrEqual(5);
    expect(filteredWords).toBeLessThanOrEqual(10);

    fireEvent.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(screen.getByText("All Sources (7/7)")).toBeInTheDocument();
    expect(screen.getByTestId("citation-copy-all-btn")).not.toBeDisabled();

    // Zero-sources empty state copy also stays crisp 5–10 words
    rerender(<CitationDrawer open onClose={vi.fn()} sources={[]} />);
    const zeroHelper = screen.getByTestId("citation-empty-helper");
    const zeroWords = countWords(zeroHelper.textContent);
    expect(zeroWords).toBeGreaterThanOrEqual(5);
    expect(zeroWords).toBeLessThanOrEqual(10);
  });

  it("12. enforces mobile 390×844 safe wrapping/break-words classes and zero nested interactives across idle and active states", () => {
    const longSource: RichSource = {
      id: "src-long-mobile",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/super-long-unbroken-filing-identifier-20260601.htm",
      title:
        "Quarterly_Form_10Q_Consolidated_Financial_Statements_SuperLongUnbrokenSegmentTitle",
      domain: "very-long-institutional-edgar-mirror.sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > ConsolidatedStatementsOfOperations > Revenue",
      page_number: 42,
      quote:
        "UnbrokenTokenForMobileOverflowGuardVerification2026Q1FY2027BlackwellRackRamp",
      retrieval_method: "page_index",
      verified: true,
    };

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[longSource, ...RICH_SOURCES]}
        activeSourceId="src-long-mobile"
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    expect(dialog).toHaveClass("min-w-0", "w-full", "max-w-lg", "overflow-x-hidden");

    const inspected = screen.getByTestId("citation-inspected-card");
    expect(inspected).toHaveClass("min-w-0", "max-w-full");
    expect(inspected.querySelector("h3")?.className).toContain("break-words");
    expect(inspected.querySelector("blockquote")?.className).toContain(
      "break-words",
    );

    const sortGroup = screen.getByTestId("citation-sort-group");
    expect(sortGroup).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    assertZeroNestedInteractives(dialog);
    assertZeroForbiddenSurfaceClasses(dialog);

    // Re-check after activating filters & sort
    fireEvent.click(screen.getByTestId("citation-filter-pageindex"));
    fireEvent.click(screen.getByTestId("citation-sort-pageindex"));
    assertZeroNestedInteractives(dialog);
    assertZeroForbiddenSurfaceClasses(dialog);
  });
});

// ── 2. <ProvenanceSummaryBar /> Behavioral RTL Tests (4 tests) ───────────────

describe("ProvenanceSummaryBar — counts, inspect CTA, brushed-gold & solid surfaces", () => {
  it("13. renders explicit ragMetadata counts and derives accurate fallback counts when ragMetadata is omitted", () => {
    const { rerender } = render(
      <ProvenanceSummaryBar
        sources={RICH_SOURCES}
        ragMetadata={{ page_index_hits: 9, hybrid_hits: 11, memory_hits: 4 }}
        onInspect={vi.fn()}
      />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    expect(within(bar).getByText("Verified Citations")).toBeInTheDocument();
    expect(within(bar).getByText("6")).toBeInTheDocument();
    expect(within(bar).getByText("PageIndex Sections")).toBeInTheDocument();
    expect(within(bar).getByText("9")).toBeInTheDocument();
    expect(within(bar).getByText("Hybrid RAG Hits")).toBeInTheDocument();
    expect(within(bar).getByText("11")).toBeInTheDocument();
    expect(within(bar).getByText("Memory Context")).toBeInTheDocument();
    expect(within(bar).getByText("4")).toBeInTheDocument();

    // Without ragMetadata: derives 6 verified, 2 PageIndex, 2 Hybrid RRF, 1 Memory
    rerender(
      <ProvenanceSummaryBar sources={RICH_SOURCES} onInspect={vi.fn()} />,
    );
    expect(within(bar).getByText("6")).toBeInTheDocument();
    expect(within(bar).getAllByText("2")).toHaveLength(2);
    expect(within(bar).getByText("1")).toBeInTheDocument();
  });

  it("14. triggers onInspect on click and applies crisp solid brushed-gold hover & focus styling on Inspect Evidence", () => {
    const onInspect = vi.fn();
    render(
      <ProvenanceSummaryBar
        sources={RICH_SOURCES}
        ragMetadata={{ page_index_hits: 2, hybrid_hits: 2, memory_hits: 1 }}
        onInspect={onInspect}
      />,
    );

    const inspectBtn = screen.getByTestId("provenance-inspect-btn");
    expect(inspectBtn).toHaveTextContent("Inspect Evidence");
    assertGoldActive(inspectBtn);
    expect(inspectBtn.className).toContain("hover:bg-[#fdf2cc]");
    expect(inspectBtn.className).toContain("dark:hover:bg-[#2e2410]");
    expect(inspectBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(inspectBtn.className).not.toContain("/50");
    expect(inspectBtn.className).not.toContain("/60");
    expect(inspectBtn.className).not.toContain("/40");

    fireEvent.click(inspectBtn);
    expect(onInspect).toHaveBeenCalledTimes(1);
  });

  it("15. renders solid opaque root card and recessed icon tiles while merging custom className", () => {
    render(
      <ProvenanceSummaryBar
        sources={RICH_SOURCES}
        onInspect={vi.fn()}
        className="mt-4"
      />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    expect(bar).toHaveClass("bg-white", "dark:bg-[#161e2e]", "mt-4");

    const iconBoxes = Array.from(bar.querySelectorAll("span.size-7"));
    expect(iconBoxes).toHaveLength(4);
    for (const box of iconBoxes) {
      expect(box).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]", "shrink-0");
    }

    assertZeroForbiddenSurfaceClasses(bar);
  });

  it("16. maintains mobile 390×844 wrap safety and zero nested interactive controls on ProvenanceSummaryBar", () => {
    render(
      <ProvenanceSummaryBar sources={RICH_SOURCES} onInspect={vi.fn()} />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    expect(bar).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const inspectBtn = screen.getByTestId("provenance-inspect-btn");
    expect(inspectBtn).toHaveClass(
      "min-w-0",
      "max-w-full",
      "shrink-0",
      "whitespace-nowrap",
    );

    assertZeroNestedInteractives(bar);
    assertZeroForbiddenSurfaceClasses(bar);
  });
});

// ── 3. Static Source Hygiene Guards on CitationDrawer.tsx (4 tests) ──────────

describe("CitationDrawer.tsx — static source hygiene & React 19 craft guards", () => {
  it("17. enforces zero .al-glass, zero backdrop-blur, zero color-mix, zero /10|/12|/15|/20, zero translucent /60|/70|/80|/85 fills, and zero dark:bg-*-950/", () => {
    const raw = fs.readFileSync(CITATION_DRAWER_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    expect(stripped).not.toMatch(new RegExp(`\\b${FORBIDDEN_GLASS}\\b`));
    expect(stripped).not.toMatch(new RegExp(`\\b${FORBIDDEN_BLUR}\\b`));
    expect(stripped).not.toContain("color-mix(");
    expect(stripped).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
    expect(stripped).not.toMatch(SEMANTIC_ALPHA_FILL_RE);
    expect(stripped).not.toMatch(TRANSLUCENT_SURFACE_FILL_RE);
    expect(stripped).not.toMatch(BORDER_ALPHA_60_RE);
    expect(stripped).not.toContain("--al-surface-card");
    expect(stripped).not.toContain("--al-gold-container");
  });

  it("18. locks solid opaque editorial Light/Dark surface palettes and explicit brushed-gold active tokens in source", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(CITATION_DRAWER_PATH, "utf8"),
    );

    for (const token of [
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
      "bg-amber-50",
      "dark:bg-[#241d0c]",
      "bg-rose-50",
      "dark:bg-[#2a1219]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:text-[#f5d57a]",
      "bg-white",
      "dark:bg-[#161e2e]",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
    ]) {
      expect(stripped).toContain(token);
    }
  });

  it("19. enforces zero private host paths and zero raw checkmark characters beside Lucide <Check />", () => {
    const raw = fs.readFileSync(CITATION_DRAWER_PATH, "utf8");

    expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
    expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
    expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
    expect(raw).not.toContain(FORBIDDEN_HANDLE);
    expect(raw).not.toContain(DOUBLE_CHECK);
    expect(raw).not.toContain("✓");
    expect(raw).not.toContain("✔");
  });

  it("20. enforces zero synchronous setState calls inside useEffect blocks in CitationDrawer.tsx", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(CITATION_DRAWER_PATH, "utf8"),
    );
    const effectBodies = extractUseEffectBodies(stripped);
    expect(effectBodies.length).toBeGreaterThanOrEqual(2);

    for (const body of effectBodies) {
      // Remove nested event-handler function bodies (keyboard listeners are async callbacks)
      const withoutHandlers = body.replace(
        /function\s+\w+\s*\([^)]*\)\s*\{[\s\S]*?\n\s*\}/g,
        "",
      );
      expect(withoutHandlers).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });
});
