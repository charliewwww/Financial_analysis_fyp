/**
 * Cycle 201 — Track 201C (240th Vitest Suite, 20 focused tests):
 * `/reports/[id]` Concise Reader Polish, Executive Thesis Metadata-Stub
 * Sanitizer, Solid Brushed-Gold Active Pill Contrast & Nested-Interactive Cleanup
 * (`frontend/src/app/reports/[id]/page.tsx`).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as deskAudio from "@/lib/desk-audio";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { MarketProvider } from "@/lib/market-context";
import ReportDetailPage from "@/app/reports/[id]/page";
import type { Prediction, ReportDetail } from "@/types/api";

const mockFetchReport = vi.fn();
const mockFetchSignals = vi.fn();

let mockedParamsId = "1";
let mockedPathname = "/reports/1";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: mockedParamsId }),
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  fetchReport: (...args: unknown[]) => mockFetchReport(...args),
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchSignalCard: vi.fn().mockResolvedValue(null),
}));

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");

const GOLD_ACTIVE_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function makePrediction(
  overrides: Partial<Prediction> & { id: number; ticker: string },
): Prediction {
  return {
    signal_card_id: 401,
    report_id: 1,
    price_at_report: 196.4,
    change_1w_at_report: 2.5,
    price_1w_later: null,
    actual_change_1w: null,
    checked_at: null,
    prediction_correct: null,
    ai_direction: "BULLISH",
    ai_predicted_change: "+5% to +8%",
    ai_reasoning: "Hyperscaler capex revisions lift Blackwell rack orders [1].",
    ai_risk: "Export rule tightening.",
    ...overrides,
  };
}

const CLEAN_US_REPORT: ReportDetail = {
  id: 1,
  sector_id: "ai_semiconductors",
  sector_name: "AI & Semiconductors",
  created_at: "2026-12-25T10:00:00Z",
  status: "active",
  confidence_score: 8.6,
  validation_status: "PASSED",
  news_used: 12,
  analysis: [
    "## THESIS",
    "Blackwell rack deliveries accelerate datacenter capex across hyperscalers [1] while foundry utilization stays booked [2] [SOURCE: SEC NVDA 10-Q].",
    "",
    "## KEY DEVELOPMENTS",
    "- NVIDIA Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
    "- CoWoS advanced packaging remains fully booked through Q4 [2].",
    "- Macro Treasury yields stabilized near 4.25% [3].",
    "",
    "## RISK FACTORS",
    "- Export licensing updates could slow sovereign AI shipments [1].",
    "",
    "## PRICE PREDICTIONS",
    "**NVDA**: BULLISH | Expected move: +5% to +8%",
    "- Reasoning: Hyperscaler capex revisions lift rack orders [1].",
    "- Key risk: Export rule tightening.",
  ].join("\n"),
  validation: "All quantitative claims verified against latest filings.",
  news_summary:
    "Supply-chain checks confirm tight CoWoS packaging [2] and stable yields [3].",
  predictions: [
    makePrediction({ id: 901, ticker: "NVDA", ai_direction: "BULLISH" }),
    makePrediction({
      id: 902,
      ticker: "INTC",
      signal_card_id: null,
      ai_direction: "BEARISH",
      price_at_report: 24.8,
      ai_predicted_change: "-4% to -2%",
      ai_reasoning: "Foundry margin pressure persists across legacy nodes.",
      ai_risk: "Faster server recovery.",
    }),
  ],
  prices_snapshot: [
    { ticker: "NVDA", price: 196.4, currency: "USD" },
    { ticker: "INTC", price: 24.8, currency: "USD" },
  ],
  technicals_snapshot: [
    {
      ticker: "NVDA",
      price: 196.4,
      rsi: 62.4,
      trend: "UPTREND",
      sma_20: 188.2,
      sma_50: 176.5,
    },
  ],
  filings_snapshot: [
    {
      id: "filing-1",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      title: "NVIDIA Q1 FY2027 Form 10-Q",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
      page_number: 14,
      quote: "Data Center revenue increased 42% year-over-year.",
      retrieval_method: "page_index",
      published: "2026-11-28",
      verified: true,
    },
  ],
  news_snapshot: [
    {
      id: "news-1",
      url: "https://www.reuters.com/technology/tsmc-cowos-2026",
      title: "TSMC expands CoWoS packaging capacity",
      domain: "reuters.com",
      source_type: "web_news",
      summary: "Advanced packaging lines remain booked through Q4.",
      retrieval_method: "hybrid_rrf",
      published: "2026-12-20",
      verified: true,
    },
    {
      id: "macro-1",
      url: "https://fred.stlouisfed.org/series/DGS10",
      title: "10-Year Treasury Yield Macro Snapshot",
      domain: "fred.stlouisfed.org",
      source_type: "fred_macro",
      summary: "US 10-year Treasury yield stabilized near 4.25%.",
      retrieval_method: "live_snapshot",
      published: "2026-12-21",
      verified: true,
    },
  ],
  timing_snapshot: { total_seconds: 38 },
};

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <ReportDetailPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function expectSolidGoldActiveClasses(el: HTMLElement) {
  for (const token of GOLD_ACTIVE_TOKENS) {
    expect(el.className).toContain(token);
  }
}

beforeEach(() => {
  window.localStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  mockedParamsId = "1";
  mockedPathname = "/reports/1";
  mockFetchReport.mockResolvedValue(CLEAN_US_REPORT);
  mockFetchSignals.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 40,
  });
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("Cycle 201C: /reports/[id] concise reader polish, thesis sanitizer & interactive hygiene", () => {
  it("1. strips degenerate metadata stubs (Ticker:** NVDA, Sector:** Tech, Date: 2026-12-25) inside ## THESIS and displays the substantive thesis line", async () => {
    mockFetchReport.mockResolvedValue({
      ...CLEAN_US_REPORT,
      analysis: [
        "## THESIS",
        "Ticker:** NVDA",
        "Sector:** Tech",
        "Date: 2026-12-25",
        "",
        "Hyperscaler rack demand lifts AI compute leaders across packaging and networking [1].",
        "",
        "## KEY DEVELOPMENTS",
        "- Foundry utilization stayed near full capacity across leading nodes [2].",
      ].join("\n"),
    });

    renderPage();

    const thesisBanner = await screen.findByTestId("report-executive-thesis");
    expect(thesisBanner).toHaveTextContent(
      /Hyperscaler rack demand lifts AI compute leaders across packaging and networking/i,
    );
    expect(thesisBanner.textContent).not.toMatch(/Ticker:/i);
    expect(thesisBanner.textContent).not.toMatch(/Sector:/i);
    expect(thesisBanner.textContent).not.toMatch(/2026-12-25/);
    expect(
      within(thesisBanner).getByRole("button", { name: /\[1\]/ }),
    ).toBeInTheDocument();
  });

  it("2. falls back to the first clean substantive analysis section sentence when ## THESIS holds only metadata stubs", async () => {
    mockFetchReport.mockResolvedValue({
      ...CLEAN_US_REPORT,
      analysis: [
        "## THESIS",
        "Ticker:** NVDA",
        "Sector:** Tech",
        "Date: 2026-12-25",
        "",
        "## KEY DEVELOPMENTS",
        "- **Ticker:** NVDA",
        "- CoWoS packaging capacity stays fully allocated through Q4 [2]. Secondary wafer pricing holds firm.",
        "",
        "## RISK FACTORS",
        "- Export rules remain a key overhang [1].",
      ].join("\n"),
    });

    renderPage();

    const thesisBanner = await screen.findByTestId("report-executive-thesis");
    expect(thesisBanner).toHaveTextContent(
      /CoWoS packaging capacity stays fully allocated through Q4/i,
    );
    expect(thesisBanner.textContent).not.toContain("Secondary wafer pricing");
    expect(thesisBanner.textContent).not.toMatch(/Ticker:|Sector:|Date:/i);
  });

  it("3. strips leading pipe/bullet metadata header prefixes before a substantive thesis line", async () => {
    mockFetchReport.mockResolvedValue({
      ...CLEAN_US_REPORT,
      analysis: [
        "## THESIS",
        "**Ticker:** NVDA | **Sector:** Tech · Blackwell rack shipments lift hyperscaler AI margins [1].",
        "",
        "## KEY DEVELOPMENTS",
        "- Foundry lead times extended through year-end [2].",
      ].join("\n"),
    });

    renderPage();

    const thesisBanner = await screen.findByTestId("report-executive-thesis");
    expect(thesisBanner).toHaveTextContent(
      /Blackwell rack shipments lift hyperscaler AI margins/i,
    );
    expect(thesisBanner.textContent).not.toMatch(/Ticker:/i);
    expect(thesisBanner.textContent).not.toMatch(/Sector:/i);
  });

  it("4. falls back cleanly to prediction reasoning when analysis has only stubs, and hides banner when all candidates are stubs", async () => {
    mockFetchReport.mockResolvedValue({
      ...CLEAN_US_REPORT,
      analysis: [
        "## THESIS",
        "Ticker:** NVDA",
        "Sector:** Tech",
        "Date: 2026-12-25",
      ].join("\n"),
      predictions: [
        makePrediction({
          id: 910,
          ticker: "NVDA",
          ai_reasoning:
            "Datacenter GPU backlog supports double-digit revenue expansion.",
        }),
      ],
    });

    renderPage();

    const fallbackBanner = await screen.findByTestId("report-executive-thesis");
    expect(fallbackBanner).toHaveTextContent(
      "Datacenter GPU backlog supports double-digit revenue expansion.",
    );
    expect(fallbackBanner.textContent).not.toMatch(/Ticker:|Sector:|Date:/i);

    cleanup();
    mockFetchReport.mockResolvedValue({
      ...CLEAN_US_REPORT,
      analysis: [
        "## THESIS",
        "Ticker:** NVDA",
        "Sector:** Tech",
        "Date: 2026-12-25",
      ].join("\n"),
      predictions: [],
      news_summary: null,
    });

    renderPage();
    await screen.findByRole("heading", { name: "AI & Semiconductors" });
    expect(screen.queryByTestId("report-executive-thesis")).toBeNull();
  });

  it("5. preserves clean executive thesis verbatim including inline [1], [2], and [SOURCE: ...] citation pills", async () => {
    renderPage();

    const thesisBanner = await screen.findByTestId("report-executive-thesis");
    expect(thesisBanner).toHaveTextContent(
      /Blackwell rack deliveries accelerate datacenter capex across hyperscalers/i,
    );
    expect(thesisBanner).toHaveTextContent(/while foundry utilization stays booked/i);
    expect(
      within(thesisBanner).getByRole("button", { name: /\[1\]/ }),
    ).toBeInTheDocument();
    expect(
      within(thesisBanner).getByRole("button", { name: /\[2\]/ }),
    ).toBeInTheDocument();
    expect(
      within(thesisBanner).getByRole("button", { name: /SEC NVDA 10-Q/i }),
    ).toBeInTheDocument();
  });

  it("6. Save to Note stores clean sanitized thesis (never metadata stubs), strips citation tags, stays <= 200 chars, and shows zero duplicate checkmarks", async () => {
    mockFetchReport.mockResolvedValue({
      ...CLEAN_US_REPORT,
      analysis: [
        "## THESIS",
        "Ticker:** NVDA",
        "Sector:** Tech",
        "Date: 2026-12-25",
        "",
        "## KEY DEVELOPMENTS",
        "- Hyperscaler rack-scale deployments accelerate Data Center revenue growth across cloud providers [1] [SOURCE: SEC NVDA 10-Q].",
      ].join("\n"),
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPage();

      const saveBtn = await screen.findByTestId("report-detail-save-note-btn");
      fireEvent.click(saveBtn);

      const saved = getTickerNote("NVDA");
      expect(saved).not.toBeNull();
      expect(saved!.note).toContain(
        "[Report #1 · AI & Semiconductors] Hyperscaler rack-scale deployments accelerate Data Center revenue growth across cloud providers.",
      );
      expect(saved!.note).not.toMatch(/Ticker:|Sector:|Date:/i);
      expect(saved!.note).not.toContain("[SOURCE:");
      expect(saved!.note).not.toContain("[1]");
      expect(saved!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn.textContent?.trim()).toBe("Saved");
      expect(saveBtn.textContent).not.toContain("✓");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("7. Save to Note falls through stubbed thesis and stubbed prediction reasoning to clean news_summary on HKEX reports", async () => {
    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    mockFetchReport.mockResolvedValue({
      ...CLEAN_US_REPORT,
      id: 3,
      sector_id: "hk_china_tech",
      sector_name: "HK China Tech",
      analysis: [
        "## THESIS",
        "**Ticker:** 0700.HK",
        "**Sector:** HK China Tech",
        "**Date:** 2026-12-25",
      ].join("\n"),
      predictions: [
        makePrediction({
          id: 951,
          report_id: 3,
          ticker: "700.HK",
          ai_reasoning: "**Signal:** BULLISH",
        }),
      ],
      news_summary:
        "Southbound HKEX inflows and WeChat AI ad take-rates lift platform margins [1].",
    });

    renderPage();

    const saveBtn = await screen.findByTestId("report-detail-save-note-btn");
    expect(saveBtn).toHaveAttribute("data-note-ticker", "0700.HK");
    fireEvent.click(saveBtn);

    const saved = getTickerNote("0700.HK");
    expect(saved).not.toBeNull();
    expect(saved!.note).toBe(
      "[Report #3 · HK China Tech] Southbound HKEX inflows and WeChat AI ad take-rates lift platform margins.",
    );
    expect(saved!.note).not.toMatch(/Ticker:|Sector:|Date:|Signal:/i);
  });

  it("8. renders concise 4–8 word reader headings, active-lens banner, and unverified citation hover fallback copy", async () => {
    mockFetchReport.mockResolvedValue({
      ...CLEAN_US_REPORT,
      analysis: [
        "## THESIS",
        "Blackwell demand lifts hyperscaler capex [9].",
        "",
        "## KEY DEVELOPMENTS",
        "- Foundry packaging remains tight [1].",
      ].join("\n"),
    });

    renderPage();

    await screen.findByRole("heading", { name: "AI & Semiconductors" });

    // Concise reader section headings (<= 6 words each)
    expect(screen.getByText("Executive Summary")).toBeInTheDocument();
    expect(screen.getByText("Research Breakdown")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Section Checkpoints" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Retrieved evidence & news" }),
    ).toBeInTheDocument();

    // Unverified citation hover fallback copy is concise (5 words, <= 8 words)
    const unknownCite = screen.getByRole("button", { name: /\[9\]/ });
    fireEvent.mouseEnter(unknownCite.parentElement!);
    const tooltip = within(unknownCite.parentElement!).getByRole("tooltip");
    expect(tooltip).toHaveTextContent("Click to inspect source provenance.");
    expect(countWords("Click to inspect source provenance.")).toBeLessThanOrEqual(8);
    fireEvent.mouseLeave(unknownCite.parentElement!);

    // Active lens banner inside breakdown is concise (<= 8 words)
    const lensBar = screen.getByRole("region", {
      name: /evidence provenance lens/i,
    });
    fireEvent.click(
      within(lensBar).getByRole("button", { name: /filings\s*\(1\)/i }),
    );
    const activeLensBanner = screen.getByTestId("report-active-lens-banner");
    const bannerSummary = activeLensBanner.querySelector("span")?.textContent ?? "";
    expect(bannerSummary).toContain("Filings lens · 1/3 sources highlighted");
    expect(countWords(bannerSummary)).toBeLessThanOrEqual(8);
  });

  it("9. renders concise error/not-found state (<= 8 words) with Link+buttonVariants and zero nested a > button", async () => {
    mockFetchReport.mockRejectedValue(new Error("404 not found"));

    const { container } = renderPage();

    await screen.findByText("Report not found.");
    const hint = screen.getByTestId("report-not-found-hint");
    expect(hint).toHaveTextContent("Archived report missing or unavailable.");
    expect(countWords(hint.textContent ?? "")).toBeLessThanOrEqual(8);

    const backLink = screen.getByRole("link", { name: /back to reports/i });
    expect(backLink).toHaveAttribute("href", "/reports");
    expect(backLink.className).toContain("rounded-full");
    expect(container.querySelectorAll("a button, button a")).toHaveLength(0);
  });

  it("10. renders Compact View / Full Prose active pill with crisp solid Light & Dark brushed-gold contrast and toggles views cleanly", async () => {
    renderPage();

    const toggleGroup = await screen.findByTestId("report-view-toggle");
    const compactBtn = within(toggleGroup).getByRole("button", {
      name: /compact view/i,
    });
    const proseBtn = within(toggleGroup).getByRole("button", {
      name: /full prose/i,
    });

    expect(compactBtn).toHaveAttribute("aria-pressed", "true");
    expectSolidGoldActiveClasses(compactBtn);
    expect(proseBtn).toHaveAttribute("aria-pressed", "false");
    expect(proseBtn.className).not.toContain("bg-[#fef9eb]");

    fireEvent.click(proseBtn);
    expect(proseBtn).toHaveAttribute("aria-pressed", "true");
    expectSolidGoldActiveClasses(proseBtn);
    expect(compactBtn).toHaveAttribute("aria-pressed", "false");
    expect(compactBtn.className).not.toContain("bg-[#fef9eb]");
    expect(screen.getAllByTestId("report-full-prose-view").length).toBeGreaterThan(0);

    fireEvent.click(compactBtn);
    expect(compactBtn).toHaveAttribute("aria-pressed", "true");
    expectSolidGoldActiveClasses(compactBtn);
    expect(screen.getAllByTestId("report-compact-view").length).toBeGreaterThan(0);
  });

  it("11. toggles Focus Width / Full Width with crisp solid Light & Dark brushed-gold active pill contrast and max-w-3xl transition", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPage();

      const widthBtn = await screen.findByTestId("report-reading-width-toggle");
      const sectionsContainer = screen.getByTestId("report-sections-container");

      expect(widthBtn).toHaveAttribute("aria-pressed", "false");
      expect(widthBtn).toHaveTextContent("Focus Width");
      expect(widthBtn.className).toContain("bg-white");
      expect(widthBtn.className).toContain("dark:bg-[#161e2e]");
      expect(widthBtn.className).not.toContain("bg-[#fef9eb]");
      expect(sectionsContainer).toHaveAttribute("data-reading-width", "full");

      fireEvent.click(widthBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(widthBtn).toHaveAttribute("aria-pressed", "true");
      expect(widthBtn).toHaveTextContent("Full Width");
      expectSolidGoldActiveClasses(widthBtn);
      expect(sectionsContainer).toHaveAttribute("data-reading-width", "focus");
      expect(sectionsContainer.className).toContain("max-w-3xl");
      expect(sectionsContainer.className).toContain("mx-auto");

      fireEvent.click(widthBtn);
      expect(widthBtn).toHaveAttribute("aria-pressed", "false");
      expect(widthBtn.className).not.toContain("bg-[#fef9eb]");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("12. toggles Collapse All / Expand All with crisp solid Light & Dark brushed-gold active pill contrast while preserving print:block", async () => {
    renderPage();

    const collapseBtn = await screen.findByTestId("report-collapse-all-btn");
    const body0 = screen.getByTestId("report-section-body-0");
    const body1 = screen.getByTestId("report-section-body-1");

    expect(collapseBtn).toHaveAttribute("aria-pressed", "false");
    expect(collapseBtn).toHaveTextContent("Collapse All");
    expect(collapseBtn.className).toContain("bg-white");
    expect(collapseBtn.className).toContain("dark:bg-[#161e2e]");

    fireEvent.click(collapseBtn);
    expect(collapseBtn).toHaveAttribute("aria-pressed", "true");
    expect(collapseBtn).toHaveTextContent("Expand All");
    expectSolidGoldActiveClasses(collapseBtn);
    expect(body0.className).toContain("hidden");
    expect(body0.className).toContain("print:block");
    expect(body1.className).toContain("hidden");
    expect(body1.className).toContain("print:block");

    fireEvent.click(collapseBtn);
    expect(collapseBtn).toHaveAttribute("aria-pressed", "false");
    expect(collapseBtn).toHaveTextContent("Collapse All");
    expect(collapseBtn.className).not.toContain("bg-[#fef9eb]");
    expect(body0.className).not.toContain("hidden");
  });

  it("13. applies crisp solid Light & Dark brushed-gold active pill contrast across Provenance Lens pills and updates highlighting", async () => {
    renderPage();

    const lensBar = await screen.findByRole("region", {
      name: /evidence provenance lens/i,
    });
    const allBtn = within(lensBar).getByRole("button", { name: /all\s*\(3\)/i });
    const filingsBtn = within(lensBar).getByRole("button", {
      name: /filings\s*\(1\)/i,
    });
    const webBtn = within(lensBar).getByRole("button", { name: /web\s*\(1\)/i });

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expectSolidGoldActiveClasses(allBtn);
    expect(filingsBtn).toHaveAttribute("aria-pressed", "false");
    expect(filingsBtn.className).toContain("bg-white");
    expect(filingsBtn.className).toContain("dark:bg-[#161e2e]");

    fireEvent.click(filingsBtn);
    expect(filingsBtn).toHaveAttribute("aria-pressed", "true");
    expectSolidGoldActiveClasses(filingsBtn);
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(allBtn.className).toContain("bg-white");
    expect(allBtn.className).not.toContain("bg-[#fef9eb]");

    // Switching to Web transfers gold classes cleanly
    fireEvent.click(webBtn);
    expect(webBtn).toHaveAttribute("aria-pressed", "true");
    expectSolidGoldActiveClasses(webBtn);
    expect(filingsBtn).toHaveAttribute("aria-pressed", "false");

    // Clicking Show all in concise active-lens banner restores All (3)
    const banner = screen.getByTestId("report-active-lens-banner");
    fireEvent.click(within(banner).getByRole("button", { name: /show all/i }));
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expectSolidGoldActiveClasses(allBtn);
    expect(screen.queryByTestId("report-active-lens-banner")).toBeNull();
  });

  it("14. applies crisp solid Light & Dark brushed-gold active styling on Quick-Jump Section TOC pills and auto-expands collapsed sections", async () => {
    renderPage();

    const tocBtn0 = await screen.findByTestId("report-toc-btn-0");
    const tocBtn1 = screen.getByTestId("report-toc-btn-1");
    expect(tocBtn0).toHaveAttribute("data-active", "true");
    expectSolidGoldActiveClasses(tocBtn0);
    expect(tocBtn0.style.boxShadow).toBe("none");
    expect(tocBtn1).toHaveAttribute("data-active", "false");
    expect(tocBtn1.className).not.toContain("bg-[#fef9eb]");

    fireEvent.click(screen.getByTestId("report-collapse-all-btn"));
    expect(screen.getByTestId("report-section-body-1")).toHaveAttribute(
      "data-collapsed",
      "true",
    );

    const sec1El = document.getElementById("report-section-1") as HTMLElement;
    sec1El.scrollIntoView = vi.fn();

    fireEvent.click(tocBtn1);
    expect(tocBtn1).toHaveAttribute("data-active", "true");
    expectSolidGoldActiveClasses(tocBtn1);
    expect(tocBtn1.style.boxShadow).toBe("none");
    expect(tocBtn0).toHaveAttribute("data-active", "false");
    expect(screen.getByTestId("report-section-body-1")).toHaveAttribute(
      "data-collapsed",
      "false",
    );
  });

  it("15. enforces zero nested interactive controls (a > button, button > a, a > a, button > button) across the full loaded report DOM", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 145 });
    const { container } = renderPage();

    await screen.findByTestId("report-directional-calls");

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);

    // Bottom navigation links are direct <a> anchors styled via buttonVariants
    const archiveLink = screen.getByRole("link", { name: /reports archive/i });
    const signalsLink = screen.getByRole("link", { name: /signals feed/i });
    expect(archiveLink).toHaveAttribute("href", "/reports");
    expect(archiveLink.querySelector("button")).toBeNull();
    expect(signalsLink).toHaveAttribute("href", "/signals");
    expect(signalsLink.querySelector("button")).toBeNull();
  });

  it("16. enforces zero duplicate checkmark glyphs (✓ / ✔) across all interactive buttons including Save to Note and Copy Report Brief", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { container } = renderPage();

    const saveBtn = await screen.findByTestId("report-detail-save-note-btn");
    const copyBtn = screen.getByRole("button", { name: /copy report brief/i });

    fireEvent.click(saveBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    for (const control of Array.from(container.querySelectorAll("button, a"))) {
      expect(control.textContent ?? "").not.toMatch(/[✓✔]/);
    }
  });

  it("17. enforces strict Next.js 16 default-only export on app/reports/[id]/page.tsx, wires sanitizeThesisPreview, and uses buttonVariants without <Link><Button>", async () => {
    const pageMod = await import("@/app/reports/[id]/page");
    expect(Object.keys(pageMod)).toEqual(["default"]);
    expect(typeof pageMod.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/[id]/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(
      /export\s+(?:const|function|type|interface|class)\s+/,
    );
    expect(source).toContain("sanitizeThesisPreview");
    expect(source).toContain("buttonVariants");
    expect(source).not.toMatch(/<Link[^>]*>\s*<Button\b/);
  });

  it("18. enforces zero .al-glass and zero backdrop-blur across rendered DOM and app/reports/[id]/page.tsx source", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 140 });
    const { container } = renderPage();

    await screen.findByTestId("report-analysis-breakdown");

    expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
    for (const el of [container, ...Array.from(container.querySelectorAll("*"))]) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toContain(FORBIDDEN_GLASS);
      expect(cls).not.toContain(FORBIDDEN_BLUR);
    }

    const source = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../app/reports/[id]/page.tsx"),
        "utf8",
      ),
    );
    expect(source).not.toContain(FORBIDDEN_GLASS);
    expect(source).not.toContain(FORBIDDEN_BLUR);
  });

  it("19. enforces zero setState inside useEffect in app/reports/[id]/page.tsx", () => {
    const source = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../app/reports/[id]/page.tsx"),
        "utf8",
      ),
    );

    const effectMatches = Array.from(
      source.matchAll(/useEffect\s*\(\s*\(\)\s*=>\s*\{([\s\S]*?)\}\s*,\s*\[/g),
    );
    expect(effectMatches.length).toBeGreaterThanOrEqual(1);
    for (const match of effectMatches) {
      const body = match[1];
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("20. enforces mobile 390×844 wrap-safe layout classes (min-w-0, max-w-full, overflow-x-clip, flex-wrap) and zero private names/paths", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 140 });
    const { container } = renderPage();

    await screen.findByTestId("report-analysis-breakdown");

    // Root container prevents horizontal overflow at 390px
    const rootWrapper = container.firstElementChild as HTMLElement;
    expect(rootWrapper.className).toContain("min-w-0");
    expect(rootWrapper.className).toContain("max-w-full");
    expect(rootWrapper.className).toContain("overflow-x-clip");

    // Key interactive strips wrap cleanly on narrow mobile viewports
    const exportCluster = screen.getByRole("group", {
      name: /export report tear sheet/i,
    });
    const lensRegion = screen.getByRole("region", {
      name: /evidence provenance lens/i,
    });
    const viewToggle = screen.getByTestId("report-view-toggle");
    const tocNav = screen.getByTestId("report-section-toc");
    const callsFilter = screen.getByTestId("report-calls-filter-bar");
    const archiveLink = screen.getByRole("link", { name: /reports archive/i });
    const footerActions = archiveLink.parentElement as HTMLElement;

    for (const strip of [
      exportCluster,
      lensRegion,
      viewToggle,
      tocNav,
      callsFilter,
      footerActions,
    ]) {
      expect(strip.className).toContain("max-w-full");
      expect(strip.className).toContain("flex-wrap");
    }

    // All tables live inside overflow-x-auto horizontal scrollers
    for (const table of Array.from(container.querySelectorAll("table"))) {
      expect(table.parentElement?.className ?? "").toContain("overflow-x-auto");
    }

    // Zero private Windows paths or personal handles in touched files
    for (const rel of [
      "../app/reports/[id]/page.tsx",
      "./report-detail-concise-polish.test.tsx",
    ]) {
      const text = fs.readFileSync(path.resolve(__dirname, rel), "utf8");
      expect(text).not.toContain(FORBIDDEN_WIN_PATH);
      expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
    }
  });
});
