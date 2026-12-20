/**
 * Unit & integration tests for Cycle 28A:
 * Interactive Price Level Alerts Store, 1-Click TradeDisciplinePlanner Arming,
 * and Quiet AppNav Level Alerts Bell + Solid-Surface Popover.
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppNav } from "@/components/AppNav";
import {
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import * as api from "@/lib/api";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  evaluateLevelAlerts,
  removeLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";

let mockedPathname = "/tickers";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
}));

function renderPlanner(overrides: Partial<TradeDisciplinePlannerProps> = {}) {
  const props: TradeDisciplinePlannerProps = {
    ticker: "NVDA",
    currencyPrefix: "$",
    spot: 200,
    sma20: 195,
    sma50: 192,
    support: 190,
    resistance: 220,
    rsi14: 54.2,
    consensusSignal: "BULLISH",
    evidenceScorePct: 88,
    ...overrides,
  };
  return render(<TradeDisciplinePlanner {...props} />);
}

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  mockedPathname = "/tickers";
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1_700_000_000,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearAllLevelAlerts();
  vi.clearAllMocks();
});

describe("evaluateLevelAlerts & level-alerts-store", () => {
  it("evaluates triggered (below/above), approaching (<=2%), watching, and null spot, and sorts by urgency", () => {
    const rules: LevelAlertRule[] = [
      {
        id: "MSFT:target",
        ticker: "MSFT",
        kind: "target",
        label: "Base Target",
        price: 500,
        direction: "above",
        currencyPrefix: "$",
        createdAt: "2026-06-01T00:00:00Z",
      },
      {
        id: "AAPL:entry",
        ticker: "AAPL",
        kind: "entry",
        label: "Limit Entry",
        price: 200,
        direction: "below",
        currencyPrefix: "$",
        createdAt: "2026-06-01T00:00:00Z",
      },
      {
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Limit Entry",
        price: 150,
        direction: "below",
        currencyPrefix: "$",
        createdAt: "2026-06-01T00:00:00Z",
      },
      {
        id: "NVDA:target",
        ticker: "NVDA",
        kind: "target",
        label: "Base Target",
        price: 155,
        direction: "above",
        currencyPrefix: "$",
        createdAt: "2026-06-01T00:00:00Z",
      },
      {
        id: "0700.HK:stop",
        ticker: "0700.HK",
        kind: "stop",
        label: "Hard Stop",
        price: 500,
        direction: "below",
        currencyPrefix: "HK$",
        createdAt: "2026-06-01T00:00:00Z",
      },
      {
        id: "AVGO:target",
        ticker: "AVGO",
        kind: "target",
        label: "Base Target",
        price: 200,
        direction: "above",
        currencyPrefix: "$",
        createdAt: "2026-06-01T00:00:00Z",
      },
      {
        id: "META:entry",
        ticker: "META",
        kind: "entry",
        label: "Limit Entry",
        price: 600,
        direction: "below",
        currencyPrefix: "$",
        createdAt: "2026-06-01T00:00:00Z",
      },
    ];

    const spotByTicker = new Map<string, number>([
      ["MSFT", 450], // above 500 -> ((500 - 450)/500)*100 = 10% -> watching
      ["AAPL", 204], // below 200 -> ((204 - 200)/200)*100 = 2.0% -> approaching (boundary)
      ["NVDA", 148], // below 150 -> triggered; above 155 -> 4.52% -> watching
      ["0700.HK", 500], // below 500 (exact equality) -> triggered
      ["AVGO", 201], // above 200 -> triggered
      // META omitted -> null spot -> watching
    ]);

    const result = evaluateLevelAlerts(rules, spotByTicker);

    expect(result.totalCount).toBe(7);
    expect(result.triggeredCount).toBe(3);
    expect(result.approachingCount).toBe(1);

    // Triggered alerts come first (3 items), then approaching (1 item), then watching (3 items)
    expect(result.items.slice(0, 3).map((item) => item.status)).toEqual([
      "triggered",
      "triggered",
      "triggered",
    ]);
    expect(new Set(result.items.slice(0, 3).map((item) => item.id))).toEqual(
      new Set(["NVDA:entry", "0700.HK:stop", "AVGO:target"]),
    );

    const approachingItem = result.items[3];
    expect(approachingItem.id).toBe("AAPL:entry");
    expect(approachingItem.status).toBe("approaching");
    expect(approachingItem.distancePct).toBeCloseTo(2.0, 5);

    const watchingItems = result.items.slice(4);
    expect(watchingItems.map((item) => item.status)).toEqual([
      "watching",
      "watching",
      "watching",
    ]);

    const metaItem = watchingItems.find((item) => item.id === "META:entry");
    expect(metaItem?.spot).toBeNull();
    expect(metaItem?.distancePct).toBeNull();

    const msftItem = watchingItems.find((item) => item.id === "MSFT:target");
    expect(msftItem?.distancePct).toBeCloseTo(10.0, 5);
  });

  it("evaluates approaching for direction='above' when spot is within <=2% below target", () => {
    const rule: LevelAlertRule = {
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "Base Target",
      price: 200,
      direction: "above",
      currencyPrefix: "$",
      createdAt: "2026-06-01T00:00:00Z",
    };

    const near = evaluateLevelAlerts([rule], new Map([["NVDA", 197]]));
    expect(near.approachingCount).toBe(1);
    expect(near.items[0].status).toBe("approaching");
    expect(near.items[0].distancePct).toBeCloseTo(1.5, 5);

    const far = evaluateLevelAlerts([rule], new Map([["NVDA", 195]]));
    expect(far.approachingCount).toBe(0);
    expect(far.items[0].status).toBe("watching");
    expect(far.items[0].distancePct).toBeCloseTo(2.5, 5);
  });

  it("upserts alerts cleanly per ticker without duplicating when re-armed", () => {
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
    });
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
    });
    // Re-arm NVDA with updated prices -> must replace NVDA's 3 alerts, never duplicate
    armTickerPlanAlerts({
      ticker: "nvda",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 188,
      targetPrice: 225,
    });

    const stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];

    expect(stored).toHaveLength(6);
    const nvdaRules = stored.filter((r) => r.ticker === "NVDA");
    expect(nvdaRules).toHaveLength(3);
    expect(nvdaRules.find((r) => r.kind === "entry")?.price).toBe(195);
    expect(nvdaRules.find((r) => r.kind === "stop")?.price).toBe(188);
    expect(nvdaRules.find((r) => r.kind === "target")?.price).toBe(225);

    removeLevelAlert("0700.HK:stop");
    const afterRemove = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(afterRemove).toHaveLength(5);
    expect(afterRemove.some((r) => r.id === "0700.HK:stop")).toBe(false);
  });
});

describe("TradeDisciplinePlanner 1-click Arm Level Alerts", () => {
  it("arms 3 alerts (Entry, Stop, Target), persists to localStorage, updates to Alerts Armed (3), and toggles off cleanly", () => {
    renderPlanner();

    const armBtn = screen.getByTestId("trade-planner-arm-alerts-btn");
    expect(armBtn).toHaveTextContent("Arm Level Alerts");
    expect(armBtn).toHaveAttribute("aria-pressed", "false");

    // 1. Arm alerts in one click
    fireEvent.click(armBtn);

    expect(armBtn).toHaveTextContent("Alerts Armed (3)");
    expect(armBtn).toHaveAttribute("aria-pressed", "true");
    expect(armBtn).toHaveAttribute("data-armed", "true");

    const storedRaw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
    expect(storedRaw).not.toBeNull();
    const stored = JSON.parse(storedRaw ?? "[]") as LevelAlertRule[];
    expect(stored).toHaveLength(3);

    const entry = stored.find((r) => r.kind === "entry");
    const stop = stored.find((r) => r.kind === "stop");
    const target = stored.find((r) => r.kind === "target");

    expect(entry).toMatchObject({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      price: 200,
      direction: "below",
      currencyPrefix: "$",
    });
    expect(stop).toMatchObject({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      price: 190,
      direction: "below",
      currencyPrefix: "$",
    });
    expect(target).toMatchObject({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      price: 220,
      direction: "above",
      currencyPrefix: "$",
    });

    // 2. Clicking again disarms NVDA alerts cleanly
    fireEvent.click(armBtn);

    expect(armBtn).toHaveTextContent("Arm Level Alerts");
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
  });
});

describe("AppNav quiet Level Alerts bell & solid-surface popover", () => {
  it("renders nav-alerts-bell without QueryClientProvider, shows empty state, and closes on Escape / outside click", () => {
    render(<AppNav />);

    const bell = screen.getByTestId("nav-alerts-bell");
    expect(bell).toHaveAttribute("aria-label", "Price level alerts");
    expect(bell).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("nav-alerts-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-alerts-status-dot")).not.toBeInTheDocument();

    // Open popover -> solid surface (never backdrop-blur / al-glass)
    fireEvent.click(bell);
    expect(bell).toHaveAttribute("aria-expanded", "true");

    const popover = screen.getByTestId("nav-alerts-popover");
    expect(popover).toBeInTheDocument();
    expect(popover.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(popover.className).not.toContain("backdrop-blur");
    expect(popover.className).not.toContain("al-glass");

    expect(
      within(popover).getByText(
        /No price alerts armed yet\. Open any stock's Sleep-Well Trade Plan to arm Entry, Stop, and Target alerts in one click\./i,
      ),
    ).toBeInTheDocument();

    const deskLink = within(popover).getByRole("link", {
      name: /Open Decision Desk →/i,
    });
    expect(deskLink).toHaveAttribute("href", "/tickers");

    // No network call when 0 alerts are armed
    expect(api.fetchMarketQuotes).not.toHaveBeenCalled();

    // Closes on Escape
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("nav-alerts-popover")).not.toBeInTheDocument();

    // Re-open and close on outside click
    fireEvent.click(bell);
    expect(screen.getByTestId("nav-alerts-popover")).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId("nav-alerts-popover")).not.toBeInTheDocument();
  });

  it("displays armed alerts with live status evaluation, supports individual dismiss & Clear all, and stays synced with TradeDisciplinePlanner", async () => {
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_700_000_000,
      count: 1,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["us_technology"],
          price: 198, // <= 200 entry (Triggered), ~4.2% above 190 stop (Watching), ~10% below 220 target (Watching)
          change_1d_pct: -1.2,
          change_1w_pct: 2.1,
          volume: 42_000_000,
          error: null,
        },
      ],
    });

    // Render BOTH AppNav (no QueryClientProvider!) and TradeDisciplinePlanner side by side
    render(
      <div>
        <AppNav />
        <TradeDisciplinePlanner
          ticker="NVDA"
          currencyPrefix="$"
          spot={200}
          sma20={195}
          sma50={192}
          support={190}
          resistance={220}
          rsi14={54.2}
          consensusSignal="BULLISH"
          evidenceScorePct={88}
        />
      </div>,
    );

    // Arm alerts from TradeDisciplinePlanner -> AppNav bell badge updates reactively to 3
    fireEvent.click(screen.getByTestId("trade-planner-arm-alerts-btn"));
    expect(screen.getByTestId("nav-alerts-badge")).toHaveTextContent("3");

    // Open AppNav popover -> fetches US quotes and evaluates live alert statuses
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
      expect(within(popover).getByText("Triggered")).toBeInTheDocument();
    });

    // Status dot appears once an alert is triggered/approaching
    expect(screen.getByTestId("nav-alerts-status-dot")).toBeInTheDocument();

    // Ticker links point to /tickers?ticker=NVDA and levels render cleanly
    const tickerLinks = within(popover).getAllByRole("link", { name: "NVDA" });
    expect(tickerLinks).toHaveLength(3);
    for (const link of tickerLinks) {
      expect(link).toHaveAttribute("href", "/tickers?ticker=NVDA");
    }
    expect(within(popover).getByText("Entry")).toBeInTheDocument();
    expect(within(popover).getByText("Stop")).toBeInTheDocument();
    expect(within(popover).getByText("Target")).toBeInTheDocument();
    expect(within(popover).getByText("≤ $200.00")).toBeInTheDocument();
    expect(within(popover).getByText("≤ $190.00")).toBeInTheDocument();
    expect(within(popover).getByText("≥ $220.00")).toBeInTheDocument();

    // Dismiss individual alert -> badge drops to 2 and TradeDisciplinePlanner updates to Alerts Armed (2)
    fireEvent.click(screen.getByTestId("nav-alert-dismiss-NVDA:entry"));
    expect(screen.queryByTestId("nav-alert-row-NVDA:entry")).not.toBeInTheDocument();
    expect(screen.getByTestId("nav-alerts-badge")).toHaveTextContent("2");
    expect(screen.getByTestId("trade-planner-arm-alerts-btn")).toHaveTextContent(
      "Alerts Armed (2)",
    );

    // Clear all -> returns to empty state, clears badge, and TradeDisciplinePlanner flips back to Arm Level Alerts
    fireEvent.click(screen.getByTestId("nav-alerts-clear-all"));
    expect(screen.queryByTestId("nav-alerts-badge")).not.toBeInTheDocument();
    expect(screen.getByTestId("trade-planner-arm-alerts-btn")).toHaveTextContent(
      "Arm Level Alerts",
    );
    expect(
      within(screen.getByTestId("nav-alerts-popover")).getByText(
        /No price alerts armed yet/i,
      ),
    ).toBeInTheDocument();
  });

  it("handles fetchMarketQuotes failures gracefully without crashing and keeps alerts in Watching state", async () => {
    vi.mocked(api.fetchMarketQuotes).mockRejectedValue(new Error("offline"));

    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
    });

    render(<AppNav />);

    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
    });

    const watchingPills = within(popover).getAllByText("Watching");
    expect(watchingPills).toHaveLength(3);
    expect(within(popover).getByText("≤ HK$520.00")).toBeInTheDocument();
  });
});
