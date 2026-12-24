/**
 * Unit & integration tests for Cycle 177C:
 * Conditional Stance & "In Book" Call Filter inside `report-directional-calls`
 * on live `/reports/[id]` Institutional Sector Tear-Sheets.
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
  clearPinnedTickers,
  readPinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  getPortfolioState,
  removePortfolioHolding,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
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

function makePrediction(overrides: Partial<Prediction> & { id: number; ticker: string }): Prediction {
  return {
    signal_card_id: null,
    report_id: 1,
    price_at_report: 150,
    change_1w_at_report: 1.5,
    price_1w_later: null,
    actual_change_1w: null,
    checked_at: null,
    prediction_correct: null,
    ai_direction: "BULLISH",
    ai_predicted_change: "+3% to +5%",
    ai_reasoning: "Demand momentum stays healthy.",
    ai_risk: "Macro rate volatility.",
    ...overrides,
  };
}

const BASE_US_REPORT: ReportDetail = {
  id: 1,
  sector_id: "ai_semiconductors",
  sector_name: "AI & Semiconductors",
  created_at: "2026-06-12T10:00:00Z",
  status: "active",
  confidence_score: 8.5,
  validation_status: "PASSED",
  news_used: 12,
  analysis: [
    "## THESIS",
    "Hyperscaler rack demand lifts semiconductor leaders across compute and packaging.",
    "",
    "## KEY DEVELOPMENTS",
    "- Foundry utilization stayed near full capacity across leading nodes.",
  ].join("\n"),
  validation: "All quantitative checks passed.",
  news_summary: "Supply chain checks confirm tight packaging lead times.",
  predictions: [
    makePrediction({
      id: 101,
      ticker: "NVDA",
      signal_card_id: 401,
      ai_direction: "BULLISH",
      price_at_report: 196.4,
      ai_predicted_change: "+5% to +8%",
    }),
    makePrediction({
      id: 102,
      ticker: "TSM",
      signal_card_id: 402,
      ai_direction: "BULLISH",
      price_at_report: 172.5,
      ai_predicted_change: "+3% to +5%",
    }),
    makePrediction({
      id: 103,
      ticker: "INTC",
      signal_card_id: null,
      ai_direction: "BEARISH",
      price_at_report: 24.8,
      ai_predicted_change: "-4% to -2%",
    }),
    makePrediction({
      id: 104,
      ticker: "AMD",
      signal_card_id: 404,
      ai_direction: "NEUTRAL",
      price_at_report: 141.0,
      ai_predicted_change: "-1% to +2%",
    }),
  ],
  prices_snapshot: [
    { ticker: "NVDA", price: 196.4, currency: "USD" },
    { ticker: "TSM", price: 172.5, currency: "USD" },
    { ticker: "INTC", price: 24.8, currency: "USD" },
    { ticker: "AMD", price: 141.0, currency: "USD" },
  ],
  technicals_snapshot: [],
  filings_snapshot: [],
  news_snapshot: [],
  timing_snapshot: { total_seconds: 32 },
};

const PARSED_FALLBACK_REPORT: ReportDetail = {
  ...BASE_US_REPORT,
  id: 2,
  predictions: [],
  analysis: [
    "## THESIS",
    "Mixed semiconductor dispersion creates selective leadership across compute and legacy fabs.",
    "",
    "## PRICE PREDICTIONS",
    "**NVDA**: BULLISH | Expected move: +5% to +8%",
    "- Reasoning: Rack-scale AI orders expand backlog.",
    "- Key risk: Export license changes.",
    "**INTC**: BEARISH | Expected move: -5% to -2%",
    "- Reasoning: Foundry transition weighs on near-term gross margins.",
    "- Key risk: Faster server share recovery.",
    "**AMD**: NEUTRAL | Expected move: -1% to +2%",
    "- Reasoning: MI-series ramp offsets PC digestion.",
    "- Key risk: Competitive pricing pressure.",
  ].join("\n"),
};

const HK_REPORT_MIXED: ReportDetail = {
  ...BASE_US_REPORT,
  id: 3,
  sector_id: "hk_china_tech",
  sector_name: "HK China Tech",
  predictions: [
    makePrediction({
      id: 301,
      report_id: 3,
      ticker: "700.HK",
      signal_card_id: 501,
      ai_direction: "BULLISH",
      price_at_report: 520.0,
    }),
    makePrediction({
      id: 302,
      report_id: 3,
      ticker: "9988.HK",
      signal_card_id: 502,
      ai_direction: "NEUTRAL",
      price_at_report: 118.4,
    }),
    makePrediction({
      id: 303,
      report_id: 3,
      ticker: "3690.HK",
      signal_card_id: null,
      ai_direction: "BEARISH",
      price_at_report: 132.0,
    }),
  ],
  prices_snapshot: [
    { ticker: "0700.HK", price: 520.0, currency: "HKD" },
    { ticker: "9988.HK", price: 118.4, currency: "HKD" },
    { ticker: "3690.HK", price: 132.0, currency: "HKD" },
  ],
};

function renderPage(qc?: QueryClient) {
  const client =
    qc ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  return {
    qc: client,
    ...render(
      <QueryClientProvider client={client}>
        <MarketProvider>
          <ReportDetailPage />
        </MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  window.localStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  mockedParamsId = "1";
  mockedPathname = "/reports/1";
  mockFetchReport.mockResolvedValue(BASE_US_REPORT);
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
  vi.clearAllMocks();
});

describe("ReportDetailPage Directional Calls conditional stance & In Book filter", () => {
  it("1. enforces strict Next.js 16 default-only export on app/reports/[id]/page.tsx", async () => {
    const ReportDetailModule = await import("@/app/reports/[id]/page");
    expect(Object.keys(ReportDetailModule)).toEqual(["default"]);
    expect(typeof ReportDetailModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/[id]/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/export\s+(?:const|function|type|interface|class)\s+/);
  });

  it("2. hides filter bar when callCount === 1 even if the ticker is held in portfolio, preserving singular '1 call' pill", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      predictions: [BASE_US_REPORT.predictions[0]],
    });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 20, avgCost: 145 });

    renderPage();

    const callsSection = await screen.findByTestId("report-directional-calls");
    expect(within(callsSection).queryByTestId("report-calls-filter-bar")).toBeNull();
    expect(within(callsSection).getByTestId("report-calls-count-pill")).toHaveTextContent(
      "1 call",
    );
    expect(within(callsSection).getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
  });

  it("3. hides filter bar when callCount >= 2 with single stance and 0 In-Book holdings", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      predictions: [
        BASE_US_REPORT.predictions[0],
        BASE_US_REPORT.predictions[1],
      ],
    });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 420 });

    renderPage();

    const callsSection = await screen.findByTestId("report-directional-calls");
    expect(within(callsSection).queryByTestId("report-calls-filter-bar")).toBeNull();
    expect(within(callsSection).getByTestId("report-calls-count-pill")).toHaveTextContent(
      "2 calls",
    );
    expect(within(callsSection).getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
    expect(within(callsSection).getByTestId("directional-call-row-TSM")).toBeInTheDocument();
  });

  it("4. shows filter bar on single-stance multi-call reports when at least one ticker is held In Book", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      predictions: [
        BASE_US_REPORT.predictions[0],
        BASE_US_REPORT.predictions[1],
      ],
    });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 12, avgCost: 150 });

    renderPage();

    const filterBar = await screen.findByTestId("report-calls-filter-bar");
    expect(within(filterBar).getByTestId("report-calls-filter-all")).toHaveTextContent("All (2)");
    expect(within(filterBar).getByTestId("report-calls-filter-bullish")).toHaveTextContent(
      "Bullish (2)",
    );
    expect(within(filterBar).queryByTestId("report-calls-filter-bearish")).toBeNull();
    expect(within(filterBar).queryByTestId("report-calls-filter-neutral")).toBeNull();

    const inBookBtn = within(filterBar).getByTestId("report-calls-filter-in-book");
    expect(inBookBtn).toHaveTextContent("In Book (1)");

    fireEvent.click(inBookBtn);
    expect(screen.getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
    expect(screen.queryByTestId("directional-call-row-TSM")).toBeNull();
    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent(
      "Showing 1 of 2 calls",
    );
  });

  it("5. renders mixed-stance filter bar with exact counts, ARIA attributes, brushed-gold Light/Dark active styling, solid inactive styling, and print:hidden", async () => {
    renderPage();

    const filterBar = await screen.findByTestId("report-calls-filter-bar");
    expect(filterBar).toHaveAttribute("role", "group");
    expect(filterBar).toHaveAttribute("aria-label", "Filter directional calls");
    expect(filterBar.className).toContain("al-print-hide");
    expect(filterBar.className).toContain("print:hidden");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");
    expect(filterBar.className).toContain("flex-wrap");

    const allBtn = within(filterBar).getByTestId("report-calls-filter-all");
    const bullishBtn = within(filterBar).getByTestId("report-calls-filter-bullish");
    const bearishBtn = within(filterBar).getByTestId("report-calls-filter-bearish");
    const neutralBtn = within(filterBar).getByTestId("report-calls-filter-neutral");

    expect(allBtn).toHaveTextContent("All (4)");
    expect(bullishBtn).toHaveTextContent("Bullish (2)");
    expect(bearishBtn).toHaveTextContent("Bearish (1)");
    expect(neutralBtn).toHaveTextContent("Neutral (1)");
    expect(within(filterBar).queryByTestId("report-calls-filter-in-book")).toBeNull();

    // Active pill brushed-gold high-contrast Light/Dark tokens
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive pills solid Light/Dark tokens
    for (const btn of [bullishBtn, bearishBtn, neutralBtn]) {
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn.className).toContain("border-[var(--al-outline)]");
      expect(btn.className).toContain("bg-white");
      expect(btn.className).toContain("text-slate-600");
      expect(btn.className).toContain("dark:bg-[#161e2e]");
      expect(btn.className).toContain("dark:text-slate-300");
      expect(btn.className).not.toContain("bg-[#fef9eb]");
    }

    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent("4 calls");
  });

  it("6. omits zero-count stance pills when only two stances are present", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      predictions: [
        BASE_US_REPORT.predictions[0], // BULLISH
        BASE_US_REPORT.predictions[2], // BEARISH
      ],
    });

    renderPage();

    const filterBar = await screen.findByTestId("report-calls-filter-bar");
    expect(within(filterBar).getByTestId("report-calls-filter-all")).toHaveTextContent("All (2)");
    expect(within(filterBar).getByTestId("report-calls-filter-bullish")).toHaveTextContent(
      "Bullish (1)",
    );
    expect(within(filterBar).getByTestId("report-calls-filter-bearish")).toHaveTextContent(
      "Bearish (1)",
    );
    expect(within(filterBar).queryByTestId("report-calls-filter-neutral")).toBeNull();
    expect(within(filterBar).queryByTestId("report-calls-filter-in-book")).toBeNull();
  });

  it("7. filters predictions strictly to Bullish, updates count pill to 'Showing 2 of 4 calls', transfers active gold styling, and plays desk tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPage();

      const bullishBtn = await screen.findByTestId("report-calls-filter-bullish");
      const allBtn = screen.getByTestId("report-calls-filter-all");

      fireEvent.click(bullishBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(bullishBtn).toHaveAttribute("aria-pressed", "true");
      expect(bullishBtn.className).toContain("bg-[#fef9eb]");
      expect(bullishBtn.className).toContain("dark:bg-[#241d0c]");
      expect(allBtn).toHaveAttribute("aria-pressed", "false");
      expect(allBtn.className).toContain("bg-white");

      expect(screen.getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
      expect(screen.getByTestId("directional-call-row-TSM")).toBeInTheDocument();
      expect(screen.queryByTestId("directional-call-row-INTC")).toBeNull();
      expect(screen.queryByTestId("directional-call-row-AMD")).toBeNull();
      expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent(
        "Showing 2 of 4 calls",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("8. cycles Bearish -> Neutral -> All accurately, updating rows, count pill, and firing tick audio on each click", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPage();

      const allBtn = await screen.findByTestId("report-calls-filter-all");
      const bearishBtn = screen.getByTestId("report-calls-filter-bearish");
      const neutralBtn = screen.getByTestId("report-calls-filter-neutral");
      const countPill = screen.getByTestId("report-calls-count-pill");

      fireEvent.click(bearishBtn);
      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenLastCalledWith("tick");
      expect(bearishBtn).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("directional-call-row-INTC")).toBeInTheDocument();
      expect(screen.queryByTestId("directional-call-row-NVDA")).toBeNull();
      expect(screen.queryByTestId("directional-call-row-AMD")).toBeNull();
      expect(countPill).toHaveTextContent("Showing 1 of 4 calls");

      fireEvent.click(neutralBtn);
      expect(soundSpy).toHaveBeenCalledTimes(2);
      expect(soundSpy).toHaveBeenLastCalledWith("tick");
      expect(neutralBtn).toHaveAttribute("aria-pressed", "true");
      expect(bearishBtn).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByTestId("directional-call-row-AMD")).toBeInTheDocument();
      expect(screen.queryByTestId("directional-call-row-INTC")).toBeNull();
      expect(countPill).toHaveTextContent("Showing 1 of 4 calls");

      fireEvent.click(allBtn);
      expect(soundSpy).toHaveBeenCalledTimes(3);
      expect(soundSpy).toHaveBeenLastCalledWith("tick");
      expect(allBtn).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
      expect(screen.getByTestId("directional-call-row-TSM")).toBeInTheDocument();
      expect(screen.getByTestId("directional-call-row-INTC")).toBeInTheDocument();
      expect(screen.getByTestId("directional-call-row-AMD")).toBeInTheDocument();
      expect(countPill).toHaveTextContent("4 calls");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("9. normalizes null and lowercase ai_direction values consistently for counts and stance filtering", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      predictions: [
        makePrediction({
          id: 201,
          ticker: "NVDA",
          ai_direction: " bullish " as unknown as Prediction["ai_direction"],
        }),
        makePrediction({
          id: 202,
          ticker: "AMD",
          ai_direction: null,
        }),
      ],
    });

    renderPage();

    const filterBar = await screen.findByTestId("report-calls-filter-bar");
    expect(within(filterBar).getByTestId("report-calls-filter-bullish")).toHaveTextContent(
      "Bullish (1)",
    );
    expect(within(filterBar).getByTestId("report-calls-filter-neutral")).toHaveTextContent(
      "Neutral (1)",
    );

    fireEvent.click(within(filterBar).getByTestId("report-calls-filter-neutral"));
    expect(screen.getByTestId("directional-call-row-AMD")).toBeInTheDocument();
    expect(screen.queryByTestId("directional-call-row-NVDA")).toBeNull();
    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent(
      "Showing 1 of 2 calls",
    );
  });

  it("10. works cleanly in parsedSignals fallback mode (empty predictions) across all stances and fires tick audio", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    mockedParamsId = "2";
    mockedPathname = "/reports/2";
    mockFetchReport.mockResolvedValue(PARSED_FALLBACK_REPORT);

    try {
      renderPage();

      const filterBar = await screen.findByTestId("report-calls-filter-bar");
      expect(within(filterBar).getByTestId("report-calls-filter-all")).toHaveTextContent("All (3)");
      expect(within(filterBar).getByTestId("report-calls-filter-bullish")).toHaveTextContent(
        "Bullish (1)",
      );
      expect(within(filterBar).getByTestId("report-calls-filter-bearish")).toHaveTextContent(
        "Bearish (1)",
      );
      expect(within(filterBar).getByTestId("report-calls-filter-neutral")).toHaveTextContent(
        "Neutral (1)",
      );

      fireEvent.click(within(filterBar).getByTestId("report-calls-filter-bearish"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("directional-call-row-INTC")).toBeInTheDocument();
      expect(screen.queryByTestId("directional-call-row-NVDA")).toBeNull();
      expect(screen.queryByTestId("directional-call-row-AMD")).toBeNull();
      expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent(
        "Showing 1 of 3 calls",
      );

      fireEvent.click(within(filterBar).getByTestId("report-calls-filter-all"));
      expect(screen.getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
      expect(screen.getByTestId("directional-call-row-INTC")).toBeInTheDocument();
      expect(screen.getByTestId("directional-call-row-AMD")).toBeInTheDocument();
      expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent("3 calls");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("11. hides filter bar in parsedSignals fallback mode when single-stance and 0 In-Book holdings", async () => {
    mockedParamsId = "2";
    mockedPathname = "/reports/2";
    mockFetchReport.mockResolvedValue({
      ...PARSED_FALLBACK_REPORT,
      analysis: [
        "## THESIS",
        "All tracked chip names remain constructive.",
        "",
        "## PRICE PREDICTIONS",
        "**NVDA**: BULLISH | Expected move: +5% to +8%",
        "**TSM**: BULLISH | Expected move: +3% to +5%",
      ].join("\n"),
    });

    renderPage();

    const callsSection = await screen.findByTestId("report-directional-calls");
    expect(within(callsSection).queryByTestId("report-calls-filter-bar")).toBeNull();
    expect(within(callsSection).getByTestId("report-calls-count-pill")).toHaveTextContent(
      "2 calls",
    );
  });

  it("12. renders In Book (N) pill and row badges for held US tickers and filters strictly to held rows", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    upsertPortfolioHolding({ ticker: "nvda", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "AMD", shares: 30, avgCost: 120.0 });
    upsertPortfolioHolding({ ticker: "AAPL", shares: 10, avgCost: 210.0 });

    try {
      renderPage();

      const inBookBtn = await screen.findByTestId("report-calls-filter-in-book");
      expect(inBookBtn).toHaveTextContent("In Book (2)");

      // Crisp In Book row badges appear only on held rows
      expect(screen.getByTestId("report-call-in-book-NVDA")).toHaveTextContent("In Book");
      expect(screen.getByTestId("report-call-in-book-AMD")).toHaveTextContent("In Book");
      expect(screen.queryByTestId("report-call-in-book-TSM")).toBeNull();
      expect(screen.queryByTestId("report-call-in-book-INTC")).toBeNull();

      fireEvent.click(inBookBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(inBookBtn).toHaveAttribute("aria-pressed", "true");
      expect(inBookBtn.className).toContain("border-[var(--al-gold)]");
      expect(inBookBtn.className).toContain("bg-[#fef9eb]");
      expect(inBookBtn.className).toContain("text-[#7c5a00]");
      expect(inBookBtn.className).toContain("dark:bg-[#241d0c]");
      expect(inBookBtn.className).toContain("dark:text-[#f5d57a]");

      expect(screen.getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
      expect(screen.getByTestId("directional-call-row-AMD")).toBeInTheDocument();
      expect(screen.queryByTestId("directional-call-row-TSM")).toBeNull();
      expect(screen.queryByTestId("directional-call-row-INTC")).toBeNull();
      expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent(
        "Showing 2 of 4 calls",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("13. canonicalizes HKEX 700.HK <-> 0700.HK across both predictions and parsedSignals fallback mode", async () => {
    // Part A: prediction row uses unpadded 700.HK while portfolio holds 0700.HK
    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    mockFetchReport.mockResolvedValue(HK_REPORT_MIXED);
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 355 });

    renderPage();

    const inBookBtn = await screen.findByTestId("report-calls-filter-in-book");
    expect(inBookBtn).toHaveTextContent("In Book (1)");
    expect(screen.getByTestId("report-call-in-book-0700.HK")).toBeInTheDocument();

    fireEvent.click(inBookBtn);
    expect(screen.getByTestId("directional-call-row-700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("directional-call-row-9988.HK")).toBeNull();
    expect(screen.queryByTestId("directional-call-row-3690.HK")).toBeNull();
    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent(
      "Showing 1 of 3 calls",
    );

    // Part B: parsedSignals fallback uses padded 0700.HK while portfolio holds unpadded 700.HK
    cleanup();
    clearPortfolioState();
    upsertPortfolioHolding({ ticker: "700.HK", shares: 100, avgCost: 360 });
    mockFetchReport.mockResolvedValue({
      ...HK_REPORT_MIXED,
      predictions: [],
      analysis: [
        "## THESIS",
        "HKEX internet platforms diverge on monetization pacing.",
        "",
        "## PRICE PREDICTIONS",
        "**0700.HK**: BULLISH | Expected move: +4% to +7%",
        "**9988.HK**: NEUTRAL | Expected move: -1% to +2%",
      ].join("\n"),
    });

    renderPage();

    const parsedInBookBtn = await screen.findByTestId("report-calls-filter-in-book");
    expect(parsedInBookBtn).toHaveTextContent("In Book (1)");
    expect(screen.getByTestId("report-call-in-book-0700.HK")).toBeInTheDocument();

    fireEvent.click(parsedInBookBtn);
    expect(screen.getByTestId("directional-call-row-0700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("directional-call-row-9988.HK")).toBeNull();
    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent(
      "Showing 1 of 2 calls",
    );
  });

  it("14. removes a ticker from In Book count and row badge immediately when removed from portfolio", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130 });
    upsertPortfolioHolding({ ticker: "TSM", shares: 15, avgCost: 165 });

    renderPage();

    const inBookBtn = await screen.findByTestId("report-calls-filter-in-book");
    expect(inBookBtn).toHaveTextContent("In Book (2)");
    expect(screen.getByTestId("report-call-in-book-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("report-call-in-book-TSM")).toBeInTheDocument();

    const nvdaHolding = getPortfolioState().holdings.find((h) => h.ticker === "NVDA");
    expect(nvdaHolding).toBeDefined();

    act(() => {
      removePortfolioHolding(nvdaHolding!.id);
    });

    expect(screen.getByTestId("report-calls-filter-in-book")).toHaveTextContent("In Book (1)");
    expect(screen.queryByTestId("report-call-in-book-NVDA")).toBeNull();
    expect(screen.getByTestId("report-call-in-book-TSM")).toBeInTheDocument();
  });

  it("15. auto-falls back to All cleanly when holdings clear while In Book filter is active (mixed-stance & single-stance, zero useEffect setState)", async () => {
    // Mixed-stance report: filter bar stays visible, In Book disappears, All becomes active
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 140 });
    renderPage();

    const inBookBtn = await screen.findByTestId("report-calls-filter-in-book");
    fireEvent.click(inBookBtn);
    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent(
      "Showing 1 of 4 calls",
    );
    expect(screen.queryByTestId("directional-call-row-INTC")).toBeNull();

    act(() => {
      clearPortfolioState();
    });

    expect(screen.queryByTestId("report-calls-filter-in-book")).toBeNull();
    expect(screen.getByTestId("report-calls-filter-all")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent("4 calls");
    expect(screen.getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("directional-call-row-TSM")).toBeInTheDocument();
    expect(screen.getByTestId("directional-call-row-INTC")).toBeInTheDocument();
    expect(screen.getByTestId("directional-call-row-AMD")).toBeInTheDocument();

    // Single-stance report: filter bar hides cleanly and all rows restore without getting stuck empty
    cleanup();
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      predictions: [
        BASE_US_REPORT.predictions[0],
        BASE_US_REPORT.predictions[1],
      ],
    });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 140 });
    renderPage();

    const singleStanceInBook = await screen.findByTestId("report-calls-filter-in-book");
    fireEvent.click(singleStanceInBook);
    expect(screen.queryByTestId("directional-call-row-TSM")).toBeNull();

    act(() => {
      clearPortfolioState();
    });

    expect(screen.queryByTestId("report-calls-filter-bar")).toBeNull();
    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent("2 calls");
    expect(screen.getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("directional-call-row-TSM")).toBeInTheDocument();
  });

  it("16. resets active call filter cleanly to All when navigating to a different report ID", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockFetchReport.mockImplementation((id: number) =>
      Promise.resolve(id === 3 ? HK_REPORT_MIXED : BASE_US_REPORT),
    );

    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <ReportDetailPage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const bearishBtn = await screen.findByTestId("report-calls-filter-bearish");
    fireEvent.click(bearishBtn);
    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent(
      "Showing 1 of 4 calls",
    );

    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <ReportDetailPage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "HK China Tech" })).toBeInTheDocument();
    });
    expect(screen.getByTestId("report-calls-filter-all")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("report-calls-count-pill")).toHaveTextContent("3 calls");
    expect(screen.getByTestId("directional-call-row-700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("directional-call-row-9988.HK")).toBeInTheDocument();
    expect(screen.getByTestId("directional-call-row-3690.HK")).toBeInTheDocument();
  });

  it("17. preserves Desk →, Card ↗, and Pin interactive actions on filtered rows in both predictions and parsedSignals modes", async () => {
    renderPage();

    const bullishBtn = await screen.findByTestId("report-calls-filter-bullish");
    fireEvent.click(bullishBtn);

    const nvdaActions = screen.getByTestId("directional-call-actions-NVDA");
    expect(within(nvdaActions).getByRole("link", { name: "Desk →" })).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );
    expect(within(nvdaActions).getByRole("link", { name: "Card ↗" })).toHaveAttribute(
      "href",
      "/signals/401",
    );

    const nvdaPin = screen.getByTestId("report-pred-pin-NVDA");
    fireEvent.click(nvdaPin);
    expect(readPinnedTickers()).toEqual(["NVDA"]);
    expect(nvdaPin).toHaveAttribute("aria-pressed", "true");
    // Filter selection remains intact after pinning
    expect(screen.getByTestId("report-calls-filter-bullish")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByTestId("directional-call-row-INTC")).toBeNull();

    // Verify parsedSignals fallback mode preserves actions on filtered rows as well
    cleanup();
    clearPinnedTickers();
    mockedParamsId = "2";
    mockedPathname = "/reports/2";
    mockFetchReport.mockResolvedValue(PARSED_FALLBACK_REPORT);

    renderPage();
    fireEvent.click(await screen.findByTestId("report-calls-filter-neutral"));

    const amdActions = screen.getByTestId("directional-call-actions-AMD");
    expect(within(amdActions).getByRole("link", { name: "Desk →" })).toHaveAttribute(
      "href",
      "/tickers?ticker=AMD",
    );
    expect(within(amdActions).getByRole("link", { name: "Card ↗" })).toHaveAttribute(
      "href",
      "/signals?ticker=AMD",
    );
    const amdPin = screen.getByTestId("report-pred-pin-AMD");
    fireEvent.click(amdPin);
    expect(readPinnedTickers()).toEqual(["AMD"]);
    expect(amdPin).toHaveAttribute("aria-pressed", "true");
  });

  it("18. enforces zero .al-glass, zero backdrop-blur, zero useEffect in DirectionalCallsTable, zero duplicate checkmarks, and mobile-safe wrapping", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 145 });
    const { container } = renderPage();

    const callsSection = await screen.findByTestId("report-directional-calls");
    const filterBar = within(callsSection).getByTestId("report-calls-filter-bar");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(callsSection.className).not.toContain("backdrop-blur");
    expect(callsSection.innerHTML).not.toContain("backdrop-blur");

    // Mobile-safe container & pill wrapping + zero duplicate checkmark glyph
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");
    expect(filterBar.className).toContain("flex-wrap");
    for (const pill of within(filterBar).getAllByRole("button")) {
      expect(pill.className).toContain("whitespace-nowrap");
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).not.toContain("backdrop-blur");
      expect(pill.textContent).not.toContain("✓");
    }

    const inBookBadge = screen.getByTestId("report-call-in-book-NVDA");
    expect(inBookBadge.className).toContain("border-[var(--al-gold)]");
    expect(inBookBadge.className).toContain("bg-[#fef9eb]");
    expect(inBookBadge.className).toContain("dark:bg-[#241d0c]");
    expect(inBookBadge.className).not.toContain("backdrop-blur");

    // Static check on page source: zero .al-glass, zero backdrop-blur, zero useEffect inside DirectionalCallsTable
    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/[id]/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur/);

    const tableStart = source.indexOf("function DirectionalCallsTable(");
    const tableEnd = source.indexOf("function TechnicalSnapshotTable(");
    expect(tableStart).toBeGreaterThan(-1);
    expect(tableEnd).toBeGreaterThan(tableStart);
    const directionalCallsSource = source.slice(tableStart, tableEnd);
    expect(directionalCallsSource).not.toContain("useEffect");
  });
});
