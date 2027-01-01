/**
 * Unit & component tests for Cycle 101 Track 101B:
 * Institutional Audit Export (`Copy Audit (.md)` + `Print / PDF` Masthead)
 * & Outcome Filter Chips (`All / Hits / Misses / Pending`) on `/accuracy`.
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

import AccuracyPage from "@/app/accuracy/page";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  AccuracyStats,
  ChiefVerdictAccuracy,
  ReportDetail,
} from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/accuracy",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api", () => ({
  fetchAccuracyStats: vi.fn(),
  fetchChiefVerdictAccuracy: vi.fn(),
  fetchAblation: vi.fn(),
  fetchReports: vi.fn(),
  fetchReport: vi.fn(),
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignalPredictions: vi.fn(),
  fetchAgents: vi.fn(),
}));

const SAMPLE_STATS: AccuracyStats = {
  total: 12,
  checked: 8,
  unchecked: 4,
  direction_correct: 6,
  direction_incorrect: 2,
  direction_accuracy_pct: 75.0,
  avg_absolute_error_pct: 2.15,
  by_signal_type: {
    FUNDAMENTAL_SHIFT: { total: 5, correct: 4, accuracy_pct: 80.0 },
    TECHNICAL_BREAKOUT: { total: 3, correct: 2, accuracy_pct: 66.7 },
  },
};

const SAMPLE_CHIEF_VERDICT: ChiefVerdictAccuracy = {
  total: 6,
  checked: 5,
  correct: 4,
  hit_rate: 0.8,
  buy_calls: 3,
  sell_calls: 2,
  hold_calls: 1,
  recent: [],
};

const SAMPLE_ABLATION = {
  total_reports_analyzed: 18,
  reports_with_pipeline_state: 18,
  retry_rate_pct: 22.2,
  avg_discrepancies_before: 1.9,
  avg_discrepancies_after: 0.67,
  discrepancy_reduction_pct: 64.5,
  intervention_rate_pct: 27.8,
  avg_citation_rate_pct: 91.4,
  summary_bullets: [
    "Automated claim verification cut numerical discrepancies by 64.5%.",
  ],
};

const US_REPORT_DETAIL: ReportDetail = {
  id: 41,
  sector_id: "ai_semiconductors",
  sector_name: "AI & Semiconductors",
  created_at: "2026-12-10T10:00:00Z",
  status: "active",
  confidence_score: 8.6,
  validation_status: "PASSED",
  news_used: 12,
  analysis: "## THESIS\nAI compute demand remains resilient.",
  validation: "All claims checked.",
  news_summary: "Supply chain checks remain constructive.",
  predictions: [
    {
      id: 101,
      signal_card_id: 501,
      report_id: 41,
      ticker: "NVDA",
      price_at_report: 196.4,
      change_1w_at_report: 2.1,
      price_1w_later: 208.2,
      actual_change_1w: 6.0,
      checked_at: "2026-12-17T10:00:00Z",
      prediction_correct: true,
      ai_direction: "BULLISH",
      ai_predicted_change: "+5% to +8%",
      ai_reasoning: "Hyperscaler capex revisions lift rack orders.",
      ai_risk: "Export licensing delays.",
    },
    {
      id: 102,
      signal_card_id: 502,
      report_id: 41,
      ticker: "TSM",
      price_at_report: 210.0,
      change_1w_at_report: 1.4,
      price_1w_later: 219.45,
      actual_change_1w: 4.5,
      checked_at: "2026-12-17T10:00:00Z",
      prediction_correct: true,
      ai_direction: "BULLISH",
      ai_predicted_change: "+3% to +5%",
      ai_reasoning: "CoWoS advanced packaging fully allocated.",
      ai_risk: "FX headwinds.",
    },
    {
      id: 103,
      signal_card_id: 503,
      report_id: 41,
      ticker: "AMD",
      price_at_report: 140.0,
      change_1w_at_report: -1.1,
      price_1w_later: 147.0,
      actual_change_1w: 5.0,
      checked_at: "2026-12-17T10:00:00Z",
      prediction_correct: false,
      ai_direction: "BEARISH",
      ai_predicted_change: "-4% to -6%",
      ai_reasoning: "Near-term client CPU softness.",
      ai_risk: "MI350 order surprise.",
    },
    {
      id: 104,
      signal_card_id: 504,
      report_id: 41,
      ticker: "AVGO",
      price_at_report: 170.0,
      change_1w_at_report: 0.8,
      price_1w_later: null,
      actual_change_1w: null,
      checked_at: null,
      prediction_correct: null,
      ai_direction: "BULLISH",
      ai_predicted_change: "+3% to +5%",
      ai_reasoning: "Custom ASIC networking ramp.",
      ai_risk: "Customer concentration.",
    },
  ],
  prices_snapshot: [],
  technicals_snapshot: [],
  news_snapshot: [],
  filings_snapshot: [],
  timing_snapshot: {},
};

const HK_REPORT_DETAIL: ReportDetail = {
  ...US_REPORT_DETAIL,
  id: 42,
  sector_id: "hk_china_tech",
  sector_name: "HK China Tech",
  predictions: [
    {
      id: 201,
      signal_card_id: 601,
      report_id: 42,
      ticker: "0700.HK",
      price_at_report: 520.0,
      change_1w_at_report: 1.9,
      price_1w_later: 548.6,
      actual_change_1w: 5.5,
      checked_at: "2026-12-17T10:00:00Z",
      prediction_correct: true,
      ai_direction: "BULLISH",
      ai_predicted_change: "+4% to +7%",
      ai_reasoning: "AI ad monetization lifts gross margin.",
      ai_risk: "Macro retail softness.",
    },
    {
      id: 202,
      signal_card_id: 602,
      report_id: 42,
      ticker: "9988.HK",
      price_at_report: 118.4,
      change_1w_at_report: 0.4,
      price_1w_later: null,
      actual_change_1w: null,
      checked_at: null,
      prediction_correct: null,
      ai_direction: "NEUTRAL",
      ai_predicted_change: "-1% to +2%",
      ai_reasoning: "Cloud AI offsets e-commerce subsidies.",
      ai_risk: "Competition.",
    },
  ],
};

function setupDefaultMocks(reportDetail: ReportDetail = US_REPORT_DETAIL) {
  vi.mocked(api.fetchAccuracyStats).mockResolvedValue(SAMPLE_STATS);
  vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
    SAMPLE_CHIEF_VERDICT,
  );
  vi.mocked(api.fetchAblation).mockResolvedValue(SAMPLE_ABLATION);
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: [
      {
        id: reportDetail.id,
        sector_id: reportDetail.sector_id,
        sector_name: reportDetail.sector_name,
        created_at: reportDetail.created_at,
        status: reportDetail.status,
        confidence_score: reportDetail.confidence_score,
        validation_status: reportDetail.validation_status,
        news_used: reportDetail.news_used,
      },
    ],
    total: 1,
    page: 1,
    page_size: 25,
  });
  vi.mocked(api.fetchReport).mockResolvedValue(reportDetail);
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 50,
  });
}

function renderAccuracyPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <AccuracyPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  setupDefaultMocks();
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  vi.restoreAllMocks();
});

describe("Cycle 101 Track 101B: /accuracy Institutional Audit Export & Outcome Filter Chips", () => {
  it("renders All / Hits / Misses / Pending filter chips with live counts, filters predictions accurately, and plays desk tick sound on switch", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderAccuracyPage();

    const filterBar = await screen.findByTestId("accuracy-outcome-filter-bar");
    expect(filterBar.className).toContain("print:hidden");
    expect(filterBar).toHaveAttribute("role", "group");

    const allChip = screen.getByTestId("accuracy-filter-all");
    const hitChip = screen.getByTestId("accuracy-filter-hit");
    const missChip = screen.getByTestId("accuracy-filter-miss");
    const pendingChip = screen.getByTestId("accuracy-filter-pending");

    expect(allChip).toHaveTextContent("All (4)");
    expect(hitChip).toHaveTextContent("Hits (2)");
    expect(missChip).toHaveTextContent("Misses (1)");
    expect(pendingChip).toHaveTextContent("Pending (1)");

    // Default All shows all 4 cards
    expect(screen.getByTestId("accuracy-prediction-card-101")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-102")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-103")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-104")).toBeInTheDocument();

    // Filter to Hits -> only NVDA (101) & TSM (102)
    fireEvent.click(hitChip);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("accuracy-prediction-card-101")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-102")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-103")).not.toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-104")).not.toBeInTheDocument();

    // Clicking already-active Hits does not redundantly replay tick
    soundSpy.mockClear();
    fireEvent.click(hitChip);
    expect(soundSpy).not.toHaveBeenCalled();

    // Filter to Misses -> only AMD (103)
    fireEvent.click(missChip);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("accuracy-prediction-card-101")).not.toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-103")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-104")).not.toBeInTheDocument();

    // Filter to Pending -> only AVGO (104)
    soundSpy.mockClear();
    fireEvent.click(pendingChip);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("accuracy-prediction-card-103")).not.toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-104")).toBeInTheDocument();

    // Back to All -> all 4 restored
    soundSpy.mockClear();
    fireEvent.click(allChip);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("accuracy-prediction-card-101")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-103")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-104")).toBeInTheDocument();
  });

  it("renders a calm empty-filter fallback with a working Show All reset button when a filter bucket has 0 rows", async () => {
    const noMissReport: ReportDetail = {
      ...US_REPORT_DETAIL,
      predictions: US_REPORT_DETAIL.predictions.filter(
        (p) => p.prediction_correct !== false,
      ),
    };
    setupDefaultMocks(noMissReport);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderAccuracyPage();

    const missChip = await screen.findByTestId("accuracy-filter-miss");
    expect(missChip).toHaveTextContent("Misses (0)");

    fireEvent.click(missChip);
    const emptyBox = screen.getByTestId("accuracy-outcome-empty");
    expect(emptyBox).toHaveTextContent(/No missed predictions in this report/i);
    expect(screen.queryByTestId("accuracy-prediction-card-101")).not.toBeInTheDocument();

    const resetBtn = within(emptyBox).getByRole("button", { name: "Show All" });
    soundSpy.mockClear();
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("accuracy-outcome-empty")).not.toBeInTheDocument();
    expect(screen.getByTestId("accuracy-filter-all")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("accuracy-prediction-card-101")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-104")).toBeInTheDocument();
  });

  it("applies explicit high-contrast Light & Dark Mode brushed-gold active styling and solid neutral inactive styling without .al-chip-btn", async () => {
    renderAccuracyPage();

    const allChip = await screen.findByTestId("accuracy-filter-all");
    const hitChip = screen.getByTestId("accuracy-filter-hit");
    const missChip = screen.getByTestId("accuracy-filter-miss");
    const pendingChip = screen.getByTestId("accuracy-filter-pending");

    // Active chip: explicit brushed-gold light & dark classes
    expect(allChip).toHaveAttribute("data-active", "true");
    expect(allChip).toHaveAttribute("aria-pressed", "true");
    expect(allChip.className).toContain("border-[var(--al-gold)]");
    expect(allChip.className).toContain("bg-[#fef9eb]");
    expect(allChip.className).toContain("text-[#7c5a00]");
    expect(allChip.className).toContain("dark:bg-[#241d0c]");
    expect(allChip.className).toContain("dark:text-[#f5d57a]");
    expect(allChip.className).not.toContain("al-chip-btn");

    // Inactive chips: solid neutral styling, never .al-chip-btn
    for (const chip of [hitChip, missChip, pendingChip]) {
      expect(chip).toHaveAttribute("data-active", "false");
      expect(chip).toHaveAttribute("aria-pressed", "false");
      expect(chip.className).toContain("bg-slate-50");
      expect(chip.className).toContain("dark:bg-[#1e293b]");
      expect(chip.className).not.toContain("al-chip-btn");
    }

    // Switch active state to Hits and confirm styling moves cleanly
    fireEvent.click(hitChip);
    expect(hitChip).toHaveAttribute("data-active", "true");
    expect(hitChip.className).toContain("bg-[#fef9eb]");
    expect(hitChip.className).toContain("dark:text-[#f5d57a]");
    expect(allChip).toHaveAttribute("data-active", "false");
    expect(allChip.className).toContain("bg-slate-50");
  });

  it("Copy Audit builds a complete Markdown institutional audit brief with accuracy, chief verdict, signal type breakdown, ablation rates, and visible predictions table", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    await screen.findByTestId("accuracy-prediction-card-101");
    fireEvent.click(screen.getByTestId("accuracy-deep-audit-toggle"));
    await screen.findByText("91.4%");
    soundSpy.mockClear();

    const headerActions = screen.getByTestId("accuracy-header-actions");
    expect(headerActions.className).toContain("print:hidden");

    const copyBtn = within(headerActions).getByTestId("accuracy-copy-audit-btn");
    expect(copyBtn).toHaveTextContent("Copy Audit");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copySpy).toHaveBeenCalledTimes(1);

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("# MarketPulse Institutional Accuracy Audit");
    expect(md).toContain("**Market:** US Equities (US)");
    expect(md).toContain("**Outcome Filter:** All");
    expect(md).toContain("**Overall Accuracy:** 75.0% (6 correct)");
    expect(md).toContain("**Checked / Total Calls:** 8/12 (4 pending)");
    expect(md).toContain("**Chief Verdict Hit Rate:** 80.0% (4/5 matured · 6 total)");
    expect(md).toContain("## Signal Type Breakdown");
    expect(md).toContain("| fundamental shift | 80.0% | 4/5 |");
    expect(md).toContain("| technical breakout | 66.7% | 2/3 |");
    expect(md).toContain("## Validation & Ablation Study");
    expect(md).toContain("**Retry Rate:** 22.2%");
    expect(md).toContain("**Discrepancy Reduction:** 64.5%");
    expect(md).toContain("**Avg Citation Rate:** 91.4%");
    expect(md).toContain("## Audited Predictions — AI & Semiconductors (Filter: All · 4 shown)");
    expect(md).toContain("| NVDA | BULLISH | $196.40 -> $208.20 | +5% to +8% | +6.0% | HIT |");
    expect(md).toContain("| AMD | BEARISH | $140.00 -> $147.00 | -4% to -6% | +5.0% | MISS |");
    expect(md).toContain("| AVGO | BULLISH | $170.00 -> awaiting | +3% to +5% | - | PENDING |");
  });

  it("Copy Audit scopes its Markdown predictions table strictly to the active outcome filter", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    const hitChip = await screen.findByTestId("accuracy-filter-hit");
    fireEvent.click(hitChip);

    const copyBtn = screen.getByTestId("accuracy-copy-audit-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("**Outcome Filter:** Hits");
    expect(md).toContain("Filter: Hits · 2 shown");
    expect(md).toContain("| NVDA | BULLISH |");
    expect(md).toContain("| TSM | BULLISH |");
    expect(md).not.toContain("| AMD |");
    expect(md).not.toContain("| AVGO |");
  });

  it("shows 2s emerald single-check Copied Audit confirmation with zero duplicate literal checkmark, reverts after 2s, and cleans up timeout on unmount", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { unmount } = renderAccuracyPage();

    await screen.findByTestId("accuracy-prediction-card-101");
    const copyBtn = screen.getByTestId("accuracy-copy-audit-btn");

    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      // Emerald confirmation + <Check /> SVG icon + NO duplicate literal "✓"
      expect(copyBtn).toHaveTextContent("Copied Audit");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // Still confirmed at 1900ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("Copied Audit");

      // Reverts to Copy Audit right after 2000ms
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Audit");

      // Trigger again and unmount before timer elapses -> clearTimeout cleans up safely
      clearTimeoutSpy.mockClear();
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveTextContent("Copied Audit");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders Print / PDF header action invoking window.print() and hidden print:block al-print-block institutional masthead with #b8860b gold top bar", async () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderAccuracyPage();

    await screen.findByTestId("accuracy-prediction-card-101");

    const printBtn = screen.getByTestId("accuracy-print-btn");
    expect(printBtn).toHaveTextContent("Print / PDF");
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const masthead = screen.getByTestId("accuracy-print-masthead");
    expect(masthead.tagName).toBe("SECTION");
    expect(masthead.className).toContain("hidden");
    expect(masthead.className).toContain("print:block");
    expect(masthead.className).toContain("al-print-block");

    const goldBar = within(masthead).getByTestId(
      "accuracy-print-masthead-gold-bar",
    );
    expect(goldBar.style.backgroundColor).toBe("rgb(184, 134, 11)");

    expect(masthead).toHaveTextContent(/MarketPulse · Trust Ledger & Accuracy Audit/i);
    expect(masthead).toHaveTextContent(/US Equities \(US\)/i);
    expect(masthead).toHaveTextContent(/8\/12/);
    expect(masthead).toHaveTextContent(/75\.0%/);
    expect(masthead).toHaveTextContent(/80\.0%/);

    const dateStamp = within(masthead).getByTestId("accuracy-print-date");
    expect(dateStamp.textContent).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("adapts print masthead, prediction cards, and Copy Audit Markdown to HKEX (HK$) market scope", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    setupDefaultMocks(HK_REPORT_DETAIL);
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    const hkCard = await screen.findByTestId("accuracy-prediction-card-201");
    expect(hkCard).toHaveTextContent("0700.HK");
    expect(hkCard).toHaveTextContent("HK$520.00 at report -> HK$548.60");

    const masthead = screen.getByTestId("accuracy-print-masthead");
    expect(masthead).toHaveTextContent("Hong Kong (HKEX) (HK)");

    const copyBtn = screen.getByTestId("accuracy-copy-audit-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("**Market:** Hong Kong (HKEX)");
    expect(md).toContain("| 0700.HK | BULLISH | HK$520.00 -> HK$548.60 |");
    expect(md).toContain("| 9988.HK | NEUTRAL | HK$118.40 -> awaiting |");
  });

  it("enforces Next.js 16 default-only export, zero .al-glass, suppressHydrationWarning on masthead date, and mobile overflow-safe layout classes", async () => {
    const pageModule = await import("@/app/accuracy/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    const pagePath = path.resolve(__dirname, "../app/accuracy/page.tsx");
    const source = fs.readFileSync(pagePath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bal-chip-btn\b/);
    expect(source).not.toContain("✓ Copied Audit");
    expect(source).toContain("suppressHydrationWarning");
    expect(source).toContain("#b8860b");

    const { container } = renderAccuracyPage();
    await screen.findByTestId("accuracy-prediction-card-101");

    expect(container.querySelector(".al-glass")).toBeNull();
    const rootDiv = container.firstElementChild as HTMLElement;
    expect(rootDiv.className).toContain("min-w-0");
    expect(rootDiv.className).toContain("max-w-full");
    expect(rootDiv.className).toContain("overflow-x-clip");

    const headerActions = screen.getByTestId("accuracy-header-actions");
    expect(headerActions.className).toContain("flex-wrap");
    expect(headerActions.className).toContain("min-w-0");
    expect(headerActions.className).toContain("max-w-full");

    const filterBar = screen.getByTestId("accuracy-outcome-filter-bar");
    expect(filterBar.className).toContain("flex-wrap");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");
  });

  it("Cycle 101 P1 fix: renders accuracy-outcome-filter-bar inside HouseCallSection and filters Chief Strategist house calls when no sector reports contain predictions", async () => {
    vi.mocked(api.fetchReports).mockResolvedValue({ items: [], total: 0, page: 1, page_size: 25 });
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue({
      total: 3,
      checked: 2,
      correct: 1,
      hit_rate: 0.5,
      buy_calls: 2,
      sell_calls: 1,
      hold_calls: 0,
      recent: [
        {
          id: 501,
          ticker: "NVDA",
          run_id: "run-501",
          action: "BUY",
          conviction: 4,
          deciding_reason: "Datacenter momentum breakout",
          summary: "Bullish desk consensus",
          agreement: "3/4 analysts bullish",
          dissent: "Valuation multiple elevated",
          risk_assessment: "Moderate",
          analyst_count: 4,
          price_at_verdict: 196.4,
          price_1w_later: 205.24,
          actual_change_1w: 4.5,
          checked_at: "2026-12-25T10:00:00Z",
          verdict_correct: true,
          created_at: "2026-12-18T10:00:00Z",
        },
        {
          id: 502,
          ticker: "MSFT",
          run_id: "run-502",
          action: "SELL",
          conviction: 3,
          deciding_reason: "Valuation compression risk",
          summary: "Bearish thesis",
          agreement: "Mixed desk",
          dissent: "Cloud margins resilient",
          risk_assessment: "Low",
          analyst_count: 4,
          price_at_verdict: 438.0,
          price_1w_later: 447.2,
          actual_change_1w: 2.1,
          checked_at: "2026-12-24T10:00:00Z",
          verdict_correct: false,
          created_at: "2026-12-17T10:00:00Z",
        },
        {
          id: 503,
          ticker: "LLY",
          run_id: "run-503",
          action: "BUY",
          conviction: 5,
          deciding_reason: "GLP-1 pipeline catalysts",
          summary: "Pending verification",
          agreement: "4/4 analysts bullish",
          dissent: "None",
          risk_assessment: "Low",
          analyst_count: 4,
          price_at_verdict: 880.0,
          price_1w_later: null,
          actual_change_1w: null,
          checked_at: null,
          verdict_correct: null,
          created_at: "2026-12-22T10:00:00Z",
        },
      ],
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    const filterBar = await screen.findByTestId("accuracy-outcome-filter-bar");
    expect(filterBar).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-filter-all")).toHaveTextContent("All (3)");
    expect(screen.getByTestId("accuracy-filter-hit")).toHaveTextContent("Hits (1)");
    expect(screen.getByTestId("accuracy-filter-miss")).toHaveTextContent("Misses (1)");
    expect(screen.getByTestId("accuracy-filter-pending")).toHaveTextContent("Pending (1)");

    // Filter down to Hits -> only NVDA remains
    fireEvent.click(screen.getByTestId("accuracy-filter-hit"));
    expect(screen.getByText("Datacenter momentum breakout")).toBeInTheDocument();
    expect(screen.queryByText("Valuation compression risk")).not.toBeInTheDocument();
    expect(screen.queryByText("GLP-1 pipeline catalysts")).not.toBeInTheDocument();

    // Copy Audit includes filtered House Calls table
    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });
    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("| NVDA | BUY | 4/5 | +4.5% | Hit |");
    expect(md).not.toContain("| MSFT |");

    // Filter back to All -> all 3 return
    fireEvent.click(screen.getByTestId("accuracy-filter-all"));
    expect(screen.getByText("Valuation compression risk")).toBeInTheDocument();
    expect(screen.getByText("GLP-1 pipeline catalysts")).toBeInTheDocument();
  });
});

describe("Cycle 117 Track 117A: /accuracy Personal My Book Filter, In Book Badges & Audit Markdown Sync", () => {
  const SAMPLE_US_HOUSE_CALLS: ChiefVerdictAccuracy = {
    total: 3,
    checked: 2,
    correct: 1,
    hit_rate: 0.5,
    buy_calls: 2,
    sell_calls: 1,
    hold_calls: 0,
    recent: [
      {
        id: 701,
        ticker: "NVDA",
        run_id: "run-701",
        action: "BUY",
        conviction: 4,
        deciding_reason: "AI rack demand outpacing supply",
        summary: "Bullish desk verdict",
        agreement: "3/4 analysts bullish",
        dissent: "Multiple stretch",
        risk_assessment: "Moderate",
        analyst_count: 4,
        price_at_verdict: 196.4,
        price_1w_later: 208.2,
        actual_change_1w: 6.0,
        checked_at: "2026-12-25T10:00:00Z",
        verdict_correct: true,
        created_at: "2026-12-18T10:00:00Z",
      },
      {
        id: 702,
        ticker: "MSFT",
        run_id: "run-702",
        action: "SELL",
        conviction: 3,
        deciding_reason: "Near-term Azure capex overhang",
        summary: "Bearish desk verdict",
        agreement: "Split desk",
        dissent: "Enterprise seats sticky",
        risk_assessment: "Low",
        analyst_count: 4,
        price_at_verdict: 438.0,
        price_1w_later: 447.2,
        actual_change_1w: 2.1,
        checked_at: "2026-12-24T10:00:00Z",
        verdict_correct: false,
        created_at: "2026-12-17T10:00:00Z",
      },
      {
        id: 704,
        ticker: "AMD",
        run_id: "run-704",
        action: "SELL",
        conviction: 3,
        deciding_reason: "Client CPU inventory reset",
        summary: "Cautious verdict",
        agreement: "3/4 analysts bearish",
        dissent: "MI350 ramp",
        risk_assessment: "Moderate",
        analyst_count: 4,
        price_at_verdict: 140.0,
        price_1w_later: 147.0,
        actual_change_1w: 5.0,
        checked_at: "2026-12-24T10:00:00Z",
        verdict_correct: false,
        created_at: "2026-12-17T10:00:00Z",
      },
    ],
  };

  const SAMPLE_HK_HOUSE_CALLS: ChiefVerdictAccuracy = {
    total: 2,
    checked: 1,
    correct: 1,
    hit_rate: 1.0,
    buy_calls: 2,
    sell_calls: 0,
    hold_calls: 0,
    recent: [
      {
        id: 801,
        ticker: "0700.HK",
        run_id: "run-801",
        action: "BUY",
        conviction: 5,
        deciding_reason: "Video Accounts ad load expansion",
        summary: "High-conviction HKEX call",
        agreement: "4/4 analysts bullish",
        dissent: "None",
        risk_assessment: "Low",
        analyst_count: 4,
        price_at_verdict: 520.0,
        price_1w_later: 548.6,
        actual_change_1w: 5.5,
        checked_at: "2026-12-25T10:00:00Z",
        verdict_correct: true,
        created_at: "2026-12-18T10:00:00Z",
      },
      {
        id: 802,
        ticker: "3690.HK",
        run_id: "run-802",
        action: "BUY",
        conviction: 3,
        deciding_reason: "Local delivery unit economics improving",
        summary: "Pending HKEX call",
        agreement: "3/4 analysts bullish",
        dissent: "Competition",
        risk_assessment: "Moderate",
        analyst_count: 4,
        price_at_verdict: 165.0,
        price_1w_later: null,
        actual_change_1w: null,
        checked_at: null,
        verdict_correct: null,
        created_at: "2026-12-22T10:00:00Z",
      },
    ],
  };

  it("hides accuracy-my-book-filter-btn and In Book badges when portfolio is empty or has no overlap with calls/predictions", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );

    renderAccuracyPage();

    await screen.findByTestId("accuracy-prediction-card-101");
    expect(screen.queryByTestId("accuracy-my-book-filter-btn")).toBeNull();
    expect(screen.queryByTestId("accuracy-pred-in-book-101")).toBeNull();
    expect(screen.queryByTestId("accuracy-house-in-book-701")).toBeNull();

    // Holding an unrelated ticker (AAPL) still keeps My Book hidden
    act(() => {
      upsertPortfolioHolding({ ticker: "AAPL", shares: 10, avgCost: 220 });
    });
    expect(screen.queryByTestId("accuracy-my-book-filter-btn")).toBeNull();
    expect(screen.queryByText("In Book")).toBeNull();
  });

  it("surfaces My Book (N) with exact match count and renders solid brushed-gold In Book micro-badges on owned House Calls and Report Predictions", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "AMD", shares: 25, avgCost: 132.0 });

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-701");
    await screen.findByTestId("accuracy-prediction-card-101");
    const myBookBtn = screen.getByTestId("accuracy-my-book-filter-btn");
    // 2 matching House Calls (NVDA 701, AMD 704) + 2 matching Report Predictions (NVDA 101, AMD 103) = 4
    expect(myBookBtn).toHaveTextContent("My Book (4)");
    expect(myBookBtn).toHaveAttribute("aria-pressed", "false");
    expect(myBookBtn.className).toContain("print:hidden");
    expect(myBookBtn.querySelector("svg")).not.toBeNull();

    // Brushed-gold In Book badges on owned House Calls
    const houseNvdaBadge = screen.getByTestId("accuracy-house-in-book-701");
    const houseAmdBadge = screen.getByTestId("accuracy-house-in-book-704");
    expect(houseNvdaBadge).toHaveTextContent("In Book");
    expect(houseAmdBadge).toHaveTextContent("In Book");
    expect(houseNvdaBadge.className).toContain("border-[var(--al-gold)]");
    expect(houseNvdaBadge.className).toContain("bg-[#fef9eb]");
    expect(houseNvdaBadge.className).toContain("text-[#7c5a00]");
    expect(houseNvdaBadge.className).toContain("dark:bg-[#241d0c]");
    expect(houseNvdaBadge.className).toContain("dark:text-[#f5d57a]");
    expect(screen.queryByTestId("accuracy-house-in-book-702")).toBeNull();

    // Brushed-gold In Book badges on owned Report Predictions
    const predNvdaBadge = screen.getByTestId("accuracy-pred-in-book-101");
    const predAmdBadge = screen.getByTestId("accuracy-pred-in-book-103");
    expect(predNvdaBadge).toHaveTextContent("In Book");
    expect(predAmdBadge).toHaveTextContent("In Book");
    expect(predNvdaBadge.className).toContain("border-[var(--al-gold)]");
    expect(predNvdaBadge.className).toContain("bg-[#fef9eb]");
    expect(predNvdaBadge.className).toContain("dark:bg-[#241d0c]");
    expect(screen.queryByTestId("accuracy-pred-in-book-102")).toBeNull();
    expect(screen.queryByTestId("accuracy-pred-in-book-104")).toBeNull();
  });

  it("matches HKEX zero-padded tickers (700.HK -> 0700.HK) across House Calls and Sector Report Predictions", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    setupDefaultMocks(HK_REPORT_DETAIL);
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_HK_HOUSE_CALLS,
    );
    upsertPortfolioHolding({ ticker: "700.HK", shares: 200, avgCost: 352.0 });

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-801");
    await screen.findByTestId("accuracy-prediction-card-201");
    const myBookBtn = screen.getByTestId("accuracy-my-book-filter-btn");
    expect(myBookBtn).toHaveTextContent("My Book (2)");

    const houseBadge = screen.getByTestId("accuracy-house-in-book-801");
    const predBadge = screen.getByTestId("accuracy-pred-in-book-201");
    expect(houseBadge).toHaveTextContent("In Book");
    expect(houseBadge).toHaveAttribute("data-ticker", "0700.HK");
    expect(predBadge).toHaveTextContent("In Book");
    expect(predBadge).toHaveAttribute("data-ticker", "0700.HK");
    expect(screen.queryByTestId("accuracy-house-in-book-802")).toBeNull();
    expect(screen.queryByTestId("accuracy-pred-in-book-202")).toBeNull();

    // Activating My Book filters both HKEX sections strictly to 0700.HK
    fireEvent.click(myBookBtn);
    expect(screen.getByTestId("accuracy-house-row-801")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-house-row-802")).toBeNull();
    expect(screen.getByTestId("accuracy-prediction-card-201")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-202")).toBeNull();
  });

  it("toggles My Book with brushed-gold active contrast, plays tick audio, filters both House Calls and Predictions, and composes cleanly with Hits / Misses / Pending", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "AMD", shares: 25, avgCost: 132.0 });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-701");
    await screen.findByTestId("accuracy-prediction-card-101");
    const myBookBtn = screen.getByTestId("accuracy-my-book-filter-btn");
    fireEvent.click(myBookBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(myBookBtn).toHaveAttribute("data-active", "true");
    expect(myBookBtn.className).toContain("border-[var(--al-gold)]");
    expect(myBookBtn.className).toContain("bg-[#fef9eb]");
    expect(myBookBtn.className).toContain("text-[#7c5a00]");
    expect(myBookBtn.className).toContain("dark:bg-[#241d0c]");
    expect(myBookBtn.className).toContain("dark:text-[#f5d57a]");

    // Strictly filtered to held tickers (NVDA & AMD) in both sections
    expect(screen.getByTestId("accuracy-house-row-701")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-house-row-704")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-house-row-702")).toBeNull();
    expect(screen.getByTestId("accuracy-prediction-card-101")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-103")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-102")).toBeNull();
    expect(screen.queryByTestId("accuracy-prediction-card-104")).toBeNull();

    // Outcome chip counts update to My Book scope
    expect(screen.getByTestId("accuracy-filter-all")).toHaveTextContent("All (2)");
    expect(screen.getByTestId("accuracy-filter-hit")).toHaveTextContent("Hits (1)");
    expect(screen.getByTestId("accuracy-filter-miss")).toHaveTextContent("Misses (1)");
    expect(screen.getByTestId("accuracy-filter-pending")).toHaveTextContent("Pending (0)");

    // Compose with Hits -> only NVDA in both sections
    fireEvent.click(screen.getByTestId("accuracy-filter-hit"));
    expect(screen.getByTestId("accuracy-house-row-701")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-house-row-704")).toBeNull();
    expect(screen.getByTestId("accuracy-prediction-card-101")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-103")).toBeNull();

    // Compose with Misses -> only AMD in both sections
    fireEvent.click(screen.getByTestId("accuracy-filter-miss"));
    expect(screen.queryByTestId("accuracy-house-row-701")).toBeNull();
    expect(screen.getByTestId("accuracy-house-row-704")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-101")).toBeNull();
    expect(screen.getByTestId("accuracy-prediction-card-103")).toBeInTheDocument();

    // Compose with Pending -> calm empty states, My Book pill remains visible & active
    fireEvent.click(screen.getByTestId("accuracy-filter-pending"));
    expect(screen.getByTestId("accuracy-house-outcome-empty")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-outcome-empty")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-my-book-filter-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Clicking Show All resets both Outcome and My Book filters
    fireEvent.click(screen.getByTestId("accuracy-filter-reset-btn"));
    expect(screen.getByTestId("accuracy-my-book-filter-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("accuracy-house-row-702")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-102")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-prediction-card-104")).toBeInTheDocument();
  });

  it("syncs Copy Audit (.md) and print masthead with Scope: My Book Only and exports only owned rows when My Book filter is active", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "AMD", shares: 25, avgCost: 132.0 });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-701");
    await screen.findByTestId("accuracy-prediction-card-101");
    const myBookBtn = screen.getByTestId("accuracy-my-book-filter-btn");
    fireEvent.click(myBookBtn);

    // Print masthead displays My Book Only scope
    expect(screen.getByTestId("accuracy-print-my-book-scope")).toHaveTextContent(
      "Scope: My Book Only",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const filteredMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(filteredMd).toContain("Scope: My Book Only");
    expect(filteredMd).toContain("| NVDA | BUY | 4/5 | +6.0% | Hit |");
    expect(filteredMd).toContain("| AMD | SELL | 3/5 | +5.0% | Miss |");
    expect(filteredMd).toContain("| NVDA | BULLISH |");
    expect(filteredMd).toContain("| AMD | BEARISH |");
    expect(filteredMd).not.toContain("| MSFT |");
    expect(filteredMd).not.toContain("| TSM |");
    expect(filteredMd).not.toContain("| AVGO |");

    // Toggle My Book OFF -> full audit restored without Scope: My Book Only
    fireEvent.click(myBookBtn);
    expect(screen.queryByTestId("accuracy-print-my-book-scope")).toBeNull();
    copySpy.mockClear();

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const fullMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(fullMd).not.toContain("My Book Only");
    expect(fullMd).toContain("| MSFT |");
    expect(fullMd).toContain("| TSM |");
    expect(fullMd).toContain("| AVGO |");
  });

  it("supports My Book filtering and My Book Only audit Markdown export in House-Calls-only fallback mode when no sector reports exist", async () => {
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 25,
    });
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    const filterBar = await screen.findByTestId("accuracy-outcome-filter-bar");
    const myBookBtn = within(filterBar).getByTestId(
      "accuracy-my-book-filter-btn",
    );
    expect(myBookBtn).toHaveTextContent("My Book (1)");

    fireEvent.click(myBookBtn);
    expect(screen.getByTestId("accuracy-house-row-701")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-house-row-702")).toBeNull();
    expect(screen.queryByTestId("accuracy-house-row-704")).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("Scope: My Book Only");
    expect(md).toContain("| NVDA | BUY | 4/5 | +6.0% | Hit |");
    expect(md).not.toContain("| MSFT |");
    expect(md).not.toContain("| AMD |");
  });

  it("enforces strict default-only Next.js 16 export, zero .al-glass, reactive portfolio teardown, and mobile overflow-safe classes on My Book controls", async () => {
    const pageModule = await import("@/app/accuracy/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    const pagePath = path.resolve(__dirname, "../app/accuracy/page.tsx");
    const source = fs.readFileSync(pagePath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bal-chip-btn\b/);
    expect(source).not.toMatch(/✓\s/);
    expect(source).toContain("usePortfolioState");

    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });

    const { container } = renderAccuracyPage();
    await screen.findByTestId("accuracy-house-row-701");
    await screen.findByTestId("accuracy-prediction-card-101");
    const myBookBtn = screen.getByTestId("accuracy-my-book-filter-btn");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(myBookBtn.className).toContain("max-w-full");
    expect(myBookBtn.className).toContain("shrink-0");
    expect(myBookBtn.className).toContain("whitespace-nowrap");

    // Activating My Book and clearing portfolio reactively hides the pill and restores all rows cleanly
    fireEvent.click(myBookBtn);
    expect(screen.queryByTestId("accuracy-prediction-card-102")).toBeNull();

    act(() => {
      clearPortfolioState();
    });
    expect(screen.queryByTestId("accuracy-my-book-filter-btn")).toBeNull();
    expect(screen.getByTestId("accuracy-prediction-card-102")).toBeInTheDocument();
  });
});

describe("Cycle 134 Track 134A: /accuracy Pinned (N) Stalking Audit Filter, Badges & Audit Markdown Sync", () => {
  const SAMPLE_US_HOUSE_CALLS: ChiefVerdictAccuracy = {
    total: 3,
    checked: 2,
    correct: 1,
    hit_rate: 0.5,
    buy_calls: 2,
    sell_calls: 1,
    hold_calls: 0,
    recent: [
      {
        id: 901,
        ticker: "NVDA",
        run_id: "run-901",
        action: "BUY",
        conviction: 4,
        deciding_reason: "AI rack demand outpacing supply",
        summary: "Bullish desk verdict",
        agreement: "3/4 analysts bullish",
        dissent: "Multiple stretch",
        risk_assessment: "Moderate",
        analyst_count: 4,
        price_at_verdict: 196.4,
        price_1w_later: 208.2,
        actual_change_1w: 6.0,
        checked_at: "2026-12-25T10:00:00Z",
        verdict_correct: true,
        created_at: "2026-12-18T10:00:00Z",
      },
      {
        id: 902,
        ticker: "MSFT",
        run_id: "run-902",
        action: "SELL",
        conviction: 3,
        deciding_reason: "Near-term Azure capex overhang",
        summary: "Bearish desk verdict",
        agreement: "Split desk",
        dissent: "Enterprise seats sticky",
        risk_assessment: "Low",
        analyst_count: 4,
        price_at_verdict: 438.0,
        price_1w_later: 447.2,
        actual_change_1w: 2.1,
        checked_at: "2026-12-24T10:00:00Z",
        verdict_correct: false,
        created_at: "2026-12-17T10:00:00Z",
      },
      {
        id: 903,
        ticker: "AMD",
        run_id: "run-903",
        action: "SELL",
        conviction: 3,
        deciding_reason: "Client CPU inventory reset",
        summary: "Cautious verdict",
        agreement: "3/4 analysts bearish",
        dissent: "MI350 ramp",
        risk_assessment: "Moderate",
        analyst_count: 4,
        price_at_verdict: 140.0,
        price_1w_later: 147.0,
        actual_change_1w: 5.0,
        checked_at: "2026-12-24T10:00:00Z",
        verdict_correct: false,
        created_at: "2026-12-17T10:00:00Z",
      },
    ],
  };

  const SAMPLE_HK_HOUSE_CALLS: ChiefVerdictAccuracy = {
    total: 2,
    checked: 1,
    correct: 1,
    hit_rate: 1.0,
    buy_calls: 2,
    sell_calls: 0,
    hold_calls: 0,
    recent: [
      {
        id: 951,
        ticker: "0700.HK",
        run_id: "run-951",
        action: "BUY",
        conviction: 5,
        deciding_reason: "Video Accounts ad load expansion",
        summary: "High-conviction HKEX call",
        agreement: "4/4 analysts bullish",
        dissent: "None",
        risk_assessment: "Low",
        analyst_count: 4,
        price_at_verdict: 520.0,
        price_1w_later: 548.6,
        actual_change_1w: 5.5,
        checked_at: "2026-12-25T10:00:00Z",
        verdict_correct: true,
        created_at: "2026-12-18T10:00:00Z",
      },
      {
        id: 952,
        ticker: "3690.HK",
        run_id: "run-952",
        action: "BUY",
        conviction: 3,
        deciding_reason: "Local delivery unit economics improving",
        summary: "Pending HKEX call",
        agreement: "3/4 analysts bullish",
        dissent: "Competition",
        risk_assessment: "Moderate",
        analyst_count: 4,
        price_at_verdict: 165.0,
        price_1w_later: null,
        actual_change_1w: null,
        checked_at: null,
        verdict_correct: null,
        created_at: "2026-12-22T10:00:00Z",
      },
    ],
  };

  it("hides accuracy-pinned-filter-btn and accuracy-pinned-badge when 0 pinned tickers match tracked calls or predictions", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-901");
    await screen.findByTestId("accuracy-prediction-card-101");
    expect(screen.queryByTestId("accuracy-pinned-filter-btn")).toBeNull();
    expect(screen.queryByTestId("accuracy-pinned-badge")).toBeNull();

    // Pinning an unrelated ticker (AAPL) keeps Pinned filter & badges hidden
    act(() => {
      togglePinnedTicker("AAPL");
    });
    expect(screen.queryByTestId("accuracy-pinned-filter-btn")).toBeNull();
    expect(screen.queryByTestId("accuracy-pinned-badge")).toBeNull();
  });

  it("surfaces Pinned (N) with exact count across House Calls & Predictions, renders brushed-gold accuracy-pinned-badge on pinned rows, and applies solid non-glass styling", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    togglePinnedTicker("NVDA");
    togglePinnedTicker("AMD");

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-901");
    await screen.findByTestId("accuracy-prediction-card-101");

    const pinnedBtn = screen.getByTestId("accuracy-pinned-filter-btn");
    // 2 matching House Calls (NVDA 901, AMD 903) + 2 matching Predictions (NVDA 101, AMD 103) = 4
    expect(pinnedBtn).toHaveTextContent("Pinned (4)");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinnedBtn).toHaveAttribute("data-active", "false");
    expect(pinnedBtn.className).toContain("al-print-hide");
    expect(pinnedBtn.className).toContain("print:hidden");
    expect(pinnedBtn.className).toContain("whitespace-nowrap");
    expect(pinnedBtn.className).toContain("bg-slate-50");
    expect(pinnedBtn.className).toContain("dark:bg-[#1e293b]");
    expect(pinnedBtn.className).not.toContain("al-glass");
    expect(pinnedBtn.className).not.toContain("backdrop-blur");

    const starSvg = pinnedBtn.querySelector("svg");
    expect(starSvg).not.toBeNull();
    expect(starSvg?.getAttribute("class") ?? "").not.toContain("fill-current");

    // Brushed-gold accuracy-pinned-badge on pinned HouseCallRows & PredictionCards only
    const allBadges = screen.getAllByTestId("accuracy-pinned-badge");
    expect(allBadges).toHaveLength(4);

    const houseNvdaBadge = within(
      screen.getByTestId("accuracy-house-row-901"),
    ).getByTestId("accuracy-pinned-badge");
    const houseAmdBadge = within(
      screen.getByTestId("accuracy-house-row-903"),
    ).getByTestId("accuracy-pinned-badge");
    expect(houseNvdaBadge).toHaveTextContent("Pinned");
    expect(houseAmdBadge).toHaveTextContent("Pinned");
    expect(houseNvdaBadge.className).toContain("border-[var(--al-gold)]");
    expect(houseNvdaBadge.className).toContain("bg-[#fef9eb]");
    expect(houseNvdaBadge.className).toContain("text-[#7c5a00]");
    expect(houseNvdaBadge.className).toContain("dark:bg-[#241d0c]");
    expect(houseNvdaBadge.className).toContain("dark:text-[#f5d57a]");
    expect(
      within(screen.getByTestId("accuracy-house-row-902")).queryByTestId(
        "accuracy-pinned-badge",
      ),
    ).toBeNull();

    const predNvdaBadge = within(
      screen.getByTestId("accuracy-prediction-card-101"),
    ).getByTestId("accuracy-pinned-badge");
    const predAmdBadge = within(
      screen.getByTestId("accuracy-prediction-card-103"),
    ).getByTestId("accuracy-pinned-badge");
    expect(predNvdaBadge).toHaveTextContent("Pinned");
    expect(predAmdBadge).toHaveTextContent("Pinned");
    expect(
      within(screen.getByTestId("accuracy-prediction-card-102")).queryByTestId(
        "accuracy-pinned-badge",
      ),
    ).toBeNull();
    expect(
      within(screen.getByTestId("accuracy-prediction-card-104")).queryByTestId(
        "accuracy-pinned-badge",
      ),
    ).toBeNull();
  });

  it("normalizes HKEX .HK pinned tickers (700.hk -> 0700.HK) across House Calls and Sector Report Predictions", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    setupDefaultMocks(HK_REPORT_DETAIL);
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_HK_HOUSE_CALLS,
    );
    togglePinnedTicker("700.hk");

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-951");
    await screen.findByTestId("accuracy-prediction-card-201");

    const pinnedBtn = screen.getByTestId("accuracy-pinned-filter-btn");
    expect(pinnedBtn).toHaveTextContent("Pinned (2)");

    const houseBadge = within(
      screen.getByTestId("accuracy-house-row-951"),
    ).getByTestId("accuracy-pinned-badge");
    const predBadge = within(
      screen.getByTestId("accuracy-prediction-card-201"),
    ).getByTestId("accuracy-pinned-badge");
    expect(houseBadge).toHaveAttribute("data-ticker", "0700.HK");
    expect(predBadge).toHaveAttribute("data-ticker", "0700.HK");
    expect(
      within(screen.getByTestId("accuracy-house-row-952")).queryByTestId(
        "accuracy-pinned-badge",
      ),
    ).toBeNull();
    expect(
      within(screen.getByTestId("accuracy-prediction-card-202")).queryByTestId(
        "accuracy-pinned-badge",
      ),
    ).toBeNull();

    // Activating Pinned filters both HKEX sections strictly to 0700.HK
    fireEvent.click(pinnedBtn);
    expect(screen.getByTestId("accuracy-house-row-951")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-house-row-952")).toBeNull();
    expect(
      screen.getByTestId("accuracy-prediction-card-201"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-202")).toBeNull();
  });

  it("toggles Pinned (N) with brushed-gold active state, plays tick sound, filters House Calls & Predictions, and composes cleanly with Hits / Misses / Pending", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    togglePinnedTicker("NVDA");
    togglePinnedTicker("AMD");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-901");
    await screen.findByTestId("accuracy-prediction-card-101");

    const pinnedBtn = screen.getByTestId("accuracy-pinned-filter-btn");
    fireEvent.click(pinnedBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinnedBtn).toHaveAttribute("data-active", "true");
    expect(pinnedBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinnedBtn.className).toContain("bg-[#fef9eb]");
    expect(pinnedBtn.className).toContain("text-[#7c5a00]");
    expect(pinnedBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinnedBtn.className).toContain("dark:text-[#f5d57a]");
    expect(pinnedBtn.querySelector("svg")?.getAttribute("class") ?? "").toContain(
      "fill-current",
    );

    // Both House Calls and Predictions narrow to NVDA & AMD
    expect(screen.getByTestId("accuracy-house-row-901")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-house-row-903")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-house-row-902")).toBeNull();
    expect(
      screen.getByTestId("accuracy-prediction-card-101"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("accuracy-prediction-card-103"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-102")).toBeNull();
    expect(screen.queryByTestId("accuracy-prediction-card-104")).toBeNull();

    // Outcome chip counts reflect Pinned scope
    expect(screen.getByTestId("accuracy-filter-all")).toHaveTextContent(
      "All (2)",
    );
    expect(screen.getByTestId("accuracy-filter-hit")).toHaveTextContent(
      "Hits (1)",
    );
    expect(screen.getByTestId("accuracy-filter-miss")).toHaveTextContent(
      "Misses (1)",
    );
    expect(screen.getByTestId("accuracy-filter-pending")).toHaveTextContent(
      "Pending (0)",
    );

    // Compose Pinned + Hits -> NVDA only
    fireEvent.click(screen.getByTestId("accuracy-filter-hit"));
    expect(screen.getByTestId("accuracy-house-row-901")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-house-row-903")).toBeNull();
    expect(
      screen.getByTestId("accuracy-prediction-card-101"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-103")).toBeNull();

    // Compose Pinned + Misses -> AMD only
    fireEvent.click(screen.getByTestId("accuracy-filter-miss"));
    expect(screen.queryByTestId("accuracy-house-row-901")).toBeNull();
    expect(screen.getByTestId("accuracy-house-row-903")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-101")).toBeNull();
    expect(
      screen.getByTestId("accuracy-prediction-card-103"),
    ).toBeInTheDocument();

    // Compose Pinned + Pending -> calm empty states with Pinned pill preserved
    fireEvent.click(screen.getByTestId("accuracy-filter-pending"));
    expect(
      screen.getByTestId("accuracy-house-outcome-empty"),
    ).toHaveTextContent(/No pending house calls for Pinned/i);
    expect(screen.getByTestId("accuracy-outcome-empty")).toHaveTextContent(
      /No pending predictions for Pinned/i,
    );
    expect(screen.getByTestId("accuracy-pinned-filter-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("composes Pinned (N) with My Book (N) via intersection and clears both cleanly on Show All reset", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    // Held: NVDA & TSM; Pinned: NVDA & AMD -> intersection is NVDA only
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 140 });
    upsertPortfolioHolding({ ticker: "TSM", shares: 20, avgCost: 195 });
    togglePinnedTicker("NVDA");
    togglePinnedTicker("AMD");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-901");
    await screen.findByTestId("accuracy-prediction-card-101");

    const myBookBtn = screen.getByTestId("accuracy-my-book-filter-btn");
    const pinnedBtn = screen.getByTestId("accuracy-pinned-filter-btn");

    fireEvent.click(myBookBtn);
    fireEvent.click(pinnedBtn);

    // Intersection leaves strictly NVDA in both House Calls & Report Predictions
    expect(screen.getByTestId("accuracy-house-row-901")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-house-row-902")).toBeNull();
    expect(screen.queryByTestId("accuracy-house-row-903")).toBeNull();
    expect(
      screen.getByTestId("accuracy-prediction-card-101"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-prediction-card-102")).toBeNull();
    expect(screen.queryByTestId("accuracy-prediction-card-103")).toBeNull();
    expect(screen.queryByTestId("accuracy-prediction-card-104")).toBeNull();

    // Narrow further to Misses -> empty intersection state
    fireEvent.click(screen.getByTestId("accuracy-filter-miss"));
    expect(screen.getByTestId("accuracy-outcome-empty")).toHaveTextContent(
      /No missed predictions for My Book & Pinned/i,
    );

    // Show All reset clears Outcome, My Book, and Pinned together with tick sound
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("accuracy-filter-reset-btn"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(myBookBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("accuracy-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("accuracy-house-row-902")).toBeInTheDocument();
    expect(
      screen.getByTestId("accuracy-prediction-card-102"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("accuracy-prediction-card-104"),
    ).toBeInTheDocument();
  });

  it("auto-clears effectivePinnedOnly without useEffect setState when pins are cleared or market switches", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockImplementation((market) =>
      Promise.resolve(
        market === "hk" ? SAMPLE_HK_HOUSE_CALLS : SAMPLE_US_HOUSE_CALLS,
      ),
    );
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [
        {
          id: US_REPORT_DETAIL.id,
          sector_id: US_REPORT_DETAIL.sector_id,
          sector_name: US_REPORT_DETAIL.sector_name,
          created_at: US_REPORT_DETAIL.created_at,
          status: US_REPORT_DETAIL.status,
          confidence_score: US_REPORT_DETAIL.confidence_score,
          validation_status: US_REPORT_DETAIL.validation_status,
          news_used: US_REPORT_DETAIL.news_used,
        },
        {
          id: HK_REPORT_DETAIL.id,
          sector_id: HK_REPORT_DETAIL.sector_id,
          sector_name: HK_REPORT_DETAIL.sector_name,
          created_at: HK_REPORT_DETAIL.created_at,
          status: HK_REPORT_DETAIL.status,
          confidence_score: HK_REPORT_DETAIL.confidence_score,
          validation_status: HK_REPORT_DETAIL.validation_status,
          news_used: HK_REPORT_DETAIL.news_used,
        },
      ],
      total: 2,
      page: 1,
      page_size: 25,
    });
    vi.mocked(api.fetchReport).mockImplementation((id) =>
      Promise.resolve(
        id === HK_REPORT_DETAIL.id ? HK_REPORT_DETAIL : US_REPORT_DETAIL,
      ),
    );

    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");

    function MarketSwitchHarness() {
      const { setMarket } = useMarket();
      return (
        <>
          <button
            type="button"
            data-testid="test-switch-hk"
            onClick={() => setMarket("hk")}
          >
            Switch HK
          </button>
          <AccuracyPage />
        </>
      );
    }

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <MarketSwitchHarness />
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findByTestId("accuracy-prediction-card-101");
    const pinnedBtn = screen.getByTestId("accuracy-pinned-filter-btn");
    fireEvent.click(pinnedBtn);
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("accuracy-prediction-card-102")).toBeNull();

    // Market switch to HK auto-clears active Pinned filter even though 0700.HK is pinned
    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await screen.findByTestId("accuracy-prediction-card-201");
    const hkPinnedBtn = screen.getByTestId("accuracy-pinned-filter-btn");
    expect(hkPinnedBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("accuracy-prediction-card-202"),
    ).toBeInTheDocument();

    // Activate Pinned in HK, then clearPinnedTickers() -> auto-clears & restores all rows
    fireEvent.click(hkPinnedBtn);
    expect(screen.queryByTestId("accuracy-prediction-card-202")).toBeNull();

    act(() => {
      clearPinnedTickers();
    });
    expect(screen.queryByTestId("accuracy-pinned-filter-btn")).toBeNull();
    expect(screen.queryByTestId("accuracy-pinned-badge")).toBeNull();
    expect(
      screen.getByTestId("accuracy-prediction-card-202"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-house-row-952")).toBeInTheDocument();
  });

  it("syncs Copy Audit Markdown and print masthead with Scope: Pinned Only and exports strictly matching pinned rows", async () => {
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    togglePinnedTicker("NVDA");
    togglePinnedTicker("AMD");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    await screen.findByTestId("accuracy-house-row-901");
    await screen.findByTestId("accuracy-prediction-card-101");

    const pinnedBtn = screen.getByTestId("accuracy-pinned-filter-btn");
    fireEvent.click(pinnedBtn);

    expect(screen.getByTestId("accuracy-print-pinned-scope")).toHaveTextContent(
      "Scope: Pinned Only",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("**Scope: Pinned Only**");
    expect(md).toContain("Scope: Pinned Only · 2 shown");
    expect(md).toContain("| NVDA | BUY | 4/5 | +6.0% | Hit |");
    expect(md).toContain("| AMD | SELL | 3/5 | +5.0% | Miss |");
    expect(md).toContain("| NVDA | BULLISH |");
    expect(md).toContain("| AMD | BEARISH |");
    expect(md).not.toContain("| MSFT |");
    expect(md).not.toContain("| TSM |");
    expect(md).not.toContain("| AVGO |");

    // Toggle OFF -> full audit restored without Pinned Only scope
    fireEvent.click(pinnedBtn);
    expect(screen.queryByTestId("accuracy-print-pinned-scope")).toBeNull();
    copySpy.mockClear();

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const fullMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(fullMd).not.toContain("Pinned Only");
    expect(fullMd).toContain("| MSFT |");
    expect(fullMd).toContain("| TSM |");
    expect(fullMd).toContain("| AVGO |");
  });

  it("supports Pinned (N) filtering and Pinned Only audit Markdown export in House-Calls-only fallback mode", async () => {
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 25,
    });
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    togglePinnedTicker("NVDA");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    const filterBar = await screen.findByTestId("accuracy-outcome-filter-bar");
    const pinnedBtn = within(filterBar).getByTestId(
      "accuracy-pinned-filter-btn",
    );
    expect(pinnedBtn).toHaveTextContent("Pinned (1)");

    fireEvent.click(pinnedBtn);
    expect(screen.getByTestId("accuracy-house-row-901")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-house-row-902")).toBeNull();
    expect(screen.queryByTestId("accuracy-house-row-903")).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("Scope: Pinned Only");
    expect(md).toContain("| NVDA | BUY | 4/5 | +6.0% | Hit |");
    expect(md).not.toContain("| MSFT |");
    expect(md).not.toContain("| AMD |");
  });

  it("enforces strict export default ONLY, zero .al-glass, zero backdrop-blur, print:hidden, and mobile overflow-safe classes on Pinned controls", async () => {
    const pageModule = await import("@/app/accuracy/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    const pagePath = path.resolve(__dirname, "../app/accuracy/page.tsx");
    const source = fs.readFileSync(pagePath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toMatch(/\bal-chip-btn\b/);
    expect(source).not.toMatch(/✓\s/);
    expect(source).toContain("usePinnedTickers");
    expect(source).toContain("effectivePinnedOnly");

    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
      SAMPLE_US_HOUSE_CALLS,
    );
    togglePinnedTicker("NVDA");

    const { container } = renderAccuracyPage();
    await screen.findByTestId("accuracy-house-row-901");
    await screen.findByTestId("accuracy-prediction-card-101");

    expect(container.querySelector(".al-glass")).toBeNull();

    const filterBar = screen.getByTestId("accuracy-outcome-filter-bar");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");
    expect(filterBar.className).toContain("flex-wrap");
    expect(filterBar.className).toContain("print:hidden");

    const pinnedBtn = screen.getByTestId("accuracy-pinned-filter-btn");
    expect(pinnedBtn.className).toContain("al-print-hide");
    expect(pinnedBtn.className).toContain("print:hidden");
    expect(pinnedBtn.className).toContain("max-w-full");
    expect(pinnedBtn.className).toContain("shrink-0");
    expect(pinnedBtn.className).toContain("whitespace-nowrap");
  });
});
