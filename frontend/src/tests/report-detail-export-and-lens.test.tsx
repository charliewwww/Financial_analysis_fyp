/**
 * Unit tests for Cycle 13B:
 * - buildReportTearSheetMarkdown & reportTearSheetFilename (US $ and HKEX HK$ reports,
 *   metadata line, Executive Thesis, named analytical sections with [SOURCE:] stripped,
 *   Directional Calls & Price Targets table, Grounded Citations & Provenance with PageIndex
 *   section path & p. N, disclaimer footer)
 * - ReportDetailPage (/reports/[id]):
 *   - Institutional Tear-Sheet Export Cluster: Copy Report Brief (2s emerald "Copied brief"),
 *     Download .md (Blob URL download), Print / PDF (window.print()), print-hidden chrome
 *   - Interactive Evidence Lens: All (N) + non-zero categories only, warm-gold ring on matching
 *     inline [N] pills (data-lens-state="match") across thesis & report sections, softening
 *     non-matching [N] pills (opacity-40, data-lens-state="dimmed"), Source Pack filtering,
 *     and clicking [1] / dimmed pills still opening CitationDrawer to the exact source
 *   - HKEX currency formatting: HK$ on HKEX sector reports & .HK tickers instead of hardcoded $
 * - SettingsPage selected gold preset badge high-contrast styling (bg-black/20 + dark:bg-black/15)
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as deskAudio from "@/lib/desk-audio";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  buildReportRichSources,
  buildReportTearSheetMarkdown,
  reportTearSheetFilename,
} from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { MarketProvider } from "@/lib/market-context";
import ReportDetailPage from "@/app/reports/[id]/page";
import SettingsPage from "@/app/settings/page";
import type { ReportDetail } from "@/types/api";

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

const US_SECTOR_REPORT: ReportDetail = {
  id: 1,
  sector_id: "ai_semiconductors",
  sector_name: "AI & Semiconductors",
  created_at: "2026-06-12T10:00:00Z",
  status: "active",
  confidence_score: 8.5,
  validation_status: "PASSED",
  news_used: 14,
  analysis: [
    "## THESIS",
    "Blackwell rack deliveries accelerate datacenter capex across hyperscalers [1] while foundry utilization stays booked [2] [SOURCE: SEC NVDA 10-Q].",
    "",
    "## KEY DEVELOPMENTS",
    "NVIDIA Form 10-Q confirms Data Center revenue surged 42% YoY [1] [SOURCE: SEC NVDA 10-Q].",
    "",
    "- CoWoS advanced packaging remains fully booked through Q4 [2].",
    "- Macro Treasury yields stabilized near 4.25% [3].",
    "",
    "## RISK FACTORS",
    "Export licensing updates could delay sovereign AI deliveries [1] [SOURCE: Risk Filing].",
    "",
    "## PRICE PREDICTIONS",
    "**NVDA**: BULLISH | Expected move: +5% to +8%",
    "- Reasoning: Hyperscaler capex revisions lift rack orders [SOURCE: Reuters].",
    "- Key risk: Export rule tightening.",
  ].join("\n"),
  validation: "All quantitative claims verified against latest SEC filings and market snapshots.",
  news_summary: "Supply-chain commentary confirms tight advanced packaging [2] and stable macro rates [3].",
  predictions: [
    {
      id: 901,
      signal_card_id: 121,
      report_id: 1,
      ticker: "NVDA",
      price_at_report: 196.4,
      change_1w_at_report: 3.1,
      price_1w_later: 208.2,
      actual_change_1w: 6.0,
      checked_at: "2026-06-19T10:00:00Z",
      prediction_correct: true,
      ai_direction: "BULLISH",
      ai_predicted_change: "+5% to +8%",
      ai_reasoning: "Hyperscaler capex revisions lift Blackwell orders [SOURCE: Reuters].",
      ai_risk: "Export rule tightening.",
    },
  ],
  prices_snapshot: [
    { ticker: "NVDA", price: 196.4, currency: "USD", change_1w_pct: 3.1 },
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
      quote: "Data Center revenue increased 42% year-over-year driven by Blackwell demand.",
      retrieval_method: "page_index",
      published: "2026-05-28",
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
      summary: "Foundry utilization for advanced packaging remains fully booked through Q4.",
      retrieval_method: "hybrid_rrf",
      published: "2026-06-10",
      verified: true,
    },
    {
      id: "macro-1",
      url: "https://fred.stlouisfed.org/series/DGS10",
      title: "10-Year Treasury Yield Macro Snapshot",
      domain: "fred.stlouisfed.org",
      source_type: "fred_macro",
      summary: "US 10-year Treasury constant maturity rate stabilized near 4.25%.",
      retrieval_method: "live_snapshot",
      published: "2026-06-11",
      verified: true,
    },
  ],
  timing_snapshot: { total_seconds: 42 },
};

const HK_SECTOR_REPORT: ReportDetail = {
  id: 3,
  sector_id: "hk_china_tech",
  sector_name: "HK China Tech",
  created_at: "2026-06-12T08:00:00Z",
  status: "active",
  confidence_score: 9,
  validation_status: "PASSED",
  news_used: 9,
  analysis: [
    "## THESIS",
    "WeChat AI monetization and HKEX southbound inflows lift internet platform margins [1] [SOURCE: HKEX 0700.HK Filing].",
    "",
    "## KEY DEVELOPMENTS",
    "Tencent Video Accounts ad take-rate expanded 20% YoY in the interim report [1].",
    "",
    "## PRICE PREDICTIONS",
    "**0700.HK**: BULLISH | Expected move: +4% to +7%",
    "- Reasoning: AI-assisted ad targeting widens gross margins.",
    "- Key risk: Macro retail softness.",
    "**9988.HK**: NEUTRAL | Expected move: -1% to +2%",
    "- Reasoning: Cloud AI growth offsets e-commerce subsidies.",
    "- Key risk: Domestic competition.",
  ].join("\n"),
  validation: null,
  news_summary: "HKEX filings confirm accelerating AI cloud revenue [1].",
  predictions: [
    {
      id: 951,
      signal_card_id: 215,
      report_id: 3,
      ticker: "0700.HK",
      price_at_report: 520.0,
      change_1w_at_report: 2.4,
      price_1w_later: 548.5,
      actual_change_1w: 5.5,
      checked_at: "2026-06-19T08:00:00Z",
      prediction_correct: true,
      ai_direction: "BULLISH",
      ai_predicted_change: "+4% to +7%",
      ai_reasoning: "AI-assisted ad targeting widens gross margins.",
      ai_risk: "Macro retail softness.",
    },
  ],
  prices_snapshot: [
    { ticker: "0700.HK", price: 520.0, currency: "HKD", change_1w_pct: 2.4 },
    { ticker: "9988.HK", price: 118.4, currency: "HKD", change_1w_pct: 0.8 },
  ],
  technicals_snapshot: [
    {
      ticker: "0700.HK",
      price: 520.0,
      rsi: 61.2,
      trend: "UPTREND",
      sma_20: 508.5,
      sma_50: 495.0,
    },
  ],
  filings_snapshot: [
    {
      id: "hk-filing-1",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0520/doc.pdf",
      title: "Tencent 0700.HK Q1 2026 Interim Report",
      domain: "www1.hkexnews.hk",
      source_type: "hkex_filing",
      section_path: "Management Discussion > AI Cloud",
      page_number: 8,
      quote: "Marketing services revenue expanded 20% YoY on AI-assisted targeting.",
      retrieval_method: "page_index",
      published: "2026-05-20",
      verified: true,
    },
  ],
  news_snapshot: [
    {
      id: "hk-news-1",
      url: "https://www.scmp.com/tech/tencent-ai-cloud-2026",
      title: "Southbound inflows boost Hong Kong tech platforms",
      domain: "scmp.com",
      source_type: "web_news",
      summary: "Mainland institutional funds added HK$12B to Hang Seng Tech leaders.",
      retrieval_method: "hybrid_rrf",
      published: "2026-06-11",
      verified: true,
    },
  ],
  timing_snapshot: { total_seconds: 35 },
};

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  mockedParamsId = "1";
  mockedPathname = "/reports/1";
  mockFetchReport.mockResolvedValue(US_SECTOR_REPORT);
  mockFetchSignals.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 40 });
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.useRealTimers();
  vi.clearAllMocks();
});

// ── 1. Pure Report Tear-Sheet Markdown & Filename Helpers ─────────────────────

describe("report tear-sheet helpers", () => {
  it("generates filesystem-safe filenames for US and HKEX sector reports", () => {
    expect(
      reportTearSheetFilename({
        sector_id: "ai_semiconductors",
        sector_name: "AI & Semiconductors",
        id: 1,
      }),
    ).toBe("ai-semiconductors-report-1.md");

    expect(
      reportTearSheetFilename({
        sector_id: "hk_china_tech",
        sector_name: "HK China Tech",
        id: 3,
      }),
    ).toBe("hk-china-tech-report-3.md");

    expect(
      reportTearSheetFilename({
        sector_id: "",
        sector_name: "Optical & Photonics",
        id: 7,
      }),
    ).toBe("optical-photonics-report-7.md");
  });

  it("builds a complete US sector synthesis Markdown tear sheet with $ prices, cleaned sections, and PageIndex citations", () => {
    const richSources = buildReportRichSources(US_SECTOR_REPORT);
    const md = buildReportTearSheetMarkdown(US_SECTOR_REPORT, richSources);

    // Title & Metadata
    expect(md).toContain("# AI & Semiconductors — Sector Synthesis Report");
    expect(md).toContain(
      "**Confidence:** 8.5/10 · **Validation:** Verified (PASSED) · **News Analyzed:** 14 · **Date:** 2026-06-12 10:00 UTC · **Report ID:** #1",
    );

    // Executive Thesis & Named Sections ([SOURCE: ...] stripped cleanly)
    expect(md).toContain("## Executive Thesis");
    expect(md).toContain(
      "Blackwell rack deliveries accelerate datacenter capex across hyperscalers [1] while foundry utilization stays booked [2].",
    );
    expect(md).not.toContain("[SOURCE:");
    expect(md).toContain("## KEY DEVELOPMENTS");
    expect(md).toContain("- CoWoS advanced packaging remains fully booked through Q4 [2].");
    expect(md).toContain("## RISK FACTORS");
    expect(md).toContain("Export licensing updates could delay sovereign AI deliveries [1].");

    // Directional Calls & Price Targets (USD $)
    expect(md).toContain("## Directional Calls & Price Targets");
    expect(md).toContain("| Ticker | Direction | Price | Expected Move | Rationale |");
    expect(md).toContain(
      "| NVDA | BULLISH | $196.40 → $208.20 | +5% to +8% | Hyperscaler capex revisions lift Blackwell orders. Risk: Export rule tightening. |",
    );

    // Grounded Citations & Provenance
    expect(md).toContain("## Grounded Citations & Provenance");
    expect(md).toContain(
      '[1] NVIDIA Q1 FY2027 Form 10-Q — Part I > Item 2 — MD&A > Data Center Revenue (p. 14) — "Data Center revenue increased 42% year-over-year driven by Blackwell demand." — https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm',
    );
    expect(md).toContain(
      '[2] TSMC expands CoWoS packaging capacity — "Foundry utilization for advanced packaging remains fully booked through Q4." — https://www.reuters.com/technology/tsmc-cowos-2026',
    );
    expect(md).toContain(
      '[3] 10-Year Treasury Yield Macro Snapshot — "US 10-year Treasury constant maturity rate stabilized near 4.25%." — https://fred.stlouisfed.org/series/DGS10',
    );

    // Disclaimer footer
    expect(md).toContain(
      "> Not financial advice. Generated by MarketPulse for research & educational use.",
    );
  });

  it("formats HKEX sector synthesis reports with HK$ currency for both predictions and extracted signals + prices_snapshot", () => {
    const mdWithPredictions = buildReportTearSheetMarkdown(HK_SECTOR_REPORT);
    expect(mdWithPredictions).toContain("# HK China Tech — Sector Synthesis Report");
    expect(mdWithPredictions).toContain("**Confidence:** 9/10");
    expect(mdWithPredictions).toContain("| 0700.HK | BULLISH | HK$520.00 → HK$548.50 | +4% to +7% |");
    expect(mdWithPredictions).toContain(
      '[1] Tencent 0700.HK Q1 2026 Interim Report — Management Discussion > AI Cloud (p. 8) — "Marketing services revenue expanded 20% YoY on AI-assisted targeting." — https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0520/doc.pdf',
    );

    // Fallback path when predictions[] is empty -> uses extractSignals() enriched with prices_snapshot
    const hkWithoutPreds: ReportDetail = { ...HK_SECTOR_REPORT, predictions: [] };
    const mdExtracted = buildReportTearSheetMarkdown(hkWithoutPreds);
    expect(mdExtracted).toContain("| 0700.HK | BULLISH | HK$520.00 | +4% to +7% |");
    expect(mdExtracted).toContain("| 9988.HK | NEUTRAL | HK$118.40 | -1% to +2% |");
  });
});

// ── 2. ReportDetailPage Export Cluster & Interactive Evidence Lens ────────────

describe("ReportDetailPage (/reports/[id]) export cluster, Evidence Lens & HK$ formatting", () => {
  it("renders Copy Report Brief (2s emerald 'Copied brief'), Download .md, Print / PDF, and print-hides non-printable chrome", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    renderWithProviders(<ReportDetailPage />);

    const exportGroup = await screen.findByRole("group", {
      name: /export report tear sheet/i,
    });
    expect(exportGroup.className).toContain("al-print-hide");
    expect(exportGroup.className).toContain("print:hidden");

    // Non-printable navigation chrome carries al-print-hide + print:hidden
    const backLink = screen.getByRole("link", { name: /back to reports/i });
    expect(backLink.className).toContain("al-print-hide");
    expect(backLink.className).toContain("print:hidden");

    const lensBar = screen.getByRole("region", { name: /evidence provenance lens/i });
    expect(lensBar.parentElement?.className).toContain("al-print-hide");
    expect(lensBar.parentElement?.className).toContain("print:hidden");

    const copyBtn = within(exportGroup).getByRole("button", {
      name: /copy report brief/i,
    });
    const downloadBtn = within(exportGroup).getByRole("button", {
      name: /download \.md/i,
    });
    const printBtn = within(exportGroup).getByRole("button", {
      name: /print \/ pdf/i,
    });
    expect(downloadBtn).toHaveAttribute(
      "title",
      "Download ai-semiconductors-report-1.md",
    );

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedMd = writeText.mock.calls[0][0] as string;
    expect(copiedMd).toContain("# AI & Semiconductors — Sector Synthesis Report");
    expect(copiedMd).toContain("## Executive Thesis");
    expect(copiedMd).toContain("## Directional Calls & Price Targets");
    expect(copiedMd).toContain("$196.40 → $208.20");
    expect(copiedMd).toContain("## Grounded Citations & Provenance");
    expect(copiedMd).toContain("(p. 14)");

    // Emerald "Copied brief" state holds for 2s then reverts
    const copiedButton = within(exportGroup).getByRole("button", {
      name: /copied brief/i,
    });
    expect(copiedButton).toHaveTextContent("Copied brief");
    expect(copiedButton.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copiedButton.style.color).toBe("var(--al-green-fg)");

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(
      within(exportGroup).getByRole("button", { name: /copied brief/i }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(
      within(exportGroup).getByRole("button", { name: /copy report brief/i }),
    ).toBeInTheDocument();

    // Print / PDF invokes window.print()
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Download .md creates Blob URL, clicks download anchor, and revokes URL
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-report-brief");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      fireEvent.click(downloadBtn);
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-report-brief");
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
      printSpy.mockRestore();
    }
  });

  it("renders interactive Evidence Lens with non-zero buckets only, highlights/dims inline [N] pills across thesis & sections, and opens CitationDrawer on [1] click", async () => {
    renderWithProviders(<ReportDetailPage />);

    const lensBar = await screen.findByRole("region", {
      name: /evidence provenance lens/i,
    });

    // Non-zero categories only: All (3), Filings (1), Market/Macro (1), Web (1); Memory (0) omitted
    expect(within(lensBar).getByRole("button", { name: /all\s*\(3\)/i })).toBeInTheDocument();
    expect(within(lensBar).getByRole("button", { name: /filings\s*\(1\)/i })).toBeInTheDocument();
    expect(
      within(lensBar).getByRole("button", { name: /market\/macro\s*\(1\)/i }),
    ).toBeInTheDocument();
    expect(within(lensBar).getByRole("button", { name: /web\s*\(1\)/i })).toBeInTheDocument();
    expect(
      within(lensBar).queryByRole("button", { name: /memory/i }),
    ).not.toBeInTheDocument();

    // Activate Filings lens
    fireEvent.click(within(lensBar).getByRole("button", { name: /filings\s*\(1\)/i }));

    // Matching filing pills ([1]) across Thesis & Report sections receive warm-gold ring
    const cite1Pills = screen.getAllByRole("button", { name: /\[1\]/ });
    expect(cite1Pills.length).toBeGreaterThanOrEqual(3); // Thesis + Key Developments + Risk Factors
    for (const pill of cite1Pills) {
      expect(pill).toHaveAttribute("data-lens-state", "match");
      expect(pill.className).toContain("ring-2");
    }

    // Non-matching web ([2]) and macro ([3]) pills soften with opacity-40 + data-lens-state="dimmed"
    const cite2Pills = screen.getAllByRole("button", { name: /\[2\]/ });
    expect(cite2Pills.length).toBeGreaterThanOrEqual(2);
    for (const pill of cite2Pills) {
      expect(pill).toHaveAttribute("data-lens-state", "dimmed");
      expect(pill.className).toContain("opacity-40");
    }

    const cite3Pills = screen.getAllByRole("button", { name: /\[3\]/ });
    expect(cite3Pills.length).toBeGreaterThanOrEqual(1);
    for (const pill of cite3Pills) {
      expect(pill).toHaveAttribute("data-lens-state", "dimmed");
      expect(pill.className).toContain("opacity-40");
    }

    // Source Pack filters cleanly to 1 filing
    const sourcePack = document.getElementById("source-pack") as HTMLElement;
    expect(sourcePack).toBeTruthy();
    expect(within(sourcePack).getByText(/Showing 1 of 3 sources/i)).toBeInTheDocument();
    expect(within(sourcePack).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();
    expect(
      within(sourcePack).queryByText("TSMC expands CoWoS packaging capacity"),
    ).not.toBeInTheDocument();

    // Clicking [1] opens CitationDrawer directly to NVIDIA Q1 FY2027 Form 10-Q
    fireEvent.click(cite1Pills[0]);
    const drawer = await screen.findByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    const inspected = within(drawer).getByRole("region", { name: /inspected source/i });
    expect(within(inspected).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();
    expect(within(inspected).getByText("1 / 3")).toBeInTheDocument();
    expect(within(inspected).getByText("p. 14")).toBeInTheDocument();

    // Close drawer and verify clicking a dimmed [2] pill also opens CitationDrawer to source #2
    fireEvent.click(within(drawer).getByRole("button", { name: /close provenance drawer/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /evidence & source provenance/i }),
      ).not.toBeInTheDocument();
    });

    fireEvent.click(cite2Pills[0]);
    const drawer2 = await screen.findByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    const inspected2 = within(drawer2).getByRole("region", { name: /inspected source/i });
    expect(
      within(inspected2).getByText("TSMC expands CoWoS packaging capacity"),
    ).toBeInTheDocument();
    expect(within(inspected2).getByText("2 / 3")).toBeInTheDocument();

    fireEvent.click(within(drawer2).getByRole("button", { name: /close provenance drawer/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /evidence & source provenance/i }),
      ).not.toBeInTheDocument();
    });

    // Clear lens restores all sources and idle pill state
    fireEvent.click(within(sourcePack).getByRole("button", { name: /clear lens/i }));
    expect(
      within(sourcePack).getByText("TSMC expands CoWoS packaging capacity"),
    ).toBeInTheDocument();
    for (const pill of screen.getAllByRole("button", { name: /\[2\]/ })) {
      expect(pill).toHaveAttribute("data-lens-state", "idle");
      expect(pill.className).not.toContain("opacity-40");
    }
  });

  it("renders HK$ currency on HKEX sector reports (prediction cards & technical snapshot) instead of hardcoded $", async () => {
    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    mockFetchReport.mockResolvedValue(HK_SECTOR_REPORT);

    renderWithProviders(<ReportDetailPage />);

    await screen.findByRole("heading", { name: "HK China Tech" });

    // Prediction card renders HK$520.00 at report → HK$548.50 (never $520.00)
    expect(screen.getByText(/HK\$520\.00 at report → HK\$548\.50/)).toBeInTheDocument();
    expect(screen.queryByText(/(?<!HK)\$520\.00/)).not.toBeInTheDocument();

    // Technical snapshot renders HK$ on price & SMAs
    expect(screen.getByText("HK$520.00")).toBeInTheDocument();
    expect(screen.getByText("HK$508.50")).toBeInTheDocument();
    expect(screen.getByText("HK$495.00")).toBeInTheDocument();

    // Download .md tooltip reflects HKEX report filename
    const downloadBtn = screen.getByRole("button", { name: /download \.md/i });
    expect(downloadBtn).toHaveAttribute("title", "Download hk-china-tech-report-3.md");
  });

  it("renders the 4-Tile Executive KPI Strip beneath the print-ready masthead", async () => {
    renderWithProviders(<ReportDetailPage />);

    const kpiStrip = await screen.findByTestId("report-kpi-strip");
    expect(kpiStrip.className).toContain("al-print-block");

    // Masthead uses <section> with al-print-block (not <header> which @media print hides)
    const masthead = screen.getByRole("region", { name: /sector report tear-sheet masthead/i });
    expect(masthead.tagName).toBe("SECTION");
    expect(masthead.className).toContain("al-print-block");

    const coverageTile = within(kpiStrip).getByTestId("report-kpi-coverage");
    expect(coverageTile).toHaveTextContent(/Sector Coverage/i);
    expect(coverageTile).toHaveTextContent(/1 ticker/i);
    expect(coverageTile).toHaveTextContent(/1 directional call/i);

    const validationTile = within(kpiStrip).getByTestId("report-kpi-validation");
    expect(validationTile).toHaveTextContent(/Validation & Citations/i);
    expect(validationTile).toHaveTextContent(/Verified/i);
    expect(validationTile).toHaveTextContent(/3 grounded sources/i);
    expect(validationTile).toHaveTextContent(/1 filing/i);

    const groundingTile = within(kpiStrip).getByTestId("report-kpi-grounding");
    expect(groundingTile).toHaveTextContent(/Evidence Grounding/i);
    expect(groundingTile).toHaveTextContent(/85%/);
    expect(groundingTile).toHaveTextContent(/8\.5\/10/);
    expect(groundingTile).toHaveTextContent(/14 articles/i);

    const publishedTile = within(kpiStrip).getByTestId("report-kpi-published");
    expect(publishedTile).toHaveTextContent(/Published Timestamp/i);
    expect(publishedTile).toHaveTextContent(/Jun 12, 2026/i);
    expect(publishedTile).toHaveTextContent(/Report #1/i);
  });

  it("defaults dense report sections to Compact View bullets with hover previews, structured tables, and warm-gold Full Prose toggle", async () => {
    const DENSE_TABLE_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      analysis: [
        "## THESIS",
        "Blackwell rack deliveries accelerate datacenter capex across hyperscalers [1] while foundry utilization stays booked [2].",
        "",
        "## KEY DEVELOPMENTS",
        "NVIDIA Form 10-Q confirms Data Center revenue surged 42.5% YoY vs. consensus expectations [1] . U.S. hyperscaler capex budgets accelerated into Q3 on rack-scale orders [SOURCE: SEC NVDA 10-Q] . CoWoS packaging lines stay fully allocated through Q4 [2] .",
        "",
        "## COMPANY SPOTLIGHT",
        "| Ticker | Direction | Expected Move | Key Driver |",
        "| --- | --- | --- | --- |",
        "| NVDA | BULLISH | +5% to +8% | Blackwell rack demand [1] |",
        "| TSM | BULLISH | +3% to +5% | CoWoS utilization booked [2] |",
      ].join("\n"),
    };
    mockFetchReport.mockResolvedValue(DENSE_TABLE_REPORT);

    renderWithProviders(<ReportDetailPage />);

    const breakdown = await screen.findByTestId("report-analysis-breakdown");
    const toggleGroup = within(breakdown).getByTestId("report-view-toggle");
    expect(toggleGroup.className).toContain("al-print-hide");
    expect(toggleGroup.className).toContain("print:hidden");

    const compactBtn = within(toggleGroup).getByRole("button", { name: /compact view/i });
    const proseBtn = within(toggleGroup).getByRole("button", { name: /full prose/i });
    expect(compactBtn).toHaveAttribute("aria-pressed", "true");
    expect(proseBtn).toHaveAttribute("aria-pressed", "false");
    expect(compactBtn.className).toContain("border-[var(--al-gold)]");
    expect(compactBtn.className).toContain("bg-[#fef9eb]");
    expect(compactBtn.className).toContain("dark:bg-[#241d0c]");
    expect(compactBtn.className).not.toContain("bg-[var(--al-gold-container)]/70");
    expect(compactBtn.className).not.toContain("bg-black");
    expect(compactBtn.className).not.toContain("bg-foreground");

    // Dense KEY DEVELOPMENTS paragraph splits into 3 crisp bullet items preserving decimals, U.S., vs., and trimming stray space before '.'
    const keyDevCard = within(breakdown).getByTestId("report-section-key-developments");
    expect(keyDevCard.className).toContain("al-print-block");
    expect(within(keyDevCard).getByTestId("report-compact-view")).toBeInTheDocument();
    const keyDevItems = within(keyDevCard).getAllByRole("listitem");
    expect(keyDevItems).toHaveLength(3);
    expect(keyDevItems[0]).toHaveTextContent(/42\.5% YoY vs\. consensus expectations/i);
    expect(keyDevItems[0].textContent).not.toContain("[1] .");
    expect(keyDevItems[1]).toHaveTextContent(/U\.S\. hyperscaler capex budgets/i);
    expect(keyDevItems[1].textContent).toContain("↗ SEC NVDA 10-Q.");
    expect(keyDevItems[1].textContent).not.toContain("↗ SEC NVDA 10-Q .");
    expect(keyDevItems[2]).toHaveTextContent(/CoWoS packaging lines stay fully allocated/i);

    // Hovering inline [1] pill opens rich source hover preview tooltip
    const cite1Btn = within(keyDevItems[0]).getByRole("button", { name: /\[1\]/ });
    const cite1Wrapper = cite1Btn.parentElement!;
    fireEvent.mouseEnter(cite1Wrapper);
    const tooltip = within(cite1Wrapper).getByRole("tooltip");
    expect(within(tooltip).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();
    expect(within(tooltip).getByText("p. 14")).toBeInTheDocument();
    fireEvent.mouseLeave(cite1Wrapper);

    // Markdown pipe table renders as a real overflow-x-auto table with clickable [1] citation inside cell
    const spotlightCard = within(breakdown).getByTestId("report-section-company-spotlight");
    const tableWrap = within(spotlightCard).getByTestId("structured-markdown-table");
    expect(tableWrap.querySelector(".overflow-x-auto")).toBeTruthy();
    const table = within(tableWrap).getByRole("table");
    expect(within(table).getByRole("columnheader", { name: "Ticker" })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Key Driver" })).toBeInTheDocument();
    expect(within(table).getByText("NVDA")).toBeInTheDocument();
    expect(within(table).getByText("TSM")).toBeInTheDocument();
    expect(within(table).getByRole("button", { name: /\[1\]/ })).toBeInTheDocument();

    // Toggle to Full Prose and back to Compact View
    fireEvent.click(proseBtn);
    expect(proseBtn).toHaveAttribute("aria-pressed", "true");
    expect(compactBtn).toHaveAttribute("aria-pressed", "false");
    expect(proseBtn.className).toContain("border-[var(--al-gold)]");
    expect(proseBtn.className).not.toContain("bg-black");
    expect(within(keyDevCard).getByTestId("report-full-prose-view")).toBeInTheDocument();
    expect(within(keyDevCard).queryByTestId("report-compact-view")).not.toBeInTheDocument();
    // Structured table stays rendered cleanly in Full Prose too
    expect(within(spotlightCard).getByRole("table")).toBeInTheDocument();

    fireEvent.click(compactBtn);
    expect(within(keyDevCard).getByTestId("report-compact-view")).toBeInTheDocument();
  });

  it("renders zero stray space before punctuation after inline citations in Executive Thesis, Section Checkpoints, and Verified Source Pack", async () => {
    const CITATION_SPACING_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      analysis: [
        "## THESIS",
        "TSMC CoWoS-L packaging expansions confirm durable hyperscaler GPU rack orders for NVDA [1] .",
        "",
        "## KEY DEVELOPMENTS",
        "- Hyperscaler cloud capex revisions rose 14% YoY, keeping rack lead times extended [2] .",
        "- NVIDIA Form 10-Q confirms gross margins held above 70% [SOURCE: SEC NVDA 10-Q] , while networking attach rates rose [1] .",
        "",
        "## RISK ASSESSMENT",
        "Higher 10-year Treasury yields could compress multiples [3] .",
      ].join("\n"),
      news_summary:
        "Fourteen sector articles synthesized across capex disclosures and packaging checks [1][2] . Consensus points to manageable rate sensitivity [3] .",
    };
    mockFetchReport.mockResolvedValue(CITATION_SPACING_REPORT);

    renderWithProviders(<ReportDetailPage />);

    // Executive Thesis: zero stray space before '.' and zero horizontal pill margin
    const thesisBanner = await screen.findByTestId("report-executive-thesis");
    expect(thesisBanner.textContent).toContain("orders for NVDA ↗ [1].");
    expect(thesisBanner.textContent).not.toContain("↗ [1] .");
    expect(thesisBanner.textContent).not.toContain("[1] .");

    const thesisCite1 = within(thesisBanner).getByRole("button", { name: /\[1\]/ });
    const thesisCite1Wrapper = thesisCite1.parentElement as HTMLElement;
    expect(thesisCite1.className).toContain("mx-0");
    expect(thesisCite1.className).toContain("mr-0");
    expect(thesisCite1.className).toContain("pr-1");
    expect(thesisCite1.className).not.toMatch(/\b(?:mx-(?!0\b)|mr-(?!0\b))/);
    expect(thesisCite1Wrapper.className).toContain("ml-0.5");
    expect(thesisCite1Wrapper.className).toContain("mr-0");
    expect(thesisCite1Wrapper.className).not.toMatch(/\b(?:mx-|mr-(?!0\b))/);
    expect(thesisCite1).toHaveAttribute("data-followed-by-punctuation", "true");
    expect(thesisCite1.style.margin).toBe("0px");
    expect(thesisCite1Wrapper.style.marginRight).toBe("0px");
    expect(thesisCite1Wrapper.style.paddingRight).toBe("0px");
    expect(thesisCite1Wrapper.nextSibling?.textContent?.startsWith(".")).toBe(true);

    // Structured Section Checkpoints bullets: zero stray space before '.' or ','
    const keyDevCard = screen.getByTestId("report-section-key-developments");
    const bullets = within(keyDevCard).getAllByRole("listitem");
    expect(bullets).toHaveLength(2);
    expect(bullets[0].textContent).toContain("lead times extended ↗ [2].");
    expect(bullets[0].textContent).not.toContain("↗ [2] .");
    expect(bullets[1].textContent).toContain("↗ SEC NVDA 10-Q,");
    expect(bullets[1].textContent).not.toContain("↗ SEC NVDA 10-Q ,");
    expect(bullets[1].textContent).toContain("↗ [1].");
    expect(bullets[1].textContent).not.toContain("↗ [1] .");

    const riskCard = screen.getByTestId("report-section-risk-assessment");
    expect(riskCard.textContent).toContain("compress multiples ↗ [3].");
    expect(riskCard.textContent).not.toContain("↗ [3] .");

    // Verified Source Pack summary: adjacent [1][2]. and trailing [3]. render cleanly without " ."
    const sourcePack = document.getElementById("source-pack") as HTMLElement;
    expect(sourcePack).toBeTruthy();
    expect(sourcePack.textContent).toContain("↗ [1] ↗ [2].");
    expect(sourcePack.textContent).not.toContain("↗ [2] .");
    expect(sourcePack.textContent).toContain("rate sensitivity ↗ [3].");
    expect(sourcePack.textContent).not.toContain("↗ [3] .");
    const sourceCite1 = within(sourcePack).getByRole("button", { name: /\[1\]/ });
    const sourceCite2 = within(sourcePack).getByRole("button", { name: /\[2\]/ });
    expect(sourceCite1).not.toHaveAttribute("data-followed-by-punctuation");
    expect(sourceCite1.className).not.toContain("pr-1");
    expect(sourceCite2).toHaveAttribute("data-followed-by-punctuation", "true");
    expect(sourceCite2.className).toContain("pr-1");
  });

  it("resolves Card ↗ directly to /signals/{id} from latest fetched cards when prediction.signal_card_id is absent", async () => {
    const ABSENT_CARD_ID_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      predictions: [
        {
          ...US_SECTOR_REPORT.predictions[0],
          id: 910,
          signal_card_id: null,
          ticker: "NVDA",
        },
        {
          ...US_SECTOR_REPORT.predictions[0],
          id: 911,
          signal_card_id: 121,
          ticker: "MSFT",
        },
        {
          ...US_SECTOR_REPORT.predictions[0],
          id: 912,
          signal_card_id: null,
          ticker: "AMD",
        },
      ],
    };
    mockFetchReport.mockResolvedValue(ABSENT_CARD_ID_REPORT);
    mockFetchSignals.mockResolvedValue({
      items: [
        {
          id: 11,
          ticker: "NVDA",
          created_at: "2026-06-10T08:00:00Z",
        },
        {
          id: 42,
          ticker: "NVDA",
          created_at: "2026-06-12T09:30:00Z",
        },
        {
          id: 77,
          ticker: "MSFT",
          created_at: "2026-06-12T09:30:00Z",
        },
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<ReportDetailPage />);

    const callsSection = await screen.findByTestId("report-directional-calls");

    // NVDA has no signal_card_id -> resolves to newest fetched NVDA card (/signals/42)
    await waitFor(() => {
      const nvdaActions = within(callsSection).getByTestId("directional-call-actions-NVDA");
      expect(within(nvdaActions).getByRole("link", { name: "Card ↗" })).toHaveAttribute(
        "href",
        "/signals/42",
      );
    });
    const nvdaCardLink = within(
      within(callsSection).getByTestId("directional-call-actions-NVDA"),
    ).getByRole("link", { name: "Card ↗" });
    expect(nvdaCardLink).toHaveAttribute("title", "Open NVDA Signal Card #42");

    // MSFT has explicit signal_card_id = 121 -> prioritizes 121 over fetched card 77
    const msftActions = within(callsSection).getByTestId("directional-call-actions-MSFT");
    expect(within(msftActions).getByRole("link", { name: "Card ↗" })).toHaveAttribute(
      "href",
      "/signals/121",
    );

    // AMD has neither signal_card_id nor fetched card -> falls back to /signals?ticker=AMD
    const amdActions = within(callsSection).getByTestId("directional-call-actions-AMD");
    expect(within(amdActions).getByRole("link", { name: "Card ↗" })).toHaveAttribute(
      "href",
      "/signals?ticker=AMD",
    );

    // Parsed-signal fallback path (predictions: []) also resolves NVDA Card ↗ to /signals/42
    cleanup();
    mockFetchReport.mockResolvedValue({ ...US_SECTOR_REPORT, predictions: [] });
    renderWithProviders(<ReportDetailPage />);
    const parsedCalls = await screen.findByTestId("report-directional-calls");
    await waitFor(() => {
      const parsedNvdaActions = within(parsedCalls).getByTestId("directional-call-actions-NVDA");
      expect(within(parsedNvdaActions).getByRole("link", { name: "Card ↗" })).toHaveAttribute(
        "href",
        "/signals/42",
      );
    });
  });

  it("renders bidirectional Desk → and Card ↗ action links in One-Week Directional Calls for persisted predictions and parsed-signal fallback", async () => {
    const MULTI_CALL_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      predictions: [
        ...US_SECTOR_REPORT.predictions,
        {
          id: 902,
          signal_card_id: null,
          report_id: 1,
          ticker: "TSM",
          price_at_report: 172.5,
          change_1w_at_report: 1.4,
          price_1w_later: null,
          actual_change_1w: null,
          checked_at: null,
          prediction_correct: null,
          ai_direction: "BULLISH",
          ai_predicted_change: "+3% to +5%",
          ai_reasoning: "CoWoS utilization stays fully booked [2].",
          ai_risk: "FX headwinds.",
        },
      ],
    };
    mockFetchReport.mockResolvedValue(MULTI_CALL_REPORT);

    renderWithProviders(<ReportDetailPage />);

    const callsSection = await screen.findByTestId("report-directional-calls");

    // Row 1 (NVDA, signal_card_id = 121): Desk → /tickers?ticker=NVDA, Card ↗ /signals/121
    const nvdaRow = within(callsSection).getByTestId("directional-call-row-NVDA");
    const nvdaActions = within(nvdaRow).getByTestId("directional-call-actions-NVDA");
    expect(nvdaActions.className).toContain("print:hidden");
    expect(nvdaActions.className).toContain("al-print-hide");

    const nvdaDesk = within(nvdaActions).getByRole("link", { name: "Desk →" });
    const nvdaCard = within(nvdaActions).getByRole("link", { name: "Card ↗" });
    expect(nvdaDesk).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaCard).toHaveAttribute("href", "/signals/121");

    // Row 2 (TSM, signal_card_id = null): Desk → /tickers?ticker=TSM, Card ↗ /signals?ticker=TSM
    const tsmRow = within(callsSection).getByTestId("directional-call-row-TSM");
    const tsmActions = within(tsmRow).getByTestId("directional-call-actions-TSM");
    const tsmDesk = within(tsmActions).getByRole("link", { name: "Desk →" });
    const tsmCard = within(tsmActions).getByRole("link", { name: "Card ↗" });
    expect(tsmDesk).toHaveAttribute("href", "/tickers?ticker=TSM");
    expect(tsmCard).toHaveAttribute("href", "/signals?ticker=TSM");

    // Fallback path when report.predictions is empty (parsed signals from markdown)
    cleanup();
    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    mockFetchReport.mockResolvedValue({ ...HK_SECTOR_REPORT, predictions: [] });

    renderWithProviders(<ReportDetailPage />);

    const hkCalls = await screen.findByTestId("report-directional-calls");
    const tencentActions = within(hkCalls).getByTestId("directional-call-actions-0700.HK");
    expect(tencentActions.className).toContain("print:hidden");
    expect(within(tencentActions).getByRole("link", { name: "Desk →" })).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK",
    );
    expect(within(tencentActions).getByRole("link", { name: "Card ↗" })).toHaveAttribute(
      "href",
      "/signals?ticker=0700.HK",
    );
  });
});

// ── 3. Settings Selected Gold Preset Badge Contrast Polish ────────────────────

describe("SettingsPage selected gold preset badge contrast", () => {
  it("renders high-contrast dark-tinted chip classes on active Google Gemini preset over warm gold", () => {
    mockedPathname = "/settings";
    renderWithProviders(<SettingsPage />);

    const presetGroup = screen.getByRole("group", { name: /provider quick presets/i });
    const geminiBtn = within(presetGroup).getByRole("button", { name: /google gemini/i });

    fireEvent.click(geminiBtn);
    expect(geminiBtn).toHaveAttribute("data-active", "true");

    const costBadge = within(geminiBtn).getByText("~$0.0065 / board");
    expect(costBadge.className).toContain("bg-[#7c5a00]");
    expect(costBadge.className).toContain("text-[#fffbeb]");
    expect(costBadge.className).toContain("border-[#5f4300]");
    expect(costBadge.className).toContain("dark:bg-[#2a2008]");
    expect(costBadge.className).toContain("dark:border-[#9e7715]");
    expect(costBadge.className).toContain("dark:text-[#fde68a]");
    expect(costBadge.className).not.toContain("bg-black/20");
    expect(costBadge.className).not.toContain("dark:bg-black/15");
    expect(costBadge.style.background).toBe("");
  });
});

// ── 4. Quick-Jump Section TOC Strip & Scan-Time Pill (Cycle 64B) ─────────────

describe("ReportDetailPage Quick-Jump Section TOC & scan-time pill", () => {
  it("renders report-section-toc and report-read-time-pill when >= 2 named sections exist, smooth-scrolls and marks active on click, hides in Full Prose, and carries print:hidden", async () => {
    const filler = (token: string, count: number) =>
      Array.from({ length: count }, () => token).join(" ");

    const LONG_MULTI_SECTION_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      analysis: [
        "## THESIS",
        "Hyperscaler rack-scale orders accelerate AI semiconductor revenue across Q3 [1].",
        "",
        "## KEY DEVELOPMENTS",
        `NVIDIA Data Center shipments expanded sharply as ${filler("demand", 310)} [1].`,
        "",
        "## SUPPLY CHAIN ANALYSIS",
        `Foundry CoWoS packaging capacity remains tight with ${filler("wafer", 310)} [2].`,
        "",
        "## RISK FACTORS",
        `Export licensing rules and sovereign demand pacing pose ${filler("headwind", 310)} [3].`,
        "",
        "## PRICE PREDICTIONS",
        "**NVDA**: BULLISH | Expected move: +5% to +8%",
      ].join("\n"),
    };
    mockFetchReport.mockResolvedValue(LONG_MULTI_SECTION_REPORT);

    renderWithProviders(<ReportDetailPage />);

    const toc = await screen.findByTestId("report-section-toc");
    expect(toc.className).toContain("al-print-hide");
    expect(toc.className).toContain("print:hidden");
    expect(toc.className).toContain("min-w-0");
    expect(toc.className).toContain("max-w-full");
    expect(toc.className).toContain("flex-wrap");
    expect(toc.className).toContain("gap-1.5");
    expect(within(toc).getByText("Jump to:")).toBeInTheDocument();

    // ~960 words across analysis -> round(960 / 240) = 4 min scan
    const readTimePill = screen.getByTestId("report-read-time-pill");
    expect(readTimePill).toHaveTextContent("~4 min scan");
    expect(readTimePill.className).toContain("tabular-nums");
    expect(readTimePill.className).toContain("al-print-hide");
    expect(readTimePill.className).toContain("print:hidden");

    const btn0 = screen.getByTestId("report-toc-btn-0");
    const btn1 = screen.getByTestId("report-toc-btn-1");
    const btn2 = screen.getByTestId("report-toc-btn-2");

    expect(btn0).toHaveTextContent("01 Key Developments");
    expect(btn1).toHaveTextContent("02 Supply Chain");
    expect(btn2).toHaveTextContent("03 Risk Factors");
    for (const btn of [btn0, btn1, btn2]) {
      expect(btn.className).toContain("al-chip-btn");
      expect(btn.className).toContain("print:hidden");
    }

    // Section 0 starts active; others start inactive
    expect(btn0).toHaveAttribute("data-active", "true");
    expect(btn0).toHaveAttribute("aria-current", "location");
    expect(btn1).toHaveAttribute("data-active", "false");
    expect(btn1).not.toHaveAttribute("aria-current");
    expect(btn2).toHaveAttribute("data-active", "false");
    expect(btn2).not.toHaveAttribute("aria-current");

    // Deterministic section anchor IDs exist in DOM
    const section0 = document.getElementById("report-section-0") as HTMLElement;
    const section1 = document.getElementById("report-section-1") as HTMLElement;
    const section2 = document.getElementById("report-section-2") as HTMLElement;
    expect(section0).toBeTruthy();
    expect(section1).toBeTruthy();
    expect(section2).toBeTruthy();

    const section1ScrollSpy = vi.fn();
    section1.scrollIntoView = section1ScrollSpy;

    // Clicking report-toc-btn-1 smooth-scrolls to #report-section-1 and marks active
    fireEvent.click(btn1);
    expect(section1ScrollSpy).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
    expect(btn1).toHaveAttribute("data-active", "true");
    expect(btn1).toHaveAttribute("aria-current", "location");
    expect(btn1.style.boxShadow).toBe("none");
    expect(btn0).toHaveAttribute("data-active", "false");
    expect(btn0).not.toHaveAttribute("aria-current");

    // Switching to Full Prose hides TOC & scan-time pill cleanly
    const toggleGroup = screen.getByTestId("report-view-toggle");
    fireEvent.click(within(toggleGroup).getByRole("button", { name: /full prose/i }));
    expect(screen.queryByTestId("report-section-toc")).toBeNull();
    expect(screen.queryByTestId("report-read-time-pill")).toBeNull();

    // Switching back to Compact View restores TOC & scan-time pill
    fireEvent.click(within(toggleGroup).getByRole("button", { name: /compact view/i }));
    expect(screen.getByTestId("report-section-toc")).toBeInTheDocument();
    expect(screen.getByTestId("report-read-time-pill")).toHaveTextContent("~4 min scan");
  });

  it("hides report-section-toc when fewer than 2 named sections exist and exports ONLY default from reports/[id]/page.tsx", async () => {
    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    mockFetchReport.mockResolvedValue(HK_SECTOR_REPORT);

    renderWithProviders(<ReportDetailPage />);

    await screen.findByRole("heading", { name: "HK China Tech" });
    expect(screen.queryByTestId("report-section-toc")).toBeNull();
    expect(screen.queryByTestId("report-read-time-pill")).toBeNull();

    // Next.js 16 App Router page.tsx contract: strictly `export default` ONLY
    const pageModule = await import("@/app/reports/[id]/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
  });
});

// ── 5. Editorial Reading Ergonomics Parity (Cycle 87C) ───────────────────────

describe("ReportDetailPage editorial reading ergonomics parity (Focus Width + Collapsible Sections)", () => {
  it("toggles max-w-3xl Focus Width across Compact & Full Prose modes, collapses/expands sections with print:block, auto-expands collapsed section on TOC click, and fires opt-in playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { container } = renderWithProviders(<ReportDetailPage />);

      const widthBtn = await screen.findByTestId("report-reading-width-toggle");
      const collapseAllBtn = screen.getByTestId("report-collapse-all-btn");
      const sectionsContainer = screen.getByTestId("report-sections-container");

      // Zero legacy .al-glass in rendered DOM and source file
      expect(container.querySelector(".al-glass")).toBeNull();
      const pageSource = fs.readFileSync(
        path.resolve(__dirname, "../app/reports/[id]/page.tsx"),
        "utf8",
      );
      expect(pageSource).not.toMatch(/\bal-glass\b/);

      // Next.js 16 route page contract: strictly default export ONLY
      const pageModule = await import("@/app/reports/[id]/page");
      expect(Object.keys(pageModule)).toEqual(["default"]);

      // Mobile 390x844 safe wrapping on control strip & print:hidden chrome
      expect(widthBtn.parentElement?.className).toContain("flex-wrap");
      expect(widthBtn.parentElement?.className).toContain("min-w-0");
      expect(widthBtn.parentElement?.className).toContain("max-w-full");
      expect(widthBtn.className).toContain("print:hidden");
      expect(widthBtn.className).toContain("al-print-hide");
      expect(collapseAllBtn.className).toContain("print:hidden");
      expect(collapseAllBtn.className).toContain("al-print-hide");

      // Initial reading width state: full width
      expect(widthBtn).toHaveAttribute("aria-pressed", "false");
      expect(widthBtn).toHaveTextContent("Focus Width");
      expect(sectionsContainer).toHaveAttribute("data-reading-width", "full");
      expect(sectionsContainer.className).toContain("transition-[max-width]");
      expect(sectionsContainer.className).toContain("duration-200");
      expect(sectionsContainer.className).toContain("print:max-w-none");
      expect(sectionsContainer.className).not.toContain("max-w-3xl");

      // Toggle Focus Width ON -> max-w-3xl mx-auto + tick cue
      fireEvent.click(widthBtn);
      expect(widthBtn).toHaveAttribute("aria-pressed", "true");
      expect(widthBtn).toHaveTextContent("Full Width");
      expect(sectionsContainer).toHaveAttribute("data-reading-width", "focus");
      expect(sectionsContainer.className).toContain("max-w-3xl");
      expect(sectionsContainer.className).toContain("mx-auto");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Switching to Full Prose preserves Focus Width cleanly
      const toggleGroup = screen.getByTestId("report-view-toggle");
      fireEvent.click(within(toggleGroup).getByRole("button", { name: /full prose/i }));
      expect(sectionsContainer).toHaveAttribute("data-reading-width", "focus");
      expect(sectionsContainer.className).toContain("max-w-3xl");
      fireEvent.click(within(toggleGroup).getByRole("button", { name: /compact view/i }));

      // Toggle Focus Width OFF -> full width
      soundSpy.mockClear();
      fireEvent.click(widthBtn);
      expect(widthBtn).toHaveAttribute("aria-pressed", "false");
      expect(widthBtn).toHaveTextContent("Focus Width");
      expect(sectionsContainer).toHaveAttribute("data-reading-width", "full");
      expect(sectionsContainer.className).not.toContain("max-w-3xl");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Both sections (KEY DEVELOPMENTS = 0, RISK FACTORS = 1) start expanded
      const toggle0 = screen.getByTestId("report-section-toggle-0");
      const toggle1 = screen.getByTestId("report-section-toggle-1");
      const body0 = screen.getByTestId("report-section-body-0");
      const body1 = screen.getByTestId("report-section-body-1");

      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "false");
      expect(collapseAllBtn).toHaveTextContent("Collapse All");
      expect(toggle0).toHaveAttribute("aria-expanded", "true");
      expect(toggle1).toHaveAttribute("aria-expanded", "true");
      expect(body0).toHaveAttribute("data-collapsed", "false");
      expect(body1).toHaveAttribute("data-collapsed", "false");
      expect(body0.className).not.toContain("hidden");

      // Collapse All -> hides bodies on screen while preserving print:block for Print / PDF
      soundSpy.mockClear();
      fireEvent.click(collapseAllBtn);
      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "true");
      expect(collapseAllBtn).toHaveTextContent("Expand All");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      for (const [toggle, body] of [
        [toggle0, body0],
        [toggle1, body1],
      ] as const) {
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(body).toHaveAttribute("data-collapsed", "true");
        expect(body.className).toContain("hidden");
        expect(body.className).toContain("print:block");
      }

      // Clicking a TOC jump pill for collapsed section 1 auto-expands section 1 before smooth-scrolling
      const section1El = document.getElementById("report-section-1") as HTMLElement;
      expect(section1El).toBeTruthy();
      const scrollSpy = vi.fn();
      section1El.scrollIntoView = scrollSpy;

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("report-toc-btn-1"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
      expect(toggle1).toHaveAttribute("aria-expanded", "true");
      expect(body1).toHaveAttribute("data-collapsed", "false");
      expect(body1.className).not.toContain("hidden");
      // Section 0 remains collapsed & master toggle returns to Collapse All
      expect(toggle0).toHaveAttribute("aria-expanded", "false");
      expect(body0).toHaveAttribute("data-collapsed", "true");
      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "false");
      expect(collapseAllBtn).toHaveTextContent("Collapse All");

      // Per-section header toggle expands section 0 independently
      soundSpy.mockClear();
      fireEvent.click(toggle0);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(toggle0).toHaveAttribute("aria-expanded", "true");
      expect(body0).toHaveAttribute("data-collapsed", "false");

      // Collapse All then Expand All restores all sections cleanly
      fireEvent.click(collapseAllBtn);
      expect(collapseAllBtn).toHaveTextContent("Expand All");
      fireEvent.click(collapseAllBtn);
      expect(collapseAllBtn).toHaveTextContent("Collapse All");
      expect(toggle0).toHaveAttribute("aria-expanded", "true");
      expect(toggle1).toHaveAttribute("aria-expanded", "true");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("omits report-collapse-all-btn when fewer than 2 sections exist while keeping report-reading-width-toggle available", async () => {
    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    mockFetchReport.mockResolvedValue(HK_SECTOR_REPORT);

    renderWithProviders(<ReportDetailPage />);

    const widthBtn = await screen.findByTestId("report-reading-width-toggle");
    expect(widthBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("report-collapse-all-btn")).toBeNull();
    expect(screen.getByTestId("report-section-toggle-0")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});

// ── 6. Live Book Overlap Strip & 1-Click Save Takeaway to Note (Cycle 114A) ──

describe("ReportDetailPage Your Book overlap strip & 1-click Save Takeaway to Note", () => {
  it("keeps report-detail-book-overlap hidden when portfolio is empty or holds only tickers outside the report", async () => {
    renderWithProviders(<ReportDetailPage />);
    await screen.findByRole("heading", { name: "AI & Semiconductors" });
    expect(screen.queryByTestId("report-detail-book-overlap")).toBeNull();

    // Holding a ticker not mentioned in US_SECTOR_REPORT keeps strip hidden
    act(() => {
      upsertPortfolioHolding({
        ticker: "1299.HK",
        shares: 1000,
        avgCost: 68.5,
      });
    });
    expect(screen.queryByTestId("report-detail-book-overlap")).toBeNull();
  });

  it("renders report-detail-book-overlap for owned US & HKEX holdings with 4-digit HKEX zero-padding fallback, share counts, /tickers links, and solid brushed-gold tokens", async () => {
    const CROSS_MARKET_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      predictions: [
        ...US_SECTOR_REPORT.predictions,
        {
          ...US_SECTOR_REPORT.predictions[0],
          id: 920,
          ticker: "700.HK",
          price_at_report: 520,
        },
      ],
      analysis: [
        US_SECTOR_REPORT.analysis,
        "**0700.HK**: BULLISH | Expected move: +4% to +7%",
        "**9988.HK**: NEUTRAL | Expected move: -1% to +2%",
      ].join("\n"),
    };
    mockFetchReport.mockResolvedValue(CROSS_MARKET_REPORT);

    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352.0 });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 438.0 });

    const { container } = renderWithProviders(<ReportDetailPage />);

    const strip = await screen.findByTestId("report-detail-book-overlap");
    expect(strip).toHaveTextContent(/In Your Book/i);
    expect(strip.className).toContain("flex-wrap");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(strip.className).toContain("border-[var(--al-gold)]");
    expect(strip.className).toContain("bg-[#fef9eb]");
    expect(strip.className).toContain("text-[#7c5a00]");
    expect(strip.className).toContain("dark:bg-[#241d0c]");
    expect(strip.className).toContain("dark:text-[#f5d57a]");

    // US holding pill
    const nvdaPill = within(strip).getByTestId("report-detail-book-pill-NVDA");
    expect(nvdaPill).toHaveTextContent("NVDA · 15 sh");
    expect(nvdaPill).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaPill.className).toContain("border-[var(--al-gold)]");
    expect(nvdaPill.className).toContain("bg-[#fef9eb]");
    expect(nvdaPill.className).toContain("text-[#7c5a00]");
    expect(nvdaPill.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaPill.className).toContain("dark:text-[#f5d57a]");

    // HKEX holding pill matched across 700.HK (report prediction) & 0700.HK (extractedSignals & portfolio) without duplication
    const hkPills = within(strip).getAllByTestId("report-detail-book-pill-0700.HK");
    expect(hkPills).toHaveLength(1);
    expect(hkPills[0]).toHaveTextContent("0700.HK · 200 sh");
    expect(hkPills[0]).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    // Unmentioned portfolio holding & unowned report ticker are omitted
    expect(within(strip).queryByTestId("report-detail-book-pill-MSFT")).toBeNull();
    expect(within(strip).queryByTestId("report-detail-book-pill-9988.HK")).toBeNull();

    // Zero .al-glass tokens in DOM
    expect(container.querySelector(".al-glass")).toBeNull();
  });

  it("targets owned ticker first for report-detail-save-note-btn, and falls back to first prediction or first extracted signal ticker when unowned", async () => {
    const MULTI_PRED_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      predictions: [
        {
          ...US_SECTOR_REPORT.predictions[0],
          id: 930,
          ticker: "AMD",
        },
        {
          ...US_SECTOR_REPORT.predictions[0],
          id: 931,
          ticker: "NVDA",
        },
      ],
    };
    mockFetchReport.mockResolvedValue(MULTI_PRED_REPORT);

    // 1. Unowned -> falls back to first prediction ticker (AMD)
    renderWithProviders(<ReportDetailPage />);
    const btn = await screen.findByTestId("report-detail-save-note-btn");
    expect(btn).toHaveAttribute(
      "title",
      "Save report takeaway to AMD private note",
    );
    expect(btn.className).toContain("print:hidden");
    expect(btn.className).toContain("al-print-hide");

    // 2. Adding NVDA to portfolio dynamically flips lead target to owned ticker NVDA
    act(() => {
      upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 140 });
    });
    expect(btn).toHaveAttribute(
      "title",
      "Save report takeaway to NVDA private note",
    );

    // 3. When predictions is empty and unowned -> falls back to first extractedSignal ticker (0700.HK)
    cleanup();
    clearPortfolioState();
    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    mockFetchReport.mockResolvedValue({ ...HK_SECTOR_REPORT, predictions: [] });

    renderWithProviders(<ReportDetailPage />);
    const hkBtn = await screen.findByTestId("report-detail-save-note-btn");
    expect(hkBtn).toHaveAttribute(
      "title",
      "Save report takeaway to 0700.HK private note",
    );
  });

  it("hides report-detail-save-note-btn cleanly when the report contains neither predictions nor extracted signal tickers", async () => {
    const MACRO_ONLY_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      predictions: [],
      analysis: [
        "## THESIS",
        "Global semiconductor capex remains resilient across leading-edge fabs.",
        "",
        "## KEY DEVELOPMENTS",
        "Foundry utilization tracked above 90% in Q2.",
      ].join("\n"),
    };
    mockFetchReport.mockResolvedValue(MACRO_ONLY_REPORT);

    renderWithProviders(<ReportDetailPage />);
    await screen.findByRole("heading", { name: "AI & Semiconductors" });
    expect(screen.queryByTestId("report-detail-save-note-btn")).toBeNull();
    expect(screen.queryByTestId("report-detail-book-overlap")).toBeNull();
  });

  it("saves <= 200 char clean summary with stripped [SOURCE:...] tags and ellipsis truncation, plays 'complete', renders 'Saved' with zero duplicate checkmark prefix, and resets after 1800ms", async () => {
    const LONG_THESIS_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      analysis: [
        "## THESIS",
        "Blackwell rack deliveries accelerate hyperscaler datacenter capex across global cloud providers while CoWoS advanced packaging capacity stays completely booked through Q4 and networking attach rates expand meaningfully across enterprise clusters [1] [SOURCE: SEC NVDA 10-Q].",
        "",
        "## KEY DEVELOPMENTS",
        "Data Center revenue grew 42% YoY [1].",
      ].join("\n"),
    };
    mockFetchReport.mockResolvedValue(LONG_THESIS_REPORT);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<ReportDetailPage />);
      const saveBtn = await screen.findByTestId("report-detail-save-note-btn");
      expect(saveBtn).toHaveTextContent("Save to Note");

      vi.useFakeTimers();
      try {
        fireEvent.click(saveBtn);

        const savedEntry = getTickerNote("NVDA");
        expect(savedEntry).not.toBeNull();
        expect(savedEntry!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
        expect(savedEntry!.note).toMatch(/^\[Report #1 · AI & Semiconductors\] /);
        expect(savedEntry!.note).not.toContain("[SOURCE:");
        expect(savedEntry!.note).not.toContain("[1]");
        expect(savedEntry!.note.endsWith("…")).toBe(true);

        expect(soundSpy).toHaveBeenCalledWith("complete");
        expect(saveBtn).toHaveAttribute("data-saved", "true");
        expect(saveBtn.textContent?.trim()).toBe("Saved");
        expect(saveBtn.textContent).not.toContain("✓");

        // Holds Saved state just before 1800ms
        act(() => {
          vi.advanceTimersByTime(1700);
        });
        expect(saveBtn).toHaveAttribute("data-saved", "true");
        expect(saveBtn.textContent?.trim()).toBe("Saved");

        // Reverts cleanly at 1800ms
        act(() => {
          vi.advanceTimersByTime(150);
        });
        expect(saveBtn).toHaveAttribute("data-saved", "false");
        expect(saveBtn.textContent?.trim()).toBe("Save to Note");
      } finally {
        vi.useRealTimers();
      }
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("clears pending Save to Note confirmation timeout cleanly on unmount", async () => {
    const { unmount } = renderWithProviders(<ReportDetailPage />);
    const saveBtn = await screen.findByTestId("report-detail-save-note-btn");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    try {
      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveAttribute("data-saved", "true");

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      // Advancing past 1800ms after unmount does not throw or trigger stale state updates
      act(() => {
        vi.advanceTimersByTime(2000);
      });
    } finally {
      clearTimeoutSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it("enforces strict default-only Next.js 16 page export and zero .al-glass tokens in reports/[id]/page.tsx", async () => {
    const pageModule = await import("@/app/reports/[id]/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);

    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/[id]/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(/\bal-glass\b/);
    expect(pageSource).not.toMatch(/export\s+(?:const|function|type|interface|class)\s+/);
  });
});

// ── 7. Cycle 134C: Prediction Row Pin, Blitz Tickers & Ask Chat ──────────────

describe("ReportDetailPage Cycle 134C: Prediction Pin, Blitz Tickers & Ask Chat", () => {
  it("toggles report-pred-pin-NVDA with solid brushed-gold active pill, star fill, pinned store persistence, and playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<ReportDetailPage />);

      const pinBtn = await screen.findByTestId("report-pred-pin-NVDA");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn.className).toContain("al-print-hide");
      expect(pinBtn.className).toContain("print:hidden");
      expect(pinBtn.className).toContain("whitespace-nowrap");
      expect(pinBtn.className).not.toContain("bg-[#fef9eb]");

      // Click to pin
      fireEvent.click(pinBtn);
      expect(readPinnedTickers()).toEqual(["NVDA"]);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveAttribute("data-pinned", "true");
      expect(pinBtn).toHaveTextContent("Pinned");
      expect(pinBtn.className).toContain("border-[var(--al-gold)]");
      expect(pinBtn.className).toContain("bg-[#fef9eb]");
      expect(pinBtn.className).toContain("text-[#7c5a00]");
      expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
      expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
      const activeStar = pinBtn.querySelector("svg");
      expect(activeStar?.getAttribute("class")).toContain("fill-current");

      // Click again to unpin
      soundSpy.mockClear();
      fireEvent.click(pinBtn);
      expect(readPinnedTickers()).toEqual([]);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("canonicalizes US lowercase and HKEX unpadded .HK tickers on prediction and parsed-signal pin buttons", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const MIXED_TICKER_REPORT: ReportDetail = {
        ...US_SECTOR_REPORT,
        predictions: [
          {
            ...US_SECTOR_REPORT.predictions[0],
            id: 961,
            ticker: " amd ",
          },
          {
            ...US_SECTOR_REPORT.predictions[0],
            id: 962,
            ticker: "700.hk",
          },
        ],
      };
      mockFetchReport.mockResolvedValue(MIXED_TICKER_REPORT);

      renderWithProviders(<ReportDetailPage />);

      const amdPin = await screen.findByTestId("report-pred-pin-AMD");
      const hkPin = screen.getByTestId("report-pred-pin-0700.HK");

      fireEvent.click(hkPin);
      expect(readPinnedTickers()).toEqual(["0700.HK"]);
      expect(hkPin).toHaveAttribute("aria-pressed", "true");
      expect(hkPin).toHaveAttribute("data-pinned", "true");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      fireEvent.click(amdPin);
      expect(readPinnedTickers()).toEqual(["AMD", "0700.HK"]);
      expect(amdPin).toHaveAttribute("aria-pressed", "true");

      // Parsed-signal fallback path (predictions: []) also exposes canonical pin buttons
      cleanup();
      clearPinnedTickers();
      mockedParamsId = "3";
      mockedPathname = "/reports/3";
      mockFetchReport.mockResolvedValue({ ...HK_SECTOR_REPORT, predictions: [] });

      renderWithProviders(<ReportDetailPage />);
      const parsedHkPin = await screen.findByTestId("report-pred-pin-0700.HK");
      const parsedBabaPin = screen.getByTestId("report-pred-pin-9988.HK");
      fireEvent.click(parsedBabaPin);
      expect(readPinnedTickers()).toEqual(["9988.HK"]);
      expect(parsedBabaPin).toHaveAttribute("data-pinned", "true");
      expect(parsedHkPin).toHaveAttribute("data-pinned", "false");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("reactively syncs report-pred-pin button state when pinned-tickers-store updates externally", async () => {
    renderWithProviders(<ReportDetailPage />);

    const pinBtn = await screen.findByTestId("report-pred-pin-NVDA");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");

    act(() => {
      togglePinnedTicker("NVDA");
    });
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");

    act(() => {
      clearPinnedTickers();
    });
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");
    expect(pinBtn).toHaveTextContent("Pin");
  });

  it("hides report-detail-blitz-btn when the report has zero prediction/signal tickers", async () => {
    const ZERO_TICKER_REPORT: ReportDetail = {
      ...US_SECTOR_REPORT,
      predictions: [],
      analysis: [
        "## THESIS",
        "Global semiconductor capex remains resilient across leading-edge fabs.",
        "",
        "## KEY DEVELOPMENTS",
        "Foundry utilization tracked above 90% in Q2.",
      ].join("\n"),
    };
    mockFetchReport.mockResolvedValue(ZERO_TICKER_REPORT);

    renderWithProviders(<ReportDetailPage />);

    await screen.findByRole("heading", { name: "AI & Semiconductors" });
    expect(screen.queryByTestId("report-detail-blitz-btn")).toBeNull();
    expect(screen.getByTestId("report-detail-ask-chat-btn")).toBeInTheDocument();
  });

  it("deduplicates and canonicalizes tickers across predictions and signal_cards to display exact Blitz Tickers (N) count", async () => {
    const DEDUP_REPORT = {
      ...US_SECTOR_REPORT,
      predictions: [
        { ...US_SECTOR_REPORT.predictions[0], id: 970, ticker: "NVDA" },
        { ...US_SECTOR_REPORT.predictions[0], id: 971, ticker: "700.HK" },
        { ...US_SECTOR_REPORT.predictions[0], id: 972, ticker: "0700.HK" },
      ],
      signal_cards: [
        { id: 501, ticker: "TSM" },
        { id: 502, ticker: "nvda" },
      ],
    } as ReportDetail;
    mockFetchReport.mockResolvedValue(DEDUP_REPORT);

    renderWithProviders(<ReportDetailPage />);

    const blitzBtn = await screen.findByTestId("report-detail-blitz-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Tickers (3)");
    expect(blitzBtn.className).toContain("al-print-hide");
    expect(blitzBtn.className).toContain("print:hidden");
    expect(blitzBtn.className).toContain("whitespace-nowrap");
    expect(blitzBtn.className).toContain("tabular-nums");
    expect(blitzBtn.className).toContain("border-[var(--al-gold)]");
    expect(blitzBtn.className).toContain("bg-[#fef9eb]");
    expect(blitzBtn.className).toContain("text-[#7c5a00]");
    expect(blitzBtn.className).toContain("dark:bg-[#241d0c]");
    expect(blitzBtn.className).toContain("dark:text-[#f5d57a]");
  });

  it("launches InstantThesisPulseModal on reportTickers[0] with exact deduplicated tickerQueue, steps cleanly, resets on close, and plays tick audio", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const BLITZ_REPORT = {
        ...US_SECTOR_REPORT,
        predictions: [
          { ...US_SECTOR_REPORT.predictions[0], id: 980, ticker: "NVDA" },
          { ...US_SECTOR_REPORT.predictions[0], id: 981, ticker: "700.HK" },
        ],
        signal_cards: [
          { id: 601, ticker: "TSM" },
          { id: 602, ticker: "0700.HK" },
        ],
      } as ReportDetail;
      mockFetchReport.mockResolvedValue(BLITZ_REPORT);
      mockFetchSignals.mockResolvedValue({
        items: [
          {
            id: 701,
            ticker: "NVDA",
            run_id: "r1",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 5,
            one_line: "Blackwell rack demand stays supply constrained.",
            key_catalyst: "Hyperscaler Q3 capex revisions.",
            key_risk: "Export rule tightening.",
            confidence: 0.9,
            signal_type: "fundamental",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            created_at: "2026-06-12T09:00:00Z",
            status: "active",
          },
        ],
        total: 1,
        page: 1,
        page_size: 40,
      });

      renderWithProviders(<ReportDetailPage />);

      const blitzBtn = await screen.findByTestId("report-detail-blitz-btn");
      expect(blitzBtn).toHaveTextContent("Blitz Tickers (3)");

      fireEvent.click(blitzBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const drawer = await screen.findByTestId("instant-brief-drawer");
      expect(
        within(drawer).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("1 / 3");

      // Step through exact deduplicated queue: NVDA -> 0700.HK -> TSM
      fireEvent.click(
        within(drawer).getByRole("button", { name: /next stock in brief/i }),
      );
      expect(
        within(drawer).getByRole("heading", { name: "0700.HK" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("2 / 3");

      fireEvent.click(
        within(drawer).getByRole("button", { name: /next stock in brief/i }),
      );
      expect(
        within(drawer).getByRole("heading", { name: "TSM" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("3 / 3");

      // Close cleanly and verify reopen resets to reportTickers[0]
      fireEvent.click(
        within(drawer).getByRole("button", { name: /close instant brief/i }),
      );
      expect(screen.queryByTestId("instant-brief-drawer")).toBeNull();

      fireEvent.click(blitzBtn);
      const reopened = await screen.findByTestId("instant-brief-drawer");
      expect(
        within(reopened).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
      expect(
        within(reopened).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("1 / 3");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("dispatches OPEN_EVIDENCE_CHAT_EVENT with primary canonical ticker context and plays tick audio when clicking Ask Chat", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>)
          .detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      renderWithProviders(<ReportDetailPage />);

      const askChatBtn = await screen.findByTestId("report-detail-ask-chat-btn");
      expect(askChatBtn).toHaveTextContent("Ask Chat");
      expect(askChatBtn.className).toContain("al-print-hide");
      expect(askChatBtn.className).toContain("print:hidden");
      expect(askChatBtn.className).toContain("whitespace-nowrap");

      fireEvent.click(askChatBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0].ticker).toBe("NVDA");
      expect(dispatched[0].cardId).toBe(121);
      expect(dispatched[0].prompt).toContain("NVDA");
      expect(dispatched[0].prompt).toContain("AI & Semiconductors");

      // HKEX report normalizes unpadded 700.HK -> 0700.HK cleanly
      cleanup();
      dispatched.length = 0;
      soundSpy.mockClear();
      mockedParamsId = "3";
      mockedPathname = "/reports/3";
      mockFetchReport.mockResolvedValue({
        ...HK_SECTOR_REPORT,
        predictions: [
          { ...HK_SECTOR_REPORT.predictions[0], ticker: "700.HK" },
        ],
      });

      renderWithProviders(<ReportDetailPage />);
      const hkAskChatBtn = await screen.findByTestId(
        "report-detail-ask-chat-btn",
      );
      fireEvent.click(hkAskChatBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0].ticker).toBe("0700.HK");
      expect(dispatched[0].cardId).toBe(215);
      expect(dispatched[0].prompt).toContain("0700.HK");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
      soundSpy.mockRestore();
    }
  });

  it("renders Ask Chat cleanly on 0-ticker macro reports and dispatches OPEN_EVIDENCE_CHAT_EVENT with valid context", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>)
          .detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const MACRO_REPORT: ReportDetail = {
        ...HK_SECTOR_REPORT,
        predictions: [],
        analysis: [
          "## THESIS",
          "Southbound institutional inflows remain supportive across Hong Kong tech.",
        ].join("\n"),
      };
      mockedParamsId = "3";
      mockedPathname = "/reports/3";
      mockFetchReport.mockResolvedValue(MACRO_REPORT);

      renderWithProviders(<ReportDetailPage />);

      const askChatBtn = await screen.findByTestId("report-detail-ask-chat-btn");
      expect(screen.queryByTestId("report-detail-blitz-btn")).toBeNull();

      fireEvent.click(askChatBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0].ticker).toBe("0700.HK");
      expect(dispatched[0].prompt).toContain("HK China Tech");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
      soundSpy.mockRestore();
    }
  });

  it("enforces strict default-only Next.js 16 export, zero .al-glass, zero backdrop-blur, print:hidden, and mobile-safe flex-wrap classes", async () => {
    const pageModule = await import("@/app/reports/[id]/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);

    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/[id]/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(/\bal-glass\b/);
    expect(pageSource).not.toMatch(/\bbackdrop-blur/);
    expect(pageSource).not.toMatch(
      /export\s+(?:const|function|type|interface|class)\s+/,
    );

    const { container } = renderWithProviders(<ReportDetailPage />);
    const blitzBtn = await screen.findByTestId("report-detail-blitz-btn");
    const askChatBtn = screen.getByTestId("report-detail-ask-chat-btn");
    const pinBtn = screen.getByTestId("report-pred-pin-NVDA");
    const masthead = screen.getByRole("region", {
      name: /sector report tear-sheet masthead/i,
    });
    const lensBar = screen.getByRole("region", {
      name: /evidence provenance lens/i,
    });
    const callsSection = screen.getByTestId("report-directional-calls");

    expect(container.querySelector(".al-glass")).toBeNull();
    for (const region of [masthead, lensBar, callsSection]) {
      expect(region.className).not.toContain("backdrop-blur");
      expect(region.innerHTML).not.toContain("backdrop-blur");
    }

    const topActionGroup = blitzBtn.parentElement as HTMLElement;
    expect(topActionGroup.className).toContain("min-w-0");
    expect(topActionGroup.className).toContain("max-w-full");
    expect(topActionGroup.className).toContain("flex-wrap");
    expect(topActionGroup.className).toContain("al-print-hide");
    expect(topActionGroup.className).toContain("print:hidden");

    for (const control of [blitzBtn, askChatBtn, pinBtn]) {
      expect(control.className).toContain("al-print-hide");
      expect(control.className).toContain("print:hidden");
      expect(control.className).toContain("whitespace-nowrap");
      expect(control.className).toContain("max-w-full");
      expect(control.className).not.toContain("backdrop-blur");
      expect(control.textContent).not.toContain("✓");
    }
  });
});
