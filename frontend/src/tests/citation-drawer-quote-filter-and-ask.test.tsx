/**
 * 210th Vitest suite — Cycle 191 Track 191A (20 focused tests):
 * - Pure unit tests (4) for `hasSourceQuote`
 * - Pure unit tests (6) for `buildCitationAskChatPrompt`
 * - Component tests (5) for conditional `With Quote (N)` filter toggle
 * - Component tests (5) for 1-Click `Ask Chat on Source` & editorial guardrails
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CitationDrawer,
  buildCitationAskChatPrompt,
  hasSourceQuote,
  type RichSource,
} from "@/components/CitationDrawer";
import * as chatEvents from "@/lib/chat-events";
import type { DeskSoundCue } from "@/lib/desk-audio";

const mockPlayDeskSound = vi.fn<(cue: DeskSoundCue) => boolean>(() => true);

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: (...args: Parameters<typeof actual.playDeskSound>) =>
      mockPlayDeskSound(...args),
  };
});

const FORBIDDEN_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`, "i");
const FORBIDDEN_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`, "i");

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  mockPlayDeskSound.mockClear();
});

const MIXED_QUOTE_SOURCES: RichSource[] = [
  {
    id: "src-filing-quoted",
    url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    title: "NVIDIA Q1 FY2027 Form 10-Q",
    domain: "sec.gov",
    source_type: "sec_filing",
    section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
    page_number: 14,
    quote: "Data Center revenue expanded 42% YoY driven by rack-scale Blackwell shipments.",
    retrieval_method: "page_index",
    published: "2026-05-28",
    verified: true,
  },
  {
    id: "src-web-no-quote",
    url: "https://www.reuters.com/technology/foundry-update-2026",
    title: "Reuters Foundry Allocation Flash",
    domain: "reuters.com",
    source_type: "web_news",
    quote: null,
    summary: "   ",
    retrieval_method: "hybrid_rrf",
    published: "2026-06-11",
    verified: true,
  },
  {
    id: "src-summary-fallback",
    url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0601/0700.pdf",
    title: "Tencent 0700.HK Interim Filing",
    domain: "www1.hkexnews.hk",
    source_type: "hkex_filing",
    section_path: "MD&A > Cloud Infrastructure",
    page_number: 6,
    quote: undefined,
    summary: "Cloud and AI capital expenditure rose 55% YoY in the quarter.",
    retrieval_method: "page_index",
    published: "2026-06-01",
    verified: true,
  },
  {
    id: "src-unverified-quoted",
    url: "https://marketwire.example/channel-check",
    title: "Unverified Supply Chain Channel Check",
    domain: "marketwire.example",
    source_type: "web_news",
    quote: "Distributors report extended lead times for advanced substrate packages.",
    retrieval_method: "hybrid_rrf",
    published: "2026-06-12",
    verified: false,
  },
  {
    id: "src-memory-no-url-no-quote",
    url: "",
    title: "Prior Analyst Memory Stub",
    domain: "agent_memory",
    source_type: "episodic_memory",
    quote: "",
    summary: "Ignored because empty quote takes precedence over summary",
    retrieval_method: "episodic_memory",
    published: "2026-06-05",
    verified: true,
  },
];

function getRenderedRowIndices(): number[] {
  return screen
    .getAllByTestId("citation-source-row")
    .map((el) => Number(el.getAttribute("data-source-idx")));
}

// ── 1. Pure unit tests: hasSourceQuote (4 tests) ─────────────────────────────

describe("hasSourceQuote (pure helper)", () => {
  it("returns true when quote contains non-empty trimmed text", () => {
    expect(
      hasSourceQuote({
        url: "https://sec.gov/10q",
        title: "Form 10-Q",
        domain: "sec.gov",
        quote: "  Gross margin reached 74.8% in Q1.\n  ",
      }),
    ).toBe(true);
  });

  it("falls back to summary when quote is null or undefined and returns true for non-empty summary", () => {
    expect(
      hasSourceQuote({
        url: "https://reuters.com/a",
        title: "Reuters Flash",
        domain: "reuters.com",
        quote: null,
        summary: "CoWoS capacity remains sold out through year-end.",
      }),
    ).toBe(true);

    expect(
      hasSourceQuote({
        url: "https://reuters.com/b",
        title: "Reuters Note",
        domain: "reuters.com",
        quote: undefined,
        summary: "  Hyperscaler capex guidance increased. ",
      }),
    ).toBe(true);
  });

  it("returns false when quote is empty string or whitespace-only even if summary exists", () => {
    expect(
      hasSourceQuote({
        url: "https://example.com/empty",
        title: "Empty Quote Precedence",
        domain: "example.com",
        quote: "",
        summary: "Summary not shown by drawer when quote is empty string",
      }),
    ).toBe(false);

    expect(
      hasSourceQuote({
        url: "https://example.com/spaces",
        title: "Whitespace Quote Precedence",
        domain: "example.com",
        quote: "   \n\t  ",
        summary: "Summary not shown by drawer when quote is whitespace",
      }),
    ).toBe(false);
  });

  it("returns false when both quote and summary are missing, null, empty, or whitespace", () => {
    expect(
      hasSourceQuote({
        url: "https://example.com/none",
        title: "No Excerpt",
        domain: "example.com",
      }),
    ).toBe(false);

    expect(
      hasSourceQuote({
        url: "https://example.com/nulls",
        title: "Null Excerpt",
        domain: "example.com",
        quote: null,
        summary: undefined,
      }),
    ).toBe(false);

    expect(
      hasSourceQuote({
        url: "https://example.com/blank-summary",
        title: "Blank Summary",
        domain: "example.com",
        quote: null,
        summary: "  \r\n\t ",
      }),
    ).toBe(false);
  });
});

// ── 2. Pure unit tests: buildCitationAskChatPrompt (6 tests) ─────────────────

describe("buildCitationAskChatPrompt (pure helper)", () => {
  it("formats full provenance with normalized uppercase US/HKEX ticker, section path, p. X, domain, date, excerpt, and verification request", () => {
    const usPrompt = buildCitationAskChatPrompt(MIXED_QUOTE_SOURCES[0], "  nvda ");
    expect(usPrompt).toContain("NVDA");
    expect(usPrompt).toContain("NVIDIA Q1 FY2027 Form 10-Q");
    expect(usPrompt).toContain("Part I > Item 2 — MD&A > Data Center Revenue");
    expect(usPrompt).toContain("p. 14");
    expect(usPrompt).toContain("sec.gov");
    expect(usPrompt).toContain("2026-05-28");
    expect(usPrompt).toContain(
      "Data Center revenue expanded 42% YoY driven by rack-scale Blackwell shipments.",
    );
    expect(usPrompt.toLowerCase()).toContain("verify");
    expect(usPrompt.toLowerCase()).toContain("supports or challenges");
    expect(usPrompt).not.toMatch(/[\r\n]/);

    // Also verifies HKEX ticker normalization and page_number: 0 handling
    const hkPrompt = buildCitationAskChatPrompt(
      {
        ...MIXED_QUOTE_SOURCES[2],
        page_number: 0,
      },
      " 0700.hk ",
    );
    expect(hkPrompt).toContain("0700.HK");
    expect(hkPrompt).toContain("p. 0");
    expect(hkPrompt).toContain("MD&A > Cloud Infrastructure");
  });

  it("omits ticker cleanly when ticker is undefined, null, or whitespace-only", () => {
    const promptUndefined = buildCitationAskChatPrompt(MIXED_QUOTE_SOURCES[0]);
    const promptNull = buildCitationAskChatPrompt(MIXED_QUOTE_SOURCES[0], null);
    const promptBlank = buildCitationAskChatPrompt(MIXED_QUOTE_SOURCES[0], "   \t ");

    expect(promptUndefined).toBe(promptNull);
    expect(promptNull).toBe(promptBlank);
    expect(promptUndefined).toMatch(/^Verify this source: NVIDIA Q1 FY2027 Form 10-Q/);
    expect(promptUndefined).toContain("supports or challenges the thesis.");
    expect(promptUndefined).not.toContain("  ");
  });

  it("falls back from blank title to domain (without duplicating domain) and to 'Untitled source' when both are missing", () => {
    const domainFallback = buildCitationAskChatPrompt(
      {
        url: "https://reuters.com/flash",
        title: "   ",
        domain: "reuters.com",
        published: "2026-06-14",
      },
      "NVDA",
    );
    expect(domainFallback).toContain("reuters.com (2026-06-14)");
    expect(domainFallback).not.toContain("reuters.com (reuters.com");

    const untitledFallback = buildCitationAskChatPrompt({
      url: "",
      title: "",
      domain: "   ",
    });
    expect(untitledFallback).toContain("Untitled source");
    expect(untitledFallback).not.toContain("()");
  });

  it("truncates excerpts over 180 chars cleanly to <= 180 chars while keeping <= 180-char quotes intact", () => {
    const exact180 = "A".repeat(180);
    const exactPrompt = buildCitationAskChatPrompt(
      {
        url: "https://sec.gov/exact",
        title: "Exact Length Filing",
        domain: "sec.gov",
        quote: exact180,
      },
      "NVDA",
    );
    const exactMatch = exactPrompt.match(/"([^"]+)"/);
    expect(exactMatch).not.toBeNull();
    expect(exactMatch?.[1]).toBe(exact180);
    expect(exactMatch?.[1].length).toBe(180);

    const longProse =
      "Management noted that hyperscaler inference cluster deployments accelerated sharply across North America and Asia-Pacific data centers while liquid-cooled rack yields improved sequentially throughout the entire fiscal quarter and supply visibility extended well into next year.";
    expect(longProse.length).toBeGreaterThan(220);

    const longPrompt = buildCitationAskChatPrompt(
      {
        url: "https://sec.gov/long",
        title: "Long Prose Filing",
        domain: "sec.gov",
        quote: longProse,
      },
      "NVDA",
    );
    const longMatch = longPrompt.match(/"([^"]+)"/);
    expect(longMatch).not.toBeNull();
    expect(longMatch?.[1].length).toBeLessThanOrEqual(180);
    expect(longMatch?.[1].endsWith("…")).toBe(true);

    // Unbroken 240-char token must also strictly stay <= 180 chars
    const unbrokenPrompt = buildCitationAskChatPrompt({
      url: "https://sec.gov/token",
      title: "Unbroken Token Filing",
      domain: "sec.gov",
      quote: "X".repeat(240),
    });
    const unbrokenMatch = unbrokenPrompt.match(/"([^"]+)"/);
    expect(unbrokenMatch).not.toBeNull();
    expect(unbrokenMatch?.[1].length).toBe(180);
    expect(unbrokenMatch?.[1].endsWith("…")).toBe(true);
  });

  it("omits excerpt clause when hasSourceQuote is false and uses summary when quote is null/undefined", () => {
    const noQuotePrompt = buildCitationAskChatPrompt(MIXED_QUOTE_SOURCES[1], "TSM");
    expect(noQuotePrompt).not.toContain("excerpt:");
    expect(noQuotePrompt).not.toContain('"');
    expect(noQuotePrompt).toContain("Reuters Foundry Allocation Flash");

    const summaryPrompt = buildCitationAskChatPrompt(MIXED_QUOTE_SOURCES[2], "0700.HK");
    expect(summaryPrompt).toContain(
      'excerpt: "Cloud and AI capital expenditure rose 55% YoY in the quarter."',
    );
  });

  it("strips newlines, tabs, and excessive whitespace across all fields to guarantee a single-line prompt", () => {
    const messyPrompt = buildCitationAskChatPrompt(
      {
        url: "https://sec.gov/messy",
        title: "NVIDIA\r\n  Form   10-K\tAnnual   Report",
        domain: "  sec.gov\n ",
        section_path: "Part I\n >  Item 1A\t / Risk   Factors",
        page_number: 22,
        published: " 2026-03-01\n ",
        quote: "Supply   chain\r\nconcentration\t\tposes   execution\n\nrisks.",
      },
      "  nvda\n ",
    );

    expect(messyPrompt).not.toMatch(/[\r\n\t]/);
    expect(messyPrompt).not.toMatch(/\s{2,}/);
    expect(messyPrompt).toContain("NVDA");
    expect(messyPrompt).toContain("NVIDIA Form 10-K Annual Report");
    expect(messyPrompt).toContain("Part I > Item 1A > Risk Factors · p. 22 · sec.gov · 2026-03-01");
    expect(messyPrompt).toContain('"Supply chain concentration poses execution risks."');
  });
});

// ── 3. Component tests: Conditional With Quote (N) Filter Toggle (5 tests) ───

describe("CitationDrawer — Conditional With Quote (N) filter toggle", () => {
  it("renders citation-has-quote-btn beside Verified/PageIndex ONLY for mixed sources and hides for all-quoted or zero-quoted sets", () => {
    const { rerender } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_QUOTE_SOURCES}
        activeSourceId="src-filing-quoted"
      />,
    );

    const verifiedBtn = screen.getByTestId("citation-verified-only-btn");
    const pageIndexBtn = screen.getByTestId("citation-filter-pageindex");
    const quoteBtn = screen.getByTestId("citation-has-quote-btn");

    expect(quoteBtn).toHaveTextContent("With Quote (3)");
    expect(quoteBtn).toHaveAttribute("aria-pressed", "false");
    expect(quoteBtn).toHaveAttribute("data-active", "false");
    expect(quoteBtn.querySelector("svg")).not.toBeNull();
    expect(quoteBtn.parentElement).toBe(verifiedBtn.parentElement);
    expect(pageIndexBtn.nextElementSibling).toBe(quoteBtn);

    // All sources quoted -> button hidden
    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[MIXED_QUOTE_SOURCES[0], MIXED_QUOTE_SOURCES[2], MIXED_QUOTE_SOURCES[3]]}
        activeSourceId="src-filing-quoted"
      />,
    );
    expect(screen.queryByTestId("citation-has-quote-btn")).not.toBeInTheDocument();

    // Zero sources quoted -> button hidden
    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[MIXED_QUOTE_SOURCES[1], MIXED_QUOTE_SOURCES[4]]}
        activeSourceId="src-web-no-quote"
      />,
    );
    expect(screen.queryByTestId("citation-has-quote-btn")).not.toBeInTheDocument();
  });

  it("toggles With Quote with solid brushed-gold Light/Dark styling, fires 'tick', filters rows, and narrows stepper", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_QUOTE_SOURCES}
        activeSourceId="src-filing-quoted"
      />,
    );

    const quoteBtn = screen.getByTestId("citation-has-quote-btn");
    const inspected = screen.getByRole("region", { name: /inspected source/i });

    expect(screen.getByText("All Sources (5/5)")).toBeInTheDocument();
    expect(within(inspected).getByText("1 / 5")).toBeInTheDocument();

    // Activate With Quote
    fireEvent.click(quoteBtn);

    expect(mockPlayDeskSound).toHaveBeenCalledTimes(1);
    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    expect(quoteBtn).toHaveAttribute("aria-pressed", "true");
    expect(quoteBtn).toHaveAttribute("data-active", "true");
    expect(quoteBtn.className).toContain("border-[var(--al-gold)]");
    expect(quoteBtn.className).toContain("bg-[#fef9eb]");
    expect(quoteBtn.className).toContain("text-[#7c5a00]");
    expect(quoteBtn.className).toContain("dark:bg-[#241d0c]");
    expect(quoteBtn.className).toContain("dark:text-[#f5d57a]");

    // Rows strictly match quoted indices [0, 2, 3]; stepper reflects 1 / 3
    expect(screen.getByText("All Sources (3/5)")).toBeInTheDocument();
    expect(getRenderedRowIndices()).toEqual([0, 2, 3]);
    expect(within(inspected).getByText("1 / 3")).toBeInTheDocument();

    // Toggle off restores full 5/5 list
    fireEvent.click(quoteBtn);
    expect(mockPlayDeskSound).toHaveBeenCalledTimes(2);
    expect(quoteBtn).toHaveAttribute("aria-pressed", "false");
    expect(quoteBtn).toHaveAttribute("data-active", "false");
    expect(screen.getByText("All Sources (5/5)")).toBeInTheDocument();
    expect(getRenderedRowIndices()).toEqual([0, 1, 2, 3, 4]);
  });

  it("composes With Quote with Verified only, PageIndex, Category, Search, and resets cleanly via Reset filters", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_QUOTE_SOURCES}
        activeSourceId="src-filing-quoted"
      />,
    );

    // 1. With Quote (3/5: idx 0, 2, 3)
    fireEvent.click(screen.getByTestId("citation-has-quote-btn"));
    expect(getRenderedRowIndices()).toEqual([0, 2, 3]);

    // 2. Compose with Verified only -> drops unverified idx 3, leaving [0, 2]
    fireEvent.click(screen.getByTestId("citation-verified-only-btn"));
    expect(screen.getByText("All Sources (2/5)")).toBeInTheDocument();
    expect(getRenderedRowIndices()).toEqual([0, 2]);

    // 3. Compose with PageIndex -> still [0, 2]; Sort PageIndex First -> [2 (p.6), 0 (p.14)]
    fireEvent.click(screen.getByTestId("citation-filter-pageindex"));
    fireEvent.click(screen.getByTestId("citation-sort-pageindex"));
    expect(getRenderedRowIndices()).toEqual([2, 0]);

    // 4. Switch to Memory tab -> 0/5 matches empty state; click Reset filters
    fireEvent.click(screen.getByRole("tab", { name: /memory/i }));
    expect(screen.getByText("All Sources (0/5)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(screen.getByText("All Sources (5/5)")).toBeInTheDocument();
    expect(screen.getByTestId("citation-has-quote-btn")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("citation-has-quote-btn")).toHaveAttribute("data-active", "false");
    expect(screen.getByTestId("citation-verified-only-btn")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("citation-filter-pageindex")).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedRowIndices()).toEqual([0, 1, 2, 3, 4]);
  });

  it("auto-clears active With Quote filter without stuck empty state when sources update to zero-quoted or all-quoted", () => {
    const { rerender } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_QUOTE_SOURCES}
        activeSourceId="src-filing-quoted"
      />,
    );

    fireEvent.click(screen.getByTestId("citation-has-quote-btn"));
    expect(screen.getByText("All Sources (3/5)")).toBeInTheDocument();

    // Update to zero-quoted sources: effectiveHasQuoteOnly auto-resets -> 2/2 visible (NOT 0/2!)
    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[MIXED_QUOTE_SOURCES[1], MIXED_QUOTE_SOURCES[4]]}
        activeSourceId="src-web-no-quote"
      />,
    );
    expect(screen.queryByTestId("citation-has-quote-btn")).not.toBeInTheDocument();
    expect(screen.getByText("All Sources (2/2)")).toBeInTheDocument();
    expect(getRenderedRowIndices()).toEqual([0, 1]);

    // Update to all-quoted sources: button stays hidden and all 2/2 are visible
    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[MIXED_QUOTE_SOURCES[0], MIXED_QUOTE_SOURCES[2]]}
        activeSourceId="src-filing-quoted"
      />,
    );
    expect(screen.queryByTestId("citation-has-quote-btn")).not.toBeInTheDocument();
    expect(screen.getByText("All Sources (2/2)")).toBeInTheDocument();
  });

  it("appends 'With Quote' to Copy All (.md) heading filterLabel and exports only matching quoted sources", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_QUOTE_SOURCES}
        activeSourceId="src-filing-quoted"
      />,
    );

    // Standalone With Quote export
    fireEvent.click(screen.getByTestId("citation-has-quote-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("citation-copy-all-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const quoteOnlyMd = writeText.mock.calls[0][0] as string;
    expect(quoteOnlyMd.split("\n")[0]).toBe(
      "# Grounded Citation Provenance Ledger (With Quote)",
    );
    expect(quoteOnlyMd).toContain("NVIDIA Q1 FY2027 Form 10-Q");
    expect(quoteOnlyMd).toContain("Tencent 0700.HK Interim Filing");
    expect(quoteOnlyMd).toContain("Unverified Supply Chain Channel Check");
    expect(quoteOnlyMd).not.toContain("Reuters Foundry Allocation Flash");
    expect(quoteOnlyMd).not.toContain("Prior Analyst Memory Stub");

    // Composed Filings + PageIndex + With Quote + Verified Only export
    fireEvent.click(screen.getByRole("tab", { name: /filings/i }));
    fireEvent.click(screen.getByTestId("citation-filter-pageindex"));
    fireEvent.click(screen.getByTestId("citation-verified-only-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("citation-copy-all-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(2);
    const composedMd = writeText.mock.calls[1][0] as string;
    expect(composedMd.split("\n")[0]).toBe(
      "# Grounded Citation Provenance Ledger (Filings · PageIndex · With Quote · Verified Only)",
    );
    expect(composedMd).not.toContain("Unverified Supply Chain Channel Check");
  });
});

// ── 4. Component tests: 1-Click Ask Chat on Source & Guardrails (5 tests) ────

describe("CitationDrawer — 1-Click Ask Chat on Source & craft guardrails", () => {
  it("renders Ask Chat on Source beside Open original source with MessageSquareText icon, print-hide, mobile-safe, and brushed-gold classes", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_QUOTE_SOURCES}
        activeSourceId="src-filing-quoted"
        ticker="NVDA"
      />,
    );

    const inspected = screen.getByRole("region", { name: /inspected source/i });
    const askBtn = within(inspected).getByTestId("citation-ask-chat-btn");
    const openLink = within(inspected).getByRole("link", {
      name: /open original source/i,
    });

    expect(askBtn).toHaveTextContent("Ask Chat on Source");
    expect(askBtn.querySelector("svg")).not.toBeNull();
    expect(askBtn.parentElement).toBe(openLink.parentElement);
    expect(askBtn.nextElementSibling).toBe(openLink);

    expect(askBtn).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "shrink-0",
      "whitespace-nowrap",
    );
    expect(askBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(askBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(askBtn.className).not.toContain("/50");
    expect(askBtn.parentElement?.className).toContain("flex-wrap");
    expect(askBtn.parentElement?.className).toContain("min-w-0");
    expect(askBtn.parentElement?.className).toContain("max-w-full");
  });

  it("still renders Ask Chat on Source footer when active source URL is missing or non-http while hiding Open original source", () => {
    const invalidUrlSource: RichSource = {
      id: "src-invalid-url",
      url: "javascript:alert(1)",
      title: "Internal Desk Memo Excerpt",
      domain: "desk.internal",
      quote: "Margin expansion trajectory remains intact.",
      verified: true,
    };

    const { rerender } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[MIXED_QUOTE_SOURCES[4]]}
        activeSourceId="src-memory-no-url-no-quote"
        ticker="NVDA"
      />,
    );

    const inspectedMissing = screen.getByRole("region", { name: /inspected source/i });
    expect(within(inspectedMissing).getByTestId("citation-ask-chat-btn")).toBeInTheDocument();
    expect(
      within(inspectedMissing).queryByRole("link", { name: /open original source/i }),
    ).not.toBeInTheDocument();

    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[invalidUrlSource]}
        activeSourceId="src-invalid-url"
        ticker="NVDA"
      />,
    );

    const inspectedInvalid = screen.getByRole("region", { name: /inspected source/i });
    expect(within(inspectedInvalid).getByTestId("citation-ask-chat-btn")).toBeInTheDocument();
    expect(
      within(inspectedInvalid).queryByRole("link", { name: /open original source/i }),
    ).not.toBeInTheDocument();
  });

  it("dispatches OPEN_EVIDENCE_CHAT_EVENT with normalized ticker + built prompt, plays 'tick', and calls onClose()", () => {
    const onClose = vi.fn();
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const receivedDetails: Array<
      chatEvents.OpenEvidenceChatDetail & { prompt?: string }
    > = [];
    const listener = (event: Event) => {
      receivedDetails.push(
        (event as CustomEvent<chatEvents.OpenEvidenceChatDetail & { prompt?: string }>)
          .detail,
      );
    };
    window.addEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <CitationDrawer
          open
          onClose={onClose}
          sources={MIXED_QUOTE_SOURCES}
          activeSourceId="src-filing-quoted"
          ticker="  nvda "
        />,
      );

      fireEvent.click(screen.getByTestId("citation-ask-chat-btn"));

      const expectedPrompt = buildCitationAskChatPrompt(
        MIXED_QUOTE_SOURCES[0],
        "NVDA",
      );
      expect(openChatSpy).toHaveBeenCalledTimes(1);
      expect(openChatSpy).toHaveBeenCalledWith({
        ticker: "NVDA",
        prompt: expectedPrompt,
      });
      expect(receivedDetails).toHaveLength(1);
      expect(receivedDetails[0]).toEqual({
        ticker: "NVDA",
        prompt: expectedPrompt,
      });
      expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("tracks the newly selected source after stepping and handles omitted ticker cleanly without bogus window dispatch", () => {
    const onCloseWithTicker = vi.fn();
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const receivedEvents: Event[] = [];
    const listener = (event: Event) => {
      receivedEvents.push(event);
    };
    window.addEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const { rerender } = render(
        <CitationDrawer
          open
          onClose={onCloseWithTicker}
          sources={MIXED_QUOTE_SOURCES}
          activeSourceId="src-filing-quoted"
          ticker="0700.hk"
        />,
      );

      // Step to source #3 (Tencent 0700.HK Interim Filing) via Next source button twice
      const inspected = screen.getByRole("region", { name: /inspected source/i });
      const nextBtn = within(inspected).getByRole("button", { name: /next source/i });
      fireEvent.click(nextBtn);
      fireEvent.click(nextBtn);
      expect(within(inspected).getByText("Tencent 0700.HK Interim Filing")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("citation-ask-chat-btn"));
      expect(openChatSpy).toHaveBeenCalledWith({
        ticker: "0700.HK",
        prompt: buildCitationAskChatPrompt(MIXED_QUOTE_SOURCES[2], "0700.HK"),
      });
      expect(receivedEvents).toHaveLength(1);
      expect(onCloseWithTicker).toHaveBeenCalledTimes(1);

      // Now omit ticker: openEvidenceChat still receives { ticker: "", prompt } and safely suppresses empty-ticker dispatch
      openChatSpy.mockClear();
      mockPlayDeskSound.mockClear();
      const onCloseNoTicker = vi.fn();

      rerender(
        <CitationDrawer
          open
          onClose={onCloseNoTicker}
          sources={MIXED_QUOTE_SOURCES}
          activeSourceId="src-web-no-quote"
        />,
      );

      fireEvent.click(screen.getByTestId("citation-ask-chat-btn"));
      expect(openChatSpy).toHaveBeenCalledTimes(1);
      expect(openChatSpy).toHaveBeenCalledWith({
        ticker: "",
        prompt: buildCitationAskChatPrompt(MIXED_QUOTE_SOURCES[1], ""),
      });
      expect(receivedEvents).toHaveLength(1);
      expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
      expect(onCloseNoTicker).toHaveBeenCalledTimes(1);

      // Defensive URL fallback: when ticker prop is omitted but ?ticker=NVDA is in URL,
      // CitationDrawer resolves NVDA and dispatches OPEN_EVIDENCE_CHAT_EVENT cleanly.
      openChatSpy.mockClear();
      mockPlayDeskSound.mockClear();
      const onCloseUrlFallback = vi.fn();
      const prevUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      window.history.replaceState({}, "", "/tickers?ticker=nvda");
      try {
        rerender(
          <CitationDrawer
            open
            onClose={onCloseUrlFallback}
            sources={MIXED_QUOTE_SOURCES}
            activeSourceId="src-unverified-quoted"
          />,
        );
        fireEvent.click(screen.getByTestId("citation-ask-chat-btn"));
        expect(openChatSpy).toHaveBeenCalledTimes(1);
        expect(openChatSpy).toHaveBeenCalledWith({
          ticker: "NVDA",
          prompt: buildCitationAskChatPrompt(MIXED_QUOTE_SOURCES[3], "NVDA"),
        });
        expect(receivedEvents).toHaveLength(2);
        expect(onCloseUrlFallback).toHaveBeenCalledTimes(1);
      } finally {
        window.history.replaceState({}, "", prevUrl || "/");
      }
    } finally {
      window.removeEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("enforces zero forbidden glass/blur tokens, zero nested interactive controls, and zero setState-in-effect in CitationDrawer", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_QUOTE_SOURCES}
        activeSourceId="src-filing-quoted"
        ticker="NVDA"
      />,
    );

    const dialog = screen.getByRole("dialog", { name: /evidence & source provenance/i });
    const overlay = dialog.parentElement as HTMLElement;

    // Activate With Quote filter and verify rendered DOM across both idle & active states
    expect(overlay.outerHTML).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(overlay.outerHTML).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(
      overlay.querySelectorAll("a a, a button, button a, button button"),
    ).toHaveLength(0);

    fireEvent.click(screen.getByTestId("citation-has-quote-btn"));
    expect(overlay.outerHTML).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(overlay.outerHTML).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(
      overlay.querySelectorAll("a a, a button, button a, button button"),
    ).toHaveLength(0);

    // Static check on CitationDrawer.tsx source file
    const sourcePath = path.resolve(process.cwd(), "src/components/CitationDrawer.tsx");
    const sourceCode = fs.readFileSync(sourcePath, "utf8");
    expect(sourceCode).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(sourceCode).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(sourceCode).not.toMatch(/setHasQuoteOnly\s*\([\s\S]*?\)\s*;\s*\}\s*,\s*\[/);
  });
});
