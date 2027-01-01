/**
 * Unit & component tests for Cycle 185 Track 185B:
 * AppNav Global Armed Alerts Hub Conditional Kind Filter (`nav-alerts-kind-filter`)
 * and 1-Click `Hide $` / `Show $` Privacy Mask (`nav-alerts-privacy-btn`).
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
  MASKED_ALERT_PRICE,
  buildLevelAlertsChecklistMarkdown,
  classifyAlertKindBucket,
  filterNavAlertsByKind,
  formatAlertSubtitle,
  formatAlertTriggerPrice,
  type NavAlertKindFilter,
} from "@/components/AppNav";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  evaluateLevelAlerts,
  removeLevelAlert,
  upsertSingleLevelAlert,
  type EvaluatedLevelAlert,
} from "@/lib/level-alerts-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
}));

const BRUSHED_GOLD_ACTIVE_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function makeEvaluatedAlert(
  overrides: Partial<EvaluatedLevelAlert> & { id: string; ticker: string },
): EvaluatedLevelAlert {
  const isHk = overrides.ticker.toUpperCase().endsWith(".HK");
  return {
    kind: "entry",
    label: "Limit Entry",
    price: 100,
    direction: "below",
    currencyPrefix: isHk ? "HK$" : "$",
    createdAt: "2026-06-01T00:00:00Z",
    spot: 105,
    distancePct: 5,
    status: "watching",
    quoteDiverged: false,
    ...overrides,
  };
}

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
        scanned_at: 1_700_000_200,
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
      scanned_at: 1_700_000_200,
      count: rows.length,
      rows,
    };
  });
}

function getRenderedAlertRowIds(popover: HTMLElement): string[] {
  const rows = popover.querySelectorAll<HTMLElement>(
    '[data-testid^="nav-alert-row-"]',
  );
  return Array.from(rows).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("nav-alert-row-", ""),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  mockDualMarketQuotes({});
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  clearAllLevelAlerts();
  vi.restoreAllMocks();
});

describe("AppNav Alerts Kind Filter & Privacy Pure Helpers", () => {
  it("1. classifyAlertKindBucket maps stop, target, and entry kinds onto canonical buckets", () => {
    expect(classifyAlertKindBucket("stop")).toBe("stop");
    expect(classifyAlertKindBucket("target")).toBe("target");
    expect(classifyAlertKindBucket("entry")).toBe("entry");
  });

  it("2. filterNavAlertsByKind returns a non-mutated shallow copy for default/all and empty arrays", () => {
    const sample = [
      makeEvaluatedAlert({ id: "NVDA:stop", ticker: "NVDA", kind: "stop" }),
      makeEvaluatedAlert({ id: "NVDA:target", ticker: "NVDA", kind: "target" }),
      makeEvaluatedAlert({ id: "NVDA:entry", ticker: "NVDA", kind: "entry" }),
    ];

    const defaultRes = filterNavAlertsByKind(sample);
    const allRes = filterNavAlertsByKind(sample, "all");

    expect(defaultRes).toEqual(sample);
    expect(defaultRes).not.toBe(sample);
    expect(allRes).toEqual(sample);
    expect(allRes).not.toBe(sample);
    expect(filterNavAlertsByKind([], "stop")).toEqual([]);
  });

  it("3. filterNavAlertsByKind filters stop, target, and entry buckets accurately without mutating input", () => {
    const sample = [
      makeEvaluatedAlert({ id: "NVDA:stop", ticker: "NVDA", kind: "stop" }),
      makeEvaluatedAlert({
        id: "0700.HK:target",
        ticker: "0700.HK",
        kind: "target",
      }),
      makeEvaluatedAlert({ id: "MSFT:entry", ticker: "MSFT", kind: "entry" }),
      makeEvaluatedAlert({
        id: "0700.HK:stop",
        ticker: "0700.HK",
        kind: "stop",
      }),
    ];
    const snapshotIds = sample.map((item) => item.id);

    const stopMode: NavAlertKindFilter = "stop";
    expect(filterNavAlertsByKind(sample, stopMode).map((i) => i.id)).toEqual([
      "NVDA:stop",
      "0700.HK:stop",
    ]);
    expect(filterNavAlertsByKind(sample, "target").map((i) => i.id)).toEqual([
      "0700.HK:target",
    ]);
    expect(filterNavAlertsByKind(sample, "entry").map((i) => i.id)).toEqual([
      "MSFT:entry",
    ]);
    expect(sample.map((item) => item.id)).toEqual(snapshotIds);
  });

  it("4. formatAlertTriggerPrice formats US/HKEX prices normally and masks to •••• with zero currency leaks when hidePrices is true", () => {
    expect(formatAlertTriggerPrice(195.5, "$")).toBe("$195.50");
    expect(formatAlertTriggerPrice(510, "HK$", false)).toBe("HK$510.00");
    expect(formatAlertTriggerPrice(Number.NaN, "$", false)).toBe("$0.00");

    const maskedUs = formatAlertTriggerPrice(195.5, "$", true);
    const maskedHk = formatAlertTriggerPrice(510, "HK$", true);
    expect(maskedUs).toBe(MASKED_ALERT_PRICE);
    expect(maskedHk).toBe("••••");
    expect(maskedUs).not.toContain("$");
    expect(maskedHk).not.toContain("HK$");
  });

  it("5. formatAlertSubtitle masks spot and diverged anchor prices while preserving proximity % and status prose", () => {
    const watching = makeEvaluatedAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      price: 190,
      spot: 194,
      distancePct: 2.1,
      status: "watching",
    });
    const triggered = makeEvaluatedAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      price: 510,
      spot: 505,
      distancePct: 0,
      status: "triggered",
    });
    const diverged = makeEvaluatedAlert({
      id: "MSFT:target",
      ticker: "MSFT",
      kind: "target",
      price: 460,
      spot: 320,
      armedSpot: 425,
      distancePct: null,
      status: "watching",
      quoteDiverged: true,
    });

    expect(formatAlertSubtitle(watching, true)).toBe("Spot •••• · 2.1% away");
    expect(formatAlertSubtitle(triggered, true)).toBe("Spot •••• · level hit");
    expect(formatAlertSubtitle(diverged, true)).toBe(
      "Plan anchor •••• · quote feed differs",
    );
    expect(formatAlertSubtitle(watching, false)).toBe(
      "Spot $194.00 · 2.1% away",
    );
  });

  it("6. buildLevelAlertsChecklistMarkdown masks trigger, spot, and anchor prices to •••• with zero $ or HK$ leaks when hidePrices is true", () => {
    const evaluated = evaluateLevelAlerts(
      [
        {
          id: "NVDA:entry",
          ticker: "NVDA",
          kind: "entry",
          label: "Limit Entry",
          price: 195,
          direction: "below",
          currencyPrefix: "$",
          createdAt: "2026-06-01T00:00:00Z",
          armedSpot: 200,
        },
        {
          id: "0700.HK:target",
          ticker: "0700.HK",
          kind: "target",
          label: "Base Target",
          price: 570,
          direction: "above",
          currencyPrefix: "HK$",
          createdAt: "2026-06-01T00:00:00Z",
          armedSpot: 520,
        },
        {
          id: "MSFT:stop",
          ticker: "MSFT",
          kind: "stop",
          label: "Hard Stop",
          price: 400,
          direction: "below",
          currencyPrefix: "$",
          createdAt: "2026-06-01T00:00:00Z",
          armedSpot: 430,
        },
      ],
      new Map([
        ["NVDA", 193],
        ["0700.HK", 520],
        ["MSFT", 290], // diverged >20% from 430 anchor
      ]),
    );

    const maskedMd = buildLevelAlertsChecklistMarkdown(evaluated, {
      hidePrices: true,
    });
    expect(maskedMd).toContain("| NVDA | Limit Entry | <= •••• | •••• | TRIGGERED |");
    expect(maskedMd).toContain(
      "| 0700.HK | Base Target | >= •••• | •••• | Armed (+9.6%) |",
    );
    expect(maskedMd).toContain(
      "| MSFT | Hard Stop | <= •••• | •••• (anchor) | Armed (quote differs) |",
    );
    expect(maskedMd).not.toContain("$");
    expect(maskedMd).not.toContain("HK$");

    // Default unmasked Markdown remains unchanged
    const unmaskedMd = buildLevelAlertsChecklistMarkdown(evaluated);
    expect(unmaskedMd).toContain("<= $195.00");
    expect(unmaskedMd).toContain(">= HK$570.00");
  });
});

describe("AppNav Conditional Kind Filter UI & Composition", () => {
  it("7. hides nav-alerts-kind-filter at 0, 1, or single-kind alerts and renders with group semantics once distinctKindBuckets >= 2", async () => {
    // 0 alerts
    const r0 = render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    expect(
      within(screen.getByTestId("nav-alerts-popover")).queryByTestId(
        "nav-alerts-kind-filter",
      ),
    ).not.toBeInTheDocument();
    r0.unmount();

    // 2 stops only (1 distinct bucket) -> stays hidden
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 185,
      direction: "below",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "AAPL:stop",
      ticker: "AAPL",
      kind: "stop",
      label: "Hard Stop",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
    });
    const r1 = render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    expect(
      within(screen.getByTestId("nav-alerts-popover")).queryByTestId(
        "nav-alerts-kind-filter",
      ),
    ).not.toBeInTheDocument();
    r1.unmount();

    // Add 1 target -> 2 distinct buckets -> kind filter renders with exact ARIA role/label
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "Base Target",
      price: 225,
      direction: "above",
      currencyPrefix: "$",
    });
    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    const kindBar = within(popover).getByTestId("nav-alerts-kind-filter");
    expect(kindBar).toHaveAttribute("role", "group");
    expect(kindBar).toHaveAttribute("aria-label", "Filter alerts by type");
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });
  });

  it("8. renders only non-empty kind chips with accurate counts and omits 0-count buckets", async () => {
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 185,
      direction: "below",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "Base Target",
      price: 225,
      direction: "above",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "AAPL:target",
      ticker: "AAPL",
      kind: "target",
      label: "2R Target",
      price: 240,
      direction: "above",
      currencyPrefix: "$",
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    const kindBar = within(popover).getByTestId("nav-alerts-kind-filter");

    expect(
      within(kindBar).getByTestId("nav-alerts-kind-all"),
    ).toHaveTextContent("All Types (3)");
    expect(
      within(kindBar).getByTestId("nav-alerts-kind-stop"),
    ).toHaveTextContent("Stops (1)");
    expect(
      within(kindBar).getByTestId("nav-alerts-kind-target"),
    ).toHaveTextContent("Targets (2)");
    expect(
      within(kindBar).queryByTestId("nav-alerts-kind-entry"),
    ).not.toBeInTheDocument();

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });
  });

  it("9. filters rows live across All Types / Stops / Targets / Entries with brushed-gold active styling, aria-pressed, and data-active", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 200 }],
    });
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 188,
      targetPrice: 225,
      armedSpot: 200,
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
    });

    const kindBar = within(popover).getByTestId("nav-alerts-kind-filter");
    const allChip = within(kindBar).getByTestId("nav-alerts-kind-all");
    const stopChip = within(kindBar).getByTestId("nav-alerts-kind-stop");
    const targetChip = within(kindBar).getByTestId("nav-alerts-kind-target");
    const entryChip = within(kindBar).getByTestId("nav-alerts-kind-entry");

    expect(allChip).toHaveAttribute("aria-pressed", "true");
    expect(allChip).toHaveAttribute("data-active", "true");
    for (const token of BRUSHED_GOLD_ACTIVE_TOKENS) {
      expect(allChip.className).toContain(token);
    }

    fireEvent.click(stopChip);
    expect(stopChip).toHaveAttribute("aria-pressed", "true");
    expect(stopChip).toHaveAttribute("data-active", "true");
    expect(allChip).toHaveAttribute("aria-pressed", "false");
    expect(allChip).toHaveAttribute("data-active", "false");
    for (const token of BRUSHED_GOLD_ACTIVE_TOKENS) {
      expect(stopChip.className).toContain(token);
    }
    expect(getRenderedAlertRowIds(popover)).toEqual(["NVDA:stop"]);

    fireEvent.click(targetChip);
    expect(targetChip).toHaveAttribute("aria-pressed", "true");
    expect(targetChip).toHaveAttribute("data-active", "true");
    expect(getRenderedAlertRowIds(popover)).toEqual(["NVDA:target"]);

    fireEvent.click(entryChip);
    expect(entryChip).toHaveAttribute("aria-pressed", "true");
    expect(entryChip).toHaveAttribute("data-active", "true");
    expect(getRenderedAlertRowIds(popover)).toEqual(["NVDA:entry"]);

    fireEvent.click(allChip);
    expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
  });

  it("10. fires playDeskSound('tick') strictly on kind filter change and resets Copied feedback", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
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
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 188,
        targetPrice: 225,
        armedSpot: 200,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");
      const allChip = within(popover).getByTestId("nav-alerts-kind-all");
      const stopChip = within(popover).getByTestId("nav-alerts-kind-stop");
      const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");

      // Re-clicking active All Types does NOT trigger tick audio
      fireEvent.click(allChip);
      expect(soundSpy).not.toHaveBeenCalled();

      // Copy -> ✓ Copied (1 tick)
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });
      expect(soundSpy).toHaveBeenCalledTimes(1);

      // Switching to Stops fires tick and resets ✓ Copied
      fireEvent.click(stopChip);
      expect(soundSpy).toHaveBeenCalledTimes(2);
      expect(soundSpy).toHaveBeenLastCalledWith("tick");
      expect(copyBtn).toHaveTextContent("Copy Alerts");

      // Re-clicking active Stops does NOT trigger extra tick audio
      fireEvent.click(stopChip);
      expect(soundSpy).toHaveBeenCalledTimes(2);
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("11. auto-falls back effectiveKindFilter to all when switching into a market lacking that kind or when last alert of that kind is removed", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 200 }],
      hkRows: [{ ticker: "0700.HK", price: 520 }],
    });
    // US has stop + target + entry; HKEX has entry + target ONLY (0 stops)
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 188,
      targetPrice: 225,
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
      expect(
        within(popover).getByTestId("nav-alerts-market-filter"),
      ).toBeInTheDocument();
    });

    // Select Stops (1) globally -> shows NVDA:stop
    fireEvent.click(within(popover).getByTestId("nav-alerts-kind-stop"));
    expect(getRenderedAlertRowIds(popover)).toEqual(["NVDA:stop"]);

    // Switch Market=HKEX (0 stops) -> effectiveKindFilter falls back cleanly to All Types (2)
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-hk"));
    expect(
      within(popover).getByTestId("nav-alerts-kind-all"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(popover).queryByTestId("nav-alerts-kind-stop"),
    ).not.toBeInTheDocument();
    expect(getRenderedAlertRowIds(popover).sort()).toEqual([
      "0700.HK:entry",
      "0700.HK:target",
    ]);

    // Switch back to All markets, select Stops, and remove NVDA:stop externally -> falls back to All Types cleanly
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-all"));
    fireEvent.click(within(popover).getByTestId("nav-alerts-kind-stop"));
    expect(getRenderedAlertRowIds(popover)).toEqual(["NVDA:stop"]);

    act(() => {
      removeLevelAlert("NVDA:stop");
    });
    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-kind-all"),
      ).toHaveAttribute("aria-pressed", "true");
    });
    expect(
      within(popover).queryByTestId("nav-alerts-kind-stop"),
    ).not.toBeInTheDocument();
    expect(getRenderedAlertRowIds(popover)).toHaveLength(4);
  });

  it("12. composes Kind filter with Market, Status, Search, Sort, and Copy Alerts Markdown cleanly", async () => {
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
        usRows: [
          { ticker: "NVDA", price: 193 }, // NVDA:entry (195) triggered, NVDA:stop (190) approaching, NVDA:target (220) watching
          { ticker: "AAPL", price: 215 }, // AAPL:target (210) triggered, AAPL:target-2r (240) watching
        ],
        hkRows: [
          { ticker: "0700.HK", price: 565 }, // 0700.HK:target (560) triggered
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
        id: "AAPL:target",
        ticker: "AAPL",
        kind: "target",
        label: "Base Target",
        price: 210,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 205,
      });
      upsertSingleLevelAlert({
        id: "AAPL:target-2r",
        ticker: "AAPL",
        kind: "target",
        label: "2R Runner",
        price: 240,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 205,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:target",
        ticker: "0700.HK",
        kind: "target",
        label: "HK Recovery Target",
        price: 560,
        direction: "above",
        currencyPrefix: "HK$",
        armedSpot: 550,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      await waitFor(() => {
        expect(
          within(popover).getByTestId("nav-alerts-kind-target"),
        ).toHaveTextContent("Targets (4)");
      });

      // Market=US -> Targets (3), Stops (1), Entries (1)
      fireEvent.click(within(popover).getByTestId("nav-alerts-market-us"));
      expect(
        within(popover).getByTestId("nav-alerts-kind-target"),
      ).toHaveTextContent("Targets (3)");

      // Kind=Targets + Sort=A–Z -> AAPL:target ($210), AAPL:target-2r ($240), NVDA:target ($220)
      fireEvent.click(within(popover).getByTestId("nav-alerts-kind-target"));
      fireEvent.click(within(popover).getByTestId("nav-alerts-sort-toggle"));
      expect(getRenderedAlertRowIds(popover)).toEqual([
        "AAPL:target",
        "AAPL:target-2r",
        "NVDA:target",
      ]);

      // Status=Triggered within US Targets -> ONLY AAPL:target
      fireEvent.click(
        within(popover).getByTestId("nav-alerts-filter-triggered"),
      );
      expect(getRenderedAlertRowIds(popover)).toEqual(["AAPL:target"]);

      // Copy Alerts exports ONLY the composed visible alert
      fireEvent.click(within(popover).getByTestId("nav-alerts-copy-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });
      const copiedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain("(1 active · 1 triggered)");
      expect(copiedMd).toContain("| AAPL | Base Target |");
      expect(copiedMd).not.toContain("| NVDA |");
      expect(copiedMd).not.toContain("| 0700.HK |");

      // Back to Status=All + Search "2R" -> ONLY AAPL:target-2r
      fireEvent.click(within(popover).getByTestId("nav-alerts-filter-all"));
      fireEvent.change(
        within(popover).getByTestId("nav-alerts-search-input"),
        { target: { value: "2R" } },
      );
      expect(getRenderedAlertRowIds(popover)).toEqual(["AAPL:target-2r"]);
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("13. resets kindFilter cleanly on popover close/reopen, Clear Triggered when bucket empties, and Clear all", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 193 }], // entry 195 triggered, stop 188 watching, target 225 watching
    });
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 188,
      targetPrice: 225,
      armedSpot: 200,
    });

    render(<AppNav />);
    const bell = screen.getByTestId("nav-alerts-bell");
    fireEvent.click(bell);
    let popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
      ).toBeInTheDocument();
    });

    // Select Entries -> close via Escape -> reopen -> resets to All Types
    fireEvent.click(within(popover).getByTestId("nav-alerts-kind-entry"));
    expect(getRenderedAlertRowIds(popover)).toEqual(["NVDA:entry"]);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("nav-alerts-popover")).not.toBeInTheDocument();

    fireEvent.click(bell);
    popover = screen.getByTestId("nav-alerts-popover");
    expect(
      within(popover).getByTestId("nav-alerts-kind-all"),
    ).toHaveAttribute("aria-pressed", "true");

    // Select Entries (the triggered alert) -> click Clear Triggered -> falls back cleanly to All Types (2)
    fireEvent.click(within(popover).getByTestId("nav-alerts-kind-entry"));
    fireEvent.click(
      within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
    );
    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-kind-all"),
      ).toHaveTextContent("All Types (2)");
    });
    expect(
      within(popover).getByTestId("nav-alerts-kind-all"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(popover).queryByTestId("nav-alerts-kind-entry"),
    ).not.toBeInTheDocument();

    // Clear all -> hides kind filter completely
    fireEvent.click(within(popover).getByTestId("nav-alerts-clear-all"));
    expect(
      within(popover).queryByTestId("nav-alerts-kind-filter"),
    ).not.toBeInTheDocument();
  });
});

describe("AppNav 1-Click Hide $ / Show $ Privacy Mask", () => {
  it("14. hides nav-alerts-privacy-btn at 0 alerts and renders it beside nav-alerts-copy-btn at >= 1 alert with default Hide $ state", async () => {
    const empty = render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    expect(
      within(screen.getByTestId("nav-alerts-popover")).queryByTestId(
        "nav-alerts-privacy-btn",
      ),
    ).not.toBeInTheDocument();
    empty.unmount();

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

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");
    const privacyBtn = within(popover).getByTestId("nav-alerts-privacy-btn");

    expect(privacyBtn.parentElement).toBe(copyBtn.parentElement);
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-active", "false");
    expect(privacyBtn).toHaveAttribute("aria-label", "Hide alert prices");
    expect(privacyBtn.className).not.toContain("bg-[#fef9eb]");

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });
  });

  it("15. toggles Hide $ ↔ Show $ with brushed-gold active styling, ARIA state, tick audio, and keeps popover open", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    const privacyBtn = within(popover).getByTestId("nav-alerts-privacy-btn");

    fireEvent.mouseDown(privacyBtn);
    fireEvent.click(privacyBtn);

    expect(screen.getByTestId("nav-alerts-popover")).toBeInTheDocument();
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveAttribute("data-active", "true");
    expect(privacyBtn).toHaveAttribute("aria-label", "Show alert prices");
    for (const token of BRUSHED_GOLD_ACTIVE_TOKENS) {
      expect(privacyBtn.className).toContain(token);
    }
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-active", "false");
    expect(privacyBtn).toHaveAttribute("aria-label", "Hide alert prices");
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });
  });

  it("16. masks trigger prices, spot prices, anchor prices, and Re-arm tooltips to •••• while keeping ticker, kind, direction, status, and proximity % visible", async () => {
    mockDualMarketQuotes({
      usRows: [
        { ticker: "NVDA", price: 194 }, // entry 195 triggered; stop 190 -> 2.1% away (watching)
      ],
      hkRows: [
        { ticker: "0700.HK", price: 380 }, // diverged from 520 anchor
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
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 190,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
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
        within(popover).getByTestId("nav-alert-rearm-NVDA:entry"),
      ).toBeInTheDocument();
      expect(within(popover).getByText("Spot $194.00 · 2.1% away")).toBeInTheDocument();
    });

    fireEvent.click(within(popover).getByTestId("nav-alerts-privacy-btn"));

    const entryRow = within(popover).getByTestId("nav-alert-row-NVDA:entry");
    const stopRow = within(popover).getByTestId("nav-alert-row-NVDA:stop");
    const hkRow = within(popover).getByTestId("nav-alert-row-0700.HK:target");

    for (const row of [entryRow, stopRow, hkRow]) {
      expect(row).toHaveAttribute("data-price-masked", "true");
      expect(row.textContent).not.toContain("$");
      expect(row.textContent).not.toContain("HK$");
    }

    // Triggered US entry keeps ticker, kind, ≤ direction, masked prices, and Triggered badge
    expect(entryRow).toHaveTextContent("NVDA");
    expect(entryRow).toHaveTextContent("Entry");
    expect(entryRow).toHaveTextContent("≤ ••••");
    expect(entryRow).toHaveTextContent("Spot •••• · level hit");
    expect(entryRow).toHaveTextContent("Triggered");

    // Re-arm button title and aria-label also mask prices
    const rearmBtn = within(entryRow).getByTestId("nav-alert-rearm-NVDA:entry");
    expect(rearmBtn.getAttribute("title")).toContain("••••");
    expect(rearmBtn.getAttribute("title")).not.toContain("$");
    expect(rearmBtn.getAttribute("aria-label")).toContain("••••");
    expect(rearmBtn.getAttribute("aria-label")).not.toContain("$");

    // Watching US stop keeps proximity % (2.1% away) visible
    expect(stopRow).toHaveTextContent("NVDA");
    expect(stopRow).toHaveTextContent("Stop");
    expect(stopRow).toHaveTextContent("≤ ••••");
    expect(stopRow).toHaveTextContent("Spot •••• · 2.1% away");

    // Diverged HKEX target masks anchor price too and keeps ≥ direction
    expect(hkRow).toHaveTextContent("0700.HK");
    expect(hkRow).toHaveTextContent("Target");
    expect(hkRow).toHaveTextContent("≥ ••••");
    expect(hkRow).toHaveTextContent("Plan anchor •••• · quote feed differs");
  });

  it("17. toggling Show $ restores exact US $ and HKEX HK$ trigger & spot prices and sets data-price-masked=false", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 194 }],
      hkRows: [{ ticker: "0700.HK", price: 520 }],
    });
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 190,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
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
      expect(within(popover).getByText("Spot $194.00 · 2.1% away")).toBeInTheDocument();
    });

    const privacyBtn = within(popover).getByTestId("nav-alerts-privacy-btn");
    fireEvent.click(privacyBtn); // mask
    expect(within(popover).getByTestId("nav-alert-row-NVDA:stop")).toHaveAttribute(
      "data-price-masked",
      "true",
    );

    fireEvent.click(privacyBtn); // unmask
    const stopRow = within(popover).getByTestId("nav-alert-row-NVDA:stop");
    const hkRow = within(popover).getByTestId("nav-alert-row-0700.HK:target");

    expect(stopRow).toHaveAttribute("data-price-masked", "false");
    expect(stopRow).toHaveTextContent("≤ $190.00");
    expect(stopRow).toHaveTextContent("Spot $194.00 · 2.1% away");

    expect(hkRow).toHaveAttribute("data-price-masked", "false");
    expect(hkRow).toHaveTextContent("≥ HK$570.00");
    expect(hkRow).toHaveTextContent("Spot HK$520.00");
  });

  it("18. Copy Alerts passes hidePrices: true when masked (zero $ or HK$ leaks), composes with kind filter, and toggling Hide $ resets Copied", async () => {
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
        expect(within(popover).getByText("Spot HK$520.00 · 8.8% away")).toBeInTheDocument();
      });

      const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");
      const privacyBtn = within(popover).getByTestId("nav-alerts-privacy-btn");

      // Copy unmasked first -> ✓ Copied
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });
      expect(String(writeText.mock.calls[0]?.[0] ?? "")).toContain("HK$570.00");

      // Turn on Hide $ -> resets ✓ Copied to Copy Alerts
      fireEvent.click(privacyBtn);
      expect(copyBtn).toHaveTextContent("Copy Alerts");

      // Copy masked across both US & HKEX -> ZERO $ or HK$ leaks
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(2);
      });
      const maskedAllMd = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(maskedAllMd).toContain("| NVDA | Limit Entry | <= •••• | •••• | TRIGGERED |");
      expect(maskedAllMd).toContain("| 0700.HK | Base Target | >= •••• | •••• | Armed (+9.6%) |");
      expect(maskedAllMd).not.toContain("$");
      expect(maskedAllMd).not.toContain("HK$");

      // Filter to Targets + Copy while masked -> ONLY masked HKEX target
      fireEvent.click(within(popover).getByTestId("nav-alerts-kind-target"));
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(3);
      });
      const maskedTargetMd = String(writeText.mock.calls[2]?.[0] ?? "");
      expect(maskedTargetMd).toContain("(1 active · 0 triggered)");
      expect(maskedTargetMd).toContain("| 0700.HK | Base Target | >= •••• | •••• |");
      expect(maskedTargetMd).not.toContain("| NVDA |");
      expect(maskedTargetMd).not.toContain("$");
      expect(maskedTargetMd).not.toContain("HK$");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("19. activating Hide $ closes any open inline price editor and preserves privacy state across popover close/reopen", async () => {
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

    render(<AppNav />);
    const bell = screen.getByTestId("nav-alerts-bell");
    fireEvent.click(bell);
    let popover = screen.getByTestId("nav-alerts-popover");

    // Open inline price editor -> exposes price input
    fireEvent.click(
      within(popover).getByTestId("nav-alert-edit-btn-NVDA:entry"),
    );
    expect(
      within(popover).getByTestId("nav-alert-edit-input-NVDA:entry"),
    ).toHaveValue(195);

    // Click Hide $ -> immediately closes inline price editor and masks row
    fireEvent.click(within(popover).getByTestId("nav-alerts-privacy-btn"));
    expect(
      within(popover).queryByTestId("nav-alert-edit-input-NVDA:entry"),
    ).not.toBeInTheDocument();
    expect(
      within(popover).getByTestId("nav-alert-row-NVDA:entry"),
    ).toHaveAttribute("data-price-masked", "true");

    // Close and reopen popover -> privacy remains safely active (never flashes raw $ on reopen)
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("nav-alerts-popover")).not.toBeInTheDocument();

    fireEvent.click(bell);
    popover = screen.getByTestId("nav-alerts-popover");
    expect(
      within(popover).getByTestId("nav-alerts-privacy-btn"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(popover).getByTestId("nav-alert-row-NVDA:entry"),
    ).toHaveAttribute("data-price-masked", "true");
    expect(
      within(popover).getByTestId("nav-alert-row-NVDA:entry").textContent,
    ).not.toContain("$");

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });
  });

  it("20. enforces mobile-safe min-w-0/max-w-full layout, zero duplicate checkmarks, and solid opaque popover styling", async () => {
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
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 188,
        targetPrice: 225,
        armedSpot: 200,
      });

      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");

      const kindBar = within(popover).getByTestId("nav-alerts-kind-filter");
      expect(kindBar.className).toContain("min-w-0");
      expect(kindBar.className).toContain("max-w-full");
      expect(kindBar.className).toContain("flex-wrap");

      for (const id of [
        "nav-alerts-kind-all",
        "nav-alerts-kind-stop",
        "nav-alerts-kind-target",
        "nav-alerts-kind-entry",
      ]) {
        const chip = within(kindBar).getByTestId(id);
        expect(chip.className).toContain("min-w-0");
        expect(chip.className).toContain("max-w-full");
      }

      const privacyBtn = within(popover).getByTestId("nav-alerts-privacy-btn");
      expect(privacyBtn.className).toContain("min-w-0");
      expect(privacyBtn.className).toContain("max-w-full");

      // Activate both kind filter + privacy toggle + copy -> verify zero duplicate checkmarks and solid surfaces
      fireEvent.click(within(kindBar).getByTestId("nav-alerts-kind-stop"));
      fireEvent.click(privacyBtn);
      const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });
      const checkmarkCount = (copyBtn.textContent ?? "").match(/✓/g)?.length ?? 0;
      expect(checkmarkCount).toBe(1);

      const forbiddenGlass = ["al", "glass"].join("-");
      const forbiddenBlur = ["backdrop", "blur"].join("-");
      expect(popover.className).toContain("bg-white");
      expect(popover.className).toContain("dark:bg-[#161e2e]");
      expect(popover.innerHTML).not.toContain(forbiddenGlass);
      expect(popover.innerHTML).not.toContain(forbiddenBlur);
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });
});
