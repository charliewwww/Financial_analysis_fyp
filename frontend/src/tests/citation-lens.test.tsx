/**
 * Unit tests for Cycle 8B:
 * - CitationDrawer Prev/Next source stepper, filtered stepping, & ArrowLeft/ArrowRight navigation
 * - Arrow key guard when focus is in <input>, <textarea>, or <select>
 * - One-click verbatim quote copy with 1.8s "Copied" emerald confirmation & fallback
 * - getSourceCategory provenance taxonomy (SEC/HKEX filings, Yahoo/FRED market/macro, web news, memory)
 * - SignalDetailPage Interactive Evidence Provenance Lens (highlighting/dimming inline [N] pills,
 *   filtering Source Pack with "Showing X of Y sources · Clear lens", hover preview & drawer opening)
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CitationDrawer,
  buildCitationsBundleMarkdown,
  getSourceCategory,
  type RichSource,
} from "@/components/CitationDrawer";
import SignalDetailPage from "@/app/signals/[id]/page";
import type { DeskSoundCue } from "@/lib/desk-audio";
import type { SignalCard } from "@/types/api";

const mockFetchSignalCard = vi.fn();
const mockFetchSignalPredictions = vi.fn();
const mockPlayDeskSound = vi.fn<(cue: DeskSoundCue) => boolean>(() => true);

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "42" }),
  usePathname: () => "/signals/42",
}));

vi.mock("@/lib/api", () => ({
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchSignalPredictions: (...args: unknown[]) => mockFetchSignalPredictions(...args),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: (...args: Parameters<typeof actual.playDeskSound>) =>
      mockPlayDeskSound(...args),
  };
});

const SOURCES_4: RichSource[] = [
  {
    id: "src-1",
    url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    title: "NVIDIA Q1 FY2027 Form 10-Q",
    domain: "sec.gov",
    source_type: "sec_filing",
    section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
    page_number: 14,
    quote: "Data Center revenue increased 42% year-over-year driven by Blackwell architecture demand.",
    retrieval_method: "page_index",
    published: "2026-05-28",
    verified: true,
  },
  {
    id: "src-2",
    url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0520/2026052000123.pdf",
    title: "Tencent 0700.HK Q1 2026 Interim Filing",
    domain: "www1.hkexnews.hk",
    source_type: "hkex_filing",
    section_path: "Management Discussion > AI Cloud Capex",
    page_number: 8,
    quote: "AI infrastructure capital expenditure expanded 55% YoY to support foundation model training.",
    retrieval_method: "page_index",
    published: "2026-05-20",
    verified: true,
  },
  {
    id: "src-3",
    url: "https://www.reuters.com/technology/nvda-cowos-2026",
    title: "TSMC expands CoWoS packaging capacity for hyperscaler AI demand",
    domain: "reuters.com",
    source_type: "web_news",
    quote: "Foundry utilization for advanced packaging remains fully booked through Q4.",
    retrieval_method: "hybrid_rrf",
    published: "2026-06-10",
    verified: true,
  },
  {
    id: "src-4",
    url: "",
    title: "Prior Supply Chain Analyst Episode (2026-06-04)",
    domain: "agent_memory",
    source_type: "episodic_memory",
    quote: "Prior BULLISH call hit +3.4% over 5d; lesson: confirm volume ratio > 1.0x.",
    retrieval_method: "episodic_memory",
    published: "2026-06-04",
    verified: true,
  },
];

const MOCK_SIGNAL_CARD: SignalCard = {
  id: 42,
  ticker: "NVDA",
  run_id: "run-42",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 4,
  one_line: "Blackwell rack ramp drives datacenter expansion [1] with tight CoWoS supply [3].",
  key_catalyst: "Data Center revenue surged 42% YoY in the latest filing [1] while foundry capacity stays booked [3].",
  key_risk: "Prior episodic memory warns volume ratio must stay above 1.0x [4] to sustain breakout.",
  confidence: 8.6,
  signal_type: "FUNDAMENTAL_SHIFT",
  conviction_stated: true,
  validation_score: "PASS",
  supply_chain_impact: null,
  sources: [
    {
      id: "src-1",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      title: "NVIDIA Q1 FY2027 Form 10-Q",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
      page_number: 14,
      quote: "Data Center revenue increased 42% year-over-year driven by Blackwell architecture demand.",
      retrieval_method: "page_index",
      published: "2026-05-28",
      verified: true,
    },
    {
      id: "src-2",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0520/2026052000123.pdf",
      title: "Tencent 0700.HK Q1 2026 Interim Filing",
      domain: "www1.hkexnews.hk",
      source_type: "hkex_filing",
      section_path: "Management Discussion > AI Cloud Capex",
      page_number: 8,
      quote: "AI infrastructure capital expenditure expanded 55% YoY.",
      retrieval_method: "page_index",
      published: "2026-05-20",
      verified: true,
    },
    {
      id: "src-3",
      url: "https://www.reuters.com/technology/nvda-cowos-2026",
      title: "TSMC expands CoWoS packaging capacity for hyperscaler AI demand",
      domain: "reuters.com",
      source_type: "web_news",
      quote: "Foundry utilization for advanced packaging remains fully booked through Q4.",
      retrieval_method: "hybrid_rrf",
      published: "2026-06-10",
      verified: true,
    },
    {
      id: "src-4",
      url: "",
      title: "Prior Supply Chain Analyst Episode (2026-06-04)",
      domain: "agent_memory",
      source_type: "episodic_memory",
      quote: "Prior BULLISH call hit +3.4% over 5d; lesson: confirm volume ratio > 1.0x.",
      retrieval_method: "episodic_memory",
      published: "2026-06-04",
      verified: true,
    },
  ],
  numerical_claims: [],
  sector_context: "AI Semiconductors",
  analysis_text: [
    "THESIS: Blackwell ramp accelerates hyperscaler demand [1] with HKEX peers lifting AI capex [2].",
    "",
    "EVIDENCE:",
    "SEC Form 10-Q confirms Data Center momentum [1] while Reuters verifies tight CoWoS allocation [3].",
    "Episodic analyst memory reinforces volume confirmation discipline [4].",
  ].join("\n"),
  rag_metadata: {
    total_results: 4,
    page_index_hits: 2,
    hybrid_hits: 1,
    memory_hits: 1,
  },
  created_at: "2026-06-12T10:00:00Z",
  status: "published",
};

beforeEach(() => {
  mockFetchSignalCard.mockResolvedValue(MOCK_SIGNAL_CARD);
  mockFetchSignalPredictions.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

// ── 1. getSourceCategory Provenance Taxonomy ──────────────────────────────────

describe("getSourceCategory", () => {
  it("classifies SEC and HKEX filings as 'filings'", () => {
    expect(
      getSourceCategory({
        url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        title: "NVIDIA Form 10-Q",
        domain: "sec.gov",
        source_type: "sec_filing",
      }),
    ).toBe("filings");

    expect(
      getSourceCategory({
        url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0320/doc.pdf",
        title: "Tencent 0700.HK Annual Report",
        domain: "www1.hkexnews.hk",
      }),
    ).toBe("filings");

    expect(
      getSourceCategory({
        url: "https://www.hkex.com.hk/announcement",
        title: "HKEX Interim Results Announcement",
        domain: "hkex.com.hk",
        source_type: "hkex_filing",
      }),
    ).toBe("filings");
  });

  it("classifies Yahoo Finance market data and FRED macro indicators as 'market'", () => {
    expect(
      getSourceCategory({
        url: "https://finance.yahoo.com/quote/NVDA",
        title: "NVDA Live Quote",
        domain: "finance.yahoo.com",
      }),
    ).toBe("market");

    expect(
      getSourceCategory({
        url: "",
        title: "NVDA Price & Technical Snapshot",
        domain: "yfinance",
        source_type: "market_data",
      }),
    ).toBe("market");

    expect(
      getSourceCategory({
        url: "https://fred.stlouisfed.org/series/DGS10",
        title: "10-Year Treasury Constant Maturity Rate",
        domain: "fred.stlouisfed.org",
        source_type: "fred_macro",
      }),
    ).toBe("market");

    expect(
      getSourceCategory({
        url: "https://www.federalreserve.gov/releases/h15",
        title: "Federal Reserve Macro Rates",
        domain: "federalreserve.gov",
      }),
    ).toBe("market");
  });

  it("classifies web news articles accurately without false positives from headline keywords", () => {
    expect(
      getSourceCategory({
        url: "https://www.reuters.com/technology/nvda-cowos-2026",
        title: "TSMC expands CoWoS packaging capacity",
        domain: "reuters.com",
        source_type: "web_news",
      }),
    ).toBe("web");

    // Headline contains "second", "sector", "market", and "price" — must stay "web"!
    expect(
      getSourceCategory({
        url: "https://www.bloomberg.com/news/chip-sector-second-quarter",
        title: "Second-quarter chip sector rallies as market price targets climb",
        domain: "bloomberg.com",
        source_type: "web_news",
      }),
    ).toBe("web");

    // Explicit Yahoo Finance news article URL stays "web"
    expect(
      getSourceCategory({
        url: "https://finance.yahoo.com/news/nvda-blackwell-update-123.html",
        title: "NVDA Blackwell update",
        domain: "finance.yahoo.com",
        source_type: "web_news",
      }),
    ).toBe("web");
  });

  it("classifies episodic memory records as 'memory'", () => {
    expect(
      getSourceCategory({
        url: "",
        title: "Prior Supply Chain Analyst Episode",
        domain: "agent_memory",
        source_type: "episodic_memory",
      }),
    ).toBe("memory");

    expect(
      getSourceCategory({
        url: "",
        title: "Prior Analysis Lesson (2026-05-10)",
        domain: "",
      }),
    ).toBe("memory");
  });
});

// ── 2. CitationDrawer Stepper, Keyboard Arrows & Copy Quote ───────────────────

describe("CitationDrawer stepper, keyboard navigation, and quote copy", () => {
  it("steps forward/backward with Prev/Next buttons and wraps around cleanly", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={SOURCES_4}
        activeSourceId="src-1"
        activeLabel="SEC NVDA 10-Q · p.14"
      />,
    );

    const inspected = screen.getByRole("region", { name: /inspected source/i });
    expect(within(inspected).getByText("1 / 4")).toBeInTheDocument();
    expect(within(inspected).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();

    const nextBtn = within(inspected).getByRole("button", { name: /next source/i });
    const prevBtn = within(inspected).getByRole("button", { name: /previous source/i });

    // Wrap backwards from 1 -> 4
    fireEvent.click(prevBtn);
    expect(within(inspected).getByText("4 / 4")).toBeInTheDocument();
    expect(
      within(inspected).getByText("Prior Supply Chain Analyst Episode (2026-06-04)"),
    ).toBeInTheDocument();

    // Wrap forwards from 4 -> 1
    fireEvent.click(nextBtn);
    expect(within(inspected).getByText("1 / 4")).toBeInTheDocument();
    expect(within(inspected).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();

    // Step 1 -> 2
    fireEvent.click(nextBtn);
    expect(within(inspected).getByText("2 / 4")).toBeInTheDocument();
    expect(within(inspected).getByText("Tencent 0700.HK Q1 2026 Interim Filing")).toBeInTheDocument();
  });

  it("steps across filteredSources when a category filter is active and contains the active source", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={SOURCES_4}
        activeSourceId="src-1"
      />,
    );

    const inspected = screen.getByRole("region", { name: /inspected source/i });

    // Filter to Filings (2 items: src-1 & src-2). Active source src-1 is inside Filings.
    fireEvent.click(screen.getByRole("tab", { name: /filings/i }));
    expect(within(inspected).getByText("1 / 2")).toBeInTheDocument();

    fireEvent.click(within(inspected).getByRole("button", { name: /next source/i }));
    expect(within(inspected).getByText("2 / 2")).toBeInTheDocument();
    expect(within(inspected).getByText("Tencent 0700.HK Q1 2026 Interim Filing")).toBeInTheDocument();

    // Wraps back to Filing 1 instead of leaving Filings
    fireEvent.click(within(inspected).getByRole("button", { name: /next source/i }));
    expect(within(inspected).getByText("1 / 2")).toBeInTheDocument();
    expect(within(inspected).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();
  });

  it("hides the stepper when there is only a single source", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[SOURCES_4[0]]}
        activeSourceId="src-1"
      />,
    );

    expect(screen.queryByRole("button", { name: /next source/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /previous source/i })).not.toBeInTheDocument();
  });

  it("supports ArrowRight / ArrowLeft keyboard navigation and ignores arrows when typing in the filter input", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={SOURCES_4}
        activeSourceId="src-1"
      />,
    );

    const inspected = screen.getByRole("region", { name: /inspected source/i });
    expect(within(inspected).getByText("1 / 4")).toBeInTheDocument();

    // ArrowRight advances to source 2
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(inspected).getByText("2 / 4")).toBeInTheDocument();
    expect(within(inspected).getByText("Tencent 0700.HK Q1 2026 Interim Filing")).toBeInTheDocument();

    // ArrowLeft returns to source 1
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(within(inspected).getByText("1 / 4")).toBeInTheDocument();

    // Focus filter <input>: ArrowRight / ArrowLeft MUST NOT hijack stepping
    const filterInput = screen.getByLabelText(/filter sources/i);
    filterInput.focus();
    fireEvent.keyDown(filterInput, { key: "ArrowRight" });
    expect(within(inspected).getByText("1 / 4")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(within(inspected).getByText("1 / 4")).toBeInTheDocument();

    // After blurring input, ArrowRight works again
    filterInput.blur();
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(inspected).getByText("2 / 4")).toBeInTheDocument();

    // Verify <textarea> and <select> elements also suppress ArrowLeft/ArrowRight hijacking
    const textarea = document.createElement("textarea");
    const select = document.createElement("select");
    document.body.appendChild(textarea);
    document.body.appendChild(select);
    try {
      textarea.focus();
      fireEvent.keyDown(textarea, { key: "ArrowRight" });
      expect(within(inspected).getByText("2 / 4")).toBeInTheDocument();

      select.focus();
      fireEvent.keyDown(select, { key: "ArrowLeft" });
      expect(within(inspected).getByText("2 / 4")).toBeInTheDocument();
    } finally {
      textarea.remove();
      select.remove();
    }
  });

  it("falls back to enrichedSources when active source is outside the active category filter", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={SOURCES_4}
        activeSourceId="src-1"
      />,
    );

    const inspected = screen.getByRole("region", { name: /inspected source/i });

    // Switch filter tab to Memory (only src-4), while active source stays src-1 (filing)
    fireEvent.click(screen.getByRole("tab", { name: /memory/i }));
    expect(within(inspected).getByText("1 / 4")).toBeInTheDocument();

    fireEvent.click(within(inspected).getByRole("button", { name: /next source/i }));
    expect(within(inspected).getByText("2 / 4")).toBeInTheDocument();
  });

  it("copies verbatim quote to clipboard with 1.8s emerald 'Copied' confirmation state and resets on source change", async () => {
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
        sources={SOURCES_4}
        activeSourceId="src-1"
      />,
    );

    const inspected = screen.getByRole("region", { name: /inspected source/i });
    const copyBtn = within(inspected).getByRole("button", { name: /copy quote/i });
    expect(copyBtn).toHaveTextContent("Copy quote");

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(SOURCES_4[0].quote);
    expect(within(inspected).getByRole("button", { name: /quote copied/i })).toHaveTextContent(
      "Copied",
    );

    // Still showing "Copied" just before 1800ms
    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(within(inspected).getByRole("button", { name: /quote copied/i })).toHaveTextContent(
      "Copied",
    );

    // Reverts to "Copy quote" after 1800ms
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(within(inspected).getByRole("button", { name: /copy quote/i })).toHaveTextContent(
      "Copy quote",
    );

    // Copy again, then immediately step to source #2: new source should NOT show "Copied"
    await act(async () => {
      fireEvent.click(within(inspected).getByRole("button", { name: /copy quote/i }));
    });
    expect(within(inspected).getByRole("button", { name: /quote copied/i })).toHaveTextContent(
      "Copied",
    );
    fireEvent.click(within(inspected).getByRole("button", { name: /next source/i }));
    expect(within(inspected).getByRole("button", { name: /copy quote/i })).toHaveTextContent(
      "Copy quote",
    );
  });

  it("gracefully falls back to document.execCommand when navigator.clipboard is unavailable", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });
    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      value: execCommandMock,
      configurable: true,
    });

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={SOURCES_4}
        activeSourceId="src-1"
      />,
    );

    const inspected = screen.getByRole("region", { name: /inspected source/i });
    await act(async () => {
      fireEvent.click(within(inspected).getByRole("button", { name: /copy quote/i }));
    });

    expect(execCommandMock).toHaveBeenCalledWith("copy");
    expect(within(inspected).getByRole("button", { name: /quote copied/i })).toHaveTextContent(
      "Copied",
    );
  });
});

// ── 3. SignalDetailPage Interactive Evidence Provenance Lens ──────────────────

describe("SignalDetailPage Interactive Evidence Provenance Lens", () => {
  function renderSignalPage() {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <SignalDetailPage />
      </QueryClientProvider>,
    );
  }

  it("renders Evidence Lens with only non-zero categories, highlights matching [N] pills, filters sources, and preserves click & hover", async () => {
    renderSignalPage();

    // Wait for signal card to load
    const lensBar = await screen.findByRole("region", { name: /evidence provenance lens/i });

    // All (4), Filings (2), Web (1), Memory (1) present; Market/Macro (0) omitted
    expect(within(lensBar).getByRole("button", { name: /all\s*\(4\)/i })).toBeInTheDocument();
    expect(within(lensBar).getByRole("button", { name: /filings\s*\(2\)/i })).toBeInTheDocument();
    expect(within(lensBar).getByRole("button", { name: /web\s*\(1\)/i })).toBeInTheDocument();
    expect(within(lensBar).getByRole("button", { name: /memory\s*\(1\)/i })).toBeInTheDocument();
    expect(within(lensBar).queryByRole("button", { name: /market\/macro/i })).not.toBeInTheDocument();

    // Activate Filings lens
    fireEvent.click(within(lensBar).getByRole("button", { name: /filings\s*\(2\)/i }));

    // Matching filing citation pills ([1], [2]) get gold focus ring; non-matching ([3], [4]) dim
    const cite1Pills = screen.getAllByRole("button", { name: /\[1\]/ });
    expect(cite1Pills.length).toBeGreaterThanOrEqual(2);
    for (const pill of cite1Pills) {
      expect(pill).toHaveAttribute("data-lens-state", "match");
      expect(pill.className).toContain("ring-2");
    }

    const cite3Pills = screen.getAllByRole("button", { name: /\[3\]/ });
    expect(cite3Pills.length).toBeGreaterThanOrEqual(1);
    for (const pill of cite3Pills) {
      expect(pill).toHaveAttribute("data-lens-state", "dimmed");
      expect(pill.className).toContain("opacity-40");
    }

    const cite4Pills = screen.getAllByRole("button", { name: /\[4\]/ });
    expect(cite4Pills.length).toBeGreaterThanOrEqual(1);
    for (const pill of cite4Pills) {
      expect(pill).toHaveAttribute("data-lens-state", "dimmed");
      expect(pill.className).toContain("opacity-40");
    }

    // Source Pack filters to 2 filings and displays "Showing 2 of 4 sources · Clear lens"
    const sourcePack = document.getElementById("source-pack") as HTMLElement;
    expect(sourcePack).toBeTruthy();
    expect(within(sourcePack).getByText(/Showing 2 of 4 sources/i)).toBeInTheDocument();
    expect(within(sourcePack).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();
    expect(within(sourcePack).getByText("Tencent 0700.HK Q1 2026 Interim Filing")).toBeInTheDocument();
    expect(
      within(sourcePack).queryByText("TSMC expands CoWoS packaging capacity for hyperscaler AI demand"),
    ).not.toBeInTheDocument();
    expect(
      within(sourcePack).queryByText("Prior Supply Chain Analyst Episode (2026-06-04)"),
    ).not.toBeInTheDocument();

    // Hovering an inline [N] pill STILL opens the rich hover preview popover
    const cite1Wrapper = cite1Pills[0].parentElement!;
    fireEvent.mouseEnter(cite1Wrapper);
    const tooltip = within(cite1Wrapper).getByRole("tooltip");
    expect(within(tooltip).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();
    expect(within(tooltip).getByText("p. 14")).toBeInTheDocument();
    fireEvent.mouseLeave(cite1Wrapper);

    // Clicking even a dimmed [3] pill STILL opens CitationDrawer directly to source #3
    fireEvent.click(cite3Pills[0]);
    const drawer = await screen.findByRole("dialog", { name: /evidence & source provenance/i });
    const inspected = within(drawer).getByRole("region", { name: /inspected source/i });
    expect(
      within(inspected).getByText("TSMC expands CoWoS packaging capacity for hyperscaler AI demand"),
    ).toBeInTheDocument();
    expect(within(inspected).getByText("3 / 4")).toBeInTheDocument();

    // Close drawer
    fireEvent.click(within(drawer).getByRole("button", { name: /close provenance drawer/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /evidence & source provenance/i }),
      ).not.toBeInTheDocument();
    });

    // Click "Clear lens" to restore all sources and clear dimming/highlighting
    fireEvent.click(within(sourcePack).getByRole("button", { name: /clear lens/i }));
    expect(within(sourcePack).queryByText(/Showing 2 of 4 sources/i)).not.toBeInTheDocument();
    expect(
      within(sourcePack).getByText("TSMC expands CoWoS packaging capacity for hyperscaler AI demand"),
    ).toBeInTheDocument();
    expect(
      within(sourcePack).getByText("Prior Supply Chain Analyst Episode (2026-06-04)"),
    ).toBeInTheDocument();
    for (const pill of screen.getAllByRole("button", { name: /\[3\]/ })) {
      expect(pill).toHaveAttribute("data-lens-state", "idle");
      expect(pill.className).not.toContain("opacity-40");
    }
  });
});

// ── 4. Cycle 110A: Provenance Bundle Export & Verified-Only Filter ────────────

const UNVERIFIED_FILING_SOURCE: RichSource = {
  id: "src-unverified-filing",
  url: "https://www.sec.gov/Archives/edgar/data/1045810/draft-8k.htm",
  title: "Unverified Draft Form 8-K Excerpt",
  domain: "sec.gov",
  source_type: "sec_filing",
  section_path: "Item 7.01 > Regulation FD",
  page_number: 3,
  quote: "Preliminary channel commentary pending verification.",
  retrieval_method: "page_index",
  published: "2026-06-11",
  verified: false,
};

const UNVERIFIED_WEB_SOURCE: RichSource = {
  id: "src-unverified-web",
  url: "https://rumorwire.example/nvda-whisper",
  title: "Unverified Channel Whisper Note",
  domain: "rumorwire.example",
  source_type: "web_news",
  quote: "   Unconfirmed supply chain rumor with extra spacing.   ",
  retrieval_method: "hybrid_rrf",
  published: "2026-06-12",
  verified: false,
};

describe("CitationDrawer Cycle 110A: provenance bundle export & verified-only filter", () => {
  it("buildCitationsBundleMarkdown formats full provenance ledger with metadata, section, page, quote, URL, and returns '' for empty sources", () => {
    expect(buildCitationsBundleMarkdown([])).toBe("");

    const mixedSources: RichSource[] = [
      SOURCES_4[0],
      UNVERIFIED_WEB_SOURCE,
      {
        id: "src-untitled",
        url: "javascript:alert(1)",
        title: "   ",
        domain: "",
        source_type: "episodic_memory",
        quote: "",
        retrieval_method: "episodic_memory",
        verified: true,
      },
    ];

    const md = buildCitationsBundleMarkdown(mixedSources, {
      page_index_hits: 5,
      hybrid_hits: 3,
      memory_hits: 2,
    });

    expect(md).toContain("# Grounded Citation Provenance Ledger");
    expect(md).toContain("2/3 verified");
    expect(md).toContain("**PageIndex:** 5");
    expect(md).toContain("**Hybrid RRF:** 3");
    expect(md).toContain("**Episodic Memory:** 2");

    // Item 1: SEC Filing with PageIndex p. 14, section path, quote, and valid https URL
    expect(md).toContain("1. **NVIDIA Q1 FY2027 Form 10-Q**");
    expect(md).toContain("[SEC Filing]");
    expect(md).toContain("PageIndex");
    expect(md).toContain("Grounded");
    expect(md).toContain("sec.gov · 2026-05-28");
    expect(md).toContain("Part I > Item 2 — MD&A > Data Center Revenue · p. 14");
    expect(md).toContain(
      '> "Data Center revenue increased 42% year-over-year driven by Blackwell architecture demand."',
    );
    expect(md).toContain("https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm");

    // Item 2: Unverified web source with trimmed quote
    expect(md).toContain("2. **Unverified Channel Whisper Note**");
    expect(md).toContain("[Web News]");
    expect(md).toContain("Hybrid RRF");
    expect(md).toContain("Unverified");
    expect(md).toContain('> "Unconfirmed supply chain rumor with extra spacing."');
    expect(md).toContain("https://rumorwire.example/nvda-whisper");

    // Item 3: Missing title/domain falls back to "Untitled source" and strips non-http URLs
    expect(md).toContain("3. **Untitled source**");
    expect(md).not.toContain("javascript:alert(1)");
  });

  it("buildCitationsBundleMarkdown includes active filterLabel and verifiedOnly suffixes in the heading", () => {
    const bothMd = buildCitationsBundleMarkdown([SOURCES_4[0]], undefined, {
      filterLabel: "Filings",
      verifiedOnly: true,
    });
    expect(bothMd.split("\n")[0]).toBe(
      "# Grounded Citation Provenance Ledger (Filings · Verified Only)",
    );

    const verifiedOnlyMd = buildCitationsBundleMarkdown([SOURCES_4[0]], undefined, {
      verifiedOnly: true,
    });
    expect(verifiedOnlyMd.split("\n")[0]).toBe(
      "# Grounded Citation Provenance Ledger (Verified Only)",
    );

    const allLabelMd = buildCitationsBundleMarkdown([SOURCES_4[0]], undefined, {
      filterLabel: "All",
      verifiedOnly: false,
    });
    expect(allLabelMd.split("\n")[0]).toBe("# Grounded Citation Provenance Ledger");
  });

  it("citation-copy-all-btn copies full Markdown, renders <Check /> + 'Copied all' with no duplicate checkmark, plays 'tick', and resets after 1800ms", async () => {
    vi.useFakeTimers();
    try {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });

      const ragMetadata = {
        page_index_hits: 2,
        hybrid_hits: 1,
        memory_hits: 1,
      };

      render(
        <CitationDrawer
          open
          onClose={vi.fn()}
          sources={SOURCES_4}
          activeSourceId="src-1"
          ragMetadata={ragMetadata}
        />,
      );

      const copyAllBtn = screen.getByTestId("citation-copy-all-btn");
      expect(copyAllBtn).toHaveTextContent("Copy All (.md)");
      expect(copyAllBtn).not.toBeDisabled();

      await act(async () => {
        fireEvent.click(copyAllBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenCalledWith(
        buildCitationsBundleMarkdown(SOURCES_4, ragMetadata),
      );
      expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");

      // Shows <Check /> SVG + "Copied all" with ZERO duplicate "✓ " prefix
      expect(copyAllBtn).toHaveTextContent("Copied all");
      expect(copyAllBtn.textContent).not.toContain("✓");
      expect(copyAllBtn.querySelector("svg")).not.toBeNull();

      // Still copied at 1700ms
      act(() => {
        vi.advanceTimersByTime(1700);
      });
      expect(copyAllBtn).toHaveTextContent("Copied all");

      // Reverts after 1800ms
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyAllBtn).toHaveTextContent("Copy All (.md)");
    } finally {
      vi.useRealTimers();
    }
  });

  it("citation-copy-all-btn clears its pending 1800ms reset timer on unmount", async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });

      const { unmount } = render(
        <CitationDrawer
          open
          onClose={vi.fn()}
          sources={SOURCES_4}
          activeSourceId="src-1"
        />,
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("citation-copy-all-btn"));
      });
      expect(screen.getByTestId("citation-copy-all-btn")).toHaveTextContent("Copied all");

      clearTimeoutSpy.mockClear();
      unmount();

      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("citation-verified-only-btn filters out verified: false sources with brushed-gold active styling, aria-pressed, and 'tick' audio cue", () => {
    const mixedSources = [...SOURCES_4, UNVERIFIED_WEB_SOURCE];

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={mixedSources}
        activeSourceId="src-1"
      />,
    );

    const verifiedBtn = screen.getByTestId("citation-verified-only-btn");
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "false");
    expect(verifiedBtn).toHaveTextContent("Verified only");
    expect(verifiedBtn).toHaveTextContent("4");
    expect(screen.getByText("All Sources (5/5)")).toBeInTheDocument();
    expect(screen.getByText("Unverified Channel Whisper Note")).toBeInTheDocument();

    // Activate Verified Only filter
    fireEvent.click(verifiedBtn);

    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "true");
    expect(verifiedBtn.className).toContain("border-[var(--al-gold)]");
    expect(verifiedBtn.className).toContain("bg-[#fef9eb]");
    expect(verifiedBtn.className).toContain("text-[#7c5a00]");
    expect(verifiedBtn.className).toContain("dark:bg-[#241d0c]");
    expect(verifiedBtn.className).toContain("dark:text-[#f5d57a]");
    expect(screen.getByText("All Sources (4/5)")).toBeInTheDocument();
    expect(screen.queryByText("Unverified Channel Whisper Note")).not.toBeInTheDocument();

    // Toggle off restores full source list
    fireEvent.click(verifiedBtn);
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("All Sources (5/5)")).toBeInTheDocument();
    expect(screen.getByText("Unverified Channel Whisper Note")).toBeInTheDocument();
  });

  it("exports the exact Filings + Verified Only subset via Copy All (.md), disables button at 0 matches, and resets verifiedOnly via Reset filters", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const mixedSources = [...SOURCES_4, UNVERIFIED_FILING_SOURCE, UNVERIFIED_WEB_SOURCE];

    const { rerender } = render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={mixedSources}
        activeSourceId="src-1"
      />,
    );

    // Filter to Filings (3 total: 2 verified + 1 unverified) + Verified Only (2 remaining)
    fireEvent.click(screen.getByRole("tab", { name: /filings/i }));
    fireEvent.click(screen.getByTestId("citation-verified-only-btn"));
    expect(screen.getByText("All Sources (2/6)")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("citation-copy-all-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedMd = writeText.mock.calls[0][0] as string;
    expect(copiedMd).toContain(
      "# Grounded Citation Provenance Ledger (Filings · Verified Only)",
    );
    expect(copiedMd).toContain("2/2 verified");
    expect(copiedMd).toContain("NVIDIA Q1 FY2027 Form 10-Q");
    expect(copiedMd).toContain("Tencent 0700.HK Q1 2026 Interim Filing");
    expect(copiedMd).not.toContain("Unverified Draft Form 8-K Excerpt");
    expect(copiedMd).not.toContain("TSMC expands CoWoS packaging capacity");

    // Re-render with ONLY unverified sources so Verified Only alone triggers empty state
    rerender(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[UNVERIFIED_FILING_SOURCE, UNVERIFIED_WEB_SOURCE]}
        activeSourceId="src-unverified-filing"
      />,
    );
    // Reset category to All while verifiedOnly remains true -> 0/2 matches
    fireEvent.click(screen.getByRole("tab", { name: /^all/i }));
    expect(screen.getByText("All Sources (0/2)")).toBeInTheDocument();
    expect(screen.getByTestId("citation-copy-all-btn")).toBeDisabled();

    // Reset filters clears verifiedOnly back to false and re-enables Copy All (.md)
    fireEvent.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(screen.getByTestId("citation-verified-only-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByText("All Sources (2/2)")).toBeInTheDocument();
    expect(screen.getByTestId("citation-copy-all-btn")).not.toBeDisabled();
  });

  it("renders zero .al-glass tokens anywhere inside CitationDrawer across idle, active filter, and copied states", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={[...SOURCES_4, UNVERIFIED_WEB_SOURCE]}
        activeSourceId="src-1"
      />,
    );

    const dialog = screen.getByRole("dialog", { name: /evidence & source provenance/i });
    expect(dialog.querySelector(".al-glass")).toBeNull();
    expect(dialog.outerHTML).not.toContain("al-glass");

    // Verify All Sources header row wraps cleanly for mobile viewports
    const copyAllBtn = screen.getByTestId("citation-copy-all-btn");
    expect(copyAllBtn.parentElement?.className).toContain("flex-wrap");

    // Activate Verified Only and Copy All, then re-verify zero .al-glass tokens
    fireEvent.click(screen.getByTestId("citation-verified-only-btn"));
    await act(async () => {
      fireEvent.click(copyAllBtn);
    });

    expect(dialog.querySelector(".al-glass")).toBeNull();
    expect(dialog.outerHTML).not.toContain("al-glass");
  });
});
