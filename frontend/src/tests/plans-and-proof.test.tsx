/**
 * Unit tests for Plans & Verified Rationale (`/plans`) and Home Verified Rationale Strip (`/`):
 * 1. Hero, Live 4-Tile Proof Strip (graceful fallback + live API sync), Comparison Matrix, 3 Tiers.
 * 2. Monthly / Annual (Save 20%) & HKD / USD price toggles (HK$198 -> HK$158, $25 -> $20, HK$688 -> HK$550, $88 -> $70).
 * 3. Interactive "Time Reclaimed & ROI" calculator (5 / 15 / 30 stocks + hourly rate + currency).
 * 4. Honest Pro Access Preview modal open/close (button + Escape, zero fake card inputs).
 * 5. Home `/` Verified Rationale Strip linking cleanly to `/plans`.
 */

import React from "react";
import {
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
import type { PerformanceReport } from "@/lib/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/plans",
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
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  createBatch: vi.fn(),
}));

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

function makePerformance(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 32,
      scored: 32,
      pending: 0,
      correct: 24,
      directional_scored: 20,
      directional_correct: 17,
    },
    hit_rate: 0.75,
    directional_hit_rate: 0.85,
    directional_p_value: 0.0026,
    wilson_low: 0.64,
    wilson_high: 0.95,
    p_value_vs_coin: 0.0026,
    significant: true,
    avg_followed_return_pct: 2.4,
    median_followed_return_pct: 1.9,
    avg_excess_followed_pct: 1.5,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.52,
      momentum: 0.5,
      benchmark_avg_pct: 0.9,
    },
    brier_score: 0.16,
    information_coefficient: 0.21,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: -1.8,
    sharpe: 1.7,
    turnover: 20,
    cost_per_correct_usd: null,
    estimated_cost_usd: null,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  mockPush.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PlansPage (/plans)", () => {
  it("renders Hero, 4-tile Proof Strip fallback constants, 4-column Comparison Matrix, and all 3 tiers cleanly", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      const api = await import("@/lib/api");
      vi.mocked(api.fetchPerformance).mockRejectedValue(
        new Error("offline fallback"),
      );

      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      // Hero copy
      expect(screen.getByText("RATIONALE & MEMBERSHIP")).toBeInTheDocument();
      expect(
        screen.getByRole("heading", {
          name: /Institutional research in 60 seconds — at 1% the cost of a terminal\./i,
        }),
      ).toBeInTheDocument();

      // 4-Tile Live Proof Strip (canonical 32-cell eval benchmark constants)
      const proofStrip = screen.getByTestId("plans-proof-strip");
      expect(
        within(proofStrip).getByText("Zero-Lookahead Eval"),
      ).toBeInTheDocument();
      expect(
        within(proofStrip).getByTestId("proof-directional-hit"),
      ).toHaveTextContent("80.0%");
      expect(
        within(proofStrip).getByTestId("proof-citation-grounding"),
      ).toHaveTextContent("98.8%");
      expect(
        within(proofStrip).getByTestId("proof-lookahead-leaks"),
      ).toHaveTextContent("0 / 32");
      expect(
        within(proofStrip).getByTestId("proof-research-compression"),
      ).toHaveTextContent("3 hrs → 60s");
      expect(
        within(proofStrip).getByText(/32-Cell US\+HKEX Eval · p = 0\.0139/i),
      ).toBeInTheDocument();
      expect(
        within(proofStrip).queryByTestId("proof-live-workspace-5d"),
      ).not.toBeInTheDocument();

      // 4-Column Comparison Matrix
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(
        within(table).getByRole("columnheader", { name: "Manual Research" }),
      ).toBeInTheDocument();
      expect(
        within(table).getByRole("columnheader", { name: "Generic AI Chat" }),
      ).toBeInTheDocument();
      expect(
        within(table).getByRole("columnheader", { name: "Terminal ($25k/yr)" }),
      ).toBeInTheDocument();
      expect(
        within(table).getByRole("columnheader", { name: "MarketPulse Pro" }),
      ).toBeInTheDocument();
      expect(
        within(table).getByText(
          /4-Desk Adversarial Debate \(Supply Chain · Momentum · Value · Risk\)/i,
        ),
      ).toBeInTheDocument();
      expect(
        within(table).getByText(
          /Click-Through SEC \/ HKEX Filing Citations \(PageIndex\)/i,
        ),
      ).toBeInTheDocument();
      expect(
        within(table).getByText("HK$198/mo ($25/mo)"),
      ).toBeInTheDocument();

      // All 3 transparent tiers
      const starterCard = screen.getByTestId("tier-card-starter");
      expect(
        within(starterCard).getByRole("heading", { name: "Starter" }),
      ).toBeInTheDocument();
      expect(
        within(starterCard).getByTestId("tier-price-starter"),
      ).toHaveTextContent("Free");
      expect(
        within(starterCard).getByRole("link", { name: /Start Free on Desk/i }),
      ).toHaveAttribute("href", "/tickers");

      const proCard = screen.getByTestId("tier-card-pro");
      expect(
        within(proCard).getByRole("heading", { name: "Pro Commuter" }),
      ).toBeInTheDocument();
      expect(within(proCard).getByText("Most Popular")).toBeInTheDocument();
      expect(within(proCard).getByTestId("tier-price-pro")).toHaveTextContent(
        "HK$198",
      );

      const deskCard = screen.getByTestId("tier-card-desk");
      expect(
        within(deskCard).getByRole("heading", { name: "Research Desk" }),
      ).toBeInTheDocument();
      expect(within(deskCard).getByTestId("tier-price-desk")).toHaveTextContent(
        "HK$688",
      );
      expect(
        within(deskCard).getByRole("link", { name: /Inspect Methodology/i }),
      ).toHaveAttribute("href", "/performance");

      // Bottom 3-item transparency note
      expect(
        screen.getByText("Verifiable Out-of-Sample Math"),
      ).toBeInTheDocument();
      expect(screen.getByText("BYO Zero-Lock-In Privacy")).toBeInTheDocument();
      expect(
        screen.getByText("Decision-Support Only, Never Blind Signals"),
      ).toBeInTheDocument();

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("keeps 80.0% Zero-Lookahead Eval on tile 1 and transparently renders live workspace 5d sub-readout when /evaluations/performance returns live scored calls", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformance({
        counts: {
          calls: 32,
          scored: 32,
          pending: 0,
          correct: 24,
          directional_scored: 22,
          directional_correct: 17,
        },
        directional_hit_rate: 17 / 22,
      }),
    );

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const proofStrip = screen.getByTestId("plans-proof-strip");
    await waitFor(() => {
      expect(
        within(proofStrip).getByTestId("proof-live-workspace-5d"),
      ).toHaveTextContent("Live workspace 5d: 77.3% (17/22)");
    });
    expect(
      within(proofStrip).getByText("Zero-Lookahead Eval"),
    ).toBeInTheDocument();
    expect(
      within(proofStrip).getByTestId("proof-directional-hit"),
    ).toHaveTextContent("80.0%");
    expect(
      within(proofStrip).getByText(/32-Cell US\+HKEX Eval · p = 0\.0139/i),
    ).toBeInTheDocument();
  });

  it("toggles Annual (Save 20%) and USD / HKD dynamically updating all tier prices", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const plansSection = screen.getByRole("region", {
      name: /transparent membership plans/i,
    });
    const billingGroup = within(plansSection).getByRole("group", {
      name: /billing interval/i,
    });
    const currencyGroup = within(plansSection).getByRole("group", {
      name: /plan currency/i,
    });

    // Default: HKD Monthly
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("HK$198");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("HK$688");

    // Toggle Annual (Save 20%) in HKD
    fireEvent.click(
      within(billingGroup).getByRole("button", { name: "Annual (Save 20%)" }),
    );
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("HK$158");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("HK$550");

    // Switch to USD while Annual is active
    fireEvent.click(within(currencyGroup).getByRole("button", { name: "USD" }));
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("$20");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("$70");

    // Switch back to Monthly in USD
    fireEvent.click(
      within(billingGroup).getByRole("button", { name: "Monthly" }),
    );
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("$25");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("$88");

    // Switch back to HKD Monthly
    fireEvent.click(within(currencyGroup).getByRole("button", { name: "HKD" }));
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("HK$198");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("HK$688");
  });

  it("updates Hours Reclaimed and implied ROI dynamically across 5 / 15 / 30 stocks and hourly value presets", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const calcSection = screen.getByRole("region", {
      name: /time reclaimed and roi calculator/i,
    });

    // Default: 15 stocks, HKD, HK$400/hr -> 22.5 hrs manual, 1.5 hrs MarketPulse, 21 hrs reclaimed, HK$8,400/mo vs HK$198/mo -> 42× time ROI
    expect(screen.getByTestId("roi-manual-hours")).toHaveTextContent(
      "22.5 hrs/mo",
    );
    expect(screen.getByTestId("roi-marketpulse-hours")).toHaveTextContent(
      "1.5 hrs/mo",
    );
    expect(screen.getByTestId("roi-hours-reclaimed")).toHaveTextContent(
      "21 hrs/mo",
    );
    expect(screen.getByTestId("roi-multiple")).toHaveTextContent("42× time ROI");
    expect(screen.getByTestId("roi-value-comparison")).toHaveTextContent(
      "HK$8,400/mo vs HK$198/mo Pro",
    );

    // Switch to 5 stocks -> 7.5 manual, 0.5 MarketPulse, 7 hrs reclaimed
    const stocksGroup = within(calcSection).getByRole("group", {
      name: /stocks you track/i,
    });
    fireEvent.click(
      within(stocksGroup).getByRole("button", { name: "5 stocks" }),
    );
    expect(screen.getByTestId("roi-manual-hours")).toHaveTextContent(
      "7.5 hrs/mo",
    );
    expect(screen.getByTestId("roi-marketpulse-hours")).toHaveTextContent(
      "0.5 hrs/mo",
    );
    expect(screen.getByTestId("roi-hours-reclaimed")).toHaveTextContent(
      "7 hrs/mo",
    );
    expect(screen.getByTestId("roi-multiple")).toHaveTextContent("14× time ROI");

    // Switch to 30 stocks -> 45 manual, 3 MarketPulse, 42 hrs reclaimed
    fireEvent.click(
      within(stocksGroup).getByRole("button", { name: "30 stocks" }),
    );
    expect(screen.getByTestId("roi-manual-hours")).toHaveTextContent(
      "45 hrs/mo",
    );
    expect(screen.getByTestId("roi-marketpulse-hours")).toHaveTextContent(
      "3 hrs/mo",
    );
    expect(screen.getByTestId("roi-hours-reclaimed")).toHaveTextContent(
      "42 hrs/mo",
    );
    expect(screen.getByTestId("roi-multiple")).toHaveTextContent("85× time ROI");

    // Switch calculator currency to USD -> $60/hr default tier
    const currencyGroup = within(calcSection).getByRole("group", {
      name: /calculator currency/i,
    });
    fireEvent.click(within(currencyGroup).getByRole("button", { name: "USD" }));
    expect(screen.getByTestId("roi-value-comparison")).toHaveTextContent(
      "$2,520/mo vs $25/mo Pro",
    );
    expect(screen.getByTestId("roi-multiple")).toHaveTextContent("101× time ROI");
  });

  it("opens and closes the honest Pro Access Preview modal cleanly with links to /performance and /tickers", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Preview Pro Plan" }));
    const modal = screen.getByRole("dialog", {
      name: /What unlocks with Pro Commuter/i,
    });
    expect(modal).toBeInTheDocument();
    expect(
      within(modal).getByText(/no payment details required/i),
    ).toBeInTheDocument();
    expect(within(modal).queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      within(modal).getByRole("link", { name: /Verify Track Record/i }),
    ).toHaveAttribute("href", "/performance");
    expect(
      within(modal).getByRole("link", { name: /Open Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers");

    // Close via Close button
    fireEvent.click(within(modal).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Re-open and close via Escape key
    fireEvent.click(screen.getByRole("button", { name: "Preview Pro Plan" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("HomePage Verified Rationale Strip", () => {
  it("renders the compact Verified Rationale Strip with metrics and /plans link right beneath Section 3", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);

    const { default: HomePage } = await import("@/app/page");
    renderWithProviders(<HomePage />);

    const strip = screen.getByTestId("home-verified-rationale-strip");
    expect(strip).toHaveTextContent("3 hrs → 60s");
    expect(strip).toHaveTextContent("80.0% Zero-Lookahead Eval");
    expect(strip).toHaveTextContent("98.8% Cited Claims");
    expect(strip).toHaveTextContent("0/32 Leaks");

    const plansLink = within(strip).getByRole("link", {
      name: /Why MarketPulse & Plans/i,
    });
    expect(plansLink).toHaveAttribute("href", "/plans");
  });
});
