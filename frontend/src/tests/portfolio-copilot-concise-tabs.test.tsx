/**
 * Unit & component tests for Cycle 195 — Track 195C (223rd Vitest Suite):
 * Radical Conciseness & Clean 4-Tab Progressive Disclosure for
 * Personal Portfolio Co-Pilot (`PortfolioCopilotPanel.tsx`).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PortfolioCopilotPanel,
  type PortfolioWorkspaceTab,
} from "@/components/PortfolioCopilotPanel";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  getPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import type { Signal, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/portfolio",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
}));

const FORBIDDEN_SURFACE_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_FILTER_TOKEN = ["backdrop", "blur"].join("-");

const BRUSHED_GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function makeCard(
  overrides: Partial<SignalCard> & {
    ticker: string;
    signal: Signal;
    spot?: number;
    support?: number;
    resistance?: number;
    sma20?: number;
  },
): SignalCard {
  const { ticker, signal, spot, support, resistance, sma20, ...rest } =
    overrides;
  const currency = ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD";
  const price_snapshot =
    spot != null ? [{ ticker, price: spot, currency }] : [];
  const techRow: Record<string, unknown> = { ticker };
  if (spot != null) techRow.current_price = spot;
  if (support != null) techRow.support_level = support;
  if (resistance != null) techRow.resistance_level = resistance;
  if (sma20 != null) techRow.sma_20 = sma20;
  const technical_snapshot = Object.keys(techRow).length > 1 ? [techRow] : [];

  return {
    id: 1,
    ticker,
    run_id: "run-195c",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Earnings momentum",
    key_risk: rest.key_risk ?? null,
    confidence: 0.88,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot,
    technical_snapshot,
    created_at: "2026-12-25T00:00:00Z",
    status: "published",
    ...rest,
  };
}

function makeCatalyst(
  overrides: Partial<MarketCatalystItem> & { ticker: string },
): MarketCatalystItem {
  return {
    earnings_date: "2027-01-12",
    days_to_earnings: 12,
    is_earnings_estimate: true,
    eps_estimate_avg: 2.5,
    eps_estimate_low: 2.3,
    eps_estimate_high: 2.7,
    revenue_estimate_avg: 10_000_000_000,
    ex_dividend_date: null,
    dividend_date: null,
    days_to_dividend: null,
    event_risk_level: "imminent",
    ...overrides,
  };
}

function countVisibleDesktopWords(root: HTMLElement): number {
  const clone = root.cloneNode(true) as HTMLElement;
  // Remove mobile-only and desktop-hidden elements (jsdom doesn't evaluate CSS media queries)
  clone
    .querySelectorAll(
      ".md\\:hidden, [data-testid='portfolio-print-masthead'], svg, style, script",
    )
    .forEach((el) => el.remove());
  // Also strip elements with bare `hidden` class unless overridden with `md:block` / `sm:block`
  clone.querySelectorAll(".hidden").forEach((el) => {
    const cls = el.getAttribute("class") ?? "";
    if (!/\b(sm|md|lg|xl):(block|flex|inline-flex|grid|table)\b/.test(cls)) {
      el.remove();
    }
  });
  const text = (clone.textContent ?? "").replace(/\s+/g, " ").trim();
  if (!text) return 0;
  return text.split(" ").filter(Boolean).length;
}

function installDefaultMocks() {
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 101,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 390,
        sma20: 382,
        support: 365,
        resistance: 445,
        confidence: 0.88,
      }),
      makeCard({
        id: 102,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 148,
        sma20: 142,
        support: 134,
        resistance: 175,
        confidence: 0.86,
      }),
      makeCard({
        id: 103,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 442,
        sma20: 438,
        support: 420,
        resistance: 470,
        confidence: 0.78,
      }),
      makeCard({
        id: 104,
        ticker: "1299.HK",
        signal: "BULLISH",
        spot: 71,
        sma20: 69,
        support: 65,
        resistance: 82,
        confidence: 0.82,
      }),
      makeCard({
        id: 105,
        ticker: "9988.HK",
        signal: "BULLISH",
        spot: 96,
        sma20: 93,
        support: 86,
        resistance: 112,
        confidence: 0.9,
      }),
      makeCard({
        id: 106,
        ticker: "AVGO",
        signal: "BULLISH",
        spot: 195,
        sma20: 188,
        support: 174,
        resistance: 230,
        confidence: 0.87,
      }),
    ],
    total: 6,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1766500000,
        count: 3,
        rows: [
          {
            ticker: "0700.HK",
            sectors: [],
            price: 395,
            change_1d_pct: 1.4,
            change_1w_pct: 3.1,
            volume: 12000000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 62,
            change_1d_pct: -1.8,
            change_1w_pct: -3.2,
            volume: 9000000,
            error: null,
          },
          {
            ticker: "9988.HK",
            sectors: [],
            price: 98,
            change_1d_pct: 2.1,
            change_1w_pct: 4.0,
            volume: 18000000,
            error: null,
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766500000,
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: [],
          price: 150,
          change_1d_pct: 1.8,
          change_1w_pct: 4.5,
          volume: 45000000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: [],
          price: 445,
          change_1d_pct: 0.5,
          change_1w_pct: 1.2,
          volume: 18000000,
          error: null,
        },
        {
          ticker: "AVGO",
          sectors: [],
          price: 196,
          change_1d_pct: 1.2,
          change_1w_pct: 2.8,
          volume: 14000000,
          error: null,
        },
      ],
    };
  });

  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-25T00:00:00Z",
    source: "yfinance",
    cached: true,
  });

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: [makeCatalyst({ ticker: "NVDA", days_to_earnings: 9 })],
  });
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
  deskAudio.setDeskSoundEnabled(false);
  installDefaultMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("Cycle 195 Track 195C: PortfolioCopilotPanel 4-Tab Progressive Disclosure & Conciseness", () => {
  it("1. exports PortfolioWorkspaceTab union type and hides portfolio-workspace-tabs when portfolio is empty", () => {
    const allTabs: readonly PortfolioWorkspaceTab[] = [
      "holdings",
      "risk",
      "rebalance",
      "income",
    ];
    expect(allTabs).toHaveLength(4);

    render(<PortfolioCopilotPanel />);
    expect(screen.getByTestId("portfolio-empty-state")).toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-workspace-tabs"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-cash-recommendations"),
    ).not.toBeInTheDocument();
  });

  it("2. renders portfolio-workspace-tabs with exact ARIA tablist contract and defaults to Holdings tab once holdings exist", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const tablist = await screen.findByTestId("portfolio-workspace-tabs");
    expect(tablist).toHaveAttribute("role", "tablist");
    expect(tablist).toHaveAttribute(
      "aria-label",
      "Portfolio workspace sections",
    );

    const tabs = within(tablist).getAllByRole("tab");
    expect(tabs).toHaveLength(4);

    const holdingsTab = screen.getByTestId("portfolio-tab-holdings");
    const riskTab = screen.getByTestId("portfolio-tab-risk");
    const rebalanceTab = screen.getByTestId("portfolio-tab-rebalance");
    const incomeTab = screen.getByTestId("portfolio-tab-income");

    expect(holdingsTab).toHaveTextContent("Holdings");
    expect(riskTab).toHaveTextContent("Risk & Stress");
    expect(rebalanceTab).toHaveTextContent("Rebalance & DCA");
    expect(incomeTab).toHaveTextContent("Income & Events");

    expect(holdingsTab).toHaveAttribute("aria-selected", "true");
    expect(holdingsTab).toHaveAttribute(
      "aria-controls",
      "portfolio-tabpanel-holdings",
    );
    expect(riskTab).toHaveAttribute("aria-selected", "false");
    expect(rebalanceTab).toHaveAttribute("aria-selected", "false");
    expect(incomeTab).toHaveAttribute("aria-selected", "false");
  });

  it("3. applies solid Light & Dark brushed-gold tokens strictly to the active tab and solid neutral tokens to inactive tabs", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const holdingsTab = await screen.findByTestId("portfolio-tab-holdings");
    const riskTab = screen.getByTestId("portfolio-tab-risk");

    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(holdingsTab.className).toContain(cls);
    }
    expect(riskTab.className).toContain("border-[var(--al-outline)]");
    expect(riskTab.className).toContain("bg-white");
    expect(riskTab.className).toContain("dark:bg-[#161e2e]");

    fireEvent.click(riskTab);
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(riskTab.className).toContain(cls);
    }
    expect(holdingsTab.className).not.toContain("bg-[#fef9eb]");
  });

  it("4. mounts ONLY Holdings table, Quick-Add form, and PortfolioExposureCard on default Holdings tab (all 7 secondary modules unmounted)", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    // Core Holdings tab content visible
    expect(screen.getByTestId("portfolio-tabpanel-holdings")).toHaveAttribute(
      "role",
      "tabpanel",
    );
    expect(screen.getByTestId("portfolio-add-form")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-exposure-card")).toBeInTheDocument();

    // All 7 secondary calculator modules strictly unmounted on initial load
    expect(
      screen.queryByTestId("portfolio-sector-balance-strip"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-recovery-strip"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-stress-simulator"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-rebalance-card"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-payday-dca-card"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-cash-recommendations"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-income-card"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-catalyst-radar"),
    ).not.toBeInTheDocument();
  });

  it("5. switches to Risk & Stress tab mounting Sector Balance, Recovery Strip, and Stress Simulator while unmounting other tab panels", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-1299.HK")).toHaveTextContent(
        "HK$62.00",
      );
    });

    fireEvent.click(screen.getByTestId("portfolio-tab-risk"));

    expect(screen.getByTestId("portfolio-tab-risk")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("portfolio-tabpanel-risk")).toBeInTheDocument();
    expect(
      screen.getByTestId("portfolio-sector-balance-strip"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-recovery-strip")).toBeInTheDocument();
    expect(
      screen.getByTestId("portfolio-stress-simulator"),
    ).toBeInTheDocument();

    // Other tabs unmounted
    expect(
      screen.queryByTestId("portfolio-exposure-card"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-rebalance-card"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-income-card"),
    ).not.toBeInTheDocument();
  });

  it("6. switches to Rebalance & DCA tab mounting #portfolio-rebalance-card, PortfolioPaydayDcaCard, and Best Use of Idle Cash", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));

    expect(screen.getByTestId("portfolio-tab-rebalance")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.getElementById("portfolio-rebalance-card")).not.toBeNull();
    expect(screen.getByTestId("portfolio-rebalance-card")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-payday-dca-card")).toBeInTheDocument();
    expect(
      screen.getByTestId("portfolio-cash-recommendations"),
    ).toBeInTheDocument();

    // Other tabs unmounted
    expect(
      screen.queryByTestId("portfolio-exposure-card"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-stress-simulator"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-catalyst-radar"),
    ).not.toBeInTheDocument();
  });

  it("7. switches to Income & Events tab mounting PortfolioIncomeCard (when idle cash > 0) and PortfolioCatalystRadar", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("portfolio-tab-income"));

    expect(screen.getByTestId("portfolio-tab-income")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("portfolio-income-card")).toBeInTheDocument();
    expect(
      await screen.findByTestId("portfolio-catalyst-radar"),
    ).toBeInTheDocument();

    expect(
      screen.queryByTestId("portfolio-exposure-card"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-rebalance-card"),
    ).not.toBeInTheDocument();
  });

  it("8. hides PortfolioIncomeCard on Income & Events tab when idle cash is 0 while keeping PortfolioCatalystRadar visible", async () => {
    loadSampleHkUsPortfolio();
    setPortfolioIdleCash({ idleCashUsd: 0, idleCashHkd: 0 });
    render(<PortfolioCopilotPanel />);

    fireEvent.click(await screen.findByTestId("portfolio-tab-income"));

    expect(
      screen.queryByTestId("portfolio-income-card"),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByTestId("portfolio-catalyst-radar"),
    ).toBeInTheDocument();
  });

  it("9. fires playDeskSound('tick') strictly on tab change and stays silent when re-clicking the active tab", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => true);

    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const holdingsTab = await screen.findByTestId("portfolio-tab-holdings");
    const riskTab = screen.getByTestId("portfolio-tab-risk");
    const incomeTab = screen.getByTestId("portfolio-tab-income");

    soundSpy.mockClear();
    // Clicking already-active Holdings tab -> silent
    fireEvent.click(holdingsTab);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Risk & Stress -> 1 tick
    fireEvent.click(riskTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Re-clicking active Risk & Stress -> silent
    soundSpy.mockClear();
    fireEvent.click(riskTab);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Income & Events -> 1 tick
    fireEvent.click(incomeTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("10. supports WAI-ARIA keyboard navigation (ArrowRight, ArrowLeft, Home, End) across all 4 tabs", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const holdingsTab = await screen.findByTestId("portfolio-tab-holdings");
    holdingsTab.focus();

    fireEvent.keyDown(holdingsTab, { key: "ArrowRight" });
    expect(screen.getByTestId("portfolio-tab-risk")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(screen.getByTestId("portfolio-tab-risk"), {
      key: "End",
    });
    expect(screen.getByTestId("portfolio-tab-income")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(screen.getByTestId("portfolio-tab-income"), {
      key: "ArrowLeft",
    });
    expect(screen.getByTestId("portfolio-tab-rebalance")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(screen.getByTestId("portfolio-tab-rebalance"), {
      key: "Home",
    });
    expect(screen.getByTestId("portfolio-tab-holdings")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("11. smart cross-tab auto-switch: clicking Trim Sim on PortfolioExposureCard auto-switches to Rebalance & DCA with overweight ticker pre-loaded in Trim mode and smooth-scrolls", async () => {
    const scrollIntoViewMock = vi.fn();
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    try {
      // MSFT overweight > 30%
      upsertPortfolioHolding({
        ticker: "MSFT",
        shares: 100,
        avgCost: 420,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 20,
        avgCost: 130,
        currency: "USD",
      });
      setPortfolioIdleCash({ idleCashUsd: 10_000, idleCashHkd: 0 });

      render(<PortfolioCopilotPanel />);

      const trimSimBtn = await screen.findByTestId("exposure-trim-sim-btn");
      expect(screen.getByTestId("portfolio-tab-holdings")).toHaveAttribute(
        "aria-selected",
        "true",
      );

      fireEvent.click(trimSimBtn);

      expect(screen.getByTestId("portfolio-tab-rebalance")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(screen.getByTestId("portfolio-rebalance-card")).toBeInTheDocument();
      expect(screen.getByTestId("rebalance-holding-MSFT")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByTestId("rebalance-mode-trim")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
    } finally {
      HTMLElement.prototype.scrollIntoView = origScrollIntoView;
    }
  });

  it("12. smart cross-tab auto-switch: clicking Avg-Down Sim on PortfolioRecoveryStrip auto-switches from Risk & Stress to Rebalance & DCA in Add mode", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    // Wait for 1299.HK underwater live quote (HK$62 vs avg HK$68.50)
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-1299.HK")).toHaveTextContent(
        "HK$62.00",
      );
    });

    fireEvent.click(screen.getByTestId("portfolio-tab-risk"));
    const avgDownBtn = await screen.findByTestId("recovery-avg-down-1299.HK");

    fireEvent.click(avgDownBtn);

    expect(screen.getByTestId("portfolio-tab-rebalance")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("rebalance-holding-1299.HK")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-mode-add")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("13. clears stale rebalanceFocus highlight when manually switching away from Rebalance & DCA and returning", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-1299.HK")).toHaveTextContent(
        "HK$62.00",
      );
    });

    // Trigger cross-tab focus into Rebalance & DCA -> brushed-gold highlight ring active
    fireEvent.click(screen.getByTestId("portfolio-tab-risk"));
    fireEvent.click(await screen.findByTestId("recovery-avg-down-1299.HK"));
    expect(screen.getByTestId("portfolio-rebalance-card").className).toContain(
      "ring-[var(--al-gold)]/55",
    );

    // Manually switch to Holdings, then manually back to Rebalance & DCA -> no stale highlight replay
    fireEvent.click(screen.getByTestId("portfolio-tab-holdings"));
    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    expect(
      screen.getByTestId("portfolio-rebalance-card").className,
    ).not.toContain("ring-[var(--al-gold)]/55");
  });

  it("14. stays cleanly on Rebalance & DCA with 5s Undo reachable even when Trim 100% closes the sole holding", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 130,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 5_000, idleCashHkd: 0 });

    render(<PortfolioCopilotPanel />);
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent(
        "$150.00",
      );
    });

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    fireEvent.click(screen.getByTestId("rebalance-preset-trim-100"));
    fireEvent.click(screen.getByTestId("rebalance-apply-btn"));

    await waitFor(() => {
      expect(getPortfolioState().holdings).toHaveLength(0);
    });

    // Tab bar remains visible & stays cleanly on Rebalance & DCA while undo is active
    expect(screen.getByTestId("portfolio-workspace-tabs")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-tab-rebalance")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("portfolio-tab-holdings")).toBeDisabled();
    expect(screen.getByTestId("rebalance-undo-btn")).toBeInTheDocument();

    // Undo restores the holding and re-enables all 4 tabs
    fireEvent.click(screen.getByTestId("rebalance-undo-btn"));
    await waitFor(() => {
      expect(getPortfolioState().holdings).toHaveLength(1);
    });
    expect(screen.getByTestId("portfolio-tab-holdings")).not.toBeDisabled();
  });

  it("15. resets active tab cleanly to default Holdings on Clear + Load Sample HK/US Portfolio", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(await screen.findByTestId("portfolio-tab-income"));
    expect(screen.getByTestId("portfolio-tab-income")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.click(screen.getByTestId("portfolio-clear-btn"));
    expect(screen.getByTestId("portfolio-empty-state")).toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-workspace-tabs"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("portfolio-load-sample-btn"));
    expect(screen.getByTestId("portfolio-tab-holdings")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("portfolio-exposure-card")).toBeInTheDocument();
  });

  it("16. preserves top KPI currency toggle (HK$/US$) and master Hide $ privacy mask smoothly across tab transitions", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    // Switch currency to US$ and enable Hide $
    fireEvent.click(screen.getByTestId("portfolio-currency-toggle"));
    fireEvent.click(screen.getByTestId("portfolio-privacy-toggle-btn"));
    expect(screen.getByTestId("portfolio-kpi-total-value")).toHaveTextContent(
      "••••",
    );

    // Switch to Rebalance & DCA -> cash recommendation outlays remain masked
    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-rec-cost-9988.HK")).toHaveTextContent(
        /^Est\. ••••$/,
      );
    });

    // Switch to Income & Events -> displayCurrency US$ stays active
    fireEvent.click(screen.getByTestId("portfolio-tab-income"));
    expect(screen.getByTestId("portfolio-currency-toggle")).toHaveTextContent(
      "US$ Equiv",
    );
    expect(
      screen.getByTestId("portfolio-income-kpi-reserve").textContent,
    ).toMatch(/^US\$/);
  });

  it("17. concise copy diet trims header and Cash Deployment helper text to crisp 4-8 word labels while keeping every header action intact", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-kpi-strip")).toBeInTheDocument();
    });

    // Crisp header subtitle (<= 8 words)
    const headerSubtitle = screen.getByText(
      "Live stop coverage, P&L, and HK/US sizing.",
    );
    expect(headerSubtitle.textContent?.trim().split(/\s+/).length).toBeLessThanOrEqual(8);

    // Every single header interactive button remains 100% intact
    expect(screen.getByTestId("portfolio-currency-toggle")).toBeInTheDocument();
    expect(
      screen.getByTestId("portfolio-privacy-toggle-btn"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-import-csv-btn")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-export-csv-btn")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-copy-plan-btn")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-print-btn")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-clear-btn")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-share-card-btn")).toBeInTheDocument();

    // Crisp Cash Deployment subtitle (<= 8 words)
    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const cashSubtitle = screen.getByText(
      "Board-lot HKEX and US pullback ideas.",
    );
    expect(cashSubtitle.textContent?.trim().split(/\s+/).length).toBeLessThanOrEqual(8);
  });

  it("18. cuts initial Holdings tab visible desktop word count well below 450 words (<45% of combined 4-tab workspace)", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toHaveTextContent(
        "HK$395.00",
      );
      expect(screen.getByTestId("portfolio-exposure-card")).toBeInTheDocument();
    });

    const panel = screen.getByTestId("portfolio-copilot-panel");
    const holdingsWords = countVisibleDesktopWords(panel);
    expect(holdingsWords).toBeLessThan(450);

    // Measure secondary tab panels to verify progressive disclosure truly offloads >55% of copy
    fireEvent.click(screen.getByTestId("portfolio-tab-risk"));
    const riskPanelWords = countVisibleDesktopWords(
      screen.getByTestId("portfolio-tabpanel-risk"),
    );

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const rebalancePanelWords = countVisibleDesktopWords(
      screen.getByTestId("portfolio-tabpanel-rebalance"),
    );

    fireEvent.click(screen.getByTestId("portfolio-tab-income"));
    const incomePanelWords = countVisibleDesktopWords(
      screen.getByTestId("portfolio-tabpanel-income"),
    );

    const combinedWorkspaceWords =
      holdingsWords + riskPanelWords + rebalancePanelWords + incomePanelWords;
    expect(holdingsWords / combinedWorkspaceWords).toBeLessThan(0.45);
  });

  it("19. enforces al-print-hide print:hidden, mobile 390x844 wrap-safety (min-w-0 max-w-full flex-wrap), and zero nested interactive elements on the 4-tab bar", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const tablist = await screen.findByTestId("portfolio-workspace-tabs");
    expect(tablist).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    // Zero nested interactive controls inside any tab button
    expect(tablist.querySelectorAll("button button")).toHaveLength(0);
    expect(tablist.querySelectorAll("button a")).toHaveLength(0);
    expect(tablist.querySelectorAll("a button")).toHaveLength(0);

    for (const tab of within(tablist).getAllByRole("tab")) {
      expect(tab.className).toContain("min-w-0");
      expect(tab.className).toContain("max-w-full");
      expect(tab.textContent).not.toContain("✓✓");
    }
  });

  it("20. enforces hard craft invariants: zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, and zero setActiveTab in any useEffect", async () => {
    loadSampleHkUsPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-workspace-tabs")).toBeInTheDocument();
    });

    // Runtime DOM check across all 4 tabs
    for (const tabId of [
      "portfolio-tab-holdings",
      "portfolio-tab-risk",
      "portfolio-tab-rebalance",
      "portfolio-tab-income",
    ] as const) {
      fireEvent.click(screen.getByTestId(tabId));
      expect(container.innerHTML).not.toContain(FORBIDDEN_SURFACE_TOKEN);
      expect(container.innerHTML).not.toContain(FORBIDDEN_FILTER_TOKEN);
      expect(container.textContent).not.toContain("✓✓");
    }

    // Source-level audit on PortfolioCopilotPanel.tsx
    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/PortfolioCopilotPanel.tsx",
    );
    const sourceText = fs.readFileSync(sourcePath, "utf8");
    expect(sourceText).not.toContain(FORBIDDEN_SURFACE_TOKEN);
    expect(sourceText).not.toContain(FORBIDDEN_FILTER_TOKEN);

    const effectBodies: string[] = [];
    let searchIdx = 0;
    while (true) {
      const idx = sourceText.indexOf("useEffect(", searchIdx);
      if (idx === -1) break;
      let depth = 0;
      let endIdx = idx;
      for (let i = idx + "useEffect".length; i < sourceText.length; i += 1) {
        const ch = sourceText[i];
        if (ch === "(") depth += 1;
        else if (ch === ")") {
          depth -= 1;
          if (depth === 0) {
            endIdx = i + 1;
            break;
          }
        }
      }
      effectBodies.push(sourceText.slice(idx, endIdx));
      searchIdx = Math.max(endIdx, idx + 10);
    }

    expect(effectBodies.length).toBeGreaterThan(0);
    for (const body of effectBodies) {
      expect(body).not.toContain("setActiveTab");
    }
  });
});
