/**
 * Cycle 194 — Track 194C (220th Vitest Suite):
 * Radical Conciseness & Progressive-Disclosure Overhaul of `/performance`:
 * - Concise header & KPI copy diet (US SPY / HKEX ^HSI, 5d / 3m / 1y / all)
 * - Calls table smart pagination (`DEFAULT_VISIBLE_CALLS = 10`) with brushed-gold
 *   footer bar (`perf-calls-pagination-bar`), 1-click toggle (`perf-calls-toggle-all`),
 *   natural reset on filter change (zero useEffect setState), and full-dataset exports
 * - Expandable "Deep Analytics & Simulator" drawer (`perf-deep-analytics-section` /
 *   `perf-deep-analytics-toggle`) collapsed by default with 100% interactive fidelity
 * - Strict Next.js 16 default-only export, zero .al-glass / backdrop-blur, mobile-safe
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  PerformanceBreakdown,
  PerformanceCall,
  PerformanceReport,
} from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";

vi.mock("next/navigation", () => ({
  usePathname: () => "/performance",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchPerformance: vi.fn(),
    resolveOutcomes: vi.fn(),
  };
});

import { fetchPerformance } from "@/lib/api";
import PerformancePage from "@/app/performance/page";

const mockedFetchPerformance = vi.mocked(fetchPerformance);

type ReportWithHorizon = PerformanceReport & {
  by_horizon?: PerformanceBreakdown[];
};

const TICKERS_US = ["NVDA", "MSFT", "LLY", "AAPL", "AVGO"] as const;
const AGENTS = [
  "Supply Chain Analyst",
  "Momentum Analyst",
  "Value Analyst",
  "Risk Analyst",
] as const;

function makeManyCalls(
  count: number,
  market: "us" | "hk" = "us",
): PerformanceCall[] {
  const tickers =
    market === "hk"
      ? ["0700.HK", "9988.HK", "1299.HK", "0005.HK", "3690.HK"]
      : TICKERS_US;
  return Array.from({ length: count }, (_, idx) => {
    const isHit = idx % 4 !== 3;
    const ticker = tickers[idx % tickers.length];
    const isHouse = idx % 5 === 0;
    const day = String((idx % 28) + 1).padStart(2, "0");
    return {
      id: 1000 + idx,
      source: isHouse ? "house" : "analyst",
      ticker,
      agent_name: isHouse ? null : AGENTS[idx % AGENTS.length],
      direction: isHouse ? "BUY" : "BULLISH",
      conviction: 4,
      change_pct: isHit ? 4.2 : -1.8,
      excess_return_pct: isHit ? 2.4 : -2.6,
      correct: isHit,
      created_at: `2026-11-${day}`,
      signal_card_id: isHouse ? null : 5000 + idx,
      verdict_id: isHouse ? 9000 + idx : null,
      market,
    };
  });
}

function makeReport(
  calls: PerformanceCall[],
  market: "us" | "hk" = "us",
  overrides: Partial<ReportWithHorizon> = {},
): ReportWithHorizon {
  const scored = calls.filter((c) => c.correct != null);
  const correct = calls.filter((c) => c.correct === true);
  const hitRate = scored.length > 0 ? correct.length / scored.length : null;

  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: scored.length >= 30,
    counts: {
      calls: calls.length,
      scored: scored.length,
      pending: calls.filter((c) => c.correct == null).length,
      correct: correct.length,
      directional_scored: scored.length,
      directional_correct: correct.length,
      neutral_scored: 0,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: hitRate,
    directional_hit_rate: hitRate,
    directional_wilson_low: 0.62,
    directional_wilson_high: 0.85,
    coverage_rate: 0.92,
    wilson_low: 0.62,
    wilson_high: 0.85,
    p_value_vs_coin: 0.008,
    significant: scored.length >= 30,
    avg_followed_return_pct: 2.7,
    median_followed_return_pct: 2.4,
    avg_excess_followed_pct: 1.5,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.55,
      momentum: 0.52,
      benchmark_avg_pct: 1.2,
    },
    brier_score: 0.17,
    information_coefficient: 0.34,
    calibration: [
      { bucket: "0.4-0.7", n: 20, avg_predicted: 0.58, actual_up_rate: 0.65 },
      { bucket: "0.7-1.0", n: 55, avg_predicted: 0.82, actual_up_rate: 0.8 },
    ],
    by_agent: [
      { key: "Supply Chain Analyst", n: 20, correct: 16, hit_rate: 0.8 },
      { key: "Momentum Analyst", n: 18, correct: 13, hit_rate: 13 / 18 },
    ],
    by_source: [
      { key: "analyst", n: 60, correct: 45, hit_rate: 0.75 },
      { key: "house", n: 15, correct: 12, hit_rate: 0.8 },
    ],
    by_market: [
      { key: market, n: scored.length, correct: correct.length, hit_rate: hitRate },
    ],
    by_horizon: [
      { key: "5d", n: scored.length, correct: correct.length, hit_rate: hitRate },
    ],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-11-15", equity: 1.048 },
      { date: "2026-11-28", equity: 1.112 },
    ],
    max_drawdown_pct: 1.8,
    sharpe: 1.84,
    turnover: scored.length,
    cost_per_correct_usd: 0.015,
    estimated_cost_usd: 0.42,
    alerts: [],
    latest: {},
    calls,
    ...overrides,
  };
}

function renderPerformancePage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <PerformancePage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === "function") {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsText(blob);
  });
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  window.history.replaceState({}, "", "/performance");
  mockedFetchPerformance.mockReset();
  mockedFetchPerformance.mockResolvedValue(makeReport(makeManyCalls(75), "us"));
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  window.history.replaceState({}, "", "/performance");
  vi.restoreAllMocks();
});

describe("Cycle 194 Track 194C: /performance Concise View, Pagination & Progressive Disclosure", () => {
  it("1. enforces strict Next.js 16 default-only route export and zero .al-glass / backdrop-blur in source", async () => {
    const pageModule = await import("@/app/performance/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/performance/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m,
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
  });

  it("2. renders crisp 5-6 word market- and horizon-specific header subtitles in US and HKEX modes", async () => {
    const { unmount } = renderPerformancePage();

    const subtitle = await screen.findByTestId("perf-header-subtitle");
    expect(subtitle).toHaveTextContent("Scored calls vs SPY (S&P 500).");
    expect(subtitle.textContent!.trim().split(/\s+/).length).toBeLessThanOrEqual(8);

    const horizonGroup = screen.getByRole("group", { name: "Filter by horizon" });
    fireEvent.click(within(horizonGroup).getByRole("button", { name: "Short · 5d" }));
    expect(subtitle).toHaveTextContent("5-day scored calls vs SPY.");

    fireEvent.click(within(horizonGroup).getByRole("button", { name: "Medium · 3m" }));
    expect(subtitle).toHaveTextContent("3-month scored calls vs SPY.");

    fireEvent.click(within(horizonGroup).getByRole("button", { name: "Long · 1y" }));
    expect(subtitle).toHaveTextContent("1-year scored calls vs SPY.");

    unmount();

    // HKEX mode
    window.localStorage.setItem("marketpulse-market", "hk");
    mockedFetchPerformance.mockResolvedValue(makeReport(makeManyCalls(12, "hk"), "hk"));
    renderPerformancePage();

    const hkSubtitle = await screen.findByTestId("perf-header-subtitle");
    expect(hkSubtitle).toHaveTextContent("Scored calls vs ^HSI (Hang Seng).");
    fireEvent.click(
      within(screen.getByRole("group", { name: "Filter by horizon" })).getByRole(
        "button",
        { name: "Short · 5d" },
      ),
    );
    expect(hkSubtitle).toHaveTextContent("5-day scored calls vs ^HSI.");
  });

  it("3. surfaces Core Proof immediately above the fold (6 KPI tiles, EquityCurveChart, OutcomeStreakRibbon, Calls)", async () => {
    renderPerformancePage();

    const kpiTiles = await screen.findAllByTestId("performance-kpi-tile");
    expect(kpiTiles).toHaveLength(6);
    expect(screen.getByText("Avg per call")).toBeInTheDocument();
    expect(screen.getByText("vs SPY")).toBeInTheDocument();

    expect(screen.getByTestId("equity-curve-chart")).toBeInTheDocument();
    expect(screen.getByTestId("outcome-streak-ribbon")).toBeInTheDocument();
    expect(screen.getByTestId("scored-calls-section")).toBeInTheDocument();
  });

  it("4. slashes initial visible word count below 480 words even with 75 scored calls loaded", async () => {
    const { container } = renderPerformancePage();

    await screen.findByTestId("scored-calls-section");
    expect(screen.getAllByTestId("perf-call-row")).toHaveLength(10);

    // Clone container without the print-only header (hidden on screen via print:block)
    const clone = container.cloneNode(true) as HTMLElement;
    clone.querySelector('[data-testid="performance-print-header"]')?.remove();
    const visibleWords = (clone.textContent ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    expect(visibleWords.length).toBeLessThan(480);
  });

  it("5. paginates Calls to DEFAULT_VISIBLE_CALLS = 10 on initial load when 75 calls exist", async () => {
    renderPerformancePage();

    const callsSection = await screen.findByTestId("scored-calls-section");
    expect(within(callsSection).getAllByTestId("perf-call-row")).toHaveLength(10);

    const paginationBar = within(callsSection).getByTestId(
      "perf-calls-pagination-bar",
    );
    expect(paginationBar).toHaveTextContent("Showing 10 of 75");

    const toggleBtn = within(paginationBar).getByTestId("perf-calls-toggle-all");
    expect(toggleBtn).toHaveTextContent("Show all 75 calls");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("6. toggles Show all 75 calls <-> Show top 10 with exact row counts, aria-expanded, and playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    const callsSection = await screen.findByTestId("scored-calls-section");
    const toggleBtn = within(callsSection).getByTestId("perf-calls-toggle-all");

    // Expand to all 75
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(within(callsSection).getAllByTestId("perf-call-row")).toHaveLength(75);
    expect(within(callsSection).getByTestId("perf-calls-pagination-bar")).toHaveTextContent(
      "Showing 75 of 75",
    );
    expect(toggleBtn).toHaveTextContent("Show top 10");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");

    // Collapse back to top 10
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(within(callsSection).getAllByTestId("perf-call-row")).toHaveLength(10);
    expect(within(callsSection).getByTestId("perf-calls-pagination-bar")).toHaveTextContent(
      "Showing 10 of 75",
    );
    expect(toggleBtn).toHaveTextContent("Show all 75 calls");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("7. hides pagination bar at <=10 calls and renders it cleanly starting at 11 calls", async () => {
    // 10 calls -> no pagination bar
    mockedFetchPerformance.mockResolvedValueOnce(makeReport(makeManyCalls(10), "us"));
    const first = renderPerformancePage();
    const sec10 = await screen.findByTestId("scored-calls-section");
    expect(within(sec10).getAllByTestId("perf-call-row")).toHaveLength(10);
    expect(
      within(sec10).queryByTestId("perf-calls-pagination-bar"),
    ).not.toBeInTheDocument();
    first.unmount();

    // 0 calls -> no pagination bar
    mockedFetchPerformance.mockResolvedValueOnce(makeReport([], "us"));
    const second = renderPerformancePage();
    const sec0 = await screen.findByTestId("scored-calls-section");
    expect(within(sec0).queryAllByTestId("perf-call-row")).toHaveLength(0);
    expect(
      within(sec0).queryByTestId("perf-calls-pagination-bar"),
    ).not.toBeInTheDocument();
    second.unmount();

    // 11 calls -> pagination bar appears with Showing 10 of 11
    mockedFetchPerformance.mockResolvedValueOnce(makeReport(makeManyCalls(11), "us"));
    renderPerformancePage();
    const sec11 = await screen.findByTestId("scored-calls-section");
    expect(within(sec11).getAllByTestId("perf-call-row")).toHaveLength(10);
    expect(within(sec11).getByTestId("perf-calls-pagination-bar")).toHaveTextContent(
      "Showing 10 of 11",
    );
    expect(within(sec11).getByTestId("perf-calls-toggle-all")).toHaveTextContent(
      "Show all 11 calls",
    );
  });

  it("8. naturally resets expanded calls pagination back to top 10 when filters change", async () => {
    const calls25 = makeManyCalls(25, "us");
    mockedFetchPerformance.mockResolvedValue(makeReport(calls25, "us"));

    renderPerformancePage();

    const callsSection = await screen.findByTestId("scored-calls-section");
    fireEvent.click(within(callsSection).getByTestId("perf-calls-toggle-all"));
    expect(within(callsSection).getAllByTestId("perf-call-row")).toHaveLength(25);

    // Changing Desk filter resets expanded state to top 10 automatically
    const deskGroup = screen.getByRole("group", { name: "Filter by desk source" });
    fireEvent.click(within(deskGroup).getByRole("button", { name: "Analyst" }));

    await waitFor(() => {
      expect(within(callsSection).getAllByTestId("perf-call-row")).toHaveLength(10);
    });
    expect(within(callsSection).getByTestId("perf-calls-toggle-all")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("9. applies brushed-gold Light/Dark solid tokens and print:hidden on perf-calls-pagination-bar", async () => {
    renderPerformancePage();

    const bar = await screen.findByTestId("perf-calls-pagination-bar");
    expect(bar.className).toContain("al-print-hide");
    expect(bar.className).toContain("print:hidden");
    expect(bar.className).toContain("border-[var(--al-gold)]");
    expect(bar.className).toContain("bg-[#fef9eb]");
    expect(bar.className).toContain("text-[#7c5a00]");
    expect(bar.className).toContain("dark:bg-[#241d0c]");
    expect(bar.className).toContain("dark:text-[#f5d57a]");
    expect(bar.className).not.toContain("al-glass");
    expect(bar.className).not.toContain("backdrop-blur");
  });

  it("10. exports ALL 75 filtered calls via Export CSV even while Calls table displays only top 10", async () => {
    let capturedBlob: Blob | null = null;
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      capturedBlob = obj as Blob;
      return "blob:mock-csv";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    renderPerformancePage();

    await screen.findByTestId("perf-calls-pagination-bar");
    expect(screen.getAllByTestId("perf-call-row")).toHaveLength(10);

    fireEvent.click(screen.getByTestId("performance-export-csv-btn"));
    expect(capturedBlob).toBeInstanceOf(Blob);

    const csvText = await readBlobText(capturedBlob!);
    const lines = csvText.trim().split(/\r?\n/);
    // 1 CSV header + all 75 resolved calls (not truncated to 10!)
    expect(lines).toHaveLength(76);
  });

  it("11. copies ALL 75 filtered calls' summary and attribution via Copy Track Record even while paginated to 10", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderPerformancePage();

    await screen.findByTestId("perf-calls-pagination-bar");
    expect(screen.getAllByTestId("perf-call-row")).toHaveLength(10);

    fireEvent.click(screen.getByTestId("performance-copy-record-btn"));

    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledTimes(1);
    });
    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("| Scored Calls | 75 |");
    expect(md).toContain("| Pending / Total | 0 pending / 75 total |");
    // Each of the 5 US tickers has 15 calls (75 / 5), proving all 75 were aggregated
    expect(md).toContain("| NVDA | 15 |");
    expect(md).toContain("| AVGO | 15 |");
  });

  it("12. exports ALL 75 resolved calls via Export Audit (.json) even while paginated to 10", async () => {
    let capturedBlob: Blob | null = null;
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      capturedBlob = obj as Blob;
      return "blob:mock-json";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    renderPerformancePage();

    await screen.findByTestId("perf-calls-pagination-bar");
    expect(screen.getAllByTestId("perf-call-row")).toHaveLength(10);

    fireEvent.click(screen.getByTestId("performance-export-audit-btn"));
    expect(capturedBlob).toBeInstanceOf(Blob);

    const parsed = JSON.parse(await readBlobText(capturedBlob!)) as {
      resolved_calls: unknown[];
      live_summary: { n_total: number; n_scored: number };
    };
    expect(parsed.resolved_calls).toHaveLength(75);
    expect(parsed.live_summary.n_total).toBe(75);
    expect(parsed.live_summary.n_scored).toBe(75);
  });

  it("13. exports all 15 My Book filtered calls via Export CSV when My Book narrows 75 calls to 15 (showing top 10)", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 140 });

    let capturedBlob: Blob | null = null;
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      capturedBlob = obj as Blob;
      return "blob:mock-csv-mybook";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    renderPerformancePage();

    const myBookBtn = await screen.findByTestId("performance-my-book-filter-btn");
    expect(myBookBtn).toHaveTextContent("My Book (15)");
    fireEvent.click(myBookBtn);

    expect(screen.getAllByTestId("perf-call-row")).toHaveLength(10);
    expect(screen.getByTestId("perf-calls-pagination-bar")).toHaveTextContent(
      "Showing 10 of 15",
    );

    fireEvent.click(screen.getByTestId("performance-export-csv-btn"));
    const lines = (await readBlobText(capturedBlob!)).trim().split(/\r?\n/);
    // 1 header + all 15 NVDA calls, excluding non-held tickers
    expect(lines).toHaveLength(16);
    expect(lines.slice(1).every((line) => line.startsWith("NVDA,"))).toBe(true);
  });

  it("14. renders Deep Analytics & Simulator drawer collapsed by default, keeping all heavy secondary sections unmounted", async () => {
    renderPerformancePage();

    const section = await screen.findByTestId("perf-deep-analytics-section");
    const toggle = within(section).getByTestId("perf-deep-analytics-toggle");

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent(
      "Deep Analytics & Simulator · Breakdowns, Calibration & Equity Sim",
    );
    expect(toggle).toHaveTextContent("Expand");
    expect(toggle.className).toContain("al-print-hide");
    expect(toggle.className).toContain("print:hidden");

    // Heavy secondary sections are unmounted until expanded
    expect(
      screen.queryByTestId("perf-deep-analytics-content"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("performance-equity-simulator"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("baseline-delta-badge")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("calibration-brier-badge"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("breakdown-by-agent")).not.toBeInTheDocument();
    expect(screen.queryByTestId("breakdown-by-source")).not.toBeInTheDocument();
    expect(screen.queryByTestId("breakdown-by-market")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-attribution-section"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("perf-benchmark-proof-details"),
    ).not.toBeInTheDocument();
  });

  it("15. expands ALL secondary analytics immediately on click with brushed-gold active state and playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    const toggle = await screen.findByTestId("perf-deep-analytics-toggle");
    fireEvent.click(toggle);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent("Hide");
    expect(toggle.className).toContain("border-[var(--al-gold)]");
    expect(toggle.className).toContain("bg-[#fef9eb]");
    expect(toggle.className).toContain("text-[#7c5a00]");
    expect(toggle.className).toContain("dark:bg-[#241d0c]");
    expect(toggle.className).toContain("dark:text-[#f5d57a]");

    // All secondary panels render inside perf-deep-analytics-content
    const content = screen.getByTestId("perf-deep-analytics-content");
    expect(
      within(content).getByTestId("performance-equity-simulator"),
    ).toBeInTheDocument();
    expect(within(content).getByTestId("baseline-delta-badge")).toBeInTheDocument();
    expect(
      within(content).getByTestId("calibration-brier-badge"),
    ).toBeInTheDocument();
    expect(within(content).getByTestId("breakdown-by-agent")).toBeInTheDocument();
    expect(within(content).getByTestId("breakdown-by-source")).toBeInTheDocument();
    expect(
      within(content).getByTestId("breakdown-by-horizon"),
    ).toBeInTheDocument();
    expect(within(content).getByTestId("breakdown-by-market")).toBeInTheDocument();
    expect(
      within(content).getByTestId("ticker-attribution-section"),
    ).toBeInTheDocument();
    expect(
      within(content).getByTestId("perf-benchmark-proof-details"),
    ).toBeInTheDocument();
  });

  it("16. collapses Deep Analytics cleanly on second click and plays playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPerformancePage();

    const toggle = await screen.findByTestId("perf-deep-analytics-toggle");
    fireEvent.click(toggle);
    expect(screen.getByTestId("perf-deep-analytics-content")).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("Expand");
    expect(
      screen.queryByTestId("perf-deep-analytics-content"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("performance-equity-simulator"),
    ).not.toBeInTheDocument();
  });

  it("17. passes ALL 75 filtered calls into PerformanceEquitySimulator even while Calls table is paginated to 10", async () => {
    renderPerformancePage();

    await screen.findByTestId("perf-calls-pagination-bar");
    expect(screen.getAllByTestId("perf-call-row")).toHaveLength(10);

    fireEvent.click(screen.getByTestId("perf-deep-analytics-toggle"));
    const sim = screen.getByTestId("performance-equity-simulator");
    expect(within(sim).getByTestId("perf-sim-sample-badge")).toHaveTextContent(
      "75 scored calls",
    );
  });

  it("18. preserves interactive Per-Ticker Attribution drill-down from Deep Analytics into paginated Calls ledger", async () => {
    renderPerformancePage();

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const nvdaRow = screen.getByTestId("ticker-attribution-row-NVDA");
    fireEvent.click(within(nvdaRow).getByRole("button"));

    // NVDA has 15 of 75 calls -> Calls ledger shows top 10 with Showing 10 of 15 & NVDA · 15 of 75 badge
    const callsSection = screen.getByTestId("scored-calls-section");
    expect(within(callsSection).getByTestId("calls-ticker-badge")).toHaveTextContent(
      "NVDA · 15 of 75",
    );
    expect(within(callsSection).getAllByTestId("perf-call-row")).toHaveLength(10);
    expect(within(callsSection).getByTestId("perf-calls-pagination-bar")).toHaveTextContent(
      "Showing 10 of 15",
    );
    expect(within(callsSection).getByTestId("perf-calls-toggle-all")).toHaveTextContent(
      "Show all 15 calls",
    );
  });

  it("19. keeps Zero-Lookahead Proof bar concise on initial load while exposing Protocol toggle and 6-tile details in Deep Analytics", async () => {
    renderPerformancePage();

    const proofBar = await screen.findByTestId("benchmark-proof-card");
    expect(proofBar).toHaveTextContent("Zero-Lookahead Proof");
    expect(proofBar).toHaveTextContent("80.0% Hit · 0/32 Leaks");
    // 6-tile detail metrics are tucked into Deep Analytics
    expect(within(proofBar).queryByText("Wilson 95% CI")).not.toBeInTheDocument();

    // Protocol button toggles concise protocol note
    const protocolBtn = within(proofBar).getByRole("button", { name: /Protocol/i });
    fireEvent.click(protocolBtn);
    expect(proofBar).toHaveTextContent("32-cell US + HKEX matrix");

    // Expanding Deep Analytics reveals the 6-tile Zero-Lookahead Benchmark Proof details
    fireEvent.click(screen.getByTestId("perf-deep-analytics-toggle"));
    const details = screen.getByTestId("perf-benchmark-proof-details");
    expect(details).toHaveTextContent("Wilson 95% CI");
    expect(details).toHaveTextContent("58.4%–91.9%");
    expect(details).toHaveTextContent("Binomial p-value");
    expect(details).toHaveTextContent("Citation Grounding");
    expect(details).toHaveTextContent("98.8%");
    expect(details).toHaveTextContent("0/32");
  });

  it("20. enforces mobile-safe containers, zero nested interactive controls, and zero .al-glass / backdrop-blur in collapsed and expanded DOM", async () => {
    const { container } = renderPerformancePage();

    const deepToggle = await screen.findByTestId("perf-deep-analytics-toggle");
    const paginationBar = screen.getByTestId("perf-calls-pagination-bar");
    const callsToggle = screen.getByTestId("perf-calls-toggle-all");

    // Mobile-safe min-w-0 max-w-full guards
    expect(deepToggle.className).toContain("min-w-0");
    expect(deepToggle.className).toContain("max-w-full");
    expect(paginationBar.className).toContain("min-w-0");
    expect(paginationBar.className).toContain("max-w-full");
    expect(callsToggle.className).toContain("min-w-0");
    expect(callsToggle.className).toContain("max-w-full");

    // Zero nested interactive controls inside toggle buttons
    expect(deepToggle.querySelector("button, a, input, select")).toBeNull();
    expect(callsToggle.querySelector("button, a, input, select")).toBeNull();

    // Zero .al-glass or backdrop-blur while collapsed
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // Zero .al-glass or backdrop-blur after expanding Deep Analytics & all calls
    fireEvent.click(deepToggle);
    fireEvent.click(callsToggle);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();
  });
});
