/**
 * Unit & component tests for Cycle 176 Track 176B — 3-Lens Report Archive Sort
 * (`Newest` / `Confidence` / `News`) on LIVE `/reports`:
 * - Strict Next.js 16 default-only export (`app/reports/page.tsx`) and direct
 *   reuse of `sortReportSummaries` / `ReportTableSortMode` from `ReportTable`
 * - Conditional `reports-page-sort-bar` visibility (`items.length > 1`) with
 *   exact Light/Dark brushed-gold active & solid inactive styling and `print:hidden`
 * - Deterministic sorting by `Newest`, `Confidence` (normalized scales, null last),
 *   and `News` (`news_used` descending) with opt-in `playDeskSound("tick")`
 * - Full composition with Market scope (`US` / `All` / `HKEX`), Validation filter,
 *   Search query + Reset Filters, and Personal filters (`In Book` / `Pinned` / `Noted`)
 * - Active sort wired into `Copy Archive Digest` (plus synchronous `Copied` reset)
 *   and `Blitz Filtered` / row-level 30s queue
 * - Static + DOM guards for zero `.al-glass`, zero `backdrop-blur`, zero `setState`
 *   in `useEffect`, and mobile-safe wrapping.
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

import { MarketProvider } from "@/lib/market-context";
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

let nextCardId = 900;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} catalyst update.`,
    key_risk: `${ticker} key risk factor.`,
    confidence: 0.85,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-06-18T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function makeReport(overrides: Partial<ReportSummary> = {}): ReportSummary {
  return {
    id: 301,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-06-18T08:00:00Z",
    confidence_score: 7,
    validation_status: "PASSED",
    news_used: 10,
    status: "active",
    ...overrides,
  };
}

function getRenderedReportIds(): number[] {
  return screen
    .getAllByTestId("report-archive-row")
    .map((row) => Number(row.getAttribute("data-report-id")));
}

const DEFAULT_US_REPORTS: ReportSummary[] = [
  makeReport({
    id: 301,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-06-19T08:00:00Z",
    confidence_score: 6,
    validation_status: "PASSED",
    news_used: 8,
  }),
  makeReport({
    id: 302,
    sector_id: "cloud_software",
    sector_name: "Cloud & Software",
    created_at: "2026-06-18T08:00:00Z",
    confidence_score: 9,
    validation_status: "PASSED (1 warning)",
    news_used: 15,
  }),
  makeReport({
    id: 303,
    sector_id: "healthcare_biotech",
    sector_name: "Healthcare & Biotech",
    created_at: "2026-06-17T08:00:00Z",
    confidence_score: 7.5,
    validation_status: "PASSED",
    news_used: 28,
  }),
];

const DEFAULT_HK_REPORTS: ReportSummary[] = [
  makeReport({
    id: 401,
    sector_id: "hk_tech",
    sector_name: "HK Internet & Hang Seng TECH",
    created_at: "2026-06-19T06:00:00Z",
    confidence_score: 6.5,
    validation_status: "PASSED",
    news_used: 22,
  }),
  makeReport({
    id: 402,
    sector_id: "hk_financials",
    sector_name: "HK Financials & Banks",
    created_at: "2026-06-16T08:00:00Z",
    confidence_score: 9.5,
    validation_status: "PASSED (1 warning)",
    news_used: 11,
  }),
];

const US_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "ai_semiconductors",
      name: "AI & Semiconductors",
      instrument: "SOXX",
      instrument_name: "iShares Semiconductor ETF",
      constituents: ["NVDA", "TSM"],
    },
    {
      id: "cloud_software",
      name: "Cloud & Software",
      instrument: "IGV",
      instrument_name: "iShares Expanded Tech-Software Sector ETF",
      constituents: ["MSFT", "ORCL"],
    },
    {
      id: "healthcare_biotech",
      name: "Healthcare & Biotech",
      instrument: "XLV",
      instrument_name: "Health Care Select Sector SPDR",
      constituents: ["LLY", "UNH"],
    },
  ],
};

const HK_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    {
      id: "hk_tech",
      name: "Hang Seng TECH",
      instrument: "3033.HK",
      instrument_name: "CSOP Hang Seng TECH ETF",
      constituents: ["0700.HK", "9988.HK"],
    },
    {
      id: "hk_financials",
      name: "HK Financials",
      instrument: "2800.HK",
      instrument_name: "Tracker Fund of Hong Kong",
      constituents: ["0005.HK", "1299.HK"],
    },
  ],
};

const SEEDED_SIGNALS: SignalCard[] = [
  makeSignalCard("NVDA", 1, "BULLISH", {
    conviction: 5,
    confidence: 0.91,
    one_line: "CoWoS allocation supports multi-quarter rack shipments.",
  }),
  makeSignalCard("MSFT", 1, "BULLISH", {
    conviction: 4,
    confidence: 0.88,
    one_line: "Azure commercial backlog expands with enterprise AI adoption.",
  }),
  makeSignalCard("LLY", 1, "BULLISH", {
    conviction: 5,
    confidence: 0.89,
    one_line: "GLP-1 supply ramp broadens commercial prescription volume.",
  }),
  makeSignalCard("0700.HK", 1, "BULLISH", {
    conviction: 4,
    confidence: 0.86,
    one_line: "WeChat video monetization boosts advertising gross margin.",
  }),
  makeSignalCard("0005.HK", 1, "NEUTRAL", {
    conviction: 3,
    confidence: 0.79,
    one_line: "Net interest income holds steady amid capital return program.",
  }),
];

beforeEach(async () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  nextCardId = 900;

  const api = await import("@/lib/api");
  vi.mocked(api.fetchReports).mockImplementation(async (params) => {
    if (params?.market === "hk") {
      return {
        items: DEFAULT_HK_REPORTS,
        total: DEFAULT_HK_REPORTS.length,
        page: params.page ?? 1,
        page_size: params.page_size ?? 15,
      };
    }
    if (params?.market === undefined) {
      const combined = [...DEFAULT_US_REPORTS, ...DEFAULT_HK_REPORTS];
      return {
        items: combined,
        total: combined.length,
        page: params?.page ?? 1,
        page_size: params?.page_size ?? 15,
      };
    }
    return {
      items: DEFAULT_US_REPORTS,
      total: DEFAULT_US_REPORTS.length,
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

  vi.mocked(api.fetchSignalCard).mockResolvedValue(SEEDED_SIGNALS[0]);
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.clearAllMocks();
});

describe("ReportsPage 3-Lens Report Archive Sort", () => {
  // 1
  it("enforces strict Next.js 16 default-only export and reuses sortReportSummaries from ReportTable", async () => {
    const reportsModule = await import("@/app/reports/page");
    expect(Object.keys(reportsModule)).toEqual(["default"]);
    expect(typeof reportsModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/page.tsx"),
      "utf8",
    );
    expect(source).toContain("sortReportSummaries");
    expect(source).toContain("ReportTableSortMode");
    expect(source).toContain('@/components/ReportTable"');
  });

  // 2
  it("hides reports-page-sort-bar when the archive has 0 reports", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 15,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    expect(
      await screen.findByRole("status", { name: /empty report archive/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("reports-page-sort-bar"),
    ).not.toBeInTheDocument();
  });

  // 3
  it("hides reports-page-sort-bar when the archive has exactly 1 report", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [DEFAULT_US_REPORTS[0]],
      total: 1,
      page: 1,
      page_size: 15,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    const rows = await screen.findAllByTestId("report-archive-row");
    expect(rows).toHaveLength(1);
    expect(
      screen.queryByTestId("reports-page-sort-bar"),
    ).not.toBeInTheDocument();
  });

  // 4
  it("renders reports-page-sort-bar when > 1 reports with Newest active, brushed-gold Light/Dark styling, solid inactive pills, and print:hidden", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    const sortBar = await screen.findByTestId("reports-page-sort-bar");
    expect(sortBar).toHaveAttribute("role", "group");
    expect(sortBar).toHaveAttribute("aria-label", "Sort report archive");
    expect(sortBar.className).toContain("al-print-hide");
    expect(sortBar.className).toContain("print:hidden");

    const newestBtn = within(sortBar).getByTestId("reports-page-sort-newest");
    const confidenceBtn = within(sortBar).getByTestId(
      "reports-page-sort-confidence",
    );
    const newsBtn = within(sortBar).getByTestId("reports-page-sort-news");

    expect(newestBtn).toHaveTextContent("Newest");
    expect(confidenceBtn).toHaveTextContent("Confidence");
    expect(newsBtn).toHaveTextContent("News");

    // Active Newest pill: exact high-contrast brushed-gold Light/Dark styling
    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(newestBtn).toHaveAttribute("data-active", "true");
    expect(newestBtn.className).toContain("border-[var(--al-gold)]");
    expect(newestBtn.className).toContain("bg-[#fef9eb]");
    expect(newestBtn.className).toContain("text-[#7c5a00]");
    expect(newestBtn.className).toContain("dark:bg-[#241d0c]");
    expect(newestBtn.className).toContain("dark:text-[#f5d57a]");
    expect(newestBtn.className).toContain("print:hidden");

    // Inactive pills: exact solid neutral Light/Dark styling
    for (const btn of [confidenceBtn, newsBtn]) {
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("data-active", "false");
      expect(btn.className).toContain("border-[var(--al-outline)]");
      expect(btn.className).toContain("bg-slate-50");
      expect(btn.className).toContain("text-slate-700");
      expect(btn.className).toContain("hover:border-[var(--al-gold)]");
      expect(btn.className).not.toContain("hover:border-[var(--al-gold)]/55");
      expect(btn.className).toContain("dark:bg-[#1e293b]");
      expect(btn.className).toContain("dark:text-slate-200");
      expect(btn.className).toContain("print:hidden");
    }
  });

  // 5
  it("sorts unsorted incoming timestamps chronologically descending by default under Newest", async () => {
    const api = await import("@/lib/api");
    const unsortedReports: ReportSummary[] = [
      makeReport({
        id: 501,
        sector_name: "Oldest Memo",
        created_at: "2026-06-15T08:00:00Z",
      }),
      makeReport({
        id: 502,
        sector_name: "Newest Memo",
        created_at: "2026-06-19T12:00:00Z",
      }),
      makeReport({
        id: 503,
        sector_name: "Middle Memo",
        created_at: "2026-06-17T09:00:00Z",
      }),
      makeReport({
        id: 504,
        sector_name: "Second Newest Memo",
        created_at: "2026-06-18T11:00:00Z",
      }),
    ];
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: unsortedReports,
      total: unsortedReports.length,
      page: 1,
      page_size: 15,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("reports-page-sort-bar");
    expect(getRenderedReportIds()).toEqual([502, 504, 503, 501]);
  });

  // 6
  it("clicking Confidence reorders rows descending by normalized confidence (mixed scales, null last) and plays desk tick", async () => {
    const api = await import("@/lib/api");
    const mixedConfidenceReports: ReportSummary[] = [
      makeReport({
        id: 601,
        sector_name: "Null Score Sector",
        created_at: "2026-06-19T12:00:00Z",
        confidence_score: null,
      }),
      makeReport({
        id: 602,
        sector_name: "Low Ten Scale",
        created_at: "2026-06-18T12:00:00Z",
        confidence_score: 6,
      }),
      makeReport({
        id: 603,
        sector_name: "Unit Scale High",
        created_at: "2026-06-17T12:00:00Z",
        confidence_score: 0.95,
      }),
      makeReport({
        id: 604,
        sector_name: "Hundred Scale Mid",
        created_at: "2026-06-16T12:00:00Z",
        confidence_score: 72,
      }),
      makeReport({
        id: 605,
        sector_name: "Ten Scale Strong",
        created_at: "2026-06-15T12:00:00Z",
        confidence_score: 8.4,
      }),
    ];
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: mixedConfidenceReports,
      total: mixedConfidenceReports.length,
      page: 1,
      page_size: 15,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: ReportsPage } = await import("@/app/reports/page");
      renderReportsPage(<ReportsPage />);

      await screen.findByTestId("reports-page-sort-bar");
      expect(getRenderedReportIds()).toEqual([601, 602, 603, 604, 605]);

      const confidenceBtn = screen.getByTestId("reports-page-sort-confidence");
      const newestBtn = screen.getByTestId("reports-page-sort-newest");

      soundSpy.mockClear();
      fireEvent.click(confidenceBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(confidenceBtn).toHaveAttribute("aria-pressed", "true");
      expect(confidenceBtn.className).toContain("bg-[#fef9eb]");
      expect(confidenceBtn.className).toContain("text-[#7c5a00]");
      expect(confidenceBtn.className).toContain("dark:bg-[#241d0c]");
      expect(confidenceBtn.className).toContain("dark:text-[#f5d57a]");
      expect(newestBtn).toHaveAttribute("aria-pressed", "false");
      expect(newestBtn.className).toContain("bg-slate-50");

      // 0.95 (95%) > 8.4 (84%) > 72 (72%) > 6 (60%) > null (strictly last)
      expect(getRenderedReportIds()).toEqual([603, 605, 604, 602, 601]);
    } finally {
      soundSpy.mockRestore();
    }
  });

  // 7
  it("breaks Confidence ties deterministically by newest created_at descending", async () => {
    const api = await import("@/lib/api");
    const tiedConfidenceReports: ReportSummary[] = [
      makeReport({
        id: 701,
        sector_name: "Older Tied Confidence",
        created_at: "2026-06-15T08:00:00Z",
        confidence_score: 8,
      }),
      makeReport({
        id: 702,
        sector_name: "Lower Confidence",
        created_at: "2026-06-20T08:00:00Z",
        confidence_score: 6,
      }),
      makeReport({
        id: 703,
        sector_name: "Newer Tied Confidence",
        created_at: "2026-06-19T08:00:00Z",
        confidence_score: 8,
      }),
    ];
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: tiedConfidenceReports,
      total: tiedConfidenceReports.length,
      page: 1,
      page_size: 15,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("reports-page-sort-bar");
    fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));

    expect(getRenderedReportIds()).toEqual([703, 701, 702]);
  });

  // 8
  it("clicking News reorders rows descending by news_used (with newest tie-breaker) and plays desk tick", async () => {
    const api = await import("@/lib/api");
    const newsReports: ReportSummary[] = [
      makeReport({
        id: 801,
        sector_name: "Light News",
        created_at: "2026-06-20T08:00:00Z",
        news_used: 4,
      }),
      makeReport({
        id: 802,
        sector_name: "Older Tied News",
        created_at: "2026-06-16T08:00:00Z",
        news_used: 18,
      }),
      makeReport({
        id: 803,
        sector_name: "Heavy News",
        created_at: "2026-06-15T08:00:00Z",
        news_used: 32,
      }),
      makeReport({
        id: 804,
        sector_name: "Newer Tied News",
        created_at: "2026-06-19T08:00:00Z",
        news_used: 18,
      }),
    ];
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: newsReports,
      total: newsReports.length,
      page: 1,
      page_size: 15,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: ReportsPage } = await import("@/app/reports/page");
      renderReportsPage(<ReportsPage />);

      await screen.findByTestId("reports-page-sort-bar");
      const newsBtn = screen.getByTestId("reports-page-sort-news");

      soundSpy.mockClear();
      fireEvent.click(newsBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(newsBtn).toHaveAttribute("aria-pressed", "true");
      expect(newsBtn.className).toContain("border-[var(--al-gold)]");
      expect(newsBtn.className).toContain("bg-[#fef9eb]");
      expect(newsBtn.className).toContain("dark:bg-[#241d0c]");
      expect(getRenderedReportIds()).toEqual([803, 804, 802, 801]);
    } finally {
      soundSpy.mockRestore();
    }
  });

  // 9
  it("clicking Newest after Confidence and News restores chronological descending order and plays desk tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: ReportsPage } = await import("@/app/reports/page");
      renderReportsPage(<ReportsPage />);

      await screen.findByTestId("reports-page-sort-bar");
      expect(getRenderedReportIds()).toEqual([301, 302, 303]);

      // Confidence: 302 (9) > 303 (7.5) > 301 (6)
      fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
      expect(getRenderedReportIds()).toEqual([302, 303, 301]);

      // News: 303 (28) > 302 (15) > 301 (8)
      fireEvent.click(screen.getByTestId("reports-page-sort-news"));
      expect(getRenderedReportIds()).toEqual([303, 302, 301]);

      // Newest: restores chronological 301 (Jun 19) > 302 (Jun 18) > 303 (Jun 17)
      soundSpy.mockClear();
      const newestBtn = screen.getByTestId("reports-page-sort-newest");
      fireEvent.click(newestBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(newestBtn).toHaveAttribute("aria-pressed", "true");
      expect(getRenderedReportIds()).toEqual([301, 302, 303]);
    } finally {
      soundSpy.mockRestore();
    }
  });

  // 10
  it("composes active sort seamlessly with Market Scope toggles (US -> All -> HKEX)", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("reports-page-sort-bar");

    // Sort by Confidence in US scope -> [302 (9), 303 (7.5), 301 (6)]
    fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
    expect(getRenderedReportIds()).toEqual([302, 303, 301]);

    // Switch to All scope -> HK Financials 402 (9.5) immediately leads combined list!
    fireEvent.click(screen.getByTestId("reports-scope-all"));
    await waitFor(() => {
      expect(getRenderedReportIds()).toEqual([402, 302, 303, 401, 301]);
    });

    // Switch to HKEX scope -> [402 (9.5), 401 (6.5)] stays sorted by Confidence
    fireEvent.click(screen.getByTestId("reports-scope-hk"));
    await waitFor(() => {
      expect(getRenderedReportIds()).toEqual([402, 401]);
    });

    // Switch to News inside HKEX scope -> 401 (22 news) overtakes 402 (11 news)
    fireEvent.click(screen.getByTestId("reports-page-sort-news"));
    expect(getRenderedReportIds()).toEqual([401, 402]);
  });

  // 11
  it("composes active sort cleanly with Validation Status filter chips (Passed / Warnings)", async () => {
    const api = await import("@/lib/api");
    const validationReports: ReportSummary[] = [
      makeReport({
        id: 901,
        sector_name: "Passed Low News",
        created_at: "2026-06-19T08:00:00Z",
        confidence_score: 7,
        validation_status: "PASSED",
        news_used: 5,
      }),
      makeReport({
        id: 902,
        sector_name: "Passed High News",
        created_at: "2026-06-18T08:00:00Z",
        confidence_score: 9,
        validation_status: "PASSED",
        news_used: 24,
      }),
      makeReport({
        id: 903,
        sector_name: "Warning Low Conf High News",
        created_at: "2026-06-17T08:00:00Z",
        confidence_score: 6,
        validation_status: "PASSED (1 warning)",
        news_used: 19,
      }),
      makeReport({
        id: 904,
        sector_name: "Warning High Conf Low News",
        created_at: "2026-06-16T08:00:00Z",
        confidence_score: 8.5,
        validation_status: "PASSED (2 warnings)",
        news_used: 7,
      }),
    ];
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: validationReports,
      total: validationReports.length,
      page: 1,
      page_size: 15,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("reports-page-sort-bar");

    // Activate News sort + Passed filter -> [902 (24), 901 (5)]
    fireEvent.click(screen.getByTestId("reports-page-sort-news"));
    const validationGroup = screen.getByRole("group", {
      name: /filter reports by validation status/i,
    });
    fireEvent.click(
      within(validationGroup).getByRole("button", { name: /passed/i }),
    );
    expect(getRenderedReportIds()).toEqual([902, 901]);

    // Switch to Warnings -> [903 (19), 904 (7)] under News
    fireEvent.click(
      within(validationGroup).getByRole("button", { name: /warnings/i }),
    );
    expect(getRenderedReportIds()).toEqual([903, 904]);

    // Switch sort to Confidence while Warnings filter stays active -> [904 (8.5), 903 (6)]
    fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
    expect(getRenderedReportIds()).toEqual([904, 903]);
  });

  // 12
  it("composes active sort with Search query and keeps Reset filters resetting cleanly", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: ReportsPage } = await import("@/app/reports/page");
      renderReportsPage(<ReportsPage />);

      await screen.findByTestId("reports-page-sort-bar");
      fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
      expect(getRenderedReportIds()).toEqual([302, 303, 301]);

      // Search "PASSED" matches all 3; narrow to "a" ("AI & Semiconductors", "Healthcare & Biotech") -> 303 (7.5) before 301 (6)
      const searchInput = screen.getByPlaceholderText(
        "Search archived memos by sector...",
      );
      fireEvent.change(searchInput, { target: { value: "biotech" } });
      expect(getRenderedReportIds()).toEqual([303]);

      // Non-matching query displays Reset CTA cleanly
      fireEvent.change(searchInput, { target: { value: "NoSuchSector" } });
      expect(screen.queryAllByTestId("report-archive-row")).toHaveLength(0);

      const resetBtn = screen.getByTestId("reports-reset-filters-btn");
      soundSpy.mockClear();
      fireEvent.click(resetBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(searchInput).toHaveValue("");
      // All reports return cleanly in the active Confidence sort order
      expect(getRenderedReportIds()).toEqual([302, 303, 301]);
    } finally {
      soundSpy.mockRestore();
    }
  });

  // 13
  it("composes active sort with Personal workspace filters (In Book, Pinned, Noted)", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 130,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 5,
      avgCost: 410,
      currency: "USD",
    });
    togglePinnedTicker("NVDA");
    togglePinnedTicker("LLY");
    saveTickerNote("NVDA", "Watch hyperscaler order visibility.");
    saveTickerNote("MSFT", "Track Azure enterprise backlog.");
    saveTickerNote("LLY", "Monitor GLP-1 capacity guidance.");

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("report-row-brief-301-NVDA");

    // 1. In Book (301 NVDA conf 6, 302 MSFT conf 9) + Confidence -> [302, 301]
    const inBookBtn = screen.getByTestId("reports-filter-in-book");
    fireEvent.click(inBookBtn);
    fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
    expect(getRenderedReportIds()).toEqual([302, 301]);

    // 2. Switch to Pinned (301 NVDA news 8, 303 LLY news 28) + News -> [303, 301]
    fireEvent.click(inBookBtn);
    const pinnedBtn = screen.getByTestId("reports-filter-pinned");
    fireEvent.click(pinnedBtn);
    fireEvent.click(screen.getByTestId("reports-page-sort-news"));
    expect(getRenderedReportIds()).toEqual([303, 301]);

    // 3. Switch to Noted (301 conf 6, 302 conf 9, 303 conf 7.5) + Confidence -> [302, 303, 301]
    fireEvent.click(pinnedBtn);
    fireEvent.click(screen.getByTestId("reports-filter-noted"));
    fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
    expect(getRenderedReportIds()).toEqual([302, 303, 301]);
  });

  // 14
  it("Copy Archive Digest outputs Markdown rows in the active sorted order (Newest vs Confidence vs News)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("report-row-brief-301-NVDA");
    const copyBtn = screen.getByTestId("reports-copy-digest-btn");

    // 1. Copy under default Newest: AI & Semiconductors -> Cloud & Software -> Healthcare & Biotech
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    const mdNewest = writeText.mock.calls[0][0] as string;
    expect(mdNewest.indexOf("AI & Semiconductors")).toBeLessThan(
      mdNewest.indexOf("Cloud & Software"),
    );
    expect(mdNewest.indexOf("Cloud & Software")).toBeLessThan(
      mdNewest.indexOf("Healthcare & Biotech"),
    );

    // 2. Switch to Confidence: Cloud & Software (9) -> Healthcare & Biotech (7.5) -> AI & Semiconductors (6)
    fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    const mdConfidence = writeText.mock.calls[1][0] as string;
    expect(mdConfidence.indexOf("Cloud & Software")).toBeLessThan(
      mdConfidence.indexOf("Healthcare & Biotech"),
    );
    expect(mdConfidence.indexOf("Healthcare & Biotech")).toBeLessThan(
      mdConfidence.indexOf("AI & Semiconductors"),
    );

    // 3. Switch to News: Healthcare & Biotech (28) -> Cloud & Software (15) -> AI & Semiconductors (8)
    fireEvent.click(screen.getByTestId("reports-page-sort-news"));
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    const mdNews = writeText.mock.calls[2][0] as string;
    expect(mdNews.indexOf("Healthcare & Biotech")).toBeLessThan(
      mdNews.indexOf("Cloud & Software"),
    );
    expect(mdNews.indexOf("Cloud & Software")).toBeLessThan(
      mdNews.indexOf("AI & Semiconductors"),
    );
  });

  // 15
  it("synchronously resets Copied digest feedback on sort switch with zero duplicate checkmarks", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("report-row-brief-301-NVDA");
    const copyBtn = screen.getByTestId("reports-copy-digest-btn");

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(copyBtn).toHaveTextContent("✓ Copied digest");
      // Single checkmark only — zero duplicate checkmark glyphs
      expect((copyBtn.textContent?.match(/✓/g) ?? []).length).toBe(1);

      // Switching sort pill immediately resets feedback before the 2s timer expires
      fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
      expect(copyBtn).toHaveTextContent("Copy Archive Digest");
      expect(copyBtn.textContent).not.toContain("✓");

      // Advancing past 2s timer keeps clean reset state with no late timer flicker
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(copyBtn).toHaveTextContent("Copy Archive Digest");
    } finally {
      vi.useRealTimers();
    }
  });

  // 16
  it("Blitz Filtered steps through covered tickers strictly in active Confidence and News sorted order", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("report-row-brief-301-NVDA");
    await screen.findByTestId("report-row-brief-302-MSFT");
    await screen.findByTestId("report-row-brief-303-LLY");

    // 1. Confidence sort -> reports [302 (MSFT), 303 (LLY), 301 (NVDA)]
    fireEvent.click(screen.getByTestId("reports-page-sort-confidence"));
    const blitzBtn = screen.getByTestId("reports-blitz-filtered-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Filtered (3)");

    fireEvent.click(blitzBtn);
    const confDrawer = await screen.findByTestId("instant-brief-drawer");
    const confidenceOrder = ["MSFT", "LLY", "NVDA"];
    for (let idx = 0; idx < confidenceOrder.length; idx += 1) {
      await waitFor(() => {
        expect(
          within(confDrawer).getByRole("heading", {
            name: confidenceOrder[idx],
          }),
        ).toBeInTheDocument();
      });
      expect(
        within(confDrawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent(`${idx + 1} / 3`);
      fireEvent.keyDown(document, { key: "ArrowRight" });
    }

    // Close modal cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("instant-brief-drawer"),
      ).not.toBeInTheDocument();
    });

    // 2. News sort -> reports [303 (LLY), 302 (MSFT), 301 (NVDA)]
    fireEvent.click(screen.getByTestId("reports-page-sort-news"));
    fireEvent.click(screen.getByTestId("reports-blitz-filtered-btn"));
    const newsDrawer = await screen.findByTestId("instant-brief-drawer");
    const newsOrder = ["LLY", "MSFT", "NVDA"];
    for (let idx = 0; idx < newsOrder.length; idx += 1) {
      await waitFor(() => {
        expect(
          within(newsDrawer).getByRole("heading", { name: newsOrder[idx] }),
        ).toBeInTheDocument();
      });
      expect(
        within(newsDrawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent(`${idx + 1} / 3`);
      fireEvent.keyDown(document, { key: "ArrowRight" });
    }
  });

  // 17
  it("updates row stagger indices and row-level 30s ticker queue to match the active sorted order", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    await screen.findByTestId("report-row-brief-303-LLY");

    // Switch to News order -> [303 (LLY), 302 (MSFT), 301 (NVDA)]
    fireEvent.click(screen.getByTestId("reports-page-sort-news"));
    const rows = screen.getAllByTestId("report-archive-row");
    expect(rows.map((r) => Number(r.getAttribute("data-report-id")))).toEqual([
      303, 302, 301,
    ]);
    rows.forEach((row, idx) => {
      expect(row.style.getPropertyValue("--stagger-idx")).toBe(String(idx));
    });

    // Clicking LLY 30s pill opens at position 1 / 3 in the News-sorted queue
    fireEvent.click(screen.getByTestId("report-row-brief-303-LLY"));
    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "LLY" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 3");
  });

  // 18
  it("enforces static and DOM guards: zero .al-glass, zero backdrop-blur, zero useEffect setState, and mobile-safe flex-wrap on sort controls", async () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    const localWinPathPattern = new RegExp(["[A-Z]:", "Users", ""].join("\\\\"), "i");
    expect(source).not.toMatch(localWinPathPattern);

    const useEffectBlocks = source.match(/useEffect\s*\([\s\S]*?\}\s*,/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    const { default: ReportsPage } = await import("@/app/reports/page");
    const { container } = renderReportsPage(<ReportsPage />);

    const sortBar = await screen.findByTestId("reports-page-sort-bar");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).toContain("flex-wrap");
    expect(sortBar.className).toContain("al-print-hide");
    expect(sortBar.className).toContain("print:hidden");

    for (const testId of [
      "reports-page-sort-newest",
      "reports-page-sort-confidence",
      "reports-page-sort-news",
    ]) {
      const btn = within(sortBar).getByTestId(testId);
      expect(btn.className).toContain("al-print-hide");
      expect(btn.className).toContain("print:hidden");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
    }

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();
  });
});
