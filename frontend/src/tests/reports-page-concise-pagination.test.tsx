/**
 * Cycle 200 — Track 200A (236th Vitest Suite, 20 focused tests):
 * Concise Editorial Copy Diet & Smart Top-6 Report Card Slicing
 * (`DEFAULT_VISIBLE_REPORT_CARDS = 6`) for `/reports`
 * (`frontend/src/app/reports/page.tsx`).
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
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider, useMarket } from "@/lib/market-context";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type { MarketSectorCatalogResponse } from "@/lib/api";
import type { ReportSummary, Signal, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/reports",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => ({
  fetchAgents: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchReports: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
}));

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");

const US_TICKERS = [
  "NVDA",
  "MSFT",
  "LLY",
  "META",
  "AMZN",
  "JPM",
  "XOM",
  "RKLB",
  "LITE",
  "AAPL",
] as const;

const HK_TICKERS = [
  "0701.HK",
  "0702.HK",
  "0703.HK",
  "0704.HK",
  "0705.HK",
  "0706.HK",
  "0707.HK",
  "0708.HK",
] as const;

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function renderReportsPage(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

function MarketSwitchHarness() {
  const { setMarket } = useMarket();
  return (
    <div>
      <button
        type="button"
        data-testid="harness-market-us"
        onClick={() => setMarket("us")}
      >
        US
      </button>
      <button
        type="button"
        data-testid="harness-market-hk"
        onClick={() => setMarket("hk")}
      >
        HK
      </button>
    </div>
  );
}

function makeUsReports(count = 10, idBase = 1001): ReportSummary[] {
  return Array.from({ length: count }, (_, idx) => {
    const rank = idx + 1;
    const padded = String(rank).padStart(2, "0");
    // Reverse confidence & stagger news_used so Newest / Confidence / News produce distinct orderings
    const confidence = Number((5.2 + ((idx * 3 + 1) % 10) * 0.45).toFixed(1));
    const newsUsed = 6 + ((idx * 5 + 2) % 10) * 3;
    return {
      id: idBase + idx,
      sector_id: `sector_${padded}`,
      sector_name: `Sector ${padded} Memo`,
      created_at: `2026-06-${String(20 - idx).padStart(2, "0")}T08:00:00Z`,
      confidence_score: confidence,
      validation_status: idx < 8 ? "PASSED" : "PASSED (1 warning)",
      news_used: newsUsed,
      status: "active",
    };
  });
}

function makeHkReports(count = 8, idBase = 2001): ReportSummary[] {
  return Array.from({ length: count }, (_, idx) => {
    const rank = idx + 1;
    const padded = String(rank).padStart(2, "0");
    return {
      id: idBase + idx,
      sector_id: `hk_sector_${padded}`,
      sector_name: `HK Sector ${padded} Memo`,
      created_at: `2026-06-${String(18 - idx).padStart(2, "0")}T06:00:00Z`,
      confidence_score: 7 + (idx % 3),
      validation_status: idx < 6 ? "PASSED" : "PASSED (1 warning)",
      news_used: 10 + idx * 2,
      status: "active",
    };
  });
}

function makeSignalCard(
  ticker: string,
  id: number,
  signal: Signal = "BULLISH",
): SignalCard {
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${id}`,
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} desk thesis supported by verified filings.`,
    key_catalyst: `${ticker} capacity ramp ahead of consensus.`,
    key_risk: `${ticker} margin pressure risk.`,
    confidence: 0.86,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-06-20T09:00:00Z",
    status: "active",
  };
}

const US_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: US_TICKERS.map((ticker, idx) => {
    const padded = String(idx + 1).padStart(2, "0");
    return {
      id: `sector_${padded}`,
      name: `Sector ${padded} Memo`,
      instrument: ticker,
      instrument_name: `${ticker} ETF`,
      constituents: [ticker],
    };
  }),
};

const HK_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: HK_TICKERS.map((ticker, idx) => {
    const padded = String(idx + 1).padStart(2, "0");
    return {
      id: `hk_sector_${padded}`,
      name: `HK Sector ${padded} Memo`,
      instrument: ticker,
      instrument_name: `${ticker} ETF`,
      constituents: [ticker],
    };
  }),
};

const SEEDED_SIGNALS: SignalCard[] = [
  ...US_TICKERS.map((ticker, idx) =>
    makeSignalCard(
      ticker,
      7001 + idx,
      idx % 3 === 0 ? "BULLISH" : idx % 3 === 1 ? "NEUTRAL" : "BEARISH",
    ),
  ),
  ...HK_TICKERS.map((ticker, idx) =>
    makeSignalCard(ticker, 8001 + idx, "BULLISH"),
  ),
];

function renderedReportIds(): number[] {
  return screen
    .queryAllByTestId("report-archive-row")
    .map((row) => Number(row.getAttribute("data-report-id")));
}

beforeEach(async () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  deskAudio.setDeskSoundEnabled(false);

  const api = await import("@/lib/api");
  const usReports = makeUsReports(10, 1001);
  const hkReports = makeHkReports(8, 2001);

  vi.mocked(api.fetchReports).mockImplementation(async (params) => {
    if (params?.market === "hk") {
      return {
        items: hkReports,
        total: hkReports.length,
        page: params.page ?? 1,
        page_size: params.page_size ?? 15,
      };
    }
    if (params?.market === undefined) {
      const combined = [...usReports, ...hkReports];
      return {
        items: combined,
        total: combined.length,
        page: params?.page ?? 1,
        page_size: params?.page_size ?? 15,
      };
    }
    return {
      items: usReports,
      total: usReports.length,
      page: params.page ?? 1,
      page_size: params.page_size ?? 15,
    };
  });

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: SEEDED_SIGNALS,
    total: SEEDED_SIGNALS.length,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (mkt) =>
    mkt === "hk" ? HK_CATALOG : US_CATALOG,
  );

  vi.mocked(api.fetchAgents).mockResolvedValue([
    {
      id: 1,
      name: "Supply Chain Analyst",
      description: "Supply chain desk",
      is_builtin: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: null,
    },
  ]);

  vi.mocked(api.fetchSignalCard).mockImplementation(
    async (id) =>
      SEEDED_SIGNALS.find((card) => card.id === id) ?? SEEDED_SIGNALS[0],
  );
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("Cycle 200A — /reports Concise Editorial Copy & Smart Top-6 Card Slicing", () => {
  // 1
  it("1. enforces crisp 7-word header subtitle and concise health strip labels without legacy multi-sentence copy", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");

    expect(
      screen.getByRole("heading", { level: 1, name: "Recent Reports" }),
    ).toBeInTheDocument();

    const subtitle = screen.getByTestId("reports-header-subtitle");
    const subtitleText = (subtitle.textContent ?? "").trim();
    expect(subtitleText).toBe(
      "Archived runs with validation status and confidence.",
    );
    expect(countWords(subtitleText)).toBe(7);
    expect(document.body.textContent).not.toContain(
      "Every full pipeline run is archived here",
    );
    expect(document.body.textContent).not.toContain(
      "the raw data it was built on",
    );

    const healthStrip = screen.getByRole("region", { name: /archive health/i });
    expect(healthStrip).toHaveTextContent("Total archived");
    expect(healthStrip).toHaveTextContent("US runs");
    expect(healthStrip).toHaveTextContent("Passed validation");
    expect(healthStrip).toHaveTextContent("8 of 10 on page");
    expect(healthStrip).toHaveTextContent("Avg confidence");
    expect(healthStrip).toHaveTextContent("10 scored");
  });

  // 2
  it("2. enforces concise empty-state subtitle word budget and crisp Analyze CTA across US and HKEX scopes", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 15,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    const emptySection = await screen.findByRole("status", {
      name: /empty report archive/i,
    });
    expect(emptySection).toHaveTextContent("US Archive");
    expect(emptySection).toHaveTextContent("No reports yet");

    const emptySubtitle = screen.getByTestId("reports-empty-subtitle");
    const emptyText = (emptySubtitle.textContent ?? "").trim();
    expect(emptyText).toBe("Finished analyses archive here automatically.");
    expect(countWords(emptyText)).toBeLessThanOrEqual(6);
    expect(emptySection.textContent).not.toContain(
      "Run an analysis from the Decision Desk",
    );
    expect(emptySection.textContent).not.toContain("full provenance");

    expect(
      within(emptySection).getByRole("link", { name: /Analyze NVDA/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");

    // Switching scope to HKEX updates concise eyebrow and Analyze 0700.HK CTA
    fireEvent.click(screen.getByTestId("reports-scope-hk"));
    await waitFor(() => {
      const hkEmptySection = screen.getByRole("status", {
        name: /empty report archive/i,
      });
      expect(hkEmptySection).toHaveTextContent("HKEX Archive");
      expect(
        within(hkEmptySection).getByRole("link", { name: /Analyze 0700\.HK/i }),
      ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    });
  });

  // 3
  it("3. slices 10 archived reports to top 6 by default and renders reports-cards-pagination-bar with Showing 6 of 10 reports", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    const rows = await screen.findAllByTestId("report-archive-row");
    expect(rows).toHaveLength(6);
    expect(renderedReportIds()).toEqual([1001, 1002, 1003, 1004, 1005, 1006]);

    const bar = screen.getByTestId("reports-cards-pagination-bar");
    expect(bar).toHaveTextContent("Showing 6 of 10 reports");

    const toggleBtn = within(bar).getByTestId("reports-toggle-all-cards");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show all 10");
  });

  // 4
  it("4. omits reports-cards-pagination-bar when <= 6 reports (exact boundary 6 and 4) and activates at 7 reports", async () => {
    const api = await import("@/lib/api");
    const { default: ReportsPage } = await import("@/app/reports/page");

    // Boundary: exactly 6 reports -> pagination bar omitted
    const sixReports = makeUsReports(6, 1101);
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: sixReports,
      total: sixReports.length,
      page: 1,
      page_size: 15,
    });
    const sixView = renderReportsPage(<ReportsPage />);
    expect(await screen.findAllByTestId("report-archive-row")).toHaveLength(6);
    expect(
      screen.queryByTestId("reports-cards-pagination-bar"),
    ).not.toBeInTheDocument();
    sixView.unmount();

    // Below threshold: 4 reports -> pagination bar omitted
    const fourReports = makeUsReports(4, 1201);
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: fourReports,
      total: fourReports.length,
      page: 1,
      page_size: 15,
    });
    const fourView = renderReportsPage(<ReportsPage />);
    expect(await screen.findAllByTestId("report-archive-row")).toHaveLength(4);
    expect(
      screen.queryByTestId("reports-cards-pagination-bar"),
    ).not.toBeInTheDocument();
    fourView.unmount();

    // Threshold + 1: 7 reports -> slices to 6 with Show all 7
    const sevenReports = makeUsReports(7, 1301);
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: sevenReports,
      total: sevenReports.length,
      page: 1,
      page_size: 15,
    });
    renderReportsPage(<ReportsPage />);
    expect(await screen.findAllByTestId("report-archive-row")).toHaveLength(6);
    const bar = screen.getByTestId("reports-cards-pagination-bar");
    expect(bar).toHaveTextContent("Showing 6 of 7 reports");
    expect(within(bar).getByTestId("reports-toggle-all-cards")).toHaveTextContent(
      "Show all 7",
    );
  });

  // 5
  it("5. expands from 6 to all 10 reports via reports-toggle-all-cards with aria-expanded='true', rotating chevron, and playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");
    const toggleBtn = screen.getByTestId("reports-toggle-all-cards");

    expect(toggleBtn.querySelector("svg")?.getAttribute("class")).not.toContain(
      "rotate-180",
    );

    soundSpy.mockClear();
    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(10);
    expect(renderedReportIds()).toEqual([
      1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010,
    ]);
    expect(screen.getByTestId("reports-cards-pagination-bar")).toHaveTextContent(
      "Showing 10 of 10 reports",
    );
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(toggleBtn).toHaveTextContent("Show top 6");
    expect(toggleBtn.querySelector("svg")?.getAttribute("class")).toContain(
      "rotate-180",
    );
  });

  // 6
  it("6. collapses back from 10 to top 6 reports on second toggle click and fires playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");
    const toggleBtn = screen.getByTestId("reports-toggle-all-cards");

    fireEvent.click(toggleBtn);
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(10);

    soundSpy.mockClear();
    fireEvent.click(toggleBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-cards-pagination-bar")).toHaveTextContent(
      "Showing 6 of 10 reports",
    );
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show all 10");
    expect(toggleBtn.querySelector("svg")?.getAttribute("class")).not.toContain(
      "rotate-180",
    );
  });

  // 7
  it("7. automatically resets expanded list back to top 6 on Search query change and keeps collapsed state on clear", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(10);

    // Search "Sector" matches all 10 memos, yet resets back to top 6 via signature/handler
    const searchInput = screen.getByPlaceholderText(
      "Search archived memos by sector...",
    );
    fireEvent.change(searchInput, { target: { value: "Sector" } });

    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // Clearing search stays cleanly collapsed at top 6
    fireEvent.click(screen.getByLabelText("Clear archive search"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  // 8
  it("8. automatically resets back to top 6 when Validation filter changes (All -> Passed -> Warnings -> All)", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(10);

    const validationGroup = screen.getByRole("group", {
      name: /filter reports by validation status/i,
    });

    // Passed matches 8 reports -> resets cleanly to top 6
    fireEvent.click(
      within(validationGroup).getByRole("button", { name: /passed/i }),
    );
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-cards-pagination-bar")).toHaveTextContent(
      "Showing 6 of 8 reports",
    );
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // Warnings matches 2 reports -> hides pagination bar cleanly
    fireEvent.click(
      within(validationGroup).getByRole("button", { name: /warnings/i }),
    );
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(2);
    expect(
      screen.queryByTestId("reports-cards-pagination-bar"),
    ).not.toBeInTheDocument();

    // Switching back to All remains collapsed at top 6
    fireEvent.click(
      within(validationGroup).getByRole("button", { name: /^all/i }),
    );
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  // 9
  it("9. automatically resets back to top 6 when Sort mode switches (Newest -> Confidence -> News)", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(10);

    // Switch to Confidence -> resets to top 6 in confidence-descending order
    fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    const confFirst = renderedReportIds()[0];
    expect(confFirst).not.toBe(1001);

    // Expand under Confidence, then switch to News -> resets to top 6 again
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(10);

    fireEvent.click(screen.getByTestId("reports-page-sort-news"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  // 10
  it("10. automatically resets back to top 6 on Archive Scope switch (US -> All -> HKEX) and global Market switch", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(
      <>
        <MarketSwitchHarness />
        <ReportsPage />
      </>,
    );

    await screen.findAllByTestId("report-archive-row");
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(10);

    // Local scope switch US -> All (18 reports) resets cleanly to top 6
    fireEvent.click(screen.getByTestId("reports-scope-all"));
    await waitFor(() => {
      expect(
        screen.getByTestId("reports-cards-pagination-bar"),
      ).toHaveTextContent("Showing 6 of 18 reports");
    });
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // Expand All (18), then switch global market via MarketProvider to HKEX (8 reports) -> derived signature resets with zero useEffect setState!
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(18);

    fireEvent.click(screen.getByTestId("harness-market-hk"));
    await waitFor(() => {
      expect(
        screen.getByTestId("reports-cards-pagination-bar"),
      ).toHaveTextContent("Showing 6 of 8 reports");
    });
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(renderedReportIds()[0]).toBe(2001);
  });

  // 11
  it("11. automatically resets back to top 6 when Personal workspace filters (In Book, Pinned, Noted) toggle", async () => {
    for (const ticker of US_TICKERS.slice(0, 8)) {
      upsertPortfolioHolding({
        ticker,
        shares: 10,
        avgCost: 100,
        currency: "USD",
      });
      togglePinnedTicker(ticker);
      saveTickerNote(ticker, `Core desk thesis note for ${ticker}.`);
    }

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("report-row-brief-1001-NVDA");
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(10);

    // Toggle In Book (8) -> resets cleanly to top 6
    fireEvent.click(screen.getByTestId("reports-filter-in-book"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-cards-pagination-bar")).toHaveTextContent(
      "Showing 6 of 8 reports",
    );
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // Expand to 8, toggle Pinned (8) -> resets cleanly to top 6
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(8);
    fireEvent.click(screen.getByTestId("reports-filter-pinned"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // Expand to 8, toggle Noted (8) -> resets cleanly to top 6
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(8);
    fireEvent.click(screen.getByTestId("reports-filter-noted"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  // 12
  it("12. automatically resets back to top 6 when server pagination changes (Next -> / <- Previous)", async () => {
    const api = await import("@/lib/api");
    const page1Reports = makeUsReports(10, 3101);
    const page2Reports = makeUsReports(8, 3201);

    vi.mocked(api.fetchReports).mockImplementation(async (params) => {
      const requestedPage = params?.page ?? 1;
      return {
        items: requestedPage === 2 ? page2Reports : page1Reports,
        total: 24, // 2 pages (PAGE_SIZE = 15)
        page: requestedPage,
        page_size: params?.page_size ?? 15,
      };
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(10);

    // Navigate to Page 2 -> resets cleanly to top 6 of page 2's 8 items
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() => {
      expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    });
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-cards-pagination-bar")).toHaveTextContent(
      "Showing 6 of 8 reports",
    );
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(renderedReportIds()[0]).toBe(3201);

    // Expand Page 2 to 8, then navigate back to Page 1 -> resets cleanly to top 6
    fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(8);

    fireEvent.click(screen.getByRole("button", { name: /previous/i }));
    await waitFor(() => {
      expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    });
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);
    expect(screen.getByTestId("reports-cards-pagination-bar")).toHaveTextContent(
      "Showing 6 of 10 reports",
    );
    expect(screen.getByTestId("reports-toggle-all-cards")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(renderedReportIds()[0]).toBe(3101);
  });

  // 13
  it("13. preserves full 10-report sortedFilteredItems in Copy Archive Digest even while sliced to 6 visible cards", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      const { default: ReportsPage } = await import("@/app/reports/page");
      renderReportsPage(<ReportsPage />);

      await screen.findByTestId("report-row-brief-1001-NVDA");
      expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);

      const copyBtn = screen.getByTestId("reports-copy-digest-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("10 reports · 8 passed · 2 with warnings");
      expect(md).toContain("Sector 01 Memo");
      expect(md).toContain("Sector 06 Memo");
      expect(md).toContain("Sector 07 Memo");
      expect(md).toContain("Sector 10 Memo");
      expect(md).toContain("AAPL (BULLISH)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  // 14
  it("14. preserves full 10-report sortedFilteredItems in Blitz Filtered (10) and modal queue while sliced to 6 visible cards", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("report-row-brief-1001-NVDA");
    expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);

    const blitzBtn = screen.getByTestId("reports-blitz-filtered-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Filtered (10)");

    fireEvent.click(blitzBtn);
    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 10");
  });

  // 15
  it("15. preserves full 10-report sortedFilteredItems in reports-print-masthead and triggers window.print() while sliced to 6 visible cards", async () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    try {
      const { default: ReportsPage } = await import("@/app/reports/page");
      renderReportsPage(<ReportsPage />);

      await screen.findAllByTestId("report-archive-row");
      expect(screen.getAllByTestId("report-archive-row")).toHaveLength(6);

      const masthead = screen.getByTestId("reports-print-masthead");
      expect(masthead).toHaveTextContent("Visible: 10 reports");
      expect(masthead).not.toHaveTextContent("Visible: 6 reports");

      const printBtn = screen.getByTestId("reports-print-btn");
      expect(printBtn).toBeEnabled();
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);
    } finally {
      printSpy.mockRestore();
    }
  });

  // 16
  it("16. applies exact solid Light/Dark opaque bar & high-contrast brushed-gold button styling with tabular-nums count", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");
    const bar = screen.getByTestId("reports-cards-pagination-bar");
    const countSpan = within(bar).getByText("Showing 6 of 10 reports");
    const toggleBtn = within(bar).getByTestId("reports-toggle-all-cards");

    expect(bar).toHaveClass(
      "rounded-xl",
      "border",
      "border-[var(--al-outline)]",
      "bg-white",
      "px-4",
      "py-2.5",
      "text-xs",
      "shadow-xs",
      "dark:bg-[#161e2e]",
    );

    expect(countSpan.className).toContain("tabular-nums");

    expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("bg-[#fef9eb]");
    expect(toggleBtn.className).toContain("text-[#7c5a00]");
    expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
    expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");
  });

  // 17
  it("17. hides reports-cards-pagination-bar cleanly on print via al-print-hide and print:hidden", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");
    const bar = screen.getByTestId("reports-cards-pagination-bar");

    expect(bar).toHaveClass("al-print-hide", "print:hidden");
    expect(screen.getByTestId("reports-print-masthead")).toHaveClass(
      "al-print-block",
      "print:block",
    );
  });

  // 18
  it("18. enforces mobile 390x844 wrap classes, zero nested interactive controls, and zero duplicate checkmarks in live DOM", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    const { container } = renderReportsPage(<ReportsPage />);

    await screen.findAllByTestId("report-archive-row");
    const bar = screen.getByTestId("reports-cards-pagination-bar");
    const toggleBtn = within(bar).getByTestId("reports-toggle-all-cards");

    expect(bar).toHaveClass(
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-center",
      "justify-between",
      "gap-2",
    );
    expect(toggleBtn).toHaveClass("max-w-full", "shrink-0", "whitespace-nowrap");

    expect(
      toggleBtn.querySelector("a, button, input, select, textarea"),
    ).toBeNull();
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
    expect(container.textContent ?? "").not.toContain("✓✓");

    expect(container.querySelectorAll(`.${FORBIDDEN_GLASS}`)).toHaveLength(0);
    expect(container.innerHTML).not.toContain(FORBIDDEN_GLASS);
    expect(container.innerHTML).not.toContain(FORBIDDEN_BLUR);
  });

  // 19
  it("19. enforces Next.js 16 strict default-only route export on src/app/reports/page.tsx with private DEFAULT_VISIBLE_REPORT_CARDS", async () => {
    const reportsModule = await import("@/app/reports/page");
    expect(Object.keys(reportsModule)).toEqual(["default"]);
    expect(typeof reportsModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/page.tsx"),
      "utf8",
    );
    expect(source).toContain("const DEFAULT_VISIBLE_REPORT_CARDS = 6;");
    expect(source).not.toMatch(/export\s+(const|function|type|interface)\s+/);
  });

  // 20
  it("20. enforces source-level invariants: derived cardsFilterSignature with zero useEffect setState, zero .al-glass, zero backdrop-blur, and zero private paths", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/page.tsx"),
      "utf8",
    );

    expect(source).not.toContain(FORBIDDEN_GLASS);
    expect(source).not.toContain(FORBIDDEN_BLUR);
    expect(source).not.toContain(FORBIDDEN_WIN_PATH);
    expect(source).not.toContain("/Users/");

    expect(source).toContain("const [expandedCardsForFilter, setExpandedCardsForFilter]");
    expect(source).toContain("const cardsFilterSignature = [");
    expect(source).toContain(
      "const showAllCards = expandedCardsForFilter === cardsFilterSignature;",
    );
    expect(source).toContain('data-testid="reports-cards-pagination-bar"');
    expect(source).toContain('data-testid="reports-toggle-all-cards"');

    // Verify ZERO React setState calls inside any useEffect block
    const useEffectBlocks = source.match(/useEffect\s*\([\s\S]*?\}\s*,/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });

  // 21
  it("21. strips degenerate metadata stubs like 'Ticker:** NVDA' from /reports row excerpts and falls back cleanly", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValueOnce({
      total: 2,
      page: 1,
      page_size: 40,
      items: [
        {
          ...makeSignalCard("NVDA", 9101, "BULLISH"),
          conviction: 5,
          one_line: "Ticker:** NVDA",
          key_catalyst: "Hyperscaler Blackwell ramp lifts data-center visibility.",
        },
        {
          ...makeSignalCard("MSFT", 9102, "NEUTRAL"),
          one_line: "**Ticker:** MSFT",
          key_catalyst: "Azure AI capacity expansion tracks guidance.",
        },
      ],
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    const excerpt = await screen.findByTestId("report-row-excerpt-1001");
    expect(excerpt).toHaveTextContent(
      "Hyperscaler Blackwell ramp lifts data-center visibility.",
    );
    expect(excerpt.textContent ?? "").not.toMatch(/Ticker:\*\*/i);
  });
});
