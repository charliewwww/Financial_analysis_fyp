/**
 * Unit & integration tests for Cycle 28A:
 * Interactive Price Level Alerts Store, 1-Click TradeDisciplinePlanner Arming,
 * and Quiet AppNav Level Alerts Bell + Solid-Surface Popover.
 */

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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AppNav,
  buildLevelAlertsChecklistMarkdown,
  computeAlertProximityPct,
  computeRearmPrice,
  normalizeQuickAlertTicker,
} from "@/components/AppNav";
import { MobileNav } from "@/components/MobileNav";
import {
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import * as api from "@/lib/api";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import {
  LEVEL_ALERTS_CHANGE_EVENT,
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  evaluateLevelAlerts,
  removeLevelAlert,
  upsertSingleLevelAlert,
  type LevelAlertDirection,
  type LevelAlertKind,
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
  setDeskSoundEnabled(false);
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

  it("marks >20% divergent quotes (armedSpot: 196.40, spot: 141.22) as watching with quoteDiverged: true instead of firing false triggered alarms, while live quotes within 20% trigger accurately", () => {
    const armed = armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 188.5,
      entryLabel: "Entry (20d SMA)",
      stopPrice: 180,
      targetPrice: 215,
      armedSpot: 196.4,
    });

    expect(armed).toHaveLength(3);
    for (const rule of armed) {
      expect(rule.armedSpot).toBe(196.4);
    }

    // Demo/sandbox feed diverges by 28.1% ($141.22 vs $196.40) -> NEVER fire false red stop alarm
    const diverged = evaluateLevelAlerts(armed, new Map([["NVDA", 141.22]]));
    expect(diverged.totalCount).toBe(3);
    expect(diverged.triggeredCount).toBe(0);
    expect(diverged.approachingCount).toBe(0);
    for (const item of diverged.items) {
      expect(item.status).toBe("watching");
      expect(item.quoteDiverged).toBe(true);
      expect(item.distancePct).toBeNull();
      expect(item.spot).toBe(141.22);
      expect(item.armedSpot).toBe(196.4);
    }

    // Exact armed spot ($196.40) -> 0% divergence, all levels cleanly Watching (zero instant trigger)
    const atAnchor = evaluateLevelAlerts(armed, new Map([["NVDA", 196.4]]));
    expect(atAnchor.triggeredCount).toBe(0);
    expect(atAnchor.items.every((item) => !item.quoteDiverged)).toBe(true);
    expect(atAnchor.items.every((item) => item.status === "watching")).toBe(true);

    // Genuine live pullback within 20% ($187.00 -> -4.8%) triggers Entry accurately
    const pullback = evaluateLevelAlerts(armed, new Map([["NVDA", 187]]));
    expect(pullback.triggeredCount).toBe(1);
    expect(pullback.items.every((item) => !item.quoteDiverged)).toBe(true);
    expect(pullback.items.find((item) => item.kind === "entry")?.status).toBe("triggered");
    expect(pullback.items.find((item) => item.kind === "stop")?.status).toBe("watching");

    // Genuine stop breach within 20% ($178.00 -> -9.4%) triggers Entry & Stop accurately
    const stopHit = evaluateLevelAlerts(armed, new Map([["NVDA", 178]]));
    expect(stopHit.triggeredCount).toBe(2);
    expect(stopHit.items.every((item) => !item.quoteDiverged)).toBe(true);
    expect(stopHit.items.find((item) => item.kind === "stop")?.status).toBe("triggered");
  });

  it("upserts single scale-out alerts via upsertSingleLevelAlert without clobbering ticker entry/stop/target rules, fires LEVEL_ALERTS_CHANGE_EVENT, rejects invalid inputs, and formats cleanly in buildLevelAlertsChecklistMarkdown", () => {
    // Seed standard plan alerts for NVDA first
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      entryLabel: "Entry (20d SMA)",
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });

    const onAlertsChange = vi.fn();
    window.addEventListener(LEVEL_ALERTS_CHANGE_EVENT, onAlertsChange);

    try {
      // 1. Create NVDA:target-2r without removing entry/stop/target
      const created2r = upsertSingleLevelAlert({
        id: "NVDA:target-2r",
        ticker: " nvda ",
        kind: "target",
        label: "2R Core trim",
        price: 220.456,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 200,
      });

      expect(created2r).toMatchObject({
        id: "NVDA:target-2r",
        ticker: "NVDA",
        kind: "target",
        label: "2R Core trim",
        price: 220.46,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 200,
      });
      expect(onAlertsChange).toHaveBeenCalledTimes(1);

      let stored = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(stored).toHaveLength(4);
      expect(stored[0]?.id).toBe("NVDA:target-2r");
      expect(stored.map((r) => r.id)).toEqual([
        "NVDA:target-2r",
        "NVDA:entry",
        "NVDA:stop",
        "NVDA:target",
      ]);

      // 2. Replace NVDA:target-2r by id (no duplicates, keeps sibling rules) + add NVDA:target-3r + 0700.HK:target-1r
      const updated2r = upsertSingleLevelAlert({
        id: "NVDA:target-2r",
        ticker: "NVDA",
        kind: "target",
        label: "2R Core trim",
        price: 225,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 200,
      });
      expect(updated2r?.price).toBe(225);

      const created3r = upsertSingleLevelAlert({
        id: "NVDA:target-3r",
        ticker: "NVDA",
        kind: "target",
        label: "3R Runner",
        price: 230,
        direction: "above",
        armedSpot: 200,
      });
      expect(created3r?.currencyPrefix).toBe("$");

      const createdHk1r = upsertSingleLevelAlert({
        id: "0700.HK:target-1r",
        ticker: "0700.hk",
        kind: "target",
        label: "1R Move stop to BE",
        price: 545,
        direction: "above",
        armedSpot: 520,
      });
      expect(createdHk1r).toMatchObject({
        id: "0700.HK:target-1r",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        price: 545,
      });
      expect(onAlertsChange).toHaveBeenCalledTimes(4);

      stored = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(stored).toHaveLength(6);
      expect(stored.filter((r) => r.id === "NVDA:target-2r")).toHaveLength(1);
      expect(stored.find((r) => r.id === "NVDA:target-2r")?.price).toBe(225);
      expect(stored.some((r) => r.id === "NVDA:entry")).toBe(true);
      expect(stored.some((r) => r.id === "NVDA:stop")).toBe(true);
      expect(stored.some((r) => r.id === "NVDA:target")).toBe(true);

      // 3. Invalid inputs return null and neither mutate storage nor fire change event
      expect(
        upsertSingleLevelAlert({
          id: "   ",
          ticker: "NVDA",
          kind: "target",
          label: "2R Core trim",
          price: 220,
          direction: "above",
        }),
      ).toBeNull();
      expect(
        upsertSingleLevelAlert({
          id: "NVDA:bad-ticker",
          ticker: "   ",
          kind: "target",
          label: "2R Core trim",
          price: 220,
          direction: "above",
        }),
      ).toBeNull();
      expect(
        upsertSingleLevelAlert({
          id: "NVDA:bad-kind",
          ticker: "NVDA",
          kind: "invalid" as LevelAlertKind,
          label: "2R Core trim",
          price: 220,
          direction: "above",
        }),
      ).toBeNull();
      expect(
        upsertSingleLevelAlert({
          id: "NVDA:bad-dir",
          ticker: "NVDA",
          kind: "target",
          label: "2R Core trim",
          price: 220,
          direction: "sideways" as LevelAlertDirection,
        }),
      ).toBeNull();
      expect(
        upsertSingleLevelAlert({
          id: "NVDA:zero-price",
          ticker: "NVDA",
          kind: "target",
          label: "2R Core trim",
          price: 0,
          direction: "above",
        }),
      ).toBeNull();
      expect(
        upsertSingleLevelAlert({
          id: "NVDA:neg-price",
          ticker: "NVDA",
          kind: "target",
          label: "2R Core trim",
          price: -12,
          direction: "above",
        }),
      ).toBeNull();
      expect(
        upsertSingleLevelAlert({
          id: "NVDA:nan-price",
          ticker: "NVDA",
          kind: "target",
          label: "2R Core trim",
          price: Number.NaN,
          direction: "above",
        }),
      ).toBeNull();
      expect(
        upsertSingleLevelAlert({
          id: "NVDA:tiny-price",
          ticker: "NVDA",
          kind: "target",
          label: "2R Core trim",
          price: 0.001,
          direction: "above",
        }),
      ).toBeNull();
      expect(onAlertsChange).toHaveBeenCalledTimes(4);

      // 4. Scale-out rungs evaluate & render cleanly in broker-ready Markdown checklist
      const evaluated = evaluateLevelAlerts(
        stored,
        new Map([
          ["NVDA", 200],
          ["0700.HK", 520],
        ]),
      );
      const md = buildLevelAlertsChecklistMarkdown(evaluated);
      expect(md).toContain(
        "# MarketPulse Armed Price Level Alerts (6 active · 0 triggered)",
      );
      expect(md).toContain(
        "| NVDA | 2R Core trim | >= $225.00 | $200.00 | Armed (+12.5%) |",
      );
      expect(md).toContain(
        "| NVDA | 3R Runner | >= $230.00 | $200.00 | Armed (+15.0%) |",
      );
      expect(md).toContain(
        "| 0700.HK | 1R Move stop to BE | >= HK$545.00 | HK$520.00 | Armed (+4.8%) |",
      );
    } finally {
      window.removeEventListener(LEVEL_ALERTS_CHANGE_EVENT, onAlertsChange);
    }
  });
});

describe("TradeDisciplinePlanner 1-click Arm Level Alerts", () => {
  it("arms 3 alerts (Entry strictly below Spot via 20d SMA, Stop, Target), persists armedSpot to localStorage, updates to Alerts Armed (3), and toggles off cleanly", () => {
    renderPlanner();

    const armBtn = screen.getByTestId("trade-planner-arm-alerts-btn");
    expect(armBtn).toHaveTextContent("Arm Level Alerts");
    expect(armBtn).toHaveAttribute("aria-pressed", "false");

    // 1. Arm alerts in one click from default Spot ($200) -> uses sma20 ($195) for Entry alert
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
      label: "Entry (20d SMA)",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    expect(entry!.price).toBeLessThan(200);
    expect(stop).toMatchObject({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      price: 190,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    expect(target).toMatchObject({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      price: 220,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 200,
    });

    // 2. Clicking again disarms NVDA alerts cleanly
    fireEvent.click(armBtn);

    expect(armBtn).toHaveTextContent("Arm Level Alerts");
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
  });

  it("falls back to -1% pullback or entry/stop midpoint when arming from Spot without a valid sma20, and keeps exact entryPrice for explicit 20d/50d SMA anchors", () => {
    // 1. sma20 above Spot -> uses -1% pullback (196.40 * 0.99 = 194.44)
    renderPlanner({
      spot: 196.4,
      sma20: 202,
      sma50: 185,
      support: 180,
      resistance: 220,
    });
    fireEvent.click(screen.getByTestId("trade-planner-arm-alerts-btn"));
    let stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    let entry = stored.find((r) => r.kind === "entry");
    expect(entry?.price).toBe(194.44);
    expect(entry?.armedSpot).toBe(196.4);

    // 2. Tight stop (< 1% below Spot) with no sma20 -> uses midpoint between Spot (100) and Stop (99.50) = 99.75
    cleanup();
    clearAllLevelAlerts();
    renderPlanner({
      spot: 100,
      sma20: null,
      sma50: null,
      support: 99.5,
      resistance: 108,
    });
    fireEvent.click(screen.getByTestId("trade-planner-arm-alerts-btn"));
    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    entry = stored.find((r) => r.kind === "entry");
    expect(entry?.price).toBe(99.75);
    expect(entry?.armedSpot).toBe(100);

    // 3. Explicit 50d SMA anchor keeps plan.entryPrice exact ($192.00)
    cleanup();
    clearAllLevelAlerts();
    renderPlanner({
      spot: 200,
      sma20: 195,
      sma50: 192,
      support: 190,
      resistance: 220,
    });
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "50d SMA" }));
    fireEvent.click(screen.getByTestId("trade-planner-arm-alerts-btn"));
    stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    entry = stored.find((r) => r.kind === "entry");
    expect(entry?.price).toBe(192);
    expect(entry?.armedSpot).toBe(200);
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
    expect(popover.parentElement).toBe(document.body);
    expect(popover.className).toContain("fixed");
    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    expect(popover.className).toContain("opacity-100");
    expect(popover.className).not.toContain("al-surface-card");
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
    expect(within(popover).queryByTestId("nav-alerts-copy-btn")).not.toBeInTheDocument();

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
          price: 194, // <= 195 entry (Triggered), ~2.1% above 190 stop (Watching), ~11.8% below 220 target (Watching)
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
    expect(within(popover).getByText("≤ $195.00")).toBeInTheDocument();
    expect(within(popover).getByText("≤ $190.00")).toBeInTheDocument();
    expect(within(popover).getByText("≥ $220.00")).toBeInTheDocument();

    // Clicking inside the portaled popover does not close it (outside-click ignores popoverRef)
    fireEvent.mouseDown(popover);
    expect(screen.getByTestId("nav-alerts-popover")).toBeInTheDocument();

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

  it("portals nav-alerts-popover into document.body with solid opaque surface and shows calm divergent-quote caption without false red alarm", async () => {
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_700_000_000,
      count: 1,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["us_technology"],
          price: 141.22, // 28.1% below armedSpot 196.40 -> divergent sandbox quote
          change_1d_pct: -0.5,
          change_1w_pct: 1.0,
          volume: 30_000_000,
          error: null,
        },
      ],
    });

    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 188.5,
      entryLabel: "Entry (20d SMA)",
      stopPrice: 180,
      targetPrice: 215,
      armedSpot: 196.4,
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));

    const popover = screen.getByTestId("nav-alerts-popover");
    expect(popover.parentElement).toBe(document.body);
    expect(popover.style.position).toBe("fixed");
    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    expect(popover.className).toContain("opacity-100");
    expect(popover.className).not.toContain("al-surface-card");
    expect(popover.className).not.toContain("backdrop-blur");
    expect(popover.className).not.toContain("al-glass");

    // Inner alert rows also use 100% solid opaque hex surfaces (never translucent al-surface-card)
    const entryRow = screen.getByTestId("nav-alert-row-NVDA:entry");
    expect(entryRow.className).toContain("bg-slate-50");
    expect(entryRow.className).toContain("dark:bg-[#1e293b]");
    expect(entryRow.className).not.toContain("al-surface-card");
    expect(entryRow.className).not.toContain("backdrop-blur");
    expect(popover.innerHTML).not.toContain("al-surface-card");
    expect(popover.innerHTML).not.toContain("backdrop-blur");

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
      expect(
        within(popover).getAllByText("Plan anchor $196.40 · quote feed differs"),
      ).toHaveLength(3);
    });

    // Zero false red Triggered alarm & all pills remain calm Watching
    expect(within(popover).queryByText("Triggered")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-alerts-status-dot")).not.toBeInTheDocument();
    expect(within(popover).getAllByText("Watching")).toHaveLength(3);
  });

  it("renders nav-alerts-copy-btn only when alerts are armed, copies broker-ready Markdown checklist with TRIGGERED vs Armed status, flips to emerald ✓ Copied, and handles headless clipboard rejection", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1_700_000_000,
        count: 2,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 141.0,
            change_1d_pct: 0.4,
            change_1w_pct: 1.9,
            volume: 42_000_000,
            error: null,
          },
          {
            ticker: "MSFT",
            sectors: ["us_technology"],
            price: 410.0,
            change_1d_pct: -0.8,
            change_1w_pct: 0.3,
            volume: 21_000_000,
            error: null,
          },
        ],
      });

      // Pure helper check against broker-ready checklist spec
      const pureEval = evaluateLevelAlerts(
        [
          {
            id: "NVDA:entry",
            ticker: "NVDA",
            kind: "entry",
            label: "Entry (20d SMA)",
            price: 139.31,
            direction: "below",
            currencyPrefix: "$",
            createdAt: "2026-06-01T00:00:00Z",
            armedSpot: 141.0,
          },
          {
            id: "MSFT:entry",
            ticker: "MSFT",
            kind: "entry",
            label: "Limit Entry",
            price: 415.0,
            direction: "below",
            currencyPrefix: "$",
            createdAt: "2026-06-01T00:00:00Z",
            armedSpot: 420.0,
          },
        ],
        new Map([
          ["NVDA", 141.0],
          ["MSFT", 410.0],
        ]),
      );
      const pureMd = buildLevelAlertsChecklistMarkdown(pureEval);
      expect(pureMd).toContain(
        "# MarketPulse Armed Price Level Alerts (2 active · 1 triggered)",
      );
      expect(pureMd).toContain("| Ticker | Level | Trigger | Spot | Status |");
      expect(pureMd).toContain(
        "| MSFT | Limit Entry | <= $415.00 | $410.00 | TRIGGERED |",
      );
      expect(pureMd).toContain(
        "| NVDA | Entry (20d SMA) | <= $139.31 | $141.00 | Armed (-1.2%) |",
      );
      expect(pureMd).toContain(
        "> Generated by MarketPulse · Set brokerage price alerts before market open.",
      );

      // 1. With 0 alerts armed -> nav-alerts-copy-btn is hidden
      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      expect(screen.queryByTestId("nav-alerts-copy-btn")).not.toBeInTheDocument();

      // 2. Arm NVDA + MSFT alerts -> Copy Alerts button appears in popover
      act(() => {
        armTickerPlanAlerts({
          ticker: "NVDA",
          currencyPrefix: "$",
          entryPrice: 139.31,
          entryLabel: "Entry (20d SMA)",
          stopPrice: 132.0,
          targetPrice: 155.0,
          armedSpot: 141.0,
        });
        armTickerPlanAlerts({
          ticker: "MSFT",
          currencyPrefix: "$",
          entryPrice: 415.0,
          entryLabel: "Limit Entry",
          stopPrice: 395.0,
          targetPrice: 445.0,
          armedSpot: 420.0,
        });
      });

      const popover = screen.getByTestId("nav-alerts-popover");
      await waitFor(() => {
        expect(within(popover).getByText("Triggered")).toBeInTheDocument();
      });

      const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");
      expect(copyBtn.className).toContain("al-chip-btn");
      expect(copyBtn).toHaveTextContent("Copy Alerts");

      // 3. Click Copy Alerts -> writes structured Markdown checklist & flips to emerald ✓ Copied
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });

      const copiedMarkdown = writeText.mock.calls[0]?.[0] as string;
      expect(copiedMarkdown).toContain(
        "# MarketPulse Armed Price Level Alerts (6 active · 1 triggered)",
      );
      expect(copiedMarkdown).toContain("| Ticker | Level | Trigger | Spot | Status |");
      expect(copiedMarkdown).toContain(
        "| MSFT | Limit Entry | <= $415.00 | $410.00 | TRIGGERED |",
      );
      expect(copiedMarkdown).toContain(
        "| NVDA | Entry (20d SMA) | <= $139.31 | $141.00 | Armed (-1.2%) |",
      );
      expect(copiedMarkdown).toContain(
        "| NVDA | Base Target | >= $155.00 | $141.00 | Armed (+9.9%) |",
      );
      expect(copiedMarkdown).toContain(
        "> Generated by MarketPulse · Set brokerage price alerts before market open.",
      );
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // 4. Clear all -> hides nav-alerts-copy-btn cleanly when 0 alerts exist
      fireEvent.click(within(popover).getByTestId("nav-alerts-clear-all"));
      expect(
        within(popover).queryByTestId("nav-alerts-copy-btn"),
      ).not.toBeInTheDocument();

      // 5. Headless clipboard rejection fallback still flips cleanly without throwing
      writeText.mockRejectedValueOnce(new Error("NotAllowedError"));
      act(() => {
        armTickerPlanAlerts({
          ticker: "NVDA",
          currencyPrefix: "$",
          entryPrice: 139.31,
          entryLabel: "Entry (20d SMA)",
          stopPrice: 132.0,
          targetPrice: 155.0,
          armedSpot: 141.0,
        });
      });

      const fallbackBtn = within(popover).getByTestId("nav-alerts-copy-btn");
      fireEvent.click(fallbackBtn);
      await waitFor(() => {
        expect(fallbackBtn).toHaveTextContent("✓ Copied");
      });
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });
});

describe("MobileNav commuter Level Alerts access", () => {
  it("shows warm-gold count badge on menu trigger and surfaces armed alerts in mobile-nav-alerts-section with ticker links, individual dismiss, and Clear all", async () => {
    // 1. With 0 alerts armed: no badge and no mobile-nav-alerts-section in drawer
    render(<MobileNav />);
    expect(screen.queryByTestId("mobile-nav-alerts-badge")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.queryByTestId("mobile-nav-alerts-section")).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });

    // 2. Arm HKEX alerts -> badge updates reactively to 3 and drawer displays mobile-nav-alerts-section
    act(() => {
      armTickerPlanAlerts({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        entryPrice: 510,
        entryLabel: "Entry (20d SMA)",
        stopPrice: 495,
        targetPrice: 570,
        armedSpot: 520,
      });
    });

    expect(screen.getByTestId("mobile-nav-alerts-badge")).toHaveTextContent("3");
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
    });

    const section = screen.getByTestId("mobile-nav-alerts-section");
    expect(section).toBeInTheDocument();
    const tickerLinks = within(section).getAllByRole("link", { name: "0700.HK" });
    expect(tickerLinks).toHaveLength(3);
    for (const link of tickerLinks) {
      expect(link).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    }
    expect(within(section).getByText("≤ HK$510.00")).toBeInTheDocument();
    expect(within(section).getByText("≤ HK$495.00")).toBeInTheDocument();
    expect(within(section).getByText("≥ HK$570.00")).toBeInTheDocument();

    // 3. Individual dismiss drops badge to 2
    fireEvent.click(screen.getByTestId("mobile-nav-alert-dismiss-0700.HK:entry"));
    expect(screen.queryByTestId("mobile-nav-alert-row-0700.HK:entry")).not.toBeInTheDocument();
    expect(screen.getByTestId("mobile-nav-alerts-badge")).toHaveTextContent("2");

    // 4. Clear all removes section and badge cleanly
    fireEvent.click(screen.getByTestId("mobile-nav-alerts-clear-all"));
    expect(screen.queryByTestId("mobile-nav-alerts-section")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mobile-nav-alerts-badge")).not.toBeInTheDocument();
  });

  it("uses solid opaque #mobile-nav-drawer surface, renders mobile-nav-alerts-copy-btn when alerts are armed, copies broker-ready Markdown checklist, flips to emerald ✓ Copied, and resets cleanly on Clear all", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1_700_000_000,
        count: 1,
        rows: [
          {
            ticker: "0700.HK",
            sectors: ["hk_china_tech"],
            price: 505, // <= 510 entry (Triggered), > 495 stop (Watching), < 570 target (Watching)
            change_1d_pct: -1.1,
            change_1w_pct: 1.4,
            volume: 18_000_000,
            error: null,
          },
        ],
      });

      // 1. Open drawer with 0 alerts -> verify solid opaque surface & no copy button
      render(<MobileNav />);
      fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));

      const drawer = document.getElementById("mobile-nav-drawer");
      expect(drawer).not.toBeNull();
      expect(drawer!.className).toContain("bg-white");
      expect(drawer!.className).toContain("dark:bg-[#161e2e]");
      expect(drawer!.className).toContain("opacity-100");
      expect(drawer!.className).not.toContain("backdrop-blur");
      expect(drawer!.className).not.toContain("al-glass");
      expect(drawer!.style.opacity).toBe("1");
      expect(drawer!.style.isolation).toBe("isolate");
      expect(
        screen.queryByTestId("mobile-nav-alerts-copy-btn"),
      ).not.toBeInTheDocument();

      // 2. Arm HKEX alerts -> mobile-nav-alerts-copy-btn appears beside Clear all
      act(() => {
        armTickerPlanAlerts({
          ticker: "0700.HK",
          currencyPrefix: "HK$",
          entryPrice: 510,
          entryLabel: "Entry (20d SMA)",
          stopPrice: 495,
          targetPrice: 570,
          armedSpot: 520,
        });
      });

      const section = screen.getByTestId("mobile-nav-alerts-section");
      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
        expect(within(section).getByText("Triggered")).toBeInTheDocument();
      });

      const copyBtn = within(section).getByTestId("mobile-nav-alerts-copy-btn");
      expect(copyBtn).toHaveAttribute(
        "aria-label",
        "Copy armed price level alerts",
      );
      expect(copyBtn).toHaveTextContent("Copy");

      // 3. Click Copy -> writes broker-ready Markdown checklist & flips to emerald ✓ Copied
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(copyBtn).toHaveTextContent("✓ Copied");
        expect(copyBtn).toHaveAttribute(
          "aria-label",
          "Copied armed price level alerts",
        );
      });

      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      const copiedMarkdown = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMarkdown).toContain(
        "# MarketPulse Armed Price Level Alerts (3 active · 1 triggered)",
      );
      expect(copiedMarkdown).toContain(
        "| Ticker | Level | Trigger | Spot | Status |",
      );
      expect(copiedMarkdown).toContain(
        "| 0700.HK | Entry (20d SMA) | <= HK$510.00 | HK$505.00 | TRIGGERED |",
      );
      expect(copiedMarkdown).toContain(
        "> Generated by MarketPulse · Set brokerage price alerts before market open.",
      );

      // 4. Clear all resets copied state cleanly & removes alerts section
      fireEvent.click(within(section).getByTestId("mobile-nav-alerts-clear-all"));
      expect(
        screen.queryByTestId("mobile-nav-alerts-section"),
      ).not.toBeInTheDocument();

      // 5. Re-arm and verify headless clipboard rejection fallback still flips to ✓ Copied
      writeText.mockRejectedValueOnce(new Error("NotAllowedError"));
      act(() => {
        armTickerPlanAlerts({
          ticker: "0700.HK",
          currencyPrefix: "HK$",
          entryPrice: 510,
          entryLabel: "Entry (20d SMA)",
          stopPrice: 495,
          targetPrice: 570,
          armedSpot: 520,
        });
      });

      const fallbackBtn = screen.getByTestId("mobile-nav-alerts-copy-btn");
      expect(fallbackBtn).toHaveTextContent("Copy");
      expect(fallbackBtn).toHaveAttribute(
        "aria-label",
        "Copy armed price level alerts",
      );
      fireEvent.click(fallbackBtn);

      await waitFor(() => {
        expect(fallbackBtn).toHaveTextContent("✓ Copied");
        expect(fallbackBtn).toHaveAttribute(
          "aria-label",
          "Copied armed price level alerts",
        );
      });
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("syncs 1-click Profit Ladder scale-out rung alerts live across TradeDisciplinePlanner, AppNav nav-alerts-bell, and MobileNav", () => {
    render(
      <div>
        <AppNav />
        <MobileNav />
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

    const arm2rBtn = screen.getByTestId("planner-r-ladder-arm-2r");
    expect(arm2rBtn).toHaveTextContent("Arm");
    expect(screen.queryByTestId("nav-alerts-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mobile-nav-alerts-badge")).not.toBeInTheDocument();

    // Arm 2R scale-out target -> AppNav bell & MobileNav badges both jump to 1 live
    fireEvent.click(arm2rBtn);
    expect(arm2rBtn).toHaveTextContent("✓ Armed");
    expect(screen.getByTestId("nav-alerts-badge")).toHaveTextContent("1");
    expect(screen.getByTestId("mobile-nav-alerts-badge")).toHaveTextContent("1");

    // Open AppNav popover and verify row + live dismiss syncs TradeDisciplinePlanner back to Arm
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    const row2r = within(popover).getByTestId("nav-alert-row-NVDA:target-2r");
    expect(row2r).toHaveTextContent("NVDA");
    expect(row2r).toHaveTextContent("≥ $220.00");
    expect(row2r).toHaveTextContent("2R Core trim");

    fireEvent.click(within(popover).getByTestId("nav-alert-dismiss-NVDA:target-2r"));
    expect(screen.queryByTestId("nav-alerts-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mobile-nav-alerts-badge")).not.toBeInTheDocument();
    expect(arm2rBtn).toHaveTextContent("Arm");
    expect(arm2rBtn).toHaveAttribute("aria-pressed", "false");
  });
});

describe("Cycle 66B: Clear Triggered (N) & #trade-discipline-planner jump links", () => {
  it("hides nav-alerts-clear-triggered-btn when triggeredCount is 0, shows Clear Triggered (N) when >= 1 alert triggers, and removes ONLY triggered alerts while preserving approaching & watching levels", async () => {
    // Phase 1: 0 triggered alerts -> Clear Triggered button stays hidden
    vi.mocked(api.fetchMarketQuotes).mockResolvedValueOnce({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_700_000_000,
      count: 1,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["us_technology"],
          price: 200, // above 195 entry & 190 stop, below 220 target -> 0 triggered
          change_1d_pct: 0.5,
          change_1w_pct: 1.2,
          volume: 35_000_000,
          error: null,
        },
      ],
    });

    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      entryLabel: "Entry (20d SMA)",
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });

    const { unmount } = render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const initialPopover = screen.getByTestId("nav-alerts-popover");

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
      expect(within(initialPopover).getAllByText(/Spot \$200\.00/i)).toHaveLength(3);
    });
    expect(
      within(initialPopover).queryByTestId("nav-alerts-clear-triggered-btn"),
    ).not.toBeInTheDocument();
    unmount();

    // Phase 2: 2 triggered (NVDA:entry, MSFT:entry), 1 approaching (NVDA:stop), 4 watching
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_700_000_010,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["us_technology"],
          price: 193, // <= 195 entry (Triggered), 1.58% above 190 stop (Approaching), below 220/230 targets (Watching)
          change_1d_pct: -1.4,
          change_1w_pct: 0.2,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["us_technology"],
          price: 410, // <= 415 entry (Triggered), > 395 stop (Watching), < 450 target (Watching)
          change_1d_pct: -0.9,
          change_1w_pct: 0.6,
          volume: 24_000_000,
          error: null,
        },
      ],
    });

    upsertSingleLevelAlert({
      id: "NVDA:target-2r",
      ticker: "NVDA",
      kind: "target",
      label: "2R Core trim",
      price: 230,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    armTickerPlanAlerts({
      ticker: "MSFT",
      currencyPrefix: "$",
      entryPrice: 415,
      entryLabel: "Limit Entry",
      stopPrice: 395,
      targetPrice: 450,
      armedSpot: 420,
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");

    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
      ).toHaveTextContent("Clear Triggered (2)");
    });

    expect(screen.getByTestId("nav-alerts-badge")).toHaveTextContent("7");
    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    expect(popover.innerHTML).not.toContain("al-glass");
    expect(popover.innerHTML).not.toContain("backdrop-blur");

    // Click Clear Triggered (2) -> removes ONLY NVDA:entry & MSFT:entry; keeps approaching & watching intact
    const callsBeforeClear = vi.mocked(api.fetchMarketQuotes).mock.calls.length;
    fireEvent.click(within(popover).getByTestId("nav-alerts-clear-triggered-btn"));

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(callsBeforeClear + 1);
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      within(popover).queryByTestId("nav-alert-row-NVDA:entry"),
    ).not.toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alert-row-MSFT:entry"),
    ).not.toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alerts-clear-triggered-btn"),
    ).not.toBeInTheDocument();

    // Approaching NVDA:stop and all 4 watching alerts remain intact
    const nvdaStopRow = within(popover).getByTestId("nav-alert-row-NVDA:stop");
    expect(within(nvdaStopRow).getByText("≤2% Near")).toHaveAttribute(
      "data-status",
      "approaching",
    );
    expect(within(popover).getByTestId("nav-alert-row-NVDA:target")).toBeInTheDocument();
    expect(within(popover).getByTestId("nav-alert-row-NVDA:target-2r")).toBeInTheDocument();
    expect(within(popover).getByTestId("nav-alert-row-MSFT:stop")).toBeInTheDocument();
    expect(within(popover).getByTestId("nav-alert-row-MSFT:target")).toBeInTheDocument();
    expect(screen.getByTestId("nav-alerts-badge")).toHaveTextContent("5");

    const remaining = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(new Set(remaining.map((r) => r.id))).toEqual(
      new Set([
        "NVDA:stop",
        "NVDA:target",
        "NVDA:target-2r",
        "MSFT:stop",
        "MSFT:target",
      ]),
    );
  });

  it("hides mobile-nav-alerts-clear-triggered-btn when triggeredCount is 0, shows Clear Triggered (N) on triggered alerts, and removes ONLY triggered alerts in MobileNav", async () => {
    // Phase 1: 0 triggered alerts -> button stays hidden in mobile drawer
    vi.mocked(api.fetchMarketQuotes).mockResolvedValueOnce({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      scanned_at: 1_700_000_000,
      count: 1,
      rows: [
        {
          ticker: "0700.HK",
          sectors: ["hk_china_tech"],
          price: 520, // above 510 entry & 500 stop, below 570 target -> 0 triggered
          change_1d_pct: 0.4,
          change_1w_pct: 1.0,
          volume: 16_000_000,
          error: null,
        },
      ],
    });

    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 510,
      entryLabel: "Entry (20d SMA)",
      stopPrice: 500,
      targetPrice: 570,
      armedSpot: 520,
    });

    const { unmount } = render(<MobileNav />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const initialSection = screen.getByTestId("mobile-nav-alerts-section");

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
      expect(within(initialSection).getAllByText(/Spot HK\$520\.00/i)).toHaveLength(3);
    });
    expect(
      within(initialSection).queryByTestId("mobile-nav-alerts-clear-triggered-btn"),
    ).not.toBeInTheDocument();
    unmount();

    // Phase 2: 2 triggered (0700.HK:entry, 9988.HK:entry), 1 approaching (0700.HK:stop), 3 watching
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      scanned_at: 1_700_000_020,
      count: 2,
      rows: [
        {
          ticker: "0700.HK",
          sectors: ["hk_china_tech"],
          price: 505, // <= 510 entry (Triggered), 1.0% above 500 stop (Approaching), < 570 target (Watching)
          change_1d_pct: -1.1,
          change_1w_pct: 0.5,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "9988.HK",
          sectors: ["hk_china_tech"],
          price: 94, // <= 95 entry (Triggered), > 85 stop (Watching), < 110 target (Watching)
          change_1d_pct: -0.8,
          change_1w_pct: -0.2,
          volume: 28_000_000,
          error: null,
        },
      ],
    });

    armTickerPlanAlerts({
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      entryPrice: 95,
      entryLabel: "Limit Entry",
      stopPrice: 85,
      targetPrice: 110,
      armedSpot: 98,
    });

    render(<MobileNav />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const section = screen.getByTestId("mobile-nav-alerts-section");

    await waitFor(() => {
      expect(
        within(section).getByTestId("mobile-nav-alerts-clear-triggered-btn"),
      ).toHaveTextContent("Clear Triggered (2)");
    });

    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).not.toBeNull();
    expect(drawer!.className).toContain("bg-white");
    expect(drawer!.className).toContain("dark:bg-[#161e2e]");
    expect(drawer!.style.isolation).toBe("isolate");
    expect(drawer!.innerHTML).not.toContain("al-glass");

    // Click mobile Clear Triggered (2) -> removes ONLY triggered entries, keeps approaching & watching levels
    const callsBeforeMobileClear = vi.mocked(api.fetchMarketQuotes).mock.calls.length;
    fireEvent.click(
      within(section).getByTestId("mobile-nav-alerts-clear-triggered-btn"),
    );

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(callsBeforeMobileClear + 1);
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      within(section).queryByTestId("mobile-nav-alert-row-0700.HK:entry"),
    ).not.toBeInTheDocument();
    expect(
      within(section).queryByTestId("mobile-nav-alert-row-9988.HK:entry"),
    ).not.toBeInTheDocument();
    expect(
      within(section).queryByTestId("mobile-nav-alerts-clear-triggered-btn"),
    ).not.toBeInTheDocument();

    const hkStopRow = within(section).getByTestId("mobile-nav-alert-row-0700.HK:stop");
    expect(within(hkStopRow).getByText("≤2% Near")).toHaveAttribute(
      "data-status",
      "approaching",
    );
    expect(
      within(section).getByTestId("mobile-nav-alert-row-0700.HK:target"),
    ).toBeInTheDocument();
    expect(
      within(section).getByTestId("mobile-nav-alert-row-9988.HK:stop"),
    ).toBeInTheDocument();
    expect(
      within(section).getByTestId("mobile-nav-alert-row-9988.HK:target"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("mobile-nav-alerts-badge")).toHaveTextContent("4");
  });

  it("renders direct #trade-discipline-planner Plan → links in both AppNav popover and MobileNav drawer and closes overlays on click", () => {
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      entryLabel: "Entry (20d SMA)",
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 510,
      entryLabel: "Limit Entry",
      stopPrice: 495,
      targetPrice: 570,
      armedSpot: 520,
    });

    // 1. Desktop AppNav popover: Plan → link has exact #trade-discipline-planner href & closes popover on click
    const { unmount } = render(<AppNav />);
    const bell = screen.getByTestId("nav-alerts-bell");
    fireEvent.click(bell);

    const popover = screen.getByTestId("nav-alerts-popover");
    const desktopNvdaPlanLink = within(popover).getByTestId(
      "nav-alert-plan-link-NVDA:entry",
    );
    expect(desktopNvdaPlanLink).toHaveTextContent("Plan →");
    expect(desktopNvdaPlanLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );

    const desktopHkPlanLink = within(popover).getByTestId(
      "nav-alert-plan-link-0700.HK:entry",
    );
    expect(desktopHkPlanLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK#trade-discipline-planner",
    );

    desktopNvdaPlanLink.addEventListener("click", (e) => e.preventDefault(), {
      once: true,
    });
    fireEvent.click(desktopNvdaPlanLink);
    expect(screen.queryByTestId("nav-alerts-popover")).not.toBeInTheDocument();
    expect(bell).toHaveAttribute("aria-expanded", "false");
    unmount();

    // 2. MobileNav drawer: Plan → link has exact #trade-discipline-planner href & closes drawer on click
    render(<MobileNav />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));

    const section = screen.getByTestId("mobile-nav-alerts-section");
    const mobileNvdaPlanLink = within(section).getByTestId(
      "mobile-nav-alert-plan-link-NVDA:entry",
    );
    expect(mobileNvdaPlanLink).toHaveTextContent("Plan →");
    expect(mobileNvdaPlanLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );

    const mobileHkPlanLink = within(section).getByTestId(
      "mobile-nav-alert-plan-link-0700.HK:entry",
    );
    expect(mobileHkPlanLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK#trade-discipline-planner",
    );

    mobileHkPlanLink.addEventListener("click", (e) => e.preventDefault(), {
      once: true,
    });
    fireEvent.click(mobileHkPlanLink);
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();
  });
});

interface MockAudioOscillator {
  frequency: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

function installAlertAudioMock(): {
  oscillators: MockAudioOscillator[];
  restore: () => void;
} {
  const originalAudioContext = (window as unknown as Record<string, unknown>)
    .AudioContext;
  const originalWebkitAudioContext = (
    window as unknown as Record<string, unknown>
  ).webkitAudioContext;

  const oscillators: MockAudioOscillator[] = [];

  class MockAudioContext {
    state: AudioContextState = "running";
    currentTime = 1.0;
    destination = {} as AudioDestinationNode;
    resume = vi.fn().mockResolvedValue(undefined);

    createOscillator(): OscillatorNode {
      const osc: MockAudioOscillator = {
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      oscillators.push(osc);
      return osc as unknown as OscillatorNode;
    }

    createGain(): GainNode {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode;
    }
  }

  (window as unknown as Record<string, unknown>).AudioContext = MockAudioContext;
  delete (window as unknown as Record<string, unknown>).webkitAudioContext;

  return {
    oscillators,
    restore: () => {
      if (originalAudioContext === undefined) {
        delete (window as unknown as Record<string, unknown>).AudioContext;
      } else {
        (window as unknown as Record<string, unknown>).AudioContext =
          originalAudioContext;
      }
      if (originalWebkitAudioContext === undefined) {
        delete (window as unknown as Record<string, unknown>).webkitAudioContext;
      } else {
        (window as unknown as Record<string, unknown>).webkitAudioContext =
          originalWebkitAudioContext;
      }
    },
  };
}

describe("Cycle 81C: AppNav Quick Custom Price Alert Creator & Tactile Alert Audio Polish", () => {
  it("normalizes HK numeric codes (700 -> 0700.HK with HK$), arms a live Stop alert inside AppNav popover, updates badge & rows immediately, and plays the arm cue when sound is enabled", async () => {
    const audio = installAlertAudioMock();
    try {
      expect(normalizeQuickAlertTicker("700")).toEqual({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
      });
      expect(normalizeQuickAlertTicker("nvda")).toEqual({
        ticker: "NVDA",
        currencyPrefix: "$",
      });

      setDeskSoundEnabled(true);
      render(<AppNav />);

      // Open empty Alerts Bell popover -> + Quick Alert toggle is immediately accessible
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");
      const quickToggle = within(popover).getByTestId(
        "nav-alerts-quick-add-toggle",
      );
      expect(quickToggle).toHaveTextContent("+ Quick Alert");
      expect(quickToggle).toHaveAttribute("aria-expanded", "false");

      // Expand solid-opaque inline micro-form
      fireEvent.click(quickToggle);
      expect(quickToggle).toHaveAttribute("aria-expanded", "true");

      const form = within(popover).getByTestId("nav-alerts-quick-add-form");
      expect(form.className).toContain("bg-slate-50");
      expect(form.className).toContain("dark:bg-[#1e293b]");
      expect(popover.innerHTML).not.toContain("al-glass");
      expect(popover.innerHTML).not.toContain("backdrop-blur");
      expect(popover.innerHTML).not.toContain("al-surface-card");

      // Enter 700 -> live HK$ prefix & 0700.HK normalization preview
      const tickerInput = within(form).getByTestId("nav-alerts-quick-ticker");
      expect(tickerInput).toHaveAttribute("placeholder", "NVDA or 0700.HK");
      fireEvent.change(tickerInput, { target: { value: "700" } });
      expect(within(form).getByTestId("nav-alerts-quick-currency")).toHaveTextContent(
        "HK$",
      );
      expect(
        within(form).getByTestId("nav-alerts-quick-ticker-preview"),
      ).toHaveTextContent("→ 0700.HK");

      // Select Stop -> smart default direction is below (≤ Below)
      const kindSelect = within(form).getByTestId(
        "nav-alerts-quick-kind",
      ) as HTMLSelectElement;
      const directionSelect = within(form).getByTestId(
        "nav-alerts-quick-direction",
      ) as HTMLSelectElement;
      fireEvent.change(kindSelect, { target: { value: "stop" } });
      expect(directionSelect.value).toBe("below");

      // Enter price 325 and click Arm Alert
      fireEvent.change(within(form).getByTestId("nav-alerts-quick-price"), {
        target: { value: "325" },
      });
      fireEvent.click(within(form).getByTestId("nav-alerts-quick-submit"));

      // Form collapses, badge count jumps to 1, store & popover update live
      expect(
        within(popover).queryByTestId("nav-alerts-quick-add-form"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("nav-alerts-badge")).toHaveTextContent("1");

      const stored = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({
        ticker: "0700.HK",
        kind: "stop",
        direction: "below",
        price: 325,
        currencyPrefix: "HK$",
      });

      const armedRow = within(popover).getByTestId(
        `nav-alert-row-${stored[0].id}`,
      );
      expect(armedRow).toHaveTextContent("0700.HK");
      expect(armedRow).toHaveTextContent("Stop");
      expect(armedRow).toHaveTextContent("≤ HK$325.00");

      // Desk audio played the 2-note "arm" ping (660Hz -> 990Hz)
      expect(audio.oscillators).toHaveLength(2);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        660,
        1.0,
      );
      expect(audio.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(
        990,
        expect.closeTo(1.03, 5),
      );

      // Re-open + Quick Alert when N alerts are already armed: inputs reset cleanly, Target defaults to above, US ticker uses $
      fireEvent.click(quickToggle);
      const secondForm = within(popover).getByTestId("nav-alerts-quick-add-form");
      const resetTicker = within(secondForm).getByTestId(
        "nav-alerts-quick-ticker",
      ) as HTMLInputElement;
      const resetPrice = within(secondForm).getByTestId(
        "nav-alerts-quick-price",
      ) as HTMLInputElement;
      const resetKind = within(secondForm).getByTestId(
        "nav-alerts-quick-kind",
      ) as HTMLSelectElement;
      const resetDir = within(secondForm).getByTestId(
        "nav-alerts-quick-direction",
      ) as HTMLSelectElement;
      expect(resetTicker.value).toBe("");
      expect(resetPrice.value).toBe("");
      expect(resetKind.value).toBe("entry");
      expect(resetDir.value).toBe("below");

      fireEvent.change(resetTicker, { target: { value: "nvda" } });
      expect(
        within(secondForm).getByTestId("nav-alerts-quick-currency"),
      ).toHaveTextContent("$");
      fireEvent.change(resetKind, { target: { value: "target" } });
      expect(resetDir.value).toBe("above");
      fireEvent.change(resetPrice, { target: { value: "250" } });
      fireEvent.click(within(secondForm).getByTestId("nav-alerts-quick-submit"));

      expect(screen.getByTestId("nav-alerts-badge")).toHaveTextContent("2");
      expect(within(popover).getByText("NVDA")).toBeInTheDocument();
      expect(within(popover).getByText("≥ $250.00")).toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(4);

      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
      });
    } finally {
      audio.restore();
    }
  });

  it("rejects empty/invalid tickers and <= 0 prices cleanly without crashing or mutating alerts, with zero .al-glass inside popover & form", () => {
    const audio = installAlertAudioMock();
    try {
      setDeskSoundEnabled(true);
      render(<AppNav />);

      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");
      fireEvent.click(within(popover).getByTestId("nav-alerts-quick-add-toggle"));

      const form = within(popover).getByTestId("nav-alerts-quick-add-form");
      const tickerInput = within(form).getByTestId("nav-alerts-quick-ticker");
      const priceInput = within(form).getByTestId("nav-alerts-quick-price");
      const submitBtn = within(form).getByTestId("nav-alerts-quick-submit");

      // Solid opaque surfaces only, ZERO .al-glass or backdrop-blur
      expect(popover.className).toContain("bg-white");
      expect(popover.className).toContain("dark:bg-[#161e2e]");
      expect(popover.style.isolation).toBe("isolate");
      expect(form.className).toContain("bg-slate-50");
      expect(form.className).toContain("dark:bg-[#1e293b]");
      expect(popover.innerHTML).not.toContain("al-glass");
      expect(popover.innerHTML).not.toContain("backdrop-blur");

      // 1. Empty ticker
      fireEvent.change(tickerInput, { target: { value: "   " } });
      fireEvent.change(priceInput, { target: { value: "150" } });
      fireEvent.click(submitBtn);
      expect(within(form).getByTestId("nav-alerts-quick-error")).toHaveTextContent(
        /valid ticker/i,
      );

      // 2. Zero HK code
      fireEvent.change(tickerInput, { target: { value: "0000" } });
      fireEvent.click(submitBtn);
      expect(within(form).getByTestId("nav-alerts-quick-error")).toHaveTextContent(
        /valid ticker/i,
      );

      // 3. Price === 0
      fireEvent.change(tickerInput, { target: { value: "NVDA" } });
      fireEvent.change(priceInput, { target: { value: "0" } });
      fireEvent.click(submitBtn);
      expect(within(form).getByTestId("nav-alerts-quick-error")).toHaveTextContent(
        /greater than 0/i,
      );

      // 4. Negative price
      fireEvent.change(priceInput, { target: { value: "-25.5" } });
      fireEvent.click(submitBtn);
      expect(within(form).getByTestId("nav-alerts-quick-error")).toHaveTextContent(
        /greater than 0/i,
      );

      // 5. Sub-cent price rounding to 0
      fireEvent.change(priceInput, { target: { value: "0.001" } });
      fireEvent.click(submitBtn);
      expect(within(form).getByTestId("nav-alerts-quick-error")).toHaveTextContent(
        /greater than 0/i,
      );

      // Form stayed open, store untouched, zero sound played
      expect(
        within(popover).getByTestId("nav-alerts-quick-add-form"),
      ).toBeInTheDocument();
      expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
      expect(screen.queryByTestId("nav-alerts-badge")).not.toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(0);
    } finally {
      audio.restore();
    }
  });

  it("wires opt-in tick audio on Copy Alerts, Clear Triggered, alert row dismiss, and Clear all inside AppNav popover (silent when muted)", async () => {
    const audio = installAlertAudioMock();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1_700_000_000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 193, // triggers 195 entry; 190 stop & 220 target remain active
            change_1d_pct: -1.1,
            change_1w_pct: 0.4,
            volume: 38_000_000,
            error: null,
          },
        ],
      });

      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(
          within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
        ).toHaveTextContent("Clear Triggered (1)");
      });

      // Muted by default -> Copy Alerts stays 100% silent
      fireEvent.click(within(popover).getByTestId("nav-alerts-copy-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });
      expect(audio.oscillators).toHaveLength(0);

      // Enable opt-in desk audio -> Copy Alerts, Clear Triggered, Row Dismiss, and Clear all each fire "tick" (880Hz)
      setDeskSoundEnabled(true);

      // 1. Copy Alerts -> tick
      fireEvent.click(within(popover).getByTestId("nav-alerts-copy-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(2);
        expect(within(popover).getByTestId("nav-alerts-copy-btn")).toHaveTextContent(
          "✓ Copied",
        );
      });
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );

      // 2. Clear Triggered -> tick
      const callsBeforeClear = vi.mocked(api.fetchMarketQuotes).mock.calls.length;
      fireEvent.click(
        within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
      );
      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(callsBeforeClear + 1);
      });
      await act(async () => {
        await Promise.resolve();
      });
      expect(audio.oscillators).toHaveLength(2);
      expect(audio.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );

      // 3. Dismiss individual alert row -> tick
      const callsBeforeDismiss = vi.mocked(api.fetchMarketQuotes).mock.calls.length;
      fireEvent.click(within(popover).getByTestId("nav-alert-dismiss-NVDA:stop"));
      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(callsBeforeDismiss + 1);
      });
      await act(async () => {
        await Promise.resolve();
      });
      expect(audio.oscillators).toHaveLength(3);
      expect(audio.oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );

      // 4. Clear all -> tick
      fireEvent.click(within(popover).getByTestId("nav-alerts-clear-all"));
      await act(async () => {
        await Promise.resolve();
      });
      expect(audio.oscillators).toHaveLength(4);
      expect(audio.oscillators[3].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );
    } finally {
      audio.restore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });
});

describe("Cycle 89B: Alerts Proximity Gauge, Inline Price Edit, Re-Arm ±2% & Status Filter", () => {
  it("computes computeAlertProximityPct and computeRearmPrice accurately across boundary and edge inputs", () => {
    // Triggered always returns 100 regardless of distancePct
    expect(computeAlertProximityPct(0, "triggered")).toBe(100);
    expect(computeAlertProximityPct(null, "triggered")).toBe(100);

    // Missing / non-finite distancePct when not triggered returns null
    expect(computeAlertProximityPct(null, "watching")).toBeNull();
    expect(computeAlertProximityPct(Number.NaN, "watching")).toBeNull();
    expect(computeAlertProximityPct(Number.POSITIVE_INFINITY, "approaching")).toBeNull();

    // 0%..10% scale with [6, 96] clamp
    expect(computeAlertProximityPct(0, "approaching")).toBe(96);
    expect(computeAlertProximityPct(0.5, "approaching")).toBe(95);
    expect(computeAlertProximityPct(-2, "approaching")).toBe(80);
    expect(computeAlertProximityPct(5, "watching")).toBe(50);
    expect(computeAlertProximityPct(10, "watching")).toBe(6);
    expect(computeAlertProximityPct(25, "watching")).toBe(6);

    // 1-click ±2% re-arm price math rounded to cents
    expect(computeRearmPrice(100, "below")).toBe(98);
    expect(computeRearmPrice(100, "above")).toBe(102);
    expect(computeRearmPrice(193, "below")).toBe(189.14);
    expect(computeRearmPrice(225, "above")).toBe(229.5);
    expect(computeRearmPrice(505.35, "below")).toBe(495.24);
    expect(computeRearmPrice(0, "below")).toBe(0);
    expect(computeRearmPrice(-50, "above")).toBe(0);
    expect(computeRearmPrice(Number.NaN, "above")).toBe(0);
  });

  it("renders nav-alert-proximity bars with accurate data-proximity-pct and tone across triggered, approaching, and watching rows, and omits them when live spot is null", async () => {
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_700_000_000,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["us_technology"],
          price: 193, // entry 195 -> triggered (100, bullish); stop 190 -> 1.58% approaching (84, gold); target 203 -> ~4.93% watching (51, neutral)
          change_1d_pct: -0.9,
          change_1w_pct: 0.4,
          volume: 38_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["us_technology"],
          price: 390, // stop 395 -> triggered (100, bearish)
          change_1d_pct: -2.1,
          change_1w_pct: -1.5,
          volume: 22_000_000,
          error: null,
        },
        // META intentionally absent -> live spot is null
      ],
    });

    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 190,
      targetPrice: 203,
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "MSFT:stop",
      ticker: "MSFT",
      kind: "stop",
      label: "Hard Stop",
      price: 395,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 400,
    });
    upsertSingleLevelAlert({
      id: "META:entry",
      ticker: "META",
      kind: "entry",
      label: "Limit Entry",
      price: 600,
      direction: "below",
      currencyPrefix: "$",
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");

    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alert-proximity-NVDA:entry"),
      ).toHaveAttribute("data-proximity-pct", "100");
    });

    // Triggered entry -> 100%, bullish emerald
    const nvdaEntryBar = within(popover).getByTestId(
      "nav-alert-proximity-NVDA:entry",
    );
    expect(nvdaEntryBar.style.width).toBe("100%");
    expect(nvdaEntryBar.style.backgroundColor).toBe("var(--al-bullish)");

    // Triggered stop -> 100%, bearish crimson
    const msftStopBar = within(popover).getByTestId(
      "nav-alert-proximity-MSFT:stop",
    );
    expect(msftStopBar).toHaveAttribute("data-proximity-pct", "100");
    expect(msftStopBar.style.backgroundColor).toBe("var(--al-bearish)");

    // Approaching stop ((193 - 190) / 190 * 100 = 1.5789% -> 84%), gold
    const nvdaStopBar = within(popover).getByTestId(
      "nav-alert-proximity-NVDA:stop",
    );
    expect(nvdaStopBar).toHaveAttribute("data-proximity-pct", "84");
    expect(nvdaStopBar.style.width).toBe("84%");
    expect(nvdaStopBar.style.backgroundColor).toBe("var(--al-gold)");

    // Watching target ((203 - 193) / 203 * 100 = 4.926% -> 51%), neutral slate
    const nvdaTargetBar = within(popover).getByTestId(
      "nav-alert-proximity-NVDA:target",
    );
    expect(nvdaTargetBar).toHaveAttribute("data-proximity-pct", "51");
    expect(nvdaTargetBar.style.width).toBe("51%");
    expect(nvdaTargetBar.style.backgroundColor).toBe("var(--al-neutral)");

    // Null spot row (META:entry) omits proximity bar cleanly
    expect(
      within(popover).getByTestId("nav-alert-row-META:entry"),
    ).toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alert-proximity-META:entry"),
    ).not.toBeInTheDocument();
  });

  it("supports inline target price editing with Enter / Save, validates <= 0 inputs, plays arm audio, and lets Escape cancel edit without dismissing the popover", async () => {
    const audio = installAlertAudioMock();
    try {
      setDeskSoundEnabled(true);
      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1_700_000_000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 200,
            change_1d_pct: 0.5,
            change_1w_pct: 1.1,
            volume: 32_000_000,
            error: null,
          },
        ],
      });

      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
      });

      // 1. Open inline editor on NVDA:entry -> pre-filled with "195.00"
      const editBtn = within(popover).getByTestId("nav-alert-edit-btn-NVDA:entry");
      expect(editBtn).toHaveAttribute("title", "Edit alert price");
      expect(editBtn).toHaveAttribute("aria-label", "Edit price for NVDA Entry");
      fireEvent.click(editBtn);

      const editInput = within(popover).getByTestId(
        "nav-alert-edit-input-NVDA:entry",
      ) as HTMLInputElement;
      expect(editInput.value).toBe("195.00");

      // 2. Pressing Escape inside edit input cancels inline edit WITHOUT closing nav-alerts-popover
      fireEvent.change(editInput, { target: { value: "188.50" } });
      fireEvent.keyDown(editInput, { key: "Escape" });

      expect(screen.getByTestId("nav-alerts-popover")).toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-edit-input-NVDA:entry"),
      ).not.toBeInTheDocument();
      // Price remained untouched ($195.00) and zero audio played
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:entry"),
      ).toHaveTextContent("≤ $195.00");
      expect(audio.oscillators).toHaveLength(0);

      // 3. Re-open inline editor -> reject <= 0 price cleanly without mutating store
      fireEvent.click(editBtn);
      const editInput2 = within(popover).getByTestId(
        "nav-alert-edit-input-NVDA:entry",
      ) as HTMLInputElement;
      fireEvent.change(editInput2, { target: { value: "0" } });
      fireEvent.click(
        within(popover).getByTestId("nav-alert-edit-save-NVDA:entry"),
      );
      expect(
        within(popover).getByTestId("nav-alert-edit-error-NVDA:entry"),
      ).toHaveTextContent(/greater than 0/i);
      expect(audio.oscillators).toHaveLength(0);

      // 4. Enter valid price and press Enter -> updates store + UI + fires "arm" audio (2 oscillators: 660 -> 990)
      fireEvent.change(editInput2, { target: { value: "198.25" } });
      fireEvent.keyDown(editInput2, { key: "Enter" });

      expect(
        within(popover).queryByTestId("nav-alert-edit-input-NVDA:entry"),
      ).not.toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:entry"),
      ).toHaveTextContent("≤ $198.25");

      let stored = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(stored.find((r) => r.id === "NVDA:entry")).toMatchObject({
        price: 198.25,
        armedSpot: 200,
      });
      expect(audio.oscillators).toHaveLength(2);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        660,
        1.0,
      );
      expect(audio.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(
        990,
        expect.closeTo(1.03, 5),
      );

      // 5. Save button also persists updates cleanly on NVDA:target, and Cancel button closes without saving
      fireEvent.click(
        within(popover).getByTestId("nav-alert-edit-btn-NVDA:target"),
      );
      const targetInput = within(popover).getByTestId(
        "nav-alert-edit-input-NVDA:target",
      ) as HTMLInputElement;
      expect(targetInput.value).toBe("220.00");
      fireEvent.change(targetInput, { target: { value: "235.50" } });
      fireEvent.click(
        within(popover).getByTestId("nav-alert-edit-save-NVDA:target"),
      );
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:target"),
      ).toHaveTextContent("≥ $235.50");
      stored = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(stored.find((r) => r.id === "NVDA:target")?.price).toBe(235.5);
      expect(audio.oscillators).toHaveLength(4);

      // Cancel button test on NVDA:stop
      fireEvent.click(
        within(popover).getByTestId("nav-alert-edit-btn-NVDA:stop"),
      );
      fireEvent.change(
        within(popover).getByTestId("nav-alert-edit-input-NVDA:stop"),
        { target: { value: "175" } },
      );
      fireEvent.click(
        within(popover).getByTestId("nav-alert-edit-cancel-NVDA:stop"),
      );
      expect(
        within(popover).queryByTestId("nav-alert-edit-input-NVDA:stop"),
      ).not.toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:stop"),
      ).toHaveTextContent("≤ $190.00");

      // Subsequent Escape when NOT editing closes the bell popover normally
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByTestId("nav-alerts-popover")).not.toBeInTheDocument();
    } finally {
      audio.restore();
    }
  });

  it("re-arms triggered below alerts -2% and above alerts +2% in 1 click, flips status out of triggered, and plays arm audio", async () => {
    const audio = installAlertAudioMock();
    try {
      setDeskSoundEnabled(true);
      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1_700_000_000,
        count: 2,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 193, // triggers NVDA:entry (<= 195); NVDA:stop (<= 190) is approaching (not triggered)
            change_1d_pct: -1.1,
            change_1w_pct: 0.2,
            volume: 40_000_000,
            error: null,
          },
          {
            ticker: "AVGO",
            sectors: ["us_technology"],
            price: 225, // triggers AVGO:target (>= 220)
            change_1d_pct: 2.3,
            change_1w_pct: 4.1,
            volume: 18_000_000,
            error: null,
          },
        ],
      });

      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });
      upsertSingleLevelAlert({
        id: "AVGO:target",
        ticker: "AVGO",
        kind: "target",
        label: "Base Target",
        price: 220,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 210,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(
          within(popover).getByTestId("nav-alert-rearm-NVDA:entry"),
        ).toBeInTheDocument();
        expect(
          within(popover).getByTestId("nav-alert-rearm-AVGO:target"),
        ).toBeInTheDocument();
      });

      // Non-triggered alerts never show Re-arm pill
      expect(
        within(popover).queryByTestId("nav-alert-rearm-NVDA:stop"),
      ).not.toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-rearm-NVDA:target"),
      ).not.toBeInTheDocument();

      // 1. Triggered "below" alert shows Re-arm -2% -> shifts 195 -> 193 * 0.98 = 189.14
      const rearmBelowBtn = within(popover).getByTestId(
        "nav-alert-rearm-NVDA:entry",
      );
      expect(rearmBelowBtn).toHaveTextContent("Re-arm -2%");
      fireEvent.click(rearmBelowBtn);

      const nvdaEntryRow = within(popover).getByTestId("nav-alert-row-NVDA:entry");
      expect(nvdaEntryRow).toHaveTextContent("≤ $189.14");
      expect(within(nvdaEntryRow).getByText("Watching")).toHaveAttribute(
        "data-status",
        "watching",
      );
      expect(
        within(popover).queryByTestId("nav-alert-rearm-NVDA:entry"),
      ).not.toBeInTheDocument();

      // 2. Triggered "above" alert shows Re-arm +2% -> shifts 220 -> 225 * 1.02 = 229.50
      const rearmAboveBtn = within(popover).getByTestId(
        "nav-alert-rearm-AVGO:target",
      );
      expect(rearmAboveBtn).toHaveTextContent("Re-arm +2%");
      fireEvent.click(rearmAboveBtn);

      const avgoTargetRow = within(popover).getByTestId(
        "nav-alert-row-AVGO:target",
      );
      expect(avgoTargetRow).toHaveTextContent("≥ $229.50");
      expect(within(avgoTargetRow).queryByText("Triggered")).not.toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-rearm-AVGO:target"),
      ).not.toBeInTheDocument();

      // Storage updated with exact prices & armedSpot = live spot
      const stored = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(stored.find((r) => r.id === "NVDA:entry")).toMatchObject({
        price: 189.14,
        armedSpot: 193,
      });
      expect(stored.find((r) => r.id === "AVGO:target")).toMatchObject({
        price: 229.5,
        armedSpot: 225,
      });

      // Both re-arms fired the 2-note "arm" cue (4 oscillators total)
      expect(audio.oscillators).toHaveLength(4);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        660,
        1.0,
      );
      expect(audio.oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(
        660,
        1.0,
      );
    } finally {
      audio.restore();
    }
  });

  it("renders nav-alerts-filter-bar only when totalCount >= 2 with triggered/approaching alerts, filters All / Triggered / Approaching with tick audio, auto-falls back to All when triggered alerts clear, and keeps zero .al-glass", async () => {
    const audio = installAlertAudioMock();
    try {
      setDeskSoundEnabled(true);

      // Phase 1: Single triggered alert (totalCount === 1) -> filter bar stays hidden
      vi.mocked(api.fetchMarketQuotes).mockResolvedValueOnce({
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1_700_000_000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 193,
            change_1d_pct: -1.0,
            change_1w_pct: 0.1,
            volume: 30_000_000,
            error: null,
          },
        ],
      });

      upsertSingleLevelAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Limit Entry",
        price: 195,
        direction: "below",
        currencyPrefix: "$",
        armedSpot: 200,
      });

      const { unmount } = render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const singlePopover = screen.getByTestId("nav-alerts-popover");
      await waitFor(() => {
        expect(within(singlePopover).getByText("Triggered")).toBeInTheDocument();
      });
      expect(
        within(singlePopover).queryByTestId("nav-alerts-filter-bar"),
      ).not.toBeInTheDocument();
      unmount();

      // Phase 2: 3 alerts -> 1 triggered (NVDA:entry), 1 approaching (NVDA:stop), 1 watching (NVDA:target)
      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1_700_000_010,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 193, // entry 195 -> triggered; stop 190 -> 1.58% approaching; target 220 -> watching
            change_1d_pct: -1.1,
            change_1w_pct: 0.4,
            volume: 38_000_000,
            error: null,
          },
        ],
      });

      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(
          within(popover).getByTestId("nav-alerts-filter-bar"),
        ).toBeInTheDocument();
      });

      // Zero .al-glass / backdrop-blur / al-surface-card inside upgraded popover
      expect(popover.className).toContain("bg-white");
      expect(popover.className).toContain("dark:bg-[#161e2e]");
      expect(popover.innerHTML).not.toContain("al-glass");
      expect(popover.innerHTML).not.toContain("backdrop-blur");
      expect(popover.innerHTML).not.toContain("al-surface-card");

      const filterBar = within(popover).getByTestId("nav-alerts-filter-bar");
      const allTab = within(filterBar).getByTestId("nav-alerts-filter-all");
      const triggeredTab = within(filterBar).getByTestId(
        "nav-alerts-filter-triggered",
      );
      const approachingTab = within(filterBar).getByTestId(
        "nav-alerts-filter-approaching",
      );

      expect(allTab).toHaveTextContent("All (3)");
      expect(allTab).toHaveAttribute("aria-selected", "true");
      expect(triggeredTab).toHaveTextContent("Triggered (1)");
      expect(approachingTab).toHaveTextContent("Approaching (1)");

      // Switch to Approaching -> shows ONLY NVDA:stop + plays tick sound
      fireEvent.click(approachingTab);
      expect(approachingTab).toHaveAttribute("aria-selected", "true");
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:stop"),
      ).toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-row-NVDA:entry"),
      ).not.toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-row-NVDA:target"),
      ).not.toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );

      // Switch to Triggered -> shows ONLY NVDA:entry + plays tick sound
      fireEvent.click(triggeredTab);
      expect(triggeredTab).toHaveAttribute("aria-selected", "true");
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:entry"),
      ).toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-row-NVDA:stop"),
      ).not.toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-row-NVDA:target"),
      ).not.toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(2);

      // Clear Triggered while Triggered tab is active -> auto-falls back to All (2), showing NVDA:stop + NVDA:target
      const callsBeforeClear = vi.mocked(api.fetchMarketQuotes).mock.calls.length;
      fireEvent.click(
        within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
      );
      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(callsBeforeClear + 1);
      });
      await act(async () => {
        await Promise.resolve();
      });

      const updatedFilterBar = within(popover).getByTestId(
        "nav-alerts-filter-bar",
      );
      expect(
        within(updatedFilterBar).getByTestId("nav-alerts-filter-all"),
      ).toHaveTextContent("All (2)");
      expect(
        within(updatedFilterBar).getByTestId("nav-alerts-filter-all"),
      ).toHaveAttribute("aria-selected", "true");
      expect(
        within(updatedFilterBar).queryByTestId("nav-alerts-filter-triggered"),
      ).not.toBeInTheDocument();
      expect(
        within(updatedFilterBar).getByTestId("nav-alerts-filter-approaching"),
      ).toHaveTextContent("Approaching (1)");
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:stop"),
      ).toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:target"),
      ).toBeInTheDocument();

      // Dismiss the approaching alert too -> only 1 watching alert remains -> filter bar hides cleanly
      fireEvent.click(within(popover).getByTestId("nav-alert-dismiss-NVDA:stop"));
      await act(async () => {
        await Promise.resolve();
      });
      expect(
        within(popover).queryByTestId("nav-alerts-filter-bar"),
      ).not.toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:target"),
      ).toBeInTheDocument();
    } finally {
      audio.restore();
    }
  });
});

describe("Cycle 127C: Alerts Hub Clear Triggered & Dual-Market Scope Filter", () => {
  const BRUSHED_GOLD_ACTIVE_CLASS =
    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";

  function mockDualMarketQuotes(params: {
    usRows?: Array<{ ticker: string; price: number }>;
    hkRows?: Array<{ ticker: string; price: number }>;
  }) {
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        const rows = (params.hkRows ?? []).map((row) => ({
          ticker: row.ticker,
          sectors: ["hk_china_tech"],
          price: row.price,
          change_1d_pct: -0.5,
          change_1w_pct: 0.8,
          volume: 15_000_000,
          error: null,
        }));
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1_700_000_100,
          count: rows.length,
          rows,
        };
      }
      const rows = (params.usRows ?? []).map((row) => ({
        ticker: row.ticker,
        sectors: ["us_technology"],
        price: row.price,
        change_1d_pct: -0.7,
        change_1w_pct: 1.2,
        volume: 35_000_000,
        error: null,
      }));
      return {
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1_700_000_100,
        count: rows.length,
        rows,
      };
    });
  }

  it("hides nav-alerts-clear-triggered-btn at 0 triggered, shows exact count across US+HKEX triggered alerts, removes ONLY triggered alerts while preserving watching/approaching stops & targets, and plays tick audio", async () => {
    const audio = installAlertAudioMock();
    try {
      setDeskSoundEnabled(true);

      // Phase 1: 0 triggered alerts -> button hidden
      mockDualMarketQuotes({
        usRows: [{ ticker: "NVDA", price: 200 }],
        hkRows: [{ ticker: "0700.HK", price: 525 }],
      });

      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });
      armTickerPlanAlerts({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        entryPrice: 510,
        stopPrice: 495,
        targetPrice: 570,
        armedSpot: 525,
      });

      const { unmount } = render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const quietPopover = screen.getByTestId("nav-alerts-popover");
      await waitFor(() => {
        expect(
          within(quietPopover).getAllByText(/Spot \$200\.00/i),
        ).toHaveLength(3);
      });
      expect(
        within(quietPopover).queryByTestId("nav-alerts-clear-triggered-btn"),
      ).not.toBeInTheDocument();
      unmount();

      // Phase 2: 2 triggered (NVDA:entry, 0700.HK:entry), 2 approaching (NVDA:stop, 0700.HK:stop), 2 watching (targets)
      mockDualMarketQuotes({
        usRows: [{ ticker: "NVDA", price: 193 }], // <= 195 entry (triggered), 1.58% above 190 stop (approaching)
        hkRows: [{ ticker: "0700.HK", price: 503 }], // <= 510 entry (triggered), 1.62% above 495 stop (approaching)
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(
          within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
        ).toHaveTextContent("Clear Triggered (2)");
      });

      expect(audio.oscillators).toHaveLength(0);
      fireEvent.click(
        within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
      );
      await act(async () => {
        await Promise.resolve();
      });

      // Plays tick sound (880Hz)
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );

      // Only triggered alerts removed; approaching stops and watching targets remain untouched
      expect(
        within(popover).queryByTestId("nav-alerts-clear-triggered-btn"),
      ).not.toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-row-NVDA:entry"),
      ).not.toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-row-0700.HK:entry"),
      ).not.toBeInTheDocument();

      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:stop"),
      ).toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:target"),
      ).toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-0700.HK:stop"),
      ).toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-0700.HK:target"),
      ).toBeInTheDocument();

      const remaining = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as LevelAlertRule[];
      expect(new Set(remaining.map((r) => r.id))).toEqual(
        new Set([
          "NVDA:stop",
          "NVDA:target",
          "0700.HK:stop",
          "0700.HK:target",
        ]),
      );
    } finally {
      audio.restore();
    }
  });

  it("clears editingAlertId when Clear Triggered removes the edited alert, resets ✓ Copied, and preserves inline edits on non-triggered alerts", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      mockDualMarketQuotes({
        usRows: [{ ticker: "NVDA", price: 193 }], // entry 195 triggered, stop 190 approaching, target 220 watching
      });

      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });

      const { unmount } = render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(
          within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
        ).toHaveTextContent("Clear Triggered (1)");
      });

      // 1. Copy Alerts -> ✓ Copied, then open inline edit on triggered NVDA:entry
      const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });

      fireEvent.click(
        within(popover).getByTestId("nav-alert-edit-btn-NVDA:entry"),
      );
      expect(
        within(popover).getByTestId("nav-alert-edit-input-NVDA:entry"),
      ).toBeInTheDocument();

      // Click Clear Triggered (1) -> closes edited triggered alert & resets Copy Alerts state
      fireEvent.click(
        within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
      );
      await act(async () => {
        await Promise.resolve();
      });

      expect(
        within(popover).queryByTestId("nav-alert-edit-input-NVDA:entry"),
      ).not.toBeInTheDocument();
      expect(copyBtn).toHaveTextContent("Copy Alerts");
      unmount();

      // 2. Re-arm and open inline edit on NON-triggered NVDA:target -> Clear Triggered keeps that edit intact
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover2 = screen.getByTestId("nav-alerts-popover");
      await waitFor(() => {
        expect(
          within(popover2).getByTestId("nav-alerts-clear-triggered-btn"),
        ).toHaveTextContent("Clear Triggered (1)");
      });

      fireEvent.click(
        within(popover2).getByTestId("nav-alert-edit-btn-NVDA:target"),
      );
      expect(
        within(popover2).getByTestId("nav-alert-edit-input-NVDA:target"),
      ).toBeInTheDocument();

      fireEvent.click(
        within(popover2).getByTestId("nav-alerts-clear-triggered-btn"),
      );
      await act(async () => {
        await Promise.resolve();
      });

      expect(
        within(popover2).getByTestId("nav-alert-edit-input-NVDA:target"),
      ).toBeInTheDocument();
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("hides nav-alerts-market-filter when alerts are single-market (US-only or HKEX-only)", async () => {
    mockDualMarketQuotes({
      usRows: [
        { ticker: "NVDA", price: 200 },
        { ticker: "MSFT", price: 420 },
      ],
      hkRows: [
        { ticker: "0700.HK", price: 520 },
        { ticker: "9988.HK", price: 98 },
      ],
    });

    // 1. US-only multi-ticker alerts -> market filter stays hidden
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });
    armTickerPlanAlerts({
      ticker: "MSFT",
      currencyPrefix: "$",
      entryPrice: 410,
      stopPrice: 395,
      targetPrice: 450,
      armedSpot: 420,
    });

    const { unmount } = render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const usPopover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });
    expect(
      within(usPopover).queryByTestId("nav-alerts-market-filter"),
    ).not.toBeInTheDocument();
    unmount();

    // 2. HKEX-only multi-ticker alerts -> market filter stays hidden
    clearAllLevelAlerts();
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 510,
      stopPrice: 495,
      targetPrice: 570,
      armedSpot: 520,
    });
    armTickerPlanAlerts({
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      entryPrice: 95,
      stopPrice: 88,
      targetPrice: 112,
      armedSpot: 98,
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const hkPopover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
    });
    expect(
      within(hkPopover).queryByTestId("nav-alerts-market-filter"),
    ).not.toBeInTheDocument();
  });

  it("renders nav-alerts-market-filter with accurate All/HKEX/US counts when US + HKEX alerts coexist, toggles filters with brushed-gold active pill styling, and plays tick audio", async () => {
    const audio = installAlertAudioMock();
    try {
      setDeskSoundEnabled(true);
      mockDualMarketQuotes({
        usRows: [{ ticker: "NVDA", price: 200 }],
        hkRows: [{ ticker: "0700.HK", price: 520 }],
      });

      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:entry",
        ticker: "0700.HK",
        kind: "entry",
        label: "Limit Entry",
        price: 510,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 520,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:target",
        ticker: "0700.HK",
        kind: "target",
        label: "Base Target",
        price: 560,
        direction: "above",
        currencyPrefix: "HK$",
        armedSpot: 520,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
      });

      const marketBar = within(popover).getByTestId("nav-alerts-market-filter");
      const allChip = within(marketBar).getByTestId("nav-alerts-market-all");
      const hkChip = within(marketBar).getByTestId("nav-alerts-market-hk");
      const usChip = within(marketBar).getByTestId("nav-alerts-market-us");

      expect(allChip).toHaveTextContent("All (5)");
      expect(hkChip).toHaveTextContent("HKEX (2)");
      expect(usChip).toHaveTextContent("US (3)");

      // Default active chip is All with brushed-gold styling
      expect(allChip).toHaveAttribute("aria-pressed", "true");
      expect(allChip.className).toContain(BRUSHED_GOLD_ACTIVE_CLASS);
      expect(hkChip).toHaveAttribute("aria-pressed", "false");
      expect(usChip).toHaveAttribute("aria-pressed", "false");

      // Re-clicking already active All does not fire extra tick audio
      fireEvent.click(allChip);
      expect(audio.oscillators).toHaveLength(0);

      // Switch to HKEX -> shows ONLY .HK rows, applies brushed-gold styling, fires tick
      fireEvent.click(hkChip);
      expect(hkChip).toHaveAttribute("aria-pressed", "true");
      expect(hkChip.className).toContain(BRUSHED_GOLD_ACTIVE_CLASS);
      expect(allChip).toHaveAttribute("aria-pressed", "false");
      expect(allChip.className).not.toContain("bg-[#fef9eb]");
      expect(
        within(popover).getByTestId("nav-alert-row-0700.HK:entry"),
      ).toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-0700.HK:target"),
      ).toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-row-NVDA:entry"),
      ).not.toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );

      // Switch to US -> shows ONLY US rows, applies brushed-gold styling, fires tick
      fireEvent.click(usChip);
      expect(usChip).toHaveAttribute("aria-pressed", "true");
      expect(usChip.className).toContain(BRUSHED_GOLD_ACTIVE_CLASS);
      expect(hkChip).toHaveAttribute("aria-pressed", "false");
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:entry"),
      ).toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:stop"),
      ).toBeInTheDocument();
      expect(
        within(popover).getByTestId("nav-alert-row-NVDA:target"),
      ).toBeInTheDocument();
      expect(
        within(popover).queryByTestId("nav-alert-row-0700.HK:entry"),
      ).not.toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(2);
    } finally {
      audio.restore();
    }
  });

  it("composes Market filter (HKEX/US) seamlessly with Status filter (Triggered/Approaching) and auto-falls back when a market lacks the active status", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 193 }], // entry 195 triggered, stop 190 approaching (1.58%), target 220 watching
      hkRows: [{ ticker: "0700.HK", price: 505 }], // entry 510 triggered, stop 480 watching, target 570 watching (0 approaching)
    });

    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 510,
      stopPrice: 480,
      targetPrice: 570,
      armedSpot: 520,
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");

    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-filter-triggered"),
      ).toHaveTextContent("Triggered (2)");
    });

    // Global status counts under All (6)
    expect(
      within(popover).getByTestId("nav-alerts-filter-all"),
    ).toHaveTextContent("All (6)");
    expect(
      within(popover).getByTestId("nav-alerts-filter-approaching"),
    ).toHaveTextContent("Approaching (1)");

    // Filter Market=HKEX -> Status bar updates to All (3) & Triggered (1), omits Approaching (0 in HKEX)
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-hk"));
    expect(
      within(popover).getByTestId("nav-alerts-filter-all"),
    ).toHaveTextContent("All (3)");
    expect(
      within(popover).getByTestId("nav-alerts-filter-triggered"),
    ).toHaveTextContent("Triggered (1)");
    expect(
      within(popover).queryByTestId("nav-alerts-filter-approaching"),
    ).not.toBeInTheDocument();

    // Compose HKEX + Triggered -> ONLY 0700.HK:entry renders
    fireEvent.click(within(popover).getByTestId("nav-alerts-filter-triggered"));
    expect(
      within(popover).getByTestId("nav-alert-row-0700.HK:entry"),
    ).toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alert-row-0700.HK:stop"),
    ).not.toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alert-row-NVDA:entry"),
    ).not.toBeInTheDocument();

    // Switch Market=US while Triggered is active -> keeps Triggered and shows ONLY NVDA:entry
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-us"));
    expect(
      within(popover).getByTestId("nav-alert-row-NVDA:entry"),
    ).toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alert-row-0700.HK:entry"),
    ).not.toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alert-row-NVDA:stop"),
    ).not.toBeInTheDocument();

    // Switch Status=Approaching under US -> shows ONLY NVDA:stop
    fireEvent.click(
      within(popover).getByTestId("nav-alerts-filter-approaching"),
    );
    expect(
      within(popover).getByTestId("nav-alert-row-NVDA:stop"),
    ).toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alert-row-NVDA:entry"),
    ).not.toBeInTheDocument();

    // Switch Market=HKEX while Approaching is active (HKEX has 0 approaching) -> auto-falls back to All (3) so list is never empty
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-hk"));
    expect(
      within(popover).getByTestId("nav-alerts-filter-all"),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      within(popover).getByTestId("nav-alert-row-0700.HK:entry"),
    ).toBeInTheDocument();
    expect(
      within(popover).getByTestId("nav-alert-row-0700.HK:stop"),
    ).toBeInTheDocument();
    expect(
      within(popover).getByTestId("nav-alert-row-0700.HK:target"),
    ).toBeInTheDocument();
  });

  it("scopes Copy Alerts Markdown cleanly to the active market (and composed market+status) filter while keeping default All behavior intact", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      mockDualMarketQuotes({
        usRows: [{ ticker: "NVDA", price: 193 }], // entry 195 triggered, target 220 watching
        hkRows: [{ ticker: "0700.HK", price: 505 }], // entry 510 triggered, target 570 watching
      });

      upsertSingleLevelAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Limit Entry",
        price: 195,
        direction: "below",
        currencyPrefix: "$",
        armedSpot: 200,
      });
      upsertSingleLevelAlert({
        id: "NVDA:target",
        ticker: "NVDA",
        kind: "target",
        label: "Base Target",
        price: 220,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 200,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:entry",
        ticker: "0700.HK",
        kind: "entry",
        label: "Limit Entry",
        price: 510,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 520,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:target",
        ticker: "0700.HK",
        kind: "target",
        label: "Base Target",
        price: 570,
        direction: "above",
        currencyPrefix: "HK$",
        armedSpot: 520,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(
          within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
        ).toHaveTextContent("Clear Triggered (2)");
      });

      const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");

      // 1. Default All -> copies all 4 alerts (both US and HKEX)
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });
      const allMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(allMd).toContain("(4 active · 2 triggered)");
      expect(allMd).toContain("| NVDA |");
      expect(allMd).toContain("| 0700.HK |");

      // 2. Switch to HKEX -> resets ✓ Copied and copies ONLY HKEX alerts
      fireEvent.click(within(popover).getByTestId("nav-alerts-market-hk"));
      expect(copyBtn).toHaveTextContent("Copy Alerts");

      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(2);
      });
      const hkMd = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(hkMd).toContain("(2 active · 1 triggered)");
      expect(hkMd).toContain("| 0700.HK | Limit Entry | <= HK$510.00 | HK$505.00 | TRIGGERED |");
      expect(hkMd).toContain("| 0700.HK | Base Target | >= HK$570.00 |");
      expect(hkMd).not.toContain("| NVDA |");

      // 3. Compose HKEX + Triggered -> copies ONLY the triggered HKEX row
      fireEvent.click(within(popover).getByTestId("nav-alerts-filter-triggered"));
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(3);
      });
      const hkTriggeredMd = String(writeText.mock.calls[2]?.[0] ?? "");
      expect(hkTriggeredMd).toContain("(1 active · 1 triggered)");
      expect(hkTriggeredMd).toContain("| 0700.HK | Limit Entry |");
      expect(hkTriggeredMd).not.toContain("| 0700.HK | Base Target |");
      expect(hkTriggeredMd).not.toContain("| NVDA |");

      // 4. Switch to US + All status -> copies ONLY US alerts
      fireEvent.click(within(popover).getByTestId("nav-alerts-market-us"));
      fireEvent.click(within(popover).getByTestId("nav-alerts-filter-all"));
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(4);
      });
      const usMd = String(writeText.mock.calls[3]?.[0] ?? "");
      expect(usMd).toContain("(2 active · 1 triggered)");
      expect(usMd).toContain("| NVDA | Limit Entry | <= $195.00 | $193.00 | TRIGGERED |");
      expect(usMd).toContain("| NVDA | Base Target | >= $220.00 |");
      expect(usMd).not.toContain("| 0700.HK |");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("auto-resets market filter cleanly with zero stale state when all HKEX or US alerts are removed via popover dismiss or external store removal", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 200 }],
      hkRows: [{ ticker: "0700.HK", price: 520 }],
    });

    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Limit Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");

    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-market-filter"),
      ).toBeInTheDocument();
      expect(within(popover).getByText(/Spot \$200\.00/i)).toBeInTheDocument();
    });

    // 1. Select HKEX, then dismiss the only HKEX alert inside popover -> filter bar hides and NVDA immediately reappears
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-hk"));
    expect(
      within(popover).queryByTestId("nav-alert-row-NVDA:entry"),
    ).not.toBeInTheDocument();

    const callsBeforeDismiss = vi.mocked(api.fetchMarketQuotes).mock.calls.length;
    fireEvent.click(within(popover).getByTestId("nav-alert-dismiss-0700.HK:entry"));
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(callsBeforeDismiss + 1);
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      within(popover).queryByTestId("nav-alerts-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      within(popover).getByTestId("nav-alert-row-NVDA:entry"),
    ).toBeInTheDocument();

    // Re-adding a HKEX alert starts cleanly on All (not stuck on stale HKEX filter)
    const callsBeforeReadd = vi.mocked(api.fetchMarketQuotes).mock.calls.length;
    act(() => {
      upsertSingleLevelAlert({
        id: "9988.HK:entry",
        ticker: "9988.HK",
        kind: "entry",
        label: "Limit Entry",
        price: 92,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 98,
      });
    });
    await waitFor(() => {
      expect(
        vi.mocked(api.fetchMarketQuotes).mock.calls.length,
      ).toBeGreaterThanOrEqual(callsBeforeReadd + 2);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const marketBarAgain = within(popover).getByTestId(
      "nav-alerts-market-filter",
    );
    expect(
      within(marketBarAgain).getByTestId("nav-alerts-market-all"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(popover).getByTestId("nav-alert-row-NVDA:entry"),
    ).toBeInTheDocument();
    expect(
      within(popover).getByTestId("nav-alert-row-9988.HK:entry"),
    ).toBeInTheDocument();

    // 2. Select US, then remove NVDA externally via store -> filter bar hides and 9988.HK immediately appears via derived effectiveMarketFilter
    fireEvent.click(within(marketBarAgain).getByTestId("nav-alerts-market-us"));
    expect(
      within(popover).queryByTestId("nav-alert-row-9988.HK:entry"),
    ).not.toBeInTheDocument();

    const callsBeforeExternalRemove =
      vi.mocked(api.fetchMarketQuotes).mock.calls.length;
    act(() => {
      removeLevelAlert("NVDA:entry");
    });
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(
        callsBeforeExternalRemove + 1,
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      within(popover).queryByTestId("nav-alerts-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      within(popover).getByTestId("nav-alert-row-9988.HK:entry"),
    ).toBeInTheDocument();
  });

  it("resets marketFilter back to All when closing and reopening nav-alerts-popover", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 200 }],
      hkRows: [{ ticker: "0700.HK", price: 520 }],
    });

    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Limit Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });

    render(<AppNav />);
    const bell = screen.getByTestId("nav-alerts-bell");
    fireEvent.click(bell);
    const popover = screen.getByTestId("nav-alerts-popover");

    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-market-filter"),
      ).toBeInTheDocument();
      expect(within(popover).getByText(/Spot \$200\.00/i)).toBeInTheDocument();
    });

    fireEvent.click(within(popover).getByTestId("nav-alerts-market-hk"));
    expect(
      within(popover).getByTestId("nav-alerts-market-hk"),
    ).toHaveAttribute("aria-pressed", "true");

    // Close popover with Escape, then reopen -> market filter resets to All
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("nav-alerts-popover")).not.toBeInTheDocument();

    const callsBeforeReopen = vi.mocked(api.fetchMarketQuotes).mock.calls.length;
    fireEvent.click(bell);
    const reopened = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(
        vi.mocked(api.fetchMarketQuotes).mock.calls.length,
      ).toBeGreaterThanOrEqual(callsBeforeReopen + 2);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(
      within(reopened).getByTestId("nav-alerts-market-all"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(reopened).getByTestId("nav-alert-row-NVDA:entry"),
    ).toBeInTheDocument();
    expect(
      within(reopened).getByTestId("nav-alert-row-0700.HK:entry"),
    ).toBeInTheDocument();
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero al-surface-card, mobile min-w-0/max-w-full safety, and zero duplicate checkmarks across dual-market toolbar & chips", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      mockDualMarketQuotes({
        usRows: [{ ticker: "NVDA", price: 193 }],
        hkRows: [{ ticker: "0700.HK", price: 505 }],
      });

      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });
      armTickerPlanAlerts({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        entryPrice: 510,
        stopPrice: 495,
        targetPrice: 570,
        armedSpot: 520,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(
          within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
        ).toBeInTheDocument();
      });

      // Zero glass / blur / translucent card classes anywhere in the popover
      expect(popover.className).toContain("bg-white");
      expect(popover.className).toContain("dark:bg-[#161e2e]");
      expect(popover.className).toContain("max-w-full");
      expect(popover.innerHTML).not.toContain("al-glass");
      expect(popover.innerHTML).not.toContain("backdrop-blur");
      expect(popover.innerHTML).not.toContain("al-surface-card");

      // Mobile 390px safety classes on market filter group, chips, and clear-triggered button
      const marketBar = within(popover).getByTestId("nav-alerts-market-filter");
      expect(marketBar.className).toContain("min-w-0");
      expect(marketBar.className).toContain("max-w-full");
      expect(marketBar.className).toContain("flex-wrap");
      for (const id of [
        "nav-alerts-market-all",
        "nav-alerts-market-hk",
        "nav-alerts-market-us",
      ]) {
        const chip = within(marketBar).getByTestId(id);
        expect(chip.className).toContain("min-w-0");
        expect(chip.className).toContain("max-w-full");
      }

      const clearTriggeredBtn = within(popover).getByTestId(
        "nav-alerts-clear-triggered-btn",
      );
      expect(clearTriggeredBtn.className).toContain("min-w-0");
      expect(clearTriggeredBtn.className).toContain("max-w-full");

      // Zero duplicate checkmarks when Copy Alerts flips to ✓ Copied
      const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });
      const checkmarkCount = (copyBtn.textContent ?? "").match(/✓/g)?.length ?? 0;
      expect(checkmarkCount).toBe(1);
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });
});
