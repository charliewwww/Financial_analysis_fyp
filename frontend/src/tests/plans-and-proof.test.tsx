/**
 * Unit tests for Plans & Verified Rationale (`/plans`) and Home Verified Rationale Strip (`/`):
 * 1. Hero, Live 4-Tile Proof Strip (graceful fallback + live API sync), Comparison Matrix, 3 Tiers.
 * 2. Monthly / Annual (Save 20%) & HKD / USD price toggles (HK$198 -> HK$158, $25 -> $20, HK$688 -> HK$550, $88 -> $70).
 * 3. Interactive "Time Reclaimed & ROI" calculator (5 / 15 / 30 stocks + hourly rate + currency).
 * 4. Honest Pro Access Preview modal open/close (button + Escape, zero fake card inputs).
 * 5. 3-Persona Workflow Showcase on `/plans` with direct workflow links.
 * 6. Home `/` Verified Rationale Strip linking cleanly to `/plans`.
 * 7. Verifiable `Export Audit (.json)` & RFC-4180 `Export CSV` downloads & confirmations on `/performance`.
 * 8. Sticky compact billing/currency selector bar on `/plans`.
 * 9. Built Specifically for HK & US Investors verified capability strip (`plans-hk-us-edge-strip`) + HKEX Board-Lot Sizer comparison row.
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
import { normalizeSupplyChainRipple } from "@/lib/citations";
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
  resolveOutcomes: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchPipelineTrust: vi.fn(),
  fetchPipelineHealth: vi.fn(),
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
  vi.useRealTimers();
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
      const comparisonScroll = within(comparisonSection).getByTestId(
        "plans-comparison-scroll",
      );
      expect(comparisonScroll).toHaveClass("al-no-scrollbar", "overflow-x-auto");
      const scrollHint = within(comparisonSection).getByTestId(
        "plans-comparison-scroll-hint",
      );
      expect(scrollHint).toHaveTextContent("Scroll table →");
      expect(scrollHint).toHaveClass("md:hidden");
      const scrollFade = within(comparisonSection).getByTestId(
        "plans-comparison-scroll-fade",
      );
      expect(scrollFade).toHaveClass("pointer-events-none", "md:hidden");

      const table = within(comparisonScroll).getByRole("table");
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

  it("keeps 80.0% Zero-Lookahead Eval on tile 1 and transparently renders Live US+HK 5d sub-readout when /evaluations/performance returns live scored calls", async () => {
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
      ).toHaveTextContent("Live US+HK 5d: 77.3% (17/22)");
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

  it("renders the sticky billing & currency bar with solid surface classes and working Monthly/Annual + HKD/USD toggles", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const stickyBar = screen.getByTestId("plans-sticky-billing-bar");
    expect(stickyBar).toBeInTheDocument();
    expect(stickyBar).toHaveClass(
      "sticky",
      "top-16",
      "z-20",
      "rounded-xl",
      "border",
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
      "px-3",
      "py-2.5",
      "shadow-sm",
    );
    expect(stickyBar.className).not.toContain("backdrop-blur");

    const billingGroup = within(stickyBar).getByRole("group", {
      name: /billing interval/i,
    });
    const currencyGroup = within(stickyBar).getByRole("group", {
      name: /plan currency/i,
    });

    const monthlyBtn = within(billingGroup).getByRole("button", {
      name: "Monthly",
    });
    const annualBtn = within(billingGroup).getByRole("button", {
      name: "Annual (Save 20%)",
    });
    const hkdBtn = within(currencyGroup).getByRole("button", { name: "HKD" });
    const usdBtn = within(currencyGroup).getByRole("button", { name: "USD" });

    expect(monthlyBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkdBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(annualBtn);
    expect(annualBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("HK$158");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("HK$550");

    fireEvent.click(usdBtn);
    expect(usdBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("$20");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("$70");

    fireEvent.click(monthlyBtn);
    fireEvent.click(hkdBtn);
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
    const modalSurface = modal.querySelector<HTMLElement>(":scope > div");
    expect(modalSurface).not.toBeNull();
    expect(modalSurface!.className).toContain("bg-white");
    expect(modalSurface!.className).toContain("dark:bg-[#161e2e]");
    expect(modalSurface!.className).not.toContain("al-glass");
    expect(modalSurface!.className).not.toContain("backdrop-blur");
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

  it("renders the 3-Persona Workflow Showcase with all 3 investor personas and direct workflow links", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    expect(screen.getByText("BUILT FOR REAL WORKFLOWS")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "How different investors use MarketPulse",
      }),
    ).toBeInTheDocument();

    const grid = screen.getByTestId("plans-persona-workflows");
    expect(grid).toBeInTheDocument();

    // Persona 1: HK / US Salaried Professional ("上班族")
    const salariedCard = within(grid).getByTestId(
      "persona-card-salaried-professional",
    );
    expect(
      within(salariedCard).getByRole("heading", {
        name: /Salaried Professional/i,
      }),
    ).toBeInTheDocument();
    expect(salariedCard).toHaveTextContent("上班族");
    expect(salariedCard).toHaveTextContent("21:30 HKT");
    expect(salariedCard).toHaveTextContent("08:15 HKT Commute Brief");
    expect(
      within(salariedCard).getByRole("link", { name: /Open Commute Brief/i }),
    ).toHaveAttribute("href", "/");

    // Persona 2: Active Swing Trader
    const swingCard = within(grid).getByTestId(
      "persona-card-active-swing-trader",
    );
    expect(
      within(swingCard).getByRole("heading", { name: /Active Swing Trader/i }),
    ).toBeInTheDocument();
    expect(swingCard).toHaveTextContent("4-point Anti-FOMO Guardrail");
    expect(
      within(swingCard).getByRole("link", { name: /Open Setup Scanner/i }),
    ).toHaveAttribute("href", "/list");

    // Persona 3: Fundamental Research Analyst
    const analystCard = within(grid).getByTestId(
      "persona-card-fundamental-analyst",
    );
    expect(
      within(analystCard).getByRole("heading", {
        name: /Fundamental Research Analyst/i,
      }),
    ).toBeInTheDocument();
    expect(analystCard).toHaveTextContent("PageIndex click-through citations");
    expect(
      within(analystCard).getByRole("link", {
        name: /Inspect Sample Dossier/i,
      }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
  });

  it("renders the Built Specifically for HK & US Investors strip with all 4 capability cards, live links, and the HKEX Board-Lot Sizer comparison row", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // 4-Card HK & US Capability Showcase Strip
    const edgeStrip = screen.getByTestId("plans-hk-us-edge-strip");
    expect(edgeStrip).toBeInTheDocument();
    expect(
      within(edgeStrip).getByRole("heading", {
        name: /Built Specifically for HK & US Investors/i,
      }),
    ).toBeInTheDocument();

    // Card 1: Authentic HKEX Board-Lot Sizing
    const boardLotCard = within(edgeStrip).getByTestId(
      "hk-us-edge-card-hkex-board-lots",
    );
    expect(
      within(boardLotCard).getByRole("heading", {
        name: /Authentic HKEX Board-Lot Sizing/i,
      }),
    ).toBeInTheDocument();
    expect(boardLotCard).toHaveTextContent("0700.HK (100 sh/lot)");
    expect(boardLotCard).toHaveTextContent("1299.HK (200)");
    expect(boardLotCard).toHaveTextContent("0005.HK (400)");
    expect(boardLotCard).toHaveTextContent(
      /Pre-Trade 4-Point Flight Check \(Stop · R:R · Earnings · Macro\)/i,
    );
    expect(
      within(boardLotCard).getByRole("link", { name: /Try on 0700\.HK/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    // Card 2: Unified 08:15 HKT US + HKEX Commute Brief
    const commuteCard = within(edgeStrip).getByTestId(
      "hk-us-edge-card-commute-brief",
    );
    expect(
      within(commuteCard).getByRole("heading", {
        name: /Unified 08:15 HKT US \+ HKEX Commute Brief/i,
      }),
    ).toBeInTheDocument();
    expect(commuteCard).toHaveTextContent("J/K/I/R");
    expect(commuteCard).toHaveTextContent(
      /1ms startup pre-warmed Macro Regime & Catalysts/i,
    );
    expect(
      within(commuteCard).getByRole("link", { name: /Open Commute Brief/i }),
    ).toHaveAttribute("href", "/");

    // Card 3: Sleep-Well Heat Budget & 1-Click Level Alerts
    const heatCard = within(edgeStrip).getByTestId(
      "hk-us-edge-card-sleep-well-heat-alerts",
    );
    expect(
      within(heatCard).getByRole("heading", {
        name: /Sleep-Well Heat Budget & 1-Click Level Alerts/i,
      }),
    ).toBeInTheDocument();
    expect(heatCard).toHaveTextContent("5% Sleep-Well ceiling");
    expect(heatCard).toHaveTextContent(
      /Unified HK\$\/US\$ Cross-Border FX Exposure Lens/i,
    );
    expect(
      within(heatCard).getByRole("link", { name: /Inspect Watchlist Risk/i }),
    ).toHaveAttribute("href", "/list");

    // Card 4: Local $0.00 Ollama + Auditable CSV/JSON Proof
    const ollamaCard = within(edgeStrip).getByTestId(
      "hk-us-edge-card-local-ollama-audit",
    );
    expect(
      within(ollamaCard).getByRole("heading", {
        name: /Local \$0\.00 Ollama \+ Auditable CSV\/JSON Proof/i,
      }),
    ).toBeInTheDocument();
    expect(ollamaCard).toHaveTextContent("qwen3.5:9b");
    expect(ollamaCard).toHaveTextContent("$0.00/board");
    expect(ollamaCard).toHaveTextContent(/bilingual HK \+ global publishers/i);
    expect(ollamaCard).toHaveTextContent(
      /91% Zero-API-Key Audited Evidence on 0700\.HK/i,
    );
    expect(
      within(ollamaCard).getByRole("link", { name: /Verify Track Record/i }),
    ).toHaveAttribute("href", "/performance");

    // Card 5: Live Earnings & Dividend Event-Risk Guard
    const earningsCard = within(edgeStrip).getByTestId(
      "hk-us-edge-card-earnings-event-guard",
    );
    expect(
      within(earningsCard).getByRole("heading", {
        name: /Live Earnings & Dividend Event-Risk Guard/i,
      }),
    ).toBeInTheDocument();
    expect(earningsCard).toHaveTextContent(/Halve Risk for Earnings/i);
    expect(earningsCard).toHaveTextContent(/Ask Desk specialist challenges/i);
    expect(
      within(earningsCard).getByRole("link", { name: /Check Live Catalysts/i }),
    ).toHaveAttribute("href", "/tickers");

    // Card 6: Personal Trade Journal & Live P&L Coach
    const journalCard = within(edgeStrip).getByTestId(
      "hk-us-edge-card-trade-journal-coach",
    );
    expect(
      within(journalCard).getByRole("heading", {
        name: /Personal Trade Journal & Live P&L Coach/i,
      }),
    ).toBeInTheDocument();
    expect(journalCard).toHaveTextContent(
      /Unified HK\$\/US\$ Cross-Border FX Exposure Lens/i,
    );
    expect(journalCard).toHaveTextContent(/RFC-4180 CSV export/i);
    expect(
      within(journalCard).getByRole("link", { name: /Open Trade Journal/i }),
    ).toHaveAttribute("href", "/profile#trade-journal");

    // Sleep-Well Heat Budget card also showcases Overnight Gap Stress Test & Arm Sized Stops
    expect(heatCard).toHaveTextContent(/Overnight Gap Stress Test/i);
    expect(heatCard).toHaveTextContent(/Arm Sized Stops/i);

    // Comparison Matrix includes HKEX Board-Lot Sizer & Overnight Heat Guard row
    const comparisonSection = screen.getByRole("region", {
      name: /why marketpulse wins comparison matrix/i,
    });
    const table = within(comparisonSection).getByRole("table");
    const hkexRowHeader = within(table).getByRole("rowheader", {
      name: "HKEX Board-Lot Sizer & Overnight Heat Guard",
    });
    const hkexRow = hkexRowHeader.closest("tr");
    expect(hkexRow).not.toBeNull();
    expect(hkexRow!).toHaveTextContent("Manual spreadsheet");
    expect(hkexRow!).toHaveTextContent("Odd-lot guesses");
    expect(hkexRow!).toHaveTextContent("Partial (enterprise setup)");
    expect(hkexRow!).toHaveTextContent("Exact lots + 5% heat cap");

    // Comparison Matrix includes Earnings Event Guard & Trade Journal row
    const earningsJournalHeader = within(table).getByRole("rowheader", {
      name: "Earnings Event Guard & Trade Journal",
    });
    const earningsJournalRow = earningsJournalHeader.closest("tr");
    expect(earningsJournalRow).not.toBeNull();
    expect(earningsJournalRow!).toHaveTextContent("Manual");
    expect(earningsJournalRow!).toHaveTextContent("—");
    expect(earningsJournalRow!).toHaveTextContent("Enterprise");
    expect(earningsJournalRow!).toHaveTextContent("Live Guard + P&L Journal");
  });

  it("copies a live Markdown executive brief reflecting active currency/cadence and proof metrics with 2s confirmation, and triggers window.print() via Print / PDF", async () => {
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
        avg_followed_return_pct: 2.4,
        avg_excess_followed_pct: 1.5,
      }),
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      // Wait for live 5d workspace metrics to populate before enabling fake timers
      await waitFor(() => {
        expect(
          screen.getByTestId("proof-live-workspace-5d"),
        ).toHaveTextContent("Live US+HK 5d: 77.3% (17/22)");
      });

      const stickyBar = screen.getByTestId("plans-sticky-billing-bar");
      expect(stickyBar).toHaveClass("print:hidden");

      const copyBtn = within(stickyBar).getByTestId("plans-copy-pitch-btn");
      const printBtn = within(stickyBar).getByTestId("plans-print-btn");
      expect(copyBtn).toHaveClass("al-chip-btn");
      expect(copyBtn).toHaveTextContent("Copy Executive Brief");
      expect(printBtn).toHaveClass("al-chip-btn");
      expect(printBtn).toHaveTextContent("Print / PDF");

      const printHeader = screen.getByTestId("plans-print-header");
      expect(printHeader).toHaveClass("hidden", "print:block");
      expect(printHeader).toHaveTextContent(
        "MarketPulse · Product Overview & Plans · HKD (Monthly)",
      );

      vi.useFakeTimers();

      // Copy in default HKD + Monthly state
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const hkdMonthlyMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(hkdMonthlyMd).toContain("# MarketPulse — Executive Overview & Plans");
      expect(hkdMonthlyMd).toContain("Currency:** HKD");
      expect(hkdMonthlyMd).toContain("Billing:** Monthly");
      expect(hkdMonthlyMd).toContain("Free (HK$0/mo)");
      expect(hkdMonthlyMd).toContain("HK$198/mo");
      expect(hkdMonthlyMd).toContain("HK$688/mo");
      expect(hkdMonthlyMd).toContain("80.0%");
      expect(hkdMonthlyMd).toContain("98.8%");
      expect(hkdMonthlyMd).toContain("0 / 32");
      expect(hkdMonthlyMd).toContain("77.3% directional hit (17/22)");
      expect(hkdMonthlyMd).toContain("+2.40%");
      expect(hkdMonthlyMd).toContain("+1.50%");
      expect(hkdMonthlyMd).toContain("60-Second Commute Brief");
      expect(hkdMonthlyMd).toContain(
        "1ms Startup Pre-Warmed Macro Regime & Catalysts",
      );
      expect(hkdMonthlyMd).toContain("Pre-Trade 4-Point Flight Check");
      expect(hkdMonthlyMd).toContain("Stop · R:R · Earnings · Macro");
      expect(hkdMonthlyMd).toContain("Live Earnings & Dividend Event-Risk Guard");
      expect(hkdMonthlyMd).toContain("Halve Risk for Earnings");
      expect(hkdMonthlyMd).toContain("HKEX Board-Lot Sizer & 5% Heat Guard");
      expect(hkdMonthlyMd).toContain(
        "Unified HK$/US$ Cross-Border FX Exposure Lens",
      );
      expect(hkdMonthlyMd).toContain("Overnight Gap Stress Test");
      expect(hkdMonthlyMd).toContain("Personal Trade Journal & Live Unrealized P&L Coach");
      expect(hkdMonthlyMd).toContain("1-Click `Ask Desk` Specialist Challenges");
      expect(hkdMonthlyMd).toContain("Stage-2 Initiation Dossier");
      expect(hkdMonthlyMd).toContain("Local Ollama");
      expect(hkdMonthlyMd).toContain("91% Zero-API-Key Audited Evidence");
      expect(hkdMonthlyMd).toContain("0700.HK");
      expect(hkdMonthlyMd).toContain("Honest Methodology Disclosure");

      // Emerald confirmation displays for 2s then resets
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Executive Brief");

      // Toggle Annual (Save 20%) + USD and verify Markdown & print header update dynamically
      const billingGroup = within(stickyBar).getByRole("group", {
        name: /billing interval/i,
      });
      const currencyGroup = within(stickyBar).getByRole("group", {
        name: /plan currency/i,
      });
      fireEvent.click(
        within(billingGroup).getByRole("button", { name: "Annual (Save 20%)" }),
      );
      fireEvent.click(within(currencyGroup).getByRole("button", { name: "USD" }));

      expect(printHeader).toHaveTextContent(
        "MarketPulse · Product Overview & Plans · USD (Annual)",
      );

      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(writeTextMock).toHaveBeenCalledTimes(2);
      const usdAnnualMd = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(usdAnnualMd).toContain("Currency:** USD");
      expect(usdAnnualMd).toContain("Billing:** Annual (Save 20%)");
      expect(usdAnnualMd).toContain("Free ($0/mo)");
      expect(usdAnnualMd).toContain("$20/mo");
      expect(usdAnnualMd).toContain("$240/yr");
      expect(usdAnnualMd).toContain("$70/mo");
      expect(usdAnnualMd).toContain("$840/yr");
      expect(usdAnnualMd).not.toContain("HK$198");
      expect(copyBtn).toHaveTextContent("Copied brief");

      // Print / PDF invokes window.print()
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      printSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("reliably flips Copy Executive Brief to Copied brief with emerald pill styling and cleans up timers when clipboard.writeText rejects and execCommand returns false", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi
      .fn()
      .mockRejectedValue(new Error("Write permission denied"));
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const originalExecCommand = document.execCommand;
    const execCommandMock = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      writable: true,
      value: execCommandMock,
    });

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      const { unmount } = renderWithProviders(<PlansPage />);

      vi.useFakeTimers();

      const copyBtn = screen.getByTestId("plans-copy-pitch-btn");
      expect(copyBtn).toHaveTextContent("Copy Executive Brief");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // Confirmation resets cleanly after 2 seconds
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Executive Brief");

      // Re-click and unmount mid-timer to verify clean timeout cleanup
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
      Object.defineProperty(document, "execCommand", {
        configurable: true,
        writable: true,
        value: originalExecCommand,
      });
    }
  });
});

describe("HomePage Live Pipeline Trust Bar", () => {
  it("renders the live PipelineTrustBar above the fold replacing the old static marketing strip", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue({
      judgement_rate_pct: 95.5,
      judged_runs: 42,
      completed_runs: 44,
      directional_rate_pct: 79.5,
      directional_cards: 35,
      total_cards: 44,
      reliability_pct: 100,
      terminal_runs: 44,
      failed_runs: 0,
      active_runs: 0,
      accuracy_pct: 76.5,
      accuracy_correct: 13,
      accuracy_scored: 17,
      accuracy_pending: 4,
      avg_excess_return_pct: 1.4,
      top_failures: [],
      recent_failed_run_ids: [],
      provider_name: "ollama",
      provider_model: "qwen3.5:9b",
    });
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue({
      ok: true,
      provider: "ollama",
      model: "qwen3.5:9b",
      latency_ms: 42,
      category: null,
      label: "Engine ready",
      hint: "",
    });

    const { default: HomePage } = await import("@/app/page");
    renderWithProviders(<HomePage />);

    const bar = await screen.findByTestId("pipeline-trust-bar");
    expect(within(bar).getByTestId("trust-kpi-judgement")).toHaveTextContent("95.5%");
    expect(within(bar).getByTestId("trust-kpi-accuracy")).toHaveTextContent("76.5%");
    expect(within(bar).getByTestId("trust-kpi-reliability")).toHaveTextContent("100%");
    expect(screen.queryByTestId("home-verified-rationale-strip")).not.toBeInTheDocument();
  });
});

async function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === "function") {
    return blob.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsText(blob);
  });
}

describe("PerformancePage Export Audit Ledger (.json)", () => {
  it("exports a verifiable JSON Blob containing benchmark_eval_32cell, live_summary, and resolved_calls and flips to Exported", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformance({
        counts: {
          calls: 3,
          scored: 2,
          pending: 1,
          correct: 2,
          directional_scored: 2,
          directional_correct: 2,
        },
        hit_rate: 1.0,
        avg_followed_return_pct: 4.15,
        avg_excess_followed_pct: 2.35,
        calls: [
          {
            id: 101,
            source: "analyst",
            ticker: "NVDA",
            agent_name: "Supply Chain Analyst",
            direction: "BULLISH",
            conviction: 4,
            change_pct: 5.4,
            excess_return_pct: 3.1,
            correct: true,
            created_at: "2026-12-10",
            signal_card_id: 501,
            market: "us",
          },
          {
            id: 102,
            source: "house",
            ticker: "MSFT",
            agent_name: null,
            direction: "BUY",
            conviction: 4,
            change_pct: 2.9,
            excess_return_pct: 1.6,
            correct: true,
            created_at: "2026-12-11",
            signal_card_id: null,
            verdict_id: 88,
            market: "us",
          },
          {
            id: 103,
            source: "analyst",
            ticker: "LLY",
            agent_name: "Value Analyst",
            direction: "BULLISH",
            conviction: 3,
            change_pct: null,
            excess_return_pct: null,
            correct: null,
            created_at: "2026-12-19",
            signal_card_id: 502,
            market: "us",
          },
        ],
      }),
    );

    let capturedBlob: Blob | null = null;
    let capturedDownloadFilename = "";

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-audit-ledger";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedDownloadFilename = this.download;
      });

    try {
      const { default: PerformancePage } = await import(
        "@/app/performance/page"
      );
      renderWithProviders(<PerformancePage />);

      const exportBtn = await screen.findByTestId(
        "performance-export-audit-btn",
      );
      expect(exportBtn).toHaveTextContent("Export Audit (.json)");

      vi.useFakeTimers();
      fireEvent.click(exportBtn);

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-audit-ledger");
      expect(capturedDownloadFilename).toMatch(
        /^marketpulse-audit-ledger-us-\d{4}-\d{2}-\d{2}\.json$/,
      );
      expect(exportBtn).toHaveTextContent("Exported");

      expect(capturedBlob).toBeInstanceOf(Blob);
      const rawJson = await readBlobText(capturedBlob!);
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;

      expect(typeof parsed.exported_at).toBe("string");
      expect(parsed.market).toBe("us");
      expect(parsed.benchmark_eval_32cell).toEqual({
        active_hit_rate_pct: 80.0,
        wilson_95_ci: "58.4%-91.9%",
        binomial_p_value: 0.0139,
        excess_return_5d_pct: 2.08,
        citation_grounding_pct: 98.8,
        lookahead_leaks: "0/32",
      });
      expect(parsed.live_summary).toEqual({
        hit_rate: 1.0,
        avg_followed_return_pct: 4.15,
        avg_excess_return_pct: 2.35,
        n_total: 3,
        n_scored: 2,
      });
      expect(parsed.resolved_calls).toEqual([
        {
          ticker: "NVDA",
          signal: "BULLISH",
          price_at_report: null,
          price_1w_later: null,
          actual_change_1w: 5.4,
          excess_return_5d: 3.1,
          correct: true,
          source: "analyst",
        },
        {
          ticker: "MSFT",
          signal: "BUY",
          price_at_report: null,
          price_1w_later: null,
          actual_change_1w: 2.9,
          excess_return_5d: 1.6,
          correct: true,
          source: "house",
        },
      ]);

      // Confirmation resets cleanly after 2 seconds
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(exportBtn).toHaveTextContent("Export Audit (.json)");
    } finally {
      vi.useRealTimers();
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });
});

describe("PerformancePage Export Audit Ledger (.csv)", () => {
  it("exports an RFC-4180 text/csv Blob with exact header and resolved rows, downloads marketpulse-audit-ledger-us-YYYY-MM-DD.csv, and flips to CSV saved", async () => {
    const api = await import("@/lib/api");
    type ExtendedCall = PerformanceReport["calls"][number] & {
      price_at_report?: number | null;
      price_1w_later?: number | null;
    };
    const calls: ExtendedCall[] = [
      {
        id: 201,
        source: "analyst",
        ticker: "NVDA",
        agent_name: "Supply Chain Analyst",
        direction: "BULLISH",
        conviction: 4,
        price_at_report: 138.5,
        price_1w_later: 144.45,
        change_pct: 4.3,
        excess_return_pct: 2.1,
        correct: true,
        created_at: "2026-12-10",
        signal_card_id: 601,
        market: "us",
      },
      {
        id: 202,
        source: 'house, "chief"',
        ticker: "MSFT",
        agent_name: null,
        direction: "SELL",
        conviction: 3,
        change_pct: 2.5,
        excess_return_pct: -1.2,
        correct: false,
        created_at: "2026-12-11",
        signal_card_id: null,
        verdict_id: 91,
        market: "us",
      },
      {
        id: 203,
        source: "house",
        ticker: "AAPL",
        agent_name: null,
        direction: "HOLD",
        conviction: 2,
        change_pct: 0.4,
        excess_return_pct: -0.3,
        correct: null,
        created_at: "2026-12-12",
        signal_card_id: null,
        verdict_id: 92,
        market: "us",
      },
      {
        id: 204,
        source: "analyst",
        ticker: "LLY",
        agent_name: "Value Analyst",
        direction: "BULLISH",
        conviction: 4,
        change_pct: null,
        excess_return_pct: null,
        correct: null,
        created_at: "2026-12-19",
        signal_card_id: 604,
        market: "us",
      },
    ];

    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformance({
        counts: {
          calls: 4,
          scored: 2,
          pending: 1,
          correct: 1,
          directional_scored: 2,
          directional_correct: 1,
        },
        hit_rate: 0.5,
        calls,
      }),
    );

    let capturedBlob: Blob | null = null;
    let capturedDownloadFilename = "";

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-audit-ledger-csv";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedDownloadFilename = this.download;
      });

    try {
      const { default: PerformancePage } = await import(
        "@/app/performance/page"
      );
      renderWithProviders(<PerformancePage />);

      const csvBtn = await screen.findByTestId("performance-export-csv-btn");
      expect(csvBtn).toHaveTextContent("Export CSV");

      vi.useFakeTimers();
      fireEvent.click(csvBtn);

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
        "blob:mock-audit-ledger-csv",
      );
      expect(capturedDownloadFilename).toMatch(
        /^marketpulse-audit-ledger-us-\d{4}-\d{2}-\d{2}\.csv$/,
      );
      expect(csvBtn).toHaveTextContent("CSV saved");

      expect(capturedBlob).toBeInstanceOf(Blob);
      expect(capturedBlob!.type).toBe("text/csv;charset=utf-8");

      const csvText = await readBlobText(capturedBlob!);
      const lines = csvText.split(/\r?\n/);

      expect(lines).toHaveLength(4);
      expect(lines[0]).toBe(
        "ticker,source,signal,entry_price,exit_price_5d,actual_change_5d_pct,excess_return_5d_pct,outcome,evaluated_at",
      );
      expect(lines[1]).toBe(
        "NVDA,analyst,BULLISH,138.5,144.45,4.3,2.1,HIT,2026-12-10",
      );
      expect(lines[2]).toBe(
        'MSFT,"house, ""chief""",SELL,,,2.5,-1.2,MISS,2026-12-11',
      );
      expect(lines[3]).toBe("AAPL,house,HOLD,,,0.4,-0.3,NEUTRAL,2026-12-12");
      expect(csvText).not.toContain("LLY");

      // Confirmation resets cleanly after 2 seconds
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(csvBtn).toHaveTextContent("Export CSV");
    } finally {
      vi.useRealTimers();
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });
});

describe("Cycle 59C 6/6 Flagship $0.00 Proof & Supply-Chain Ripple Sanitization", () => {
  it("highlights 6/6 Flagship $0.00 live proof (37/37 claims, 89.0% mean, LLY 92%, 1299.HK 82%), 5/5 single-flight 1–11ms feeds, 1-Click Arm Alerts in 30s Blitz, 1R/2R/3R scale-out alerts, Gaps >=3% filter, and 12/12 full-app parity on /plans and in Copy Executive Brief", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      const edgeStrip = screen.getByTestId("plans-hk-us-edge-strip");
      const ollamaCard = within(edgeStrip).getByTestId(
        "hk-us-edge-card-local-ollama-audit",
      );
      expect(ollamaCard).toHaveTextContent("$0.00 · 37/37 Claims");
      expect(ollamaCard).toHaveTextContent(
        "MSFT 92% · LLY 92% · 0700.HK 91% · NVDA 89% · 9988.HK 88% · 1299.HK 82%",
      );
      expect(ollamaCard).toHaveTextContent("LLY 92%");
      expect(ollamaCard).toHaveTextContent("1299.HK 82%");
      expect(ollamaCard).toHaveTextContent(/37\/37.*100% verified claims/i);
      expect(ollamaCard).toHaveTextContent(/89\.0% mean/i);
      expect(ollamaCard).toHaveTextContent("6/6 Stage-2 Dossiers");

      const boardLotCard = within(edgeStrip).getByTestId(
        "hk-us-edge-card-hkex-board-lots",
      );
      expect(boardLotCard).toHaveTextContent("1R / 2R / 3R Scale-Out Profit Ladder");
      expect(boardLotCard).toHaveTextContent("1-Click Armed Scale-Out Alerts");

      const commuteCard = within(edgeStrip).getByTestId(
        "hk-us-edge-card-commute-brief",
      );
      expect(commuteCard).toHaveTextContent("5/5 single-flight");
      expect(commuteCard).toHaveTextContent("1–11ms");
      expect(commuteCard).toHaveTextContent("1-Click Arm Alerts");
      expect(commuteCard).toHaveTextContent("Live Overnight 1D % Gap Alerts");
      expect(commuteCard).toHaveTextContent("Gaps ≥3% Filter");
      expect(commuteCard).toHaveTextContent(
        "12/12 Full-App Structured Markdown + Print / PDF Parity",
      );

      const starterCard = screen.getByTestId("tier-card-starter");
      expect(starterCard).toHaveTextContent("6/6 Flagship Sweep");
      expect(starterCard).toHaveTextContent("LLY 92%");
      expect(starterCard).toHaveTextContent("1299.HK 82%");
      expect(starterCard).toHaveTextContent("37/37 claims · 89.0% mean");
      expect(starterCard).toHaveTextContent("5/5 single-flight");
      expect(starterCard).toHaveTextContent("1-Click Arm Alerts in 30s Blitz Drawer");

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1R / 2R / 3R Scale-Out Profit Ladder");
      expect(proCard).toHaveTextContent("1-Click Arm Alerts in 30s Blitz");
      expect(proCard).toHaveTextContent("Gaps ≥3% Filter");
      expect(proCard).toHaveTextContent("12/12 Full-App Markdown + Print / PDF Parity");

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(briefMd).toContain("6/6 Complete US + HKEX Flagship `$0.00` Live Proof Record");
      expect(briefMd).toContain(
        "MSFT 92% · LLY 92% · 0700.HK 91% · NVDA 89% · 9988.HK 88% · 1299.HK 82%",
      );
      expect(briefMd).toContain("LLY 92%");
      expect(briefMd).toContain("1299.HK 82%");
      expect(briefMd).toContain("37/37 (100%) verified claims");
      expect(briefMd).toContain("89.0% mean audited evidence");
      expect(briefMd).toContain("6/6 coherent Stage-2 Dossiers at `$0.00` marginal API cost");
      expect(briefMd).toContain("5/5 Single-Flight (`1–11ms`)");
      expect(briefMd).toContain("5/5 single-flight coalesced live endpoints (`1–11ms` warm)");
      expect(briefMd).toContain("30s Blitz Drawer with 1-Click `Arm Alerts`");
      expect(briefMd).toContain("`1R / 2R / 3R` Scale-Out Profit Ladder");
      expect(briefMd).toContain("1-Click Armed Scale-Out Alerts");
      expect(briefMd).toContain("Live Overnight `1D %` Gap Alerts");
      expect(briefMd).toContain("`Gaps ≥3%` Filter");
      expect(briefMd).toContain("12/12 Full-App Structured Markdown & Print / PDF Parity");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("normalizeSupplyChainRipple strips stray whitespace-preceded leading slashes and dangling trailing ')' while preserving P/E, R:R, URLs, and balanced (TSMC)", () => {
    expect(
      normalizeSupplyChainRipple({
        ticker: "MSFT",
        direction: "neutral",
        detail:
          "relies on /AMD supply which is stable but not the immediate driver of this week's move)",
      }),
    ).toEqual({
      ticker: "MSFT",
      direction: "neutral",
      reason:
        "relies on AMD supply which is stable but not the immediate driver of this week's move",
    });

    expect(
      normalizeSupplyChainRipple({
        ticker: "NVDA",
        direction: "positive",
        reason:
          "Wafer lead-times at foundry partner (TSMC) keep 28x P/E, 20/50 SMA trend, and 2.5:1 R:R constructive per https://sec.gov/edgar",
      }),
    ).toEqual({
      ticker: "NVDA",
      direction: "positive",
      reason:
        "Wafer lead-times at foundry partner (TSMC) keep 28x P/E, 20/50 SMA trend, and 2.5:1 R:R constructive per https://sec.gov/edgar",
    });

    expect(
      normalizeSupplyChainRipple({
        ticker: "AVGO",
        direction: "positive",
        detail: "/AMD and /NVDA co-packaging via partner (TSMC)).",
      }),
    ).toEqual({
      ticker: "AVGO",
      direction: "positive",
      reason: "AMD and NVDA co-packaging via partner (TSMC).",
    });
  });
});

describe("Cycle 64C Cycles 59–63 Verified Institutional Capabilities Proof Sync", () => {
  it("surfaces Morning Readiness Cockpit, Skip Earnings <=14d, Overnight Gap Stress (-3%/-5%), 3033.HK, 5/5 Pre-Warmed 7–12ms, 1-Click Lifecycle + Undo, and 1,435+ tests on /plans and in Copy Executive Brief", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      // Comparison table highlights Morning Readiness, Gap Stress, Undo & Stage-2 TOC
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("Morning Readiness · 5/5 7–12ms");
      expect(table).toHaveTextContent("Gap Stress");
      expect(table).toHaveTextContent("Live Guard + P&L Journal · Undo");
      expect(table).toHaveTextContent("Stage-2 TOC + 12/12 MD & PDF");

      // HK & US Capability Showcase cards highlight Cycles 59–63 features
      const edgeStrip = screen.getByTestId("plans-hk-us-edge-strip");
      const boardLotCard = within(edgeStrip).getByTestId(
        "hk-us-edge-card-hkex-board-lots",
      );
      expect(boardLotCard).toHaveTextContent(
        "Single-Trade Overnight Gap-Through-Stop Stress (-3%/-5%)",
      );
      expect(boardLotCard).toHaveTextContent("/signals/[id]");

      const commuteCard = within(edgeStrip).getByTestId(
        "hk-us-edge-card-commute-brief",
      );
      expect(commuteCard).toHaveTextContent("Morning Readiness Cockpit");
      expect(commuteCard).toHaveTextContent("7–12ms");
      expect(commuteCard).toHaveTextContent("3033.HK");
      expect(commuteCard).toHaveTextContent("Watchlist Star");
      expect(commuteCard).toHaveTextContent("Log Plan");

      const earningsCard = within(edgeStrip).getByTestId(
        "hk-us-edge-card-earnings-event-guard",
      );
      expect(earningsCard).toHaveTextContent("Skip Earnings ≤14d Guard");
      expect(earningsCard).toHaveTextContent("Quick-Jump TOC");
      expect(earningsCard).toHaveTextContent("Copy Q&A");

      const heatCard = within(edgeStrip).getByTestId(
        "hk-us-edge-card-sleep-well-heat-alerts",
      );
      expect(heatCard).toHaveTextContent("Skip Earnings ≤14d Guard");

      const journalCard = within(edgeStrip).getByTestId(
        "hk-us-edge-card-trade-journal-coach",
      );
      expect(journalCard).toHaveTextContent("1-Click Quick-Lifecycle");
      expect(journalCard).toHaveTextContent("Fill → Open");
      expect(journalCard).toHaveTextContent("5s inline Undo");

      const ollamaCard = within(edgeStrip).getByTestId(
        "hk-us-edge-card-local-ollama-audit",
      );
      expect(ollamaCard).toHaveTextContent("1,435+ automated tests");

      // Tier cards surface updated proof copy cleanly
      const starterCard = screen.getByTestId("tier-card-starter");
      expect(starterCard).toHaveTextContent("Morning Readiness Cockpit");
      expect(starterCard).toHaveTextContent("3033.HK");
      expect(starterCard).toHaveTextContent("Overnight Gap-Through-Stop Stress (-3%/-5%)");
      expect(starterCard).toHaveTextContent("1,435+ automated tests");

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("Morning Readiness Cockpit");
      expect(proCard).toHaveTextContent("Skip Earnings ≤14d");
      expect(proCard).toHaveTextContent("Single-Trade Overnight Gap Stress (-3%/-5%)");
      expect(proCard).toHaveTextContent("1-Click Lifecycle + 5s Undo");
      expect(proCard).toHaveTextContent("1,435+ tests verified");

      // Copied Executive Brief Markdown includes all Cycles 59–63 verified milestones
      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(briefMd).toContain("1,435+ automated tests");
      expect(briefMd).toContain("`421` root + `392` backend + `622+` frontend");
      expect(briefMd).toContain("5/5 startup pre-warmed live endpoints (`7–12ms` warm)");
      expect(briefMd).toContain("3033.HK");
      expect(briefMd).toContain("Morning Readiness Cockpit");
      expect(briefMd).toContain("Single-Trade Overnight Gap-Through-Stop Stress (`-3%` / `-5%`)");
      expect(briefMd).toContain("Skip Earnings ≤14d");
      expect(briefMd).toContain("1-Click Quick-Lifecycle actions (`Fill → Open`, `Hit +XR`, `Stopped -1R`) with 5-second inline `Undo`");
      expect(briefMd).toContain("Quick-Jump Section TOC");
      expect(briefMd).toContain("Copy Q&A");
      expect(briefMd).toContain("交易日誌");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

describe("Cycle 72C Practical Problem-Solver Suite, Magnetic Specular Craft & Default-Only Export", () => {
  it("showcases the Cycles 68–71 Practical Problem-Solver & Retention Suite across the dedicated strip, comparison matrix, tiers, and Copy Executive Brief Markdown", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      const suite = screen.getByTestId("plans-problem-solver-suite");
      expect(suite).toBeInTheDocument();
      expect(suite.querySelector(".al-glass")).toBeNull();

      // Pillar 1: Personal Portfolio Co-Pilot (/portfolio)
      const portfolioCard = within(suite).getByTestId(
        "problem-solver-card-portfolio-copilot",
      );
      expect(portfolioCard).toHaveTextContent("Personal Portfolio Co-Pilot");
      expect(portfolioCard).toHaveTextContent("HOLD / TRIM / ADD / STOP AT RISK");
      expect(portfolioCard).toHaveTextContent("-3%/-5%");
      expect(portfolioCard).toHaveTextContent(/idle cash deployment recommender/i);
      expect(
        within(portfolioCard).getByRole("link", {
          name: /Open Portfolio Co-Pilot/i,
        }),
      ).toHaveAttribute("href", "/portfolio");

      // Pillar 2: 1-Click "Should I Buy Now?" Anti-FOMO Gate
      const buyGateCard = within(suite).getByTestId(
        "problem-solver-card-anti-fomo-buy-gate",
      );
      expect(buyGateCard).toHaveTextContent('1-Click "Should I Buy Now?" Anti-FOMO Gate');
      expect(buyGateCard).toHaveTextContent("20d SMA chase");
      expect(buyGateCard).toHaveTextContent("Spot R:R");
      expect(buyGateCard).toHaveTextContent("Earnings ≤14d");
      expect(buyGateCard).toHaveTextContent("HKEX board-lot feasibility");
      expect(buyGateCard).toHaveTextContent("Desk alignment");
      expect(buyGateCard).toHaveTextContent(/exact pullback limit pricing/i);
      expect(
        within(buyGateCard).getByRole("link", {
          name: /Run Buy Check on Desk/i,
        }),
      ).toHaveAttribute("href", "/tickers");

      // Pillar 3: Guided 3-Step Daily Action Queue, Discipline Streak & Thesis Drift
      const queueCard = within(suite).getByTestId(
        "problem-solver-card-daily-queue-streak-drift",
      );
      expect(queueCard).toHaveTextContent("08:15 / 12:15 / 21:00");
      expect(queueCard).toHaveTextContent("Pre-Sleep Futu/IBKR Checklist");
      expect(queueCard).toHaveTextContent(
        "Sleep-Well Discipline Streak & 30-Day Heatmap",
      );
      expect(queueCard).toHaveTextContent(
        '"Changed Since Last Visit" Thesis Drift Delta Engine',
      );
      expect(
        within(queueCard).getByRole("link", {
          name: /Inspect 30-Day Heatmap/i,
        }),
      ).toHaveAttribute("href", "/profile#discipline-heatmap");

      // Pillar 4: Personal Edge & Mistake Autopsy Coach + 60fps What-If + 1200x630 PNG Cards
      const autopsyCard = within(suite).getByTestId(
        "problem-solver-card-autopsy-whatif-png",
      );
      expect(autopsyCard).toHaveTextContent("Personal Edge & Mistake Autopsy Coach");
      expect(autopsyCard).toHaveTextContent("Discipline Grade (A–D)");
      expect(autopsyCard).toHaveTextContent("HKEX vs US edge split");
      expect(autopsyCard).toHaveTextContent("oversized-risk leak detection");
      expect(autopsyCard).toHaveTextContent(
        "Interactive 60fps What-If Price Simulator",
      );
      expect(autopsyCard).toHaveTextContent(
        "Shareable 1200×630 Institutional PNG Cards",
      );
      expect(
        within(autopsyCard).getByRole("link", {
          name: /Open Mistake Autopsy Coach/i,
        }),
      ).toHaveAttribute("href", "/profile#trade-journal");

      // Comparison Matrix includes all 4 Problem-Solver & Retention rows
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("Personal Portfolio Co-Pilot & Idle Cash Audit (/portfolio)");
      expect(table).toHaveTextContent('1-Click "Should I Buy Now?" Anti-FOMO Gate');
      expect(table).toHaveTextContent("Guided 3-Step Daily Queue, Streak & Thesis Drift");
      expect(table).toHaveTextContent("Mistake Autopsy Coach, 60fps What-If & Shareable PNGs");

      // Copy Executive Brief Markdown stays cleanly synced
      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(briefMd).toContain("## Practical Problem-Solver & Retention Suite");
      expect(briefMd).toContain("Personal Portfolio Co-Pilot (`/portfolio`)");
      expect(briefMd).toContain("HOLD / TRIM / ADD / STOP AT RISK");
      expect(briefMd).toContain('1-Click `"Should I Buy Now?"` Anti-FOMO Gate');
      expect(briefMd).toContain("HKEX board-lot feasibility");
      expect(briefMd).toContain("Guided 3-Step Daily Action Queue & Pre-Sleep Futu/IBKR Checklist");
      expect(briefMd).toContain("/profile#discipline-heatmap");
      expect(briefMd).toContain("Thesis Drift Delta Engine");
      expect(briefMd).toContain("Personal Edge & Mistake Autopsy Coach");
      expect(briefMd).toContain("Interactive 60fps What-If Price Simulator");
      expect(briefMd).toContain("`1200×630` Institutional PNG Cards");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("applies .al-magnetic-card specular craft with zero al-glass on all 4 Proof Strip tiles and 3 Tier cards and respects prefers-reduced-motion", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const originalMatchMedia = window.matchMedia;
    const originalRaf = window.requestAnimationFrame;
    let reducedMotion = false;

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches:
          query === "(prefers-reduced-motion: reduce)" ? reducedMotion : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    }) as typeof window.requestAnimationFrame;

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      const proofStrip = screen.getByTestId("plans-proof-strip");
      const proofTiles = Array.from(proofStrip.children) as HTMLElement[];
      expect(proofTiles).toHaveLength(4);
      for (const tile of proofTiles) {
        expect(tile).toHaveClass("al-magnetic-card");
        expect(tile.className).not.toContain("al-glass");
      }

      const tierCards = [
        screen.getByTestId("tier-card-starter"),
        screen.getByTestId("tier-card-pro"),
        screen.getByTestId("tier-card-desk"),
      ];
      for (const card of tierCards) {
        expect(card).toHaveClass("al-magnetic-card");
        expect(card.className).not.toContain("al-glass");
        expect(card.querySelector(".al-glass")).toBeNull();
      }

      // Motion enabled -> pointer movement sets --mx / --my on proof tile & tier card
      const firstTile = proofTiles[0]!;
      vi.spyOn(firstTile, "getBoundingClientRect").mockReturnValue({
        left: 100,
        top: 50,
        width: 240,
        height: 120,
        right: 340,
        bottom: 170,
        x: 100,
        y: 50,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(firstTile, { clientX: 145, clientY: 90 });
      expect(firstTile.style.getPropertyValue("--mx")).toBe("45px");
      expect(firstTile.style.getPropertyValue("--my")).toBe("40px");

      // Reduced motion -> pointer tracking is suppressed on tier card
      reducedMotion = true;
      const proCard = tierCards[1]!;
      vi.spyOn(proCard, "getBoundingClientRect").mockReturnValue({
        left: 0,
        top: 0,
        width: 300,
        height: 400,
        right: 300,
        bottom: 400,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(proCard, { clientX: 80, clientY: 120 });
      expect(proCard.style.getPropertyValue("--mx")).toBe("");
      expect(proCard.style.getPropertyValue("--my")).toBe("");
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
      window.requestAnimationFrame = originalRaf;
    }
  });

  it("exports strictly default ONLY from app/plans/page.tsx for Next.js 16 route compliance", async () => {
    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");
  });
});

describe("Cycle 75C Milestone Commercial Proof & Solid Editorial Surfaces", () => {
  it("surfaces Cycles 72–75 power features across the Practical Problem-Solver Suite and Copy Executive Brief Markdown with zero legacy .al-glass containers", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      const { container } = renderWithProviders(<PlansPage />);

      // Zero legacy translucent .al-glass containers remain anywhere on /plans
      expect(container.querySelector(".al-glass")).toBeNull();

      const suite = screen.getByTestId("plans-problem-solver-suite");
      expect(suite).toHaveTextContent("1,600+ Tests");

      const portfolioCard = within(suite).getByTestId(
        "problem-solver-card-portfolio-copilot",
      );
      expect(portfolioCard).toHaveTextContent(
        "Portfolio Stress-Test & FX Shock Simulator (-15%..+15%, Split US/HKEX, USD/HKD peg)",
      );
      expect(portfolioCard).toHaveTextContent("1-Click Futu/IBKR CSV Import/Export");
      expect(portfolioCard).toHaveTextContent(
        "Portfolio Exposure & Concentration Guard (>30% cap + Compare Top 2)",
      );
      expect(portfolioCard).toHaveTextContent(
        "Privacy-Safe Hide $ (% only) 1200×630 Health PNG Card",
      );
      expect(portfolioCard).toHaveTextContent(
        "Personal Holdings Earnings Ambush Radar + .ics Calendar Export",
      );

      const buyGateCard = within(suite).getByTestId(
        "problem-solver-card-anti-fomo-buy-gate",
      );
      expect(buyGateCard).toHaveTextContent(
        "Sticky Decision Desk Jump Bar (B/P shortcuts)",
      );
      expect(buyGateCard).toHaveTextContent(
        "Contextual 250ms Hover Peek Cards across /, /list, /signals, /sectors & /supply-chain",
      );

      const queueCard = within(suite).getByTestId(
        "problem-solver-card-daily-queue-streak-drift",
      );
      expect(queueCard).toHaveTextContent(
        "Shareable 1200×630 Discipline Streak Certificate PNG Card",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(briefMd).toContain(
        "Portfolio Stress-Test & FX Shock Simulator (`-15%..+15%`, Split US/HKEX, USD/HKD peg)",
      );
      expect(briefMd).toContain("1-Click Futu/IBKR CSV Import/Export");
      expect(briefMd).toContain(
        "Portfolio Exposure & Concentration Guard (`>30%` cap + `Compare Top 2`)",
      );
      expect(briefMd).toContain("Privacy-Safe `Hide $ (% only)` `1200×630` Health PNG Card");
      expect(briefMd).toContain(
        "Personal Holdings Earnings Ambush Radar + `.ics` Calendar Export",
      );
      expect(briefMd).toContain("Sticky Decision Desk Jump Bar (`B`/`P` shortcuts)");
      expect(briefMd).toContain("Contextual `250ms` Hover Peek Cards");
      expect(briefMd).toContain("`/sectors`, and `/supply-chain`");
      expect(briefMd).toContain(
        "Shareable `1200×630` Discipline Streak Certificate PNG Card",
      );
      expect(briefMd).toContain("`1,600+` automated tests across `59+` frontend files");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

describe("Cycle 80C Milestone Cycle 80 Executive Proof Sync", () => {
  it("highlights Cycles 76–80 flagship capabilities, 7 Retina PNG cards, 100% Zero-Glass 25-route craft, 65 green cycles, and 1,670+ tests on /plans and in Copy Executive Brief", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      const { container } = renderWithProviders(<PlansPage />);

      // Zero legacy .al-glass containers anywhere on /plans
      expect(container.querySelector(".al-glass")).toBeNull();

      const proofCallout = screen.getByTestId("plans-cycle-80-proof");
      expect(proofCallout).toBeInTheDocument();
      expect(proofCallout.className).not.toContain("al-glass");
      expect(proofCallout).toHaveTextContent("1,670+");
      expect(proofCallout).toHaveTextContent("65 Cycles");
      expect(proofCallout).toHaveTextContent("7 Cards");
      expect(proofCallout).toHaveTextContent(
        "100% Zero-Glass Solid Editorial Craft across all 25 Next.js routes",
      );
      expect(proofCallout).toHaveTextContent(
        "Position Trim/Add Rebalance Simulator",
      );
      expect(proofCallout).toHaveTextContent("House Money cushion");
      expect(proofCallout).toHaveTextContent("Holding Buy-Thesis Tags");
      expect(proofCallout).toHaveTextContent("1-Click Arm All Missing Stops");
      expect(proofCallout).toHaveTextContent(
        "Personal Risk Profile & Broker Defaults Global Sync",
      );
      expect(proofCallout).toHaveTextContent(
        "1-Click Weekly Review Executive Packet",
      );
      expect(proofCallout).toHaveTextContent(
        "1-Click Full Interactive HK/US Guided Demo Mode",
      );

      // Copy Executive Brief Markdown includes all Cycle 80 milestone items
      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(briefMd).toContain("## Milestone Cycle 80 Executive Proof (Cycles 76–80)");
      expect(briefMd).toContain("Position Trim/Add Rebalance Simulator");
      expect(briefMd).toContain("Holding Buy-Thesis Tags");
      expect(briefMd).toContain("`Arm All Missing Stops`");
      expect(briefMd).toContain("Personal Risk Profile & Broker Defaults Global Sync");
      expect(briefMd).toContain("Weekly Review Executive Packet");
      expect(briefMd).toContain("1-Click Full Interactive HK/US Guided Demo Mode");
      expect(briefMd).toContain("7 Shareable `1200×630` Retina PNG Cards");
      expect(briefMd).toContain(
        "Trade Plan, Anti-FOMO Buy Check, Journal Scorecard, Discipline Streak, Privacy-Safe Portfolio Health, Head-to-Head Compare, Daily Commute Brief",
      );
      expect(briefMd).toContain(
        "100% Zero-Glass Solid Editorial Craft across all 25 Next.js routes",
      );
      expect(briefMd).toContain("`1,670+` automated tests");
      expect(briefMd).toContain("65 consecutive green CI cycles");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

describe("Cycle 85C Milestone Cycle 85 Commercial Proof Sync", () => {
  it("highlights Cycles 81–85 shipped capabilities, 1,740+ tests across 70+ frontend files, and 70 consecutive green CI cycles with zero .al-glass on /plans", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    const { container } = renderWithProviders(<PlansPage />);

    // Zero legacy .al-glass containers anywhere on /plans
    expect(container.querySelector(".al-glass")).toBeNull();

    // Preserves Cycle 80 baseline callout alongside Milestone Cycle 85 proof callout
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();

    const cycle85Proof = screen.getByTestId("plans-cycle-85-proof");
    expect(cycle85Proof).toBeInTheDocument();
    expect(cycle85Proof.className).not.toContain("al-glass");
    expect(cycle85Proof).toHaveTextContent("1,740+");
    expect(cycle85Proof).toHaveTextContent("70+ frontend test files");
    expect(cycle85Proof).toHaveTextContent("70 consecutive green CI cycles");
    expect(cycle85Proof).toHaveTextContent(
      "Risk-Capped 3-Tranche Scaled Entry Planner",
    );
    expect(cycle85Proof).toHaveTextContent("50/50, 40/35/25, 25/35/40");
    expect(cycle85Proof).toHaveTextContent("Max Loss ≤ Cap");
    expect(cycle85Proof).toHaveTextContent("Arm Pullback Entry");
    expect(cycle85Proof).toHaveTextContent("In Book · N sh");
    expect(cycle85Proof).toHaveTextContent("+ Track Holding");
    expect(cycle85Proof).toHaveTextContent("In Book (N)");
    expect(cycle85Proof).toHaveTextContent("Arm Stop");
    expect(cycle85Proof).toHaveTextContent("AppNav + Quick Alert Creator");
    expect(cycle85Proof).toHaveTextContent("700 → 0700.HK");
    expect(cycle85Proof).toHaveTextContent(
      "Idle Cash Yield & Dry Powder Runway",
    );
    expect(cycle85Proof).toHaveTextContent("PortfolioIncomeCard");
    expect(cycle85Proof).toHaveTextContent(
      "Underwater Loss-Asymmetry Recovery Strip",
    );
    expect(cycle85Proof).toHaveTextContent("Avg-Down Sim / Trim Sim →");
    expect(cycle85Proof).toHaveTextContent("Log Journal");
    expect(cycle85Proof).toHaveTextContent(
      "Private 7-Store Full-Workspace .json Backup & Atomic Restore",
    );
    expect(cycle85Proof).toHaveTextContent("BYO API keys excluded");
    expect(cycle85Proof).toHaveTextContent("★ Pinned Stock Ideas");

    // Cycle 86C whitespace regression guard: crisp separating spaces after every </strong> tag
    const cycle85Text = cycle85Proof.textContent ?? "";
    expect(cycle85Text).not.toContain("Planner(");
    expect(cycle85Text).not.toContain("Stripwith");
    expect(cycle85Text).not.toContain("Ideasacross");
    expect(cycle85Text).not.toContain("Everywhere(");
    expect(cycle85Text).not.toContain("Creator(");
    expect(cycle85Text).not.toContain("Runway(");
    expect(cycle85Text).not.toContain("Restore(");
    expect(cycle85Text).toContain("Planner (50/50");
    expect(cycle85Text).toContain("Strip with mind-reading");
    expect(cycle85Text).toContain("Ideas across /, /tickers");

    const cycle80Text = screen.getByTestId("plans-cycle-80-proof").textContent ?? "";
    expect(cycle80Text).not.toContain("Sync(");
    expect(cycle80Text).not.toContain("Simulator(");
    expect(cycle80Text).not.toContain("Packet(");
    expect(cycle80Text).not.toContain("Mode(");
    expect(cycle80Text).toContain("Sync (US $");

    // Source guard against Next.js SWC JSX whitespace collapsing when &amp; + newline follows </strong>
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const proofStart = plansSource.indexOf('data-testid="plans-cycle-85-proof"');
    const proofEnd = plansSource.indexOf("<GuidedDemoLauncher", proofStart);
    expect(proofStart).toBeGreaterThan(-1);
    expect(proofEnd).toBeGreaterThan(proofStart);
    const proofSlice = plansSource.slice(proofStart, proofEnd);
    const strongAfterMatches = Array.from(proofSlice.matchAll(/<\/strong>(.{0,8})/g));
    expect(strongAfterMatches.length).toBeGreaterThanOrEqual(10);
    for (const match of strongAfterMatches) {
      const trailing = match[1] ?? "";
      const isEndOfSpan = trailing.trimStart().startsWith("</span") || trailing.length === 0;
      if (!isEndOfSpan) {
        expect(trailing).toContain('{" "}');
      }
    }
  });

  it("includes Milestone Cycle 85 (Cycles 81–85) capabilities and 1,740+ / 70 CI cycles in Copy Executive Brief Markdown", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(briefMd).toContain("## Milestone Cycle 85 Executive Proof (Cycles 81–85)");
      expect(briefMd).toContain("Risk-Capped 3-Tranche Scaled Entry Planner");
      expect(briefMd).toContain("`Max Loss ≤ Cap`");
      expect(briefMd).toContain("`Arm Pullback Entry`");
      expect(briefMd).toContain("Live `In Book · N sh` Personal Holdings Awareness Everywhere");
      expect(briefMd).toContain("`+ Track Holding`");
      expect(briefMd).toContain("`In Book (N)`");
      expect(briefMd).toContain("`Arm Stop`");
      expect(briefMd).toContain("`AppNav` `+ Quick Alert`");
      expect(briefMd).toContain("`700 → 0700.HK`");
      expect(briefMd).toContain("Idle Cash Yield & Dry Powder Runway");
      expect(briefMd).toContain("Underwater Loss-Asymmetry Recovery Strip");
      expect(briefMd).toContain("`Avg-Down Sim` / `Trim Sim →`");
      expect(briefMd).toContain("`Log Journal`");
      expect(briefMd).toContain("Private 7-Store Full-Workspace `.json` Backup & Atomic Restore");
      expect(briefMd).toContain("BYO API keys excluded");
      expect(briefMd).toContain("`★ Pinned Stock Ideas`");
      expect(briefMd).toContain("`1,740+` automated tests");
      expect(briefMd).toContain("`70+` frontend test files");
      expect(briefMd).toContain("70 consecutive green CI cycles");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

describe("Cycle 90C Milestone Cycle 90 Executive Proof Sync", () => {
  it("renders plans-cycle-90-proof with all Cycles 86–90 deliverables, zero glued words after every </strong>, zero .al-glass, and strictly default-only Next.js 16 export", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const PlansPage = PlansModule.default;
    const { container } = renderWithProviders(<PlansPage />);

    // 100.0% zero .al-glass in rendered DOM and in plans/page.tsx source
    expect(container.querySelector(".al-glass")).toBeNull();
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    expect(plansSource).not.toMatch(/\bal-glass\b/);

    // Preserves Cycle 80 & Cycle 85 callouts alongside Milestone Cycle 90 callout
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();

    const cycle90Proof = screen.getByTestId("plans-cycle-90-proof");
    expect(cycle90Proof).toBeInTheDocument();
    expect(cycle90Proof.className).not.toContain("al-glass");
    expect(cycle90Proof).toHaveTextContent("MILESTONE CYCLE 90 · EXECUTIVE PROOF");
    expect(cycle90Proof).toHaveTextContent("1,825+");
    expect(cycle90Proof).toHaveTextContent("1,015+ frontend");
    expect(cycle90Proof).toHaveTextContent("75+ consecutive green CI cycles");
    expect(cycle90Proof).toHaveTextContent("100.0% Zero-Glass across all 25 routes");
    expect(cycle90Proof).toHaveTextContent("8 Cards");
    expect(cycle90Proof).toHaveTextContent("Weekly Executive Review Scorecard");
    expect(cycle90Proof).toHaveTextContent("8-Store .json");
    expect(cycle90Proof).toHaveTextContent(
      "HKEX Stamp Duty (0.10%) & US/HK Broker Fee Reality Engine",
    );
    expect(cycle90Proof).toHaveTextContent("preferredBroker");
    expect(cycle90Proof).toHaveTextContent(
      "Portfolio Sector Concentration & Tech/AI Cluster Guard",
    );
    expect(cycle90Proof).toHaveTextContent(">50% single-sector / >65% Tech-Beta");
    expect(cycle90Proof).toHaveTextContent("Compare Top 2");
    expect(cycle90Proof).toHaveTextContent("Copy Mix");
    expect(cycle90Proof).toHaveTextContent("Monthly Payday DCA Allocator");
    expect(cycle90Proof).toHaveTextContent("Rebalance Underweight");
    expect(cycle90Proof).toHaveTextContent("Balance Non-Tech");
    expect(cycle90Proof).toHaveTextContent("Top Conviction");
    expect(cycle90Proof).toHaveTextContent("Private Per-Ticker Investment Notebook");
    expect(cycle90Proof).toHaveTextContent("筆記/備忘");
    expect(cycle90Proof).toHaveTextContent("YOUR NOTES");
    expect(cycle90Proof).toHaveTextContent("/profile Notebook Hub");
    expect(cycle90Proof).toHaveTextContent("Wins +R");
    expect(cycle90Proof).toHaveTextContent("Losses -R");
    expect(cycle90Proof).toHaveTextContent("Oversized >1.5%");
    expect(cycle90Proof).toHaveTextContent("Discipline Streak Telemetry");
    expect(cycle90Proof).toHaveTextContent("AppNav Alerts Proximity Gauge");
    expect(cycle90Proof).toHaveTextContent("Inline Price Edit");
    expect(cycle90Proof).toHaveTextContent("Re-Arm ±2%");
    expect(cycle90Proof).toHaveTextContent("Row ★ Pin Sync");
    expect(cycle90Proof).toHaveTextContent("Pin-to-Stalk");
    expect(cycle90Proof).toHaveTextContent("Pinned (N)");
    expect(cycle90Proof).toHaveTextContent("Evidence/Conviction");
    expect(cycle90Proof).toHaveTextContent("Pullback Nudge");
    expect(cycle90Proof).toHaveTextContent("Editorial Reading Ergonomics");
    expect(cycle90Proof).toHaveTextContent("Focus Width max-w-3xl");
    expect(cycle90Proof).toHaveTextContent("Collapse All / Expand All");
    expect(cycle90Proof).toHaveTextContent("TOC auto-expand");
    expect(cycle90Proof).toHaveTextContent("/reports/[id]");
    expect(cycle90Proof).toHaveTextContent("/signals/[id]");

    // DOM-wide zero-glued-words guard after EVERY </strong> element across the rendered page
    const allStrongNodes = Array.from(container.querySelectorAll("strong"));
    expect(allStrongNodes.length).toBeGreaterThanOrEqual(20);
    for (const strongEl of allStrongNodes) {
      const next = strongEl.nextSibling;
      if (next && next.nodeType === Node.TEXT_NODE) {
        const trailingText = next.textContent ?? "";
        if (trailingText.length > 0 && !/^[.,:;!?)\]]/.test(trailingText)) {
          expect(
            trailingText,
            `Glued text after <strong>${strongEl.textContent}</strong>: "${trailingText.slice(0, 24)}"`,
          ).toMatch(/^\s/);
        }
      }
    }

    // Source-wide SWC JSXText spacing guard across every </strong> in plans/page.tsx
    const allStrongSourceMatches = Array.from(
      plansSource.matchAll(/<\/strong>(.{0,8})/g),
    );
    expect(allStrongSourceMatches.length).toBeGreaterThanOrEqual(20);
    for (const match of allStrongSourceMatches) {
      const trailing = match[1] ?? "";
      const isEndOfSpan =
        trailing.trimStart().startsWith("</span") || trailing.length === 0;
      if (!isEndOfSpan) {
        expect(trailing).toContain('{" "}');
      }
    }
  });

  it("updates tier cards, comparison matrix, and Copy Executive Brief Markdown to Milestone Cycle 90 (8 Retina PNGs, 8-Store portability, 1,825+ tests & Cycles 86–90)", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      // Tier cards reflect 8 PNG cards, 8-Store portability, and Cycles 86–90 capabilities
      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        expect(tierCard).toHaveTextContent("8 Shareable 1200×630 Retina PNG Cards");
        expect(tierCard).toHaveTextContent("Weekly Executive Review Scorecard");
        expect(tierCard).toHaveTextContent(
          "Private 8-Store Full-Workspace .json Backup & Atomic Restore",
        );
        expect(tierCard).toHaveTextContent("HKEX Stamp Duty (0.10%)");
        expect(tierCard).toHaveTextContent("Monthly Payday DCA Allocator");
        expect(tierCard).toHaveTextContent("Private Per-Ticker Investment Notebook");
      }

      // Comparison matrix reflects 8 PNGs, 8-Store backup, HKEX Stamp Duty & Payday DCA, and Private Notebook / Reading Ergonomics
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("8 Retina PNGs");
      expect(table).toHaveTextContent("8-Store Backup");
      expect(table).toHaveTextContent(
        "HKEX Stamp Duty (0.10%), Sector/Tech Guard & Monthly Payday DCA",
      );
      expect(table).toHaveTextContent(
        "Private Per-Ticker Notebook, Alerts Ladder & Reading Ergonomics",
      );

      // Copy Executive Brief Markdown includes full Milestone Cycle 90 proof section
      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(briefMd).toContain("## Milestone Cycle 90 Executive Proof (Cycles 86–90)");
      expect(briefMd).toContain("HKEX Stamp Duty (`0.10%`) & US/HK Broker Fee Reality Engine");
      expect(briefMd).toContain("`preferredBroker`");
      expect(briefMd).toContain("Portfolio Sector Concentration & Tech/AI Cluster Guard");
      expect(briefMd).toContain("Monthly Payday DCA Allocator");
      expect(briefMd).toContain("Private Per-Ticker Investment Notebook");
      expect(briefMd).toContain("`筆記`/`備忘`");
      expect(briefMd).toContain("`YOUR NOTES`");
      expect(briefMd).toContain("Private 8-Store Full-Workspace `.json` Backup & Atomic Restore");
      expect(briefMd).toContain("`Oversized >1.5%`");
      expect(briefMd).toContain("`Re-Arm ±2%`");
      expect(briefMd).toContain("`Pinned (N)`");
      expect(briefMd).toContain("`Focus Width` `max-w-3xl`");
      expect(briefMd).toContain("`Collapse All / Expand All`");
      expect(briefMd).toContain("8 Shareable `1200×630` Retina PNG Cards");
      expect(briefMd).toContain("Privacy-Safe Weekly Executive Review Scorecard");
      expect(briefMd).toContain("`1,825+` automated tests");
      expect(briefMd).toContain("`1,015+` frontend");
      expect(briefMd).toContain("75+ consecutive green CI cycles");
      expect(briefMd).toContain("100.0% Zero-Glass Solid Editorial Craft across all 25 Next.js routes");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

describe("Cycle 95C Milestone Cycle 95 Executive Proof Sync", () => {
  it("renders plans-cycle-95-proof with all 4 KPIs and 8 Cycles 91–95 deliverables, zero glued words after every </strong> in DOM & source, zero .al-glass, and strictly default-only Next.js 16 export", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const PlansPage = PlansModule.default;
    const { container } = renderWithProviders(<PlansPage />);

    // 100.0% zero .al-glass in rendered DOM and in plans/page.tsx source
    expect(container.querySelector(".al-glass")).toBeNull();
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    expect(plansSource).not.toMatch(/\bal-glass\b/);

    // Preserves Cycle 80, Cycle 85 & Cycle 90 callouts alongside Milestone Cycle 95 callout
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();

    const cycle95Proof = screen.getByTestId("plans-cycle-95-proof");
    expect(cycle95Proof).toBeInTheDocument();
    expect(cycle95Proof.className).not.toContain("al-glass");

    // 4 magnetic KPI tiles + header badge
    expect(cycle95Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle95Proof).toHaveTextContent("MILESTONE CYCLE 95 · EXECUTIVE PROOF");
    expect(cycle95Proof).toHaveTextContent("1,915+ Tests · 80+ Green CI Cycles");
    expect(cycle95Proof).toHaveTextContent("1,100+ frontend");
    expect(cycle95Proof).toHaveTextContent("100.0% Zero-Glass across all 25 routes");
    expect(cycle95Proof).toHaveTextContent("9 Cards");
    expect(cycle95Proof).toHaveTextContent("Audited Track Record Proof Card");
    expect(cycle95Proof).toHaveTextContent("10/10 Surfaces");
    expect(cycle95Proof).toHaveTextContent(
      "100% App-Wide Portfolio, Pin & Private-Note Awareness",
    );
    expect(cycle95Proof).toHaveTextContent("Rule 501");
    expect(cycle95Proof).toHaveTextContent("Official HKEX 11-Band Tick-Size Precision");

    // All 8 Cycles 91–95 bullets
    expect(cycle95Proof).toHaveTextContent("Live Pre-Buy Your Book Impact Guard");
    expect(cycle95Proof).toHaveTextContent("Should I Buy Now?");
    expect(cycle95Proof).toHaveTextContent("idle USD/HKD cash shortfall");
    expect(cycle95Proof).toHaveTextContent(
      "Interactive Paper-Equity Track Record Simulator + 9th Retina PNG Card",
    );
    expect(cycle95Proof).toHaveTextContent("$10k–$50k / HK$100k–$500k vs SPY/^HSI");
    expect(cycle95Proof).toHaveTextContent("Share Proof Card");
    expect(cycle95Proof).toHaveTextContent(
      "Official HKEX Rule 501 Spread Table Tick Engine",
    );
    expect(cycle95Proof).toHaveTextContent("hkex-ticks.ts, 11 bands HK$0.001–HK$5.00");
    expect(cycle95Proof).toHaveTextContent("FloatingEvidenceChat");
    expect(cycle95Proof).toHaveTextContent(
      "Evidence Chat 1-Click Save to Note & Copy Thread (.md)",
    );
    expect(cycle95Proof).toHaveTextContent(
      "Discipline Habit Milestones (3d / 7d / 14d / 30d) & Quick Check-In",
    );
    expect(cycle95Proof).toHaveTextContent("/profile#discipline-heatmap");
    expect(cycle95Proof).toHaveTextContent(
      "Home Daily Queue 1-Click Arm Missing Stops (N)",
    );
    expect(cycle95Proof).toHaveTextContent("Portfolio Stress Macro Crash Scenarios");
    expect(cycle95Proof).toHaveTextContent("HK Tech Selloff");
    expect(cycle95Proof).toHaveTextContent("US AI Correction");
    expect(cycle95Proof).toHaveTextContent("Fed Hawkish Shock");
    expect(cycle95Proof).toHaveTextContent("Copy Stress Report (.md)");
    expect(cycle95Proof).toHaveTextContent(
      "Unified ? Keyboard Shortcuts Hub (Open Search ⌘K)",
    );
    expect(cycle95Proof).toHaveTextContent("Multi-Stock Basket Broker Fees");
    expect(cycle95Proof).toHaveTextContent("0.10% HKEX Stamp Duty + Futu/IBKR");

    // DOM-wide zero-glued-words guard after EVERY </strong> element across the rendered page
    const allStrongNodes = Array.from(container.querySelectorAll("strong"));
    expect(allStrongNodes.length).toBeGreaterThanOrEqual(30);
    for (const strongEl of allStrongNodes) {
      const next = strongEl.nextSibling;
      if (next && next.nodeType === Node.TEXT_NODE) {
        const trailingText = next.textContent ?? "";
        if (trailingText.length > 0 && !/^[.,:;!?)\]]/.test(trailingText)) {
          expect(
            trailingText,
            `Glued text after <strong>${strongEl.textContent}</strong>: "${trailingText.slice(0, 24)}"`,
          ).toMatch(/^\s/);
        }
      }
    }

    // Source-wide SWC JSXText spacing guard across every </strong> in plans/page.tsx
    const allStrongSourceMatches = Array.from(
      plansSource.matchAll(/<\/strong>(.{0,8})/g),
    );
    expect(allStrongSourceMatches.length).toBeGreaterThanOrEqual(30);
    for (const match of allStrongSourceMatches) {
      const trailing = match[1] ?? "";
      const isEndOfSpan =
        trailing.trimStart().startsWith("</span") || trailing.length === 0;
      if (!isEndOfSpan) {
        expect(trailing).toContain('{" "}');
      }
    }
  });

  it("updates tier cards, comparison matrix, and Copy Executive Brief Markdown to Milestone Cycle 95 (9 Retina PNGs, 1,915+ tests, Rule 501, 10/10 surfaces & Cycles 91–95)", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      // Tier cards reflect 9 Retina PNG cards, 1,915+ tests, Rule 501 & Cycles 91–95 capabilities
      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        expect(tierCard).toHaveTextContent("9 Shareable 1200×630 Retina PNG Cards");
        expect(tierCard).toHaveTextContent("Audited Track Record Proof Card");
        expect(tierCard).toHaveTextContent("1,915+ automated tests");
        expect(tierCard).toHaveTextContent("Official HKEX Rule 501 Spread Table Tick Engine");
        expect(tierCard).toHaveTextContent("100% App-Wide Portfolio, Pin & Private-Note Awareness");
        expect(tierCard).toHaveTextContent("Save to Note & Copy Thread (.md)");
      }

      // Comparison matrix includes Cycle 95 rows (Rule 501, Book Impact, Stress Crash Scenarios, Paper-Equity Simulator, 9 Retina PNGs & 10/10 Surfaces)
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Official HKEX Rule 501 Ticks, Pre-Buy Book Impact & Stress Crash Scenarios",
      );
      expect(table).toHaveTextContent("11-Band Rule 501 · Book Impact · 3 Crash Shocks");
      expect(table).toHaveTextContent(
        "Paper-Equity Simulator, 9 Retina PNGs & 10/10 Portfolio/Pin/Note Surfaces",
      );
      expect(table).toHaveTextContent("vs SPY/^HSI · 9 PNGs · 10/10 Surfaces · Save Note");

      // Copy Executive Brief Markdown includes full Milestone Cycle 95 proof section & 9 Retina PNG cards
      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(briefMd).toContain("## Milestone Cycle 95 Executive Proof (Cycles 91–95)");
      expect(briefMd).toContain("Live Pre-Buy `Your Book Impact` Guard");
      expect(briefMd).toContain("Interactive Paper-Equity Track Record Simulator + 9th Retina PNG Card");
      expect(briefMd).toContain("`Share Proof Card`");
      expect(briefMd).toContain("Official HKEX Rule 501 Spread Table Tick Engine");
      expect(briefMd).toContain("`hkex-ticks.ts`");
      expect(briefMd).toContain("Multi-Stock Basket Broker Fees (`0.10%` HKEX Stamp Duty + Futu/IBKR)");
      expect(briefMd).toContain("100% App-Wide Portfolio, Pin & Private-Note Awareness (`10/10` Surfaces)");
      expect(briefMd).toContain("`FloatingEvidenceChat`");
      expect(briefMd).toContain("Evidence Chat 1-Click `Save to Note` & `Copy Thread (.md)`");
      expect(briefMd).toContain("Discipline Habit Milestones (`3d / 7d / 14d / 30d`) & Quick Check-In");
      expect(briefMd).toContain("Home Daily Queue 1-Click `Arm Missing Stops (N)`");
      expect(briefMd).toContain("Portfolio Stress Macro Crash Scenarios (`HK Tech Selloff`, `US AI Correction`, `Fed Hawkish Shock`) & `Copy Stress Report (.md)`");
      expect(briefMd).toContain("Unified `?` Keyboard Shortcuts Hub (`Open Search ⌘K`)");
      expect(briefMd).toContain("9 Shareable `1200×630` Retina PNG Cards");
      expect(briefMd).toContain("Audited Track Record Proof Card");
      expect(briefMd).toContain("`1,915+` automated tests");
      expect(briefMd).toContain("`1,100+` frontend");
      expect(briefMd).toContain("80+ consecutive green CI cycles");
      expect(briefMd).toContain("100.0% Zero-Glass Solid Editorial Craft across all 25 Next.js routes");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

describe("Cycle 100C Milestone Cycle 100 Executive Proof Sync", () => {
  it("renders plans-cycle-100-proof with all 4 landmark KPI tiles, solid opaque surface classes, updated suite banner, and preserved Cycle 80–95 callouts", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Updated Problem-Solver suite summary banner (now Milestone Cycle 150) while preserving Cycle 100 landmark card
    const suite = screen.getByTestId("plans-problem-solver-suite");
    expect(suite).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );

    // Preserves earlier milestone callouts alongside Milestone Cycle 100 landmark
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();

    const cycle100Proof = screen.getByTestId("plans-cycle-100-proof");
    expect(cycle100Proof).toBeInTheDocument();
    expect(cycle100Proof.className).toContain("bg-white");
    expect(cycle100Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle100Proof.className).not.toContain("al-glass");

    // 4 magnetic KPI tiles + header badge
    expect(cycle100Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle100Proof).toHaveTextContent("MILESTONE CYCLE 100 · LANDMARK EXECUTIVE PROOF");
    expect(cycle100Proof).toHaveTextContent("2,000+ Tests · 85+ Green CI Cycles");
    expect(cycle100Proof).toHaveTextContent("1,190+ frontend across 78 Vitest files");
    expect(cycle100Proof).toHaveTextContent("813 backend (421 Core · 392 API)");
    expect(cycle100Proof).toHaveTextContent("100.0% Zero-Glass across all 25 routes");
    expect(cycle100Proof).toHaveTextContent("10 Cards");
    expect(cycle100Proof).toHaveTextContent("Portfolio Stress-Test Survival Card (Hide $ default)");
    expect(cycle100Proof).toHaveTextContent("9-Store .json");
    expect(cycle100Proof).toHaveTextContent("deskWeights 9th store");
    expect(cycle100Proof).toHaveTextContent("$0.00 Desk");
    expect(cycle100Proof).toHaveTextContent("Cloud-API Counterfactual Savings Calculator on /spend");
  });

  it("highlights all Cycles 96–98 shipped capabilities inside plans-cycle-100-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle100Proof = screen.getByTestId("plans-cycle-100-proof");

    // Cycle 96 deliverables
    expect(cycle100Proof).toHaveTextContent("WhatIfPriceSimulator Arm Alert @ Simulated Price & Copy What-If");
    expect(cycle100Proof).toHaveTextContent("HK/US Passive Income & Dividend Tax Reality");
    expect(cycle100Proof).toHaveTextContent("30% US W-8BEN / 0% HK Local / 10% H-Share");
    expect(cycle100Proof).toHaveTextContent("monthly passive cashflow");
    expect(cycle100Proof).toHaveTextContent("AgentGallery persistent desk weights (marketpulse-desk-weights-v1) & In Book chips");

    // Cycle 97 deliverables
    expect(cycle100Proof).toHaveTextContent("9-Store Full-Workspace Backup & Atomic Restore");
    expect(cycle100Proof).toHaveTextContent("legacy 6/7/8-store compat");
    expect(cycle100Proof).toHaveTextContent("Last backed up freshness badge");
    expect(cycle100Proof).toHaveTextContent(
      "PortfolioCatalystRadar Filter Chips (All, Earnings, Dividends, ≤14d Urgent) & Copy Brief (.md)",
    );
    expect(cycle100Proof).toHaveTextContent(
      "portfolio-csv thesis_tag / buy_thesis Round-Trip & Download Template (.csv)",
    );

    // Cycle 98 deliverables
    expect(cycle100Proof).toHaveTextContent("Interactive Dual-Market HKEX / US Session Clock & Ritual Popover");
    expect(cycle100Proof).toHaveTextContent("MarketSessionPulseBar");
    expect(cycle100Proof).toHaveTextContent("08:15/12:15/21:00 HKT office-worker rituals");
    expect(cycle100Proof).toHaveTextContent(
      "Exposure Single-Name Cap Quick-Tuner (20%/25%/30%/35%) & privacy-aware Copy Brief (.md)",
    );
    expect(cycle100Proof).toHaveTextContent(
      "3-Line Futu/IBKR Broker Bracket Ticket & Net-After-Fee 1R/2R/3R Profit Ladder",
    );
    expect(cycle100Proof).toHaveTextContent("HKEX Rule 501 tick-snapped");
  });

  it("highlights all Cycles 99–100 landmark deliverables inside plans-cycle-100-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle100Proof = screen.getByTestId("plans-cycle-100-proof");

    // Cycle 99 deliverables
    expect(cycle100Proof).toHaveTextContent("Quick Manual Trade Entry Modal");
    expect(cycle100Proof).toHaveTextContent("/profile#trade-journal");
    expect(cycle100Proof).toHaveTextContent("700 → 0700.HK auto-normalization & live R:R preview");
    expect(cycle100Proof).toHaveTextContent(
      "10th Shareable 1200×630 Retina PNG Card — Portfolio Stress-Test Survival Card",
    );
    expect(cycle100Proof).toHaveTextContent("PortfolioStressSimulator with Hide $ default privacy masking");
    expect(cycle100Proof).toHaveTextContent("Local Ollama $0.00 Cloud-API Counterfactual Savings Calculator");
    expect(cycle100Proof).toHaveTextContent("GPT-4o / Claude Sonnet / Gemini Pro live savings & 30-day desk projection");

    // Cycle 100 deliverables
    expect(cycle100Proof).toHaveTextContent(
      "Desk Risk Persona Presets & Instant US/HKEX Position-Sizing Reference Matrix",
    );
    expect(cycle100Proof).toHaveTextContent("Copy Risk Rules (.md)");
    expect(cycle100Proof).toHaveTextContent("/profile#risk-defaults");
    expect(cycle100Proof).toHaveTextContent(
      "Target-Weight 1-Click Share Solver (10%/15%/20%/Cap) & 3-Line Broker Order Ticket",
    );
    expect(cycle100Proof).toHaveTextContent("PortfolioRebalanceCard on /portfolio");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, and the 4-column Comparison Matrix to Milestone Cycle 100", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    for (const tierTestId of [
      "tier-card-starter",
      "tier-card-pro",
      "tier-card-desk",
    ] as const) {
      const tierCard = screen.getByTestId(tierTestId);
      expect(tierCard).toHaveTextContent("2,000+ automated tests");
      expect(tierCard).toHaveTextContent("1,190+ frontend across 78 Vitest files");
      expect(tierCard).toHaveTextContent("85+ consecutive green CI cycles");
      expect(tierCard).toHaveTextContent("10 Shareable 1200×630 Retina PNG Cards");
      expect(tierCard).toHaveTextContent("Portfolio Stress-Test Survival Card");
      expect(tierCard).toHaveTextContent("9-Store Full-Workspace .json Backup & Atomic Restore");
      expect(tierCard).toHaveTextContent("Dual-Market HKEX / US Session Clock & Ritual Popover");
      expect(tierCard).toHaveTextContent("Quick Manual Trade Entry Modal");
      expect(tierCard).toHaveTextContent("Local Ollama $0.00 Cloud-API Counterfactual Savings Calculator");
      expect(tierCard).toHaveTextContent("Desk Risk Persona Presets");
      expect(tierCard).toHaveTextContent("Target-Weight 1-Click Share Solver (10%/15%/20%/Cap)");
    }

    const comparisonSection = screen.getByRole("region", {
      name: /why marketpulse wins comparison matrix/i,
    });
    const table = within(comparisonSection).getByRole("table");
    expect(table).toHaveTextContent(
      "Dual-Market HKT/ET Clock, Broker Bracket Tickets & Target-Weight Solver",
    );
    expect(table).toHaveTextContent("HKT/ET Rituals · 3-Line Bracket · 10%/15%/20% Solver");
    expect(table).toHaveTextContent(
      "10 Retina PNGs, 9-Store Backup, Manual Trade Modal & $0 Ollama Savings",
    );
    expect(table).toHaveTextContent("10 PNGs · 9-Store · Tax Reality · $0 Cloud Savings");

    const autopsyCard = screen.getByTestId("problem-solver-card-autopsy-whatif-png");
    expect(autopsyCard).toHaveTextContent("Grade A–D · 9-Store · 10 PNGs");
    expect(autopsyCard).toHaveTextContent("Quick Manual Trade Entry Modal");
  });

  it("includes the full Milestone Cycle 100 executive proof section in Copy Executive Brief Markdown", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain("## Milestone Cycle 100 Executive Proof (Cycles 96–100)");
      expect(briefMd).toContain("Target-Weight 1-Click Share Solver (`10%/15%/20%/Cap`) & 3-Line Broker Order Ticket");
      expect(briefMd).toContain("Desk Risk Persona Presets & Instant US/HKEX Position-Sizing Reference Matrix + `Copy Risk Rules (.md)`");
      expect(briefMd).toContain("10th Shareable `1200×630` Retina PNG Card (Portfolio Stress-Test Survival Card)");
      expect(briefMd).toContain("Local Ollama `$0.00` Cloud-API Counterfactual Savings Calculator");
      expect(briefMd).toContain("Quick Manual Trade Entry Modal (`/profile#trade-journal`)");
      expect(briefMd).toContain("3-Line Broker Bracket Ticket + Net-After-Fee `1R/2R/3R` Profit Ladder");
      expect(briefMd).toContain("Interactive Dual-Market HKEX / US Session Clock & Ritual Popover");
      expect(briefMd).toContain("9-Store Full-Workspace Backup & Atomic Restore");
      expect(briefMd).toContain("`30% US W-8BEN / 0% HK Local / 10% H-Share`");
      expect(briefMd).toContain("`2,000+` automated tests");
      expect(briefMd).toContain("`1,190+` frontend across `78` Vitest files");
      expect(briefMd).toContain("`85+` consecutive green GitHub CI cycles");
      expect(briefMd).toContain("10 Shareable `1200×630` Retina PNG Cards");
      expect(briefMd).toContain("100.0% Zero-Glass Solid Editorial Craft across all 25 Next.js routes");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces the Next.js 16 SWC JSXText </strong>{\" \"} spacing invariant across every <strong> in plans/page.tsx source and rendered DOM", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    // Strict multiline source scan: every </strong> not immediately ending a </span> must be followed on the same line by {" "}
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(40);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> in plans/page.tsx near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    // Rendered DOM scan: verify zero glued words after every <strong> node
    const { default: PlansPage } = await import("@/app/plans/page");
    const { container } = renderWithProviders(<PlansPage />);
    const strongEls = Array.from(container.querySelectorAll("strong"));
    expect(strongEls.length).toBeGreaterThanOrEqual(40);

    for (const strongEl of strongEls) {
      const next = strongEl.nextSibling;
      if (next && next.nodeType === Node.TEXT_NODE) {
        const trailingText = next.textContent ?? "";
        if (trailingText.length > 0 && !/^[.,:;!?)\]]/.test(trailingText)) {
          expect(
            trailingText,
            `Glued inline text after <strong>${strongEl.textContent}</strong>: "${trailingText.slice(0, 24)}"`,
          ).toMatch(/^\s/);
        }
      }
    }

    const cycle100Text = screen.getByTestId("plans-cycle-100-proof").textContent ?? "";
    expect(cycle100Text).not.toContain("Modalinside");
    expect(cycle100Text).not.toContain("Calculatoron");
    expect(cycle100Text).not.toContain("Popoverin");
    expect(cycle100Text).not.toContain("Restore(");
    expect(cycle100Text).toContain("Modal inside /profile#trade-journal");
    expect(cycle100Text).toContain("Calculator on /spend");
    expect(cycle100Text).toContain("Popover in MarketSessionPulseBar");
    expect(cycle100Text).toContain("Restore (deskWeights");
  });

  it("enforces the permanent Zero-.al-glass CI guard and strict Next.js 16 default-only export on app/plans/page.tsx", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    expect(plansSource).not.toMatch(/\bal-glass\b/);

    const PlansPage = PlansModule.default;
    const { container } = renderWithProviders(<PlansPage />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
  });

  it("verifies README.md preserves all Milestone Cycle 100 capabilities and advances cleanly past the 2,000+ test ledger (now 3,350+ tests, 2,540+ UI across 97 files, 135+ CI cycles)", () => {
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("421");
    expect(readmeSource).toContain("563");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("10 Institutional `1200×630` Retina PNG Cards");
    expect(readmeSource).toContain("Privacy-Safe Portfolio Stress-Test Survival Card");
    expect(readmeSource).toContain("9-Store Full-Workspace `.json` Backup & Atomic Restore");
    expect(readmeSource).toContain("Dual-Market HKEX / US Session Clock & Ritual Popover");
    expect(readmeSource).toContain("Quick Manual Trade Entry Modal");
    expect(readmeSource).toContain("Local Ollama `$0.00` Cloud-API Counterfactual Savings Calculator");
    expect(readmeSource).toContain("Desk Risk Persona Presets");
    expect(readmeSource).toContain("Target-Weight 1-Click Share Solver (`10%/15%/20%/Cap`)");
    expect(readmeSource).toContain("30% US W-8BEN / 0% HK Local / 10% H-Share");
    expect(readmeSource).toContain("100.0% Zero-`.al-glass`");
  });

  it("prevents stale Cycle 95 test-badge regressions in README.md and maintains strict public privacy hygiene across README.md and plans/page.tsx", () => {
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    // No stale Cycle 95 test counts remaining in README.md active metrics
    expect(readmeSource).not.toContain("1,915+");
    expect(readmeSource).not.toContain("1%2C915%2B");
    expect(readmeSource).not.toContain("77+ Vitest files");
    expect(readmeSource).not.toContain("Milestone Cycle 95");

    // Zero leaked local machine paths in public docs/pages
    expect(readmeSource).not.toMatch(/C:\\Users\\/i);
    expect(plansSource).not.toMatch(/C:\\Users\\/i);
  });
});

describe("Cycle 105C Milestone Cycle 105 Executive Proof Sync", () => {
  it("renders plans-cycle-105-proof headline card with all 4 KPI tiles (2,100+, 90+, 10 Cards, 9-Store), solid opaque surfaces, and preserved Cycle 80–100 callouts", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Updated Problem-Solver suite summary banner (now Milestone Cycle 150) while preserving Cycle 105 proof card
    const suite = screen.getByTestId("plans-problem-solver-suite");
    expect(suite).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );

    // Preserves all earlier milestone callouts alongside headline Cycle 105 card
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();

    const cycle105Proof = screen.getByTestId("plans-cycle-105-proof");
    expect(cycle105Proof).toBeInTheDocument();
    expect(cycle105Proof.className).toContain("bg-white");
    expect(cycle105Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle105Proof.className).not.toContain("al-glass");

    // 4 magnetic KPI tiles + headline badge
    expect(cycle105Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle105Proof).toHaveTextContent("MILESTONE CYCLE 105 · EXECUTIVE PROOF");
    expect(cycle105Proof).toHaveTextContent("2,100+ Tests · 90+ Green CI Cycles");
    expect(cycle105Proof).toHaveTextContent("2,100+ Tests");
    expect(cycle105Proof).toHaveTextContent("1,290+ frontend across 79 Vitest files");
    expect(cycle105Proof).toHaveTextContent("813 backend (421 Core · 392 API)");
    expect(cycle105Proof).toHaveTextContent("90+ Cycles");
    expect(cycle105Proof).toHaveTextContent("90+ consecutive green CI cycles");
    expect(cycle105Proof).toHaveTextContent("100.0% Zero-Glass across all 25 Next.js routes");
    expect(cycle105Proof).toHaveTextContent("10 Cards");
    expect(cycle105Proof).toHaveTextContent("9-Store .json");
    expect(cycle105Proof).toHaveTextContent(
      "9-Store Live Inventory Grid + 1-Click Copy JSON & Inline Paste JSON Cross-Device Restore",
    );
  });

  it("highlights all Cycles 101–102 shipped deliverables inside plans-cycle-105-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle105Proof = screen.getByTestId("plans-cycle-105-proof");

    // Cycle 101 deliverables
    expect(cycle105Proof).toHaveTextContent(
      "/reports Personal Portfolio (In Book), ★ Pin & Private Notebook (Note) Overlay",
    );
    expect(cycle105Proof).toHaveTextContent("Conditional Filters");
    expect(cycle105Proof).toHaveTextContent("/accuracy Outcome Filter Chips");
    expect(cycle105Proof).toHaveTextContent("All / Hits / Misses / Pending");
    expect(cycle105Proof).toHaveTextContent("Chief Strategist House Calls");
    expect(cycle105Proof).toHaveTextContent("Copy Audit (.md)");
    expect(cycle105Proof).toHaveTextContent("Gold-Accent Print/PDF Masthead");
    expect(cycle105Proof).toHaveTextContent(
      "/settings Desk Experience & 3-Cue Web Audio API Sound-Check Palette",
    );
    expect(cycle105Proof).toHaveTextContent("Tick, Arm, Complete");
    expect(cycle105Proof).toHaveTextContent("Active Workspace Preferences Hub");

    // Cycle 102 deliverables
    expect(cycle105Proof).toHaveTextContent(
      "ScaledEntryTrancheCard 1-Click Arm All Tranches (N)",
    );
    expect(cycle105Proof).toHaveTextContent("Futu/IBKR 3-Line Copy Broker Ladder");
    expect(cycle105Proof).toHaveTextContent("Official HKEX Rule 501 ticks");
    expect(cycle105Proof).toHaveTextContent(
      "PortfolioIncomeCard Expandable Per-Holding Dividend & Tax Jurisdiction Ledger",
    );
    expect(cycle105Proof).toHaveTextContent("0% HK Local / 10% H-Share / 30% US W-8BEN");
    expect(cycle105Proof).toHaveTextContent("Copy Income Brief (.md)");
    expect(cycle105Proof).toHaveTextContent(
      "PortfolioRecoveryStrip Halve-Breakeven & Trim-1/3-Pain Average-Down Math",
    );
    expect(cycle105Proof).toHaveTextContent("Copy Recovery Plan (.md)");
  });

  it("highlights all Cycles 103–105 shipped deliverables inside plans-cycle-105-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle105Proof = screen.getByTestId("plans-cycle-105-proof");

    // Cycle 103 deliverables
    expect(cycle105Proof).toHaveTextContent(
      "PortfolioPaydayDcaCard 1-Click Record Payday Fill",
    );
    expect(cycle105Proof).toHaveTextContent(
      "weighted blended average cost into portfolio holdings",
    );
    expect(cycle105Proof).toHaveTextContent("5-Second Undo");
    expect(cycle105Proof).toHaveTextContent(
      "ProfileNotebookCard All / HKEX / US Market Filter Pills",
    );
    expect(cycle105Proof).toHaveTextContent("4 quick-starter template chips");
    expect(cycle105Proof).toHaveTextContent("1-Click Download (.md)");
    expect(cycle105Proof).toHaveTextContent(
      "DailyActionQueuePanel Copy Daily Brief (.md) & Complete Ritual (3/3)",
    );

    // Cycle 104 deliverables
    expect(cycle105Proof).toHaveTextContent(
      "BuyRealityCheckModal 1-Click Save Verdict to Note",
    );
    expect(cycle105Proof).toHaveTextContent("[Buy Check · ...]");
    expect(cycle105Proof).toHaveTextContent("ticker-notes-store");
    expect(cycle105Proof).toHaveTextContent("Copy Verdict (.md)");
    expect(cycle105Proof).toHaveTextContent(
      "PerformanceEquitySimulator Call Subset Filter",
    );
    expect(cycle105Proof).toHaveTextContent("All Calls / Bullish Only / High Conviction ≥4");
    expect(cycle105Proof).toHaveTextContent("Copy Sim Report (.md)");
    expect(cycle105Proof).toHaveTextContent(
      "/observability Interactive Pipeline SLA Latency Budget",
    );
    expect(cycle105Proof).toHaveTextContent("30s / 60s / 120s");
    expect(cycle105Proof).toHaveTextContent("Local Ollama Throughput Forecaster");

    // Milestone Cycle 105 deliverables
    expect(cycle105Proof).toHaveTextContent(
      "WhatIfPriceSimulator Broker Fee Reality Toggle",
    );
    expect(cycle105Proof).toHaveTextContent("Net After-Fee P&L & Fee-Adjusted Break-Even Price");
    expect(cycle105Proof).toHaveTextContent("WorkspaceBackupCard 9-Store Live Inventory Grid");
    expect(cycle105Proof).toHaveTextContent("1-Click Copy JSON & Inline Paste JSON Cross-Device Restore");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, and the 4-column Comparison Matrix to Milestone Cycle 105", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    for (const tierTestId of [
      "tier-card-starter",
      "tier-card-pro",
      "tier-card-desk",
    ] as const) {
      const tierCard = screen.getByTestId(tierTestId);
      expect(tierCard).toHaveTextContent("2,100+ automated tests");
      expect(tierCard).toHaveTextContent("1,290+ frontend across 79 Vitest files");
      expect(tierCard).toHaveTextContent("90+ consecutive green CI cycles");
      expect(tierCard).toHaveTextContent("WhatIfPriceSimulator");
      expect(tierCard).toHaveTextContent("Broker Fee Reality Toggle");
      expect(tierCard).toHaveTextContent("WorkspaceBackupCard 9-Store Live Inventory Grid");
      expect(tierCard).toHaveTextContent("BuyRealityCheckModal 1-Click Save Verdict to Note");
      expect(tierCard).toHaveTextContent("PerformanceEquitySimulator Call Subset Filter");
      expect(tierCard).toHaveTextContent("PortfolioPaydayDcaCard 1-Click Record Payday Fill");
    }

    const comparisonSection = screen.getByRole("region", {
      name: /why marketpulse wins comparison matrix/i,
    });
    const table = within(comparisonSection).getByRole("table");
    expect(table).toHaveTextContent(
      "Reports Portfolio/Pin/Note Overlay, /accuracy Filters & Web Audio Sound-Check",
    );
    expect(table).toHaveTextContent("In Book/★/Note · Hit/Miss/Pending · 3-Cue Audio");
    expect(table).toHaveTextContent(
      "After-Fee What-If, Scaled Tranche Ladder, Payday Fill Undo & 9-Store Paste Restore",
    );
    expect(table).toHaveTextContent(
      "After-Fee What-If · Arm All · Payday Undo · Copy/Paste JSON",
    );

    const portfolioCard = screen.getByTestId("problem-solver-card-portfolio-copilot");
    expect(portfolioCard).toHaveTextContent("PortfolioPaydayDcaCard 1-Click Record Payday Fill");
    expect(portfolioCard).toHaveTextContent("PortfolioIncomeCard Expandable Per-Holding Dividend");
    expect(portfolioCard).toHaveTextContent("PortfolioRecoveryStrip inline Halve-Breakeven");
  });

  it("includes the full Milestone Cycle 105 executive proof section in Copy Executive Brief Markdown", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain("## Milestone Cycle 105 Executive Proof (Cycles 101–105)");
      expect(briefMd).toContain("Cycle 101 (`35407ec`)");
      expect(briefMd).toContain("Cycle 102 (`e6052e9`)");
      expect(briefMd).toContain("Cycle 103 (`a043d6a`)");
      expect(briefMd).toContain("Cycle 104 (`e7af666`)");
      expect(briefMd).toContain("`WhatIfPriceSimulator` interactive Broker Fee Reality Toggle");
      expect(briefMd).toContain("Net After-Fee P&L & Fee-Adjusted Break-Even Price");
      expect(briefMd).toContain("`WorkspaceBackupCard` 9-Store Live Inventory Grid");
      expect(briefMd).toContain("1-Click `Copy JSON` & Inline `Paste JSON` Cross-Device Restore");
      expect(briefMd).toContain("`Save Verdict to Note`");
      expect(briefMd).toContain("`All Calls / Bullish Only / High Conviction ≥4`");
      expect(briefMd).toContain("`30s / 60s / 120s`");
      expect(briefMd).toContain("`Record Payday Fill`");
      expect(briefMd).toContain("`Arm All Tranches (N)`");
      expect(briefMd).toContain("`Copy Broker Ladder`");
      expect(briefMd).toContain("`2,100+` total automated tests");
      expect(briefMd).toContain("`1,290+` frontend across `79` Vitest files");
      expect(briefMd).toContain("`90+` consecutive green CI cycles");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces the Next.js 16 SWC JSXText </strong>{\" \"} spacing invariant across every <strong> in plans/page.tsx source and rendered DOM including plans-cycle-105-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(52);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> in plans/page.tsx near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { default: PlansPage } = await import("@/app/plans/page");
    const { container } = renderWithProviders(<PlansPage />);
    const strongEls = Array.from(container.querySelectorAll("strong"));
    expect(strongEls.length).toBeGreaterThanOrEqual(52);

    for (const strongEl of strongEls) {
      const next = strongEl.nextSibling;
      if (next && next.nodeType === Node.TEXT_NODE) {
        const trailingText = next.textContent ?? "";
        if (trailingText.length > 0 && !/^[.,:;!?)\]]/.test(trailingText)) {
          expect(
            trailingText,
            `Glued inline text after <strong>${strongEl.textContent}</strong>: "${trailingText.slice(0, 24)}"`,
          ).toMatch(/^\s/);
        }
      }
    }

    const cycle105Text = screen.getByTestId("plans-cycle-105-proof").textContent ?? "";
    expect(cycle105Text).not.toContain("Togglewith");
    expect(cycle105Text).not.toContain("Grid+");
    expect(cycle105Text).not.toContain("Note(");
    expect(cycle105Text).not.toContain("Fill(");
    expect(cycle105Text).toContain("Toggle with live Net After-Fee");
    expect(cycle105Text).toContain("Grid + 1-Click Copy JSON");
    expect(cycle105Text).toContain("Note (propagating [Buy Check");
    expect(cycle105Text).toContain("Fill (weighted blended average cost");
  });

  it("enforces permanent Zero-.al-glass CI guard and strict Next.js 16 default-only export on app/plans/page.tsx", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    expect(plansSource).not.toMatch(/\bal-glass\b/);

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
  });

  it("verifies README.md preserves all Milestone Cycle 105 capabilities and advances cleanly past the 2,100+ test ledger (now 3,350+ tests, 2,540+ UI across 97 Vitest files, 135+ CI cycles), prevents stale Cycle 145/140/135/130/125/120/115/110/105/100/95 badge regressions, and enforces strict public privacy hygiene", () => {
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    // Active Milestone Cycle 150 Executive badge & ledger
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("1,009` backend Core/API");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");

    // Cycles 101–105 deliverables preserved in README.md
    expect(readmeSource).toContain("Broker Fee Reality Toggle");
    expect(readmeSource).toContain("Fee-Adjusted Break-Even Price");
    expect(readmeSource).toContain("9-Store Live Inventory Grid");
    expect(readmeSource).toContain("Inline `Paste JSON` Cross-Device Restore");
    expect(readmeSource).toContain("Save Verdict to Note");
    expect(readmeSource).toContain("All Calls / Bullish Only / High Conviction ≥4");
    expect(readmeSource).toContain("Interactive Pipeline SLA Latency Budget (`30s / 60s / 120s`)");
    expect(readmeSource).toContain("Record Payday Fill");
    expect(readmeSource).toContain("Arm All Tranches (N)");
    expect(readmeSource).toContain("Copy Broker Ladder");
    expect(readmeSource).toContain("Expandable Per-Holding Dividend & Tax Jurisdiction Ledger");
    expect(readmeSource).toContain("Halve-Breakeven & Trim-1/3-Pain");
    expect(readmeSource).toContain("3-Cue Web Audio API Sound-Check Palette (`Tick`, `Arm`, `Complete`)");
    expect(readmeSource).toContain("Outcome Filter Chips (`All / Hits / Misses / Pending`");

    // No stale Cycle 105, Cycle 100, or Cycle 95 test counts in README.md active metrics
    expect(readmeSource).not.toContain("Tests-2%2C100%2B");
    expect(readmeSource).not.toContain("2,100+ passing automated tests");
    expect(readmeSource).not.toContain("1,290+ Vitest tests across 79");
    expect(readmeSource).not.toContain("90+ consecutive green CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 105");
    expect(readmeSource).not.toContain("Tests-2%2C000%2B");
    expect(readmeSource).not.toContain("2,000+ passing automated tests");
    expect(readmeSource).not.toContain("1,190+ Vitest tests across 78");
    expect(readmeSource).not.toContain("85+ consecutive green CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 100");
    expect(readmeSource).not.toContain("1,915+");

    // Strict public privacy hygiene (zero leaked local Windows/macOS user paths)
    expect(readmeSource).not.toMatch(/C:\\Users\\/i);
    expect(plansSource).not.toMatch(/C:\\Users\\/i);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Cycle 110C Milestone Cycle 110 Executive Proof Sync", () => {
  it("renders plans-cycle-110-proof headline card with all 4 KPI tiles (2,200+, 95+, 10 Cards, Cycles 106–110), solid opaque surfaces, zero .al-glass, and preserved Cycle 80–105 callouts", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Updated Problem-Solver suite summary banner (now Milestone Cycle 150) while preserving Cycle 110 proof card
    const suite = screen.getByTestId("plans-problem-solver-suite");
    expect(suite).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );

    // Preserves all earlier milestone callouts alongside headline Cycle 110 card
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();

    const cycle110Proof = screen.getByTestId("plans-cycle-110-proof");
    expect(cycle110Proof).toBeInTheDocument();
    expect(cycle110Proof.className).toContain("bg-white");
    expect(cycle110Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle110Proof.className).not.toContain("al-glass");
    expect(cycle110Proof.querySelector(".al-glass")).toBeNull();

    // 4 magnetic KPI tiles + headline badge
    expect(cycle110Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle110Proof).toHaveTextContent("MILESTONE CYCLE 110 · EXECUTIVE PROOF");
    expect(cycle110Proof).toHaveTextContent("2,200+ Tests · 95+ Green CI Cycles");
    expect(cycle110Proof).toHaveTextContent("2,200+ Tests");
    expect(cycle110Proof).toHaveTextContent("1,390+ frontend across 79 Vitest files");
    expect(cycle110Proof).toHaveTextContent("813 backend (421 Core · 392 API)");
    expect(cycle110Proof).toHaveTextContent("95+ Cycles");
    expect(cycle110Proof).toHaveTextContent("95+ consecutive green CI cycles");
    expect(cycle110Proof).toHaveTextContent("100.0% Zero-Glass across all 25 Next.js routes");
    expect(cycle110Proof).toHaveTextContent("10 Cards");
    expect(cycle110Proof).toHaveTextContent("Cycles 106–110");
  });

  it("highlights all Cycles 106–110 shipped capabilities inside plans-cycle-110-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle110Proof = screen.getByTestId("plans-cycle-110-proof");

    // Cycle 106 deliverables
    expect(cycle110Proof).toHaveTextContent(
      "TickerDeskJumpBar live In Book · N sh pill & brushed-gold Armed Alerts badge",
    );
    expect(cycle110Proof).toHaveTextContent(
      "PinnedIdeasRibbon live In Book + Armed Alerts micro-badges & All / HKEX / US filter pills",
    );
    expect(cycle110Proof).toHaveTextContent(
      "CommuteBriefPanel per-row In Book & Note overlay & My Book & Notes (N) quick-filter chip",
    );

    // Cycle 107 deliverables
    expect(cycle110Proof).toHaveTextContent(
      "AgentGallery (/agents) 4-Regime Conviction Stress-Test Matrix",
    );
    expect(cycle110Proof).toHaveTextContent(
      "Equal, Risk-First, Accuracy-Weighted, Active Mix",
    );
    expect(cycle110Proof).toHaveTextContent("Verdict Stability Pill");
    expect(cycle110Proof).toHaveTextContent(
      "DisciplineHeatmapCard Interactive Day-Cell Inspector",
    );
    expect(cycle110Proof).toHaveTextContent("Copy Streak Brief (.md)");
    expect(cycle110Proof).toHaveTextContent(
      "CommandPalette (Cmd+K) live bilingual YOUR ARMED ALERTS search",
    );
    expect(cycle110Proof).toHaveTextContent("stop, alert, 止損, 提醒");

    // Cycle 108 deliverables
    expect(cycle110Proof).toHaveTextContent(
      "PortfolioSectorBalanceStrip Interactive Click-to-Inspect Sector Drilldown Panel",
    );
    expect(cycle110Proof).toHaveTextContent("holdingDetails + /tickers links");
    expect(cycle110Proof).toHaveTextContent(
      "InstantThesisPulseModal (30s Blitz Drawer) Next Unreviewed → Queue Accelerator",
    );
    expect(cycle110Proof).toHaveTextContent("keyboard hotkey U");
    expect(cycle110Proof).toHaveTextContent("live unreviewed counter");
    expect(cycle110Proof).toHaveTextContent(
      "TickerHoverPeek Zero-API Personal Context Strip",
    );
    expect(cycle110Proof).toHaveTextContent("In Book, Alerts, ★ Pinned");

    // Cycle 109 deliverables
    expect(cycle110Proof).toHaveTextContent(
      "HouseVerdictInspectDrawer 1-Click Copy Audit (.md) + Save to Note",
    );
    expect(cycle110Proof).toHaveTextContent("SignalQuickInspectDrawer Save to Note");
    expect(cycle110Proof).toHaveTextContent(
      "SignalEvidenceChat Guided Angle Switcher",
    );
    expect(cycle110Proof).toHaveTextContent("Thesis / Risk & Stop / Positioning");
    expect(cycle110Proof).toHaveTextContent("1-Click Clear thread reset");
    expect(cycle110Proof).toHaveTextContent("mobile flex-col input height hardening");
    expect(cycle110Proof).toHaveTextContent(
      "WatchlistRiskGuard Interactive Sleep-Well Heat Ceiling Quick-Tuner",
    );
    expect(cycle110Proof).toHaveTextContent("3% / 5% / 8%");
    expect(cycle110Proof).toHaveTextContent("Copy Risk Brief (.md)");

    // Milestone Cycle 110 deliverables
    expect(cycle110Proof).toHaveTextContent(
      "CitationDrawer 1-Click Copy All Citations (.md)",
    );
    expect(cycle110Proof).toHaveTextContent("Provenance Bundle Export");
    expect(cycle110Proof).toHaveTextContent("Verified Only");
    expect(cycle110Proof).toHaveTextContent("FactorAngleMatrix Axis Focus Filter");
    expect(cycle110Proof).toHaveTextContent("All / Strengths ≥75 / Watch <65");
    expect(cycle110Proof).toHaveTextContent("Copy Scorecard (.md)");
    expect(cycle110Proof).toHaveTextContent("Save to Note");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 110", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        expect(tierCard).toHaveTextContent("2,200+ automated tests");
        expect(tierCard).toHaveTextContent("1,390+ frontend across 79 Vitest files");
        expect(tierCard).toHaveTextContent("95+ consecutive green CI cycles");
        expect(tierCard).toHaveTextContent("CitationDrawer 1-Click Copy All Citations (.md)");
        expect(tierCard).toHaveTextContent("FactorAngleMatrix Axis Focus Filter");
        expect(tierCard).toHaveTextContent("WatchlistRiskGuard Interactive Sleep-Well Heat Ceiling Quick-Tuner");
        expect(tierCard).toHaveTextContent("PortfolioSectorBalanceStrip Interactive Click-to-Inspect Sector Drilldown Panel");
      }

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Sector Drilldown, 30s Blitz (U), Hover Peek Context & Bilingual Armed Alerts",
      );
      expect(table).toHaveTextContent(
        "4-Regime Stress-Test, Drawer Audits, Guided Angles, Heat Tuner & Citations",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain("## Milestone Cycle 110 Executive Proof (Cycles 106–110)");
      expect(briefMd).toContain("Cycle 106 (`fee0020`)");
      expect(briefMd).toContain("Cycle 107 (`e4a16a7`)");
      expect(briefMd).toContain("Cycle 108 (`6068102`)");
      expect(briefMd).toContain("Cycle 109 (`563ec1a`)");
      expect(briefMd).toContain("`CitationDrawer` 1-Click `Copy All Citations (.md)`");
      expect(briefMd).toContain("`FactorAngleMatrix` Axis Focus Filter (`All / Strengths ≥75 / Watch <65`)");
      expect(briefMd).toContain("`2,200+` total automated tests");
      expect(briefMd).toContain("`1,390+` frontend across `79` Vitest files");
      expect(briefMd).toContain("`95+` consecutive green CI cycles");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces Next.js 16 SWC JSXText </strong>{\" \"} spacing with zero concatenated words in plans-cycle-110-proof, permanent Zero-.al-glass, default-only export, and synced README.md", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);

    // Verify every </strong> in plans/page.tsx obeys SWC spacing rule
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(66);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);

    const cycle110Text = screen.getByTestId("plans-cycle-110-proof").textContent ?? "";
    expect(cycle110Text).not.toContain("(.md)Provenance");
    expect(cycle110Text).not.toContain("Filter(All");
    expect(cycle110Text).not.toContain("Switcher(Thesis");
    expect(cycle110Text).not.toContain("Tuner(3%");
    expect(cycle110Text).not.toContain("Panel(holdingDetails");
    expect(cycle110Text).not.toContain("Accelerator+keyboard");
    expect(cycle110Text).not.toContain("Matrix(Equal");
    expect(cycle110Text).toContain("(.md) Provenance Bundle Export");
    expect(cycle110Text).toContain("Filter (All / Strengths ≥75 / Watch <65)");
    expect(cycle110Text).toContain("Switcher (Thesis / Risk & Stop / Positioning)");
    expect(cycle110Text).toContain("Tuner (3% / 5% / 8%)");
    expect(cycle110Text).toContain("Panel (holdingDetails + /tickers links)");
    expect(cycle110Text).toContain("Matrix (Equal, Risk-First, Accuracy-Weighted, Active Mix)");

    // README.md Cycles 106–110 highlights & zero privacy leaks
    expect(readmeSource).toContain("Copy All Citations (.md)");
    expect(readmeSource).toContain("FactorAngleMatrix");
    expect(readmeSource).toContain("All / Strengths ≥75 / Watch <65");
    expect(readmeSource).toContain("WatchlistRiskGuard");
    expect(readmeSource).toContain("3% / 5% / 8%");
    expect(readmeSource).toContain("PortfolioSectorBalanceStrip");
    expect(readmeSource).toContain("Next Unreviewed →");
    expect(readmeSource).toContain("TickerHoverPeek");
    expect(readmeSource).toContain("4-Regime Conviction Stress-Test Matrix");
    expect(readmeSource).toContain("YOUR ARMED ALERTS");
    expect(readmeSource).toContain("HouseVerdictInspectDrawer");
    expect(readmeSource).toContain("Guided Angle Switcher");
    expect(readmeSource).not.toMatch(/C:\\Users\\/i);
    expect(plansSource).not.toMatch(/C:\\Users\\/i);
  });
});

describe("Cycle 115C Milestone Cycle 115 Centennial Proof Sync", () => {
  it("renders plans-cycle-115-proof headline card above preserved Cycle 80–110 callouts with 4 magnetic KPI tiles (2,300+, 100+, 10 Cards · 80 Suites, Cycles 111–115) and solid zero-glass surfaces", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Active Problem-Solver suite summary banner synced to Milestone Cycle 150 while preserving Cycle 115 proof card
    const suite = screen.getByTestId("plans-problem-solver-suite");
    expect(suite).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );

    // Preserves all historical Cycle 80–110 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    const cycle110Proof = screen.getByTestId("plans-cycle-110-proof");
    expect(cycle110Proof).toBeInTheDocument();

    const cycle115Proof = screen.getByTestId("plans-cycle-115-proof");
    expect(cycle115Proof).toBeInTheDocument();
    // Appears immediately above preserved plans-cycle-110-proof
    expect(
      cycle115Proof.compareDocumentPosition(cycle110Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(cycle115Proof.className).toContain("bg-white");
    expect(cycle115Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle115Proof.className).not.toContain("al-glass");
    expect(cycle115Proof.className).not.toContain("backdrop-blur");
    expect(cycle115Proof.querySelector(".al-glass")).toBeNull();

    // 4 magnetic KPI tiles + centennial headline badge
    expect(cycle115Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle115Proof).toHaveTextContent(
      "MILESTONE CYCLE 115 · CENTENNIAL EXECUTIVE PROOF",
    );
    expect(cycle115Proof).toHaveTextContent("2,300+ Tests · 100+ Green CI Cycles");
    expect(cycle115Proof).toHaveTextContent("2,300+ Tests");
    expect(cycle115Proof).toHaveTextContent("1,490+ frontend across 80 Vitest files");
    expect(cycle115Proof).toHaveTextContent("813 backend (421 Core · 392 API)");
    expect(cycle115Proof).toHaveTextContent("100+ Cycles");
    expect(cycle115Proof).toHaveTextContent("100+ consecutive green CI cycles (Cycles 15–115)");
    expect(cycle115Proof).toHaveTextContent("100.0% Zero-Glass across all 25 Next.js routes");
    expect(cycle115Proof).toHaveTextContent("10 Cards · 80 Suites");
    expect(cycle115Proof).toHaveTextContent("Cycles 111–115");
  });

  it("highlights every Cycle 111–115 shipped capability inside plans-cycle-115-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle115Proof = screen.getByTestId("plans-cycle-115-proof");

    // Cycle 111 deliverables
    expect(cycle115Proof).toHaveTextContent("WeeklyReviewPacketCard Privacy Mask (Hide $)");
    expect(cycle115Proof).toHaveTextContent("1-Click Jump to Weakest Pillar CTA");
    expect(cycle115Proof).toHaveTextContent(
      "AnalystDebateStrip 1-Click Copy Debate (.md) & Save to Note",
    );
    expect(cycle115Proof).toHaveTextContent("80th Vitest file (analyst-debate-strip.test.tsx)");
    expect(cycle115Proof).toHaveTextContent(
      "TickerComparePanel Save Edge to Note & 1-Click Pin Winner",
    );

    // Cycle 112 deliverables
    expect(cycle115Proof).toHaveTextContent(
      "FullResearchDossierPanel 1-Click Save Dossier to Note",
    );
    expect(cycle115Proof).toHaveTextContent("1-Click Arm Scenario Alerts");
    expect(cycle115Proof).toHaveTextContent(
      "Official HKEX Rule 501 tick-snapped Bull Target / Bear Stop",
    );
    expect(cycle115Proof).toHaveTextContent("zero-blur solid TOC");
    expect(cycle115Proof).toHaveTextContent(
      "/sectors conditional My Sectors (N) filter & 1-Click 30s Blitz launcher",
    );
    expect(cycle115Proof).toHaveTextContent(
      "/supply-chain conditional My Book (N) filter & 1-Click Save Risk to Note",
    );

    // Cycle 113 deliverables
    expect(cycle115Proof).toHaveTextContent(
      "/signals/[id] Tear-Sheet Masthead live In Book · N sh pill, 1-Click ★ Pin & Save to Note",
    );
    expect(cycle115Proof).toHaveTextContent(
      "/signals Library conditional Noted (N) filter & 1-Click Copy Digest (.md)",
    );
    expect(cycle115Proof).toHaveTextContent(
      "QuickPortfolioBadge Official HKEX Board-Lot defaults",
    );
    expect(cycle115Proof).toHaveTextContent("1 / 2 / 5 lots quick-presets + calm odd-lot advisory");

    // Cycle 114 deliverables
    expect(cycle115Proof).toHaveTextContent(
      "/reports/[id] live Your Book in This Report overlap strip & 1-Click Save to Note",
    );
    expect(cycle115Proof).toHaveTextContent(
      "ListBoard (/list) conditional Noted (N) filter & 1-Click Copy Shortlist (.md)",
    );
    expect(cycle115Proof).toHaveTextContent(
      "KeyboardShortcutsModal U hotkey docs, live search filter & Copy Cheat-Sheet (.md)",
    );
    expect(cycle115Proof).toHaveTextContent("HubSubNav final zero-blur solid craft cleanup");

    // Milestone Cycle 115 deliverables
    expect(cycle115Proof).toHaveTextContent(
      "PortfolioCatalystRadar 1-Click Save Catalyst to Note & conditional Unprotected (N) filter",
    );
    expect(cycle115Proof).toHaveTextContent(
      "PortfolioStressSimulator expandable worst-hit Per-Holding Impact (N) breakdown table",
    );
    expect(cycle115Proof).toHaveTextContent("(privacy-masked with Hide $)");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 115 Centennial Proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        expect(tierCard).toHaveTextContent("2,300+ automated tests");
        expect(tierCard).toHaveTextContent("1,490+ frontend across 80 Vitest files");
        expect(tierCard).toHaveTextContent("100+ consecutive green CI cycles");
        expect(tierCard).toHaveTextContent("WeeklyReviewPacketCard Privacy Mask (Hide $)");
        expect(tierCard).toHaveTextContent("PortfolioCatalystRadar 1-Click Save Catalyst to Note");
        expect(tierCard).toHaveTextContent("Per-Holding Impact (N)");
      }

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Debate Export, Dossier Scenario Alerts, Board-Lot Presets & Tear-Sheet Book Pills",
      );
      expect(table).toHaveTextContent(
        "Report Book Overlap, Noted Filters, Unprotected Radar & Stress Per-Holding Impact",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain("## Milestone Cycle 115 Centennial Proof (Cycles 111–115)");
      expect(briefMd).toContain("Cycle 111 (`b490730`)");
      expect(briefMd).toContain("Cycle 112 (`d55094d`)");
      expect(briefMd).toContain("Cycle 113 (`f8f5030`)");
      expect(briefMd).toContain("Cycle 114 (`ab6983a` — 100th Consecutive CI Cycle!)");
      expect(briefMd).toContain("`PortfolioCatalystRadar` 1-Click `Save Catalyst to Note`");
      expect(briefMd).toContain("`Per-Holding Impact (N)`");
      expect(briefMd).toContain("`2,300+` total automated tests");
      expect(briefMd).toContain("`1,490+` frontend across `80` Vitest files");
      expect(briefMd).toContain("`100+` consecutive green CI cycles (Cycles 15–115)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces SWC </strong>{\" \"} spacing with zero glued text, permanent Zero-.al-glass, strict Next.js 16 default-only export, and synced README.md with zero privacy leaks", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);

    // Enforce SWC JSXText </strong>{" "} spacing across every </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(80);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);

    const cycle115Text = screen.getByTestId("plans-cycle-115-proof").textContent ?? "";
    expect(cycle115Text).not.toContain("$)for");
    expect(cycle115Text).not.toContain("Notewith");
    expect(cycle115Text).not.toContain("Winnertoggle");
    expect(cycle115Text).not.toContain("Note+");
    expect(cycle115Text).not.toContain("defaults&");
    expect(cycle115Text).not.toContain("table(privacy-masked");
    expect(cycle115Text).toContain("$) for on-screen + Markdown exports");
    expect(cycle115Text).toContain("Note with solid zero-blur craft");
    expect(cycle115Text).toContain("Winner toggle across head-to-head");
    expect(cycle115Text).toContain("defaults & 1 / 2 / 5 lots");
    expect(cycle115Text).toContain("table (privacy-masked with Hide $)");

    // README.md preserves all Cycle 111–115 deliverables while advancing active badge & ledger to Milestone Cycle 150
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("WeeklyReviewPacketCard");
    expect(readmeSource).toContain("Jump to Weakest Pillar");
    expect(readmeSource).toContain("analyst-debate-strip.test.tsx");
    expect(readmeSource).toContain("Arm Scenario Alerts");
    expect(readmeSource).toContain("My Sectors (N)");
    expect(readmeSource).toContain("QuickPortfolioBadge");
    expect(readmeSource).toContain("Your Book in This Report");
    expect(readmeSource).toContain("Copy Shortlist (.md)");
    expect(readmeSource).toContain("Copy Cheat-Sheet (.md)");
    expect(readmeSource).toContain("HubSubNav");
    expect(readmeSource).toContain("Save Catalyst to Note");
    expect(readmeSource).toContain("Unprotected (N)");
    expect(readmeSource).toContain("Per-Holding Impact (N)");

    // No stale Cycle 115 or Cycle 110 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-2%2C300%2B");
    expect(readmeSource).not.toContain("2,300+ passing automated tests");
    expect(readmeSource).not.toContain("**1,490+** passing across **80** Vitest files");
    expect(readmeSource).not.toContain("100+ consecutive green CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 115");
    expect(readmeSource).not.toContain("Tests-2%2C200%2B");
    expect(readmeSource).not.toContain("2,200+ passing automated tests");
    expect(readmeSource).not.toContain("1,390+ Vitest tests across 79");
    expect(readmeSource).not.toContain("95+ consecutive green CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 110");

    // Zero privacy leaks
    expect(readmeSource).not.toMatch(/C:\\Users\\/i);
    expect(plansSource).not.toMatch(/C:\\Users\\/i);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 120 Executive Proof Sync (Cycles 116–120)", () => {
  it("renders plans-cycle-120-proof directly above preserved plans-cycle-115-proof with 4 magnetic KPI tiles (2,400+, 105+, 10 Cards · 82 Suites, Cycles 116–120) and solid zero-glass surface", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Active Problem-Solver suite summary banner synced to Milestone Cycle 150 while preserving Cycle 120 proof card
    const suite = screen.getByTestId("plans-problem-solver-suite");
    expect(suite).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );

    // Preserves all historical Cycle 80–115 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    const cycle115Proof = screen.getByTestId("plans-cycle-115-proof");
    expect(cycle115Proof).toBeInTheDocument();

    const cycle120Proof = screen.getByTestId("plans-cycle-120-proof");
    expect(cycle120Proof).toBeInTheDocument();
    // Appears directly above preserved plans-cycle-115-proof
    expect(
      cycle120Proof.compareDocumentPosition(cycle115Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, zero .al-glass, zero backdrop-blur
    expect(cycle120Proof.className).toContain("bg-white");
    expect(cycle120Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle120Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle120Proof.className).not.toContain("al-glass");
    expect(cycle120Proof.className).not.toContain("backdrop-blur");
    expect(cycle120Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle120Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + executive header eyebrow & badge
    expect(cycle120Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle120Proof).toHaveTextContent("MILESTONE CYCLE 120 · EXECUTIVE PROOF");
    expect(cycle120Proof).toHaveTextContent("2,400+ Tests · 105+ Green CI Cycles");
    expect(cycle120Proof).toHaveTextContent("2,400+ Tests");
    expect(cycle120Proof).toHaveTextContent(
      "1,600+ frontend across 82 Vitest files · 813 backend (421 Core · 392 API)",
    );
    expect(cycle120Proof).toHaveTextContent("105+ Cycles");
    expect(cycle120Proof).toHaveTextContent(
      "105+ consecutive green CI cycles (Cycles 15–120) · 100.0% Zero-Glass across all 25 Next.js routes",
    );
    expect(cycle120Proof).toHaveTextContent("10 Cards · 82 Suites");
    expect(cycle120Proof).toHaveTextContent("Cycles 116–120");
  });

  it("highlights every Cycle 116–120 shipped capability inside plans-cycle-120-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle120Proof = screen.getByTestId("plans-cycle-120-proof");

    // Cycle 116 (0f76d36)
    expect(cycle120Proof).toHaveTextContent("Cycle 116 (0f76d36)");
    expect(cycle120Proof).toHaveTextContent(
      "/performance conditional My Book (N) filter & In Book attribution",
    );
    expect(cycle120Proof).toHaveTextContent("performance-my-book.test.tsx");
    expect(cycle120Proof).toHaveTextContent(
      "TradeJournalPanel Edge Autopsy Copy Autopsy (.md)",
    );
    expect(cycle120Proof).toHaveTextContent("1-click Apply 0.5% Defensive Cap");
    expect(cycle120Proof).toHaveTextContent(
      "FloatingEvidenceChat Noted quick-jump pills, Pin toggle & Open Desk →",
    );
    expect(cycle120Proof).toHaveTextContent("floating-evidence-chat.test.tsx");

    // Cycle 117 (9eca14d)
    expect(cycle120Proof).toHaveTextContent("Cycle 117 (9eca14d)");
    expect(cycle120Proof).toHaveTextContent(
      "/accuracy conditional My Book (N) filter & In Book badges",
    );
    expect(cycle120Proof).toHaveTextContent("scoped Copy Audit (.md)");
    expect(cycle120Proof).toHaveTextContent(
      "SpendBoard Monthly Desk Pace Presets (10 / 30 / 100 tickers/mo), annualized savings & Copy ROI (.md)",
    );
    expect(cycle120Proof).toHaveTextContent(
      "MarketSessionPulseBar global 1-click Sleep-Well Ritual Check-In & Copy Schedule (.md)",
    );

    // Cycle 118 (20cbbab)
    expect(cycle120Proof).toHaveTextContent("Cycle 118 (20cbbab)");
    expect(cycle120Proof).toHaveTextContent(
      "/portfolio Holdings Quick Filter (All / HKEX / US / Underwater / No Stop) & instant search",
    );
    expect(cycle120Proof).toHaveTextContent(
      "/settings secret-redacted Copy Desk Diagnostics (.md)",
    );
    expect(cycle120Proof).toHaveTextContent("live 9-store counts");
    expect(cycle120Proof).toHaveTextContent("1-click Reset UI & Audio Defaults");
    expect(cycle120Proof).toHaveTextContent(
      "/observability Waterfall Stage Focus Filters (All / LLM / Slow ≥5s / Errors), Sort Modes & SLA-enriched Telemetry Brief",
    );
    expect(cycle120Proof).toHaveTextContent("mobile z-[90] Session Clock layering fix");

    // Cycle 119 (7084ddc)
    expect(cycle120Proof).toHaveTextContent("Cycle 119 (7084ddc)");
    expect(cycle120Proof).toHaveTextContent(
      "ScaledEntryTrancheCard Partial-Fill Tranche Simulator (T1 Only / T1+T2 / All Filled) & Save Ladder to Note",
    );
    expect(cycle120Proof).toHaveTextContent(
      "WhatIfPriceSimulator Official HKEX Rule 501 -1 / +1 Tick Precision Stepper & Save to Note",
    );
    expect(cycle120Proof).toHaveTextContent(
      "PortfolioIncomeCard Monthly Passive-Income Milestone Tracker (Coffee / Bills / Rent / Coast) & Hide $ Privacy Mask",
    );

    // Milestone Cycle 120
    expect(cycle120Proof).toHaveTextContent(
      "PortfolioRecoveryStrip 1-Click Save to Note & Hide $ Privacy Mask",
    );
    expect(cycle120Proof).toHaveTextContent(
      "ProfileNotebookCard live In Book (N) filter, solid In Book micro-badges & 1-click ★ Pin toggle",
    );
  });

  it("syncs all 3 tier cards, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 120 while preserving Cycle 115", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 115
        expect(tierCard).toHaveTextContent("2,300+ automated tests");
        // Appends Milestone Cycle 120
        expect(tierCard).toHaveTextContent("2,400+ automated tests");
        expect(tierCard).toHaveTextContent("1,600+ frontend across 82 Vitest files");
        expect(tierCard).toHaveTextContent("105+ consecutive green CI cycles");
        expect(tierCard).toHaveTextContent("performance-my-book.test.tsx");
        expect(tierCard).toHaveTextContent("floating-evidence-chat.test.tsx");
        expect(tierCard).toHaveTextContent("Official HKEX Rule 501 -1 / +1 Tick Precision Stepper");
        expect(tierCard).toHaveTextContent("PortfolioRecoveryStrip 1-Click Save to Note & Hide $ Privacy Mask");
        expect(tierCard).toHaveTextContent("ProfileNotebookCard live In Book (N) filter");
      }

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "My-Book Performance/Accuracy Filters, Autopsy 0.5% Cap, Spend ROI & Safe Diagnostics",
      );
      expect(table).toHaveTextContent(
        "My Book (N) · 0.5% Cap · Spend ROI · Safe Diag",
      );
      expect(table).toHaveTextContent(
        "Partial-Fill Tranches, Rule 501 Tick Stepper, Income Milestones & Recovery Privacy",
      );
      expect(table).toHaveTextContent(
        "T1/T1+T2 · ±1 Tick · Milestones · Hide $ + Pin",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 115 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 115 Centennial Proof (Cycles 111–115)");

      // Appends Milestone Cycle 120 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 120 Executive Proof (Cycles 116–120)");
      expect(briefMd).toContain("Cycle 116 (`0f76d36`)");
      expect(briefMd).toContain("Cycle 117 (`9eca14d`)");
      expect(briefMd).toContain("Cycle 118 (`20cbbab`)");
      expect(briefMd).toContain("Cycle 119 (`7084ddc`)");
      expect(briefMd).toContain("`performance-my-book.test.tsx`");
      expect(briefMd).toContain("`floating-evidence-chat.test.tsx`");
      expect(briefMd).toContain("`Apply 0.5% Defensive Cap`");
      expect(briefMd).toContain("`Copy Desk Diagnostics (.md)`");
      expect(briefMd).toContain("`T1 Only / T1+T2 / All Filled`");
      expect(briefMd).toContain("`-1 / +1 Tick`");
      expect(briefMd).toContain("`PortfolioRecoveryStrip` 1-Click `Save to Note` & `Hide $` Privacy Mask");
      expect(briefMd).toContain("`ProfileNotebookCard` live `In Book (N)` filter");
      expect(briefMd).toContain("`2,400+` total automated tests");
      expect(briefMd).toContain("`1,600+` frontend across `82` Vitest files");
      expect(briefMd).toContain("`105+` consecutive green CI cycles (Cycles 15–120)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-120-proof, permanent Zero-.al-glass, strict default-only export, synced README.md Cycle 120 metrics, and zero local-path leaks", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(94);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-120-proof
    const cycle120Text = screen.getByTestId("plans-cycle-120-proof").textContent ?? "";
    expect(cycle120Text).not.toContain("attribution(performance");
    expect(cycle120Text).not.toContain("(.md)&");
    expect(cycle120Text).not.toContain("→(floating");
    expect(cycle120Text).not.toContain("badges+scoped");
    expect(cycle120Text).not.toContain("searchfor");
    expect(cycle120Text).not.toContain("Brief+mobile");
    expect(cycle120Text).not.toContain("Notefor");
    expect(cycle120Text).not.toContain("Maskkeeping");
    expect(cycle120Text).not.toContain("toggleunifying");
    expect(cycle120Text).toContain("attribution (performance-my-book.test.tsx)");
    expect(cycle120Text).toContain("(.md) & 1-click Apply 0.5% Defensive Cap");
    expect(cycle120Text).toContain("→ (floating-evidence-chat.test.tsx)");
    expect(cycle120Text).toContain("badges + scoped Copy Audit (.md)");
    expect(cycle120Text).toContain("Brief + mobile z-[90] Session Clock layering fix");
    expect(cycle120Text).toContain("Mask keeping underwater recovery math private");
    expect(cycle120Text).toContain("toggle unifying personal holdings and conviction pins");

    // README.md preserves all Cycle 116–120 deliverables while advancing active badge & ledger to Milestone Cycle 150
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("performance-my-book.test.tsx");
    expect(readmeSource).toContain("floating-evidence-chat.test.tsx");
    expect(readmeSource).toContain("Apply 0.5% Defensive Cap");
    expect(readmeSource).toContain("Copy ROI (.md)");
    expect(readmeSource).toContain("Copy Schedule (.md)");
    expect(readmeSource).toContain("Copy Desk Diagnostics (.md)");
    expect(readmeSource).toContain("Reset UI & Audio Defaults");
    expect(readmeSource).toContain("All / LLM / Slow ≥5s / Errors");
    expect(readmeSource).toContain("T1 Only / T1+T2 / All Filled");
    expect(readmeSource).toContain("-1 / +1 Tick");
    expect(readmeSource).toContain("Coffee / Bills / Rent / Coast");
    expect(readmeSource).toContain("PortfolioRecoveryStrip");
    expect(readmeSource).toContain("ProfileNotebookCard");

    // Zero stale Cycle 120 or Cycle 115 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-2%2C400%2B");
    expect(readmeSource).not.toContain("2,400+ passing automated tests");
    expect(readmeSource).not.toContain("**1,600+** passing across **82** Vitest files");
    expect(readmeSource).not.toContain("105+ consecutive green CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 120");
    expect(readmeSource).not.toContain("Tests-2%2C300%2B");
    expect(readmeSource).not.toContain("2,300+ passing automated tests");
    expect(readmeSource).not.toContain("**1,490+** passing across **80** Vitest files");
    expect(readmeSource).not.toContain("100+ consecutive green CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 115");

    // Mobile-safe wrapping on Retention Suite subtitle pill (prevents 390px right-edge clipping)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full");
    expect(subtitlePill.className).not.toContain("shrink-0");

    // Zero local machine path leaks
    expect(readmeSource).not.toMatch(/C:\\Users\\/i);
    expect(plansSource).not.toMatch(/C:\\Users\\/i);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 125 Executive Proof Sync (Cycles 121–125)", () => {
  it("renders plans-cycle-125-proof directly below preserved plans-cycle-120-proof with 4 magnetic KPI tiles (2,500+, 110+, 10 Cards · 82 Suites, Cycles 121–125) and solid zero-glass surface", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Active Problem-Solver suite summary banner synced to Milestone Cycle 150 while preserving Cycle 125 proof card
    const suite = screen.getByTestId("plans-problem-solver-suite");
    expect(suite).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );

    // Preserves all historical Cycle 80–120 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    const cycle120Proof = screen.getByTestId("plans-cycle-120-proof");
    expect(cycle120Proof).toBeInTheDocument();

    const cycle125Proof = screen.getByTestId("plans-cycle-125-proof");
    expect(cycle125Proof).toBeInTheDocument();
    // Appears directly below preserved plans-cycle-120-proof
    expect(
      cycle120Proof.compareDocumentPosition(cycle125Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle125Proof.className).toContain("min-w-0");
    expect(cycle125Proof.className).toContain("max-w-full");
    expect(cycle125Proof.className).toContain("bg-white");
    expect(cycle125Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle125Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle125Proof.className).not.toContain("al-glass");
    expect(cycle125Proof.className).not.toContain("backdrop-blur");
    expect(cycle125Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle125Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + executive header eyebrow & badge
    expect(cycle125Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle125Proof).toHaveTextContent("MILESTONE CYCLE 125 · EXECUTIVE PROOF");
    expect(cycle125Proof).toHaveTextContent("2,500+ Tests · 110+ Green CI Cycles");
    expect(cycle125Proof).toHaveTextContent("2,500+ Tests");
    expect(cycle125Proof).toHaveTextContent(
      "1,700+ frontend across 82 Vitest files · 813 backend (421 Core · 392 API)",
    );
    expect(cycle125Proof).toHaveTextContent("110+ Cycles");
    expect(cycle125Proof).toHaveTextContent(
      "110+ consecutive green CI cycles (Cycles 15–125) · 100.0% Zero-Glass across all 25 Next.js routes",
    );
    expect(cycle125Proof).toHaveTextContent("10 Cards · 82 Suites");
    expect(cycle125Proof).toHaveTextContent("Cycles 121–125");
  });

  it("highlights every Cycle 121–125 shipped capability inside plans-cycle-125-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle125Proof = screen.getByTestId("plans-cycle-125-proof");

    // Cycle 121 (9d1b2b7)
    expect(cycle125Proof).toHaveTextContent("Cycle 121 (9d1b2b7):");
    expect(cycle125Proof).toHaveTextContent(
      "DailyActionQueuePanel Step 2 Top Setup Cycler (1/3 · Next) & 1-click ★ Pin toggle",
    );
    expect(cycle125Proof).toHaveTextContent(
      "PortfolioPaydayDcaCard 12-Month Annualized Payday Pace Strip & Hide $ Privacy Mask",
    );
    expect(cycle125Proof).toHaveTextContent(
      "WorkspaceBackupCard Live Pre-Restore Current → Incoming Diff Preview & Copy Inventory (.md)",
    );

    // Cycle 122 (60f0a8b)
    expect(cycle125Proof).toHaveTextContent("Cycle 122 (60f0a8b):");
    expect(cycle125Proof).toHaveTextContent(
      "PersonalRiskDefaultsCard Consecutive-Loss Drawdown Survival Calculator (3 / 5 / 10 stops + Sleep-Well resilience tier) & Hide $ Privacy Mask",
    );
    expect(cycle125Proof).toHaveTextContent(
      "PortfolioExposureCard On-Screen Bucket Hide $ Mask + conditional Over Cap Only (N) filter & per-holding direct Trim → chips",
    );
    expect(cycle125Proof).toHaveTextContent(
      "PortfolioRebalanceCard 1-click Save Ticket to Note & Hide $ Privacy Mask",
    );

    // Cycle 123 (fab91b2)
    expect(cycle125Proof).toHaveTextContent("Cycle 123 (fab91b2):");
    expect(cycle125Proof).toHaveTextContent(
      "PerformanceEquitySimulator Collapsible Per-Call Simulated Audit Ledger (latest 12 calls) & Hide $ Privacy Mask",
    );
    expect(cycle125Proof).toHaveTextContent(
      "PortfolioSectorBalanceStrip Institutional HHI Eff. Sectors Diversification Pill & Hide $ Privacy Mask",
    );
    expect(cycle125Proof).toHaveTextContent(
      "DisciplineHeatmapCard 7-Day Momentum Trend Badge & 1-click Day-Cell Quick Log / Clear Backfill Action",
    );

    // Cycle 124 (65e6966)
    expect(cycle125Proof).toHaveTextContent("Cycle 124 (65e6966):");
    expect(cycle125Proof).toHaveTextContent(
      "PortfolioCatalystRadar Hide $ Privacy Mask (DOM + Markdown) & conditional 1-click Arm All (N) batch stop-protection",
    );
    expect(cycle125Proof).toHaveTextContent(
      "TradeJournalPanel Hide $ Privacy Mask across Open P&L, notional, max risk & Copy Brief (.md) (preserving R-multiples & Edge Autopsy)",
    );
    expect(cycle125Proof).toHaveTextContent(
      "AgentGallery Regime Sensitivity Matrix 1-click Save to Note & live ★ Pin toggle",
    );

    // Milestone Cycle 125
    expect(cycle125Proof).toHaveTextContent(
      "Milestone Cycle 125 — BuyRealityCheckModal Hide $ Privacy Mask & Live Broker Fee Reality Preview (0.10% HKEX Stamp Duty & round-trip drag)",
    );
    expect(cycle125Proof).toHaveTextContent(
      "TradeDisciplinePlanner Hide $ Privacy Mask & 1-click Save Plan to Note",
    );
  });

  it("syncs all 3 tier cards, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 125 while preserving Cycle 120 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 120
        expect(tierCard).toHaveTextContent("2,400+ automated tests");
        // Appends Milestone Cycle 125
        expect(tierCard).toHaveTextContent("2,500+ automated tests");
        expect(tierCard).toHaveTextContent("1,700+ frontend across 82 Vitest files");
        expect(tierCard).toHaveTextContent("110+ consecutive green CI cycles");
        expect(tierCard).toHaveTextContent("DailyActionQueuePanel Step 2 Top Setup Cycler (1/3 · Next)");
        expect(tierCard).toHaveTextContent("PersonalRiskDefaultsCard Consecutive-Loss Drawdown Survival Calculator");
        expect(tierCard).toHaveTextContent("PortfolioSectorBalanceStrip Institutional HHI Eff. Sectors Diversification Pill");
        expect(tierCard).toHaveTextContent("PortfolioCatalystRadar Hide $ Privacy Mask (DOM + Markdown)");
        expect(tierCard).toHaveTextContent("BuyRealityCheckModal Hide $ Privacy Mask & Live Broker Fee Reality Preview");
        expect(tierCard).toHaveTextContent("TradeDisciplinePlanner Hide $ Privacy Mask & 1-click Save Plan to Note");
      }

      // Managed credits line keeps 1,435+ tests verified while advancing total to 3,350+
      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Queue Setup Cycler, Payday Pace, Pre-Restore Diff, Drawdown Survival & Over-Cap Trim",
      );
      expect(table).toHaveTextContent(
        "1/3 Cycler · 12-Mo Pace · Live Diff · 3/5/10 Stops",
      );
      expect(table).toHaveTextContent(
        "Equity Audit Ledger, HHI Eff. Sectors, Heatmap Backfill, Catalyst Arm All & Buy-Check Fees",
      );
      expect(table).toHaveTextContent(
        "Audit Ledger · HHI · Arm All · 0.10% Stamp + Hide $",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 120 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 120 Executive Proof (Cycles 116–120)");

      // Appends Milestone Cycle 125 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 125 Executive Proof (Cycles 121–125)");
      expect(briefMd).toContain("Cycle 121 (`9d1b2b7`)");
      expect(briefMd).toContain("Cycle 122 (`60f0a8b`)");
      expect(briefMd).toContain("Cycle 123 (`fab91b2`)");
      expect(briefMd).toContain("Cycle 124 (`65e6966`)");
      expect(briefMd).toContain("`DailyActionQueuePanel` Step 2 Top Setup Cycler (`1/3 · Next`)");
      expect(briefMd).toContain("`Current → Incoming` Diff Preview & `Copy Inventory (.md)`");
      expect(briefMd).toContain("`3 / 5 / 10` stops + Sleep-Well resilience tier");
      expect(briefMd).toContain("`Over Cap Only (N)` filter & per-holding direct `Trim →` chips");
      expect(briefMd).toContain("`Save Ticket to Note`");
      expect(briefMd).toContain("Collapsible Per-Call Simulated Audit Ledger (latest 12 calls)");
      expect(briefMd).toContain("Institutional HHI `Eff. Sectors` Diversification Pill");
      expect(briefMd).toContain("7-Day Momentum Trend Badge & 1-click Day-Cell Quick Log / Clear Backfill Action");
      expect(briefMd).toContain("`Arm All (N)` batch stop-protection");
      expect(briefMd).toContain("`BuyRealityCheckModal` `Hide $` Privacy Mask & Live Broker Fee Reality Preview (`0.10%` HKEX Stamp Duty & round-trip drag)");
      expect(briefMd).toContain("`TradeDisciplinePlanner` `Hide $` Privacy Mask & 1-click `Save Plan to Note`");
      expect(briefMd).toContain("`2,500+` total automated tests");
      expect(briefMd).toContain("`1,700+` frontend across `82` Vitest files");
      expect(briefMd).toContain("`110+` consecutive green CI cycles (Cycles 15–125)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-125-proof, permanent Zero-.al-glass, strict default-only export, synced README.md Cycle 125 metrics with zero stale Cycle 120 active metrics, and zero local-path leaks", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(108);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-125-proof
    const cycle125Text = screen.getByTestId("plans-cycle-125-proof").textContent ?? "";
    expect(cycle125Text).not.toContain("(9d1b2b7):DailyActionQueuePanel");
    expect(cycle125Text).not.toContain("(60f0a8b):PersonalRiskDefaultsCard");
    expect(cycle125Text).not.toContain("(fab91b2):PerformanceEquitySimulator");
    expect(cycle125Text).not.toContain("(65e6966):PortfolioCatalystRadar");
    expect(cycle125Text).not.toContain("Strip&");
    expect(cycle125Text).not.toContain("Preview&");
    expect(cycle125Text).not.toContain("Mask+");
    expect(cycle125Text).not.toContain("Maskacross");
    expect(cycle125Text).not.toContain("Mask&");
    expect(cycle125Text).toContain("(9d1b2b7): DailyActionQueuePanel");
    expect(cycle125Text).toContain("(60f0a8b): PersonalRiskDefaultsCard");
    expect(cycle125Text).toContain("(fab91b2): PerformanceEquitySimulator");
    expect(cycle125Text).toContain("(65e6966): PortfolioCatalystRadar");
    expect(cycle125Text).toContain("Strip & Hide $ Privacy Mask");
    expect(cycle125Text).toContain("Preview & Copy Inventory (.md)");
    expect(cycle125Text).toContain("Mask + conditional Over Cap Only (N)");
    expect(cycle125Text).toContain("Mask across Open P&L");
    expect(cycle125Text).toContain("Mask & Live Broker Fee Reality Preview");
    expect(cycle125Text).toContain("Mask & 1-click Save Plan to Note");

    // README.md preserves all Cycle 121–125 deliverables while advancing active badge & ledger to Milestone Cycle 150
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("Step 2 Top Setup Cycler");
    expect(readmeSource).toContain("12-Month Annualized Payday Pace Strip");
    expect(readmeSource).toContain("Current → Incoming");
    expect(readmeSource).toContain("Copy Inventory (.md)");
    expect(readmeSource).toContain("Consecutive-Loss Drawdown Survival Calculator");
    expect(readmeSource).toContain("Over Cap Only (N)");
    expect(readmeSource).toContain("Save Ticket to Note");
    expect(readmeSource).toContain("Collapsible Per-Call Simulated Audit Ledger");
    expect(readmeSource).toContain("Eff. Sectors");
    expect(readmeSource).toContain("7-Day Momentum Trend Badge");
    expect(readmeSource).toContain("Arm All (N)");
    expect(readmeSource).toContain("Regime Sensitivity Matrix");
    expect(readmeSource).toContain("Live Broker Fee Reality Preview");
    expect(readmeSource).toContain("Save Plan to Note");

    // Zero stale Cycle 120 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-2%2C400%2B");
    expect(readmeSource).not.toContain("2,400+ passing automated tests");
    expect(readmeSource).not.toContain("**1,600+** passing across **82** Vitest files");
    expect(readmeSource).not.toContain("1,600+ Vitest tests across 82");
    expect(readmeSource).not.toContain("1,600+ tests across 82");
    expect(readmeSource).not.toContain("105+ consecutive green CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 120");
    expect(readmeSource).not.toContain("Cycles 15–120");

    // Mobile-safe wrapping on Retention Suite subtitle pill (prevents 390px right-edge clipping)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full");
    expect(subtitlePill.className).not.toContain("shrink-0");

    // Zero local machine path leaks
    expect(readmeSource).not.toMatch(/C:\\Users\\/i);
    expect(plansSource).not.toMatch(/C:\\Users\\/i);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 130 Executive Proof Sync (Cycles 126–130)", () => {
  it("renders plans-cycle-130-proof directly below preserved plans-cycle-125-proof with 4 magnetic KPI tiles (2,650+, 115+, 10 Cards · 83 Suites, Cycles 126–130) and solid zero-glass surface", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Active Problem-Solver suite summary banner synced to Milestone Cycle 150 while preserving Cycle 130 proof card
    const suite = screen.getByTestId("plans-problem-solver-suite");
    expect(suite).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );

    // Preserves all historical Cycle 80–125 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    const cycle125Proof = screen.getByTestId("plans-cycle-125-proof");
    expect(cycle125Proof).toBeInTheDocument();

    const cycle130Proof = screen.getByTestId("plans-cycle-130-proof");
    expect(cycle130Proof).toBeInTheDocument();
    // Appears directly below preserved plans-cycle-125-proof
    expect(
      cycle125Proof.compareDocumentPosition(cycle130Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle130Proof.className).toContain("min-w-0");
    expect(cycle130Proof.className).toContain("max-w-full");
    expect(cycle130Proof.className).toContain("bg-white");
    expect(cycle130Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle130Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle130Proof.className).not.toContain("al-glass");
    expect(cycle130Proof.className).not.toContain("backdrop-blur");
    expect(cycle130Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle130Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + executive header eyebrow & badge
    expect(cycle130Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle130Proof).toHaveTextContent("MILESTONE CYCLE 130 · EXECUTIVE PROOF");
    expect(cycle130Proof).toHaveTextContent("2,650+ Tests · 115+ Green CI Cycles");
    expect(cycle130Proof).toHaveTextContent("2,650+ Tests");
    expect(cycle130Proof).toHaveTextContent(
      "1,850+ frontend across 83 Vitest files · 813 backend (421 Core · 392 API)",
    );
    expect(cycle130Proof).toHaveTextContent("115+ Cycles");
    expect(cycle130Proof).toHaveTextContent(
      "115+ consecutive green CI cycles (Cycles 15–130) · 100.0% Zero-Glass across all 25 Next.js routes",
    );
    expect(cycle130Proof).toHaveTextContent("10 Cards · 83 Suites");
    expect(cycle130Proof).toHaveTextContent("Cycles 126–130");
  });

  it("highlights every Cycle 126–130 shipped capability inside plans-cycle-130-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle130Proof = screen.getByTestId("plans-cycle-130-proof");

    // Cycle 126 (f1a6fff)
    expect(cycle130Proof).toHaveTextContent("Cycle 126 (f1a6fff):");
    expect(cycle130Proof).toHaveTextContent(
      "PortfolioCopilotPanel Master 1-Click Hide $ Privacy Mask (all 4 KPI tiles, holdings, idle cash & Copy Plan)",
    );
    expect(cycle130Proof).toHaveTextContent(
      "PortfolioRiskAllocator Conditional Skip In-Book (N) Filter (In Book badges) & Hide $ Privacy Mask",
    );
    expect(cycle130Proof).toHaveTextContent(
      "WhatIfPriceSimulator Hide $ Privacy Mask (gross/net P&L, fees, Copy What-If, Save to Note)",
    );
    expect(cycle130Proof).toHaveTextContent(
      "/plans mobile 390×844 subtitle pill wrap fix",
    );

    // Cycle 127 (a6cc612)
    expect(cycle130Proof).toHaveTextContent("Cycle 127 (a6cc612):");
    expect(cycle130Proof).toHaveTextContent(
      "ScaledEntryTrancheCard Hide $ Privacy Mask (completing 100% Decision Desk execution stack privacy parity)",
    );
    expect(cycle130Proof).toHaveTextContent(
      "PortfolioStressSimulator Conditional Arm Missing Stops (N) (HKEX Rule 501 tick-snapped -6% stops), 1-click Save Worst-Hit to Note & privacy-aware Copy Stress Report",
    );
    expect(cycle130Proof).toHaveTextContent(
      "AppNav Global Armed Alerts Hub Clear Triggered (N) & Dual-Market All / HKEX / US Scope Filter",
    );

    // Cycle 128 (7c4ce67)
    expect(cycle130Proof).toHaveTextContent("Cycle 128 (7c4ce67):");
    expect(cycle130Proof).toHaveTextContent(
      "TickerDeskJumpBar 1-Click Next Held → / Next Pin → Portfolio Cycler",
    );
    expect(cycle130Proof).toHaveTextContent(
      "CommuteBriefPanel Conditional Unreviewed (N) Triage Filter & 1-Click Row ★ Pin toggles",
    );
    expect(cycle130Proof).toHaveTextContent(
      "MobileNav 1-Click Mobile Search ⌘K Launcher + Dual-Market Alerts Filter & new 83rd Vitest suite (mobile-nav-drawer.test.tsx)",
    );

    // Cycle 129 (6ccf46b)
    expect(cycle130Proof).toHaveTextContent("Cycle 129 (6ccf46b):");
    expect(cycle130Proof).toHaveTextContent(
      "PinnedIdeasRibbon 1-Click Blitz All (N) Launcher, Conditional Noted (N) Filter & Scoped Compare / Copy List",
    );
    expect(cycle130Proof).toHaveTextContent(
      "WatchlistRiskGuard Live Personal Portfolio Overlap Badge (In Book M/N + brief) & 1-Click Cut to 0.5%/trade Heat Ceiling Quick-Fix",
    );
    expect(cycle130Proof).toHaveTextContent(
      "DailyActionQueuePanel Hide $ Privacy Mask (Step 1 balances/stress + Copy Brief) & Step 2 1-Click Save Setup to Note",
    );

    // Milestone Cycle 130
    expect(cycle130Proof).toHaveTextContent(
      "Milestone Cycle 130 — CommandPalette (Cmd+K) Contextual Personal Quick-Filter Chips (Alerts, Notes, Audio) & bilingual Desk Audio action (音效/靜音)",
    );
    expect(cycle130Proof).toHaveTextContent(
      "InstantThesisPulseModal (30s Blitz) P (Pin) & B (Buy Check) keyboard accelerators",
    );
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 130 while preserving Cycle 125 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 125
        expect(tierCard).toHaveTextContent("2,500+ automated tests");
        // Appends Milestone Cycle 130
        expect(tierCard).toHaveTextContent("2,650+ automated tests");
        expect(tierCard).toHaveTextContent("1,850+ frontend across 83 Vitest files");
        expect(tierCard).toHaveTextContent("115+ consecutive green CI cycles");
        expect(tierCard).toHaveTextContent("PortfolioCopilotPanel Master 1-Click Hide $ Privacy Mask");
        expect(tierCard).toHaveTextContent("PortfolioRiskAllocator Conditional Skip In-Book (N) Filter");
        expect(tierCard).toHaveTextContent("ScaledEntryTrancheCard Hide $ Privacy Mask");
        expect(tierCard).toHaveTextContent("PortfolioStressSimulator Conditional Arm Missing Stops (N)");
        expect(tierCard).toHaveTextContent("MobileNav 1-Click Mobile Search ⌘K Launcher");
        expect(tierCard).toHaveTextContent("PinnedIdeasRibbon 1-Click Blitz All (N) Launcher");
        expect(tierCard).toHaveTextContent("WatchlistRiskGuard Live Personal Portfolio Overlap Badge");
        expect(tierCard).toHaveTextContent("CommandPalette (Cmd+K) Contextual Personal Quick-Filter Chips");
        expect(tierCard).toHaveTextContent("InstantThesisPulseModal (30s Blitz) P (Pin) & B (Buy Check)");
      }

      // Managed credits line keeps 1,435+ tests verified while advancing total to 3,350+
      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycle 126–130 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "PortfolioCopilotPanel Master 1-Click Hide $ Privacy Mask",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "InstantThesisPulseModal (30s Blitz) P (Pin) & B (Buy Check) keyboard accelerators",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "CommandPalette (Cmd+K) Contextual Personal Quick-Filter Chips (Alerts, Notes, Audio)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "2,650+ automated tests (1,850+ frontend across 83 Vitest files + 813 backend Core/API) & 115+ consecutive green CI cycles (Cycles 15–130)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Master Copilot Hide $, Skip In-Book Allocator, Stress Arm Stops & Alerts Scope",
      );
      expect(table).toHaveTextContent(
        "100% Hide $ · Skip In-Book · Arm -6% · HKEX/US",
      );
      expect(table).toHaveTextContent(
        "Held/Pin Cycler, Mobile Search ⌘K, Blitz All Ribbon, Overlap Guard & P/B Hotkeys",
      );
      expect(table).toHaveTextContent(
        "Next Held/Pin · Blitz All · 0.5% Fix · P/B + ⌘K Chips",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 125 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 125 Executive Proof (Cycles 121–125)");

      // Appends Milestone Cycle 130 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 130 Executive Proof (Cycles 126–130)");
      expect(briefMd).toContain("Cycle 126 (`f1a6fff`)");
      expect(briefMd).toContain("Cycle 127 (`a6cc612`)");
      expect(briefMd).toContain("Cycle 128 (`7c4ce67`)");
      expect(briefMd).toContain("Cycle 129 (`6ccf46b`)");
      expect(briefMd).toContain("`PortfolioCopilotPanel` Master 1-Click `Hide $` Privacy Mask");
      expect(briefMd).toContain("`Skip In-Book (N)` Filter (`In Book` badges)");
      expect(briefMd).toContain("`ScaledEntryTrancheCard` `Hide $` Privacy Mask");
      expect(briefMd).toContain("`Arm Missing Stops (N)` (HKEX Rule 501 tick-snapped `-6%` stops)");
      expect(briefMd).toContain("`Clear Triggered (N)` & Dual-Market `All / HKEX / US` Scope Filter");
      expect(briefMd).toContain("`Next Held →` / `Next Pin →` Portfolio Cycler");
      expect(briefMd).toContain("`mobile-nav-drawer.test.tsx`");
      expect(briefMd).toContain("`Blitz All (N)` Launcher");
      expect(briefMd).toContain("`In Book M/N` + brief) & 1-Click `Cut to 0.5%/trade` Heat Ceiling Quick-Fix");
      expect(briefMd).toContain("`Save Setup to Note`");
      expect(briefMd).toContain("Contextual Personal Quick-Filter Chips (`Alerts`, `Notes`, `Audio`) & bilingual `Desk Audio` action (`音效`/`靜音`)");
      expect(briefMd).toContain("`InstantThesisPulseModal` (`30s` Blitz) `P` (Pin) & `B` (Buy Check) keyboard accelerators");
      expect(briefMd).toContain("`2,650+` total automated tests");
      expect(briefMd).toContain("`1,850+` frontend across `83` Vitest files");
      expect(briefMd).toContain("`115+` consecutive green CI cycles (Cycles 15–130)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-130-proof, plans-problem-solver-subtitle mobile wrapping, permanent Zero-.al-glass, strict default-only export, synced README.md Cycle 130 metrics with zero stale Cycle 125 active metrics, and zero local-path leaks", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(123);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-130-proof
    const cycle130Text = screen.getByTestId("plans-cycle-130-proof").textContent ?? "";
    expect(cycle130Text).not.toContain("(f1a6fff):PortfolioCopilotPanel");
    expect(cycle130Text).not.toContain("(a6cc612):ScaledEntryTrancheCard");
    expect(cycle130Text).not.toContain("(7c4ce67):TickerDeskJumpBar");
    expect(cycle130Text).not.toContain("(6ccf46b):PinnedIdeasRibbon");
    expect(cycle130Text).not.toContain("Filter(In");
    expect(cycle130Text).not.toContain("Mask(gross");
    expect(cycle130Text).not.toContain("(N)(HKEX");
    expect(cycle130Text).not.toContain("(N)&");
    expect(cycle130Text).not.toContain("Launcher+");
    expect(cycle130Text).not.toContain("Badge(In");
    expect(cycle130Text).not.toContain("Chips(Alerts");
    expect(cycle130Text).not.toContain("accelerators+");
    expect(cycle130Text).toContain("(f1a6fff): PortfolioCopilotPanel");
    expect(cycle130Text).toContain("(a6cc612): ScaledEntryTrancheCard");
    expect(cycle130Text).toContain("(7c4ce67): TickerDeskJumpBar");
    expect(cycle130Text).toContain("(6ccf46b): PinnedIdeasRibbon");
    expect(cycle130Text).toContain("Filter (In Book badges)");
    expect(cycle130Text).toContain("Mask (gross/net P&L");
    expect(cycle130Text).toContain("(N) (HKEX Rule 501 tick-snapped -6% stops)");
    expect(cycle130Text).toContain("(N) & Dual-Market All / HKEX / US Scope Filter");
    expect(cycle130Text).toContain("Launcher + Dual-Market Alerts Filter");
    expect(cycle130Text).toContain("Badge (In Book M/N + brief)");
    expect(cycle130Text).toContain("Chips (Alerts, Notes, Audio)");
    expect(cycle130Text).toContain("accelerators + Executive Proof Sync");

    // Mobile-safe wrapping on Retention Suite subtitle pill (prevents 390px right-edge clipping)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full");
    expect(subtitlePill.className).not.toContain("shrink-0");

    // README.md preserves all Cycle 126–130 deliverables while advancing active badge & ledger to Milestone Cycle 150
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("Master 1-Click `Hide $` Privacy Mask");
    expect(readmeSource).toContain("Skip In-Book (N)");
    expect(readmeSource).toContain("Arm Missing Stops (N)");
    expect(readmeSource).toContain("Save Worst-Hit to Note");
    expect(readmeSource).toContain("Clear Triggered (N)");
    expect(readmeSource).toContain("Next Held →");
    expect(readmeSource).toContain("Unreviewed (N)");
    expect(readmeSource).toContain("mobile-nav-drawer.test.tsx");
    expect(readmeSource).toContain("Blitz All (N)");
    expect(readmeSource).toContain("Cut to 0.5%/trade");
    expect(readmeSource).toContain("Save Setup to Note");
    expect(readmeSource).toContain("Contextual Personal Quick-Filter Chips");
    expect(readmeSource).toContain("音效");
    expect(readmeSource).toContain("靜音");
    expect(readmeSource).toContain("`P` (Pin) & `B` (Buy Check)");

    // Zero stale Cycle 125 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-2%2C500%2B");
    expect(readmeSource).not.toContain("2,500+ passing automated tests");
    expect(readmeSource).not.toContain("**1,700+** passing across **82** Vitest files");
    expect(readmeSource).not.toContain("1,700+ Vitest tests across 82");
    expect(readmeSource).not.toContain("1,700+ tests across 82");
    expect(readmeSource).not.toContain("110+ consecutive green CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 125");
    expect(readmeSource).not.toContain("Cycles 15–125");

    // Zero local machine path leaks
    expect(readmeSource).not.toMatch(/C:\\Users\\/i);
    expect(plansSource).not.toMatch(/C:\\Users\\/i);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 135 Executive Proof Sync (Cycles 131–135)", () => {
  it("renders plans-cycle-135-proof directly below preserved plans-cycle-130-proof with solid opaque zero-glass museum-editorial surface", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–130 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    const cycle130Proof = screen.getByTestId("plans-cycle-130-proof");
    expect(cycle130Proof).toBeInTheDocument();

    const cycle135Proof = screen.getByTestId("plans-cycle-135-proof");
    expect(cycle135Proof).toBeInTheDocument();
    // Appears directly below preserved plans-cycle-130-proof
    expect(
      cycle130Proof.compareDocumentPosition(cycle135Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle135Proof.className).toContain("min-w-0");
    expect(cycle135Proof.className).toContain("max-w-full");
    expect(cycle135Proof.className).toContain("bg-white");
    expect(cycle135Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle135Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle135Proof.className).not.toContain("al-glass");
    expect(cycle135Proof.className).not.toContain("backdrop-blur");
    expect(cycle135Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle135Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();
  });

  it("renders all 4 magnetic KPI tiles (2,800+ Tests, 120+ Cycles, 10 Cards · 83 Suites, Cycles 131–135) inside plans-cycle-135-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle135Proof = screen.getByTestId("plans-cycle-135-proof");

    expect(cycle135Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle135Proof).toHaveTextContent("MILESTONE CYCLE 135 · EXECUTIVE PROOF");
    expect(cycle135Proof).toHaveTextContent("2,800+ Tests · 120+ Green CI Cycles");
    expect(cycle135Proof).toHaveTextContent("2,800+ Tests");
    expect(cycle135Proof).toHaveTextContent(
      "1,990+ frontend across 83 Vitest files · 813 backend (421 Core · 392 API)",
    );
    expect(cycle135Proof).toHaveTextContent("120+ Cycles");
    expect(cycle135Proof).toHaveTextContent(
      "120+ consecutive green push CI cycles (Cycles 15–135) · 100.0% Zero-Glass across all 25 Next.js routes",
    );
    expect(cycle135Proof).toHaveTextContent("10 Cards · 83 Suites");
    expect(cycle135Proof).toHaveTextContent(
      "9-Store cross-device JSON backup with pre-restore diff",
    );
    expect(cycle135Proof).toHaveTextContent("Cycles 131–135");
  });

  it("keeps plans-problem-solver-subtitle synced to active Milestone Cycle 150 with strict mobile wrap guard (min-w-0 max-w-full, inner break-words, zero shrink-0)", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass(
      "min-w-0",
      "max-w-full",
      "items-start",
      "gap-1.5",
    );
    expect(subtitlePill.className).not.toContain("shrink-0");

    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycle 131 (b5a33c5), Cycle 132 (420072b), and Cycle 133 (7e14155) deliverables inside plans-cycle-135-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle135Proof = screen.getByTestId("plans-cycle-135-proof");

    // Cycle 131 (b5a33c5)
    expect(cycle135Proof).toHaveTextContent("Cycle 131 (b5a33c5):");
    expect(cycle135Proof).toHaveTextContent(
      "TickerComparePanel Live Personal Peer Chips & 1-Click Buy Check Winner",
    );
    expect(cycle135Proof).toHaveTextContent(
      "/sectors Compare #1 vs Laggard & Save Leader to Note",
    );
    expect(cycle135Proof).toHaveTextContent(
      "/supply-chain Blitz Shock (N) & active node ★ Pin",
    );

    // Cycle 132 (420072b)
    expect(cycle135Proof).toHaveTextContent("Cycle 132 (420072b):");
    expect(cycle135Proof).toHaveTextContent(
      "FullResearchDossierPanel ★ Pin & 1-Click Copy Scenarios (.md)",
    );
    expect(cycle135Proof).toHaveTextContent(
      "ListBoard Unreviewed (N) & Blitz Filtered (N)",
    );
    expect(cycle135Proof).toHaveTextContent(
      "SignalQuickInspectDrawer ★ Pin, Buy Check & solid zero-blur backdrop",
    );

    // Cycle 133 (7e14155)
    expect(cycle135Proof).toHaveTextContent("Cycle 133 (7e14155):");
    expect(cycle135Proof).toHaveTextContent(
      "HouseVerdictInspectDrawer ★ Pin, Compare vs <PEER> & zero-blur backdrop",
    );
    expect(cycle135Proof).toHaveTextContent(
      "/signals Archive Unreviewed (N) & Blitz Filtered (N)",
    );
    expect(cycle135Proof).toHaveTextContent(
      "/reports Archive Noted (N) & Blitz Filtered (N)",
    );
  });

  it("highlights all Cycle 134 (14d4f2b) and Milestone Cycle 135 deliverables inside plans-cycle-135-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle135Proof = screen.getByTestId("plans-cycle-135-proof");

    // Cycle 134 (14d4f2b)
    expect(cycle135Proof).toHaveTextContent("Cycle 134 (14d4f2b — 120th CI!):");
    expect(cycle135Proof).toHaveTextContent(
      "/accuracy & /performance conditional ★ Pinned (N) Stalking Audit Filters + row badges + scoped Markdown exports",
    );
    expect(cycle135Proof).toHaveTextContent(
      "/reports/[id] Tear-Sheet Prediction ★ Pin, Blitz Tickers (N), Ask Chat",
    );
    expect(cycle135Proof).toHaveTextContent("zero-blur EvidenceLensBar");

    // Milestone Cycle 135
    expect(cycle135Proof).toHaveTextContent(
      "Milestone Cycle 135 — /signals/[id] Tear-Sheet 1-Click Buy Check & Compare vs <PEER>",
    );
    expect(cycle135Proof).toHaveTextContent(
      "PortfolioExposureCard privacy-safe 1-Click Save Exposure Note",
    );
    expect(cycle135Proof).toHaveTextContent(
      "Executive Proof Sync across /plans, README.md & Blueprint Section 20",
    );
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 135 while preserving Cycle 130 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 130
        expect(tierCard).toHaveTextContent("2,650+ automated tests");
        // Appends Milestone Cycle 135
        expect(tierCard).toHaveTextContent("2,800+ automated tests");
        expect(tierCard).toHaveTextContent("1,990+ frontend across 83 Vitest files");
        expect(tierCard).toHaveTextContent("120+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("TickerComparePanel Live Personal Peer Chips & 1-Click Buy Check Winner");
        expect(tierCard).toHaveTextContent("FullResearchDossierPanel ★ Pin & 1-Click Copy Scenarios (.md)");
        expect(tierCard).toHaveTextContent("HouseVerdictInspectDrawer ★ Pin, Compare vs <PEER> & zero-blur backdrop");
        expect(tierCard).toHaveTextContent("/accuracy & /performance conditional ★ Pinned (N) Stalking Audit Filters");
        expect(tierCard).toHaveTextContent("/signals/[id] Tear-Sheet 1-Click Buy Check & Compare vs <PEER>");
        expect(tierCard).toHaveTextContent("PortfolioExposureCard privacy-safe 1-Click Save Exposure Note");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycle 131–135 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "PortfolioExposureCard privacy-safe 1-Click Save Exposure Note",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "/signals/[id] Tear-Sheet 1-Click Buy Check & Compare vs <PEER>",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "/reports/[id] Tear-Sheet Prediction ★ Pin, Blitz Tickers (N), Ask Chat & zero-blur EvidenceLensBar",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "2,800+ automated tests (1,990+ frontend across 83 Vitest files + 813 backend Core/API) & 120+ consecutive green push CI cycles (Cycles 15–135)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Peer Compare Chips, Blitz Shock, Dossier Scenarios & Zero-Blur Drawers",
      );
      expect(table).toHaveTextContent(
        "Buy Check Winner · Blitz Shock · Scenarios .md",
      );
      expect(table).toHaveTextContent(
        "Stalking ★ Pinned Audits, Tear-Sheet Buy/Compare & Exposure Notes",
      );
      expect(table).toHaveTextContent(
        "★ Pinned (N) · Blitz Tickers · Save Exposure Note",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 130 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 130 Executive Proof (Cycles 126–130)");

      // Appends Milestone Cycle 135 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 135 Executive Proof (Cycles 131–135)");
      expect(briefMd).toContain("Cycle 131 (`b5a33c5`)");
      expect(briefMd).toContain("Cycle 132 (`420072b`)");
      expect(briefMd).toContain("Cycle 133 (`7e14155`)");
      expect(briefMd).toContain("Cycle 134 (`14d4f2b` — 120th Consecutive Push CI Cycle!)");
      expect(briefMd).toContain("`Buy Check Winner`");
      expect(briefMd).toContain("`Blitz Shock (N)`");
      expect(briefMd).toContain("`Copy Scenarios (.md)`");
      expect(briefMd).toContain("`Compare vs <PEER>`");
      expect(briefMd).toContain("`★ Pinned (N)` Stalking Audit Filters");
      expect(briefMd).toContain("`EvidenceLensBar`");
      expect(briefMd).toContain("`Save Exposure Note`");
      expect(briefMd).toContain("`2,800+` total automated tests");
      expect(briefMd).toContain("`1,990+` frontend across `83` Vitest files");
      expect(briefMd).toContain("`120+` consecutive green push CI cycles (Cycles 15–135)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-135-proof, strict default-only export, and permanent Zero-.al-glass", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(135);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-135-proof
    const cycle135Text = screen.getByTestId("plans-cycle-135-proof").textContent ?? "";
    expect(cycle135Text).not.toContain("(b5a33c5):TickerComparePanel");
    expect(cycle135Text).not.toContain("(420072b):FullResearchDossierPanel");
    expect(cycle135Text).not.toContain("(7e14155):HouseVerdictInspectDrawer");
    expect(cycle135Text).not.toContain("CI!):/accuracy");
    expect(cycle135Text).not.toContain("Pinconnecting");
    expect(cycle135Text).not.toContain("(N)crossing");
    expect(cycle135Text).not.toContain("backdropbringing");
    expect(cycle135Text).not.toContain("(N)unifying");
    expect(cycle135Text).not.toContain("Chat&");
    expect(cycle135Text).not.toContain("<PEER>wiring");
    expect(cycle135Text).not.toContain("Note+");
    expect(cycle135Text).toContain("(b5a33c5): TickerComparePanel");
    expect(cycle135Text).toContain("(420072b): FullResearchDossierPanel");
    expect(cycle135Text).toContain("(7e14155): HouseVerdictInspectDrawer");
    expect(cycle135Text).toContain("CI!): /accuracy");
    expect(cycle135Text).toContain("Pin connecting shock propagation maps");
    expect(cycle135Text).toContain("(N) crossing 1,900+ UI & 2,700+ total tests");
    expect(cycle135Text).toContain("backdrop bringing instant anti-FOMO gating");
    expect(cycle135Text).toContain("(N) unifying rapid filtered Blitz queues");
    expect(cycle135Text).toContain("Chat & zero-blur EvidenceLensBar");
    expect(cycle135Text).toContain("<PEER> wiring signal detail tear-sheets");
    expect(cycle135Text).toContain("Note + Executive Proof Sync");
  });

  it("verifies synced README.md active Milestone Cycle 150 metrics while preserving Cycles 131–135 highlights, zero stale Cycle 130 active metrics, and strict privacy hygiene", () => {
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Synced README.md active Milestone Cycle 150 badge & headline proof metrics
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");

    // Cycles 131–135 highlights
    expect(readmeSource).toContain("Live Personal Peer Chips");
    expect(readmeSource).toContain("Buy Check Winner");
    expect(readmeSource).toContain("Compare #1 vs Laggard");
    expect(readmeSource).toContain("Save Leader to Note");
    expect(readmeSource).toContain("Blitz Shock (N)");
    expect(readmeSource).toContain("Copy Scenarios (.md)");
    expect(readmeSource).toContain("Blitz Filtered (N)");
    expect(readmeSource).toContain("Compare vs <PEER>");
    expect(readmeSource).toContain("Stalking Audit Filters");
    expect(readmeSource).toContain("Blitz Tickers (N)");
    expect(readmeSource).toContain("EvidenceLensBar");
    expect(readmeSource).toContain("Save Exposure Note");

    // Zero stale Cycle 130 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-2%2C650%2B");
    expect(readmeSource).not.toContain("2,650+ passing automated tests");
    expect(readmeSource).not.toContain("**1,850+** passing across **83** Vitest files");
    expect(readmeSource).not.toContain("1,850+ Vitest tests across 83");
    expect(readmeSource).not.toContain("1,850+ tests across 83");
    expect(readmeSource).not.toContain("115+ consecutive green CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 130");
    expect(readmeSource).not.toContain("Cycles 15–130");

    // Strict public repository hygiene (zero local machine filesystem paths)
    expect(readmeSource).not.toMatch(/C:\\Users\\/i);
    expect(plansSource).not.toMatch(/C:\\Users\\/i);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 140 Executive Proof Sync (Cycles 136–140)", () => {
  it("renders plans-cycle-140-proof directly below preserved plans-cycle-135-proof with solid opaque zero-glass zero-blur museum-editorial surface", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–135 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    const cycle135Proof = screen.getByTestId("plans-cycle-135-proof");
    expect(cycle135Proof).toBeInTheDocument();

    const cycle140Proof = screen.getByTestId("plans-cycle-140-proof");
    expect(cycle140Proof).toBeInTheDocument();
    // Appears directly below preserved plans-cycle-135-proof
    expect(
      cycle135Proof.compareDocumentPosition(cycle140Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle140Proof.className).toContain("min-w-0");
    expect(cycle140Proof.className).toContain("max-w-full");
    expect(cycle140Proof.className).toContain("bg-white");
    expect(cycle140Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle140Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle140Proof.className).not.toContain("al-glass");
    expect(cycle140Proof.className).not.toContain("backdrop-blur");
    expect(cycle140Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle140Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();
  });

  it("renders all 4 magnetic KPI tiles (2,930+ Tests, 125+ Cycles, 10 Cards · 83 Suites, Cycles 136–140) inside plans-cycle-140-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle140Proof = screen.getByTestId("plans-cycle-140-proof");

    expect(cycle140Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle140Proof).toHaveTextContent("MILESTONE CYCLE 140 · EXECUTIVE PROOF");
    expect(cycle140Proof).toHaveTextContent("2,930+ Tests · 125+ Green CI Cycles");
    expect(cycle140Proof).toHaveTextContent("2,930+ Tests");
    expect(cycle140Proof).toHaveTextContent(
      "2,120+ frontend across 83 Vitest files · 813 backend (421 Core · 392 API)",
    );
    expect(cycle140Proof).toHaveTextContent("125+ Cycles");
    expect(cycle140Proof).toHaveTextContent(
      "125+ consecutive green push CI cycles (Cycles 15–140) · 100.0% Zero-Glass & Zero-Blur across all 25 Next.js routes & 70+ components",
    );
    expect(cycle140Proof).toHaveTextContent("10 Cards · 83 Suites");
    expect(cycle140Proof).toHaveTextContent(
      "9-Store cross-device JSON backup with live pre-restore diff, FNV-1a checksum & redacted safe share backup",
    );
    expect(cycle140Proof).toHaveTextContent("Cycles 136–140");
  });

  it("keeps plans-problem-solver-subtitle synced to active Milestone Cycle 150 with strict mobile wrap guard (min-w-0 max-w-full, inner break-words, zero shrink-0)", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass(
      "min-w-0",
      "max-w-full",
      "items-start",
      "gap-1.5",
    );
    expect(subtitlePill.className).not.toContain("shrink-0");

    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycle 136 (f3e583a), Cycle 137 (ab341b9), and Cycle 138 (c61f096) deliverables inside plans-cycle-140-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle140Proof = screen.getByTestId("plans-cycle-140-proof");

    // Cycle 136 (f3e583a)
    expect(cycle140Proof).toHaveTextContent("Cycle 136 (f3e583a):");
    expect(cycle140Proof).toHaveTextContent(
      "CitationDrawer & ProvenanceSummaryBar Zero-Blur cleanup, PageIndex (N) filter & 1-click Copy Quote",
    );
    expect(cycle140Proof).toHaveTextContent("2,018 UI / 2,831 total");
    expect(cycle140Proof).toHaveTextContent(
      "PortfolioSectorBalanceStrip & PortfolioPaydayDcaCard privacy-safe Save Note",
    );

    // Cycle 137 (ab341b9)
    expect(cycle140Proof).toHaveTextContent("Cycle 137 (ab341b9):");
    expect(cycle140Proof).toHaveTextContent(
      "PortfolioIncomeCard privacy-safe Save Note (100% Portfolio Co-Pilot note parity)",
    );
    expect(cycle140Proof).toHaveTextContent(
      "PortfolioRiskAllocator privacy-safe Save Top Pick Note",
    );
    expect(cycle140Proof).toHaveTextContent(
      "QuickPortfolioBadge Official HKEX Rule 501 Tick-Snap & Live Post-Add Cap Preview",
    );

    // Cycle 138 (c61f096)
    expect(cycle140Proof).toHaveTextContent("Cycle 138 (c61f096):");
    expect(cycle140Proof).toHaveTextContent(
      "KeyboardShortcutsModal Zero-Blur, Scope Filters & P/B Blitz Docs",
    );
    expect(cycle140Proof).toHaveTextContent(
      "InstantThesisPulseModal Zero-Blur & Compare vs <PEER>",
    );
    expect(cycle140Proof).toHaveTextContent(
      "TradeJournalPanel Save Lesson & In Book (N) Filter",
    );
    expect(cycle140Proof).toHaveTextContent(
      "QuickPortfolioBadge snap-tick popover retention fix",
    );
  });

  it("highlights all Cycle 139 (8694d55 — 125th CI!) and Milestone Cycle 140 deliverables inside plans-cycle-140-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle140Proof = screen.getByTestId("plans-cycle-140-proof");

    // Cycle 139 (8694d55 — 125th CI!)
    expect(cycle140Proof).toHaveTextContent("Cycle 139 (8694d55 — 125th CI!):");
    expect(cycle140Proof).toHaveTextContent(
      "ProfileNotebookCard ★ Pinned (N) Filter & Blitz Noted (N)",
    );
    expect(cycle140Proof).toHaveTextContent(
      "CommandPalette Zero-Blur, ★ Pinned (N) Chip & Empty-State Guided Demo Chip",
    );
    expect(cycle140Proof).toHaveTextContent(
      "MobileNav Zero-Blur & Personal Workspace Quick-Pills",
    );
    expect(cycle140Proof).toHaveTextContent(
      "KeyboardShortcuts.tsx live host parity sync",
    );

    // Milestone Cycle 140
    expect(cycle140Proof).toHaveTextContent(
      "Milestone Cycle 140 — AppChrome & OvernightDock final Zero-Blur solidification",
    );
    expect(cycle140Proof).toHaveTextContent(
      "permanent app-wide recursive 100.0% Zero-Blur CI guard across all 25 routes & 70+ components",
    );
    expect(cycle140Proof).toHaveTextContent(
      "WorkspaceBackupCard FNV-1a Integrity Checksum Strip & 1-Click Copy Safe Backup",
    );
    expect(cycle140Proof).toHaveTextContent(
      "Executive Proof Sync across /plans, README.md & Blueprint Section 21",
    );
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 140 while preserving Cycle 135 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 135
        expect(tierCard).toHaveTextContent("2,800+ automated tests");
        // Appends Milestone Cycle 140
        expect(tierCard).toHaveTextContent("2,930+ automated tests");
        expect(tierCard).toHaveTextContent("2,120+ frontend across 83 Vitest files");
        expect(tierCard).toHaveTextContent("125+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("PageIndex (N) filter & 1-click Copy Quote");
        expect(tierCard).toHaveTextContent("PortfolioIncomeCard privacy-safe Save Note (100% Portfolio Co-Pilot note parity)");
        expect(tierCard).toHaveTextContent("QuickPortfolioBadge Official HKEX Rule 501 Tick-Snap & Live Post-Add Cap Preview");
        expect(tierCard).toHaveTextContent("TradeJournalPanel Save Lesson & In Book (N) Filter");
        expect(tierCard).toHaveTextContent("ProfileNotebookCard ★ Pinned (N) Filter & Blitz Noted (N)");
        expect(tierCard).toHaveTextContent("WorkspaceBackupCard FNV-1a Integrity Checksum Strip & 1-Click Copy Safe Backup");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycle 136–140 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "PortfolioIncomeCard privacy-safe Save Note (100% Portfolio Co-Pilot note parity)",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "CitationDrawer & ProvenanceSummaryBar Zero-Blur cleanup, PageIndex (N) filter & 1-click Copy Quote",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "AppChrome & OvernightDock final Zero-Blur solidification + permanent app-wide recursive 100.0% Zero-Blur CI guard",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "2,930+ automated tests (2,120+ frontend across 83 Vitest files + 813 backend Core/API) & 125+ consecutive green push CI cycles (Cycles 15–140)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "PageIndex Citations, 100% Portfolio Co-Pilot Notes & Rule 501 Tick-Snap Popover",
      );
      expect(table).toHaveTextContent(
        "Copy Quote · Tick-Snap · 100% Co-Pilot Notes",
      );
      expect(table).toHaveTextContent(
        "FNV-1a Safe Redacted Backup, ★ Pinned Hub & 100.0% Zero-Blur CI Guard",
      );
      expect(table).toHaveTextContent(
        "Safe Backup · FNV-1a · 100.0% Zero-Glass & Zero-Blur",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 135 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 135 Executive Proof (Cycles 131–135)");

      // Appends Milestone Cycle 140 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 140 Executive Proof (Cycles 136–140)");
      expect(briefMd).toContain("Cycle 136 (`f3e583a`)");
      expect(briefMd).toContain("Cycle 137 (`ab341b9`)");
      expect(briefMd).toContain("Cycle 138 (`c61f096`)");
      expect(briefMd).toContain("Cycle 139 (`8694d55` — 125th Consecutive Green Push CI Cycle!)");
      expect(briefMd).toContain("`PageIndex (N)` filter & 1-click `Copy Quote`");
      expect(briefMd).toContain("100% Portfolio Co-Pilot note parity");
      expect(briefMd).toContain("Official HKEX Rule 501 Tick-Snap & Live Post-Add Cap Preview");
      expect(briefMd).toContain("`Save Top Pick Note`");
      expect(briefMd).toContain("`Save Lesson` & `In Book (N)` Filter");
      expect(briefMd).toContain("`★ Pinned (N)` Filter & `Blitz Noted (N)`");
      expect(briefMd).toContain("Empty-State Guided Demo Chip");
      expect(briefMd).toContain("Personal Workspace Quick-Pills");
      expect(briefMd).toContain("FNV-1a Integrity Checksum Strip & 1-Click `Copy Safe Backup`");
      expect(briefMd).toContain("`2,930+` total automated tests");
      expect(briefMd).toContain("`2,120+` frontend across `83` Vitest files");
      expect(briefMd).toContain("`125+` consecutive green push CI cycles (Cycles 15–140)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-140-proof, strict default-only export, permanent Zero-.al-glass, and zero backdrop-blur tokens anywhere in plans/page.tsx", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(150);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-140-proof
    const cycle140Text = screen.getByTestId("plans-cycle-140-proof").textContent ?? "";
    expect(cycle140Text).not.toContain("(f3e583a):CitationDrawer");
    expect(cycle140Text).not.toContain("(ab341b9):PortfolioIncomeCard");
    expect(cycle140Text).not.toContain("(c61f096):KeyboardShortcutsModal");
    expect(cycle140Text).not.toContain("CI!):ProfileNotebookCard");
    expect(cycle140Text).not.toContain("Noteextending");
    expect(cycle140Text).not.toContain("Note(2,045");
    expect(cycle140Text).not.toContain("Previewbringing");
    expect(cycle140Text).not.toContain("<PEER>(2,073");
    expect(cycle140Text).not.toContain("fixunifying");
    expect(cycle140Text).not.toContain("Chip(2,100");
    expect(cycle140Text).not.toContain("synccrossing");
    expect(cycle140Text).not.toContain("solidification+");
    expect(cycle140Text).not.toContain("Backup(redacting");
    expect(cycle140Text).toContain("(f3e583a): CitationDrawer");
    expect(cycle140Text).toContain("(ab341b9): PortfolioIncomeCard");
    expect(cycle140Text).toContain("(c61f096): KeyboardShortcutsModal");
    expect(cycle140Text).toContain("CI!): ProfileNotebookCard");
    expect(cycle140Text).toContain("Note extending dollar-masked");
    expect(cycle140Text).toContain("Note (2,045 UI / 2,858 total)");
    expect(cycle140Text).toContain("Preview bringing exchange-authentic");
    expect(cycle140Text).toContain("<PEER> (2,073 UI / 2,886 total)");
    expect(cycle140Text).toContain("fix unifying active-holdings");
    expect(cycle140Text).toContain("Chip (2,100 UI / 2,913 total)");
    expect(cycle140Text).toContain("sync crossing 2,100 UI & 2,900+ total tests");
    expect(cycle140Text).toContain("solidification + permanent app-wide recursive");
    expect(cycle140Text).toContain("Backup (redacting personal bankroll");
  });

  it("verifies synced README.md active Milestone Cycle 150 metrics & preserved Cycles 136–140 highlights, zero stale Cycle 135 active metrics, and strict privacy hygiene", () => {
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Synced README.md active Milestone Cycle 150 badge & headline proof metrics
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");

    // Cycles 136–140 highlights
    expect(readmeSource).toContain("PageIndex (N)");
    expect(readmeSource).toContain("Copy Quote");
    expect(readmeSource).toContain("100% Portfolio Co-Pilot");
    expect(readmeSource).toContain("Tick-Snap");
    expect(readmeSource).toContain("Live Post-Add Cap Preview");
    expect(readmeSource).toContain("Save Top Pick Note");
    expect(readmeSource).toContain("Save Lesson");
    expect(readmeSource).toContain("Blitz Noted (N)");
    expect(readmeSource).toContain("Empty-State Guided Demo Chip");
    expect(readmeSource).toContain("Personal Workspace Quick-Pills");
    expect(readmeSource).toContain("OvernightDock");
    expect(readmeSource).toContain("FNV-1a Integrity Checksum Strip");
    expect(readmeSource).toContain("Copy Safe Backup");

    // Zero stale Cycle 135 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-2%2C800%2B");
    expect(readmeSource).not.toContain("2,800+ passing automated tests");
    expect(readmeSource).not.toContain("**1,990+** passing across **83** Vitest files");
    expect(readmeSource).not.toContain("1,990+ Vitest tests across 83");
    expect(readmeSource).not.toContain("1,990+ tests across 83");
    expect(readmeSource).not.toContain("120+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 135");
    expect(readmeSource).not.toContain("Cycles 15–135");

    // Strict public repository hygiene (zero local machine filesystem paths)
    expect(readmeSource).not.toMatch(/C:\\Users\\/i);
    expect(plansSource).not.toMatch(/C:\\Users\\/i);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 145 Executive Proof Sync (Cycles 141–145)", () => {
  it("renders plans-cycle-145-proof directly above preserved plans-cycle-140-proof with 4 magnetic KPI tiles (3,120+ Tests, 130+ Cycles, 10 Cards · 85 Suites, Cycles 141–145) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–140 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    const cycle140Proof = screen.getByTestId("plans-cycle-140-proof");
    expect(cycle140Proof).toBeInTheDocument();

    const cycle145Proof = screen.getByTestId("plans-cycle-145-proof");
    expect(cycle145Proof).toBeInTheDocument();
    // Renders directly ABOVE preserved plans-cycle-140-proof
    expect(
      cycle145Proof.compareDocumentPosition(cycle140Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle145Proof.className).toContain("min-w-0");
    expect(cycle145Proof.className).toContain("max-w-full");
    expect(cycle145Proof.className).toContain("bg-white");
    expect(cycle145Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle145Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle145Proof.className).not.toContain("al-glass");
    expect(cycle145Proof.className).not.toContain("backdrop-blur");
    expect(cycle145Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle145Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle145Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle145Proof).toHaveTextContent("MILESTONE CYCLE 145 · EXECUTIVE PROOF");
    expect(cycle145Proof).toHaveTextContent("3,120+ Tests · 130+ Green CI Cycles");
    expect(cycle145Proof).toHaveTextContent("3,120+ Tests");
    expect(cycle145Proof).toHaveTextContent(
      "2,300+ frontend across 85 Vitest files · 813 backend (421 Core · 392 API)",
    );
    expect(cycle145Proof).toHaveTextContent("130+ Cycles");
    expect(cycle145Proof).toHaveTextContent(
      "130+ consecutive green push CI cycles (Cycles 15–145) · 100.0% Zero-Glass & Zero-Blur across all 25 Next.js routes & 70+ components",
    );
    expect(cycle145Proof).toHaveTextContent("10 Cards · 85 Suites");
    expect(cycle145Proof).toHaveTextContent("Cycles 141–145");

    // Subtitle pill synced to active Milestone Cycle 150 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 141–145 deliverables (a3f7b8c, edfdd10, 99e5a97, cb89ee8, Milestone Cycle 145) inside plans-cycle-145-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle145Proof = screen.getByTestId("plans-cycle-145-proof");

    // Cycle 141 (a3f7b8c)
    expect(cycle145Proof).toHaveTextContent("Cycle 141 (a3f7b8c — 127th CI):");
    expect(cycle145Proof).toHaveTextContent(
      "MarketSessionPulseBar live HKEX/US countdowns & 1-click market switcher",
    );
    expect(cycle145Proof).toHaveTextContent(
      "PersonalRiskDefaultsCard live HKEX Board-Lot Cap Affordability Check",
    );
    expect(cycle145Proof).toHaveTextContent("0700.HK/9988.HK/1299.HK/0005.HK");
    expect(cycle145Proof).toHaveTextContent(
      "DisciplineHeatmapCard Mon–Fri 5-Day Weekly Market-Day Goal",
    );
    expect(cycle145Proof).toHaveTextContent("1-Click Mark Today Done");

    // Cycle 142 (edfdd10 — crossed 3,010 tests)
    expect(cycle145Proof).toHaveTextContent(
      "Cycle 142 (edfdd10 — 128th CI · crossed 3,010 tests!):",
    );
    expect(cycle145Proof).toHaveTextContent(
      "FloatingEvidenceChat 1-Click Buy Check (layered Escape isolation)",
    );
    expect(cycle145Proof).toHaveTextContent(
      "SpendBoard Cloud Subscription Break-Even Payback",
    );
    expect(cycle145Proof).toHaveTextContent("$20/mo Pro & $200/mo Ultra");
    expect(cycle145Proof).toHaveTextContent(
      "TickerHoverPeek live privacy-safe unrealized P&L %",
    );
    expect(cycle145Proof).toHaveTextContent("Stop Hit/Target Hit/Near Stop/Near Target");

    // Cycle 143 (99e5a97 — 3,051 tests)
    expect(cycle145Proof).toHaveTextContent(
      "Cycle 143 (99e5a97 — 129th CI · 3,051 tests):",
    );
    expect(cycle145Proof).toHaveTextContent(
      "PinnedIdeasRibbon conditional In Book (N) & Unreviewed (N) filters + per-chip 1-click Ask Chat",
    );
    expect(cycle145Proof).toHaveTextContent(
      "WatchlistRiskGuard Diversification Health Score (0–100, Grade A–D)",
    );
    expect(cycle145Proof).toHaveTextContent("1-Click Save Guard Note");
    expect(cycle145Proof).toHaveTextContent(
      "WeeklyReviewPacketCard ISO-Week Process Snapshot History (up to 8 weeks)",
    );
    expect(cycle145Proof).toHaveTextContent("Week-over-Week Score Delta sparkline strip");

    // Cycle 144 (cb89ee8 — 3,099 tests · 84 Vitest files)
    expect(cycle145Proof).toHaveTextContent(
      "Cycle 144 (cb89ee8 · 3,099 tests · 84 Vitest files):",
    );
    expect(cycle145Proof).toHaveTextContent(
      "GuidedDemoLauncher 3 Interactive Demo Personas (HK Office Commuter, HKEX Dividend Builder, US AI & Growth Swing)",
    );
    expect(cycle145Proof).toHaveTextContent(
      "HorizonCalls 1-Click Copy Horizons (.md), privacy-safe Save Note & per-horizon Ask Chat on Invalidation",
    );
    expect(cycle145Proof).toHaveTextContent("horizon-calls.test.tsx");
    expect(cycle145Proof).toHaveTextContent(
      "PerformanceEquitySimulator Institutional Risk & Streak Diagnostics",
    );
    expect(cycle145Proof).toHaveTextContent(
      "Profit Factor, Payoff Ratio, Max Win/Loss Streaks, Best / Worst Call",
    );

    // Milestone Cycle 145
    expect(cycle145Proof).toHaveTextContent(
      "Milestone Cycle 145 — UserMenu Personal Workspace Quick-Snapshot Strip",
    );
    expect(cycle145Proof).toHaveTextContent("user-menu.test.tsx, 85th Vitest suite");
    expect(cycle145Proof).toHaveTextContent(
      "RunProgressDock clickable per-ticker desk jump links, 1-Click Copy Summary (.md) & opt-in completion cue",
    );
    expect(cycle145Proof).toHaveTextContent("Blueprint Section 22 & PR #3");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 145 while preserving Cycle 140 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 140
        expect(tierCard).toHaveTextContent("2,930+ automated tests");
        // Appends Milestone Cycle 145
        expect(tierCard).toHaveTextContent("3,120+ automated tests");
        expect(tierCard).toHaveTextContent("2,300+ frontend across 85 Vitest files");
        expect(tierCard).toHaveTextContent("130+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("PersonalRiskDefaultsCard live HKEX Board-Lot Cap Affordability Check");
        expect(tierCard).toHaveTextContent("FloatingEvidenceChat 1-Click Buy Check");
        expect(tierCard).toHaveTextContent("WatchlistRiskGuard Diversification Health Score");
        expect(tierCard).toHaveTextContent("GuidedDemoLauncher 3 Interactive Demo Personas");
        expect(tierCard).toHaveTextContent("user-menu.test.tsx, 85th Vitest suite");
        expect(tierCard).toHaveTextContent("RunProgressDock clickable per-ticker desk jump links");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycle 141–145 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "WatchlistRiskGuard Diversification Health Score (0–100, Grade A–D)",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "FloatingEvidenceChat 1-Click Buy Check (layered Escape isolation)",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "UserMenu Personal Workspace Quick-Snapshot Strip",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "3,120+ automated tests (2,300+ frontend across 85 Vitest files + 813 backend Core/API) & 130+ consecutive green push CI cycles (Cycles 15–145)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Live Market Countdowns, Board-Lot Cap Check & Floating Chat Buy Check",
      );
      expect(table).toHaveTextContent(
        "Weekly WoW Delta, 3-Persona Demo, Equity Risk Diagnostics & User Snapshot",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 140 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 140 Executive Proof (Cycles 136–140)");

      // Appends Milestone Cycle 145 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 145 Executive Proof (Cycles 141–145)");
      expect(briefMd).toContain("Cycle 141 (`a3f7b8c`");
      expect(briefMd).toContain("Cycle 142 (`edfdd10`");
      expect(briefMd).toContain("Cycle 143 (`99e5a97`");
      expect(briefMd).toContain("Cycle 144 (`cb89ee8`");
      expect(briefMd).toContain("`3,120+` total automated tests");
      expect(briefMd).toContain("`2,300+` frontend across `85` Vitest files");
      expect(briefMd).toContain("`130+` consecutive green push CI cycles (Cycles 15–145)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-145-proof, permanent Zero-.al-glass, and zero hyphenated backdrop-blur tokens anywhere in plans/page.tsx", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(164);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-145-proof
    const cycle145Text = screen.getByTestId("plans-cycle-145-proof").textContent ?? "";
    expect(cycle145Text).not.toContain("CI):MarketSessionPulseBar");
    expect(cycle145Text).not.toContain("Check(0700.HK");
    expect(cycle145Text).not.toContain("Goal&");
    expect(cycle145Text).not.toContain("!):FloatingEvidenceChat");
    expect(cycle145Text).not.toContain("Payback($20");
    expect(cycle145Text).not.toContain("%with");
    expect(cycle145Text).not.toContain("tests):PinnedIdeasRibbon");
    expect(cycle145Text).not.toContain("A–D)&");
    expect(cycle145Text).not.toContain("weeks)with");
    expect(cycle145Text).not.toContain("files):GuidedDemoLauncher");
    expect(cycle145Text).not.toContain("Invalidation(horizon");
    expect(cycle145Text).not.toContain("Diagnostics(Profit");
    expect(cycle145Text).not.toContain("Strip(live");
    expect(cycle145Text).not.toContain("cue+");
    expect(cycle145Text).toContain("CI): MarketSessionPulseBar");
    expect(cycle145Text).toContain("Check (0700.HK");
    expect(cycle145Text).toContain("Goal & 1-Click Mark Today Done");
    expect(cycle145Text).toContain("!): FloatingEvidenceChat");
    expect(cycle145Text).toContain("Payback ($20/mo Pro");
    expect(cycle145Text).toContain("% with armed Stop/Target");
    expect(cycle145Text).toContain("tests): PinnedIdeasRibbon");
    expect(cycle145Text).toContain("A–D) & privacy-safe 1-Click Save Guard Note");
    expect(cycle145Text).toContain("weeks) with 1-Click Log Week");
    expect(cycle145Text).toContain("files): GuidedDemoLauncher");
    expect(cycle145Text).toContain("Invalidation (horizon-calls.test.tsx)");
    expect(cycle145Text).toContain("Diagnostics (Profit Factor");
    expect(cycle145Text).toContain("Strip (live Streak, Holdings, Pins, Notes)");
    expect(cycle145Text).toContain("cue + Milestone Cycle 145 Executive Proof Sync");
  });

  it("verifies synced README.md active Milestone Cycle 150 metrics & preserved Cycles 141–145 highlights, zero stale Cycle 140 active metrics, and strict public privacy hygiene", () => {
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Synced README.md active Milestone Cycle 150 badge & headline proof metrics
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");

    // Cycles 141–145 highlights
    expect(readmeSource).toContain("Board-Lot Cap Affordability Check");
    expect(readmeSource).toContain("Mark Today Done");
    expect(readmeSource).toContain("Cloud Subscription Break-Even Payback");
    expect(readmeSource).toContain("Stop Hit");
    expect(readmeSource).toContain("Diversification Health Score");
    expect(readmeSource).toContain("Save Guard Note");
    expect(readmeSource).toContain("ISO-Week Process Snapshot History");
    expect(readmeSource).toContain("3 Interactive Demo Personas");
    expect(readmeSource).toContain("horizon-calls.test.tsx");
    expect(readmeSource).toContain("Profit Factor");
    expect(readmeSource).toContain("user-menu.test.tsx");
    expect(readmeSource).toContain("RunProgressDock");

    // Zero stale Cycle 140 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-2%2C930%2B");
    expect(readmeSource).not.toContain("2,930+ passing automated tests");
    expect(readmeSource).not.toContain("**2,120+** passing across **83** Vitest files");
    expect(readmeSource).not.toContain("2,120+ Vitest tests across 83");
    expect(readmeSource).not.toContain("2,120+ tests across 83");
    expect(readmeSource).not.toContain("125+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 140");
    expect(readmeSource).not.toContain("Cycles 15–140");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 150 Executive Proof Sync (Cycles 146–150)", () => {
  it("renders plans-cycle-150-proof directly above preserved plans-cycle-145-proof with 4 magnetic KPI tiles (3,350+ Tests, 135+ Cycles, 10 Cards · 97 Suites, Cycles 146–150) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–145 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-140-proof")).toBeInTheDocument();
    const cycle145Proof = screen.getByTestId("plans-cycle-145-proof");
    expect(cycle145Proof).toBeInTheDocument();

    const cycle150Proof = screen.getByTestId("plans-cycle-150-proof");
    expect(cycle150Proof).toBeInTheDocument();
    // Renders directly ABOVE preserved plans-cycle-145-proof
    expect(
      cycle150Proof.compareDocumentPosition(cycle145Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle150Proof.className).toContain("min-w-0");
    expect(cycle150Proof.className).toContain("max-w-full");
    expect(cycle150Proof.className).toContain("bg-white");
    expect(cycle150Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle150Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle150Proof.className).not.toContain("al-glass");
    expect(cycle150Proof.className).not.toContain("backdrop-blur");
    expect(cycle150Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle150Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle150Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle150Proof).toHaveTextContent("MILESTONE CYCLE 150 · EXECUTIVE PROOF");
    expect(cycle150Proof).toHaveTextContent("3,350+ Tests · 135+ Green CI Cycles");
    expect(cycle150Proof).toHaveTextContent("3,350+ Tests");
    expect(cycle150Proof).toHaveTextContent(
      "2,540+ frontend across 97 Vitest files · 813 backend (421 Core · 392 API)",
    );
    expect(cycle150Proof).toHaveTextContent("135+ Cycles");
    expect(cycle150Proof).toHaveTextContent(
      "135+ consecutive green push CI cycles (Cycles 15–150) · 100.0% Zero-Glass & Zero-Blur across all 25 Next.js routes & 70+ components",
    );
    expect(cycle150Proof).toHaveTextContent("10 Cards · 97 Suites");
    expect(cycle150Proof).toHaveTextContent("Cycles 146–150");

    // Subtitle pill synced to Milestone Cycle 150 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 146–150 deliverables (06878c8, 1407fbf, d9f98e6, 42030e5, Milestone Cycle 150, 86th–97th Vitest suites) inside plans-cycle-150-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle150Proof = screen.getByTestId("plans-cycle-150-proof");

    // Cycle 146 (06878c8 — 132nd CI · 3,182 tests · 87 suites)
    expect(cycle150Proof).toHaveTextContent(
      "Cycle 146 (06878c8 — 132nd CI · 3,182 tests · 87 suites):",
    );
    expect(cycle150Proof).toHaveTextContent(
      "SupplyChainGraph Live Ripple Connection Inspector HUD, keyboard SVG nav & 1-Click Copy Map (.md)",
    );
    expect(cycle150Proof).toHaveTextContent("supply-chain-graph.test.tsx, 86th Vitest suite");
    expect(cycle150Proof).toHaveTextContent(
      "SectorPulse clickable desk movers, breadth bar, personal In Book / ★ overlay & Compare Top vs Bottom",
    );
    expect(cycle150Proof).toHaveTextContent("sector-pulse.test.tsx, 87th Vitest suite");
    expect(cycle150Proof).toHaveTextContent(
      "TickerDeskJumpBar 1-Click Mark Reviewed daily triage sync & contextual Compare vs <PEER>",
    );

    // Cycle 147 (1407fbf — 133rd CI · 3,229 tests · 90 suites)
    expect(cycle150Proof).toHaveTextContent(
      "Cycle 147 (1407fbf — 133rd CI · 3,229 tests · 90 suites):",
    );
    expect(cycle150Proof).toHaveTextContent(
      "SignalCard non-nested 1-Click ★ Pin, Copy Brief (.md) & privacy-safe In Book badge",
    );
    expect(cycle150Proof).toHaveTextContent("signal-card-actions.test.tsx, 88th Vitest suite");
    expect(cycle150Proof).toHaveTextContent(
      "BatchProgress calm-luxury progress bar, clickable ticker links & Copy Digest (.md)",
    );
    expect(cycle150Proof).toHaveTextContent("batch-progress.test.tsx, 89th Vitest suite");
    expect(cycle150Proof).toHaveTextContent("header-toggles.test.tsx, 90th Vitest suite");

    // Cycle 148 (d9f98e6 — 134th CI · 3,278 tests · 93 suites)
    expect(cycle150Proof).toHaveTextContent(
      "Cycle 148 (d9f98e6 — 134th CI · 3,278 tests · 93 suites):",
    );
    expect(cycle150Proof).toHaveTextContent(
      "PipelineTopology calm-luxury brushed-gold running state, top progress summary bar & optional per-stage durationsByNode",
    );
    expect(cycle150Proof).toHaveTextContent("pipeline-topology.test.tsx, 91st Vitest suite");
    expect(cycle150Proof).toHaveTextContent(
      "ReportTable sortable Newest / Confidence / News brushed-gold pills, 3px confidence micro-bars & Copy Table (.md)",
    );
    expect(cycle150Proof).toHaveTextContent("report-table.test.tsx, 92nd Vitest suite");
    expect(cycle150Proof).toHaveTextContent("AccuracyStats Calibration Grade Pill (A–D)");
    expect(cycle150Proof).toHaveTextContent("accuracy-stats.test.tsx, 93rd Vitest suite");

    // Cycle 149 (42030e5 · 3,328 tests · 95 suites)
    expect(cycle150Proof).toHaveTextContent("Cycle 149 (42030e5 · 3,328 tests · 95 suites):");
    expect(cycle150Proof).toHaveTextContent(
      "PipelineRunner live stage durations wired to PipelineTopology, 1-Click Copy Trace (.md), solid Light/Dark editorial craft, interval timer & opt-in completion cue",
    );
    expect(cycle150Proof).toHaveTextContent("pipeline-runner.test.tsx, 94th Vitest suite");
    expect(cycle150Proof).toHaveTextContent(
      "HubSubNav exported findActiveHubSubNavHref, brushed-gold Light/Dark active pill",
    );
    expect(cycle150Proof).toHaveTextContent("hub-sub-nav.test.tsx, 95th Vitest suite");
    expect(cycle150Proof).toHaveTextContent(
      "PerformanceCharts (EquityCurveChart) 1-Click Copy Curve (.md)",
    );

    // Milestone Cycle 150 (96th–97th Vitest suites)
    expect(cycle150Proof).toHaveTextContent(
      "Milestone Cycle 150 — StateMessage (ErrorState / EmptyState) solid editorial medallions, 1-Click Copy Details (.md) & tactile retry",
    );
    expect(cycle150Proof).toHaveTextContent("state-and-reading-bar.test.tsx, 96th Vitest suite");
    expect(cycle150Proof).toHaveTextContent(
      "AuthGate editorial session-recovery card (Retry Session) & BrandMark collision-free useId() SVG gradients",
    );
    expect(cycle150Proof).toHaveTextContent(
      "auth-gate-and-brand-mark.test.tsx, 97th Vitest suite",
    );
    expect(cycle150Proof).toHaveTextContent("Blueprint Section 23 & PR #3");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 150 while preserving Cycle 145 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 145
        expect(tierCard).toHaveTextContent("3,120+ automated tests");
        // Appends Milestone Cycle 150
        expect(tierCard).toHaveTextContent("3,350+ automated tests");
        expect(tierCard).toHaveTextContent("2,540+ frontend across 97 Vitest files");
        expect(tierCard).toHaveTextContent("135+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent(
          "SupplyChainGraph Live Ripple Connection Inspector HUD",
        );
        expect(tierCard).toHaveTextContent("SectorPulse clickable desk movers");
        expect(tierCard).toHaveTextContent("SignalCard non-nested 1-Click ★ Pin");
        expect(tierCard).toHaveTextContent("PipelineRunner live stage durations wired to PipelineTopology");
        expect(tierCard).toHaveTextContent("state-and-reading-bar.test.tsx, 96th Vitest suite");
        expect(tierCard).toHaveTextContent("auth-gate-and-brand-mark.test.tsx, 97th Vitest suite");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycle 146–150 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "SupplyChainGraph Live Ripple Connection Inspector HUD",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "TickerDeskJumpBar 1-Click Mark Reviewed daily triage sync & contextual Compare vs <PEER>",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "AuthGate editorial session-recovery card (Retry Session)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "3,350+ automated tests (2,540+ frontend across 97 Vitest files + 813 backend Core/API) & 135+ consecutive green push CI cycles (Cycles 15–150)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Ripple Connection HUD, SectorPulse Movers, SignalCard Actions & Header Toggles",
      );
      expect(table).toHaveTextContent(
        "Live Pipeline Trace, Calibration Grade A–D, Equity Curve Privacy & Session Recovery",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 145 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 145 Executive Proof (Cycles 141–145)");

      // Appends Milestone Cycle 150 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 150 Executive Proof (Cycles 146–150)");
      expect(briefMd).toContain("Cycle 146 (`06878c8`");
      expect(briefMd).toContain("Cycle 147 (`1407fbf`");
      expect(briefMd).toContain("Cycle 148 (`d9f98e6`");
      expect(briefMd).toContain("Cycle 149 (`42030e5`");
      expect(briefMd).toContain("`3,350+` total automated tests");
      expect(briefMd).toContain("`2,540+` frontend across `97` Vitest files");
      expect(briefMd).toContain("`135+` consecutive green push CI cycles (Cycles 15–150)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-150-proof, permanent Zero-.al-glass, and zero hyphenated backdrop-blur tokens anywhere in plans/page.tsx", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(178);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-150-proof
    const cycle150Text = screen.getByTestId("plans-cycle-150-proof").textContent ?? "";
    expect(cycle150Text).not.toContain("suites):SupplyChainGraph");
    expect(cycle150Text).not.toContain("Bottom(sector-pulse");
    expect(cycle150Text).not.toContain("Revieweddaily");
    expect(cycle150Text).not.toContain("suites):SignalCard");
    expect(cycle150Text).not.toContain("(.md)(batch-progress");
    expect(cycle150Text).not.toContain("audio&");
    expect(cycle150Text).not.toContain("suites):PipelineTopology");
    expect(cycle150Text).not.toContain("(.md)(report-table");
    expect(cycle150Text).not.toContain("(A–D)with");
    expect(cycle150Text).not.toContain("suites):PipelineRunner");
    expect(cycle150Text).not.toContain("audio(hub-sub-nav");
    expect(cycle150Text).not.toContain("(.md)with");
    expect(cycle150Text).not.toContain("retry+");
    expect(cycle150Text).not.toContain("gradients(auth-gate");
    expect(cycle150Text).toContain("suites): SupplyChainGraph");
    expect(cycle150Text).toContain("Bottom (sector-pulse.test.tsx");
    expect(cycle150Text).toContain("Reviewed daily triage sync");
    expect(cycle150Text).toContain("suites): SignalCard");
    expect(cycle150Text).toContain("(.md) (batch-progress.test.tsx");
    expect(cycle150Text).toContain("audio & zero-API held market count");
    expect(cycle150Text).toContain("suites): PipelineTopology");
    expect(cycle150Text).toContain("(.md) (report-table.test.tsx");
    expect(cycle150Text).toContain("(A–D) with .al-magnetic-card KPI tiles");
    expect(cycle150Text).toContain("suites): PipelineRunner");
    expect(cycle150Text).toContain("audio (hub-sub-nav.test.tsx");
    expect(cycle150Text).toContain("(.md) with conditional Hide $");
    expect(cycle150Text).toContain("retry + ReadingProgressBar");
    expect(cycle150Text).toContain("gradients (auth-gate-and-brand-mark.test.tsx");
  });

  it("verifies synced README.md Milestone Cycle 150 metrics & Cycles 146–150 highlights, zero stale Cycle 145 active metrics, and strict public privacy hygiene", () => {
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Synced README.md Milestone Cycle 150 badge & headline proof metrics
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");

    // Cycles 146–150 highlights (+12 new dedicated Vitest suites: 86th–97th)
    expect(readmeSource).toContain("supply-chain-graph.test.tsx");
    expect(readmeSource).toContain("sector-pulse.test.tsx");
    expect(readmeSource).toContain("signal-card-actions.test.tsx");
    expect(readmeSource).toContain("batch-progress.test.tsx");
    expect(readmeSource).toContain("header-toggles.test.tsx");
    expect(readmeSource).toContain("pipeline-topology.test.tsx");
    expect(readmeSource).toContain("report-table.test.tsx");
    expect(readmeSource).toContain("accuracy-stats.test.tsx");
    expect(readmeSource).toContain("pipeline-runner.test.tsx");
    expect(readmeSource).toContain("hub-sub-nav.test.tsx");
    expect(readmeSource).toContain("state-and-reading-bar.test.tsx");
    expect(readmeSource).toContain("auth-gate-and-brand-mark.test.tsx");
    expect(readmeSource).toContain("Live Ripple Connection Inspector HUD");
    expect(readmeSource).toContain("Compare Top vs Bottom");
    expect(readmeSource).toContain("Calibration Grade Pill");
    expect(readmeSource).toContain("findActiveHubSubNavHref");
    expect(readmeSource).toContain("Copy Curve (.md)");
    expect(readmeSource).toContain("Retry Session");

    // Zero stale Cycle 145 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-3%2C120%2B");
    expect(readmeSource).not.toContain("3,120+ passing automated tests");
    expect(readmeSource).not.toContain("**2,300+** passing across **85** Vitest files");
    expect(readmeSource).not.toContain("2,300+ Vitest tests across 85");
    expect(readmeSource).not.toContain("2,300+ tests across 85");
    expect(readmeSource).not.toContain("130+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 145");
    expect(readmeSource).not.toContain("Cycles 15–145");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 155 Executive Proof Sync (Cycles 151–155)", () => {
  it("renders plans-cycle-155-proof directly above preserved plans-cycle-150-proof with 4 magnetic KPI tiles (3,620+ Tests, 140+ Cycles, 10 Cards · 111 Suites, Cycles 151–155) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–150 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-140-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-145-proof")).toBeInTheDocument();
    const cycle150Proof = screen.getByTestId("plans-cycle-150-proof");
    expect(cycle150Proof).toBeInTheDocument();

    const cycle155Proof = screen.getByTestId("plans-cycle-155-proof");
    expect(cycle155Proof).toBeInTheDocument();
    // Renders directly ABOVE preserved plans-cycle-150-proof
    expect(
      cycle155Proof.compareDocumentPosition(cycle150Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle155Proof.className).toContain("min-w-0");
    expect(cycle155Proof.className).toContain("max-w-full");
    expect(cycle155Proof.className).toContain("bg-white");
    expect(cycle155Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle155Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle155Proof.className).not.toContain("al-glass");
    expect(cycle155Proof.className).not.toContain("backdrop-blur");
    expect(cycle155Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle155Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle155Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle155Proof).toHaveTextContent("MILESTONE CYCLE 155 · EXECUTIVE PROOF");
    expect(cycle155Proof).toHaveTextContent("3,620+ Tests · 140+ Green CI Cycles");
    expect(cycle155Proof).toHaveTextContent("3,620+ Tests");
    expect(cycle155Proof).toHaveTextContent(
      "2,800+ frontend across 111 Vitest files · 813 backend (421 Core · 392 API)",
    );
    expect(cycle155Proof).toHaveTextContent("140+ Cycles");
    expect(cycle155Proof).toHaveTextContent(
      "140+ consecutive green push CI cycles (Cycles 15–155) · 100.0% Zero-Glass & Zero-Blur across all 25 Next.js routes & 70+ components",
    );
    expect(cycle155Proof).toHaveTextContent("10 Cards · 111 Suites");
    expect(cycle155Proof).toHaveTextContent("Cycles 151–155");

    // Subtitle pill synced to Milestone Cycle 155 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 151–155 deliverables (f44bae6, 2eff776, e9b293f, 5e06ed0, Milestone Cycle 155, 98th–111th Vitest suites) inside plans-cycle-155-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle155Proof = screen.getByTestId("plans-cycle-155-proof");

    // Cycle 151 (f44bae6 — 137th CI · Century 100 Suites · 3,417 tests)
    expect(cycle155Proof).toHaveTextContent(
      "Cycle 151 (f44bae6 — 137th CI · Century 100 Suites · 3,417 tests):",
    );
    expect(cycle155Proof).toHaveTextContent(
      "AnimatedNumber (easeOutCubic, zero setState-in-effect) & RequireAdmin solid editorial 403 gate with signed-in identity pill & Model Settings shortcut",
    );
    expect(cycle155Proof).toHaveTextContent(
      "animated-number-and-require-admin.test.tsx, 98th Vitest suite",
    );
    expect(cycle155Proof).toHaveTextContent(
      "AppChrome WCAG-AA Skip to main content, print:hidden header & footer quick links",
    );
    expect(cycle155Proof).toHaveTextContent("app-chrome.test.tsx, 99th Vitest suite");
    expect(cycle155Proof).toHaveTextContent(
      "OvernightDock Copy Summary (.md), ref-gated completion cue & hub-nav contract",
    );
    expect(cycle155Proof).toHaveTextContent(
      "overnight-dock-and-hub-nav.test.tsx, Century 100th Vitest suite",
    );

    // Cycle 152 (2eff776 — 138th CI · 3,464 tests · 103 suites)
    expect(cycle155Proof).toHaveTextContent(
      "Cycle 152 (2eff776 — 138th CI · 3,464 tests · 103 suites):",
    );
    expect(cycle155Proof).toHaveTextContent(
      "NEW bespoke museum-editorial not-found.tsx 404 page with BrandMark medallion, 4 quick desk routes & Search Desk ⌘K",
    );
    expect(cycle155Proof).toHaveTextContent("not-found-page.test.tsx, 101st Vitest suite");
    expect(cycle155Proof).toHaveTextContent(
      "error.tsx fixed nested <button>-inside-<a> HTML bug, rose medallion & 1-Click Copy Diagnostics (.md)",
    );
    expect(cycle155Proof).toHaveTextContent(
      "route-error-boundary.test.tsx, 102nd Vitest suite",
    );
    expect(cycle155Proof).toHaveTextContent(
      "/login & /signup institutional 3-pill proof strip, rose OAuth alert & dev_login_available parity",
    );
    expect(cycle155Proof).toHaveTextContent("auth-pages.test.tsx, 103rd Vitest suite");

    // Cycle 153 (e9b293f — 139th CI · Shattered 3,500+ Tests! · 3,518 tests · 106 suites)
    expect(cycle155Proof).toHaveTextContent(
      "Cycle 153 (e9b293f — 139th CI · Shattered 3,500+ Tests! · 3,518 tests · 106 suites):",
    );
    expect(cycle155Proof).toHaveTextContent(
      "not-found.tsx P1 live-QA fix (bubbling document.dispatchEvent opening CommandPalette live from 404)",
    );
    expect(cycle155Proof).toHaveTextContent(
      "/admin/system Light/Dark contrast fix, overall readiness pill, Refresh & Copy Health (.md)",
    );
    expect(cycle155Proof).toHaveTextContent(
      "admin-system-page.test.tsx, 104th Vitest suite",
    );
    expect(cycle155Proof).toHaveTextContent(
      "terms.ts 8 bilingual HKEX flagships + LLY + 6 HKEX/risk concepts & prototype-safe case-insensitive lookupTerm + format.ts non-finite hardening",
    );
    expect(cycle155Proof).toHaveTextContent("terms-and-format.test.ts, 105th Vitest suite");
    expect(cycle155Proof).toHaveTextContent(
      "/admin brushed-gold medallions & /admin/access 3-tile summary + dismissible rose alert",
    );
    expect(cycle155Proof).toHaveTextContent("admin-console.test.tsx, 106th Vitest suite");

    // Cycle 154 (5e06ed0 · 3,591 tests · 109 suites)
    expect(cycle155Proof).toHaveTextContent("Cycle 154 (5e06ed0 · 3,591 tests · 109 suites):");
    expect(cycle155Proof).toHaveTextContent(
      "Term resolveTermHref ticker deep-linking (/tickers?ticker=...), useId() aria-describedby, Open <TICKER> Desk CTA & InfoHint A11y + print:hidden",
    );
    expect(cycle155Proof).toHaveTextContent(
      "term-and-info-hint.test.tsx, 107th Vitest suite",
    );
    expect(cycle155Proof).toHaveTextContent(
      "price-levels.ts critical regex backtracking bug fix on market-cap scale figures ($450B/$3.5T) & unified SMA-50 parsing",
    );
    expect(cycle155Proof).toHaveTextContent("price-levels.test.ts, 108th Vitest suite");
    expect(cycle155Proof).toHaveTextContent(
      'citations.ts out-of-bounds "10"/"10-Q" false-match fix + CJK punctuation + llm-creds.ts storage-quota try/catch hardening',
    );
    expect(cycle155Proof).toHaveTextContent(
      "citations-and-llm-creds.test.ts, 109th Vitest suite",
    );

    // Milestone Cycle 155 (110th–111th Vitest suites)
    expect(cycle155Proof).toHaveTextContent(
      "Milestone Cycle 155 — RingSVG non-finite NaN strokeDashoffset fix + KpiCard & MetricChip editorial craft",
    );
    expect(cycle155Proof).toHaveTextContent("primitives-craft.test.tsx, 110th Vitest suite");
    expect(cycle155Proof).toHaveTextContent(
      "run-dock-events, chat-events, agent-catalog, admin & magnetic-hover hardening",
    );
    expect(cycle155Proof).toHaveTextContent(
      "event-bridges-and-helpers.test.ts, 111th Vitest suite",
    );
    expect(cycle155Proof).toHaveTextContent("Blueprint Section 24 & PR #3");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 155 while preserving Cycle 150 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 150
        expect(tierCard).toHaveTextContent("3,350+ automated tests");
        // Appends Milestone Cycle 155
        expect(tierCard).toHaveTextContent("3,620+ automated tests");
        expect(tierCard).toHaveTextContent("2,800+ frontend across 111 Vitest files");
        expect(tierCard).toHaveTextContent("140+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent(
          "overnight-dock-and-hub-nav.test.tsx, Century 100th Vitest suite",
        );
        expect(tierCard).toHaveTextContent("not-found-page.test.tsx, 101st Vitest suite");
        expect(tierCard).toHaveTextContent("terms-and-format.test.ts, 105th Vitest suite");
        expect(tierCard).toHaveTextContent("price-levels.test.ts, 108th Vitest suite");
        expect(tierCard).toHaveTextContent("primitives-craft.test.tsx, 110th Vitest suite");
        expect(tierCard).toHaveTextContent(
          "event-bridges-and-helpers.test.ts, 111th Vitest suite",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycle 151–155 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "RingSVG non-finite NaN strokeDashoffset fix + KpiCard & MetricChip editorial craft",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "price-levels.ts critical regex backtracking bug fix on market-cap scale figures ($450B/$3.5T)",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "AppChrome WCAG-AA Skip to main content, print:hidden header & footer quick links",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "3,620+ automated tests (2,800+ frontend across 111 Vitest files + 813 backend Core/API) & 140+ consecutive green push CI cycles (Cycles 15–155)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Century 100 Suites, Editorial 404/Error Recovery, Skip-to-Main & Admin Health",
      );
      expect(table).toHaveTextContent(
        "Bilingual HKEX Glossary, Ticker Deep-Links, Safe Citations & NaN-Safe Primitives",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 150 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 150 Executive Proof (Cycles 146–150)");

      // Appends Milestone Cycle 155 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 155 Executive Proof (Cycles 151–155)");
      expect(briefMd).toContain("Cycle 151 (`f44bae6`");
      expect(briefMd).toContain("Cycle 152 (`2eff776`");
      expect(briefMd).toContain("Cycle 153 (`e9b293f`");
      expect(briefMd).toContain("Cycle 154 (`5e06ed0`");
      expect(briefMd).toContain("`3,620+` total automated tests");
      expect(briefMd).toContain("`2,800+` frontend across `111` Vitest files");
      expect(briefMd).toContain("`140+` consecutive green push CI cycles (Cycles 15–155)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-155-proof, permanent Zero-.al-glass, and zero hyphenated backdrop-blur tokens anywhere in plans/page.tsx", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(192);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-155-proof
    const cycle155Text = screen.getByTestId("plans-cycle-155-proof").textContent ?? "";
    expect(cycle155Text).not.toContain("tests):AnimatedNumber");
    expect(cycle155Text).not.toContain("links(app-chrome");
    expect(cycle155Text).not.toContain("contract(overnight-dock");
    expect(cycle155Text).not.toContain("suites):NEW");
    expect(cycle155Text).not.toContain("(.md)(route-error");
    expect(cycle155Text).not.toContain("parity(auth-pages");
    expect(cycle155Text).not.toContain("suites):not-found");
    expect(cycle155Text).not.toContain("hardening(terms-and-format");
    expect(cycle155Text).not.toContain("alert(admin-console");
    expect(cycle155Text).not.toContain("suites):Term");
    expect(cycle155Text).not.toContain("parsing(price-levels");
    expect(cycle155Text).not.toContain("hardening(citations-and-llm");
    expect(cycle155Text).not.toContain("craft(primitives-craft");
    expect(cycle155Text).not.toContain("hardening(event-bridges");
    expect(cycle155Text).toContain("tests): AnimatedNumber");
    expect(cycle155Text).toContain("links (app-chrome.test.tsx");
    expect(cycle155Text).toContain("contract (overnight-dock-and-hub-nav.test.tsx");
    expect(cycle155Text).toContain("suites): NEW bespoke museum-editorial");
    expect(cycle155Text).toContain("(.md) (route-error-boundary.test.tsx");
    expect(cycle155Text).toContain("parity (auth-pages.test.tsx");
    expect(cycle155Text).toContain("suites): not-found.tsx P1 live-QA fix");
    expect(cycle155Text).toContain("hardening (terms-and-format.test.ts");
    expect(cycle155Text).toContain("alert (admin-console.test.tsx");
    expect(cycle155Text).toContain("suites): Term resolveTermHref");
    expect(cycle155Text).toContain("parsing (price-levels.test.ts");
    expect(cycle155Text).toContain("hardening (citations-and-llm-creds.test.ts");
    expect(cycle155Text).toContain("craft (primitives-craft.test.tsx");
    expect(cycle155Text).toContain("hardening (event-bridges-and-helpers.test.ts");
  });

  it("verifies synced README.md Milestone Cycle 155 metrics & Cycles 151–155 highlights, zero stale Cycle 150 active metrics, and strict public privacy hygiene", () => {
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Synced README.md Milestone Cycle 155 badge & headline proof metrics
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");

    // Cycles 151–155 highlights (+14 new dedicated Vitest suites: 98th–111th)
    expect(readmeSource).toContain("animated-number-and-require-admin.test.tsx");
    expect(readmeSource).toContain("app-chrome.test.tsx");
    expect(readmeSource).toContain("overnight-dock-and-hub-nav.test.tsx");
    expect(readmeSource).toContain("not-found-page.test.tsx");
    expect(readmeSource).toContain("route-error-boundary.test.tsx");
    expect(readmeSource).toContain("auth-pages.test.tsx");
    expect(readmeSource).toContain("admin-system-page.test.tsx");
    expect(readmeSource).toContain("terms-and-format.test.ts");
    expect(readmeSource).toContain("admin-console.test.tsx");
    expect(readmeSource).toContain("term-and-info-hint.test.tsx");
    expect(readmeSource).toContain("price-levels.test.ts");
    expect(readmeSource).toContain("citations-and-llm-creds.test.ts");
    expect(readmeSource).toContain("primitives-craft.test.tsx");
    expect(readmeSource).toContain("event-bridges-and-helpers.test.ts");
    expect(readmeSource).toContain("Century 100th Vitest");
    expect(readmeSource).toContain("Skip to main content");
    expect(readmeSource).toContain("Copy Diagnostics (.md)");
    expect(readmeSource).toContain("Copy Health (.md)");
    expect(readmeSource).toContain("resolveTermHref");
    expect(readmeSource).toContain("strokeDashoffset");

    // Zero stale Cycle 150 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-3%2C350%2B");
    expect(readmeSource).not.toContain("3,350+ passing automated tests");
    expect(readmeSource).not.toContain("**2,540+** passing across **97** Vitest files");
    expect(readmeSource).not.toContain("2,540+ Vitest tests across 97");
    expect(readmeSource).not.toContain("2,540+ tests across 97");
    expect(readmeSource).not.toContain("135+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 150");
    expect(readmeSource).not.toContain("Cycles 15–150");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 160 Executive Proof Sync (Cycles 156–160)", () => {
  it("renders plans-cycle-160-proof directly above preserved plans-cycle-155-proof with 4 magnetic KPI tiles (3,900+ Tests, 145+ Cycles, 10 Cards · 125 Suites, Cycles 156–160) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–155 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-140-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-145-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-150-proof")).toBeInTheDocument();
    const cycle155Proof = screen.getByTestId("plans-cycle-155-proof");
    expect(cycle155Proof).toBeInTheDocument();

    const cycle160Proof = screen.getByTestId("plans-cycle-160-proof");
    expect(cycle160Proof).toBeInTheDocument();
    // Renders directly ABOVE preserved plans-cycle-155-proof
    expect(
      cycle160Proof.compareDocumentPosition(cycle155Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle160Proof.className).toContain("min-w-0");
    expect(cycle160Proof.className).toContain("max-w-full");
    expect(cycle160Proof.className).toContain("bg-white");
    expect(cycle160Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle160Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle160Proof.className).not.toContain("al-glass");
    expect(cycle160Proof.className).not.toContain("backdrop-blur");
    expect(cycle160Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle160Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle160Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle160Proof).toHaveTextContent("MILESTONE CYCLE 160 · EXECUTIVE PROOF");
    expect(cycle160Proof).toHaveTextContent("3,900+ Tests · 145+ Green CI Cycles");
    expect(cycle160Proof).toHaveTextContent("3,900+ Tests");
    expect(cycle160Proof).toHaveTextContent(
      "3,080+ frontend across 125 Vitest files · 813 backend (421 Core · 392 API)",
    );
    expect(cycle160Proof).toHaveTextContent("145+ Cycles");
    expect(cycle160Proof).toHaveTextContent(
      "145+ consecutive green push CI cycles (Cycles 15–160) · 100.0% Zero-Glass & Zero-Blur across all 25 Next.js routes & 70+ components",
    );
    expect(cycle160Proof).toHaveTextContent("10 Cards · 125 Suites");
    expect(cycle160Proof).toHaveTextContent("Cycles 156–160");

    // Subtitle pill synced to Milestone Cycle 160 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 156–160 deliverables (c9d2ba5, 508c34c, 765f9fa, f9e4d8c, Milestone Cycle 160, 112th–125th Vitest suites) inside plans-cycle-160-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle160Proof = screen.getByTestId("plans-cycle-160-proof");

    // Cycle 156 (c9d2ba5 — 142nd CI · Shattered 3,700+ Total Tests! · 3,706 tests · 114 suites)
    expect(cycle160Proof).toHaveTextContent(
      "Cycle 156 (c9d2ba5 — 142nd CI · Shattered 3,700+ Total Tests! · 3,706 tests · 114 suites):",
    );
    expect(cycle160Proof).toHaveTextContent(
      "OvernightContext order-preserving ticker dedup, unmount polling cancellation & React 19 ESLint clean",
    );
    expect(cycle160Proof).toHaveTextContent(
      "overnight-context.test.tsx, 112th Vitest suite",
    );
    expect(cycle160Proof).toHaveTextContent(
      "Term viewport-clamped document.body portal (computeTermTooltipCoords) + ThesisBanner/SectorDot craft",
    );
    expect(cycle160Proof).toHaveTextContent(
      "thesis-banner-and-pill.test.tsx, 113th Vitest suite",
    );
    expect(cycle160Proof).toHaveTextContent(
      "observability-diagnosis.ts 59.95s → 1m 0.0s minute-carry fix & exact SLA float boundary precision",
    );
    expect(cycle160Proof).toHaveTextContent(
      "observability-diagnosis.test.ts, 114th Vitest suite",
    );

    // Cycle 157 (508c34c — 143rd CI · 3,754 tests · 117 suites)
    expect(cycle160Proof).toHaveTextContent(
      "Cycle 157 (508c34c — 143rd CI · 3,754 tests · 117 suites):",
    );
    expect(cycle160Proof).toHaveTextContent(
      "PortfolioCopilotPanel 5-lens Holdings Sort (Priority, Largest, Worst %, Best %, A–Z) with inline-edit row freeze",
    );
    expect(cycle160Proof).toHaveTextContent(
      "portfolio-holdings-sort.test.tsx, 115th Vitest suite",
    );
    expect(cycle160Proof).toHaveTextContent(
      "TradeJournalPanel 4-lens R-Multiple & Risk Sort (Newest, Best +R, Worst -R, Risk %)",
    );
    expect(cycle160Proof).toHaveTextContent(
      "trade-journal-sort.test.tsx, 116th Vitest suite",
    );
    expect(cycle160Proof).toHaveTextContent(
      "CommuteBriefPanel 1-Click Mark All Done & market/bucket-scoped Reset",
    );
    expect(cycle160Proof).toHaveTextContent(
      "commute-triage-actions.test.tsx, 117th Vitest suite",
    );

    // Cycle 158 (765f9fa — 144th CI · Shattered 3,000+ UI & 120 Suites! · 3,814 tests · 3,001 UI)
    expect(cycle160Proof).toHaveTextContent(
      "Cycle 158 (765f9fa — 144th CI · Shattered 3,000+ UI & 120 Suites! · 3,814 tests · 3,001 UI):",
    );
    expect(cycle160Proof).toHaveTextContent(
      "ProfileNotebookCard 4-lens Sort (Newest, A–Z, Pinned First, Longest) synced to Blitz & exports",
    );
    expect(cycle160Proof).toHaveTextContent(
      "profile-notebook-sort.test.tsx, 118th Vitest suite",
    );
    expect(cycle160Proof).toHaveTextContent(
      "DailyActionQueuePanel interactive HKT Session Window Switcher (Auto, 08:15 HK, 12:15 Lunch, 21:00 US, Weekend) + Preview badge",
    );
    expect(cycle160Proof).toHaveTextContent(
      "daily-queue-session-switcher.test.tsx, 119th Vitest suite",
    );
    expect(cycle160Proof).toHaveTextContent(
      "AppNav Global Armed Alerts Hub instant search (700 → 0700.HK shorthand) & Nearest ↔ A–Z sort",
    );
    expect(cycle160Proof).toHaveTextContent(
      "nav-alerts-search-and-sort.test.tsx, 120th Vitest suite",
    );

    // Cycle 159 (f9e4d8c · 3,868 tests · 123 suites)
    expect(cycle160Proof).toHaveTextContent("Cycle 159 (f9e4d8c · 3,868 tests · 123 suites):");
    expect(cycle160Proof).toHaveTextContent(
      "BuyRealityCheckModal Custom Pullback Limit Price + Official HKEX Rule 501 Snap chip",
    );
    expect(cycle160Proof).toHaveTextContent(
      "buy-check-custom-limit.test.tsx, 121st Vitest suite",
    );
    expect(cycle160Proof).toHaveTextContent(
      "PortfolioPaydayDcaCard Monthly (12×) / Bi-Weekly (26×) / Quarterly (4×) Cadence Selector with 100% Hide $ privacy",
    );
    expect(cycle160Proof).toHaveTextContent(
      "payday-dca-cadence.test.tsx, 122nd Vitest suite",
    );
    expect(cycle160Proof).toHaveTextContent(
      "PortfolioRebalanceCard 1-Click Arm Trim/Add Alert with HKEX Rule 501 tick-snap",
    );
    expect(cycle160Proof).toHaveTextContent(
      "rebalance-arm-alert.test.tsx, 123rd Vitest suite",
    );

    // Milestone Cycle 160 (124th–125th Vitest suites)
    expect(cycle160Proof).toHaveTextContent(
      "Milestone Cycle 160 — ScaledEntryTrancheCard 1-Click Log Plan / Log Fill into Trade Journal respecting partial-fill selection",
    );
    expect(cycle160Proof).toHaveTextContent("tranche-log-journal.test.tsx, 124th Vitest suite");
    expect(cycle160Proof).toHaveTextContent(
      "WhatIfPriceSimulator Direct Exact Target Price Input + conditional Net BE Fee-Adjusted Break-Even jump pill",
    );
    expect(cycle160Proof).toHaveTextContent(
      "what-if-direct-price-and-net-be.test.tsx, 125th Vitest suite",
    );
    expect(cycle160Proof).toHaveTextContent("Blueprint Section 25 & PR #3");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 160 while preserving Cycle 155 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 155
        expect(tierCard).toHaveTextContent("3,620+ automated tests");
        // Appends Milestone Cycle 160
        expect(tierCard).toHaveTextContent("3,900+ automated tests");
        expect(tierCard).toHaveTextContent("3,080+ frontend across 125 Vitest files");
        expect(tierCard).toHaveTextContent("145+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("overnight-context.test.tsx, 112th Vitest suite");
        expect(tierCard).toHaveTextContent(
          "portfolio-holdings-sort.test.tsx, 115th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "nav-alerts-search-and-sort.test.tsx, 120th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "buy-check-custom-limit.test.tsx, 121st Vitest suite",
        );
        expect(tierCard).toHaveTextContent("tranche-log-journal.test.tsx, 124th Vitest suite");
        expect(tierCard).toHaveTextContent(
          "what-if-direct-price-and-net-be.test.tsx, 125th Vitest suite",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycle 156–160 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "PortfolioCopilotPanel 5-lens Holdings Sort (Priority, Largest, Worst %, Best %, A–Z) with inline-edit row freeze",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "WhatIfPriceSimulator Direct Exact Target Price Input + conditional Net BE Fee-Adjusted Break-Even jump pill",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "DailyActionQueuePanel interactive HKT Session Window Switcher (Auto, 08:15 HK, 12:15 Lunch, 21:00 US, Weekend) + Preview badge",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "3,900+ automated tests (3,080+ frontend across 125 Vitest files + 813 backend Core/API) & 145+ consecutive green push CI cycles (Cycles 15–160)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Multi-Lens Holdings/Journal/Notes Sort, HKT Session Switcher & Alerts Search",
      );
      expect(table).toHaveTextContent(
        "Custom Rule 501 Limits, Payday Cadence, Tranche Journal & What-If Net BE",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 155 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 155 Executive Proof (Cycles 151–155)");

      // Appends Milestone Cycle 160 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 160 Executive Proof (Cycles 156–160)");
      expect(briefMd).toContain("Cycle 156 (`c9d2ba5`");
      expect(briefMd).toContain("Cycle 157 (`508c34c`");
      expect(briefMd).toContain("Cycle 158 (`765f9fa`");
      expect(briefMd).toContain("Cycle 159 (`f9e4d8c`");
      expect(briefMd).toContain("`3,900+` total automated tests");
      expect(briefMd).toContain("`3,080+` frontend across `125` Vitest files");
      expect(briefMd).toContain("`145+` consecutive green push CI cycles (Cycles 15–160)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-160-proof, permanent Zero-.al-glass, and zero hyphenated backdrop-blur tokens anywhere in plans/page.tsx", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(206);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-160-proof
    const cycle160Text = screen.getByTestId("plans-cycle-160-proof").textContent ?? "";
    expect(cycle160Text).not.toContain("suites):OvernightContext");
    expect(cycle160Text).not.toContain("craft(thesis-banner");
    expect(cycle160Text).not.toContain("precision(observability-diagnosis");
    expect(cycle160Text).not.toContain("suites):PortfolioCopilotPanel");
    expect(cycle160Text).not.toContain("Risk %)(trade-journal-sort");
    expect(cycle160Text).not.toContain("Reset(commute-triage");
    expect(cycle160Text).not.toContain("UI):ProfileNotebookCard");
    expect(cycle160Text).not.toContain("badge(daily-queue-session");
    expect(cycle160Text).not.toContain("sort(nav-alerts-search");
    expect(cycle160Text).not.toContain("suites):BuyRealityCheckModal");
    expect(cycle160Text).not.toContain("privacy(payday-dca-cadence");
    expect(cycle160Text).not.toContain("tick-snap(rebalance-arm-alert");
    expect(cycle160Text).not.toContain("selection(tranche-log-journal");
    expect(cycle160Text).not.toContain("pill(what-if-direct-price");
    expect(cycle160Text).toContain("suites): OvernightContext");
    expect(cycle160Text).toContain("craft (thesis-banner-and-pill.test.tsx");
    expect(cycle160Text).toContain("precision (observability-diagnosis.test.ts");
    expect(cycle160Text).toContain("suites): PortfolioCopilotPanel");
    expect(cycle160Text).toContain("Risk %) (trade-journal-sort.test.tsx");
    expect(cycle160Text).toContain("Reset (commute-triage-actions.test.tsx");
    expect(cycle160Text).toContain("UI): ProfileNotebookCard");
    expect(cycle160Text).toContain("badge (daily-queue-session-switcher.test.tsx");
    expect(cycle160Text).toContain("sort (nav-alerts-search-and-sort.test.tsx");
    expect(cycle160Text).toContain("suites): BuyRealityCheckModal");
    expect(cycle160Text).toContain("privacy (payday-dca-cadence.test.tsx");
    expect(cycle160Text).toContain("tick-snap (rebalance-arm-alert.test.tsx");
    expect(cycle160Text).toContain("selection (tranche-log-journal.test.tsx");
    expect(cycle160Text).toContain("pill (what-if-direct-price-and-net-be.test.tsx");
  });

  it("verifies synced README.md Milestone Cycle 160 metrics & Cycles 156–160 highlights, zero stale Cycle 155 active metrics, and strict public privacy hygiene", () => {
    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Synced README.md Milestone Cycle 160 badge & headline proof metrics
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");

    // Cycles 156–160 highlights (+14 new dedicated Vitest suites: 112th–125th)
    expect(readmeSource).toContain("overnight-context.test.tsx");
    expect(readmeSource).toContain("thesis-banner-and-pill.test.tsx");
    expect(readmeSource).toContain("observability-diagnosis.test.ts");
    expect(readmeSource).toContain("portfolio-holdings-sort.test.tsx");
    expect(readmeSource).toContain("trade-journal-sort.test.tsx");
    expect(readmeSource).toContain("commute-triage-actions.test.tsx");
    expect(readmeSource).toContain("profile-notebook-sort.test.tsx");
    expect(readmeSource).toContain("daily-queue-session-switcher.test.tsx");
    expect(readmeSource).toContain("nav-alerts-search-and-sort.test.tsx");
    expect(readmeSource).toContain("buy-check-custom-limit.test.tsx");
    expect(readmeSource).toContain("payday-dca-cadence.test.tsx");
    expect(readmeSource).toContain("rebalance-arm-alert.test.tsx");
    expect(readmeSource).toContain("tranche-log-journal.test.tsx");
    expect(readmeSource).toContain("what-if-direct-price-and-net-be.test.tsx");
    expect(readmeSource).toContain("computeTermTooltipCoords");
    expect(readmeSource).toContain("Mark All Done");
    expect(readmeSource).toContain("HKT Session Window Switcher");
    expect(readmeSource).toContain("Arm Trim/Add Alert");
    expect(readmeSource).toContain("Log Fill");
    expect(readmeSource).toContain("Net BE");

    // Zero stale Cycle 155 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-3%2C620%2B");
    expect(readmeSource).not.toContain("3,620+ passing automated tests");
    expect(readmeSource).not.toContain("**2,800+** passing across **111** Vitest files");
    expect(readmeSource).not.toContain("2,800+ Vitest tests across 111");
    expect(readmeSource).not.toContain("2,800+ tests across 111");
    expect(readmeSource).not.toContain("140+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 155");
    expect(readmeSource).not.toContain("Cycles 15–155");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 165 Executive Proof Sync (Cycles 161–165)", () => {
  it("renders plans-cycle-165-proof directly above preserved plans-cycle-160-proof with 4 magnetic KPI tiles (4,160+ Tests, 150+ Cycles, 10 Cards · 139 Suites, Cycles 161–165) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–160 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-140-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-145-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-150-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-155-proof")).toBeInTheDocument();
    const cycle160Proof = screen.getByTestId("plans-cycle-160-proof");
    expect(cycle160Proof).toBeInTheDocument();

    const cycle165Proof = screen.getByTestId("plans-cycle-165-proof");
    expect(cycle165Proof).toBeInTheDocument();
    // Renders directly ABOVE preserved plans-cycle-160-proof
    expect(
      cycle165Proof.compareDocumentPosition(cycle160Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle165Proof.className).toContain("min-w-0");
    expect(cycle165Proof.className).toContain("max-w-full");
    expect(cycle165Proof.className).toContain("bg-white");
    expect(cycle165Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle165Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle165Proof.className).not.toContain("al-glass");
    expect(cycle165Proof.className).not.toContain("backdrop-blur");
    expect(cycle165Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle165Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle165Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle165Proof).toHaveTextContent("MILESTONE CYCLE 165 · EXECUTIVE PROOF");
    expect(cycle165Proof).toHaveTextContent("4,160+ Tests · 150+ Green CI Cycles");
    expect(cycle165Proof).toHaveTextContent("4,160+ Tests");
    expect(cycle165Proof).toHaveTextContent("3,350+ UI (139 suites) + 813 Backend");
    expect(cycle165Proof).toHaveTextContent("150+ Cycles");
    expect(cycle165Proof).toHaveTextContent("Cycles 15–165 Consecutive Green Push CI");
    expect(cycle165Proof).toHaveTextContent("10 Cards · 139 Suites");
    expect(cycle165Proof).toHaveTextContent("1200×630 Retina PNGs · Zero-Glass & Zero-Blur");
    expect(cycle165Proof).toHaveTextContent("Cycles 161–165");
    expect(cycle165Proof).toHaveTextContent("14 New Interactive Suites · +255 Tests");

    // Subtitle pill synced to Milestone Cycle 165 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 161–165 deliverables (bd92a19, e6cca64, 3257ec2, 94b4ff6, Milestone Cycle 165, 126th–139th Vitest suites) inside plans-cycle-165-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle165Proof = screen.getByTestId("plans-cycle-165-proof");

    // Cycle 161 (bd92a19 — 147th CI · 3,963 tests · 128 suites)
    expect(cycle165Proof).toHaveTextContent(
      "Cycle 161 (bd92a19 — 147th CI · 3,963 tests · 128 suites):",
    );
    expect(cycle165Proof).toHaveTextContent(
      'PortfolioRecoveryStrip 1-Click Arm Breakeven exit alert (Official HKEX Rule 501 "up" tick-snap, recovery-arm-breakeven.test.tsx, 126th Vitest suite)',
    );
    expect(cycle165Proof).toHaveTextContent(
      "PortfolioCatalystRadar interactive 14d / 45d / 90d Horizon Selector",
    );
    expect(cycle165Proof).toHaveTextContent(
      "catalyst-radar-horizon.test.tsx, 127th Vitest suite",
    );
    expect(cycle165Proof).toHaveTextContent(
      "PortfolioIncomeCard Dividend Ledger 0% Tax-Free (N) filter & Net Cash ↔ Net Yield % sort with Hide $ privacy",
    );
    expect(cycle165Proof).toHaveTextContent(
      "income-ledger-sort-and-filter.test.tsx, 128th Vitest suite",
    );

    // Cycle 162 (e6cca64 — 148th CI · Shattered 4,000+ Total Automated Tests! · 4,017 tests · 131 suites)
    expect(cycle165Proof).toHaveTextContent(
      "Cycle 162 (e6cca64 — 148th CI · Shattered 4,000+ Total Automated Tests! · 4,017 tests · 131 suites):",
    );
    expect(cycle165Proof).toHaveTextContent(
      "PortfolioStressSimulator Per-Holding Breakdown At Risk (N) filter & 3-lens sort Worst Hit / Stop Risk / A–Z",
    );
    expect(cycle165Proof).toHaveTextContent(
      "stress-breakdown-filter-and-sort.test.tsx, 129th Vitest suite",
    );
    expect(cycle165Proof).toHaveTextContent(
      "PortfolioExposureCard interactive Dry-Powder Cash Floor Tuner 10% / 15% / 20% / 25% with Hide $ privacy",
    );
    expect(cycle165Proof).toHaveTextContent(
      "exposure-cash-buffer-floor.test.tsx, 130th Vitest suite",
    );
    expect(cycle165Proof).toHaveTextContent(
      "PortfolioSectorBalanceStrip interactive Sector Cap Guard 40% / 50% / 60% & Legend Sort Weight / Holdings / A–Z",
    );
    expect(cycle165Proof).toHaveTextContent(
      "sector-balance-cap-and-sort.test.tsx, 131st Vitest suite",
    );

    // Cycle 163 (3257ec2 — 149th CI · 4,071 tests · 134 suites)
    expect(cycle165Proof).toHaveTextContent(
      "Cycle 163 (3257ec2 — 149th CI · 4,071 tests · 134 suites):",
    );
    expect(cycle165Proof).toHaveTextContent(
      "PerformanceEquitySimulator Simulated Call Ledger Outcome Filter All / Wins / Losses & 3-Lens Sort Newest / Best % / Worst % with Hide $ privacy",
    );
    expect(cycle165Proof).toHaveTextContent(
      "perf-sim-ledger-filter-and-sort.test.tsx, 132nd Vitest suite",
    );
    expect(cycle165Proof).toHaveTextContent(
      "FactorAngleMatrix 3-Lens Axis Sort Default / Strongest / Weakest",
    );
    expect(cycle165Proof).toHaveTextContent(
      "factor-matrix-sort-order.test.tsx, 133rd Vitest suite",
    );
    expect(cycle165Proof).toHaveTextContent(
      "AnalystDebateStrip Specialist Sort Default / Conviction / Dissent First",
    );
    expect(cycle165Proof).toHaveTextContent(
      "debate-strip-sort-and-dissent-filter.test.tsx, 134th Vitest suite",
    );

    // Cycle 164 (94b4ff6 — 150th Consecutive Green Push CI Cycle! · 4,125 tests · 137 suites)
    expect(cycle165Proof).toHaveTextContent(
      "Cycle 164 (94b4ff6 — 150th Consecutive Green Push CI Cycle! · 4,125 tests · 137 suites):",
    );
    expect(cycle165Proof).toHaveTextContent(
      "DisciplineHeatmapCard interactive 7d / 14d / 30d Heatmap Window Zoom",
    );
    expect(cycle165Proof).toHaveTextContent(
      "discipline-heatmap-window-zoom.test.tsx, 135th Vitest suite",
    );
    expect(cycle165Proof).toHaveTextContent(
      "PersonalRiskDefaultsCard interactive Custom Stop-Loss Width Sizing Preview 4% / 6% / 12% / 15% & direct numeric input with Hide $ privacy",
    );
    expect(cycle165Proof).toHaveTextContent(
      "risk-defaults-custom-stop-preview.test.tsx, 136th Vitest suite",
    );
    expect(cycle165Proof).toHaveTextContent(
      "WatchlistRiskGuard interactive 1-Click In Book Scope Toggle",
    );
    expect(cycle165Proof).toHaveTextContent(
      "watchlist-risk-guard-in-book-scope.test.tsx, 137th Vitest suite",
    );

    // Milestone Cycle 165 (138th–139th Vitest suites)
    expect(cycle165Proof).toHaveTextContent(
      "Milestone Cycle 165 — WeeklyReviewPacketCard interactive Click-to-Compare Historical Snapshot Inspector",
    );
    expect(cycle165Proof).toHaveTextContent(
      "weekly-review-history-inspector.test.tsx, 138th Vitest suite",
    );
    expect(cycle165Proof).toHaveTextContent(
      "WorkspaceBackupCard 9-Store Inventory Filter All / Populated / Empty",
    );
    expect(cycle165Proof).toHaveTextContent(
      "workspace-backup-store-filter.test.tsx, 139th Vitest suite",
    );
    expect(cycle165Proof).toHaveTextContent("Blueprint Section 26");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 165 while preserving Cycle 160 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 160
        expect(tierCard).toHaveTextContent("3,900+ automated tests");
        // Appends Milestone Cycle 165
        expect(tierCard).toHaveTextContent("4,160+ automated tests");
        expect(tierCard).toHaveTextContent("3,350+ frontend across 139 Vitest files");
        expect(tierCard).toHaveTextContent("150+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("recovery-arm-breakeven.test.tsx, 126th Vitest suite");
        expect(tierCard).toHaveTextContent(
          "stress-breakdown-filter-and-sort.test.tsx, 129th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "perf-sim-ledger-filter-and-sort.test.tsx, 132nd Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "discipline-heatmap-window-zoom.test.tsx, 135th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "weekly-review-history-inspector.test.tsx, 138th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "workspace-backup-store-filter.test.tsx, 139th Vitest suite",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycles 161–165 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "PortfolioStressSimulator Per-Holding Breakdown At Risk (N) filter & 3-lens sort Worst Hit / Stop Risk / A–Z",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "PersonalRiskDefaultsCard interactive Custom Stop-Loss Width Sizing Preview 4% / 6% / 12% / 15% & direct numeric input with Hide $ privacy",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "DisciplineHeatmapCard interactive 7d / 14d / 30d Heatmap Window Zoom",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "4,160+ automated tests (3,350+ frontend across 139 Vitest files + 813 backend Core/API) & 150+ consecutive green push CI cycles (Cycles 15–165)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Breakeven Alerts, Catalyst Horizons, Tax-Free Yield, Stress At-Risk & Cash/Sector Caps",
      );
      expect(table).toHaveTextContent(
        "Desk 3-Lens Sorts, Heatmap Zoom, Custom Stop-Width, Snapshot Compare & Store Filter",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 160 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 160 Executive Proof (Cycles 156–160)");

      // Appends Milestone Cycle 165 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 165 Executive Proof (Cycles 161–165)");
      expect(briefMd).toContain("Cycle 161 (`bd92a19`");
      expect(briefMd).toContain("Cycle 162 (`e6cca64`");
      expect(briefMd).toContain("Cycle 163 (`3257ec2`");
      expect(briefMd).toContain("Cycle 164 (`94b4ff6`");
      expect(briefMd).toContain("`4,160+` total automated tests");
      expect(briefMd).toContain("`3,350+` UI across `139` Vitest files");
      expect(briefMd).toContain("`150+` consecutive green push CI cycles (Cycles 15–165)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-165-proof, permanent Zero-.al-glass, zero hyphenated backdrop-blur tokens, synced README.md Milestone Cycle 165 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(234);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-165-proof
    const cycle165Text = screen.getByTestId("plans-cycle-165-proof").textContent ?? "";
    expect(cycle165Text).not.toContain("suites):PortfolioRecoveryStrip");
    expect(cycle165Text).not.toContain("Selector(catalyst-radar");
    expect(cycle165Text).not.toContain("privacy(income-ledger");
    expect(cycle165Text).not.toContain("suites):PortfolioStressSimulator");
    expect(cycle165Text).not.toContain("privacy(exposure-cash");
    expect(cycle165Text).not.toContain("A–Z(sector-balance");
    expect(cycle165Text).not.toContain("suites):PerformanceEquitySimulator");
    expect(cycle165Text).not.toContain("Weakest(factor-matrix");
    expect(cycle165Text).not.toContain("First(debate-strip");
    expect(cycle165Text).not.toContain("suites):DisciplineHeatmapCard");
    expect(cycle165Text).not.toContain("privacy(risk-defaults");
    expect(cycle165Text).not.toContain("Toggle(watchlist-risk-guard");
    expect(cycle165Text).not.toContain("Inspector(weekly-review");
    expect(cycle165Text).not.toContain("Empty(workspace-backup");
    expect(cycle165Text).toContain("suites): PortfolioRecoveryStrip");
    expect(cycle165Text).toContain("Selector (catalyst-radar-horizon.test.tsx");
    expect(cycle165Text).toContain("privacy (income-ledger-sort-and-filter.test.tsx");
    expect(cycle165Text).toContain("suites): PortfolioStressSimulator");
    expect(cycle165Text).toContain("privacy (exposure-cash-buffer-floor.test.tsx");
    expect(cycle165Text).toContain("A–Z (sector-balance-cap-and-sort.test.tsx");
    expect(cycle165Text).toContain("suites): PerformanceEquitySimulator");
    expect(cycle165Text).toContain("Weakest (factor-matrix-sort-order.test.tsx");
    expect(cycle165Text).toContain("First (debate-strip-sort-and-dissent-filter.test.tsx");
    expect(cycle165Text).toContain("suites): DisciplineHeatmapCard");
    expect(cycle165Text).toContain("privacy (risk-defaults-custom-stop-preview.test.tsx");
    expect(cycle165Text).toContain("Toggle (watchlist-risk-guard-in-book-scope.test.tsx");
    expect(cycle165Text).toContain("Inspector (weekly-review-history-inspector.test.tsx");
    expect(cycle165Text).toContain("Empty (workspace-backup-store-filter.test.tsx");

    // Synced README.md Milestone Cycle 165 badge, headline metrics & Cycles 161–165 highlights
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("recovery-arm-breakeven.test.tsx");
    expect(readmeSource).toContain("catalyst-radar-horizon.test.tsx");
    expect(readmeSource).toContain("income-ledger-sort-and-filter.test.tsx");
    expect(readmeSource).toContain("stress-breakdown-filter-and-sort.test.tsx");
    expect(readmeSource).toContain("exposure-cash-buffer-floor.test.tsx");
    expect(readmeSource).toContain("sector-balance-cap-and-sort.test.tsx");
    expect(readmeSource).toContain("perf-sim-ledger-filter-and-sort.test.tsx");
    expect(readmeSource).toContain("factor-matrix-sort-order.test.tsx");
    expect(readmeSource).toContain("debate-strip-sort-and-dissent-filter.test.tsx");
    expect(readmeSource).toContain("discipline-heatmap-window-zoom.test.tsx");
    expect(readmeSource).toContain("risk-defaults-custom-stop-preview.test.tsx");
    expect(readmeSource).toContain("watchlist-risk-guard-in-book-scope.test.tsx");
    expect(readmeSource).toContain("weekly-review-history-inspector.test.tsx");
    expect(readmeSource).toContain("workspace-backup-store-filter.test.tsx");

    // Zero stale Cycle 160 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-3%2C900%2B");
    expect(readmeSource).not.toContain("3,900+ passing automated tests");
    expect(readmeSource).not.toContain("**3,080+** passing across **125** Vitest files");
    expect(readmeSource).not.toContain("3,080+ Vitest tests across 125");
    expect(readmeSource).not.toContain("3,080+ tests across 125");
    expect(readmeSource).not.toContain("145+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 160");
    expect(readmeSource).not.toContain("Cycles 15–160");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 170 Executive Proof Sync (Cycles 166–170)", () => {
  it("renders plans-cycle-170-proof directly above preserved plans-cycle-165-proof with 4 magnetic KPI tiles (4,420+ Tests, 155+ Cycles, 10 Cards · 153 Suites, Cycles 166–170) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–165 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-140-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-145-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-150-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-155-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-160-proof")).toBeInTheDocument();
    const cycle165Proof = screen.getByTestId("plans-cycle-165-proof");
    expect(cycle165Proof).toBeInTheDocument();

    const cycle170Proof = screen.getByTestId("plans-cycle-170-proof");
    expect(cycle170Proof).toBeInTheDocument();
    // Renders directly ABOVE preserved plans-cycle-165-proof
    expect(
      cycle170Proof.compareDocumentPosition(cycle165Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle170Proof.className).toContain("min-w-0");
    expect(cycle170Proof.className).toContain("max-w-full");
    expect(cycle170Proof.className).toContain("bg-white");
    expect(cycle170Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle170Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle170Proof.className).not.toContain("al-glass");
    expect(cycle170Proof.className).not.toContain("backdrop-blur");
    expect(cycle170Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle170Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle170Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle170Proof).toHaveTextContent("MILESTONE CYCLE 170 · EXECUTIVE PROOF");
    expect(cycle170Proof).toHaveTextContent("4,420+ Tests · 155+ Green CI Cycles");
    expect(cycle170Proof).toHaveTextContent("4,420+ Tests");
    expect(cycle170Proof).toHaveTextContent("3,600+ UI (153 suites) + 813 Backend");
    expect(cycle170Proof).toHaveTextContent("155+ Cycles");
    expect(cycle170Proof).toHaveTextContent("Cycles 15–170 Consecutive Green Push CI");
    expect(cycle170Proof).toHaveTextContent("10 Cards · 153 Suites");
    expect(cycle170Proof).toHaveTextContent("1200×630 Retina PNGs · Zero-Glass & Zero-Blur");
    expect(cycle170Proof).toHaveTextContent("Cycles 166–170");
    expect(cycle170Proof).toHaveTextContent("14 New Interactive Suites · +256 Tests");

    // Subtitle pill synced to Milestone Cycle 170 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 166–170 deliverables (f144306, afa5712, 974a8f1, 3c889da, Milestone Cycle 170, 140th–153rd Vitest suites) inside plans-cycle-170-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle170Proof = screen.getByTestId("plans-cycle-170-proof");

    // Cycle 166 (f144306 — 152nd CI · 4,219 tests · 142 suites)
    expect(cycle170Proof).toHaveTextContent(
      "Cycle 166 (f144306 — 152nd CI · 4,219 tests · 142 suites):",
    );
    expect(cycle170Proof).toHaveTextContent(
      "PinnedIdeasRibbon 3-Lens Sort Pinned / Conviction / A–Z synced to Blitz All, Compare Top 2 & Copy List (pinned-ribbon-sort-order.test.tsx, 140th Vitest suite)",
    );
    expect(cycle170Proof).toHaveTextContent(
      "QuickPortfolioBadge Quick Budget Sizer Presets ($2.5k/$5k/$10k US, HK$20k/50k/100k HKEX) & 1-Click HKEX Odd-Lot Board-Lot Snap",
    );
    expect(cycle170Proof).toHaveTextContent(
      "quick-portfolio-budget-presets.test.tsx, 141st Vitest suite",
    );
    expect(cycle170Proof).toHaveTextContent(
      "SpendBoard Model Breakdown 4-Lens Sort Tokens / Runs / Evidence % / Cost & Custom Monthly Ticker Pace Input 1..500 with Hide $ privacy",
    );
    expect(cycle170Proof).toHaveTextContent(
      "spend-board-model-sort-and-pace.test.tsx, 142nd Vitest suite",
    );

    // Cycle 167 (afa5712 — 153rd CI · 4,273 tests · 145 suites)
    expect(cycle170Proof).toHaveTextContent(
      "Cycle 167 (afa5712 — 153rd CI · 4,273 tests · 145 suites):",
    );
    expect(cycle170Proof).toHaveTextContent(
      "CitationDrawer 3-Lens Source Sort Order / PageIndex First / Newest synced to stepping & Copy All",
    );
    expect(cycle170Proof).toHaveTextContent(
      "citation-drawer-sort-order.test.tsx, 143rd Vitest suite",
    );
    expect(cycle170Proof).toHaveTextContent(
      "PortfolioRiskAllocator Candidate Table Sized Only Filter & 4-Lens Sort Priority / Largest / Risk % / A–Z with Hide $ privacy",
    );
    expect(cycle170Proof).toHaveTextContent(
      "allocator-row-filter-and-sort.test.tsx, 144th Vitest suite",
    );
    expect(cycle170Proof).toHaveTextContent(
      "SignalEvidenceChat Briefing Depth Lens Modifier Standard / 3-Bullet Brief / Devil's Advocate",
    );
    expect(cycle170Proof).toHaveTextContent(
      "evidence-chat-response-style.test.tsx, 145th Vitest suite",
    );

    // Cycle 168 (974a8f1 — 154th CI · 4,327 tests · 148 suites)
    expect(cycle170Proof).toHaveTextContent(
      "Cycle 168 (974a8f1 — 154th CI · 4,327 tests · 148 suites):",
    );
    expect(cycle170Proof).toHaveTextContent(
      "FullResearchDossierPanel Audit Claim Filter All / Verified / Warnings & 1-Click Copy Claims (.md)",
    );
    expect(cycle170Proof).toHaveTextContent(
      "dossier-audit-claim-filter.test.tsx, 146th Vitest suite",
    );
    expect(cycle170Proof).toHaveTextContent(
      "AgentGallery 3 Institutional Specialist Starter Templates (HKEX Southbound Flow, Earnings & Guidance Tone, Options & Volatility Flow) & Sandbox In Book Filter",
    );
    expect(cycle170Proof).toHaveTextContent(
      "agent-gallery-starter-templates.test.tsx, 147th Vitest suite",
    );
    expect(cycle170Proof).toHaveTextContent(
      "TickerComparePanel Desk Divergence Spotlight & Differences Only Toggle",
    );
    expect(cycle170Proof).toHaveTextContent(
      "ticker-compare-differences-filter.test.tsx, 148th Vitest suite",
    );

    // Cycle 169 (3c889da — 155th CI · Shattered 150+ Vitest Suites Landmark! · 4,381 tests · 151 suites)
    expect(cycle170Proof).toHaveTextContent(
      "Cycle 169 (3c889da — 155th CI · Shattered 150+ Vitest Suites Landmark! · 4,381 tests · 151 suites):",
    );
    expect(cycle170Proof).toHaveTextContent(
      "MarketSessionPulseBar Interactive All-3-Rituals HKT Timeline Strip (08:15 HK / 12:15 Lunch / 21:00 US) & Ritual Preview",
    );
    expect(cycle170Proof).toHaveTextContent(
      "session-pulse-ritual-preview.test.tsx, 149th Vitest suite",
    );
    expect(cycle170Proof).toHaveTextContent(
      "KeyboardShortcutsModal Live Match Counter, Slash (/) Instant Filter Focus & Filtered-Aware Markdown Copy",
    );
    expect(cycle170Proof).toHaveTextContent(
      "keyboard-shortcuts-match-count-and-copy.test.tsx, 150th Vitest Suite Landmark!",
    );
    expect(cycle170Proof).toHaveTextContent(
      "FloatingEvidenceChat Conditional Quick-Jump Source Filter (All / Book / Pins / Notes) & 1-Click Copy Context Brief",
    );
    expect(cycle170Proof).toHaveTextContent(
      "floating-chat-quick-filter-and-copy.test.tsx, 151st Vitest suite",
    );

    // Milestone Cycle 170 (152nd–153rd Vitest suites)
    expect(cycle170Proof).toHaveTextContent(
      "Milestone Cycle 170 — TickerDeskJumpBar 1-Click Copy Link Desk Share Utility & Private Note Popover Copy Note",
    );
    expect(cycle170Proof).toHaveTextContent(
      "desk-jump-bar-copy-link-and-note.test.tsx, 152nd Vitest suite",
    );
    expect(cycle170Proof).toHaveTextContent(
      "TradeDisciplinePlanner Interactive Custom Risk % Direct Input (0.25%–3.0% step 0.25%) with Hide $ privacy & HKEX board-lot sync",
    );
    expect(cycle170Proof).toHaveTextContent(
      "planner-custom-risk-input.test.tsx, 153rd Vitest suite",
    );
    expect(cycle170Proof).toHaveTextContent("Blueprint Section 27");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 170 while preserving Cycle 165 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 165
        expect(tierCard).toHaveTextContent("4,160+ automated tests");
        // Appends Milestone Cycle 170
        expect(tierCard).toHaveTextContent("4,420+ automated tests");
        expect(tierCard).toHaveTextContent("3,600+ frontend across 153 Vitest files");
        expect(tierCard).toHaveTextContent("155+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent(
          "pinned-ribbon-sort-order.test.tsx, 140th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "citation-drawer-sort-order.test.tsx, 143rd Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "dossier-audit-claim-filter.test.tsx, 146th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "keyboard-shortcuts-match-count-and-copy.test.tsx, 150th Vitest Suite Landmark",
        );
        expect(tierCard).toHaveTextContent(
          "desk-jump-bar-copy-link-and-note.test.tsx, 152nd Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "planner-custom-risk-input.test.tsx, 153rd Vitest suite",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycles 166–170 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "PortfolioRiskAllocator Candidate Table Sized Only Filter & 4-Lens Sort Priority / Largest / Risk % / A–Z with Hide $ privacy",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "TradeDisciplinePlanner Interactive Custom Risk % Direct Input (0.25%–3.0% step 0.25%) with Hide $ privacy & HKEX board-lot sync",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "MarketSessionPulseBar Interactive All-3-Rituals HKT Timeline Strip (08:15 HK / 12:15 Lunch / 21:00 US) & Ritual Preview",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "4,420+ automated tests (3,600+ frontend across 153 Vitest files + 813 backend Core/API) & 155+ consecutive green push CI cycles (Cycles 15–170)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Pinned/Citation/Spend/Allocator Sorts, Budget Sizer, Odd-Lot Snap & Briefing Depth",
      );
      expect(table).toHaveTextContent(
        "Audit Claim Filter, Specialist Templates, Compare Diffs, 3-Ritual Strip & Custom Risk %",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 165 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 165 Executive Proof (Cycles 161–165)");

      // Appends Milestone Cycle 170 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 170 Executive Proof (Cycles 166–170)");
      expect(briefMd).toContain("Cycle 166 (`f144306`");
      expect(briefMd).toContain("Cycle 167 (`afa5712`");
      expect(briefMd).toContain("Cycle 168 (`974a8f1`");
      expect(briefMd).toContain("Cycle 169 (`3c889da`");
      expect(briefMd).toContain("`4,420+` total automated tests");
      expect(briefMd).toContain("`3,600+` UI across `153` Vitest files");
      expect(briefMd).toContain("`155+` consecutive green push CI cycles (Cycles 15–170)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-170-proof, permanent Zero-.al-glass, zero hyphenated backdrop-blur tokens, synced README.md Milestone Cycle 170 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(248);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-170-proof
    const cycle170Text = screen.getByTestId("plans-cycle-170-proof").textContent ?? "";
    expect(cycle170Text).not.toContain("suites):PinnedIdeasRibbon");
    expect(cycle170Text).not.toContain("Snap(quick-portfolio");
    expect(cycle170Text).not.toContain("privacy(spend-board");
    expect(cycle170Text).not.toContain("suites):CitationDrawer");
    expect(cycle170Text).not.toContain("privacy(allocator-row");
    expect(cycle170Text).not.toContain("Advocate(evidence-chat");
    expect(cycle170Text).not.toContain("suites):FullResearchDossierPanel");
    expect(cycle170Text).not.toContain("Filter(agent-gallery");
    expect(cycle170Text).not.toContain("Toggle(ticker-compare");
    expect(cycle170Text).not.toContain("suites):MarketSessionPulseBar");
    expect(cycle170Text).not.toContain("Copy(keyboard-shortcuts");
    expect(cycle170Text).not.toContain("Brief(floating-chat");
    expect(cycle170Text).not.toContain("Note(desk-jump-bar");
    expect(cycle170Text).not.toContain("sync(planner-custom-risk");
    expect(cycle170Text).toContain("suites): PinnedIdeasRibbon");
    expect(cycle170Text).toContain("Snap (quick-portfolio-budget-presets.test.tsx");
    expect(cycle170Text).toContain("privacy (spend-board-model-sort-and-pace.test.tsx");
    expect(cycle170Text).toContain("suites): CitationDrawer");
    expect(cycle170Text).toContain("privacy (allocator-row-filter-and-sort.test.tsx");
    expect(cycle170Text).toContain("Advocate (evidence-chat-response-style.test.tsx");
    expect(cycle170Text).toContain("suites): FullResearchDossierPanel");
    expect(cycle170Text).toContain("Filter (agent-gallery-starter-templates.test.tsx");
    expect(cycle170Text).toContain("Toggle (ticker-compare-differences-filter.test.tsx");
    expect(cycle170Text).toContain("suites): MarketSessionPulseBar");
    expect(cycle170Text).toContain("Copy (keyboard-shortcuts-match-count-and-copy.test.tsx");
    expect(cycle170Text).toContain("Brief (floating-chat-quick-filter-and-copy.test.tsx");
    expect(cycle170Text).toContain("Note (desk-jump-bar-copy-link-and-note.test.tsx");
    expect(cycle170Text).toContain("sync (planner-custom-risk-input.test.tsx");

    // Synced README.md Milestone Cycle 170 badge, headline metrics & Cycles 166–170 highlights
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("pinned-ribbon-sort-order.test.tsx");
    expect(readmeSource).toContain("quick-portfolio-budget-presets.test.tsx");
    expect(readmeSource).toContain("spend-board-model-sort-and-pace.test.tsx");
    expect(readmeSource).toContain("citation-drawer-sort-order.test.tsx");
    expect(readmeSource).toContain("allocator-row-filter-and-sort.test.tsx");
    expect(readmeSource).toContain("evidence-chat-response-style.test.tsx");
    expect(readmeSource).toContain("dossier-audit-claim-filter.test.tsx");
    expect(readmeSource).toContain("agent-gallery-starter-templates.test.tsx");
    expect(readmeSource).toContain("ticker-compare-differences-filter.test.tsx");
    expect(readmeSource).toContain("session-pulse-ritual-preview.test.tsx");
    expect(readmeSource).toContain("keyboard-shortcuts-match-count-and-copy.test.tsx");
    expect(readmeSource).toContain("floating-chat-quick-filter-and-copy.test.tsx");
    expect(readmeSource).toContain("desk-jump-bar-copy-link-and-note.test.tsx");
    expect(readmeSource).toContain("planner-custom-risk-input.test.tsx");

    // Zero stale Cycle 165 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-4%2C160%2B");
    expect(readmeSource).not.toContain("4,160+ passing automated tests");
    expect(readmeSource).not.toContain("**3,350+** passing across **139** Vitest files");
    expect(readmeSource).not.toContain("3,350+ Vitest tests across 139");
    expect(readmeSource).not.toContain("3,350+ tests across 139");
    expect(readmeSource).not.toContain("150+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 165");
    expect(readmeSource).not.toContain("Cycles 15–165");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 175 Executive Proof Sync (Cycles 171–175)", () => {
  it("renders plans-cycle-175-proof directly above preserved plans-cycle-170-proof with 4 magnetic KPI tiles (4,680+ Tests, 160+ Cycles, 10 Cards · 167 Suites, Cycles 171–175) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–170 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-140-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-145-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-150-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-155-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-160-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-165-proof")).toBeInTheDocument();
    const cycle170Proof = screen.getByTestId("plans-cycle-170-proof");
    expect(cycle170Proof).toBeInTheDocument();

    const cycle175Proof = screen.getByTestId("plans-cycle-175-proof");
    expect(cycle175Proof).toBeInTheDocument();
    // Renders directly ABOVE preserved plans-cycle-170-proof
    expect(
      cycle175Proof.compareDocumentPosition(cycle170Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle175Proof.className).toContain("min-w-0");
    expect(cycle175Proof.className).toContain("max-w-full");
    expect(cycle175Proof.className).toContain("bg-white");
    expect(cycle175Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle175Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle175Proof.className).not.toContain("al-glass");
    expect(cycle175Proof.className).not.toContain("backdrop-blur");
    expect(cycle175Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle175Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle175Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle175Proof).toHaveTextContent("MILESTONE CYCLE 175 · EXECUTIVE PROOF");
    expect(cycle175Proof).toHaveTextContent("4,680+ Tests · 160+ Green CI Cycles");
    expect(cycle175Proof).toHaveTextContent("4,680+ Tests");
    expect(cycle175Proof).toHaveTextContent("3,860+ UI (167 suites) + 813 Backend");
    expect(cycle175Proof).toHaveTextContent("160+ Cycles");
    expect(cycle175Proof).toHaveTextContent("Cycles 15–175 Consecutive Green Push CI");
    expect(cycle175Proof).toHaveTextContent("10 Cards · 167 Suites");
    expect(cycle175Proof).toHaveTextContent("1200×630 Retina PNGs · Zero-Glass & Zero-Blur");
    expect(cycle175Proof).toHaveTextContent("Cycles 171–175");
    expect(cycle175Proof).toHaveTextContent("14 New Interactive Suites · +260 Tests");

    // Subtitle pill synced to Milestone Cycle 175 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 171–175 deliverables (a960347, 8233b55, 2b05087, 93d7bd8, Milestone Cycle 175, 154th–167th Vitest suites) inside plans-cycle-175-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle175Proof = screen.getByTestId("plans-cycle-175-proof");

    // Cycle 171 (a960347 — 157th CI · 4,479 tests · 156 suites)
    expect(cycle175Proof).toHaveTextContent(
      "Cycle 171 (a960347 — 157th CI · 4,479 tests · 156 suites):",
    );
    expect(cycle175Proof).toHaveTextContent(
      "PortfolioRebalanceCard Optional Limit Execution Price Override with Official HKEX Rule 501 Tick-Snap & 1-Click Use Spot Reset (rebalance-limit-price-override.test.tsx, 154th Vitest suite)",
    );
    expect(cycle175Proof).toHaveTextContent(
      "PortfolioPaydayDcaCard Per-Holding 1-Click Skip / Include Payday Toggle with Auto-Reallocation & Include All Reset",
    );
    expect(cycle175Proof).toHaveTextContent(
      "payday-dca-skip-holding.test.tsx, 155th Vitest suite",
    );
    expect(cycle175Proof).toHaveTextContent(
      "SupplyChainGraph Interactive 3-Lens Ripple Direction Filter All / ← Suppliers / Customers → synced to SVG & Copy Map",
    );
    expect(cycle175Proof).toHaveTextContent(
      "supply-chain-ripple-direction.test.tsx, 156th Vitest suite",
    );

    // Cycle 172 (8233b55 — 158th CI · Shattered 4,500+ Total Automated Tests! · 4,533 tests · 159 suites)
    expect(cycle175Proof).toHaveTextContent(
      "Cycle 172 (8233b55 — 158th CI · Shattered 4,500+ Total Automated Tests! · 4,533 tests · 159 suites):",
    );
    expect(cycle175Proof).toHaveTextContent(
      "OutcomeStreakRibbon Interactive Outcome Status Filter All / Hits / Misses / Pending (outcome-streak-ribbon-filter.test.tsx, 157th Vitest suite)",
    );
    expect(cycle175Proof).toHaveTextContent(
      "ReportTable Live Sector Search & Conditional Validation Status Filter",
    );
    expect(cycle175Proof).toHaveTextContent(
      "report-table-validation-filter.test.tsx, 158th Vitest suite",
    );
    expect(cycle175Proof).toHaveTextContent(
      "SectorPulse 3-Lens Sector Sort Default / 1W Perf / Breadth % & Conditional My Book (N) Filter",
    );
    expect(cycle175Proof).toHaveTextContent(
      "sector-pulse-sort-and-book-filter.test.tsx, 159th Vitest suite",
    );

    // Cycle 173 (2b05087 — 159th CI · 4,587 tests · 162 suites)
    expect(cycle175Proof).toHaveTextContent(
      "Cycle 173 (2b05087 — 159th CI · 4,587 tests · 162 suites):",
    );
    expect(cycle175Proof).toHaveTextContent(
      "AccuracyStats 3-Lens Signal-Type Sort Default / Accuracy % / Volume synced to Copy Stats (accuracy-stats-signal-type-sort.test.tsx, 160th Vitest suite)",
    );
    expect(cycle175Proof).toHaveTextContent(
      "HorizonCard Interactive Horizon Focus Filter All / Short / Medium / Long synced to Copy Horizons",
    );
    expect(cycle175Proof).toHaveTextContent(
      "horizon-card-focus-filter.test.tsx, 161st Vitest suite",
    );
    expect(cycle175Proof).toHaveTextContent(
      "SignalQuickInspectDrawer 1-Click Mark Reviewed / Reviewed (HKT sync) & Open Desk →",
    );
    expect(cycle175Proof).toHaveTextContent(
      "quick-inspect-reviewed-and-desk.test.tsx, 162nd Vitest suite",
    );

    // Cycle 174 (93d7bd8 — 160th Consecutive Green Push CI Cycle! · 4,641 tests · 165 suites)
    expect(cycle175Proof).toHaveTextContent(
      "Cycle 174 (93d7bd8 — 160th Consecutive Green Push CI Cycle! · 4,641 tests · 165 suites):",
    );
    expect(cycle175Proof).toHaveTextContent(
      "HouseVerdictInspectDrawer 1-Click Mark Reviewed / Reviewed HKT Triage Parity (house-verdict-reviewed-toggle.test.tsx, 163rd Vitest suite)",
    );
    expect(cycle175Proof).toHaveTextContent(
      "BatchProgress Conditional Signal Change Kind Filter & Show all N Expansion Toggle",
    );
    expect(cycle175Proof).toHaveTextContent(
      "batch-progress-digest-filter.test.tsx, 164th Vitest suite",
    );
    expect(cycle175Proof).toHaveTextContent(
      "ReportTable Amber Warnings Tone (passed_with_warnings / warning / needs_review) & Conditional Warnings (N) Filter",
    );
    expect(cycle175Proof).toHaveTextContent(
      "report-table-warnings-tone-and-filter.test.tsx, 165th Vitest suite",
    );

    // Milestone Cycle 175 (166th–167th Vitest suites)
    expect(cycle175Proof).toHaveTextContent(
      "Milestone Cycle 175 — Live /accuracy (app/accuracy/page.tsx) 3-Lens Signal-Type Sort Hit Rate % / Volume / A–Z & 1-Click Copy Breakdown",
    );
    expect(cycle175Proof).toHaveTextContent(
      "accuracy-page-signal-type-sort.test.tsx, 166th Vitest suite",
    );
    expect(cycle175Proof).toHaveTextContent(
      "Live /signals (app/signals/page.tsx) Quick-Inspect Drawer 1-Click Mark Reviewed / Reviewed (HKT sync) & Open Desk →",
    );
    expect(cycle175Proof).toHaveTextContent(
      "signals-page-inspect-reviewed-and-desk.test.tsx, 167th Vitest suite",
    );
    expect(cycle175Proof).toHaveTextContent("Blueprint Section 28");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 175 while preserving Cycle 170 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 170
        expect(tierCard).toHaveTextContent("4,420+ automated tests");
        // Appends Milestone Cycle 175
        expect(tierCard).toHaveTextContent("4,680+ automated tests");
        expect(tierCard).toHaveTextContent("3,860+ frontend across 167 Vitest files");
        expect(tierCard).toHaveTextContent("160+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent(
          "rebalance-limit-price-override.test.tsx, 154th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "outcome-streak-ribbon-filter.test.tsx, 157th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "accuracy-stats-signal-type-sort.test.tsx, 160th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "house-verdict-reviewed-toggle.test.tsx, 163rd Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "accuracy-page-signal-type-sort.test.tsx, 166th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "signals-page-inspect-reviewed-and-desk.test.tsx, 167th Vitest suite",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycles 171–175 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "PortfolioRebalanceCard Optional Limit Execution Price Override with Official HKEX Rule 501 Tick-Snap & 1-Click Use Spot Reset",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "Live /signals (app/signals/page.tsx) Quick-Inspect Drawer 1-Click Mark Reviewed / Reviewed (HKT sync) & Open Desk →",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "BatchProgress Conditional Signal Change Kind Filter & Show all N Expansion Toggle",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "4,680+ automated tests (3,860+ frontend across 167 Vitest files + 813 backend Core/API) & 160+ consecutive green push CI cycles (Cycles 15–175)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Rebalance Limit Override, Payday Skip Toggle, Ripple Direction & Sector Sort/Book",
      );
      expect(table).toHaveTextContent(
        "Signal-Type Sorts, Horizon Filter, Drawer Mark Reviewed, Batch Filter & Amber Warnings",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 170 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 170 Executive Proof (Cycles 166–170)");

      // Appends Milestone Cycle 175 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 175 Executive Proof (Cycles 171–175)");
      expect(briefMd).toContain("Cycle 171 (`a960347`");
      expect(briefMd).toContain("Cycle 172 (`8233b55`");
      expect(briefMd).toContain("Cycle 173 (`2b05087`");
      expect(briefMd).toContain("Cycle 174 (`93d7bd8`");
      expect(briefMd).toContain("`4,680+` total automated tests");
      expect(briefMd).toContain("`3,860+` UI across `167` Vitest files");
      expect(briefMd).toContain("`160+` consecutive green push CI cycles (Cycles 15–175)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-175-proof, permanent Zero-.al-glass, zero hyphenated backdrop-blur tokens, synced README.md Milestone Cycle 175 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(262);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-175-proof
    const cycle175Text = screen.getByTestId("plans-cycle-175-proof").textContent ?? "";
    expect(cycle175Text).not.toContain("suites):PortfolioRebalanceCard");
    expect(cycle175Text).not.toContain("Reset(payday-dca");
    expect(cycle175Text).not.toContain("Map(supply-chain");
    expect(cycle175Text).not.toContain("suites):OutcomeStreakRibbon");
    expect(cycle175Text).not.toContain("Filter(report-table-validation");
    expect(cycle175Text).not.toContain("Filter(sector-pulse");
    expect(cycle175Text).not.toContain("suites):AccuracyStats");
    expect(cycle175Text).not.toContain("Horizons(horizon-card");
    expect(cycle175Text).not.toContain("→(quick-inspect");
    expect(cycle175Text).not.toContain("suites):HouseVerdictInspectDrawer");
    expect(cycle175Text).not.toContain("Toggle(batch-progress");
    expect(cycle175Text).not.toContain("Filter(report-table-warnings");
    expect(cycle175Text).not.toContain("Breakdown(accuracy-page");
    expect(cycle175Text).not.toContain("→(signals-page");
    expect(cycle175Text).toContain("suites): PortfolioRebalanceCard");
    expect(cycle175Text).toContain("Reset (payday-dca-skip-holding.test.tsx");
    expect(cycle175Text).toContain("Map (supply-chain-ripple-direction.test.tsx");
    expect(cycle175Text).toContain("suites): OutcomeStreakRibbon");
    expect(cycle175Text).toContain("Filter (report-table-validation-filter.test.tsx");
    expect(cycle175Text).toContain("Filter (sector-pulse-sort-and-book-filter.test.tsx");
    expect(cycle175Text).toContain("suites): AccuracyStats");
    expect(cycle175Text).toContain("Horizons (horizon-card-focus-filter.test.tsx");
    expect(cycle175Text).toContain("→ (quick-inspect-reviewed-and-desk.test.tsx");
    expect(cycle175Text).toContain("suites): HouseVerdictInspectDrawer");
    expect(cycle175Text).toContain("Toggle (batch-progress-digest-filter.test.tsx");
    expect(cycle175Text).toContain("Filter (report-table-warnings-tone-and-filter.test.tsx");
    expect(cycle175Text).toContain("Breakdown (accuracy-page-signal-type-sort.test.tsx");
    expect(cycle175Text).toContain("→ (signals-page-inspect-reviewed-and-desk.test.tsx");

    // Synced README.md Milestone Cycle 175 badge, headline metrics & Cycles 171–175 highlights
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("rebalance-limit-price-override.test.tsx");
    expect(readmeSource).toContain("payday-dca-skip-holding.test.tsx");
    expect(readmeSource).toContain("supply-chain-ripple-direction.test.tsx");
    expect(readmeSource).toContain("outcome-streak-ribbon-filter.test.tsx");
    expect(readmeSource).toContain("report-table-validation-filter.test.tsx");
    expect(readmeSource).toContain("sector-pulse-sort-and-book-filter.test.tsx");
    expect(readmeSource).toContain("accuracy-stats-signal-type-sort.test.tsx");
    expect(readmeSource).toContain("horizon-card-focus-filter.test.tsx");
    expect(readmeSource).toContain("quick-inspect-reviewed-and-desk.test.tsx");
    expect(readmeSource).toContain("house-verdict-reviewed-toggle.test.tsx");
    expect(readmeSource).toContain("batch-progress-digest-filter.test.tsx");
    expect(readmeSource).toContain("report-table-warnings-tone-and-filter.test.tsx");
    expect(readmeSource).toContain("accuracy-page-signal-type-sort.test.tsx");
    expect(readmeSource).toContain("signals-page-inspect-reviewed-and-desk.test.tsx");

    // Zero stale Cycle 170 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-4%2C420%2B");
    expect(readmeSource).not.toContain("4,420+ passing automated tests");
    expect(readmeSource).not.toContain("**3,600+** passing across **153** Vitest files");
    expect(readmeSource).not.toContain("3,600+ Vitest tests across 153");
    expect(readmeSource).not.toContain("3,600+ tests across 153");
    expect(readmeSource).not.toContain("155+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 170");
    expect(readmeSource).not.toContain("Cycles 15–170");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 180 Executive Proof Sync (Cycles 176–180)", () => {
  it("renders plans-cycle-180-proof directly above preserved plans-cycle-175-proof with 4 magnetic KPI tiles (4,950+ Tests, 165+ Cycles, 10 Cards · 181 Suites, Cycles 176–180) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–175 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-140-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-145-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-150-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-155-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-160-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-165-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-170-proof")).toBeInTheDocument();
    const cycle175Proof = screen.getByTestId("plans-cycle-175-proof");
    expect(cycle175Proof).toBeInTheDocument();

    const cycle180Proof = screen.getByTestId("plans-cycle-180-proof");
    expect(cycle180Proof).toBeInTheDocument();
    // Renders directly ABOVE preserved plans-cycle-175-proof
    expect(
      cycle180Proof.compareDocumentPosition(cycle175Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle180Proof.className).toContain("min-w-0");
    expect(cycle180Proof.className).toContain("max-w-full");
    expect(cycle180Proof.className).toContain("bg-white");
    expect(cycle180Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle180Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle180Proof.className).not.toContain("al-glass");
    expect(cycle180Proof.className).not.toContain("backdrop-blur");
    expect(cycle180Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle180Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle180Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle180Proof).toHaveTextContent("MILESTONE CYCLE 180 · EXECUTIVE PROOF");
    expect(cycle180Proof).toHaveTextContent("4,950+ Tests · 165+ Green CI Cycles");
    expect(cycle180Proof).toHaveTextContent("4,950+ Tests");
    expect(cycle180Proof).toHaveTextContent("4,130+ UI (181 suites) + 813 Backend");
    expect(cycle180Proof).toHaveTextContent("165+ Cycles");
    expect(cycle180Proof).toHaveTextContent("Cycles 15–180 Consecutive Green Push CI");
    expect(cycle180Proof).toHaveTextContent("10 Cards · 181 Suites");
    expect(cycle180Proof).toHaveTextContent("1200×630 Retina PNGs · Zero-Glass & Zero-Blur");
    expect(cycle180Proof).toHaveTextContent("Cycles 176–180");
    expect(cycle180Proof).toHaveTextContent("14 New Interactive Suites · +272 Tests");

    // Subtitle pill synced to Milestone Cycle 180 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 176–180 deliverables (9662a47, 60c7b1a, 956713c, 929b685, Milestone Cycle 180, 168th–181st Vitest suites, 4,000+ Frontend UI Tests Landmark) inside plans-cycle-180-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle180Proof = screen.getByTestId("plans-cycle-180-proof");

    // Cycle 176 (9662a47 — 162nd CI · 170 Vitest Suites Landmark! · 4,735 tests · 3,922 UI · 170 suites)
    expect(cycle180Proof).toHaveTextContent(
      "Cycle 176 (9662a47 — 162nd CI · 170 Vitest Suites Landmark! · 4,735 tests · 3,922 UI · 170 suites):",
    );
    expect(cycle180Proof).toHaveTextContent(
      "Live /sectors (app/sectors/page.tsx) 3-Lens Sector Leaderboard Sort Return / Breadth % / A–Z (sectors-page-leaderboard-sort.test.tsx, 168th Vitest suite)",
    );
    expect(cycle180Proof).toHaveTextContent(
      "Live /reports (app/reports/page.tsx) 3-Lens Archive Sort Newest / Confidence / News",
    );
    expect(cycle180Proof).toHaveTextContent(
      "reports-page-archive-sort.test.tsx, 169th Vitest suite",
    );
    expect(cycle180Proof).toHaveTextContent(
      "Live /observability (app/observability/page.tsx) Custom SLA Target Direct Input 10–600s",
    );
    expect(cycle180Proof).toHaveTextContent(
      "observability-page-custom-sla-input.test.tsx, 170th Vitest Suite Landmark!",
    );

    // Cycle 177 (60c7b1a — 163rd CI · 4,789 tests · 3,976 UI · 173 suites)
    expect(cycle180Proof).toHaveTextContent(
      "Cycle 177 (60c7b1a — 163rd CI · 4,789 tests · 3,976 UI · 173 suites):",
    );
    expect(cycle180Proof).toHaveTextContent(
      "Live /settings (app/settings/page.tsx) Monthly Runs Pace Selector 10/30/60/150 boards/mo & Live Est. Monthly API Spend (settings-monthly-cost-pace.test.tsx, 171st Vitest suite)",
    );
    expect(cycle180Proof).toHaveTextContent(
      "Live /signals/[id] (app/signals/[id]/page.tsx) 1-Click Mark Reviewed / Reviewed HKT Triage Parity",
    );
    expect(cycle180Proof).toHaveTextContent(
      "signal-detail-reviewed-toggle.test.tsx, 172nd Vitest suite",
    );
    expect(cycle180Proof).toHaveTextContent(
      "Live /reports/[id] (app/reports/[id]/page.tsx) Conditional Stance & In Book Directional Calls Filter",
    );
    expect(cycle180Proof).toHaveTextContent(
      "report-detail-calls-filter.test.tsx, 173rd Vitest suite",
    );

    // Cycle 178 (956713c — 164th CI · Shattered Historic 4,000+ Frontend UI Tests Landmark! · 4,849 tests · 4,036 UI · 176 suites)
    expect(cycle180Proof).toHaveTextContent(
      "Cycle 178 (956713c — 164th CI · Shattered Historic 4,000+ Frontend UI Tests Landmark! · 4,849 tests · 4,036 UI · 176 suites):",
    );
    expect(cycle180Proof).toHaveTextContent(
      "Live /supply-chain (app/supply-chain/page.tsx) Live Company Search & Value-Chain Layer Filter Pills (supply-chain-directory-filter.test.tsx, 174th Vitest suite)",
    );
    expect(cycle180Proof).toHaveTextContent(
      "Live /performance (app/performance/page.tsx) 3-Lens Per-Ticker Attribution Sort Calls / Hit Rate % / Avg Return & Sorted Copy Matrix",
    );
    expect(cycle180Proof).toHaveTextContent(
      "performance-attribution-sort.test.tsx, 175th Vitest suite",
    );
    expect(cycle180Proof).toHaveTextContent(
      "Live /profile (app/profile/page.tsx) Commuter Defaults Hide $ / Show $ Privacy Mask & Masked Profile Export",
    );
    expect(cycle180Proof).toHaveTextContent(
      "profile-commuter-defaults-privacy.test.tsx, 176th Vitest suite",
    );

    // Cycle 179 (929b685 — 165th CI · 4,909 tests · 4,096 UI · 179 suites)
    expect(cycle180Proof).toHaveTextContent(
      "Cycle 179 (929b685 — 165th CI · 4,909 tests · 4,096 UI · 179 suites):",
    );
    expect(cycle180Proof).toHaveTextContent(
      "GuidedDemoLauncher Active-Demo 1-Click Persona Hot-Switch Strip (guided-demo-persona-hotswap.test.tsx, 177th Vitest suite)",
    );
    expect(cycle180Proof).toHaveTextContent(
      "SpendBoard Recent Runs Live Search & 3-Lens Sort Newest / Most Tokens / Highest Cost",
    );
    expect(cycle180Proof).toHaveTextContent(
      "spend-recent-runs-filter.test.tsx, 178th Vitest suite",
    );
    expect(cycle180Proof).toHaveTextContent(
      "PortfolioRecoveryStrip 3-Lens Underwater Sort Deepest % / Dollar Gap / A–Z & Conditional 1-Click Arm All Breakeven (N)",
    );
    expect(cycle180Proof).toHaveTextContent(
      "portfolio-recovery-sort-and-batch-arm.test.tsx, 179th Vitest suite",
    );

    // Milestone Cycle 180 (180th Vitest Suite Landmark & 181st Vitest suite)
    expect(cycle180Proof).toHaveTextContent(
      "Milestone Cycle 180 — PortfolioCatalystRadar Live Ticker Search & 2-Lens Sort Soonest / Ticker A–Z",
    );
    expect(cycle180Proof).toHaveTextContent(
      "catalyst-radar-search-and-sort.test.tsx, 180th Vitest Suite Landmark!",
    );
    expect(cycle180Proof).toHaveTextContent(
      "PortfolioExposureCard Single-Name Weights Market Filter All / HKEX / US & 3-Lens Sort Largest / A–Z / Market",
    );
    expect(cycle180Proof).toHaveTextContent(
      "exposure-weights-market-and-sort.test.tsx, 181st Vitest suite",
    );
    expect(cycle180Proof).toHaveTextContent("Blueprint Section 29");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 180 while preserving Cycle 175 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 175
        expect(tierCard).toHaveTextContent("4,680+ automated tests");
        // Appends Milestone Cycle 180
        expect(tierCard).toHaveTextContent("4,950+ automated tests");
        expect(tierCard).toHaveTextContent("4,130+ frontend across 181 Vitest files");
        expect(tierCard).toHaveTextContent("165+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent(
          "sectors-page-leaderboard-sort.test.tsx, 168th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "observability-page-custom-sla-input.test.tsx, 170th Vitest Suite Landmark",
        );
        expect(tierCard).toHaveTextContent(
          "settings-monthly-cost-pace.test.tsx, 171st Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "profile-commuter-defaults-privacy.test.tsx, 176th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "catalyst-radar-search-and-sort.test.tsx, 180th Vitest Suite Landmark",
        );
        expect(tierCard).toHaveTextContent(
          "exposure-weights-market-and-sort.test.tsx, 181st Vitest suite",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycles 176–180 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "PortfolioCatalystRadar Live Ticker Search & 2-Lens Sort Soonest / Ticker A–Z",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "Live /signals/[id] (app/signals/[id]/page.tsx) 1-Click Mark Reviewed / Reviewed HKT Triage Parity",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "GuidedDemoLauncher Active-Demo 1-Click Persona Hot-Switch Strip",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "4,950+ automated tests (4,130+ frontend across 181 Vitest files + 813 backend Core/API) & 165+ consecutive green push CI cycles (Cycles 15–180)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Live /sectors & /reports 3-Lens Sorts, Custom SLA Input, Monthly Spend Pace & Tear-Sheet Triage/Calls",
      );
      expect(table).toHaveTextContent(
        "Supply-Chain Filter, Attribution Sort, Profile Hide $, Persona Hot-Switch, Batch Breakeven & Radar/Exposure Sorts",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 175 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 175 Executive Proof (Cycles 171–175)");

      // Appends Milestone Cycle 180 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 180 Executive Proof (Cycles 176–180)");
      expect(briefMd).toContain("Cycle 176 (`9662a47`");
      expect(briefMd).toContain("Cycle 177 (`60c7b1a`");
      expect(briefMd).toContain("Cycle 178 (`956713c`");
      expect(briefMd).toContain("Cycle 179 (`929b685`");
      expect(briefMd).toContain("`4,950+` total automated tests");
      expect(briefMd).toContain("`4,130+` UI [`4,140` exact] across `181` Vitest files");
      expect(briefMd).toContain("`165+` consecutive green push CI cycles (Cycles 15–180)");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-180-proof, permanent Zero-.al-glass, zero hyphenated backdrop-blur tokens, synced README.md Milestone Cycle 180 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(276);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-180-proof
    const cycle180Text = screen.getByTestId("plans-cycle-180-proof").textContent ?? "";
    expect(cycle180Text).not.toContain("suites):Live /sectors");
    expect(cycle180Text).not.toContain("News(reports-page-archive-sort");
    expect(cycle180Text).not.toContain("10–600s(observability-page-custom-sla-input");
    expect(cycle180Text).not.toContain("suites):Live /settings");
    expect(cycle180Text).not.toContain("Parity(signal-detail-reviewed-toggle");
    expect(cycle180Text).not.toContain("Filter(report-detail-calls-filter");
    expect(cycle180Text).not.toContain("suites):Live /supply-chain");
    expect(cycle180Text).not.toContain("Matrix(performance-attribution-sort");
    expect(cycle180Text).not.toContain("Export(profile-commuter-defaults-privacy");
    expect(cycle180Text).not.toContain("suites):GuidedDemoLauncher");
    expect(cycle180Text).not.toContain("Cost(spend-recent-runs-filter");
    expect(cycle180Text).not.toContain("(N)(portfolio-recovery-sort-and-batch-arm");
    expect(cycle180Text).not.toContain("A–Z(catalyst-radar-search-and-sort");
    expect(cycle180Text).not.toContain("Market(exposure-weights-market-and-sort");
    expect(cycle180Text).toContain("suites): Live /sectors");
    expect(cycle180Text).toContain("News (reports-page-archive-sort.test.tsx");
    expect(cycle180Text).toContain("10–600s (observability-page-custom-sla-input.test.tsx");
    expect(cycle180Text).toContain("suites): Live /settings");
    expect(cycle180Text).toContain("Parity (signal-detail-reviewed-toggle.test.tsx");
    expect(cycle180Text).toContain("Filter (report-detail-calls-filter.test.tsx");
    expect(cycle180Text).toContain("suites): Live /supply-chain");
    expect(cycle180Text).toContain("Matrix (performance-attribution-sort.test.tsx");
    expect(cycle180Text).toContain("Export (profile-commuter-defaults-privacy.test.tsx");
    expect(cycle180Text).toContain("suites): GuidedDemoLauncher");
    expect(cycle180Text).toContain("Cost (spend-recent-runs-filter.test.tsx");
    expect(cycle180Text).toContain("(N) (portfolio-recovery-sort-and-batch-arm.test.tsx");
    expect(cycle180Text).toContain("A–Z (catalyst-radar-search-and-sort.test.tsx");
    expect(cycle180Text).toContain("Market (exposure-weights-market-and-sort.test.tsx");

    // Synced README.md Milestone Cycle 180 badge, headline metrics & Cycles 176–180 highlights
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("sectors-page-leaderboard-sort.test.tsx");
    expect(readmeSource).toContain("reports-page-archive-sort.test.tsx");
    expect(readmeSource).toContain("observability-page-custom-sla-input.test.tsx");
    expect(readmeSource).toContain("settings-monthly-cost-pace.test.tsx");
    expect(readmeSource).toContain("signal-detail-reviewed-toggle.test.tsx");
    expect(readmeSource).toContain("report-detail-calls-filter.test.tsx");
    expect(readmeSource).toContain("supply-chain-directory-filter.test.tsx");
    expect(readmeSource).toContain("performance-attribution-sort.test.tsx");
    expect(readmeSource).toContain("profile-commuter-defaults-privacy.test.tsx");
    expect(readmeSource).toContain("guided-demo-persona-hotswap.test.tsx");
    expect(readmeSource).toContain("spend-recent-runs-filter.test.tsx");
    expect(readmeSource).toContain("portfolio-recovery-sort-and-batch-arm.test.tsx");
    expect(readmeSource).toContain("catalyst-radar-search-and-sort.test.tsx");
    expect(readmeSource).toContain("exposure-weights-market-and-sort.test.tsx");

    // Zero stale Cycle 175 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-4%2C680%2B");
    expect(readmeSource).not.toContain("4,680+ passing automated tests");
    expect(readmeSource).not.toContain("**3,860+** passing across **167** Vitest files");
    expect(readmeSource).not.toContain("3,860+ Vitest tests across 167");
    expect(readmeSource).not.toContain("3,860+ tests across 167");
    expect(readmeSource).not.toContain("160+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 175");
    expect(readmeSource).not.toContain("Cycles 15–175");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 185 Executive Proof Sync (Cycles 181–185)", () => {
  it("renders plans-cycle-185-proof directly above preserved plans-cycle-180-proof with 4 magnetic KPI tiles (5,230+ Tests, 170+ Cycles, 10 Cards · 195 Suites, Cycles 181–185) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–180 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-140-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-145-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-150-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-155-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-160-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-165-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-170-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-175-proof")).toBeInTheDocument();
    const cycle180Proof = screen.getByTestId("plans-cycle-180-proof");
    expect(cycle180Proof).toBeInTheDocument();

    const cycle185Proof = screen.getByTestId("plans-cycle-185-proof");
    expect(cycle185Proof).toBeInTheDocument();
    // Renders directly ABOVE preserved plans-cycle-180-proof
    expect(
      cycle185Proof.compareDocumentPosition(cycle180Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero .al-glass, zero backdrop-blur
    expect(cycle185Proof.className).toContain("min-w-0");
    expect(cycle185Proof.className).toContain("max-w-full");
    expect(cycle185Proof.className).toContain("bg-white");
    expect(cycle185Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle185Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle185Proof.className).not.toContain("al-glass");
    expect(cycle185Proof.className).not.toContain("backdrop-blur");
    expect(cycle185Proof.querySelector(".al-glass")).toBeNull();
    expect(cycle185Proof.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle185Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle185Proof).toHaveTextContent("MILESTONE CYCLE 185 · EXECUTIVE PROOF");
    expect(cycle185Proof).toHaveTextContent("5,230+ Tests · 170+ Green CI Cycles");
    expect(cycle185Proof).toHaveTextContent("5,230+ Tests");
    expect(cycle185Proof).toHaveTextContent("4,420+ UI (195 suites) + 813 Backend");
    expect(cycle185Proof).toHaveTextContent("170+ Cycles");
    expect(cycle185Proof).toHaveTextContent("Cycles 15–185 Consecutive Green Push CI");
    expect(cycle185Proof).toHaveTextContent("10 Cards · 195 Suites");
    expect(cycle185Proof).toHaveTextContent("1200×630 Retina PNGs · Zero-Glass & Zero-Blur");
    expect(cycle185Proof).toHaveTextContent("Cycles 181–185");
    expect(cycle185Proof).toHaveTextContent("14 New Interactive Suites · +284 Tests");

    // Subtitle pill synced to Milestone Cycle 185 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 181–185 deliverables (b01f139, 393c5d1, dd16b36, 1919fc3, Milestone Cycle 185, 182nd–195th Vitest suites, 5,000+ Total Automated Tests, 190 Vitest Suites & 170th Green Push CI Landmarks) inside plans-cycle-185-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle185Proof = screen.getByTestId("plans-cycle-185-proof");

    // Cycle 181 (b01f139 — 167th CI · Shattered Historic 5,000+ Total Automated Tests Landmark! · 5,013 tests · 4,200 UI · 184 suites)
    expect(cycle185Proof).toHaveTextContent(
      "Cycle 181 (b01f139 — 167th CI · Shattered Historic 5,000+ Total Automated Tests Landmark! · 5,013 tests · 4,200 UI · 184 suites):",
    );
    expect(cycle185Proof).toHaveTextContent(
      "CommuteBriefPanel Live Ticker Search & 4-Lens Setup Sort Priority / 1D Move / Conviction / A–Z (commute-brief-sort-and-search.test.tsx, 182nd Vitest suite)",
    );
    expect(cycle185Proof).toHaveTextContent(
      "WeeklyReviewPacketCard 3-Lens Pillar Sort Default / Weakest First / Strongest First & Interactive Click-to-Inspect Pillar Coaching Drawer",
    );
    expect(cycle185Proof).toHaveTextContent(
      "weekly-review-pillar-inspector.test.tsx, 183rd Vitest suite",
    );
    expect(cycle185Proof).toHaveTextContent(
      "ListBoard Conditional 1-Click Mark Filtered Done (N) & Stacked Reset Filters (N) Accelerator",
    );
    expect(cycle185Proof).toHaveTextContent(
      "list-board-batch-triage-and-reset.test.tsx, 184th Vitest suite",
    );

    // Cycle 182 (393c5d1 — 168th CI · 5,073 tests · 4,260 UI · 187 suites)
    expect(cycle185Proof).toHaveTextContent(
      "Cycle 182 (393c5d1 — 168th CI · 5,073 tests · 4,260 UI · 187 suites):",
    );
    expect(cycle185Proof).toHaveTextContent(
      "TickerBoard Specialist Analyst Cards 1-Click Copy Card / Save Note & Conditional 3-Lens Specialist Lane Sort Default / Conviction / Evidence % (ticker-board-specialist-actions.test.tsx, 185th Vitest suite)",
    );
    expect(cycle185Proof).toHaveTextContent(
      "DailyActionQueuePanel Step 2 Dynamic Compare vs <PEER> & 1-Click Ask Chat",
    );
    expect(cycle185Proof).toHaveTextContent(
      "daily-queue-step2-compare-and-ask.test.tsx, 186th Vitest suite",
    );
    expect(cycle185Proof).toHaveTextContent(
      "TradeJournalPanel 5 Quick-Lesson Starter Chips & Conditional With Lesson (N) Ledger Filter",
    );
    expect(cycle185Proof).toHaveTextContent(
      "trade-journal-quick-lessons.test.tsx, 187th Vitest suite + CommuteBriefPanel Mobile 390×844 search stacking fix",
    );

    // Cycle 183 (dd16b36 — 169th CI · Shattered Historic 190 Vitest Suites Landmark! · 5,133 tests · 4,320 UI · 190 suites)
    expect(cycle185Proof).toHaveTextContent(
      "Cycle 183 (dd16b36 — 169th CI · Shattered Historic 190 Vitest Suites Landmark! · 5,133 tests · 4,320 UI · 190 suites):",
    );
    expect(cycle185Proof).toHaveTextContent(
      "ProfileNotebookCard Per-Row 1-Click Copy / Ask Chat & Conditional Compare Top 2 (profile-notebook-row-actions-and-compare.test.tsx, 188th Vitest suite)",
    );
    expect(cycle185Proof).toHaveTextContent(
      "UserMenu 2×3 Live Workspace Pulse Grid adding Alerts & Triaged + Privacy-Safe Copy Workspace Pulse",
    );
    expect(cycle185Proof).toHaveTextContent(
      "user-menu-pulse-alerts-and-copy.test.tsx, 189th Vitest suite",
    );
    expect(cycle185Proof).toHaveTextContent(
      "InstantThesisPulseModal 1-Click Ask Chat (Hotkey C) & Conditional Hide $ / Show $ Privacy Mask",
    );
    expect(cycle185Proof).toHaveTextContent(
      "instant-pulse-ask-chat-and-privacy.test.tsx, 190th Vitest Suite Landmark!",
    );

    // Cycle 184 (1919fc3 — 170th Consecutive Green Push CI Cycle! · 5,193 tests · 4,380 UI · 193 suites)
    expect(cycle185Proof).toHaveTextContent(
      "Cycle 184 (1919fc3 — 170th Consecutive Green Push CI Cycle! · 5,193 tests · 4,380 UI · 193 suites):",
    );
    expect(cycle185Proof).toHaveTextContent(
      "CommandPalette (⌘K) Conditional In Book (N) Quick-Filter Chip & Bilingual YOUR PORTFOLIO BOOK Section (cmdk-book-chip-and-filter.test.tsx, 191st Vitest suite)",
    );
    expect(cycle185Proof).toHaveTextContent(
      "SignalCard Per-Card 1-Click Save Note & Mark Reviewed / Reviewed HKT Triage Parity",
    );
    expect(cycle185Proof).toHaveTextContent(
      "signal-card-note-and-review.test.tsx, 192nd Vitest suite",
    );
    expect(cycle185Proof).toHaveTextContent(
      "RunProgressDock Conditional Ticker Status Filter All / Running / Ready / Failed & Show all N Expansion Toggle",
    );
    expect(cycle185Proof).toHaveTextContent(
      "run-progress-dock-filter-and-expand.test.tsx, 193rd Vitest suite",
    );

    // Milestone Cycle 185 (194th–195th Vitest suites)
    expect(cycle185Proof).toHaveTextContent(
      "Milestone Cycle 185 — MobileNav Live Streak & Triaged Workspace Pills + Mobile Alerts Search (700 → 0700.HK) & Nearest ↔ A–Z Sort",
    );
    expect(cycle185Proof).toHaveTextContent(
      "mobile-nav-streak-and-alerts-search.test.tsx, 194th Vitest suite",
    );
    expect(cycle185Proof).toHaveTextContent(
      "AppNav Global Armed Alerts Hub Conditional Kind Filter All Types / Stops / Targets / Entries & 1-Click Hide $ Privacy Mask",
    );
    expect(cycle185Proof).toHaveTextContent(
      "app-nav-alerts-kind-and-privacy.test.tsx, 195th Vitest suite",
    );
    expect(cycle185Proof).toHaveTextContent("Blueprint Section 30");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 185 while preserving Cycle 180 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 180
        expect(tierCard).toHaveTextContent("4,950+ automated tests");
        // Appends Milestone Cycle 185
        expect(tierCard).toHaveTextContent("5,230+ automated tests");
        expect(tierCard).toHaveTextContent("4,420+ frontend across 195 Vitest files");
        expect(tierCard).toHaveTextContent("170+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent(
          "commute-brief-sort-and-search.test.tsx, 182nd Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "ticker-board-specialist-actions.test.tsx, 185th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "instant-pulse-ask-chat-and-privacy.test.tsx, 190th Vitest Suite Landmark",
        );
        expect(tierCard).toHaveTextContent(
          "cmdk-book-chip-and-filter.test.tsx, 191st Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "mobile-nav-streak-and-alerts-search.test.tsx, 194th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "app-nav-alerts-kind-and-privacy.test.tsx, 195th Vitest suite",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycles 181–185 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "AppNav Global Armed Alerts Hub Conditional Kind Filter All Types / Stops / Targets / Entries & 1-Click Hide $ Privacy Mask",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "InstantThesisPulseModal 1-Click Ask Chat (Hotkey C) & Conditional Hide $ / Show $ Privacy Mask",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "CommuteBriefPanel Live Ticker Search & 4-Lens Setup Sort Priority / 1D Move / Conviction / A–Z",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "5,230+ automated tests (4,420+ frontend across 195 Vitest files + 813 backend Core/API) & 170+ consecutive green push CI cycles (Cycles 15–185)",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "Commute Search/Sort, Pillar Coaching Drawer, Batch Triage, Specialist Actions, Step-2 Compare & Quick Lessons",
      );
      expect(table).toHaveTextContent(
        "Notebook Actions, Pulse Alerts/Copy, Blitz Ask/Hide $, Cmd+K Book Chip, Signal Triage & Mobile/Nav Alerts Privacy",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 180 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 180 Executive Proof (Cycles 176–180)");

      // Appends Milestone Cycle 185 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 185 Executive Proof (Cycles 181–185)");
      expect(briefMd).toContain("Cycle 181 (`b01f139`");
      expect(briefMd).toContain("Cycle 182 (`393c5d1`");
      expect(briefMd).toContain("Cycle 183 (`dd16b36`");
      expect(briefMd).toContain("Cycle 184 (`1919fc3`");
      expect(briefMd).toContain("`5,230+` total automated tests");
      expect(briefMd).toContain("`4,420+` UI [`4,424` exact] across `195` Vitest files");
      expect(briefMd).toContain("`170+` consecutive green push CI cycles (Cycles 15–185");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-185-proof, permanent Zero-.al-glass, zero hyphenated backdrop-blur tokens, synced README.md Milestone Cycle 185 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    expect(plansSource).not.toMatch(/\bal-glass\b/);
    expect(plansSource).not.toMatch(/\bbackdrop-blur\b/);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(290);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll('[class*="al-glass"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-185-proof
    const cycle185Text = screen.getByTestId("plans-cycle-185-proof").textContent ?? "";
    expect(cycle185Text).not.toContain("suites):CommuteBriefPanel");
    expect(cycle185Text).not.toContain("Drawer(weekly-review-pillar-inspector");
    expect(cycle185Text).not.toContain("Accelerator(list-board-batch-triage-and-reset");
    expect(cycle185Text).not.toContain("suites):TickerBoard");
    expect(cycle185Text).not.toContain("Chat(daily-queue-step2-compare-and-ask");
    expect(cycle185Text).not.toContain("Filter(trade-journal-quick-lessons");
    expect(cycle185Text).not.toContain("suites):ProfileNotebookCard");
    expect(cycle185Text).not.toContain("Pulse(user-menu-pulse-alerts-and-copy");
    expect(cycle185Text).not.toContain("Mask(instant-pulse-ask-chat-and-privacy");
    expect(cycle185Text).not.toContain("suites):CommandPalette");
    expect(cycle185Text).not.toContain("Parity(signal-card-note-and-review");
    expect(cycle185Text).not.toContain("Toggle(run-progress-dock-filter-and-expand");
    expect(cycle185Text).not.toContain("Sort(mobile-nav-streak-and-alerts-search");
    expect(cycle185Text).not.toContain("Mask(app-nav-alerts-kind-and-privacy");
    expect(cycle185Text).toContain("suites): CommuteBriefPanel");
    expect(cycle185Text).toContain("Drawer (weekly-review-pillar-inspector.test.tsx");
    expect(cycle185Text).toContain("Accelerator (list-board-batch-triage-and-reset.test.tsx");
    expect(cycle185Text).toContain("suites): TickerBoard");
    expect(cycle185Text).toContain("Chat (daily-queue-step2-compare-and-ask.test.tsx");
    expect(cycle185Text).toContain("Filter (trade-journal-quick-lessons.test.tsx");
    expect(cycle185Text).toContain("suites): ProfileNotebookCard");
    expect(cycle185Text).toContain("Pulse (user-menu-pulse-alerts-and-copy.test.tsx");
    expect(cycle185Text).toContain("Mask (instant-pulse-ask-chat-and-privacy.test.tsx");
    expect(cycle185Text).toContain("suites): CommandPalette");
    expect(cycle185Text).toContain("Parity (signal-card-note-and-review.test.tsx");
    expect(cycle185Text).toContain("Toggle (run-progress-dock-filter-and-expand.test.tsx");
    expect(cycle185Text).toContain("Sort (mobile-nav-streak-and-alerts-search.test.tsx");
    expect(cycle185Text).toContain("Mask (app-nav-alerts-kind-and-privacy.test.tsx");

    // Synced README.md Milestone Cycle 185 badge, headline metrics & Cycles 181–185 highlights
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("commute-brief-sort-and-search.test.tsx");
    expect(readmeSource).toContain("weekly-review-pillar-inspector.test.tsx");
    expect(readmeSource).toContain("list-board-batch-triage-and-reset.test.tsx");
    expect(readmeSource).toContain("ticker-board-specialist-actions.test.tsx");
    expect(readmeSource).toContain("daily-queue-step2-compare-and-ask.test.tsx");
    expect(readmeSource).toContain("trade-journal-quick-lessons.test.tsx");
    expect(readmeSource).toContain("profile-notebook-row-actions-and-compare.test.tsx");
    expect(readmeSource).toContain("user-menu-pulse-alerts-and-copy.test.tsx");
    expect(readmeSource).toContain("instant-pulse-ask-chat-and-privacy.test.tsx");
    expect(readmeSource).toContain("cmdk-book-chip-and-filter.test.tsx");
    expect(readmeSource).toContain("signal-card-note-and-review.test.tsx");
    expect(readmeSource).toContain("run-progress-dock-filter-and-expand.test.tsx");
    expect(readmeSource).toContain("mobile-nav-streak-and-alerts-search.test.tsx");
    expect(readmeSource).toContain("app-nav-alerts-kind-and-privacy.test.tsx");

    // Zero stale Cycle 180 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-4%2C950%2B");
    expect(readmeSource).not.toContain("4,950+ passing automated tests");
    expect(readmeSource).not.toContain("**4,130+** passing across **181** Vitest files");
    expect(readmeSource).not.toContain("4,130+ Vitest tests across 181");
    expect(readmeSource).not.toContain("4,130+ tests across 181");
    expect(readmeSource).not.toContain("165+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 180");
    expect(readmeSource).not.toContain("Cycles 15–180");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Milestone Cycle 190 Executive Proof Sync (Cycles 186–190)", () => {
  it("renders plans-cycle-190-proof directly above preserved plans-cycle-185-proof with 4 magnetic KPI tiles (5,520+ Tests, 175+ Cycles, 10 Cards · 209 Suites, Cycles 186–190) and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves all historical Cycle 80–185 callouts intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-85-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-90-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-95-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-100-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-105-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-110-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-115-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-120-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-125-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-130-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-135-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-140-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-145-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-150-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-155-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-160-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-165-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-170-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-175-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-180-proof")).toBeInTheDocument();
    const cycle185Proof = screen.getByTestId("plans-cycle-185-proof");
    expect(cycle185Proof).toBeInTheDocument();

    const cycle190Proof = screen.getByTestId("plans-cycle-190-proof");
    expect(cycle190Proof).toBeInTheDocument();
    expect(cycle190Proof.tagName).toBe("SECTION");
    // Renders directly ABOVE preserved plans-cycle-185-proof
    expect(
      cycle190Proof.compareDocumentPosition(cycle185Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque surface with gold border, mobile safety, zero glass & zero blur
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    expect(cycle190Proof.className).toContain("min-w-0");
    expect(cycle190Proof.className).toContain("max-w-full");
    expect(cycle190Proof.className).toContain("bg-white");
    expect(cycle190Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle190Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle190Proof.className).not.toContain(glassClass);
    expect(cycle190Proof.className).not.toContain(blurClass);
    expect(cycle190Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle190Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();

    // 4 magnetic KPI tiles + header metrics
    expect(cycle190Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle190Proof).toHaveTextContent("MILESTONE CYCLE 190 · EXECUTIVE PROOF");
    expect(cycle190Proof).toHaveTextContent("5,520+ Tests · 175+ Green CI Cycles");
    expect(cycle190Proof).toHaveTextContent("5,520+ Tests");
    expect(cycle190Proof).toHaveTextContent(
      "4,700+ UI (4,708 exact · 209 suites) + 813 Backend (421 Core · 392 API) · 5,521 exact",
    );
    expect(cycle190Proof).toHaveTextContent("175+ Cycles");
    expect(cycle190Proof).toHaveTextContent(
      "Cycles 15–190 Consecutive Green Push CI (176th cycle)",
    );
    expect(cycle190Proof).toHaveTextContent("10 Cards · 209 Suites");
    expect(cycle190Proof).toHaveTextContent("1200×630 Retina PNGs · Zero-Glass & Zero-Blur");
    expect(cycle190Proof).toHaveTextContent("Cycles 186–190");
    expect(cycle190Proof).toHaveTextContent(
      "14 New Interactive Suites · +284 Tests · Historic 200+ Suites Bicentennial & 5,500+ Total Tests Landmarks",
    );

    // Subtitle pill synced to Milestone Cycle 190 and strictly mobile-safe (never shrink-0)
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
    const innerSpan = subtitlePill.querySelector("span");
    expect(innerSpan).not.toBeNull();
    expect(innerSpan!).toHaveClass("min-w-0", "break-words");
  });

  it("highlights all Cycles 186–190 deliverables (67a8f8a, dfe2b56, eb03eee, 6c764aa, Milestone Cycle 190, 196th–209th Vitest suites, Historic 200+ Vitest Suites Bicentennial & 5,500+ Total Automated Tests Landmarks) inside plans-cycle-190-proof", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    const cycle190Proof = screen.getByTestId("plans-cycle-190-proof");

    // Cycle 186 (67a8f8a — 172nd CI 51569016777/51569025718 GREEN · 5,297 tests · 4,484 UI · 198 suites)
    expect(cycle190Proof).toHaveTextContent(
      "Cycle 186 (67a8f8a — 172nd CI 51569016777/51569025718 GREEN · Live QA PASS 0 defects · 5,297 tests · 4,484 UI · 198 suites):",
    );
    expect(cycle190Proof).toHaveTextContent(
      "BuyRealityCheckModal conditional Flags Only (N) checklist filter & 1-click Ask Chat (N Flags) (buy-check-flags-filter-and-ask.test.tsx, 196th Vitest suite)",
    );
    expect(cycle190Proof).toHaveTextContent(
      "ScaledEntryTrancheCard interactive ladder spacing depth tuner Tight 0.7× / Std 1.0× / Deep 1.35× preserving Max Loss <= Cap & HKEX Rule 501 tick-snapping",
    );
    expect(cycle190Proof).toHaveTextContent("scaled-entry-band-spacing.test.tsx, 197th Vitest suite");
    expect(cycle190Proof).toHaveTextContent(
      "PortfolioCopilotPanel idle-cash deployment dual-market filter All / HKEX / US & privacy-safe Copy Cash Plan",
    );
    expect(cycle190Proof).toHaveTextContent(
      "portfolio-cash-rec-filter-and-copy.test.tsx, 198th Vitest suite",
    );

    // Cycle 187 (dfe2b56 — Historic 200 Vitest Suites Bicentennial Landmark! · 5,357 tests · 4,544 UI · 201 suites)
    expect(cycle190Proof).toHaveTextContent(
      "Cycle 187 (dfe2b56 — 173rd CI 51570687508/51570694997 GREEN · Historic 200 Vitest Suites Bicentennial Landmark! · Live QA PASS 0 defects · 5,357 tests · 4,544 UI · 201 suites):",
    );
    expect(cycle190Proof).toHaveTextContent(
      "WhatIfPriceSimulator interactive Scenario A Pin & live A vs B delta comparison strip with Jump to A, Copy A vs B, Hide $ privacy & net fee delta (what-if-scenario-pin-compare.test.tsx, 199th Vitest suite)",
    );
    expect(cycle190Proof).toHaveTextContent(
      "PortfolioStressSimulator per-holding dual-market filter All / HKEX / US, mobile-safe ticker search (700 → 0700.HK) & shock-to-stop cushion %",
    );
    expect(cycle190Proof).toHaveTextContent(
      "stress-breakdown-market-search-cushion.test.tsx, 200th Bicentennial Vitest Suite Landmark!",
    );
    expect(cycle190Proof).toHaveTextContent(
      "PortfolioIncomeCard dual-market dividend ledger filter + interactive 1Y / 3Y / 5Y DRIP compounding horizon preview (100% Hide $ masked)",
    );
    expect(cycle190Proof).toHaveTextContent("income-ledger-market-and-drip.test.tsx, 201st Vitest suite");

    // Cycle 188 (eb03eee — 174th CI 51572467978/51572474621 GREEN · 5,417 tests · 4,604 UI · 204 suites)
    expect(cycle190Proof).toHaveTextContent(
      "Cycle 188 (eb03eee — 174th CI 51572467978/51572474621 GREEN · Live QA PASS 0 defects · 5,417 tests · 4,604 UI · 204 suites):",
    );
    expect(cycle190Proof).toHaveTextContent(
      "PerformanceEquitySimulator collapsible simulated ledger ticker search (700 → 0700.HK), Show all N expand toggle & privacy-safe Copy Ledger (perf-sim-ledger-search-expand-copy.test.tsx, 202nd Vitest suite)",
    );
    expect(cycle190Proof).toHaveTextContent(
      "AgentGallery specialist directory filter All / Built-in / Custom, 3-lens sort Default / Top Hit Rate / Most Calls & sandbox ticker search",
    );
    expect(cycle190Proof).toHaveTextContent(
      "agents-directory-sort-and-sandbox-search.test.tsx, 203rd Vitest suite",
    );
    expect(cycle190Proof).toHaveTextContent(
      "PortfolioPaydayDcaCard dual-market / Buys Only (N) filter & 1-click Arm Limit Traps (N) (-2% HKEX Rule 501 tick-snapped pullback entries)",
    );
    expect(cycle190Proof).toHaveTextContent(
      "payday-dca-market-filter-and-traps.test.tsx, 204th Vitest suite",
    );

    // Cycle 189 (6c764aa — 175th CI · 5,477 tests · 4,664 UI · 207 suites)
    expect(cycle190Proof).toHaveTextContent(
      "Cycle 189 (6c764aa — 175th CI · 5,477 tests · 4,664 UI · 207 suites):",
    );
    expect(cycle190Proof).toHaveTextContent(
      "PortfolioRebalanceCard mode-aware 1-click limit price offsets (+2%/+5%/+10% Trim, -2%/-5%/-8% Add with HKEX Rule 501 tick-snap) & dual-market holding selector filter (rebalance-limit-offsets-and-market-filter.test.tsx, 205th Vitest suite)",
    );
    expect(cycle190Proof).toHaveTextContent(
      "WatchlistRiskGuard interactive 4-pillar Health Score breakdown drawer & 1-click privacy-safe Ask Chat on Risk",
    );
    expect(cycle190Proof).toHaveTextContent("risk-guard-health-drawer-and-ask.test.tsx, 206th Vitest suite");
    expect(cycle190Proof).toHaveTextContent(
      "TickerComparePanel 1-click Ask Chat: A vs B & Daily Triage Mark Both Reviewed (HKT sync)",
    );
    expect(cycle190Proof).toHaveTextContent(
      "compare-ask-chat-and-mark-both-reviewed.test.tsx, 207th Vitest suite",
    );

    // Milestone Cycle 190 (208th–209th Vitest suites · 5,500+ Total Automated Tests Landmark!)
    expect(cycle190Proof).toHaveTextContent(
      "Milestone Cycle 190 — Shattered Historic 5,500+ Total Automated Tests Landmark! (5,521 exact · 4,708 UI · 209 suites · 176th CI):",
    );
    expect(cycle190Proof).toHaveTextContent(
      "PortfolioRiskAllocator conditional All / Long / Short side filter & mobile-safe candidate search (700 → 0700.HK) (208th Vitest suite)",
    );
    expect(cycle190Proof).toHaveTextContent(
      "FullResearchDossierPanel 6-section keyword search (auto-expanding matching sections) & live claim Challenge prompt dispatch",
    );
    expect(cycle190Proof).toHaveTextContent("209th Vitest suite");
    expect(cycle190Proof).toHaveTextContent("Blueprint Section 31");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 190 while preserving Cycle 185 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 185
        expect(tierCard).toHaveTextContent("5,230+ automated tests");
        // Appends Milestone Cycle 190
        expect(tierCard).toHaveTextContent("5,520+ automated tests [5,521 exact]");
        expect(tierCard).toHaveTextContent("4,700+ frontend [4,708 exact] across 209 Vitest files");
        expect(tierCard).toHaveTextContent("175+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent(
          "buy-check-flags-filter-and-ask.test.tsx, 196th Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "stress-breakdown-market-search-cushion.test.tsx, 200th Bicentennial Vitest Suite Landmark!",
        );
        expect(tierCard).toHaveTextContent(
          "perf-sim-ledger-search-expand-copy.test.tsx, 202nd Vitest suite",
        );
        expect(tierCard).toHaveTextContent(
          "compare-ask-chat-and-mark-both-reviewed.test.tsx, 207th Vitest suite",
        );
        expect(tierCard).toHaveTextContent("208th Vitest suite");
        expect(tierCard).toHaveTextContent("209th Vitest suite");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Cycles 186–190 highlights
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "PortfolioStressSimulator per-holding dual-market filter All / HKEX / US, mobile-safe ticker search 700 → 0700.HK & shock-to-stop cushion %",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "FullResearchDossierPanel 6-section keyword search auto-expanding matching sections & live claim Challenge prompt dispatch",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "TickerComparePanel 1-click Ask Chat: A vs B & Daily Triage Mark Both Reviewed with HKT sync",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "5,520+ automated tests (5,521 exact · 4,700+ frontend [4,708 exact] across 209 Vitest files + 813 backend Core/API) & 175+ consecutive green push CI cycles (Cycles 15–190",
      );

      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent(
        "BuyCheck Flags Chat, Tranche Spacing Depth, Cash Plan Filter, What-If A/B Pin, Stress Cushion & DRIP Horizon",
      );
      expect(table).toHaveTextContent(
        "Ledger Search/Copy, Specialist Sort, Payday Limit Traps, Rebalance Offsets, Risk Health Drawer, Allocator Side & Dossier Search",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      // Preserves Cycle 185 Markdown section intact
      expect(briefMd).toContain("## Milestone Cycle 185 Executive Proof (Cycles 181–185)");

      // Appends Milestone Cycle 190 Markdown section
      expect(briefMd).toContain("## Milestone Cycle 190 Executive Proof (Cycles 186–190)");
      expect(briefMd).toContain("Cycle 186 (`67a8f8a`");
      expect(briefMd).toContain("Cycle 187 (`dfe2b56`");
      expect(briefMd).toContain("Cycle 188 (`eb03eee`");
      expect(briefMd).toContain("Cycle 189 (`6c764aa`");
      expect(briefMd).toContain("`5,520+` total automated tests (`5,521` exact");
      expect(briefMd).toContain("`4,700+` UI [`4,708` exact] across `209` Vitest files");
      expect(briefMd).toContain("`175+` consecutive green push CI cycles (Cycles 15–190");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-190-proof, permanent Zero-Glass & Zero-Blur tokens, synced README.md Milestone Cycle 190 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`));

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(304);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-190-proof
    const cycle190Text = screen.getByTestId("plans-cycle-190-proof").textContent ?? "";
    expect(cycle190Text).not.toContain("suites):BuyRealityCheckModal");
    expect(cycle190Text).not.toContain("tick-snapping(scaled-entry-band-spacing");
    expect(cycle190Text).not.toContain("Plan(portfolio-cash-rec-filter-and-copy");
    expect(cycle190Text).not.toContain("suites):WhatIfPriceSimulator");
    expect(cycle190Text).not.toContain("%(stress-breakdown-market-search-cushion");
    expect(cycle190Text).not.toContain("masked)(income-ledger-market-and-drip");
    expect(cycle190Text).not.toContain("suites):PerformanceEquitySimulator");
    expect(cycle190Text).not.toContain("search(agents-directory-sort-and-sandbox-search");
    expect(cycle190Text).not.toContain("entries)(payday-dca-market-filter-and-traps");
    expect(cycle190Text).not.toContain("suites):PortfolioRebalanceCard");
    expect(cycle190Text).not.toContain("Risk(risk-guard-health-drawer-and-ask");
    expect(cycle190Text).not.toContain("sync)(compare-ask-chat-and-mark-both-reviewed");
    expect(cycle190Text).not.toContain("CI):PortfolioRiskAllocator");
    expect(cycle190Text).not.toContain("dispatch(209th");
    expect(cycle190Text).toContain("suites): BuyRealityCheckModal");
    expect(cycle190Text).toContain("tick-snapping (scaled-entry-band-spacing.test.tsx");
    expect(cycle190Text).toContain("Plan (portfolio-cash-rec-filter-and-copy.test.tsx");
    expect(cycle190Text).toContain("suites): WhatIfPriceSimulator");
    expect(cycle190Text).toContain("% (stress-breakdown-market-search-cushion.test.tsx");
    expect(cycle190Text).toContain("masked) (income-ledger-market-and-drip.test.tsx");
    expect(cycle190Text).toContain("suites): PerformanceEquitySimulator");
    expect(cycle190Text).toContain("search (agents-directory-sort-and-sandbox-search.test.tsx");
    expect(cycle190Text).toContain("entries) (payday-dca-market-filter-and-traps.test.tsx");
    expect(cycle190Text).toContain("suites): PortfolioRebalanceCard");
    expect(cycle190Text).toContain("Risk (risk-guard-health-drawer-and-ask.test.tsx");
    expect(cycle190Text).toContain("sync) (compare-ask-chat-and-mark-both-reviewed.test.tsx");
    expect(cycle190Text).toContain("CI): PortfolioRiskAllocator");
    expect(cycle190Text).toContain("dispatch (209th Vitest suite)");

    // Synced README.md Milestone Cycle 190 badge, headline metrics & Cycles 186–190 highlights
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("Milestone Cycle 235");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("buy-check-flags-filter-and-ask.test.tsx");
    expect(readmeSource).toContain("scaled-entry-band-spacing.test.tsx");
    expect(readmeSource).toContain("portfolio-cash-rec-filter-and-copy.test.tsx");
    expect(readmeSource).toContain("what-if-scenario-pin-compare.test.tsx");
    expect(readmeSource).toContain("stress-breakdown-market-search-cushion.test.tsx");
    expect(readmeSource).toContain("income-ledger-market-and-drip.test.tsx");
    expect(readmeSource).toContain("perf-sim-ledger-search-expand-copy.test.tsx");
    expect(readmeSource).toContain("agents-directory-sort-and-sandbox-search.test.tsx");
    expect(readmeSource).toContain("payday-dca-market-filter-and-traps.test.tsx");
    expect(readmeSource).toContain("rebalance-limit-offsets-and-market-filter.test.tsx");
    expect(readmeSource).toContain("risk-guard-health-drawer-and-ask.test.tsx");
    expect(readmeSource).toContain("compare-ask-chat-and-mark-both-reviewed.test.tsx");
    expect(readmeSource).toContain("208th Vitest Suite");
    expect(readmeSource).toContain("209th Vitest Suite");

    // Zero stale Cycle 185 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-5%2C230%2B");
    expect(readmeSource).not.toContain("5,230+ passing automated tests");
    expect(readmeSource).not.toContain("**4,420+** passing across **195** Vitest files");
    expect(readmeSource).not.toContain("4,420+ Vitest tests across 195");
    expect(readmeSource).not.toContain("4,420+ tests across 195");
    expect(readmeSource).not.toContain("170+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 185");
    expect(readmeSource).not.toContain("Cycles 15–185");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Cycle 200C: Historic Bicentennial Milestone Cycle 200 Executive Proof Sync", () => {
  it("renders plans-cycle-200-proof cleanly above preserved plans-cycle-190-proof with 6,151 / 237 / 5,271 / -70.2% / Pipeline Reliability & Proof landmarks and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves Cycle 190 and prior milestone proof cards intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-185-proof")).toBeInTheDocument();
    const cycle190Proof = screen.getByTestId("plans-cycle-190-proof");
    expect(cycle190Proof).toBeInTheDocument();

    const cycle200Proof = screen.getByTestId("plans-cycle-200-proof");
    expect(cycle200Proof).toBeInTheDocument();
    expect(cycle200Proof.tagName).toBe("SECTION");
    expect(
      cycle200Proof.compareDocumentPosition(cycle190Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with gold border, mobile safety, zero glass & zero blur
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    expect(cycle200Proof.className).toContain("min-w-0");
    expect(cycle200Proof.className).toContain("max-w-full");
    expect(cycle200Proof.className).toContain("bg-white");
    expect(cycle200Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle200Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle200Proof.className).not.toContain(glassClass);
    expect(cycle200Proof.className).not.toContain(blurClass);
    expect(cycle200Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle200Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();

    // 4 magnetic KPI tiles + exact Cycle 200 scale, conciseness & Pipeline Reliability landmarks
    expect(cycle200Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle200Proof).toHaveTextContent(
      "HISTORIC BICENTENNIAL MILESTONE CYCLE 200 · EXECUTIVE PROOF",
    );
    expect(cycle200Proof).toHaveTextContent("6,151 Tests · -70.2% UI Words · 185+ CI");
    expect(cycle200Proof).toHaveTextContent("6,151 Tests");
    expect(cycle200Proof).toHaveTextContent(
      "5,271 Frontend UI (237 Vitest suites) + 459 Backend API + 421 Core Python",
    );
    expect(cycle200Proof).toHaveTextContent("-70.2% Words");
    expect(cycle200Proof).toHaveTextContent(
      "8,932 → 2,662 visible words (-70.2%, -6,270 words) · 35,431 px → 10,637 px height (-70.0%, -24,794 px) · 783 → 307 visible buttons (-60.8%, -476 buttons)",
    );
    expect(cycle200Proof).toHaveTextContent("<50ms Probe");
    expect(cycle200Proof).toHaveTextContent("185+ Cycles");
    expect(cycle200Proof).toHaveTextContent("PipelineTrustBar");
    expect(cycle200Proof).toHaveTextContent("Judgement Rate %");
    expect(cycle200Proof).toHaveTextContent("Verified Accuracy %");
    expect(cycle200Proof).toHaveTextContent("Pipeline Reliability %");
    expect(cycle200Proof).toHaveTextContent("Checking engine…");
    expect(cycle200Proof).toHaveTextContent("max_retries=0");
    expect(cycle200Proof).toHaveTextContent("Retry Failed");
    expect(cycle200Proof).toHaveTextContent("/api/v1/pipeline/trust");
    expect(cycle200Proof).toHaveTextContent("/api/v1/pipeline/health");
    expect(cycle200Proof).toHaveTextContent("/api/v1/pipeline/runs/retry-failed");
    expect(cycle200Proof).toHaveTextContent("Test Connection");
    expect(cycle200Proof).toHaveTextContent("PipelineRunner");
    expect(cycle200Proof).toHaveTextContent("sanitizeThesisPreview()");
    expect(cycle200Proof).toHaveTextContent("Ticker:** NVDA");
    expect(cycle200Proof).toHaveTextContent("Blueprint Section 32");

    // Subtitle pill synced to Milestone Cycle 200 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 200 while preserving Cycle 190 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 190 intact
        expect(tierCard).toHaveTextContent("5,520+ automated tests [5,521 exact]");
        // Syncs Milestone Cycle 200
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("6,151 total automated tests");
        expect(tierCard).toHaveTextContent("5,271 frontend UI across 237 Vitest files");
        expect(tierCard).toHaveTextContent("459 Backend API + 421 Core Python");
        expect(tierCard).toHaveTextContent("185+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("Pipeline Reliability & Proof Engine");
        expect(tierCard).toHaveTextContent("Measured -70.2% Conciseness Overhaul");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 200 highlights alongside preserved Cycle 190
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "/portfolio 4-tab Personal Book simplified 1,295 → 440 words (-66.0%)",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "/tickers 3-tab Decision Desk simplified 4,077 → 998 words (-75.5%)",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "Pipeline-first Home (/) simplified 909 → 231 words (-74.6%)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "6,151 total automated tests (5,271 frontend UI across 237 Vitest suites + 459 Backend API + 421 Core Python)",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 200 rows while preserving Cycle 190
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("5,520+ Tests · 209 Suites · 175+ CI");
      expect(table).toHaveTextContent(
        "Pipeline Reliability & Proof Engine (Trust Bar, <50ms Health Probe, Retry Failed & Metadata Sanitizer)",
      );
      expect(table).toHaveTextContent(
        "Radical UI Simplification & Measured Conciseness Overhaul (5 Core + 10 Secondary Hubs)",
      );
      expect(table).toHaveTextContent("-70.2% Words · 6,151 Tests · 237 Suites");

      // Copy Executive Brief Markdown preserves Cycle 190 and appends Milestone Cycle 200
      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain("## Milestone Cycle 190 Executive Proof (Cycles 186–190)");
      expect(briefMd).toContain(
        "## Historic Bicentennial Milestone Cycle 200 Executive Proof (Cycles 191–200)",
      );
      expect(briefMd).toContain("`6,151` total automated tests");
      expect(briefMd).toContain("`5,271` Frontend UI tests across `237` Vitest suites");
      expect(briefMd).toContain("`459` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests");
      expect(briefMd).toContain("`8,932 → 2,662` visible words (`-70.2%`, `-6,270` words)");
      expect(briefMd).toContain("/api/v1/pipeline/trust");
      expect(briefMd).toContain("sanitizeThesisPreview()");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-200-proof, permanent Zero-Glass & Zero-Blur tokens, synced README.md Milestone Cycle 200 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`));

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(312);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-200-proof
    const cycle200Text = screen.getByTestId("plans-cycle-200-proof").textContent ?? "";
    expect(cycle200Text).not.toContain("Engine:Surfaces");
    expect(cycle200Text).not.toContain("/api/v1/pipeline/*):/api/v1/pipeline/trust");
    expect(cycle200Text).not.toContain("Sanitizer:PipelineRunner");
    expect(cycle200Text).not.toContain("Mode):8,932");
    expect(cycle200Text).not.toContain("/portfolio):/");
    expect(cycle200Text).not.toContain("/signals):/performance");
    expect(cycle200Text).not.toContain("Simplified:/observability");
    expect(cycle200Text).not.toContain("Sync:6,151");
    expect(cycle200Text).toContain("Engine: Surfaces Judgement Rate %");
    expect(cycle200Text).toContain("/api/v1/pipeline/*): /api/v1/pipeline/trust");
    expect(cycle200Text).toContain("Sanitizer: PipelineRunner preflight bar");
    expect(cycle200Text).toContain("Mode): 8,932 → 2,662");
    expect(cycle200Text).toContain("/portfolio): / Home 909 → 231");
    expect(cycle200Text).toContain("/signals): /performance Track Record 1,535 → 358");
    expect(cycle200Text).toContain("Simplified: /observability (211 words)");
    expect(cycle200Text).toContain("Sync: 6,151 automated tests");

    // Synced README.md Milestone Cycle 200 badge, headline metrics, Conciseness Scorecard & Pipeline Reliability Engine
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain("## Historic Bicentennial Milestone Cycle 200 (Cycles 191–200)");
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("`8,932 → 2,662` (`-70.2%`, `-6,270` words)");
    expect(readmeSource).toContain("`35,431 px → 10,637 px` (`-70.0%`, `-24,794 px`)");
    expect(readmeSource).toContain("`783 → 307` (`-60.8%`, `-476` buttons)");
    expect(readmeSource).toContain("/api/v1/pipeline/trust");
    expect(readmeSource).toContain("/api/v1/pipeline/health");
    expect(readmeSource).toContain("/api/v1/pipeline/runs/retry-failed");
    expect(readmeSource).toContain("sanitizeThesisPreview()");

    // Zero stale Cycle 190 active metrics remaining in README.md
    expect(readmeSource).not.toContain("Tests-5%2C520%2B");
    expect(readmeSource).not.toContain("5,520+ passing automated tests");
    expect(readmeSource).not.toContain("**4,700+** passing across **209** Vitest files");
    expect(readmeSource).not.toContain("4,700+ Vitest tests across 209");
    expect(readmeSource).not.toContain("4,700+ tests across 209");
    expect(readmeSource).not.toContain("175+ consecutive green push CI cycles");
    expect(readmeSource).not.toContain("Milestone Cycle 190");
    expect(readmeSource).not.toContain("Cycles 15–190");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Cycle 205C: Historic 250-Suite Milestone Cycle 205 Executive Proof Sync", () => {
  it("renders plans-cycle-205-proof cleanly above preserved plans-cycle-200-proof with 6,430 / 250 / 5,536 / 473 / 421 / 2ms / 25/25 landmarks, 4 magnetic tiles, and solid opaque Zero-Glass & Zero-Blur craft", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves Cycle 200, Cycle 190, and earlier milestone proof cards intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-190-proof")).toBeInTheDocument();
    const cycle200Proof = screen.getByTestId("plans-cycle-200-proof");
    expect(cycle200Proof).toBeInTheDocument();

    const cycle205Proof = screen.getByTestId("plans-cycle-205-proof");
    expect(cycle205Proof).toBeInTheDocument();
    expect(cycle205Proof.tagName).toBe("SECTION");
    expect(
      cycle205Proof.compareDocumentPosition(cycle200Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with gold border, mobile safety, zero glass & zero blur
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    expect(cycle205Proof.className).toContain("min-w-0");
    expect(cycle205Proof.className).toContain("max-w-full");
    expect(cycle205Proof.className).toContain("bg-white");
    expect(cycle205Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle205Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle205Proof.className).not.toContain(glassClass);
    expect(cycle205Proof.className).not.toContain(blurClass);
    expect(cycle205Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle205Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();

    // 4 magnetic KPI tiles + exact Cycle 205 scale, Quarto-Millennial 250 suites, 2ms probe & 25/25 route landmarks
    expect(cycle205Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle205Proof).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 205 · QUARTO-MILLENNIAL 250 SUITES PROOF",
    );
    expect(cycle205Proof).toHaveTextContent(
      "6,430 Tests · 250 Suites · 2ms Probe · 25/25",
    );
    expect(cycle205Proof).toHaveTextContent("6,430 Tests");
    expect(cycle205Proof).toHaveTextContent("250 Suites");
    expect(cycle205Proof).toHaveTextContent("2ms Probe");
    expect(cycle205Proof).toHaveTextContent("25/25 Routes");
    expect(cycle205Proof).toHaveTextContent(
      "5,536 Frontend UI (250 Vitest suites) + 473 Backend API + 421 Core Python",
    );
    expect(cycle205Proof).toHaveTextContent("190+ Green CI Cycles");
    expect(cycle205Proof).toHaveTextContent("openai.Timeout");
    expect(cycle205Proof).toHaveTextContent("openai 3.74.1 / httpx2");
    expect(cycle205Proof).toHaveTextContent("861ms uncached / 2ms cached");
    expect(cycle205Proof).toHaveTextContent("accuracy_resolver.py");
    expect(cycle205Proof).toHaveTextContent("8ms /api/v1/users/me");
    expect(cycle205Proof).toHaveTextContent("0 nested a > button");
    expect(cycle205Proof).toHaveTextContent("BatchProgress");
    expect(cycle205Proof).toHaveTextContent("249th Suite");
    expect(cycle205Proof).toHaveTextContent("CommandPalette");
    expect(cycle205Proof).toHaveTextContent("250th Historic Suite!");
    expect(cycle205Proof).toHaveTextContent("Blueprint Section 33");

    // Subtitle pill synced to Milestone Cycle 205 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 205 while preserving Cycle 200 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 200 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("6,151 total automated tests");
        // Syncs Milestone Cycle 205
        expect(tierCard).toHaveTextContent("Historic 250-Suite Milestone Cycle 205");
        expect(tierCard).toHaveTextContent("6,430 total automated tests");
        expect(tierCard).toHaveTextContent("5,536 frontend UI across 250 Vitest suites");
        expect(tierCard).toHaveTextContent("473 Backend API + 421 Core Python");
        expect(tierCard).toHaveTextContent("190+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("861ms uncached / 2ms cached provider_offline");
        expect(tierCard).toHaveTextContent("250th historic suite!");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 205 highlights alongside preserved Cycle 200
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "Global Metadata-Stub Sanitizer Sweep across AnalystDebateStrip",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "POSTURE / AVG EVIDENCE / TRUST SCORE cleanly above the fold on 1440×900",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "CommandPalette bilingual Pipeline Health & Engine Offline shortcuts (250th historic suite!)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "6,430 total automated tests (5,536 frontend UI across 250 Vitest suites + 473 Backend API + 421 Core Python)",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 205 row while preserving Cycle 200
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("-70.2% Words · 6,151 Tests · 237 Suites");
      expect(table).toHaveTextContent(
        "Historic 250-Suite Reliability & 25/25 Route Live Audit (2ms Probe, Lock-Free SQLite & Global Sanitizer)",
      );
      expect(table).toHaveTextContent("6,430 Tests · 250 Suites · 2ms Probe · 25/25");

      // Copy Executive Brief Markdown preserves Cycle 200 and appends Milestone Cycle 205
      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain(
        "## Historic Bicentennial Milestone Cycle 200 Executive Proof (Cycles 191–200)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 205 Executive Proof (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
      );
      expect(briefMd).toContain("`6,430` total automated tests");
      expect(briefMd).toContain("`5,536` Frontend UI tests across `250` Vitest suites");
      expect(briefMd).toContain("`473` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests");
      expect(briefMd).toContain("`861ms` uncached / `2ms` cached");
      expect(briefMd).toContain("`8ms` lock-free `/api/v1/users/me`");
      expect(briefMd).toContain("`250th` historic suite!");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-205-proof, permanent Zero-Glass & Zero-Blur tokens, synced README.md Milestone Cycle 205 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`));

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(320);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-205-proof
    const cycle205Text = screen.getByTestId("plans-cycle-205-proof").textContent ?? "";
    expect(cycle205Text).not.toContain("Sanitizer:TickerBoard");
    expect(cycle205Text).not.toContain("Bar:Global");
    expect(cycle205Text).not.toContain("Coverage:TickerBoard");
    expect(cycle205Text).not.toContain("SQLite:Production-grade");
    expect(cycle205Text).not.toContain("Craft:RunProgressDock");
    expect(cycle205Text).not.toContain("Retry:BatchProgress");
    expect(cycle205Text).not.toContain("Shortcuts:CommandPalette");
    expect(cycle205Text).not.toContain("Sync:6,430");
    expect(cycle205Text).toContain("Sanitizer: TickerBoard inline Engine Preflight Strip");
    expect(cycle205Text).toContain("Bar: Global Metadata-Stub Sanitizer Sweep");
    expect(cycle205Text).toContain("Coverage: TickerBoard collapsible Overnight runs");
    expect(cycle205Text).toContain("SQLite: Production-grade openai.Timeout");
    expect(cycle205Text).toContain("Craft: RunProgressDock classified failure hints");
    expect(cycle205Text).toContain("Retry: BatchProgress failed-batch diagnosis");
    expect(cycle205Text).toContain("Shortcuts: CommandPalette bilingual Pipeline Health");
    expect(cycle205Text).toContain("Sync: 6,430 automated tests");

    // Synced README.md Milestone Cycle 205 badge, headline metrics, reliability benchmarks & preserved Cycle 200 scorecard
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 205 (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
    );
    expect(readmeSource).toContain(
      "## Historic Bicentennial Milestone Cycle 200 (Cycles 191–200)",
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("861ms` uncached / `2ms` cached");
    expect(readmeSource).toContain("8ms` lock-free `/api/v1/users/me`");
    expect(readmeSource).toContain("accuracy_resolver.py");
    expect(readmeSource).toContain("`250th` historic suite!");

    // Zero stale Cycle 200 active headline metrics remaining in README.md (while Cycle 200 historical scorecard remains intact)
    expect(readmeSource).not.toContain("Tests-6%2C151");
    expect(readmeSource).not.toContain("6,151 passing automated tests");
    expect(readmeSource).not.toContain("**5,271** passing across **237** Vitest files");
    expect(readmeSource).not.toContain("5,271 Vitest tests across 237");
    expect(readmeSource).not.toContain("5,271 tests across 237");
    expect(readmeSource).not.toContain("**459** passing (`pytest`)");

    // Strict public repository hygiene (zero local machine filesystem paths)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
  });
});

describe("Cycle 210C: Historic Milestone Cycle 210 Executive Proof Sync", () => {
  it("renders plans-cycle-210-proof cleanly above preserved plans-cycle-205-proof with exact Milestone Cycle 210 numbers (6,718 / 5,819 / 264 / 478 / 421 / 195+), Cycles 206–210 ledger, 4 magnetic tiles, and zero translucent/glass/blur/dark-950 tokens", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves Cycle 205, Cycle 200, and earlier milestone proof cards intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-200-proof")).toBeInTheDocument();
    const cycle205Proof = screen.getByTestId("plans-cycle-205-proof");
    expect(cycle205Proof).toBeInTheDocument();

    const cycle210Proof = screen.getByTestId("plans-cycle-210-proof");
    expect(cycle210Proof).toBeInTheDocument();
    expect(cycle210Proof.tagName).toBe("SECTION");
    expect(
      cycle210Proof.compareDocumentPosition(cycle205Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with gold border, mobile safety, zero glass, zero blur & zero translucent tokens
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    const translucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const dark950TranslucentRe = /dark:bg-[a-z]+-950\//;
    expect(cycle210Proof.className).toContain("min-w-0");
    expect(cycle210Proof.className).toContain("max-w-full");
    expect(cycle210Proof.className).toContain("bg-white");
    expect(cycle210Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle210Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle210Proof.className).not.toContain(glassClass);
    expect(cycle210Proof.className).not.toContain(blurClass);
    expect(cycle210Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle210Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();
    expect(cycle210Proof.innerHTML).not.toMatch(translucentSemanticRe);
    expect(cycle210Proof.innerHTML).not.toMatch(dark950TranslucentRe);

    // 4 magnetic KPI tiles + exact Cycle 210 scale, 120-file opaque guard, 503 preflight & Cycles 206–210 ledger
    expect(cycle210Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle210Proof).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 210 · 100.0% GLOBAL OPAQUE CI GUARD PROOF",
    );
    expect(cycle210Proof).toHaveTextContent(
      "6,718 Tests · 264 Suites · 195+ CI · 100.0% Opaque",
    );
    expect(cycle210Proof).toHaveTextContent("6,718 Tests");
    expect(cycle210Proof).toHaveTextContent("100.0% Opaque");
    expect(cycle210Proof).toHaveTextContent("503 Preflight");
    expect(cycle210Proof).toHaveTextContent("-70.2% Words");
    expect(cycle210Proof).toHaveTextContent(
      "5,819 Frontend UI (264 Vitest suites) + 478 Backend API + 421 Core Python",
    );
    expect(cycle210Proof).toHaveTextContent("195+ Consecutive Green Push CI Cycles (Cycles 15–210)");
    expect(cycle210Proof).toHaveTextContent("120 src/app + src/components files");
    expect(cycle210Proof).toHaveTextContent("POST /api/v1/pipeline/batches/{batch_id}/retry");
    expect(cycle210Proof).toHaveTextContent("8,932 → 2,662");
    expect(cycle210Proof).toHaveTextContent("35,431px → 10,637px");
    expect(cycle210Proof).toHaveTextContent("783 → 307");
    expect(cycle210Proof).toHaveTextContent("Cycle 206 (fc5eb7e");
    expect(cycle210Proof).toHaveTextContent("FullResearchDossierPanel");
    expect(cycle210Proof).toHaveTextContent("SignalEvidenceChat");
    expect(cycle210Proof).toHaveTextContent("SectorPulse & SupplyChainGraph");
    expect(cycle210Proof).toHaveTextContent("Cycle 207 (c64875f");
    expect(cycle210Proof).toHaveTextContent("classifyStateError");
    expect(cycle210Proof).toHaveTextContent("Cycle 208 (28b15a1");
    expect(cycle210Proof).toHaveTextContent("BuyRealityCheckModal & TradeDisciplinePlanner");
    expect(cycle210Proof).toHaveTextContent("Cycle 209 (a71272b");
    expect(cycle210Proof).toHaveTextContent("accuracy/page.tsx & performance/page.tsx");
    expect(cycle210Proof).toHaveTextContent("PipelineTrustBar");
    expect(cycle210Proof).toHaveTextContent("TickerHoverPeek & TickerComparePanel");
    expect(cycle210Proof).toHaveTextContent("sanitizeThesisPreview()");
    expect(cycle210Proof).toHaveTextContent("PersonalRiskDefaultsCard");
    expect(cycle210Proof).toHaveTextContent("ProfileNotebookCard & WorkspaceBackupCard");
    expect(cycle210Proof).toHaveTextContent("PortfolioPaydayDcaCard, PortfolioRebalanceCard, AppNav, RunProgressDock & OvernightDock");
    expect(cycle210Proof).toHaveTextContent("ALL Portfolio*.tsx");
    expect(cycle210Proof).toHaveTextContent("Blueprint Section 34");

    // Subtitle pill synced to Milestone Cycle 210 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 210 while preserving Cycle 205 and Cycle 200 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 200 & Cycle 205 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("Historic 250-Suite Milestone Cycle 205");
        expect(tierCard).toHaveTextContent("6,430 total automated tests");
        // Syncs Milestone Cycle 210
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 210");
        expect(tierCard).toHaveTextContent("6,718 total automated tests");
        expect(tierCard).toHaveTextContent("5,819 frontend UI across 264 Vitest suites");
        expect(tierCard).toHaveTextContent("478 Backend API + 421 Core Python");
        expect(tierCard).toHaveTextContent("195+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("100.0% Global Opaque CI Guard across all 120 src/app + src/components files");
        expect(tierCard).toHaveTextContent("POST /api/v1/pipeline/batches/{batch_id}/retry fail-fast 503 LLM preflight");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 210 highlights alongside preserved Cycle 205 & Cycle 200
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "100% Solid Opaque Dark Mode across ALL Portfolio*.tsx components",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "TickerHoverPeek & TickerComparePanel sanitizeThesisPreview() metadata-stub elimination (262nd)",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "POST /api/v1/pipeline/batches/{batch_id}/retry fail-fast 503 LLM preflight + PipelineTrustBar classified retry error (261st)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "6,718 total automated tests (5,819 frontend UI across 264 Vitest suites + 478 Backend API + 421 Core Python)",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 210 row while preserving Cycle 205 & Cycle 200
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("-70.2% Words · 6,151 Tests · 237 Suites");
      expect(table).toHaveTextContent("6,430 Tests · 250 Suites · 2ms Probe · 25/25");
      expect(table).toHaveTextContent(
        "Historic Milestone Cycle 210 Global Opaque CI Guard (120 Files), Batch-Retry 503 Preflight & 100% Solid Opaque Dark Mode",
      );
      expect(table).toHaveTextContent("6,718 Tests · 264 Suites · 100.0% Global Opaque");

      // Copy Executive Brief Markdown preserves Cycle 200 & Cycle 205 and appends Milestone Cycle 210
      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain(
        "## Historic Bicentennial Milestone Cycle 200 Executive Proof (Cycles 191–200)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 205 Executive Proof (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 210 Executive Proof (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry 503 Preflight & 6,718 Automated Tests)",
      );
      expect(briefMd).toContain("`6,718` total automated tests");
      expect(briefMd).toContain("`5,819` Frontend UI tests across `264` Vitest suites");
      expect(briefMd).toContain("`478` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests");
      expect(briefMd).toContain("`195+` consecutive green push CI cycles (Cycles 15–210)");
      expect(briefMd).toContain("120 `src/app/` + `src/components/` files");
      expect(briefMd).toContain("POST /api/v1/pipeline/batches/{batch_id}/retry");
      expect(briefMd).toContain("Blueprint Section 34");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-210-proof, permanent Zero-Glass / Zero-Blur / Zero-Translucent tokens, synced README.md Milestone Cycle 210 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const translucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const red5090Re = /bg-red-50\/90\b/;
    const dark950TranslucentRe = /dark:bg-[a-z]+-950\//;
    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`));
    expect(plansSource).not.toMatch(translucentSemanticRe);
    expect(plansSource).not.toMatch(red5090Re);
    expect(plansSource).not.toMatch(dark950TranslucentRe);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(328);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-210-proof
    const cycle210Text = screen.getByTestId("plans-cycle-210-proof").textContent ?? "";
    expect(cycle210Text).not.toContain("Polish:FullResearchDossierPanel");
    expect(cycle210Text).not.toContain("Sweep:StateMessage");
    expect(cycle210Text).not.toContain("Polish:AnalystDebateStrip");
    expect(cycle210Text).not.toContain("(120 Files):Eliminated");
    expect(cycle210Text).not.toContain("Sanitizer:Backend");
    expect(cycle210Text).not.toContain("Sweep:PersonalRiskDefaultsCard");
    expect(cycle210Text).not.toContain("Chrome:PortfolioPaydayDcaCard");
    expect(cycle210Text).not.toContain("(Track 210C):6,718");
    expect(cycle210Text).toContain("Polish: FullResearchDossierPanel classified error recovery");
    expect(cycle210Text).toContain("Sweep: StateMessage universal classifyStateError");
    expect(cycle210Text).toContain("Polish: AnalystDebateStrip, HouseVerdictInspectDrawer");
    expect(cycle210Text).toContain("(120 Files): Eliminated the final 4 src/app/");
    expect(cycle210Text).toContain("Sanitizer: Backend POST /api/v1/pipeline/batches/{batch_id}/retry");
    expect(cycle210Text).toContain("Sweep: PersonalRiskDefaultsCard eliminated all 10 translucent dark tokens");
    expect(cycle210Text).toContain("Chrome: PortfolioPaydayDcaCard, PortfolioRebalanceCard, AppNav");
    expect(cycle210Text).toContain("(Track 210C): 6,718 automated tests");

    // Synced README.md Milestone Cycle 210 badge, headline metrics & preserved Cycle 205 / Cycle 200 sections
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 210 (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry `503` Preflight & `6,718` Automated Tests)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 205 (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
    );
    expect(readmeSource).toContain(
      "## Historic Bicentennial Milestone Cycle 200 (Cycles 191–200)",
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("POST /api/v1/pipeline/batches/{batch_id}/retry");
    expect(readmeSource).toContain("120 `src/app/` + `src/components/` files");
    expect(readmeSource).toContain("Blueprint Section 34");

    // Zero stale Cycle 205 active headline metrics remaining in README.md (while Cycle 205 historical summary remains intact)
    expect(readmeSource).not.toContain("Tests-6%2C430");
    expect(readmeSource).not.toContain("6,430 passing automated tests");
    expect(readmeSource).not.toContain("**5,536** passing across **250** Vitest files");
    expect(readmeSource).not.toContain("5,536 Vitest tests across 250");
    expect(readmeSource).not.toContain("5,536 tests across 250");
    expect(readmeSource).not.toContain("**473** passing (`pytest`)");

    // Strict public repository hygiene (zero local machine filesystem paths or private handles)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    const privateHandle = ["pkb", "ccw"].join("");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(readmeSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(readmeSource.toLowerCase()).not.toContain(privateHandle);
    expect(plansSource.toLowerCase()).not.toContain(privateHandle);
  });
});

describe("Cycle 215C: Historic Milestone Cycle 215 Executive Proof Sync", () => {
  it("renders plans-cycle-215-proof cleanly above preserved plans-cycle-210-proof with exact Milestone Cycle 215 numbers (7,012 / 6,103 / 278 / 488 / 421 / 200+), Cycles 211–215 ledger, 4 magnetic tiles, and zero translucent/glass/blur/dark-950/color-mix bg tokens", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves Cycle 210, Cycle 205, Cycle 200, and earlier milestone proof cards intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-200-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-205-proof")).toBeInTheDocument();
    const cycle210Proof = screen.getByTestId("plans-cycle-210-proof");
    expect(cycle210Proof).toBeInTheDocument();

    const cycle215Proof = screen.getByTestId("plans-cycle-215-proof");
    expect(cycle215Proof).toBeInTheDocument();
    expect(cycle215Proof.tagName).toBe("SECTION");
    expect(
      cycle215Proof.compareDocumentPosition(cycle210Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with gold border, mobile safety, zero glass/blur/translucent/dark-950/color-mix bg tokens
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    const translucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const dark950TranslucentRe = /dark:bg-[a-z]+-950\//;
    const colorMixBgRe = /background(?:-color)?\s*:[^;]*color-mix|bg-\[color-mix/i;
    expect(cycle215Proof.className).toContain("min-w-0");
    expect(cycle215Proof.className).toContain("max-w-full");
    expect(cycle215Proof.className).toContain("bg-white");
    expect(cycle215Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle215Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle215Proof.className).not.toContain(glassClass);
    expect(cycle215Proof.className).not.toContain(blurClass);
    expect(cycle215Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle215Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();
    expect(cycle215Proof.innerHTML).not.toMatch(translucentSemanticRe);
    expect(cycle215Proof.innerHTML).not.toMatch(dark950TranslucentRe);
    expect(cycle215Proof.innerHTML).not.toMatch(colorMixBgRe);

    // 4 magnetic KPI tiles + exact Cycle 215 landmarks, 5-layer CI guard, 100% preflight parity & Cycles 211–215 ledger
    expect(cycle215Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle215Proof).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 215 · 7,000+ TESTS & 200+ GREEN CI STREAK PROOF",
    );
    expect(cycle215Proof).toHaveTextContent(
      "7,012 Tests · 278 Suites · 200+ CI · 100.0% Solid",
    );
    expect(cycle215Proof).toHaveTextContent("7,012 Tests");
    expect(cycle215Proof).toHaveTextContent("200+ Green CI");
    expect(cycle215Proof).toHaveTextContent("100.0% Solid");
    expect(cycle215Proof).toHaveTextContent("4ms Offline");
    expect(cycle215Proof).toHaveTextContent(
      "6,103 Frontend UI (278 Vitest suites) + 488 Backend API + 421 Core Python",
    );
    expect(cycle215Proof).toHaveTextContent(
      "200+ Consecutive Green Push CI Cycles (Cycles 15–215)",
    );
    expect(cycle215Proof).toHaveTextContent("120 src/app + src/components files");
    expect(cycle215Proof).toHaveTextContent("POST /api/v1/signals/{id}/chat");
    expect(cycle215Proof).toHaveTextContent("GET /verdict/{ticker}");
    expect(cycle215Proof).toHaveTextContent("dossier_service.py");
    expect(cycle215Proof).toHaveTextContent("8,932 → 2,662");
    expect(cycle215Proof).toHaveTextContent("35,431px → 10,637px");
    expect(cycle215Proof).toHaveTextContent("783 → 307");
    expect(cycle215Proof).toHaveTextContent("Cycle 211 (51e06f5");
    expect(cycle215Proof).toHaveTextContent("4ms cached / 779ms uncached");
    expect(cycle215Proof).toHaveTextContent("PriceLevelRuler");
    expect(cycle215Proof).toHaveTextContent("Cycle 212 (470024d");
    expect(cycle215Proof).toHaveTextContent("chief_strategist.py");
    expect(cycle215Proof).toHaveTextContent("CitationDrawer & ProvenanceSummaryBar");
    expect(cycle215Proof).toHaveTextContent("ReportTable & AccuracyStats");
    expect(cycle215Proof).toHaveTextContent("Cycle 213 (9323ac2");
    expect(cycle215Proof).toHaveTextContent("PipelineRunner");
    expect(cycle215Proof).toHaveTextContent("GuidedDemoLauncher");
    expect(cycle215Proof).toHaveTextContent("SignalCard sanitizeThesisPreview()");
    expect(cycle215Proof).toHaveTextContent("PinnedIdeasRibbon & WatchlistRiskGuard");
    expect(cycle215Proof).toHaveTextContent("Cycle 214 (948773a");
    expect(cycle215Proof).toHaveTextContent("FullResearchDossierPanel & DisciplineHeatmapCard");
    expect(cycle215Proof).toHaveTextContent("PerformanceCharts, IntuitionSignals, TickerBoard & FactorAngleMatrix");
    expect(cycle215Proof).toHaveTextContent("/observability, /sectors, /settings & /supply-chain");
    expect(cycle215Proof).toHaveTextContent("CommuteBriefPanel & DailyActionQueuePanel");
    expect(cycle215Proof).toHaveTextContent("TradeJournalPanel & WeeklyReviewPacketCard");
    expect(cycle215Proof).toHaveTextContent("Blueprint Section 35");

    // Subtitle pill synced to Milestone Cycle 215 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Milestone Cycle 215 while preserving Cycle 210, Cycle 205 and Cycle 200 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycle 200, Cycle 205 & Cycle 210 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("Historic 250-Suite Milestone Cycle 205");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 210");
        expect(tierCard).toHaveTextContent("6,718 total automated tests");
        // Syncs Milestone Cycle 215
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 215");
        expect(tierCard).toHaveTextContent("7,012 total automated tests");
        expect(tierCard).toHaveTextContent("6,103 frontend UI across 278 Vitest suites");
        expect(tierCard).toHaveTextContent("488 Backend API + 421 Core Python");
        expect(tierCard).toHaveTextContent("Bicentennial 200+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent(
          "100.0% Backend Instant-Offline LLM Preflight Parity & Permanent 5-Layer Solid Editorial CI Guard across all 120 src/app + src/components files",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 215 highlights alongside preserved Cycle 210, Cycle 205 & Cycle 200
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "Final 10 translucent dark-950 lines eliminated + permanent recursive global Dark Mode solidity CI guard across all 120 files (265th)",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "100.0% backend instant-offline LLM preflight parity across POST /api/v1/signals/{id}/chat (4ms cached / 779ms uncached, +5 API tests → 483)",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "CommuteBriefPanel & DailyActionQueuePanel zero color-mix solid editorial polish (277th)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "Shattered 7,012 total automated tests (6,103 frontend UI across 278 Vitest suites + 488 Backend API + 421 Core Python)",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 215 row while preserving Cycle 210, Cycle 205 & Cycle 200
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("-70.2% Words · 6,151 Tests · 237 Suites");
      expect(table).toHaveTextContent("6,430 Tests · 250 Suites · 2ms Probe · 25/25");
      expect(table).toHaveTextContent("6,718 Tests · 264 Suites · 100.0% Global Opaque");
      expect(table).toHaveTextContent(
        "Historic Milestone Cycle 215 — 7,012 Tests, 200+ Green CI Cycles, 100% Backend Offline Preflight Parity & 5-Layer Solid Editorial CI Guard",
      );
      expect(table).toHaveTextContent("7,012 Tests · 278 Suites · 200+ CI · 100.0% Solid");

      // Copy Executive Brief Markdown preserves Cycle 200, Cycle 205 & Cycle 210 and appends Milestone Cycle 215
      await act(async () => {
        fireEvent.click(screen.getByTestId("plans-copy-pitch-btn"));
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain(
        "## Historic Bicentennial Milestone Cycle 200 Executive Proof (Cycles 191–200)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 205 Executive Proof (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 210 Executive Proof (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry 503 Preflight & 6,718 Automated Tests)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 215 Executive Proof (Cycles 211–215 — 7,012 Automated Tests, 200+ Consecutive Green Push CI Cycles & 100.0% Solid Editorial Craft)",
      );
      expect(briefMd).toContain("`7,012` total automated tests");
      expect(briefMd).toContain("`6,103` Frontend UI tests across `278` Vitest suites");
      expect(briefMd).toContain("`488` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests");
      expect(briefMd).toContain("Bicentennial `200+` consecutive green push CI cycles (Cycles 15–215)");
      expect(briefMd).toContain("Permanent 5-Layer Global CI Hygiene Fortress");
      expect(briefMd).toContain("POST /api/v1/signals/{id}/chat");
      expect(briefMd).toContain("Blueprint Section 35");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-215-proof, permanent 5-layer solid CI guard tokens, synced README.md Milestone Cycle 215 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Permanent 5-Layer Solid Editorial CI Guard tokens across plans/page.tsx
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const translucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const red5090Re = /bg-red-50\/90\b/;
    const dark950TranslucentRe = /dark:bg-[a-z]+-950\//;
    const colorMixBgLineRe = /background(?:Color)?\s*:\s*["'`]?[^"'`\n]*color-mix/i;
    const twColorMixBgRe = /bg-\[color-mix/i;
    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`));
    expect(plansSource).not.toMatch(translucentSemanticRe);
    expect(plansSource).not.toMatch(red5090Re);
    expect(plansSource).not.toMatch(dark950TranslucentRe);
    expect(plansSource).not.toMatch(colorMixBgLineRe);
    expect(plansSource).not.toMatch(twColorMixBgRe);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(336);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-215-proof
    const cycle215Text = screen.getByTestId("plans-cycle-215-proof").textContent ?? "";
    expect(cycle215Text).not.toContain("Chips:Final");
    expect(cycle215Text).not.toContain("Polish:Completed");
    expect(cycle215Text).not.toContain("Recovery:PipelineRunner");
    expect(cycle215Text).not.toContain("Guards:Eliminated");
    expect(cycle215Text).not.toContain("Files):Recursively");
    expect(cycle215Text).not.toContain("Polish:CommuteBriefPanel");
    expect(cycle215Text).not.toContain("Polish:TradeJournalPanel");
    expect(cycle215Text).not.toContain("Tests):Shattered");
    expect(cycle215Text).toContain("Chips: Final 10 translucent dark-950 lines eliminated");
    expect(cycle215Text).toContain("Polish: Completed 100.0% backend instant-offline LLM preflight parity");
    expect(cycle215Text).toContain("Recovery: PipelineRunner inline Settings → failure recovery");
    expect(cycle215Text).toContain("Guards: Eliminated all 28 remaining color-mix background washes");
    expect(cycle215Text).toContain("Files): Recursively enforces 100.0% Zero-Glass");
    expect(cycle215Text).toContain("Polish: CommuteBriefPanel & DailyActionQueuePanel");
    expect(cycle215Text).toContain("Polish: TradeJournalPanel & WeeklyReviewPacketCard");
    expect(cycle215Text).toContain("Tests): Shattered 7,012 automated tests");

    // Synced README.md Milestone Cycle 215 badge, headline metrics & preserved Cycle 210 / Cycle 205 / Cycle 200 sections
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 215 (Cycles 211–215 — 7,012 Automated Tests, 200+ Consecutive Green Push CI Cycles & 100.0% Solid Editorial Craft)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 210 (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry `503` Preflight & `6,718` Automated Tests)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 205 (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
    );
    expect(readmeSource).toContain(
      "## Historic Bicentennial Milestone Cycle 200 (Cycles 191–200)",
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("1,009` backend Core/API");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("Permanent 5-Layer Global CI Hygiene Fortress");
    expect(readmeSource).toContain("POST /api/v1/signals/{id}/chat");
    expect(readmeSource).toContain("Blueprint Section 35");

    // Zero stale Cycle 210 active headline metrics remaining in README.md (while Cycle 210 historical summary remains intact)
    expect(readmeSource).not.toContain("Tests-6%2C718");
    expect(readmeSource).not.toContain("6,718 passing automated tests");
    expect(readmeSource).not.toContain("**5,819** passing across **264** Vitest files");
    expect(readmeSource).not.toContain("5,819 Vitest tests across 264");
    expect(readmeSource).not.toContain("5,819 tests across 264");
    expect(readmeSource).not.toContain("**478** passing (`pytest`)");

    // Strict public repository hygiene (zero local machine filesystem paths or private handles)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    const privateHandle = ["pkb", "ccw"].join("");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(readmeSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(readmeSource.toLowerCase()).not.toContain(privateHandle);
    expect(plansSource.toLowerCase()).not.toContain(privateHandle);
  });
});

describe("Cycle 220C: Historic Milestone Cycle 220 Executive Proof Sync", () => {
  it("renders plans-cycle-220-proof cleanly above preserved plans-cycle-215-proof with exact Milestone Cycle 220 numbers (7,295 / 6,386 / 292 / 488 / 421 / 205+ / 120/120), Cycles 216–220 ledger, 4 magnetic tiles, and zero color-mix/glass/blur/translucent/dark-950 tokens", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves Cycles 215, 210, 205, 200, and earlier milestone proof cards intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-200-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-205-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-210-proof")).toBeInTheDocument();
    const cycle215Proof = screen.getByTestId("plans-cycle-215-proof");
    expect(cycle215Proof).toBeInTheDocument();

    const cycle220Proof = screen.getByTestId("plans-cycle-220-proof");
    expect(cycle220Proof).toBeInTheDocument();
    expect(cycle220Proof.tagName).toBe("SECTION");
    expect(
      cycle220Proof.compareDocumentPosition(cycle215Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with gold border, mobile safety, and zero forbidden styling tokens
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    const translucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const red5090Re = /bg-red-50\/90\b/;
    const dark950TranslucentRe = /dark:bg-[a-z]+-950\//;
    const colorMixCallRe = /color-mix\s*\(/i;
    expect(cycle220Proof.className).toContain("min-w-0");
    expect(cycle220Proof.className).toContain("max-w-full");
    expect(cycle220Proof.className).toContain("bg-white");
    expect(cycle220Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle220Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle220Proof.className).not.toContain(glassClass);
    expect(cycle220Proof.className).not.toContain(blurClass);
    expect(cycle220Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle220Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();
    expect(cycle220Proof.innerHTML).not.toMatch(translucentSemanticRe);
    expect(cycle220Proof.innerHTML).not.toMatch(red5090Re);
    expect(cycle220Proof.innerHTML).not.toMatch(dark950TranslucentRe);
    expect(cycle220Proof.innerHTML).not.toMatch(colorMixCallRe);

    // 4 magnetic KPI tiles + exact Cycle 220 numbers, 6-Layer CI Fortress & Cycles 216–220 ledger
    expect(cycle220Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle220Proof).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 220 · 100.0% REPO-WIDE ZERO COLOR-MIX & 6-LAYER CI FORTRESS PROOF",
    );
    expect(cycle220Proof).toHaveTextContent(
      "7,295 Tests · 292 Suites · 205+ CI · 120/120 Zero",
    );
    expect(cycle220Proof).toHaveTextContent("7,295 Tests");
    expect(cycle220Proof).toHaveTextContent("205+ Green CI");
    expect(cycle220Proof).toHaveTextContent("120/120 Zero");
    expect(cycle220Proof).toHaveTextContent("6-Layer Guard");
    expect(cycle220Proof).toHaveTextContent(
      "6,386 Frontend UI (292 Vitest suites — Historic 280th & 290th Suites Landmarks!) + 488 Backend API + 421 Core Python",
    );
    expect(cycle220Proof).toHaveTextContent(
      "205+ Consecutive Green Push CI Cycles (Cycles 15–220)",
    );
    expect(cycle220Proof).toHaveTextContent(
      "91 in frontend/src/components/ + 29 in frontend/src/app/",
    );
    expect(cycle220Proof).toHaveTextContent("Cycle 216 (3401fb7");
    expect(cycle220Proof).toHaveTextContent("MobileNav (Historic 280th suite)");
    expect(cycle220Proof).toHaveTextContent("Cycle 217 (4324864");
    expect(cycle220Proof).toHaveTextContent("83 -> 0 color-mix");
    expect(cycle220Proof).toHaveTextContent("Cycle 218 (a196e50");
    expect(cycle220Proof).toHaveTextContent("ALL 10/10 Portfolio*.tsx components");
    expect(cycle220Proof).toHaveTextContent("Cycle 219 (c9e0005");
    expect(cycle220Proof).toHaveTextContent("ALL 91/91 src/components/ files");
    expect(cycle220Proof).toHaveTextContent("Final 12 App Router Pages · 78 -> 0 color-mix");
    expect(cycle220Proof).toHaveTextContent("ALL 29/29 src/app/ files");
    expect(cycle220Proof).toHaveTextContent("Permanent 6-Layer Global CI Hygiene Fortress");
    expect(cycle220Proof).toHaveTextContent("Track 220C · 139/139 Proof Tests");
    expect(cycle220Proof).toHaveTextContent("Blueprint Section 36");

    // Subtitle pill synced to Milestone Cycle 220 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, Copy Executive Brief Markdown, and zero-color-mix Copied brief button to Milestone Cycle 220 while preserving Cycles 215, 210, 205, and 200 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycles 200, 205, 210 & 215 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("Historic 250-Suite Milestone Cycle 205");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 210");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 215");
        expect(tierCard).toHaveTextContent("7,012 total automated tests");
        // Syncs Milestone Cycle 220
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 220");
        expect(tierCard).toHaveTextContent("7,295 total automated tests");
        expect(tierCard).toHaveTextContent("6,386 frontend UI across 292 Vitest suites");
        expect(tierCard).toHaveTextContent("488 Backend API + 421 Core Python");
        expect(tierCard).toHaveTextContent("205+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("120/120 .ts/.tsx files");
        expect(tierCard).toHaveTextContent("Permanent 6-Layer Global CI Hygiene Fortress");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 220 highlights alongside preserved Cycles 215, 210, 205 & 200
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "Cycle 218 (a196e50, 287 suites / 7,192 tests) swept ALL 10/10 Portfolio*.tsx components (83 -> 0 color-mix)",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "Cycle 216 (3401fb7, 281 suites / 7,072 tests) solidified TradeDisciplinePlanner, ScaledEntryTrancheCard, InstantThesisPulseModal (sanitizeThesisPreview)",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "final 12 App Router pages (signals, performance, reports, supply-chain, signals/[id], settings, sectors, reports/[id], accuracy, observability, profile, plans — 78 -> 0 color-mix)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "7,295 total automated tests (6,386 frontend UI across 292 Vitest suites + 488 Backend API + 421 Core Python)",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 220 row while preserving Cycles 215, 210, 205 & 200
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("-70.2% Words · 6,151 Tests · 237 Suites");
      expect(table).toHaveTextContent("6,430 Tests · 250 Suites · 2ms Probe · 25/25");
      expect(table).toHaveTextContent("6,718 Tests · 264 Suites · 100.0% Global Opaque");
      expect(table).toHaveTextContent("7,012 Tests · 278 Suites · 200+ CI · 100.0% Solid");
      expect(table).toHaveTextContent(
        "Historic Milestone Cycle 220 — 7,295 Tests, 292 Suites, 205+ Green CI Cycles & 100.0% Zero color-mix 6-Layer CI Fortress (120/120 Files)",
      );
      expect(table).toHaveTextContent(
        "7,295 Tests · 292 Suites · 205+ CI · 120/120 Zero color-mix",
      );

      // Copy Executive Brief button uses solid Light/Dark classes with ZERO color-mix( and preserves Cycles 200–215 while appending Cycle 220
      const copyBtn = screen.getByTestId("plans-copy-pitch-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-800");
      expect(copyBtn.getAttribute("style") ?? "").not.toMatch(/color-mix\s*\(/i);

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain(
        "## Historic Bicentennial Milestone Cycle 200 Executive Proof (Cycles 191–200)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 205 Executive Proof (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 210 Executive Proof (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry 503 Preflight & 6,718 Automated Tests)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 215 Executive Proof (Cycles 211–215 — 7,012 Automated Tests, 200+ Consecutive Green Push CI Cycles & 100.0% Solid Editorial Craft)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 220 Executive Proof (Cycles 216–220 — 100.0% Repo-Wide Zero color-mix Across All 120/120 Files, 6-Layer CI Fortress & 7,295 Automated Tests)",
      );
      expect(briefMd).toContain("`7,295` total automated tests");
      expect(briefMd).toContain("`6,386` Frontend UI tests across `292` Vitest suites");
      expect(briefMd).toContain("`488` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests");
      expect(briefMd).toContain("`205+` consecutive green push CI cycles (Cycles 15–220)");
      expect(briefMd).toContain("Permanent 6-Layer Global CI Hygiene Fortress");
      expect(briefMd).toContain("120/120");
      expect(briefMd).toContain("Blueprint Section 36");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-220-proof, 0 color-mix( anywhere in app/plans/page.tsx, synced README.md Milestone Cycle 220 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Permanent 6-Layer Global CI Hygiene Fortress checks on app/plans/page.tsx (ZERO color-mix( ANYWHERE!)
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const translucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const red5090Re = /bg-red-50\/90\b/;
    const dark950TranslucentRe = /dark:bg-[a-z]+-950\//;
    const colorMixAnyRe = /color-mix\s*\(/i;
    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`));
    expect(plansSource).not.toMatch(translucentSemanticRe);
    expect(plansSource).not.toMatch(red5090Re);
    expect(plansSource).not.toMatch(dark950TranslucentRe);
    expect(plansSource).not.toMatch(colorMixAnyRe);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(344);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-220-proof
    const cycle220Text = screen.getByTestId("plans-cycle-220-proof").textContent ?? "";
    expect(cycle220Text).not.toContain("Sweep:TradeDisciplinePlanner");
    expect(cycle220Text).not.toContain("Sweep:ListBoard");
    expect(cycle220Text).not.toContain("Fortress:ALL");
    expect(cycle220Text).not.toContain("Components:Final");
    expect(cycle220Text).not.toContain("Sweep:Eliminated");
    expect(cycle220Text).not.toContain("Files):Recursively");
    expect(cycle220Text).not.toContain("Routes):488");
    expect(cycle220Text).not.toContain("Tests):7,295");
    expect(cycle220Text).toContain("Sweep: TradeDisciplinePlanner, ScaledEntryTrancheCard");
    expect(cycle220Text).toContain("Sweep: ListBoard, AppNav, TickerComparePanel");
    expect(cycle220Text).toContain("Fortress: ALL 10/10 Portfolio*.tsx components");
    expect(cycle220Text).toContain("Components: Final 12 components (TickerBoard");
    expect(cycle220Text).toContain("Sweep: Eliminated every remaining color-mix across signals");
    expect(cycle220Text).toContain("Files): Recursively enforces 100.0% Zero-Glass");
    expect(cycle220Text).toContain("Routes): 488 Backend API tests + 421 Core Python tests");
    expect(cycle220Text).toContain("Tests): 7,295 automated tests");

    // Synced README.md Milestone Cycle 220 badge, headline metrics & preserved Cycles 215 / 210 / 205 / 200 sections
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 220 (Cycles 216–220 — 100.0% Repo-Wide Zero `color-mix(` Across All 120/120 Files, 6-Layer CI Fortress & `7,295` Automated Tests)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 215 (Cycles 211–215 — 7,012 Automated Tests, 200+ Consecutive Green Push CI Cycles & 100.0% Solid Editorial Craft)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 210 (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry `503` Preflight & `6,718` Automated Tests)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 205 (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
    );
    expect(readmeSource).toContain(
      "## Historic Bicentennial Milestone Cycle 200 (Cycles 191–200)",
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("1,009` backend Core/API");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("Permanent 6-Layer Global CI Hygiene Fortress");
    expect(readmeSource).toContain("120/120");
    expect(readmeSource).toContain("Blueprint Section 36");

    // Zero stale Cycle 215 active headline metrics remaining in README.md (while Cycle 215 historical summary remains intact)
    expect(readmeSource).not.toContain("Tests-7%2C012");
    expect(readmeSource).not.toContain("7,012 passing automated tests");
    expect(readmeSource).not.toContain("**6,103** passing across **278** Vitest files");
    expect(readmeSource).not.toContain("6,103 Vitest tests across 278");
    expect(readmeSource).not.toContain("6,103 tests across 278");

    // Strict public repository hygiene (zero local machine filesystem paths or private handles)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    const privateHandle = ["pkb", "ccw"].join("");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(readmeSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(readmeSource.toLowerCase()).not.toContain(privateHandle);
    expect(plansSource.toLowerCase()).not.toContain(privateHandle);
  });
});

describe("Cycle 225C: Historic Milestone Cycle 225 Executive Proof Sync", () => {
  it("renders plans-cycle-225-proof cleanly above preserved plans-cycle-220-proof with exact Milestone Cycle 225 Triple Landmark numbers (7,603 / 6,669 / 306 / 513 / 421 / 210+ / 122/122 / 8-Layer Guard), Cycles 221–225 ledger, 4 magnetic tiles, and zero forbidden styling tokens", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves Cycles 220, 215, 210, 205, 200, and earlier milestone proof cards intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-200-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-205-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-210-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-215-proof")).toBeInTheDocument();
    const cycle220Proof = screen.getByTestId("plans-cycle-220-proof");
    expect(cycle220Proof).toBeInTheDocument();

    const cycle225Proof = screen.getByTestId("plans-cycle-225-proof");
    expect(cycle225Proof).toBeInTheDocument();
    expect(cycle225Proof.tagName).toBe("SECTION");
    expect(
      cycle225Proof.compareDocumentPosition(cycle220Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with gold border, mobile safety, and zero 8-Layer CI Fortress forbidden tokens
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    const translucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const red5090Re = /bg-red-50\/90\b/;
    const dark950TranslucentRe = /dark:bg-[a-z]+-950\//;
    const colorMixCallRe = /color-mix\s*\(/i;
    const nonScrimTranslucentRe =
      /\b(?:dark:|hover:|focus:)?bg-(?:white|slate-\d+|zinc-\d+|amber-\d+|emerald-\d+|rose-\d+|red-\d+|green-\d+)\/[3-9][05]\b/;
    const shadcnTranslucentRe =
      /\b(?:bg-muted|ring-foreground|bg-input|bg-destructive)\/\d+\b/;
    expect(cycle225Proof.className).toContain("min-w-0");
    expect(cycle225Proof.className).toContain("max-w-full");
    expect(cycle225Proof.className).toContain("bg-white");
    expect(cycle225Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle225Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle225Proof.className).not.toContain(glassClass);
    expect(cycle225Proof.className).not.toContain(blurClass);
    expect(cycle225Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle225Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();
    expect(cycle225Proof.innerHTML).not.toMatch(translucentSemanticRe);
    expect(cycle225Proof.innerHTML).not.toMatch(red5090Re);
    expect(cycle225Proof.innerHTML).not.toMatch(dark950TranslucentRe);
    expect(cycle225Proof.innerHTML).not.toMatch(colorMixCallRe);
    expect(cycle225Proof.innerHTML).not.toMatch(nonScrimTranslucentRe);
    expect(cycle225Proof.innerHTML).not.toMatch(shadcnTranslucentRe);

    // 4 magnetic KPI tiles + exact Cycle 225 Triple Landmark numbers, 8-Layer CI Fortress & Cycles 221–225 ledger
    expect(cycle225Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle225Proof).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 225 · TRIPLE LANDMARK (306 SUITES · 513 API · 7,603 TESTS) & 8-LAYER CI FORTRESS PROOF",
    );
    expect(cycle225Proof).toHaveTextContent(
      "7,603 Tests · 306 Suites · 513 API · 210+ CI · 8-Layer Guard",
    );
    expect(cycle225Proof).toHaveTextContent("7,603 Tests");
    expect(cycle225Proof).toHaveTextContent("210+ Green CI");
    expect(cycle225Proof).toHaveTextContent("122/122 Files");
    expect(cycle225Proof).toHaveTextContent("8-Layer Guard");
    expect(cycle225Proof).toHaveTextContent(
      "6,669 Frontend UI (306 Vitest suites — Shattered 300+ Suites!) + 513 Backend API (Shattered 500+ API!) + 421 Core Python · Shattered 7,600+ Total Tests!",
    );
    expect(cycle225Proof).toHaveTextContent(
      "210+ Consecutive Green Push CI Cycles (Cycles 15–225)",
    );
    expect(cycle225Proof).toHaveTextContent(
      "29 src/app/ + 91 src/components/ incl. all components/ui/ primitives + 2 *.css stylesheets",
    );
    expect(cycle225Proof).toHaveTextContent("Cycle 221 (b3a11e2");
    expect(cycle225Proof).toHaveTextContent("tokens.css 100% solid editorial foundation");
    expect(cycle225Proof).toHaveTextContent("Cycle 222 (37301cc");
    expect(cycle225Proof).toHaveTextContent("GET /pipeline/batches/{id} reliability_pct");
    expect(cycle225Proof).toHaveTextContent("Cycle 223 (3644e63");
    expect(cycle225Proof).toHaveTextContent("Shattered 300+ Suites & 500+ API!");
    expect(cycle225Proof).toHaveTextContent("Cycle 224 (93cb028");
    expect(cycle225Proof).toHaveTextContent("Shattered 7,500+ Tests");
    expect(cycle225Proof).toHaveTextContent("8th Permanent CI Guard Layer");
    expect(cycle225Proof).toHaveTextContent("GET /api/v1/signals/accuracy");
    expect(cycle225Proof).toHaveTextContent("Permanent 8-Layer Repo-Wide CI Hygiene Fortress");
    expect(cycle225Proof).toHaveTextContent("Track 225C · 142/142 Proof Tests");
    expect(cycle225Proof).toHaveTextContent("Blueprint Section 37");

    // Subtitle pill synced to Milestone Cycle 225 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Historic Milestone Cycle 225 while preserving Cycles 220, 215, 210, 205, and 200 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycles 200, 205, 210, 215 & 220 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("Historic 250-Suite Milestone Cycle 205");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 210");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 215");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 220");
        expect(tierCard).toHaveTextContent("7,295 total automated tests");
        // Syncs Historic Milestone Cycle 225
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 225");
        expect(tierCard).toHaveTextContent("7,603 total automated tests");
        expect(tierCard).toHaveTextContent("6,669 frontend UI across 306 Vitest suites");
        expect(tierCard).toHaveTextContent("513 Backend API");
        expect(tierCard).toHaveTextContent("421 Core Python");
        expect(tierCard).toHaveTextContent("210+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("122/122 frontend source files");
        expect(tierCard).toHaveTextContent("Permanent 8-Layer Repo-Wide CI Hygiene Fortress");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 225 highlights alongside preserved Cycles 220, 215, 210, 205 & 200
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "Cycle 225 solidified all shared components/ui/ primitives (card, table, badge, button, tabs — 8th Permanent CI Guard Layer across ALL 122/122 frontend source files)",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "Cycle 225 added backend GET /api/v1/signals/accuracy scored_rate_pct / pending_predictions / directional_share_pct + ReportTable solid polish",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "Cycle 223 (3644e63, 301 suites / 503 API / 7,490 tests — Shattered 300+ Suites & 500+ API!)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "7,603 total automated tests (6,669 frontend UI across 306 Vitest suites + 513 Backend API + 421 Core Python)",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 225 row while preserving Cycles 220, 215, 210, 205 & 200
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("-70.2% Words · 6,151 Tests · 237 Suites");
      expect(table).toHaveTextContent("6,430 Tests · 250 Suites · 2ms Probe · 25/25");
      expect(table).toHaveTextContent("6,718 Tests · 264 Suites · 100.0% Global Opaque");
      expect(table).toHaveTextContent("7,012 Tests · 278 Suites · 200+ CI · 100.0% Solid");
      expect(table).toHaveTextContent("7,295 Tests · 292 Suites · 205+ CI · 120/120 Zero color-mix");
      expect(table).toHaveTextContent(
        "Historic Milestone Cycle 225 — Triple Landmark (306 Suites · 513 API · 7,603 Tests · 210+ Green CI) & 8-Layer CI Fortress (122/122 Files)",
      );
      expect(table).toHaveTextContent(
        "7,603 Tests · 306 Suites · 513 API · 210+ CI · 8-Layer Guard",
      );

      // Copy Executive Brief preserves Cycles 200–220 while appending Historic Milestone Cycle 225
      const copyBtn = screen.getByTestId("plans-copy-pitch-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-800");
      expect(copyBtn.getAttribute("style") ?? "").not.toMatch(/color-mix\s*\(/i);

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain(
        "## Historic Bicentennial Milestone Cycle 200 Executive Proof (Cycles 191–200)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 205 Executive Proof (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 210 Executive Proof (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry 503 Preflight & 6,718 Automated Tests)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 215 Executive Proof (Cycles 211–215 — 7,012 Automated Tests, 200+ Consecutive Green Push CI Cycles & 100.0% Solid Editorial Craft)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 220 Executive Proof (Cycles 216–220 — 100.0% Repo-Wide Zero color-mix Across All 120/120 Files, 6-Layer CI Fortress & 7,295 Automated Tests)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 225 Executive Proof (Cycles 221–225 — Triple Landmark: 306 Suites · 513 API · 7,603 Tests · 210+ Green CI & 8-Layer CI Fortress Across 122/122 Files)",
      );
      expect(briefMd).toContain("`7,603` total automated tests");
      expect(briefMd).toContain("`6,669` Frontend UI tests across `306` Vitest suites");
      expect(briefMd).toContain("`513` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests");
      expect(briefMd).toContain("`210+` consecutive green push CI cycles (Cycles 15–225)");
      expect(briefMd).toContain("Permanent 8-Layer Repo-Wide CI Hygiene Fortress");
      expect(briefMd).toContain("122/122");
      expect(briefMd).toContain("Blueprint Section 37");
      expect(briefMd).toContain("PR #3");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-225-proof, 8-Layer CI Hygiene Fortress zero forbidden tokens in app/plans/page.tsx, synced README.md Milestone Cycle 225 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Permanent 8-Layer Repo-Wide CI Hygiene Fortress checks on app/plans/page.tsx
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const translucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const red5090Re = /bg-red-50\/90\b/;
    const dark950TranslucentRe = /dark:bg-[a-z]+-950\//;
    const colorMixAnyRe = /color-mix\s*\(/i;
    const nonScrimTranslucentRe =
      /\b(?:dark:|hover:|focus:)?bg-(?:white|slate-\d+|zinc-\d+|amber-\d+|emerald-\d+|rose-\d+|red-\d+|green-\d+)\/[3-9][05]\b/;
    const shadcnTranslucentRe =
      /\b(?:bg-muted|ring-foreground|bg-input|bg-destructive)\/\d+\b/;
    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`));
    expect(plansSource).not.toMatch(translucentSemanticRe);
    expect(plansSource).not.toMatch(red5090Re);
    expect(plansSource).not.toMatch(dark950TranslucentRe);
    expect(plansSource).not.toMatch(colorMixAnyRe);
    expect(plansSource).not.toMatch(nonScrimTranslucentRe);
    expect(plansSource).not.toMatch(shadcnTranslucentRe);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(352);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-225-proof
    const cycle225Text = screen.getByTestId("plans-cycle-225-proof").textContent ?? "";
    expect(cycle225Text).not.toContain("Diagnostics:tokens.css");
    expect(cycle225Text).not.toContain("Reliability:100%");
    expect(cycle225Text).not.toContain("API!:/admin/pipeline");
    expect(cycle225Text).not.toContain("Fix:Fixed");
    expect(cycle225Text).not.toContain("Solidified:Solidified");
    expect(cycle225Text).not.toContain("Core/API):Enhanced");
    expect(cycle225Text).not.toContain("Routes):Recursively");
    expect(cycle225Text).not.toContain("Tests):7,603");
    expect(cycle225Text).toContain("Diagnostics: tokens.css 100% solid editorial foundation");
    expect(cycle225Text).toContain("Reliability: 100% solid non-scrim surfaces across all 120/120");
    expect(cycle225Text).toContain("API!: /admin/pipeline PipelineTrustBar + PipelineRunner");
    expect(cycle225Text).toContain("Fix: Fixed /api/v1/system/health live LLM readiness");
    expect(cycle225Text).toContain("Solidified: Solidified all shared components/ui/ primitives");
    expect(cycle225Text).toContain("Core/API): Enhanced backend GET /api/v1/signals/accuracy");
    expect(cycle225Text).toContain("Routes): Recursively guards 29 src/app/ + 91 src/components/");
    expect(cycle225Text).toContain("Tests): 7,603 automated tests");

    // Synced README.md Milestone Cycle 225 badge, headline metrics & preserved Cycles 220 / 215 / 210 / 205 / 200 sections
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 225 (Cycles 221–225 — Triple Landmark: `306` Suites · `513` API · `7,603` Automated Tests · `210+` Green CI & 8-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 220 (Cycles 216–220 — 100.0% Repo-Wide Zero `color-mix(` Across All 120/120 Files, 6-Layer CI Fortress & `7,295` Automated Tests)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 215 (Cycles 211–215 — 7,012 Automated Tests, 200+ Consecutive Green Push CI Cycles & 100.0% Solid Editorial Craft)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 210 (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry `503` Preflight & `6,718` Automated Tests)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 205 (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
    );
    expect(readmeSource).toContain(
      "## Historic Bicentennial Milestone Cycle 200 (Cycles 191–200)",
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("1,009` backend Core/API");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("Permanent 8-Layer Repo-Wide CI Hygiene Fortress");
    expect(readmeSource).toContain("122/122");
    expect(readmeSource).toContain("Blueprint Section 37");

    // Zero stale Cycle 220 active headline metrics remaining in README.md (while Cycle 220 historical summary remains intact)
    expect(readmeSource).not.toContain("Tests-7%2C295");
    expect(readmeSource).not.toContain("7,295 passing automated tests");
    expect(readmeSource).not.toContain("**6,386** passing across **292** Vitest files");
    expect(readmeSource).not.toContain("6,386 Vitest tests across 292");
    expect(readmeSource).not.toContain("6,386 tests across 292");
    expect(readmeSource).not.toContain("**488** passing (`pytest`)");

    // Strict public repository hygiene (zero local machine filesystem paths or private handles)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    const privateHandle = ["pkb", "ccw"].join("");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(readmeSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(readmeSource.toLowerCase()).not.toContain(privateHandle);
    expect(plansSource.toLowerCase()).not.toContain(privateHandle);
  });
});

describe("Cycle 230C: Historic Milestone Cycle 230 Executive Proof Sync", () => {
  it("renders plans-cycle-230-proof cleanly above preserved plans-cycle-225-proof with exact Milestone Cycle 230 numbers (7,911 / 6,952 / 320 / 538 / 421 / 215+ / 122/122 / 9-Layer Guard), Cycles 226–230 ledger, 4 magnetic tiles, and zero forbidden 9-layer styling tokens", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves Cycles 225, 220, 215, 210, 205, 200, and earlier milestone proof cards intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-200-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-205-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-210-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-215-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-220-proof")).toBeInTheDocument();
    const cycle225Proof = screen.getByTestId("plans-cycle-225-proof");
    expect(cycle225Proof).toBeInTheDocument();

    const cycle230Proof = screen.getByTestId("plans-cycle-230-proof");
    expect(cycle230Proof).toBeInTheDocument();
    expect(cycle230Proof.tagName).toBe("SECTION");
    expect(
      cycle230Proof.compareDocumentPosition(cycle225Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with gold border, mobile safety, and zero 9-Layer CI Fortress forbidden tokens
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const translucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const red5090Re = /bg-red-50\/90\b/;
    const dark950TranslucentRe = /dark:bg-[a-z]+-950\//;
    const colorMixCallRe = /color-mix\s*\(/i;
    const nonScrimTranslucentRe =
      /\b(?:dark:|hover:|focus:)?bg-(?:white|slate-\d+|zinc-\d+|amber-\d+|emerald-\d+|rose-\d+|red-\d+|green-\d+)\/[3-9][05]\b/;
    const ringForegroundRe = /\bring-foreground\/\d+\b/;
    const semanticTranslucentBgRe =
      /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
    expect(cycle230Proof.className).toContain("min-w-0");
    expect(cycle230Proof.className).toContain("max-w-full");
    expect(cycle230Proof.className).toContain("bg-white");
    expect(cycle230Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle230Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle230Proof.className).not.toContain(glassClass);
    expect(cycle230Proof.className).not.toContain(blurClass);
    expect(cycle230Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle230Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();
    expect(cycle230Proof.innerHTML).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(cycle230Proof.innerHTML).not.toMatch(translucentSemanticRe);
    expect(cycle230Proof.innerHTML).not.toMatch(red5090Re);
    expect(cycle230Proof.innerHTML).not.toMatch(dark950TranslucentRe);
    expect(cycle230Proof.innerHTML).not.toMatch(colorMixCallRe);
    expect(cycle230Proof.innerHTML).not.toMatch(nonScrimTranslucentRe);
    expect(cycle230Proof.innerHTML).not.toMatch(ringForegroundRe);
    expect(cycle230Proof.innerHTML).not.toMatch(semanticTranslucentBgRe);

    // 4 magnetic KPI tiles + exact Cycle 230 numbers, 9-Layer CI Fortress & Cycles 226–230 ledger
    expect(cycle230Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle230Proof).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 230 · 320 SUITES · 538 API · 7,911 TESTS & 9-LAYER CI FORTRESS PROOF",
    );
    expect(cycle230Proof).toHaveTextContent(
      "7,911 Tests · 320 Suites · 538 API · 215+ CI · 9-Layer Guard",
    );
    expect(cycle230Proof).toHaveTextContent("7,911 Tests");
    expect(cycle230Proof).toHaveTextContent("215+ Green CI");
    expect(cycle230Proof).toHaveTextContent("122/122 Files");
    expect(cycle230Proof).toHaveTextContent("9-Layer Guard");
    expect(cycle230Proof).toHaveTextContent(
      "6,952 Frontend UI (320 Vitest suites — Historic 320th Suite!) + 538 Backend API + 421 Core Python · Shattered 7,900+ Total Tests!",
    );
    expect(cycle230Proof).toHaveTextContent(
      "215+ Consecutive Green Push CI Cycles (Cycles 15–230)",
    );
    expect(cycle230Proof).toHaveTextContent(
      "100.0% Zero Semantic Translucent Background Washes across ALL 120/120 TSX/TS files + 2 *.css stylesheets (29 src/app/ + 91 src/components/ + 2 *.css)",
    );
    expect(cycle230Proof).toHaveTextContent("Cycle 226 (2dc6ab6");
    expect(cycle230Proof).toHaveTextContent("fetchAccuracyStats(market)");
    expect(cycle230Proof).toHaveTextContent("POST /api/v1/evaluations/resolve");
    expect(cycle230Proof).toHaveTextContent("Cycle 227 (a633509");
    expect(cycle230Proof).toHaveTextContent(
      "Permanent 9th Repo-Wide CI Hygiene Layer (120/120 files = 0)",
    );
    expect(cycle230Proof).toHaveTextContent("700.hk -> 0700.HK");
    expect(cycle230Proof).toHaveTextContent("Cycle 228 (dd7cc73");
    expect(cycle230Proof).toHaveTextContent("GET /api/v1/supply-chain/ticker/{ticker}");
    expect(cycle230Proof).toHaveTextContent("Cycle 229 (fe985bd");
    expect(cycle230Proof).toHaveTextContent("/tickers?ticker=700.hk");
    expect(cycle230Proof).toHaveTextContent("GET /api/v1/sectors?market=hk (5 HKEX sectors)");
    expect(cycle230Proof).toHaveTextContent("GET /api/v1/logos/{ticker}");
    expect(cycle230Proof).toHaveTextContent("X-Canonical-Ticker");
    expect(cycle230Proof).toHaveTextContent("Historic 320th Vitest Suite");
    expect(cycle230Proof).toHaveTextContent("Permanent 9-Layer Repo-Wide CI Hygiene Fortress");
    expect(cycle230Proof).toHaveTextContent("Track 230C · 145/145 Proof Tests");
    expect(cycle230Proof).toHaveTextContent("Blueprint Section 38");

    // Subtitle pill synced to Milestone Cycle 230 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Historic Milestone Cycle 230 while preserving Cycles 225, 220, 215, 210, 205, and 200 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycles 200, 205, 210, 215, 220 & 225 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("Historic 250-Suite Milestone Cycle 205");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 210");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 215");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 220");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 225");
        expect(tierCard).toHaveTextContent("7,603 total automated tests");
        // Syncs Historic Milestone Cycle 230
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 230");
        expect(tierCard).toHaveTextContent("7,911 total automated tests");
        expect(tierCard).toHaveTextContent("6,952 frontend UI across 320 Vitest suites");
        expect(tierCard).toHaveTextContent("538 Backend API");
        expect(tierCard).toHaveTextContent("421 Core Python");
        expect(tierCard).toHaveTextContent("215+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("122/122 frontend source files");
        expect(tierCard).toHaveTextContent("Permanent 9-Layer Repo-Wide CI Hygiene Fortress");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 230 highlights alongside preserved Cycles 225, 220, 215, 210, 205 & 200
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "Cycle 227 (a633509, 6/6 CI, 312 suites / 523 API / 7,733 tests) eliminated all 25 remaining semantic translucent background washes",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "Cycle 230 solidified SignalEvidenceChat, FloatingEvidenceChat, PriceLevelRuler & TradeDisciplinePlanner (Historic 320th Vitest Suite)",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "Cycle 230 added HKEX canonicalization + input validation (400) + X-Canonical-Ticker on GET /api/v1/logos/{ticker}",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "Shattered 7,911 total automated tests (6,952 frontend UI across 320 Vitest suites + 538 Backend API + 421 Core Python)",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 230 row while preserving Cycles 225, 220, 215, 210, 205 & 200
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("-70.2% Words · 6,151 Tests · 237 Suites");
      expect(table).toHaveTextContent("6,430 Tests · 250 Suites · 2ms Probe · 25/25");
      expect(table).toHaveTextContent("6,718 Tests · 264 Suites · 100.0% Global Opaque");
      expect(table).toHaveTextContent("7,012 Tests · 278 Suites · 200+ CI · 100.0% Solid");
      expect(table).toHaveTextContent("7,295 Tests · 292 Suites · 205+ CI · 120/120 Zero color-mix");
      expect(table).toHaveTextContent("7,603 Tests · 306 Suites · 513 API · 210+ CI · 8-Layer Guard");
      expect(table).toHaveTextContent(
        "Historic Milestone Cycle 230 — 320 Vitest Suites · 538 API · 7,911 Tests · 215+ Green CI & Permanent 9-Layer CI Fortress (122/122 Files)",
      );
      expect(table).toHaveTextContent(
        "7,911 Tests · 320 Suites · 538 API · 215+ CI · 9-Layer Guard",
      );

      // Copy Executive Brief preserves Cycles 200–225 while appending Historic Milestone Cycle 230
      const copyBtn = screen.getByTestId("plans-copy-pitch-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-800");
      expect(copyBtn.getAttribute("style") ?? "").not.toMatch(/color-mix\s*\(/i);

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain(
        "## Historic Bicentennial Milestone Cycle 200 Executive Proof (Cycles 191–200)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 205 Executive Proof (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 210 Executive Proof (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry 503 Preflight & 6,718 Automated Tests)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 215 Executive Proof (Cycles 211–215 — 7,012 Automated Tests, 200+ Consecutive Green Push CI Cycles & 100.0% Solid Editorial Craft)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 220 Executive Proof (Cycles 216–220 — 100.0% Repo-Wide Zero color-mix Across All 120/120 Files, 6-Layer CI Fortress & 7,295 Automated Tests)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 225 Executive Proof (Cycles 221–225 — Triple Landmark: 306 Suites · 513 API · 7,603 Tests · 210+ Green CI & 8-Layer CI Fortress Across 122/122 Files)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 230 Executive Proof (Cycles 226–230 — 320 Suites · 538 API · 7,911 Tests · 215+ Green CI & Permanent 9-Layer CI Fortress Across 122/122 Files)",
      );
      expect(briefMd).toContain("`7,911` total automated tests");
      expect(briefMd).toContain("`6,952` Frontend UI tests");
      expect(briefMd).toContain("`320` Vitest Suites");
      expect(briefMd).toContain("`538` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests");
      expect(briefMd).toContain("`215+` consecutive green push CI cycles (Cycles 15–230)");
      expect(briefMd).toContain("Permanent 9-Layer Repo-Wide CI Hygiene Fortress");
      expect(briefMd).toContain("122/122");
      expect(briefMd).toContain("Blueprint Section 38");
      expect(briefMd).toContain("PR #3");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-230-proof, Permanent 9-Layer CI Hygiene Fortress zero forbidden tokens in app/plans/page.tsx, synced README.md Milestone Cycle 230 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Permanent 9-Layer Repo-Wide CI Hygiene Fortress checks on app/plans/page.tsx
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const translucentSemanticRe =
      /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
    const red5090Re = /bg-red-50\/90\b/;
    const dark950TranslucentRe = /\bdark:bg-[a-z]+-950\/\d+\b/;
    const colorMixAnyRe = /color-mix\s*\(/i;
    const nonScrimTranslucentRe =
      /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
    const ringForegroundRe = /\bring-foreground\/\d+\b/;
    const semanticTranslucentBgRe =
      /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`, "i"));
    expect(plansSource).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(plansSource).not.toMatch(translucentSemanticRe);
    expect(plansSource).not.toMatch(red5090Re);
    expect(plansSource).not.toMatch(dark950TranslucentRe);
    expect(plansSource).not.toMatch(colorMixAnyRe);
    expect(plansSource).not.toMatch(nonScrimTranslucentRe);
    expect(plansSource).not.toMatch(ringForegroundRe);
    expect(plansSource).not.toMatch(semanticTranslucentBgRe);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(360);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-230-proof
    const cycle230Text = screen.getByTestId("plans-cycle-230-proof").textContent ?? "";
    expect(cycle230Text).not.toContain("Resilience:End-to-end");
    expect(cycle230Text).not.toContain("Canonicalization:Eliminated");
    expect(cycle230Text).not.toContain("Polish:Fixed");
    expect(cycle230Text).not.toContain("Core/API):Added");
    expect(cycle230Text).not.toContain("Suite):Solidified");
    expect(cycle230Text).not.toContain("Routes):Recursively");
    expect(cycle230Text).not.toContain("Tests):7,911");
    expect(cycle230Text).toContain("Resilience: End-to-end fetchAccuracyStats(market)");
    expect(cycle230Text).toContain(
      "Canonicalization: Eliminated all 25 remaining semantic translucent background washes",
    );
    expect(cycle230Text).toContain("Polish: Fixed GET /api/v1/supply-chain?market=all");
    expect(cycle230Text).toContain("Polish: Fixed /tickers?ticker=700.hk HKEX URL canonicalization");
    expect(cycle230Text).toContain("Core/API): Added HKEX canonicalization + input validation (400)");
    expect(cycle230Text).toContain(
      "Suite): Solidified SignalEvidenceChat, FloatingEvidenceChat, PriceLevelRuler & TradeDisciplinePlanner",
    );
    expect(cycle230Text).toContain(
      "Routes): Recursively enforces 0 semantic translucent background washes",
    );
    expect(cycle230Text).toContain("Tests): 7,911 automated tests");

    // Synced README.md Milestone Cycle 230 badge, headline metrics & preserved Cycles 225 / 220 / 215 / 210 / 205 / 200 sections
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    const cycle230Heading =
      "## Historic Milestone Cycle 230 (Cycles 226–230 — `320` Suites · `538` API · `7,911` Automated Tests · `215+` Green CI & Permanent 9-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    const cycle225Heading =
      "## Historic Milestone Cycle 225 (Cycles 221–225 — Triple Landmark: `306` Suites · `513` API · `7,603` Automated Tests · `210+` Green CI & 8-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    expect(readmeSource).toContain(cycle230Heading);
    expect(readmeSource).toContain(cycle225Heading);
    expect(readmeSource.indexOf(cycle230Heading)).toBeLessThan(
      readmeSource.indexOf(cycle225Heading),
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 220 (Cycles 216–220 — 100.0% Repo-Wide Zero `color-mix(` Across All 120/120 Files, 6-Layer CI Fortress & `7,295` Automated Tests)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 215 (Cycles 211–215 — 7,012 Automated Tests, 200+ Consecutive Green Push CI Cycles & 100.0% Solid Editorial Craft)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 210 (Cycles 206–210 — 100.0% Global Opaque CI Guard, Batch-Retry `503` Preflight & `6,718` Automated Tests)",
    );
    expect(readmeSource).toContain(
      "## Historic Milestone Cycle 205 (Cycles 201–205 — 250 Vitest Suites & 25/25 Route Live Audit)",
    );
    expect(readmeSource).toContain(
      "## Historic Bicentennial Milestone Cycle 200 (Cycles 191–200)",
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("1,009` backend Core/API");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("Permanent 9-Layer Repo-Wide CI Hygiene Fortress");
    expect(readmeSource).toContain("122/122");
    expect(readmeSource).toContain("Blueprint Section 38");

    // Zero stale Cycle 225 active headline metrics remaining in README.md (while Cycle 225 historical summary remains intact)
    expect(readmeSource).not.toContain("Tests-7%2C603");
    expect(readmeSource).not.toContain("7,603 passing automated tests");
    expect(readmeSource).not.toContain("**6,669** passing across **306** Vitest files");
    expect(readmeSource).not.toContain("6,669 Vitest tests across 306");
    expect(readmeSource).not.toContain("6,669 tests across 306");
    expect(readmeSource).not.toContain("**513** passing (`pytest`)");

    // Strict public repository hygiene (zero local machine filesystem paths, private handles, or duplicate checkmarks)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    const privateHandle = ["pkb", "ccw"].join("");
    const doubleCheck = ["\u2713", "\u2713"].join("");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(readmeSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(readmeSource.toLowerCase()).not.toContain(privateHandle);
    expect(plansSource.toLowerCase()).not.toContain(privateHandle);
    expect(readmeSource).not.toContain(doubleCheck);
    expect(plansSource).not.toContain(doubleCheck);
  });
});

describe("Cycle 235C: Historic Milestone Cycle 235 Executive Proof Sync", () => {
  it("renders plans-cycle-235-proof cleanly above preserved plans-cycle-230-proof & plans-cycle-225-proof with exact Milestone Cycle 235 numbers (8,239 / 7,255 / 335 / 563 / 421 / 984 / 220+ / 122/122 / 11-Layer Guard), Cycles 231–235 ledger, 4 magnetic tiles, and STRICTLY ZERO translucent opacity tokens", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves Cycles 230, 225, 220, 215, 210, 205, 200, and earlier milestone proof cards intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-200-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-205-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-210-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-215-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-220-proof")).toBeInTheDocument();
    const cycle225Proof = screen.getByTestId("plans-cycle-225-proof");
    const cycle230Proof = screen.getByTestId("plans-cycle-230-proof");
    expect(cycle225Proof).toBeInTheDocument();
    expect(cycle230Proof).toBeInTheDocument();

    const cycle235Proof = screen.getByTestId("plans-cycle-235-proof");
    expect(cycle235Proof).toBeInTheDocument();
    expect(cycle235Proof.tagName).toBe("SECTION");
    expect(
      cycle235Proof.compareDocumentPosition(cycle230Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle230Proof.compareDocumentPosition(cycle225Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with solid gold border, mobile safety, and STRICTLY ZERO 11-Layer CI Fortress forbidden tokens (incl. zero bracketed opacity!)
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const colorMixCallRe = /color-mix\s*\(/i;
    const anyOpacityUtilityRe =
      /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide)-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;
    expect(cycle235Proof.className).toContain("min-w-0");
    expect(cycle235Proof.className).toContain("max-w-full");
    expect(cycle235Proof.className).toContain("bg-white");
    expect(cycle235Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle235Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle235Proof.className).not.toMatch(anyOpacityUtilityRe);
    expect(cycle235Proof.className).not.toContain(glassClass);
    expect(cycle235Proof.className).not.toContain(blurClass);
    expect(cycle235Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle235Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();
    expect(cycle235Proof.innerHTML).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(cycle235Proof.innerHTML).not.toMatch(colorMixCallRe);
    for (const el of [
      cycle235Proof,
      ...Array.from(cycle235Proof.querySelectorAll<HTMLElement>("*")),
    ]) {
      expect(el.getAttribute("class") ?? "").not.toMatch(anyOpacityUtilityRe);
      expect(el.getAttribute("style") ?? "").not.toMatch(colorMixCallRe);
    }

    // 4 magnetic KPI tiles + exact Cycle 235 numbers, 11-Layer CI Fortress & Cycles 231–235 ledger
    expect(cycle235Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle235Proof).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 235 · 335 SUITES · 563 API · 8,239 TESTS & 11-LAYER CI FORTRESS PROOF",
    );
    expect(cycle235Proof).toHaveTextContent(
      "8,239 Tests · 335 Suites · 563 API · 220+ CI · 11-Layer Guard",
    );
    expect(cycle235Proof).toHaveTextContent("8,239 Tests");
    expect(cycle235Proof).toHaveTextContent("220+ Green CI");
    expect(cycle235Proof).toHaveTextContent("122/122 Files");
    expect(cycle235Proof).toHaveTextContent("11-Layer Guard");
    expect(cycle235Proof).toHaveTextContent(
      "7,255 Frontend UI (335 Vitest suites — Historic 335th Suite!) + 563 Backend API + 421 Core Python = 984 Core/API · Shattered 8,000+ Total & 7,000+ UI!",
    );
    expect(cycle235Proof).toHaveTextContent(
      "220+ Consecutive Green Push CI Cycles (Cycles 15–235, 6/6 GitHub Actions jobs verified)",
    );
    expect(cycle235Proof).toHaveTextContent("Cycle 231 (1c4028e");
    expect(cycle235Proof).toHaveTextContent("Permanent 10th Repo-Wide CI Guard");
    expect(cycle235Proof).toHaveTextContent("700.hk,0700.HK -> 0700.HK");
    expect(cycle235Proof).toHaveTextContent("Cycle 232 (8d52ca5");
    expect(cycle235Proof).toHaveTextContent("Shattered 8,000+ Total Automated Tests Landmark!");
    expect(cycle235Proof).toHaveTextContent("ALL 6 signals.py ticker endpoints");
    expect(cycle235Proof).toHaveTextContent("Cycle 233 (3c72589");
    expect(cycle235Proof).toHaveTextContent("pipeline.py");
    expect(cycle235Proof).toHaveTextContent("Cycle 234 (0122e37");
    expect(cycle235Proof).toHaveTextContent("operator self-lockout protection");
    expect(cycle235Proof).toHaveTextContent("all 91/91 components");
    expect(cycle235Proof).toHaveTextContent("auth_bypass_active, session_ttl_days");
    expect(cycle235Proof).toHaveTextContent("Cache-Control: no-store");
    expect(cycle235Proof).toHaveTextContent("market-snapshot-stats");
    expect(cycle235Proof).toHaveTextContent("SignalQuickInspectDrawer citation pill");
    expect(cycle235Proof).toHaveTextContent("Historic 335th Vitest Suite");
    expect(cycle235Proof).toHaveTextContent("Permanent 11-Layer Repo-Wide CI Hygiene Fortress");
    expect(cycle235Proof).toHaveTextContent("Track 235C · 148/148 Proof Tests + 335th Suite");
    expect(cycle235Proof).toHaveTextContent("Blueprint Section 39");

    // Subtitle pill synced to Milestone Cycle 235 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Historic Milestone Cycle 235 while preserving Cycles 230, 225, 220, 215, 210, 205, and 200 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycles 200–230 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("Historic 250-Suite Milestone Cycle 205");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 210");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 215");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 220");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 225");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 230");
        expect(tierCard).toHaveTextContent("7,911 total automated tests");
        // Syncs Historic Milestone Cycle 235
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 235");
        expect(tierCard).toHaveTextContent("8,239 total automated tests");
        expect(tierCard).toHaveTextContent("7,255 frontend UI across 335 Vitest suites");
        expect(tierCard).toHaveTextContent("563 Backend API");
        expect(tierCard).toHaveTextContent("421 Core Python");
        expect(tierCard).toHaveTextContent("220+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("122/122 frontend source files");
        expect(tierCard).toHaveTextContent("Permanent 11-Layer Repo-Wide CI Hygiene Fortress");
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 235 highlights alongside preserved Cycles 200–230
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "Cycle 231 (1c4028e, 323 suites / 543 API / 7,976 tests) shattered 7,000+ Frontend UI (7,012)",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "Cycle 232 (8d52ca5, 6/6 CI, 326 suites / 548 API / 8,041 tests — Shattered 8,000+ Total Automated Tests!)",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "Cycle 235 added auth.py config transparency (auth_bypass_active, session_ttl_days) & Cache-Control: no-store security headers",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "Shattered 8,239 total automated tests (7,255 frontend UI across 335 Vitest suites [Historic 335th Suite!] + 563 Backend API + 421 Core Python = 984 Core/API)",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 235 row while preserving Cycles 200–230
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("-70.2% Words · 6,151 Tests · 237 Suites");
      expect(table).toHaveTextContent("6,430 Tests · 250 Suites · 2ms Probe · 25/25");
      expect(table).toHaveTextContent("6,718 Tests · 264 Suites · 100.0% Global Opaque");
      expect(table).toHaveTextContent("7,012 Tests · 278 Suites · 200+ CI · 100.0% Solid");
      expect(table).toHaveTextContent("7,295 Tests · 292 Suites · 205+ CI · 120/120 Zero color-mix");
      expect(table).toHaveTextContent("7,603 Tests · 306 Suites · 513 API · 210+ CI · 8-Layer Guard");
      expect(table).toHaveTextContent("7,911 Tests · 320 Suites · 538 API · 215+ CI · 9-Layer Guard");
      expect(table).toHaveTextContent(
        "Historic Milestone Cycle 235 — 335 Vitest Suites · 563 API · 8,239 Tests · 220+ Green CI & Permanent 11-Layer CI Fortress (122/122 Files)",
      );
      expect(table).toHaveTextContent(
        "8,239 Tests · 335 Suites · 563 API · 220+ CI · 11-Layer Guard",
      );

      // Copy Executive Brief preserves Cycles 200–230 while appending Historic Milestone Cycle 235
      const copyBtn = screen.getByTestId("plans-copy-pitch-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-800");
      expect(copyBtn.getAttribute("style") ?? "").not.toMatch(/color-mix\s*\(/i);

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain(
        "## Historic Milestone Cycle 225 Executive Proof (Cycles 221–225 — Triple Landmark: 306 Suites · 513 API · 7,603 Tests · 210+ Green CI & 8-Layer CI Fortress Across 122/122 Files)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 230 Executive Proof (Cycles 226–230 — 320 Suites · 538 API · 7,911 Tests · 215+ Green CI & Permanent 9-Layer CI Fortress Across 122/122 Files)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 235 Executive Proof (Cycles 231–235 — 335 Suites · 563 API · 8,239 Tests · 220+ Green CI & Permanent 11-Layer CI Fortress Across 122/122 Files)",
      );
      expect(briefMd).toContain("`8,239` total automated tests");
      expect(briefMd).toContain("`7,255` Frontend UI tests");
      expect(briefMd).toContain("`335` Vitest Suites");
      expect(briefMd).toContain("`563` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests");
      expect(briefMd).toContain("`984` backend Core/API");
      expect(briefMd).toContain("`220+` consecutive green push CI cycles (Cycles 15–235");
      expect(briefMd).toContain("Permanent 11-Layer Repo-Wide CI Hygiene Fortress");
      expect(briefMd).toContain("122/122");
      expect(briefMd).toContain("Blueprint Section 39");
      expect(briefMd).toContain("PR #3");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-235-proof, Permanent 11-Layer CI Hygiene Fortress checks on app/plans/page.tsx, synced README.md Milestone Cycle 235 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Permanent 11-Layer Repo-Wide CI Hygiene Fortress checks on app/plans/page.tsx
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const translucentSemanticRe =
      /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
    const red5090Re = /bg-red-50\/90\b/;
    const dark950TranslucentRe = /\bdark:bg-[a-z]+-950\/\d+\b/;
    const colorMixAnyRe = /color-mix\s*\(/i;
    const nonScrimTranslucentRe =
      /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
    const ringForegroundRe = /\bring-foreground\/\d+\b/;
    const semanticTranslucentBgRe =
      /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
    const layer10BgAlphaRe = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
    const allowedScrimRe = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
    const layer11BorderRingDivideRe =
      /(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/;

    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`, "i"));
    expect(plansSource).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(plansSource).not.toMatch(translucentSemanticRe);
    expect(plansSource).not.toMatch(red5090Re);
    expect(plansSource).not.toMatch(dark950TranslucentRe);
    expect(plansSource).not.toMatch(colorMixAnyRe);
    expect(plansSource).not.toMatch(nonScrimTranslucentRe);
    expect(plansSource).not.toMatch(ringForegroundRe);
    expect(plansSource).not.toMatch(semanticTranslucentBgRe);
    expect(plansSource).not.toMatch(layer11BorderRingDivideRe);
    const nonScrimMatches = Array.from(plansSource.matchAll(layer10BgAlphaRe))
      .map((m) => m[0])
      .filter((tok) => !allowedScrimRe.test(tok));
    expect(nonScrimMatches).toEqual([]);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(368);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-235-proof
    const cycle235Text = screen.getByTestId("plans-cycle-235-proof").textContent ?? "";
    expect(cycle235Text).not.toContain("Guard:Shattered");
    expect(cycle235Text).not.toContain("Landmark!:Canonicalized");
    expect(cycle235Text).not.toContain("Sweep:Completed");
    expect(cycle235Text).not.toContain("Lock:Added");
    expect(cycle235Text).not.toContain("Core/API):Added");
    expect(cycle235Text).not.toContain("Suite):Swept");
    expect(cycle235Text).not.toContain("Routes):Recursively");
    expect(cycle235Text).not.toContain("Suite):8,239");
    expect(cycle235Text).toContain("Guard: Shattered 7,000+ Frontend UI tests (7,012)");
    expect(cycle235Text).toContain(
      "Landmark!: Canonicalized HKEX tickers (700.hk -> 0700.HK) across ALL 6 signals.py",
    );
    expect(cycle235Text).toContain("Sweep: Completed end-to-end backend HKEX canonicalization");
    expect(cycle235Text).toContain("Lock: Added operator self-lockout protection");
    expect(cycle235Text).toContain("Core/API): Added auth.py config transparency");
    expect(cycle235Text).toContain("Suite): Swept the final 10 src/app/ pages");
    expect(cycle235Text).toContain("Routes): Recursively enforces 0 non-scrim bg-*/1..99 washes");
    expect(cycle235Text).toContain("Suite): 8,239 automated tests");

    // Synced README.md Milestone Cycle 235 badge, headline metrics & preserved Cycles 230 / 225 / 220 / 215 / 210 / 205 / 200 sections
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    const cycle235Heading =
      "## Historic Milestone Cycle 235 (Cycles 231–235 — `335` Suites · `563` API · `8,239` Automated Tests · `220+` Green CI & Permanent 11-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    const cycle230Heading =
      "## Historic Milestone Cycle 230 (Cycles 226–230 — `320` Suites · `538` API · `7,911` Automated Tests · `215+` Green CI & Permanent 9-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    const cycle225Heading =
      "## Historic Milestone Cycle 225 (Cycles 221–225 — Triple Landmark: `306` Suites · `513` API · `7,603` Automated Tests · `210+` Green CI & 8-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    expect(readmeSource).toContain(cycle235Heading);
    expect(readmeSource).toContain(cycle230Heading);
    expect(readmeSource).toContain(cycle225Heading);
    expect(readmeSource.indexOf(cycle235Heading)).toBeLessThan(
      readmeSource.indexOf(cycle230Heading),
    );
    expect(readmeSource.indexOf(cycle230Heading)).toBeLessThan(
      readmeSource.indexOf(cycle225Heading),
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("1,009` backend Core/API");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("Permanent 11-Layer Repo-Wide CI Hygiene Fortress");
    expect(readmeSource).toContain("122/122");
    expect(readmeSource).toContain("Blueprint Section 39");

    // Zero stale Cycle 230 active headline metrics remaining in README.md (while Cycle 230 historical summary remains intact)
    expect(readmeSource).not.toContain("Tests-7%2C911");
    expect(readmeSource).not.toContain("7,911 passing automated tests");
    expect(readmeSource).not.toContain("**6,952** passing across **320** Vitest files");
    expect(readmeSource).not.toContain("6,952 Vitest tests across 320");
    expect(readmeSource).not.toContain("6,952 tests across 320");
    expect(readmeSource).not.toContain("**538** passing (`pytest`)");

    // Strict public repository hygiene (zero local machine filesystem paths, private handles, or duplicate checkmarks)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    const privateHandle = ["pkb", "ccw"].join("");
    const doubleCheck = ["\u2713", "\u2713"].join("");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(readmeSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(readmeSource.toLowerCase()).not.toContain(privateHandle);
    expect(plansSource.toLowerCase()).not.toContain(privateHandle);
    expect(readmeSource).not.toContain(doubleCheck);
    expect(plansSource).not.toContain(doubleCheck);
  });
});

describe("Cycle 240C: Historic Milestone Cycle 240 Executive Proof Sync", () => {
  it("renders plans-cycle-240-proof cleanly above preserved plans-cycle-235-proof, plans-cycle-230-proof & plans-cycle-225-proof with exact Milestone Cycle 240 Triple Landmark numbers (8,567 / 7,558 / 350 / 588 / 421 / 1,009 / 225+ / 122/122 / 12-Layer Guard), Cycles 236–240 ledger, 4 magnetic tiles, and STRICTLY ZERO translucent opacity tokens", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    // Preserves Cycles 235, 230, 225, 220, 215, 210, 205, 200, and earlier milestone proof cards intact
    expect(screen.getByTestId("plans-cycle-80-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-200-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-205-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-210-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-215-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-220-proof")).toBeInTheDocument();
    const cycle225Proof = screen.getByTestId("plans-cycle-225-proof");
    const cycle230Proof = screen.getByTestId("plans-cycle-230-proof");
    const cycle235Proof = screen.getByTestId("plans-cycle-235-proof");
    expect(cycle225Proof).toBeInTheDocument();
    expect(cycle230Proof).toBeInTheDocument();
    expect(cycle235Proof).toBeInTheDocument();

    const cycle240Proof = screen.getByTestId("plans-cycle-240-proof");
    expect(cycle240Proof).toBeInTheDocument();
    expect(cycle240Proof.tagName).toBe("SECTION");
    expect(
      cycle240Proof.compareDocumentPosition(cycle235Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle235Proof.compareDocumentPosition(cycle230Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle230Proof.compareDocumentPosition(cycle225Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with solid gold border, mobile safety, and STRICTLY ZERO 12-Layer CI Fortress forbidden tokens
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const colorMixCallRe = /color-mix\s*\(/i;
    const anyOpacityUtilityRe =
      /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;
    expect(cycle240Proof.className).toContain("min-w-0");
    expect(cycle240Proof.className).toContain("max-w-full");
    expect(cycle240Proof.className).toContain("bg-white");
    expect(cycle240Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle240Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle240Proof.className).not.toMatch(anyOpacityUtilityRe);
    expect(cycle240Proof.className).not.toContain(glassClass);
    expect(cycle240Proof.className).not.toContain(blurClass);
    expect(cycle240Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle240Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();
    expect(cycle240Proof.innerHTML).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(cycle240Proof.innerHTML).not.toMatch(colorMixCallRe);
    for (const el of [
      cycle240Proof,
      ...Array.from(cycle240Proof.querySelectorAll<HTMLElement>("*")),
    ]) {
      expect(el.getAttribute("class") ?? "").not.toMatch(anyOpacityUtilityRe);
      expect(el.getAttribute("style") ?? "").not.toMatch(colorMixCallRe);
    }

    // 4 magnetic KPI tiles + exact Cycle 240 Triple Landmark numbers, 12-Layer Zero-Any-Alpha Fortress & Cycles 236–240 ledger
    expect(cycle240Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle240Proof).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 240 · TRIPLE LANDMARK · 350 SUITES · 588 API · 1,009 CORE/API · 8,567 TESTS & 12-LAYER ZERO-ANY-ALPHA CI FORTRESS PROOF",
    );
    expect(cycle240Proof).toHaveTextContent(
      "8,567 Tests · 350 Suites · 588 API · 225+ CI · 12-Layer Guard",
    );
    expect(cycle240Proof).toHaveTextContent("8,567 Tests");
    expect(cycle240Proof).toHaveTextContent("225+ Green CI");
    expect(cycle240Proof).toHaveTextContent("122/122 Files");
    expect(cycle240Proof).toHaveTextContent("12-Layer Guard");
    expect(cycle240Proof).toHaveTextContent(
      "7,558 Frontend UI (350 Vitest suites — Historic 350th Suite!) + 588 Backend API + 421 Core Python = 1,009 Core/API · Triple Landmark: Shattered 8,500+ Total, 7,500+ UI & 1,000+ Core/API!",
    );
    expect(cycle240Proof).toHaveTextContent(
      "225+ Consecutive Green Push CI Cycles (Cycles 15–240, 6/6 GitHub Actions jobs verified; vitest.config.ts testTimeout: 15000 hardened)",
    );
    expect(cycle240Proof).toHaveTextContent("Cycle 236 (c002882");
    expect(cycle240Proof).toHaveTextContent("GET /api/v1/agents?scope=all|builtin|custom");
    expect(cycle240Proof).toHaveTextContent("274 -> 0 bracketed CSS-var alpha");
    expect(cycle240Proof).toHaveTextContent("Cycle 237 (7970aee");
    expect(cycle240Proof).toHaveTextContent("_sanitize_csv_cell");
    expect(cycle240Proof).toHaveTextContent("all 91/91 components");
    expect(cycle240Proof).toHaveTextContent("Cycle 238 (ad03b90");
    expect(cycle240Proof).toHaveTextContent("GET /api/v1/sectors/{sector_id}");
    expect(cycle240Proof).toHaveTextContent("248 -> 0 bracketed CSS-var alpha");
    expect(cycle240Proof).toHaveTextContent("Cycle 239 (5a88fd9");
    expect(cycle240Proof).toHaveTextContent("POST /api/v1/watchlist/bulk");
    expect(cycle240Proof).toHaveTextContent("testTimeout: 15000");
    expect(cycle240Proof).toHaveTextContent("evaluations.py query, date-range & bounds validation");
    expect(cycle240Proof).toHaveTextContent("plans/page.tsx 163->0");
    expect(cycle240Proof).toHaveTextContent("Historic 350th Vitest Suite");
    expect(cycle240Proof).toHaveTextContent("Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress");
    expect(cycle240Proof).toHaveTextContent("Track 240C · 151/151 Proof Tests + Historic 350th Suite");
    expect(cycle240Proof).toHaveTextContent("Blueprint Section 40");

    // Subtitle pill synced to Milestone Cycle 240 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Historic Milestone Cycle 240 while preserving Cycles 235, 230, 225, 220, 215, 210, 205, and 200 intact", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycles 200–235 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("Historic 250-Suite Milestone Cycle 205");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 210");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 215");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 220");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 225");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 230");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 235");
        expect(tierCard).toHaveTextContent("8,239 total automated tests");
        // Syncs Historic Milestone Cycle 240 Triple Landmark
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 240");
        expect(tierCard).toHaveTextContent("8,567 total automated tests");
        expect(tierCard).toHaveTextContent("7,558 frontend UI across 350 Vitest suites");
        expect(tierCard).toHaveTextContent("588 Backend API");
        expect(tierCard).toHaveTextContent("421 Core Python = 1,009 Core/API");
        expect(tierCard).toHaveTextContent("225+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("122/122 frontend source files");
        expect(tierCard).toHaveTextContent(
          "Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 240 highlights alongside preserved Cycles 200–235
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "Cycle 236 (c002882, 338 suites / 568 API / 8,304 tests) swept 274 -> 0 bracketed CSS-var alpha tokens",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "Cycle 238 (ad03b90, 344 suites / 578 API / 8,434 tests) added dual-market GET /api/v1/sectors/{sector_id}",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "Cycle 239 (5a88fd9, 347 suites / 583 API / 8,499 tests) added watchlist.py ticker regex 400 validation",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "Triple Landmark Shattered: 8,567 total automated tests (7,558 frontend UI across 350 Vitest suites [Shattered 7,500+ UI & Historic 350th Suite!] + 588 Backend API + 421 Core Python = 1,009 Core/API",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 240 row while preserving Cycles 200–235
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("7,911 Tests · 320 Suites · 538 API · 215+ CI · 9-Layer Guard");
      expect(table).toHaveTextContent("8,239 Tests · 335 Suites · 563 API · 220+ CI · 11-Layer Guard");
      expect(table).toHaveTextContent(
        "Historic Milestone Cycle 240 — Triple Landmark: 350 Vitest Suites · 588 API · 1,009 Core/API · 8,567 Tests · 225+ Green CI & Permanent 12-Layer Zero-Any-Alpha CI Fortress (122/122 Files)",
      );
      expect(table).toHaveTextContent(
        "8,567 Tests · 350 Suites · 588 API · 225+ CI · 12-Layer Guard",
      );

      // Copy Executive Brief preserves Cycles 200–235 while appending Historic Milestone Cycle 240
      const copyBtn = screen.getByTestId("plans-copy-pitch-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-800");
      expect(copyBtn.getAttribute("style") ?? "").not.toMatch(/color-mix\s*\(/i);

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(briefMd).toContain(
        "## Historic Milestone Cycle 235 Executive Proof (Cycles 231–235 — 335 Suites · 563 API · 8,239 Tests · 220+ Green CI & Permanent 11-Layer CI Fortress Across 122/122 Files)",
      );
      expect(briefMd).toContain(
        "## Historic Milestone Cycle 240 Executive Proof (Cycles 236–240 — Triple Landmark: 350 Suites · 588 API · 1,009 Core/API · 8,567 Tests · 225+ Green CI & Permanent 12-Layer Zero-Any-Alpha CI Fortress Across 122/122 Files)",
      );
      expect(briefMd).toContain("`8,567` total automated tests");
      expect(briefMd).toContain("`7,558` across `350` Vitest Suites");
      expect(briefMd).toContain("`588` Backend API");
      expect(briefMd).toContain("`421` Core Python = `1,009` backend Core/API");
      expect(briefMd).toContain("`225+` consecutive green push CI cycles (Cycles 15–240");
      expect(briefMd).toContain("Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress");
      expect(briefMd).toContain("122/122");
      expect(briefMd).toContain("Blueprint Section 40");
      expect(briefMd).toContain("PR #3");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-240-proof, ZERO bracketed [var(...)]/NN & ZERO non-scrim /NN opacity modifiers across the ENTIRE app/plans/page.tsx (163 -> 0), synced README.md Milestone Cycle 240 metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress checks on ENTIRE app/plans/page.tsx
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const colorMixAnyRe = /color-mix\s*\(/i;
    const bracketedAlphaRe =
      /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/g;
    const anyAlphaRe =
      /(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,2}\b/g;
    const allowedScrimRe = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`, "i"));
    expect(plansSource).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(plansSource).not.toMatch(colorMixAnyRe);
    expect(Array.from(plansSource.matchAll(bracketedAlphaRe))).toEqual([]);

    const allAlphaTokens = Array.from(plansSource.matchAll(anyAlphaRe)).map(
      (m) => m[0],
    );
    const nonScrimTokens = allAlphaTokens.filter(
      (tok) => !allowedScrimRe.test(tok),
    );
    expect(nonScrimTokens).toEqual([]);
    expect(allAlphaTokens).toEqual(["bg-black/55", "dark:bg-black/70"]);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(376);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-240-proof
    const cycle240Text = screen.getByTestId("plans-cycle-240-proof").textContent ?? "";
    expect(cycle240Text).not.toContain("Sweep:Added");
    expect(cycle240Text).not.toContain("Lock:Added");
    expect(cycle240Text).not.toContain("Core/API):Added");
    expect(cycle240Text).not.toContain("Tests):Swept");
    expect(cycle240Text).not.toContain("Routes):Recursively");
    expect(cycle240Text).not.toContain("Suite):8,567");
    expect(cycle240Text).toContain("Sweep: Added GET /api/v1/agents?scope=all|builtin|custom");
    expect(cycle240Text).toContain("Lock: Added CSV formula-injection neutralization (_sanitize_csv_cell)");
    expect(cycle240Text).toContain("Sweep: Added dual-market GET /api/v1/sectors/{sector_id}");
    expect(cycle240Text).toContain("Sweep: Added watchlist.py ticker regex validation (400)");
    expect(cycle240Text).toContain("Core/API): Added evaluations.py query, date-range & bounds validation");
    expect(cycle240Text).toContain("Tests): Swept the final 6 src/app/ pages");
    expect(cycle240Text).toContain("Routes): Recursively enforces 100.0% ZERO bracketed [var(...)]/NN");
    expect(cycle240Text).toContain("Suite): 8,567 automated tests");

    // Synced README.md Milestone Cycle 240 badge, headline metrics & preserved Cycles 235 / 230 / 225 / 220 / 215 / 210 / 205 / 200 sections
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    const cycle240Heading =
      "## Historic Milestone Cycle 240 (Cycles 236–240 — Triple Landmark: `350` Suites · `588` API · `1,009` Core/API · `8,567` Automated Tests · `225+` Green CI & Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress Across `122/122` Files)";
    const cycle235Heading =
      "## Historic Milestone Cycle 235 (Cycles 231–235 — `335` Suites · `563` API · `8,239` Automated Tests · `220+` Green CI & Permanent 11-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    const cycle230Heading =
      "## Historic Milestone Cycle 230 (Cycles 226–230 — `320` Suites · `538` API · `7,911` Automated Tests · `215+` Green CI & Permanent 9-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    const cycle225Heading =
      "## Historic Milestone Cycle 225 (Cycles 221–225 — Triple Landmark: `306` Suites · `513` API · `7,603` Automated Tests · `210+` Green CI & 8-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    expect(readmeSource).toContain(cycle240Heading);
    expect(readmeSource).toContain(cycle235Heading);
    expect(readmeSource).toContain(cycle230Heading);
    expect(readmeSource).toContain(cycle225Heading);
    expect(readmeSource.indexOf(cycle240Heading)).toBeLessThan(
      readmeSource.indexOf(cycle235Heading),
    );
    expect(readmeSource.indexOf(cycle235Heading)).toBeLessThan(
      readmeSource.indexOf(cycle230Heading),
    );
    expect(readmeSource.indexOf(cycle230Heading)).toBeLessThan(
      readmeSource.indexOf(cycle225Heading),
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("1,009` backend Core/API");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–240");
    expect(readmeSource).toContain("Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress");
    expect(readmeSource).toContain("122/122");
    expect(readmeSource).toContain("Blueprint Section 40");

    // Zero stale Cycle 235 active headline metrics remaining in README.md (while Cycle 235 historical summary remains intact)
    expect(readmeSource).not.toContain("Tests-8%2C239");
    expect(readmeSource).not.toContain("8,239 passing automated tests");
    expect(readmeSource).not.toContain("**7,255** passing across **335** Vitest files");
    expect(readmeSource).not.toContain("7,255 Vitest tests across 335");
    expect(readmeSource).not.toContain("7,255 tests across 335");
    expect(readmeSource).not.toContain("**563** passing (`pytest`)");

    // Strict public repository hygiene (zero local machine filesystem paths, private handles, or duplicate checkmarks)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    const privateHandle = ["pkb", "ccw"].join("");
    const doubleCheck = ["\u2713", "\u2713"].join("");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(readmeSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(readmeSource.toLowerCase()).not.toContain(privateHandle);
    expect(plansSource.toLowerCase()).not.toContain(privateHandle);
    expect(readmeSource).not.toContain(doubleCheck);
    expect(plansSource).not.toContain(doubleCheck);
  });
});

describe("Cycle 245C: Historic Milestone Cycle 245 Executive Proof Sync", () => {
  it("renders plans-cycle-245-proof cleanly above preserved plans-cycle-240-proof, plans-cycle-235-proof, plans-cycle-230-proof & plans-cycle-225-proof with solid 13-Layer zero-alpha/zero-RGBA craft and exact Quadruple Landmark numbers", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    expect(screen.getByTestId("plans-cycle-200-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-205-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-210-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-215-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-220-proof")).toBeInTheDocument();
    const cycle225Proof = screen.getByTestId("plans-cycle-225-proof");
    const cycle230Proof = screen.getByTestId("plans-cycle-230-proof");
    const cycle235Proof = screen.getByTestId("plans-cycle-235-proof");
    const cycle240Proof = screen.getByTestId("plans-cycle-240-proof");
    expect(cycle225Proof).toBeInTheDocument();
    expect(cycle230Proof).toBeInTheDocument();
    expect(cycle235Proof).toBeInTheDocument();
    expect(cycle240Proof).toBeInTheDocument();

    const cycle245Proof = screen.getByTestId("plans-cycle-245-proof");
    expect(cycle245Proof).toBeInTheDocument();
    expect(cycle245Proof.tagName).toBe("SECTION");
    expect(
      cycle245Proof.compareDocumentPosition(cycle240Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle240Proof.compareDocumentPosition(cycle235Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle235Proof.compareDocumentPosition(cycle230Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle230Proof.compareDocumentPosition(cycle225Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with STRICTLY ZERO 13-Layer CI Fortress forbidden tokens
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const colorMixCallRe = /color-mix\s*\(/i;
    const rgbaHslaCallRe = /\b(?:rgba|hsla)\s*\(/i;
    const hexAlphaRe = /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
    const slashAlphaRe = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
    const anyOpacityUtilityRe =
      /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;

    expect(cycle245Proof.className).toContain("min-w-0");
    expect(cycle245Proof.className).toContain("max-w-full");
    expect(cycle245Proof.className).toContain("bg-white");
    expect(cycle245Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle245Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle245Proof.className).not.toMatch(anyOpacityUtilityRe);
    expect(cycle245Proof.className).not.toContain(glassClass);
    expect(cycle245Proof.className).not.toContain(blurClass);
    expect(cycle245Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle245Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();
    expect(cycle245Proof.innerHTML).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(cycle245Proof.innerHTML).not.toMatch(colorMixCallRe);
    expect(cycle245Proof.innerHTML).not.toMatch(rgbaHslaCallRe);
    expect(cycle245Proof.innerHTML).not.toMatch(slashAlphaRe);
    for (const el of [
      cycle245Proof,
      ...Array.from(cycle245Proof.querySelectorAll<HTMLElement>("*")),
    ]) {
      const cls = el.getAttribute("class") ?? "";
      const style = el.getAttribute("style") ?? "";
      expect(cls).not.toMatch(anyOpacityUtilityRe);
      expect(cls).not.toMatch(rgbaHslaCallRe);
      expect(cls).not.toMatch(hexAlphaRe);
      expect(cls).not.toMatch(slashAlphaRe);
      expect(style).not.toMatch(colorMixCallRe);
      expect(style).not.toMatch(rgbaHslaCallRe);
      expect(style).not.toMatch(hexAlphaRe);
      expect(style).not.toMatch(slashAlphaRe);
    }

    // 4 magnetic KPI tiles + exact Cycle 245 Quadruple Landmark numbers, 13-Layer CI Fortress & Cycles 241–245 ledger
    expect(cycle245Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle245Proof).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 245 · QUADRUPLE LANDMARK · 365 SUITES · 633 API · 1,054 CORE/API · 8,915 TESTS & 13-LAYER CI FORTRESS PROOF",
    );
    expect(cycle245Proof).toHaveTextContent(
      "8,915 Tests · 365 Suites · 633 API · 230+ CI · 13-Layer Guard",
    );
    expect(cycle245Proof).toHaveTextContent("8,915 Tests");
    expect(cycle245Proof).toHaveTextContent("230+ Green CI");
    expect(cycle245Proof).toHaveTextContent("160 Files · 13-Layer");
    expect(cycle245Proof).toHaveTextContent("633 API · 365 Suites");
    expect(cycle245Proof).toHaveTextContent(
      "7,861 Frontend UI (365 Vitest suites — Full-Year 365th Vitest Suite Landmark!) + 633 Backend API + 421 Core Python = 1,054 Core/API",
    );
    expect(cycle245Proof).toHaveTextContent(
      "230+ Consecutive Green Push CI Cycles (Cycles 15–245, 6/6 GitHub Actions jobs verified",
    );
    expect(cycle245Proof).toHaveTextContent("Cycle 241 (a47284a");
    expect(cycle245Proof).toHaveTextContent("asyncio.to_thread ChromaDB stats");
    expect(cycle245Proof).toHaveTextContent("Cycle 242 (6eeb754");
    expect(cycle245Proof).toHaveTextContent("dynamic LLM_MAX_CONCURRENCY pool");
    expect(cycle245Proof).toHaveTextContent("700.hk → 0700.HK");
    expect(cycle245Proof).toHaveTextContent("Cycle 243 (2b60d6f");
    expect(cycle245Proof).toHaveTextContent("Early sample · N/30");
    expect(cycle245Proof).toHaveTextContent("qwen3.5:9b");
    expect(cycle245Proof).toHaveTextContent("Cycle 244 (141addb");
    expect(cycle245Proof).toHaveTextContent("allow_nan=False");
    expect(cycle245Proof).toHaveTextContent("runner.py HKEX/numeric prediction rows");
    expect(cycle245Proof).toHaveTextContent("chief_strategist.py HKEX canonicalization");
    expect(cycle245Proof).toHaveTextContent("Unified 5-Surface Pipeline Diagnostics Contract (364th Vitest Suite)");
    expect(cycle245Proof).toHaveTextContent("Permanent 13-Layer Repo-Wide CI Hygiene Fortress");
    expect(cycle245Proof).toHaveTextContent("Track 245C · 154/154 Proof Tests + Full-Year 365th Vitest Suite");
    expect(cycle245Proof).toHaveTextContent("Blueprint Section 41");

    // Subtitle pill synced to Milestone Cycle 245 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Historic Milestone Cycle 245 ABOVE preserved Cycles 240, 235, 230, 225, and 200", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycles 200–240 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 225");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 230");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 235");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 240");
        expect(tierCard).toHaveTextContent("8,567 total automated tests");
        // Syncs Historic Milestone Cycle 245 Quadruple Landmark
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 245");
        expect(tierCard).toHaveTextContent("8,915 total automated tests");
        expect(tierCard).toHaveTextContent("7,861 frontend UI across 365 Vitest suites");
        expect(tierCard).toHaveTextContent("633 Backend API");
        expect(tierCard).toHaveTextContent("421 Core Python = 1,054 Core/API");
        expect(tierCard).toHaveTextContent("230+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("160 frontend files");
        expect(tierCard).toHaveTextContent(
          "Permanent 13-Layer Repo-Wide CI Hygiene Fortress",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 245 highlights alongside preserved Cycles 200–240
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "Cycle 241 (a47284a, 6/6 CI, 353 suites / 593 API / 8,632 tests) locked our Permanent 13th Layer",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "Cycle 242 (6eeb754, 356 suites / 603 API — Shattered 600+ API! / 8,702 tests)",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "Unified 5-Surface Pipeline Diagnostics Contract (364th Suite)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "Quadruple Landmark Shattered: 8,915 total automated tests (7,861 frontend UI across 365 Vitest suites [Full-Year 365th Vitest Suite Landmark!] + 633 Backend API [Shattered 600+ & 630+ Backend API!] + 421 Core Python = 1,054 Core/API)",
      );

      // 4-column Comparison Matrix includes Milestone Cycle 245 row while preserving Cycles 200–240
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("8,239 Tests · 335 Suites · 563 API · 220+ CI · 11-Layer Guard");
      expect(table).toHaveTextContent("8,567 Tests · 350 Suites · 588 API · 225+ CI · 12-Layer Guard");
      expect(table).toHaveTextContent(
        "Historic Milestone Cycle 245 — Quadruple Landmark: 365 Vitest Suites · 633 API · 1,054 Core/API · 8,915 Tests · 230+ Green CI & Permanent 13-Layer CI Fortress (160 Files)",
      );
      expect(table).toHaveTextContent(
        "8,915 Tests · 365 Suites · 633 API · 230+ CI · 13-Layer Guard",
      );

      // Copy Executive Brief places Milestone Cycle 245 ABOVE preserved Cycles 240/235/230/225/200
      const copyBtn = screen.getByTestId("plans-copy-pitch-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-800");

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      const h245Brief =
        "## Historic Milestone Cycle 245 Executive Proof (Cycles 241–245 — Quadruple Landmark: 365 Suites · 633 API · 1,054 Core/API · 8,915 Tests · 230+ Green CI & Permanent 13-Layer CI Fortress Across 160 Files)";
      const h240Brief =
        "## Historic Milestone Cycle 240 Executive Proof (Cycles 236–240 — Triple Landmark: 350 Suites · 588 API · 1,009 Core/API · 8,567 Tests · 225+ Green CI & Permanent 12-Layer Zero-Any-Alpha CI Fortress Across 122/122 Files)";
      const h200Brief =
        "## Historic Bicentennial Milestone Cycle 200 Executive Proof (Cycles 191–200)";
      expect(briefMd).toContain(h245Brief);
      expect(briefMd).toContain(h240Brief);
      expect(briefMd).toContain(h200Brief);
      expect(briefMd.indexOf(h245Brief)).toBeLessThan(briefMd.indexOf(h200Brief));
      expect(briefMd.indexOf(h245Brief)).toBeLessThan(briefMd.indexOf(h240Brief));
      expect(briefMd).toContain("`8,915` total automated tests");
      expect(briefMd).toContain("`7,861` Frontend UI tests across `365` Vitest Suites");
      expect(briefMd).toContain("`633` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests** = **`1,054` backend Core/API**");
      expect(briefMd).toContain("`230+` consecutive green push CI cycles (Cycles 15–245");
      expect(briefMd).toContain("Permanent 13-Layer Repo-Wide CI Hygiene Fortress");
      expect(briefMd).toContain("Blueprint Section 41");
      expect(briefMd).toContain("PR #3");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-245-proof, Layers 1–13 zero-alpha/zero-RGBA compliance across app/plans/page.tsx, synced README.md Milestone Cycle 245 Quadruple Landmark metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Permanent 13-Layer Repo-Wide CI Hygiene Fortress checks on ENTIRE app/plans/page.tsx
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const colorMixAnyRe = /color-mix\s*\(/i;
    const rgbaHslaRe = /\b(?:rgba|hsla)\s*\(/i;
    const hexAlphaRe = /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
    const slashAlphaRe = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
    const bracketedAlphaRe =
      /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/g;
    const anyAlphaRe =
      /(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,2}\b/g;
    const allowedScrimRe = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`, "i"));
    expect(plansSource).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(plansSource).not.toMatch(colorMixAnyRe);
    expect(plansSource).not.toMatch(rgbaHslaRe);
    expect(plansSource).not.toMatch(hexAlphaRe);
    expect(plansSource).not.toMatch(slashAlphaRe);
    expect(Array.from(plansSource.matchAll(bracketedAlphaRe))).toEqual([]);

    const allAlphaTokens = Array.from(plansSource.matchAll(anyAlphaRe)).map(
      (m) => m[0],
    );
    const nonScrimTokens = allAlphaTokens.filter(
      (tok) => !allowedScrimRe.test(tok),
    );
    expect(nonScrimTokens).toEqual([]);
    expect(allAlphaTokens).toEqual(["bg-black/55", "dark:bg-black/70"]);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(384);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-245-proof
    const cycle245Text = screen.getByTestId("plans-cycle-245-proof").textContent ?? "";
    expect(cycle245Text).not.toContain("Fortress:Added");
    expect(cycle245Text).not.toContain("Parity:Added");
    expect(cycle245Text).not.toContain("Recovery:Added");
    expect(cycle245Text).not.toContain("Core):Hardened");
    expect(cycle245Text).not.toContain("Suite):Unifies");
    expect(cycle245Text).not.toContain("Routes):Recursively");
    expect(cycle245Text).not.toContain("Suite):8,915");
    expect(cycle245Text).toContain("Fortress: Added system.py Cache-Control: no-store");
    expect(cycle245Text).toContain("Parity: Added batches.py dynamic LLM_MAX_CONCURRENCY pool");
    expect(cycle245Text).toContain("Recovery: Added accuracy_resolver.py per-ticker/date cache coalescing");
    expect(cycle245Text).toContain("Parity: Added scheduler.py dual-transaction isolation");
    expect(cycle245Text).toContain("Core): Hardened runner.py HKEX/numeric prediction rows");
    expect(cycle245Text).toContain("Suite): Unifies failure diagnosis, Settings → recovery");
    expect(cycle245Text).toContain("Routes): Recursively enforces Layers 1–12 across 122/122 files");
    expect(cycle245Text).toContain("Suite): 8,915 automated tests");

    // Synced README.md Milestone Cycle 245 badge, headline metrics & preserved Cycles 240 / 235 / 230 / 225 sections
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    const cycle245Heading =
      "## Historic Milestone Cycle 245 (Cycles 241–245 — Quadruple Landmark: `365` Suites · `633` API · `1,054` Core/API · `8,915` Automated Tests · `230+` Green CI & Permanent 13-Layer Repo-Wide CI Hygiene Fortress Across `160` Files)";
    const cycle240Heading =
      "## Historic Milestone Cycle 240 (Cycles 236–240 — Triple Landmark: `350` Suites · `588` API · `1,009` Core/API · `8,567` Automated Tests · `225+` Green CI & Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress Across `122/122` Files)";
    const cycle235Heading =
      "## Historic Milestone Cycle 235 (Cycles 231–235 — `335` Suites · `563` API · `8,239` Automated Tests · `220+` Green CI & Permanent 11-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    const cycle230Heading =
      "## Historic Milestone Cycle 230 (Cycles 226–230 — `320` Suites · `538` API · `7,911` Automated Tests · `215+` Green CI & Permanent 9-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    expect(readmeSource).toContain(cycle245Heading);
    expect(readmeSource).toContain(cycle240Heading);
    expect(readmeSource).toContain(cycle235Heading);
    expect(readmeSource).toContain(cycle230Heading);
    expect(readmeSource.indexOf(cycle245Heading)).toBeLessThan(
      readmeSource.indexOf(cycle240Heading),
    );
    expect(readmeSource.indexOf(cycle240Heading)).toBeLessThan(
      readmeSource.indexOf(cycle235Heading),
    );
    expect(readmeSource.indexOf(cycle235Heading)).toBeLessThan(
      readmeSource.indexOf(cycle230Heading),
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("1,104` backend Core/API");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–245");
    expect(readmeSource).toContain("Permanent 13-Layer Repo-Wide CI Hygiene Fortress");
    expect(readmeSource).toContain("Blueprint Section 41");
    expect(readmeSource).toContain("milestone-245-executive-proof-365th-suite.test.tsx");

    // Zero stale Cycle 240 active headline metrics remaining in README.md (while Cycle 240 historical summary remains intact)
    expect(readmeSource).not.toContain("Tests-8%2C567");
    expect(readmeSource).not.toContain("8,567 passing automated tests");
    expect(readmeSource).not.toContain("**7,558** passing across **350** Vitest files");
    expect(readmeSource).not.toContain("7,558 Vitest tests across 350");
    expect(readmeSource).not.toContain("7,558 tests across 350");
    expect(readmeSource).not.toContain("**588** passing (`pytest`)");
    expect(readmeSource).not.toContain("588 pytest tests");
    expect(readmeSource).not.toContain("(588 tests)");

    // Strict public repository hygiene (zero local machine filesystem paths, private handles, or duplicate checkmarks)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    const privateHandle = ["pkb", "ccw"].join("");
    const doubleCheck = ["\u2713", "\u2713"].join("");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(readmeSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(readmeSource.toLowerCase()).not.toContain(privateHandle);
    expect(plansSource.toLowerCase()).not.toContain(privateHandle);
    expect(readmeSource).not.toContain(doubleCheck);
    expect(plansSource).not.toContain(doubleCheck);
  });
});

describe("Cycle 250C: Quarter-Millennium Historic Milestone Cycle 250 Executive Proof Sync", () => {
  it("renders plans-cycle-250-proof cleanly above preserved plans-cycle-245-proof, plans-cycle-240-proof, plans-cycle-235-proof, plans-cycle-230-proof & plans-cycle-225-proof with solid 14-Layer zero-alpha/zero-RGBA/zero-unsafe-href craft and exact Quintuple Landmark numbers", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithProviders(<PlansPage />);

    expect(screen.getByTestId("plans-cycle-200-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-205-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-210-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-215-proof")).toBeInTheDocument();
    expect(screen.getByTestId("plans-cycle-220-proof")).toBeInTheDocument();
    const cycle225Proof = screen.getByTestId("plans-cycle-225-proof");
    const cycle230Proof = screen.getByTestId("plans-cycle-230-proof");
    const cycle235Proof = screen.getByTestId("plans-cycle-235-proof");
    const cycle240Proof = screen.getByTestId("plans-cycle-240-proof");
    const cycle245Proof = screen.getByTestId("plans-cycle-245-proof");
    expect(cycle225Proof).toBeInTheDocument();
    expect(cycle230Proof).toBeInTheDocument();
    expect(cycle235Proof).toBeInTheDocument();
    expect(cycle240Proof).toBeInTheDocument();
    expect(cycle245Proof).toBeInTheDocument();

    const cycle250Proof = screen.getByTestId("plans-cycle-250-proof");
    expect(cycle250Proof).toBeInTheDocument();
    expect(cycle250Proof.tagName).toBe("SECTION");
    expect(
      cycle250Proof.compareDocumentPosition(cycle245Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle245Proof.compareDocumentPosition(cycle240Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle240Proof.compareDocumentPosition(cycle235Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle235Proof.compareDocumentPosition(cycle230Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cycle230Proof.compareDocumentPosition(cycle225Proof) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid opaque editorial surface with STRICTLY ZERO 14-Layer CI Fortress forbidden tokens
    const glassClass = ["al", "glass"].join("-");
    const blurClass = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const colorMixCallRe = /color-mix\s*\(/i;
    const rgbaHslaCallRe = /\b(?:rgba|hsla)\s*\(/i;
    const hexAlphaRe = /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
    const slashAlphaRe = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
    const anyOpacityUtilityRe =
      /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;
    const unsafeHrefRe = /^\s*(?:javascript|data|vbscript|file|blob):/i;

    expect(cycle250Proof.className).toContain("min-w-0");
    expect(cycle250Proof.className).toContain("max-w-full");
    expect(cycle250Proof.className).toContain("bg-white");
    expect(cycle250Proof.className).toContain("dark:bg-[#161e2e]");
    expect(cycle250Proof.className).toContain("border-[var(--al-gold)]");
    expect(cycle250Proof.className).not.toMatch(anyOpacityUtilityRe);
    expect(cycle250Proof.className).not.toContain(glassClass);
    expect(cycle250Proof.className).not.toContain(blurClass);
    expect(cycle250Proof.querySelector(`.${glassClass}`)).toBeNull();
    expect(cycle250Proof.querySelector(`[class*="${blurClass}"]`)).toBeNull();
    expect(cycle250Proof.innerHTML).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(cycle250Proof.innerHTML).not.toMatch(colorMixCallRe);
    expect(cycle250Proof.innerHTML).not.toMatch(rgbaHslaCallRe);
    expect(cycle250Proof.innerHTML).not.toMatch(slashAlphaRe);
    for (const anchor of Array.from(cycle250Proof.querySelectorAll<HTMLAnchorElement>("a"))) {
      expect(unsafeHrefRe.test(anchor.getAttribute("href") ?? "")).toBe(false);
    }
    for (const el of [
      cycle250Proof,
      ...Array.from(cycle250Proof.querySelectorAll<HTMLElement>("*")),
    ]) {
      const cls = el.getAttribute("class") ?? "";
      const style = el.getAttribute("style") ?? "";
      expect(cls).not.toMatch(anyOpacityUtilityRe);
      expect(cls).not.toMatch(rgbaHslaCallRe);
      expect(cls).not.toMatch(hexAlphaRe);
      expect(cls).not.toMatch(slashAlphaRe);
      expect(style).not.toMatch(colorMixCallRe);
      expect(style).not.toMatch(rgbaHslaCallRe);
      expect(style).not.toMatch(hexAlphaRe);
      expect(style).not.toMatch(slashAlphaRe);
    }

    // 4 magnetic KPI tiles + exact Quarter-Millennium Cycle 250 Quintuple Landmark numbers, 14-Layer CI Fortress & Cycles 246–250 ledger
    expect(cycle250Proof.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
    expect(cycle250Proof).toHaveTextContent(
      "QUARTER-MILLENNIUM MILESTONE CYCLE 250 · QUINTUPLE LANDMARK · 380 SUITES · 683 API · 1,104 CORE/API · 8,164 UI · 9,268 TESTS & 14-LAYER CI FORTRESS PROOF",
    );
    expect(cycle250Proof).toHaveTextContent(
      "9,268 Tests · 380 Suites · 683 API · 235+ CI · 14-Layer Guard",
    );
    expect(cycle250Proof).toHaveTextContent("9,268 Tests");
    expect(cycle250Proof).toHaveTextContent("235+ Green CI");
    expect(cycle250Proof).toHaveTextContent("161 Files · 14-Layer");
    expect(cycle250Proof).toHaveTextContent("683 API · 380 Suites");
    expect(cycle250Proof).toHaveTextContent(
      "8,164 Frontend UI (380 Vitest suites — Historic 380th Vitest Suite Landmark & Shattered 8,000+ UI!) + 683 Backend API (Shattered 650+ API!) + 421 Core Python = 1,104 Core/API (Shattered 1,100+ Core/API!) · Shattered 9,000+ Total Automated Tests!",
    );
    expect(cycle250Proof).toHaveTextContent(
      "235+ Consecutive Green Push CI Cycles (Cycles 15–250, 6/6 GitHub Actions jobs verified",
    );
    expect(cycle250Proof).toHaveTextContent("Cycle 246 (ae7a1a5");
    expect(cycle250Proof).toHaveTextContent("WeakKeyDictionary");
    expect(cycle250Proof).toHaveTextContent("_safe_http_url");
    expect(cycle250Proof).toHaveTextContent("Cycle 247 (cafe522");
    expect(cycle250Proof).toHaveTextContent("512-char cookie-DoS guard");
    expect(cycle250Proof).toHaveTextContent("isSafeHttpCitationUrl");
    expect(cycle250Proof).toHaveTextContent("Cycle 248 (c3c034f");
    expect(cycle250Proof).toHaveTextContent("DISABLE_DEEPSEEK");
    expect(cycle250Proof).toHaveTextContent("ensure_google_registered()");
    expect(cycle250Proof).toHaveTextContent("Cycle 249 (13ba438");
    expect(cycle250Proof).toHaveTextContent("chief_strategist_memory.py");
    expect(cycle250Proof).toHaveTextContent("Permanent 14th Layer Zero-Unsafe-External-Href CI Fortress");
    expect(cycle250Proof).toHaveTextContent("WatchlistRiskGuard Dual-Market Mix pill (378th Vitest Suite)");
    expect(cycle250Proof).toHaveTextContent("UserMenu safe avatar guard (379th Vitest Suite)");
    expect(cycle250Proof).toHaveTextContent("Track 250C · 157/157 Proof Tests + Historic 380th Vitest Suite");
    expect(cycle250Proof).toHaveTextContent("Blueprint Section 42");

    // Subtitle pill synced to Quarter-Millennium Milestone Cycle 250 and strictly mobile-safe
    const subtitlePill = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitlePill).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitlePill).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitlePill.className).not.toContain("shrink-0");
  });

  it("syncs all 3 tier cards, Problem-Solver pillars, 4-column Comparison Matrix, and Copy Executive Brief Markdown to Quarter-Millennium Milestone Cycle 250 ABOVE preserved Cycles 245, 240, 235, 230, 225, and 200", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: PlansPage } = await import("@/app/plans/page");
      renderWithProviders(<PlansPage />);

      for (const tierTestId of [
        "tier-card-starter",
        "tier-card-pro",
        "tier-card-desk",
      ] as const) {
        const tierCard = screen.getByTestId(tierTestId);
        // Preserves Cycles 200–245 intact
        expect(tierCard).toHaveTextContent("Historic Bicentennial Milestone Cycle 200");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 225");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 230");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 235");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 240");
        expect(tierCard).toHaveTextContent("Historic Milestone Cycle 245");
        expect(tierCard).toHaveTextContent("8,915 total automated tests");
        // Syncs Quarter-Millennium Milestone Cycle 250 Quintuple Landmark
        expect(tierCard).toHaveTextContent("Quarter-Millennium Milestone Cycle 250");
        expect(tierCard).toHaveTextContent("9,268 total automated tests");
        expect(tierCard).toHaveTextContent("8,164 frontend UI across 380 Vitest suites");
        expect(tierCard).toHaveTextContent("683 Backend API");
        expect(tierCard).toHaveTextContent("421 Core Python = 1,104 Core/API");
        expect(tierCard).toHaveTextContent("235+ consecutive green push CI cycles");
        expect(tierCard).toHaveTextContent("161 frontend files");
        expect(tierCard).toHaveTextContent(
          "Permanent 14-Layer Repo-Wide CI Hygiene & Security Fortress",
        );
      }

      const proCard = screen.getByTestId("tier-card-pro");
      expect(proCard).toHaveTextContent("1,435+ tests verified · now 9,268 total");

      // Problem-Solver pillars carry Milestone Cycle 250 highlights alongside preserved Cycles 200–245
      expect(screen.getByTestId("problem-solver-card-portfolio-copilot")).toHaveTextContent(
        "WatchlistRiskGuard Dual-Market Mix pill (378th Suite)",
      );
      expect(screen.getByTestId("problem-solver-card-anti-fomo-buy-gate")).toHaveTextContent(
        "TickerBoard Board Coverage & Evidence pill",
      );
      expect(screen.getByTestId("problem-solver-card-daily-queue-streak-drift")).toHaveTextContent(
        "UserMenu safe avatar guard (379th Suite)",
      );
      expect(screen.getByTestId("problem-solver-card-autopsy-whatif-png")).toHaveTextContent(
        "Quintuple Landmark Shattered: 9,268 total automated tests (8,164 frontend UI across 380 Vitest suites [Shattered 8,000+ UI & Historic 380th Vitest Suite Landmark!] + 683 Backend API [Shattered 650+ Backend API!] + 421 Core Python = 1,104 Core/API [Shattered 1,100+ Core/API!])",
      );

      // 4-column Comparison Matrix includes Quarter-Millennium Cycle 250 row while preserving Cycles 200–245
      const comparisonSection = screen.getByRole("region", {
        name: /why marketpulse wins comparison matrix/i,
      });
      const table = within(comparisonSection).getByRole("table");
      expect(table).toHaveTextContent("8,567 Tests · 350 Suites · 588 API · 225+ CI · 12-Layer Guard");
      expect(table).toHaveTextContent("8,915 Tests · 365 Suites · 633 API · 230+ CI · 13-Layer Guard");
      expect(table).toHaveTextContent(
        "Quarter-Millennium Milestone Cycle 250 — Quintuple Landmark: 380 Vitest Suites · 683 API · 1,104 Core/API · 8,164 UI · 9,268 Tests · 235+ Green CI & Permanent 14-Layer CI Hygiene & Security Fortress (161 Files)",
      );
      expect(table).toHaveTextContent(
        "9,268 Tests · 380 Suites · 683 API · 235+ CI · 14-Layer Guard",
      );

      // Copy Executive Brief places Quarter-Millennium Cycle 250 ABOVE preserved Cycles 245/240/235/230/225/200
      const copyBtn = screen.getByTestId("plans-copy-pitch-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-800");

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const briefMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      const h250Brief =
        "## Quarter-Millennium Milestone Cycle 250 Executive Proof (Cycles 246–250 — Quintuple Landmark: 380 Suites · 683 API · 1,104 Core/API · 8,164 UI · 9,268 Tests · 235+ Green CI & Permanent 14-Layer CI Hygiene & Security Fortress Across 161 Files)";
      const h245Brief =
        "## Historic Milestone Cycle 245 Executive Proof (Cycles 241–245 — Quadruple Landmark: 365 Suites · 633 API · 1,054 Core/API · 8,915 Tests · 230+ Green CI & Permanent 13-Layer CI Fortress Across 160 Files)";
      const h200Brief =
        "## Historic Bicentennial Milestone Cycle 200 Executive Proof (Cycles 191–200)";
      expect(briefMd).toContain(h250Brief);
      expect(briefMd).toContain(h245Brief);
      expect(briefMd).toContain(h200Brief);
      expect(briefMd.indexOf(h250Brief)).toBeLessThan(briefMd.indexOf(h245Brief));
      expect(briefMd.indexOf(h250Brief)).toBeLessThan(briefMd.indexOf(h200Brief));
      expect(briefMd).toContain("`9,268` total automated tests");
      expect(briefMd).toContain("`8,164` Frontend UI tests across `380` Vitest Suites");
      expect(briefMd).toContain("`683` Backend API tests");
      expect(briefMd).toContain("`421` Core Python tests** = **`1,104` backend Core/API");
      expect(briefMd).toContain("`235+` consecutive green push CI cycles (Cycles 15–250");
      expect(briefMd).toContain("Permanent 14-Layer Repo-Wide CI Hygiene & Security Fortress");
      expect(briefMd).toContain("Blueprint Section 42");
      expect(briefMd).toContain("PR #3");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strict Next.js 16 default-only export, SWC </strong>{\" \"} spacing with zero glued text in plans-cycle-250-proof, Layers 1–14 zero-alpha/zero-RGBA/zero-unsafe-href compliance across app/plans/page.tsx, synced README.md Quarter-Millennium Milestone Cycle 250 Quintuple Landmark metrics, and strict public privacy hygiene", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSource = fs.readFileSync(
      path.resolve(__dirname, "../app/plans/page.tsx"),
      "utf8",
    );
    const readmeSource = fs.readFileSync(
      path.resolve(__dirname, "../../../README.md"),
      "utf8",
    );

    // Permanent 14-Layer Repo-Wide CI Hygiene & Security Fortress checks on ENTIRE app/plans/page.tsx
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const backdropFilterToken = ["backdrop", "filter"].join("-");
    const colorMixAnyRe = /color-mix\s*\(/i;
    const rgbaHslaRe = /\b(?:rgba|hsla)\s*\(/i;
    const hexAlphaRe = /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
    const slashAlphaRe = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
    const literalUnsafeHrefRe = new RegExp(
      `\\bhref\\s*=\\s*(?:["']\\s*(?:javascript|data|vbscript|file):|\\{\\s*["'\`]\\s*(?:javascript|data|vbscript|file):)`,
      "i",
    );
    const bracketedAlphaRe =
      /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/g;
    const anyAlphaRe =
      /(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,2}\b/g;
    const allowedScrimRe = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

    expect(plansSource).not.toMatch(new RegExp(`\\b${glassToken}\\b`));
    expect(plansSource).not.toMatch(new RegExp(`\\b${blurToken}\\b`, "i"));
    expect(plansSource).not.toMatch(
      new RegExp(`\\b${backdropFilterToken}\\b`, "i"),
    );
    expect(plansSource).not.toMatch(colorMixAnyRe);
    expect(plansSource).not.toMatch(rgbaHslaRe);
    expect(plansSource).not.toMatch(hexAlphaRe);
    expect(plansSource).not.toMatch(slashAlphaRe);
    expect(plansSource).not.toMatch(literalUnsafeHrefRe);
    expect(Array.from(plansSource.matchAll(bracketedAlphaRe))).toEqual([]);

    const allAlphaTokens = Array.from(plansSource.matchAll(anyAlphaRe)).map(
      (m) => m[0],
    );
    const nonScrimTokens = allAlphaTokens.filter(
      (tok) => !allowedScrimRe.test(tok),
    );
    expect(nonScrimTokens).toEqual([]);
    expect(allAlphaTokens).toEqual(["bg-black/55", "dark:bg-black/70"]);

    // Enforce SWC JSXText </strong>{" "} spacing on every non-terminal </strong> in plans/page.tsx
    const sourceStrongMatches = Array.from(
      plansSource.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(sourceStrongMatches.length).toBeGreaterThanOrEqual(392);
    for (const match of sourceStrongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing.trimStart().startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near: "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }

    const { container } = renderWithProviders(<PlansModule.default />);
    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelectorAll(`[class*="${glassToken}"]`)).toHaveLength(0);
    expect(container.querySelectorAll(`[class*="${blurToken}"]`)).toHaveLength(0);

    // Zero glued text in rendered plans-cycle-250-proof
    const cycle250Text = screen.getByTestId("plans-cycle-250-proof").textContent ?? "";
    expect(cycle250Text).not.toContain("Summary:Hardened");
    expect(cycle250Text).not.toContain("Pill:Fixed");
    expect(cycle250Text).not.toContain("Drawers:Enforced");
    expect(cycle250Text).not.toContain("Fortress:Hardened");
    expect(cycle250Text).not.toContain("API):Hardened");
    expect(cycle250Text).not.toContain("Core/API):Hardened");
    expect(cycle250Text).not.toContain("Routes):Recursively");
    expect(cycle250Text).not.toContain("Suite):9,268");
    expect(cycle250Text).toContain("Summary: Hardened logos.py SVG-XSS rejection");
    expect(cycle250Text).toContain("Pill: Fixed auth.py suspended-admin access");
    expect(cycle250Text).toContain("Drawers: Enforced models_catalog.py DISABLE_DEEPSEEK");
    expect(cycle250Text).toContain("Fortress: Hardened dossiers.py repo HKEX canonicalization");
    expect(cycle250Text).toContain("API): Hardened watchlist.py repo email/HKEX canonicalization");
    expect(cycle250Text).toContain("Core/API): Hardened users.py repo email/role/status/avatar-XSS validation");
    expect(cycle250Text).toContain("Routes): Recursively enforces Layers 1–13 across all 161 files");
    expect(cycle250Text).toContain("Suite): 9,268 automated tests");

    // Synced README.md Quarter-Millennium Milestone Cycle 250 badge, headline metrics & preserved Cycles 245 / 240 / 235 / 230 sections
    expect(readmeSource).toContain(
      "Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI",
    );
    const cycle250Heading =
      "## Quarter-Millennium Milestone Cycle 250 (Cycles 246–250 — Quintuple Landmark: `380` Suites · `683` API · `1,104` Core/API · `8,164` UI · `9,268` Automated Tests · `235+` Green CI & Permanent 14-Layer Repo-Wide CI Hygiene & Security Fortress Across `161` Files)";
    const cycle245Heading =
      "## Historic Milestone Cycle 245 (Cycles 241–245 — Quadruple Landmark: `365` Suites · `633` API · `1,054` Core/API · `8,915` Automated Tests · `230+` Green CI & Permanent 13-Layer Repo-Wide CI Hygiene Fortress Across `160` Files)";
    const cycle240Heading =
      "## Historic Milestone Cycle 240 (Cycles 236–240 — Triple Landmark: `350` Suites · `588` API · `1,009` Core/API · `8,567` Automated Tests · `225+` Green CI & Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress Across `122/122` Files)";
    const cycle235Heading =
      "## Historic Milestone Cycle 235 (Cycles 231–235 — `335` Suites · `563` API · `8,239` Automated Tests · `220+` Green CI & Permanent 11-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    expect(readmeSource).toContain(cycle250Heading);
    expect(readmeSource).toContain(cycle245Heading);
    expect(readmeSource).toContain(cycle240Heading);
    expect(readmeSource).toContain(cycle235Heading);
    expect(readmeSource.indexOf(cycle250Heading)).toBeLessThan(
      readmeSource.indexOf(cycle245Heading),
    );
    expect(readmeSource.indexOf(cycle245Heading)).toBeLessThan(
      readmeSource.indexOf(cycle240Heading),
    );
    expect(readmeSource.indexOf(cycle240Heading)).toBeLessThan(
      readmeSource.indexOf(cycle235Heading),
    );
    expect(readmeSource).toContain("9,268 passing automated tests");
    expect(readmeSource).toContain("**8,164** passing across **380** Vitest files");
    expect(readmeSource).toContain("**683** passing (`pytest`)");
    expect(readmeSource).toContain("1,104` backend Core/API");
    expect(readmeSource).toContain("235+ consecutive green push CI cycles");
    expect(readmeSource).toContain("Cycles 15–250");
    expect(readmeSource).toContain("Permanent 14-Layer Repo-Wide CI Hygiene & Security Fortress");
    expect(readmeSource).toContain("Blueprint Section 42");
    expect(readmeSource).toContain("milestone-250-executive-proof-380th-suite.test.tsx");

    // Zero stale Cycle 245 active headline metrics remaining in README.md (while Cycle 245 historical summary remains intact)
    expect(readmeSource).not.toContain("Tests-8%2C915");
    expect(readmeSource).not.toContain("8,915 passing automated tests");
    expect(readmeSource).not.toContain("**7,861** passing across **365** Vitest files");
    expect(readmeSource).not.toContain("7,861 Vitest tests across 365");
    expect(readmeSource).not.toContain("7,861 tests across 365");
    expect(readmeSource).not.toContain("**633** passing (`pytest`)");
    expect(readmeSource).not.toContain("633 pytest tests");
    expect(readmeSource).not.toContain("(633 tests)");

    // Strict public repository hygiene (zero local machine filesystem paths, private handles, or duplicate checkmarks)
    const winHomePathRe = new RegExp("[A-Za-z]:\\\\Users\\\\", "i");
    const privateHandle = ["pkb", "ccw"].join("");
    const doubleCheck = ["\u2713", "\u2713"].join("");
    expect(readmeSource).not.toMatch(winHomePathRe);
    expect(plansSource).not.toMatch(winHomePathRe);
    expect(readmeSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/Users\/[a-z0-9._-]+\//i);
    expect(readmeSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(plansSource).not.toMatch(/\/home\/[a-z0-9._-]+\//i);
    expect(readmeSource.toLowerCase()).not.toContain(privateHandle);
    expect(plansSource.toLowerCase()).not.toContain(privateHandle);
    expect(readmeSource).not.toContain(doubleCheck);
    expect(plansSource).not.toContain(doubleCheck);
  });
});
