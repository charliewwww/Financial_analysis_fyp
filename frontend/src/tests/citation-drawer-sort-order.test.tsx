/**
 * 143rd Vitest suite — Cycle 167 Track 167A:
 * CitationDrawer 3-Lens Source Sort (`Order` / `PageIndex First` / `Newest`)
 * - 7 pure unit tests for `sortCitationEntries`
 * - 11 component tests for sort pills, ordering, keyboard/button stepping,
 *   Markdown bundle export order, filter composition, print/mobile hygiene,
 *   and zero `.al-glass` / zero `backdrop-blur` / zero `.al-chip-btn`
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CitationDrawer,
  sortCitationEntries,
  type CitationSortMode,
  type RichSource,
  type SortableCitationEntry,
} from "@/components/CitationDrawer";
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

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const MIXED_DRAWER_SOURCES: RichSource[] = [
  {
    id: "src-web-mid",
    url: "https://www.reuters.com/technology/nvda-cowos-2026",
    title: "Reuters CoWoS Capacity Update",
    domain: "reuters.com",
    source_type: "web_news",
    quote: "Foundry packaging capacity remains booked through Q4.",
    retrieval_method: "hybrid_rrf",
    published: "2026-06-10",
    verified: true,
  },
  {
    id: "src-filing-p14",
    url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    title: "NVIDIA Q1 FY2027 Form 10-Q",
    domain: "sec.gov",
    source_type: "sec_filing",
    section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
    page_number: 14,
    quote: "Data Center revenue expanded 42% YoY.",
    retrieval_method: "page_index",
    published: "2026-05-28",
    verified: true,
  },
  {
    id: "src-memory-undated",
    url: "",
    title: "Prior Analyst Memory Note",
    domain: "agent_memory",
    source_type: "episodic_memory",
    quote: "Confirm breakout volume ratio > 1.0x.",
    retrieval_method: "episodic_memory",
    published: "invalid-date-label",
    verified: true,
  },
  {
    id: "src-filing-p4",
    url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0601/0700.pdf",
    title: "Tencent 0700.HK Interim Filing",
    domain: "www1.hkexnews.hk",
    source_type: "hkex_filing",
    section_path: "MD&A > AI Cloud Capex",
    page_number: 4,
    quote: "AI infrastructure capex expanded 55% YoY.",
    retrieval_method: "page_index",
    published: "2026-06-01",
    verified: true,
  },
  {
    id: "src-filing-nopage",
    url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-8k.htm",
    title: "NVIDIA Form 8-K Risk Excerpt",
    domain: "sec.gov",
    source_type: "sec_filing",
    section_path: "Item 7.01 > Regulation FD",
    page_number: null,
    quote: "Preliminary channel commentary on rack ramp.",
    retrieval_method: "page_index",
    published: "2026-06-14",
    verified: false,
  },
  {
    id: "src-web-newest",
    url: "https://www.bloomberg.com/news/nvda-blackwell-demand-2026",
    title: "Bloomberg Hyperscaler Order Check",
    domain: "bloomberg.com",
    source_type: "web_news",
    quote: "Hyperscaler cluster deliveries accelerated in June.",
    retrieval_method: "hybrid_rrf",
    published: "Mon, 15 Jun 2026 12:00:00 GMT",
    verified: true,
  },
];

function getRenderedSourceIndices(): number[] {
  return screen
    .getAllByTestId("citation-source-row")
    .map((el) => Number(el.getAttribute("data-source-idx")));
}

// ── 1. Pure Unit Tests for sortCitationEntries (7 tests) ──────────────────────

describe("sortCitationEntries pure unit tests", () => {
  it("preserves original order for 'default' and omitted sortBy while returning a fresh array", () => {
    const entries: SortableCitationEntry[] = [
      { idx: 0, src: MIXED_DRAWER_SOURCES[0], retrievalMethod: "Hybrid RRF" },
      { idx: 1, src: MIXED_DRAWER_SOURCES[1], retrievalMethod: "PageIndex" },
      { idx: 2, src: MIXED_DRAWER_SOURCES[2], retrievalMethod: "Episodic Memory" },
    ];

    const explicitDefault = sortCitationEntries(entries, "default");
    const omittedDefault = sortCitationEntries(entries);

    expect(explicitDefault).not.toBe(entries);
    expect(omittedDefault).not.toBe(entries);
    expect(explicitDefault.map((e) => e.idx)).toEqual([0, 1, 2]);
    expect(omittedDefault.map((e) => e.idx)).toEqual([0, 1, 2]);
  });

  it("ranks PageIndex/filing entries before web news and memory with numeric page_number ascending and missing pages after numbered pages", () => {
    const entries: SortableCitationEntry[] = [
      { idx: 0, src: MIXED_DRAWER_SOURCES[0], retrievalMethod: "Hybrid RRF" },
      { idx: 1, src: MIXED_DRAWER_SOURCES[1], retrievalMethod: "PageIndex" }, // p. 14
      { idx: 2, src: MIXED_DRAWER_SOURCES[2], retrievalMethod: "Episodic Memory" },
      { idx: 3, src: MIXED_DRAWER_SOURCES[3], retrievalMethod: "PageIndex" }, // p. 4
      { idx: 4, src: MIXED_DRAWER_SOURCES[4], retrievalMethod: "PageIndex" }, // section only, no page
      {
        idx: 5,
        src: {
          title: "Cover Sheet Summary",
          domain: "sec.gov",
          url: "https://sec.gov/cover",
          page_number: 0,
        },
        retrievalMethod: "Hybrid RRF", // page_number != null still classifies as PageIndex
      },
      {
        idx: 6,
        src: {
          title: "PageIndex Retrieval Without Page/Section",
          domain: "sec.gov",
          url: "https://sec.gov/tree",
        },
        retrievalMethod: "PageIndex",
      },
    ];

    const sorted = sortCitationEntries(entries, "pageindex");
    expect(sorted.map((e) => e.idx)).toEqual([5, 3, 1, 4, 6, 0, 2]);
  });

  it("ignores whitespace-only section_path and non-finite page_number when deciding PageIndex rank", () => {
    const entries: SortableCitationEntry[] = [
      {
        idx: 0,
        src: {
          title: "Blank Section Web Article",
          domain: "reuters.com",
          url: "https://reuters.com/blank",
          section_path: "   \t  ",
          page_number: Number.NaN,
        },
        retrievalMethod: "Hybrid RRF",
      },
      {
        idx: 1,
        src: {
          title: "Valid Filing Excerpt",
          domain: "sec.gov",
          url: "https://sec.gov/filing",
          section_path: "Item 1A > Risk Factors",
          page_number: 9,
        },
        retrievalMethod: "PageIndex",
      },
    ];

    const sorted = sortCitationEntries(entries, "pageindex");
    expect(sorted.map((e) => e.idx)).toEqual([1, 0]);
  });

  it("sorts 'newest' by valid ISO and RFC dates descending and places missing/unparseable dates last", () => {
    const entries: SortableCitationEntry[] = [
      {
        idx: 0,
        src: { title: "Missing Date", domain: "a.com", url: "https://a.com" },
      },
      {
        idx: 1,
        src: {
          title: "Older ISO",
          domain: "b.com",
          url: "https://b.com",
          published: "2026-05-20",
        },
      },
      {
        idx: 2,
        src: {
          title: "RFC Newest",
          domain: "c.com",
          url: "https://c.com",
          published: "Mon, 15 Jun 2026 12:00:00 GMT",
        },
      },
      {
        idx: 3,
        src: {
          title: "Unparseable Label",
          domain: "d.com",
          url: "https://d.com",
          published: "Q1 FY2027",
        },
      },
      {
        idx: 4,
        src: {
          title: "Mid ISO Timestamp",
          domain: "e.com",
          url: "https://e.com",
          published: "2026-06-10T08:30:00Z",
        },
      },
      {
        idx: 5,
        src: {
          title: "Whitespace Date",
          domain: "f.com",
          url: "https://f.com",
          published: "   ",
        },
      },
    ];

    const sorted = sortCitationEntries(entries, "newest");
    expect(sorted.map((e) => e.idx)).toEqual([2, 4, 1, 0, 3, 5]);
  });

  it("tie-breaks deterministically by original idx ascending for equal page numbers, equal dates, and unranked ties", () => {
    const pageTieEntries: SortableCitationEntry[] = [
      {
        idx: 7,
        src: { title: "Page 10 Late", domain: "sec.gov", url: "https://sec.gov/7", page_number: 10 },
        retrievalMethod: "PageIndex",
      },
      {
        idx: 2,
        src: { title: "Page 10 Early", domain: "sec.gov", url: "https://sec.gov/2", page_number: 10 },
        retrievalMethod: "PageIndex",
      },
      {
        idx: 9,
        src: { title: "Web Late", domain: "reuters.com", url: "https://reuters.com/9" },
        retrievalMethod: "Hybrid RRF",
      },
      {
        idx: 4,
        src: { title: "Web Early", domain: "reuters.com", url: "https://reuters.com/4" },
        retrievalMethod: "Hybrid RRF",
      },
    ];
    expect(sortCitationEntries(pageTieEntries, "pageindex").map((e) => e.idx)).toEqual([
      2, 7, 4, 9,
    ]);

    const dateTieEntries: SortableCitationEntry[] = [
      {
        idx: 8,
        src: { title: "Same Day Late", domain: "a.com", url: "https://a.com/8", published: "2026-06-10" },
      },
      {
        idx: 1,
        src: { title: "Same Day Early", domain: "a.com", url: "https://a.com/1", published: "2026-06-10" },
      },
      {
        idx: 6,
        src: { title: "Undated Late", domain: "b.com", url: "https://b.com/6", published: null },
      },
      {
        idx: 3,
        src: { title: "Undated Early", domain: "b.com", url: "https://b.com/3" },
      },
    ];
    expect(sortCitationEntries(dateTieEntries, "newest").map((e) => e.idx)).toEqual([
      1, 8, 3, 6,
    ]);
  });

  it("handles empty and singleton arrays across all 3 sort modes while always returning a new array", () => {
    const empty: SortableCitationEntry[] = [];
    const single: SortableCitationEntry[] = [
      { idx: 0, src: MIXED_DRAWER_SOURCES[0], retrievalMethod: "Hybrid RRF" },
    ];
    const modes: CitationSortMode[] = ["default", "pageindex", "newest"];

    for (const mode of modes) {
      const emptyResult = sortCitationEntries(empty, mode);
      expect(emptyResult).toEqual([]);
      expect(emptyResult).not.toBe(empty);

      const singleResult = sortCitationEntries(single, mode);
      expect(singleResult).toEqual(single);
      expect(singleResult).not.toBe(single);
    }
  });

  it("does not mutate frozen inputs across 'default', 'pageindex', and 'newest' modes", () => {
    const frozenEntries = Object.freeze([
      Object.freeze({ idx: 0, src: Object.freeze({ ...MIXED_DRAWER_SOURCES[0] }), retrievalMethod: "Hybrid RRF" }),
      Object.freeze({ idx: 1, src: Object.freeze({ ...MIXED_DRAWER_SOURCES[1] }), retrievalMethod: "PageIndex" }),
      Object.freeze({ idx: 2, src: Object.freeze({ ...MIXED_DRAWER_SOURCES[3] }), retrievalMethod: "PageIndex" }),
    ]);

    expect(() => sortCitationEntries(frozenEntries, "default")).not.toThrow();
    expect(() => sortCitationEntries(frozenEntries, "pageindex")).not.toThrow();
    expect(() => sortCitationEntries(frozenEntries, "newest")).not.toThrow();

    expect(sortCitationEntries(frozenEntries, "pageindex").map((e) => e.idx)).toEqual([2, 1, 0]);
    expect(sortCitationEntries(frozenEntries, "newest").map((e) => e.idx)).toEqual([0, 2, 1]);
    expect(frozenEntries.map((e) => e.idx)).toEqual([0, 1, 2]);
  });
});

// ── 2. CitationDrawer Sort UI & Behavior Component Tests (11 tests) ──────────

describe("CitationDrawer 3-lens source sort component tests", () => {
  it("hides citation-sort-group when there are fewer than 2 sources (0 or 1 source)", () => {
    const { rerender } = render(
      <CitationDrawer open onClose={vi.fn()} sources={[]} />,
    );
    expect(screen.queryByTestId("citation-sort-group")).not.toBeInTheDocument();

    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[MIXED_DRAWER_SOURCES[0]]}
        activeSourceId="src-web-mid"
      />,
    );
    expect(screen.queryByTestId("citation-sort-group")).not.toBeInTheDocument();
  });

  it("renders citation-sort-group with brushed-gold active 'Order' pill by default when >= 2 sources exist", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-web-mid"
      />,
    );

    const group = screen.getByTestId("citation-sort-group");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute("aria-label", "Sort sources");
    expect(within(group).getByText("Sort:")).toBeInTheDocument();

    const orderBtn = screen.getByTestId("citation-sort-default");
    const pageIndexBtn = screen.getByTestId("citation-sort-pageindex");
    const newestBtn = screen.getByTestId("citation-sort-newest");

    expect(orderBtn).toHaveTextContent("Order");
    expect(pageIndexBtn).toHaveTextContent("PageIndex First");
    expect(newestBtn).toHaveTextContent("Newest");

    expect(orderBtn).toHaveAttribute("aria-pressed", "true");
    expect(orderBtn).toHaveAttribute("data-active", "true");
    expect(orderBtn.className).toContain("border-[var(--al-gold)]");
    expect(orderBtn.className).toContain("bg-[#fef9eb]");
    expect(orderBtn.className).toContain("text-[#7c5a00]");
    expect(orderBtn.className).toContain("dark:bg-[#241d0c]");
    expect(orderBtn.className).toContain("dark:text-[#f5d57a]");

    expect(pageIndexBtn).toHaveAttribute("aria-pressed", "false");
    expect(pageIndexBtn).toHaveAttribute("data-active", "false");
    expect(newestBtn).toHaveAttribute("aria-pressed", "false");
    expect(newestBtn).toHaveAttribute("data-active", "false");

    expect(getRenderedSourceIndices()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("reorders citation-source-row accurately when clicking 'PageIndex First' and fires 'tick'", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-web-mid"
      />,
    );

    const pageIndexBtn = screen.getByTestId("citation-sort-pageindex");
    fireEvent.click(pageIndexBtn);

    expect(mockPlayDeskSound).toHaveBeenCalledTimes(1);
    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    expect(pageIndexBtn).toHaveAttribute("aria-pressed", "true");
    expect(pageIndexBtn).toHaveAttribute("data-active", "true");
    expect(pageIndexBtn.className).toContain("border-[var(--al-gold)]");
    expect(pageIndexBtn.className).toContain("bg-[#fef9eb]");
    expect(screen.getByTestId("citation-sort-default")).toHaveAttribute("aria-pressed", "false");

    // Expected order: idx 3 (p.4), idx 1 (p.14), idx 4 (section only), then non-PageIndex 0, 2, 5
    expect(getRenderedSourceIndices()).toEqual([3, 1, 4, 0, 2, 5]);
  });

  it("reorders citation-source-row by published date descending when clicking 'Newest' with invalid dates last", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-web-mid"
      />,
    );

    const newestBtn = screen.getByTestId("citation-sort-newest");
    fireEvent.click(newestBtn);

    expect(mockPlayDeskSound).toHaveBeenCalledTimes(1);
    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(newestBtn).toHaveAttribute("data-active", "true");
    expect(newestBtn.className).toContain("dark:bg-[#241d0c]");
    expect(newestBtn.className).toContain("dark:text-[#f5d57a]");

    // Dates: idx 5 (2026-06-15), idx 4 (2026-06-14), idx 0 (2026-06-10), idx 3 (2026-06-01), idx 1 (2026-05-28), idx 2 (invalid)
    expect(getRenderedSourceIndices()).toEqual([5, 4, 0, 3, 1, 2]);
  });

  it("suppresses playDeskSound('tick') when clicking an already-active sort pill", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-web-mid"
      />,
    );

    const orderBtn = screen.getByTestId("citation-sort-default");
    const pageIndexBtn = screen.getByTestId("citation-sort-pageindex");
    const newestBtn = screen.getByTestId("citation-sort-newest");

    // Clicking default while already active -> 0 ticks
    fireEvent.click(orderBtn);
    expect(mockPlayDeskSound).not.toHaveBeenCalled();

    // Switching to PageIndex First -> 1 tick; re-clicking -> still 1 tick
    fireEvent.click(pageIndexBtn);
    expect(mockPlayDeskSound).toHaveBeenCalledTimes(1);
    fireEvent.click(pageIndexBtn);
    expect(mockPlayDeskSound).toHaveBeenCalledTimes(1);

    // Switching to Newest -> 2 ticks; re-clicking -> still 2 ticks
    fireEvent.click(newestBtn);
    expect(mockPlayDeskSound).toHaveBeenCalledTimes(2);
    fireEvent.click(newestBtn);
    expect(mockPlayDeskSound).toHaveBeenCalledTimes(2);
  });

  it("composes Category, Verified only, and Search filters simultaneously with Sort and resets sortBy on 'Reset filters'", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-web-mid"
      />,
    );

    const searchInput = screen.getByLabelText(/filter sources/i);

    // 1. Filings tab (idx 1 p.14, idx 3 p.4, idx 4 unverified no-page) + PageIndex First
    fireEvent.click(screen.getByRole("tab", { name: /filings/i }));
    fireEvent.click(screen.getByTestId("citation-sort-pageindex"));
    expect(getRenderedSourceIndices()).toEqual([3, 1, 4]);

    // 2. Search "NVIDIA" inside Filings -> [1 (p.14), 4 (no-page)] in PageIndex order
    fireEvent.change(searchInput, { target: { value: "NVIDIA" } });
    expect(getRenderedSourceIndices()).toEqual([1, 4]);

    // 3. Switch to Newest inside Filings + Search "NVIDIA" -> idx 4 (2026-06-14) before idx 1 (2026-05-28)
    fireEvent.click(screen.getByTestId("citation-sort-newest"));
    expect(getRenderedSourceIndices()).toEqual([4, 1]);

    // 4. Add Verified only -> drops unverified idx 4, leaving [1]
    fireEvent.click(screen.getByTestId("citation-verified-only-btn"));
    expect(getRenderedSourceIndices()).toEqual([1]);

    // 5. Switch category to Web -> 0 matches empty state; Reset filters clears all filters AND sortBy
    fireEvent.click(screen.getByRole("tab", { name: /^web/i }));
    expect(screen.getByText("All Sources (0/6)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(screen.getByText("All Sources (6/6)")).toBeInTheDocument();
    expect(screen.getByTestId("citation-sort-default")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("citation-sort-newest")).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedSourceIndices()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("keeps citation-sort-group visible when sortBy !== 'default' even after search narrows results to 1 source", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-web-mid"
      />,
    );

    fireEvent.click(screen.getByTestId("citation-sort-newest"));
    fireEvent.change(screen.getByLabelText(/filter sources/i), {
      target: { value: "Bloomberg" },
    });

    expect(screen.getByText("All Sources (1/6)")).toBeInTheDocument();
    expect(screen.getByTestId("citation-sort-group")).toBeInTheDocument();
    expect(screen.getByTestId("citation-sort-newest")).toHaveAttribute("aria-pressed", "true");

    // Switching back to Order hides the sort bar while only 1 source is visible
    fireEvent.click(screen.getByTestId("citation-sort-default"));
    expect(screen.queryByTestId("citation-sort-group")).not.toBeInTheDocument();
  });

  it("exports Copy All (.md) citations in the active sorted order", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-web-mid"
      />,
    );

    // 1. PageIndex First -> item 1 must be Tencent p.4, item 2 NVIDIA 10-Q p.14, item 3 NVIDIA 8-K
    fireEvent.click(screen.getByTestId("citation-sort-pageindex"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("citation-copy-all-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const pageIndexMd = writeText.mock.calls[0][0] as string;
    const posTencent = pageIndexMd.indexOf("1. **Tencent 0700.HK Interim Filing**");
    const posNvda10q = pageIndexMd.indexOf("2. **NVIDIA Q1 FY2027 Form 10-Q**");
    const posNvda8k = pageIndexMd.indexOf("3. **NVIDIA Form 8-K Risk Excerpt**");
    const posReuters = pageIndexMd.indexOf("4. **Reuters CoWoS Capacity Update**");
    expect(posTencent).toBeGreaterThan(-1);
    expect(posNvda10q).toBeGreaterThan(posTencent);
    expect(posNvda8k).toBeGreaterThan(posNvda10q);
    expect(posReuters).toBeGreaterThan(posNvda8k);

    // 2. Newest -> item 1 must be Bloomberg (2026-06-15), item 2 NVIDIA 8-K (2026-06-14), item 6 Prior Memory (invalid date)
    fireEvent.click(screen.getByTestId("citation-sort-newest"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("citation-copy-all-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(2);
    const newestMd = writeText.mock.calls[1][0] as string;
    const posBloomberg = newestMd.indexOf("1. **Bloomberg Hyperscaler Order Check**");
    const pos8kNewest = newestMd.indexOf("2. **NVIDIA Form 8-K Risk Excerpt**");
    const posReutersNewest = newestMd.indexOf("3. **Reuters CoWoS Capacity Update**");
    const posMemoryLast = newestMd.indexOf("6. **Prior Analyst Memory Note**");
    expect(posBloomberg).toBeGreaterThan(-1);
    expect(pos8kNewest).toBeGreaterThan(posBloomberg);
    expect(posReutersNewest).toBeGreaterThan(pos8kNewest);
    expect(posMemoryLast).toBeGreaterThan(posReutersNewest);
  });

  it("steps Next source (→) and ArrowRight in the active sorted order", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-filing-p4"
      />,
    );

    const inspected = screen.getByRole("region", { name: /inspected source/i });

    // Activate PageIndex First: [src-filing-p4 (idx 3), src-filing-p14 (idx 1), src-filing-nopage (idx 4), src-web-mid (idx 0), ...]
    fireEvent.click(screen.getByTestId("citation-sort-pageindex"));
    expect(within(inspected).getByText("1 / 6")).toBeInTheDocument();
    expect(within(inspected).getByText("Tencent 0700.HK Interim Filing")).toBeInTheDocument();

    // Click Next source -> steps to NVIDIA Q1 FY2027 Form 10-Q (p. 14)
    const nextBtn = within(inspected).getByRole("button", { name: /next source/i });
    fireEvent.click(nextBtn);
    expect(within(inspected).getByText("2 / 6")).toBeInTheDocument();
    expect(within(inspected).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();

    // Keyboard ArrowRight -> steps to NVIDIA Form 8-K Risk Excerpt (no-page PageIndex)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(inspected).getByText("3 / 6")).toBeInTheDocument();
    expect(within(inspected).getByText("NVIDIA Form 8-K Risk Excerpt")).toBeInTheDocument();

    // Switch to Newest: sorted order [idx 5 Bloomberg, idx 4 8-K (active = 2/6), idx 0 Reuters, ...]
    fireEvent.click(screen.getByTestId("citation-sort-newest"));
    expect(within(inspected).getByText("2 / 6")).toBeInTheDocument();
    fireEvent.click(nextBtn);
    expect(within(inspected).getByText("3 / 6")).toBeInTheDocument();
    expect(within(inspected).getByText("Reuters CoWoS Capacity Update")).toBeInTheDocument();
  });

  it("applies print-hide and mobile-safe flex wrapping classes to citation-sort-group and every sort pill", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-web-mid"
      />,
    );

    const group = screen.getByTestId("citation-sort-group");
    expect(group.className).toContain("al-print-hide");
    expect(group.className).toContain("print:hidden");
    expect(group.className).toContain("min-w-0");
    expect(group.className).toContain("max-w-full");
    expect(group.className).toContain("flex-wrap");

    for (const testId of [
      "citation-sort-default",
      "citation-sort-pageindex",
      "citation-sort-newest",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("whitespace-nowrap");
    }
  });

  it("enforces zero .al-glass, zero backdrop-blur, and zero .al-chip-btn across all sort modes and CitationDrawer source", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={MIXED_DRAWER_SOURCES}
        activeSourceId="src-web-mid"
      />,
    );

    const dialog = screen.getByRole("dialog", { name: /evidence & source provenance/i });
    const overlay = dialog.parentElement as HTMLElement;

    for (const testId of [
      "citation-sort-default",
      "citation-sort-pageindex",
      "citation-sort-newest",
    ]) {
      fireEvent.click(screen.getByTestId(testId));
      expect(overlay.querySelector(".al-glass")).toBeNull();
      expect(overlay.querySelector(".al-chip-btn")).toBeNull();
      expect(overlay.outerHTML).not.toContain("al-glass");
      expect(overlay.outerHTML).not.toContain("backdrop-blur");
      expect(overlay.outerHTML).not.toContain("al-chip-btn");
    }

    const sourcePath = path.resolve(process.cwd(), "src/components/CitationDrawer.tsx");
    const sourceCode = fs.readFileSync(sourcePath, "utf8");
    expect(sourceCode).not.toContain("al-glass");
    expect(sourceCode).not.toContain("backdrop-blur");
    expect(sourceCode).not.toContain("al-chip-btn");
  });
});
