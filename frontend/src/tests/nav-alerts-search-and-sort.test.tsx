/**
 * Unit & component tests for Cycle 158C:
 * Global Armed Alerts Popover Instant Search & Sort (Nearest ↔ A–Z),
 * pure `filterAndSortNavAlerts` helper, market/status filter composition,
 * clipboard export fidelity, and zero-glass / print-hidden craft guardrails.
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

import {
  AppNav,
  filterAndSortNavAlerts,
  type NavAlertSortMode,
} from "@/components/AppNav";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
  type EvaluatedLevelAlert,
} from "@/lib/level-alerts-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
}));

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

describe("filterAndSortNavAlerts (pure unit tests)", () => {
  const sampleAlerts: readonly EvaluatedLevelAlert[] = Object.freeze([
    makeEvaluatedAlert({
      id: "MSFT:target",
      ticker: "MSFT",
      kind: "target",
      label: "Base Target",
      price: 500,
      direction: "above",
      spot: 450,
      distancePct: 10,
      status: "watching",
    }),
    makeEvaluatedAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Limit Entry (20d SMA)",
      price: 510,
      direction: "below",
      spot: 505,
      distancePct: 0,
      status: "triggered",
    }),
    makeEvaluatedAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Floor Protect",
      price: 185,
      direction: "below",
      spot: 187.5,
      distancePct: 1.35,
      status: "approaching",
    }),
    makeEvaluatedAlert({
      id: "0005.HK:target",
      ticker: "0005.HK",
      kind: "target",
      label: "2R Core Trim",
      price: 82,
      direction: "above",
      spot: null,
      distancePct: null,
      status: "watching",
    }),
  ]);

  it("1. returns all items when query is empty or whitespace only", () => {
    const emptyRes = filterAndSortNavAlerts(sampleAlerts, "", "nearest");
    const spaceRes = filterAndSortNavAlerts(sampleAlerts, "   \t  ", "nearest");
    expect(emptyRes).toHaveLength(sampleAlerts.length);
    expect(spaceRes).toHaveLength(sampleAlerts.length);
    expect(emptyRes.map((a) => a.id)).toEqual(spaceRes.map((a) => a.id));
  });

  it("2. matches ticker substrings cleanly across US and HKEX alerts", () => {
    const nvda = filterAndSortNavAlerts(sampleAlerts, "nv", "nearest");
    expect(nvda.map((a) => a.id)).toEqual(["NVDA:stop"]);

    const hk = filterAndSortNavAlerts(sampleAlerts, ".hk", "alpha");
    expect(hk.map((a) => a.id)).toEqual(["0005.HK:target", "0700.HK:entry"]);
  });

  it("3. normalizes shorthand HKEX digits (700, 00700, HKEX:700, 5) to match padded .HK tickers", () => {
    expect(
      filterAndSortNavAlerts(sampleAlerts, "700", "nearest").map((a) => a.id),
    ).toEqual(["0700.HK:entry"]);
    expect(
      filterAndSortNavAlerts(sampleAlerts, "00700", "nearest").map((a) => a.id),
    ).toEqual(["0700.HK:entry"]);
    expect(
      filterAndSortNavAlerts(sampleAlerts, "HKEX:700", "nearest").map(
        (a) => a.id,
      ),
    ).toEqual(["0700.HK:entry"]);
    expect(
      filterAndSortNavAlerts(sampleAlerts, "5", "nearest").map((a) => a.id),
    ).toEqual(["0005.HK:target"]);
  });

  it("4. matches alert label notes case-insensitively", () => {
    expect(
      filterAndSortNavAlerts(sampleAlerts, "20d sma", "nearest").map(
        (a) => a.id,
      ),
    ).toEqual(["0700.HK:entry"]);
    expect(
      filterAndSortNavAlerts(sampleAlerts, "2r core", "nearest").map(
        (a) => a.id,
      ),
    ).toEqual(["0005.HK:target"]);
  });

  it("5. matches alert kind even when custom label omits the kind word", () => {
    // NVDA:stop has label "Hard Floor Protect" (does not contain "stop"), yet kind === "stop"
    expect(
      filterAndSortNavAlerts(sampleAlerts, "stop", "nearest").map((a) => a.id),
    ).toEqual(["NVDA:stop"]);
    expect(
      filterAndSortNavAlerts(sampleAlerts, "target", "alpha").map((a) => a.id),
    ).toEqual(["0005.HK:target", "MSFT:target"]);
  });

  it("6. trims leading/trailing whitespace and ignores letter casing", () => {
    expect(
      filterAndSortNavAlerts(sampleAlerts, "  MsFt  ", "nearest").map(
        (a) => a.id,
      ),
    ).toEqual(["MSFT:target"]);
    expect(
      filterAndSortNavAlerts(sampleAlerts, "  FlOoR pRoTeCt ", "nearest").map(
        (a) => a.id,
      ),
    ).toEqual(["NVDA:stop"]);
  });

  it("7. sorts nearest by status urgency and smallest finite Math.abs(distancePct), sinking null/NaN distancePct last", () => {
    const items: EvaluatedLevelAlert[] = [
      makeEvaluatedAlert({
        id: "W-NULL",
        ticker: "AAA",
        status: "watching",
        distancePct: null,
      }),
      makeEvaluatedAlert({
        id: "W-NAN",
        ticker: "AAB",
        status: "watching",
        distancePct: Number.NaN,
      }),
      makeEvaluatedAlert({
        id: "W-FAR",
        ticker: "ZZZ",
        status: "watching",
        distancePct: 8.5,
      }),
      makeEvaluatedAlert({
        id: "W-NEG-CLOSE",
        ticker: "MMM",
        status: "watching",
        distancePct: -3.2,
      }),
      makeEvaluatedAlert({
        id: "A-FAR",
        ticker: "BBB",
        status: "approaching",
        distancePct: 1.9,
      }),
      makeEvaluatedAlert({
        id: "A-NEAR",
        ticker: "YYY",
        status: "approaching",
        distancePct: -0.4,
      }),
      makeEvaluatedAlert({
        id: "T-HIT",
        ticker: "NVDA",
        status: "triggered",
        distancePct: 0,
      }),
    ];

    const sorted = filterAndSortNavAlerts(items, "", "nearest");
    expect(sorted.map((a) => a.id)).toEqual([
      "T-HIT",
      "A-NEAR",
      "A-FAR",
      "W-NEG-CLOSE",
      "W-FAR",
      "W-NULL",
      "W-NAN",
    ]);
  });

  it("8. tie-breaks nearest mode by ticker A–Z, then target price ascending", () => {
    const items: EvaluatedLevelAlert[] = [
      makeEvaluatedAlert({
        id: "NVDA:hi",
        ticker: "NVDA",
        price: 220,
        status: "triggered",
        distancePct: 0,
      }),
      makeEvaluatedAlert({
        id: "AAPL:hi",
        ticker: "AAPL",
        price: 210,
        status: "triggered",
        distancePct: 0,
      }),
      makeEvaluatedAlert({
        id: "NVDA:lo",
        ticker: "NVDA",
        price: 190,
        status: "triggered",
        distancePct: 0,
      }),
      makeEvaluatedAlert({
        id: "AAPL:lo",
        ticker: "AAPL",
        price: 180,
        status: "triggered",
        distancePct: 0,
      }),
    ];

    const sorted = filterAndSortNavAlerts(items, "", "nearest");
    expect(sorted.map((a) => a.id)).toEqual([
      "AAPL:lo",
      "AAPL:hi",
      "NVDA:lo",
      "NVDA:hi",
    ]);
  });

  it("9. sorts alpha mode alphabetically by ticker (localeCompare) with price ascending tie-break", () => {
    const items: EvaluatedLevelAlert[] = [
      makeEvaluatedAlert({
        id: "NVDA:target",
        ticker: "NVDA",
        price: 220,
        status: "watching",
        distancePct: 10,
      }),
      makeEvaluatedAlert({
        id: "AAPL:target",
        ticker: "AAPL",
        price: 240,
        status: "watching",
        distancePct: 15,
      }),
      makeEvaluatedAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        price: 190,
        status: "triggered",
        distancePct: 0,
      }),
      makeEvaluatedAlert({
        id: "0700.HK:stop",
        ticker: "0700.HK",
        price: 495,
        status: "approaching",
        distancePct: 1.1,
      }),
      makeEvaluatedAlert({
        id: "AAPL:entry",
        ticker: "AAPL",
        price: 195,
        status: "triggered",
        distancePct: 0,
      }),
    ];

    const mode: NavAlertSortMode = "alpha";
    const sorted = filterAndSortNavAlerts(items, "", mode);
    expect(sorted.map((a) => a.id)).toEqual([
      "0700.HK:stop",
      "AAPL:entry",
      "AAPL:target",
      "NVDA:entry",
      "NVDA:target",
    ]);
  });

  it("10. never mutates the input array and returns [] when nothing matches", () => {
    const mutable = [
      makeEvaluatedAlert({
        id: "ZZZ:1",
        ticker: "ZZZ",
        price: 300,
        status: "watching",
        distancePct: 9,
      }),
      makeEvaluatedAlert({
        id: "AAA:1",
        ticker: "AAA",
        price: 50,
        status: "triggered",
        distancePct: 0,
      }),
    ];
    const snapshotIds = mutable.map((a) => a.id);

    const alphaRes = filterAndSortNavAlerts(mutable, "", "alpha");
    expect(alphaRes).not.toBe(mutable);
    expect(mutable.map((a) => a.id)).toEqual(snapshotIds);
    expect(alphaRes.map((a) => a.id)).toEqual(["AAA:1", "ZZZ:1"]);

    const noMatch = filterAndSortNavAlerts(mutable, "unmatched-xyz", "nearest");
    expect(noMatch).toEqual([]);
    expect(mutable.map((a) => a.id)).toEqual(snapshotIds);
  });
});

describe("AppNav Global Armed Alerts Search & Sort UI (component tests)", () => {
  function seedThreeMixedAlerts() {
    mockDualMarketQuotes({
      usRows: [
        { ticker: "NVDA", price: 193 }, // entry 195 triggered; target 220 watching
        { ticker: "AAPL", price: 203 }, // entry 200 -> 1.5% approaching
      ],
      hkRows: [
        { ticker: "0700.HK", price: 505 }, // entry 510 triggered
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
      id: "AAPL:entry",
      ticker: "AAPL",
      kind: "entry",
      label: "2R Runner Dip",
      price: 200,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 205,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Core HK Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });
  }

  it("11. hides search input at 0, 1, and 2 alerts, and shows it with exact placeholder at >= 3 alerts", async () => {
    // 1 alert
    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
    });
    const first = render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    let popover = screen.getByTestId("nav-alerts-popover");
    expect(
      within(popover).queryByTestId("nav-alerts-search-sort-bar"),
    ).not.toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alerts-search-input"),
    ).not.toBeInTheDocument();
    first.unmount();

    // 2 alerts -> bar & sort toggle show, search input still hidden
    upsertSingleLevelAlert({
      id: "AAPL:entry",
      ticker: "AAPL",
      kind: "entry",
      label: "Limit Entry",
      price: 200,
      direction: "below",
      currencyPrefix: "$",
    });
    const second = render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    popover = screen.getByTestId("nav-alerts-popover");
    expect(
      within(popover).getByTestId("nav-alerts-search-sort-bar"),
    ).toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alerts-search-input"),
    ).not.toBeInTheDocument();
    second.unmount();

    // 3 alerts -> search input appears with exact placeholder
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Core HK Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
    });
    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    popover = screen.getByTestId("nav-alerts-popover");
    const searchInput = within(popover).getByTestId("nav-alerts-search-input");
    expect(searchInput).toBeInTheDocument();
    expect(searchInput).toHaveAttribute(
      "placeholder",
      "Filter ticker or note…",
    );
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });
  });

  it("12. hides sort toggle at < 2 alerts and renders it at >= 2 alerts with default Nearest state", async () => {
    // 0 alerts
    const empty = render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    expect(
      within(screen.getByTestId("nav-alerts-popover")).queryByTestId(
        "nav-alerts-sort-toggle",
      ),
    ).not.toBeInTheDocument();
    empty.unmount();

    // 1 alert
    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
    });
    const single = render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    expect(
      within(screen.getByTestId("nav-alerts-popover")).queryByTestId(
        "nav-alerts-sort-toggle",
      ),
    ).not.toBeInTheDocument();
    single.unmount();

    // 2 alerts -> sort toggle appears with default Nearest & aria-pressed=false
    upsertSingleLevelAlert({
      id: "AAPL:entry",
      ticker: "AAPL",
      kind: "entry",
      label: "Limit Entry",
      price: 200,
      direction: "below",
      currencyPrefix: "$",
    });
    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    const sortToggle = within(popover).getByTestId("nav-alerts-sort-toggle");
    expect(sortToggle).toHaveTextContent("Nearest");
    expect(sortToggle).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });
  });

  it("13. typing 0700 filters live without closing the popover", async () => {
    seedThreeMixedAlerts();
    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alert-row-0700.HK:entry"),
      ).toBeInTheDocument();
    });

    const input = within(popover).getByTestId("nav-alerts-search-input");
    fireEvent.mouseDown(input);
    fireEvent.click(input);
    fireEvent.change(input, { target: { value: "0700" } });

    expect(screen.getByTestId("nav-alerts-popover")).toBeInTheDocument();
    expect(getRenderedAlertRowIds(popover)).toEqual(["0700.HK:entry"]);
  });

  it("14. typing shorthand HK digits 700 matches 0700.HK live without closing the popover", async () => {
    seedThreeMixedAlerts();
    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
    });

    const input = within(popover).getByTestId("nav-alerts-search-input");
    fireEvent.mouseDown(input);
    fireEvent.change(input, { target: { value: "700" } });

    expect(screen.getByTestId("nav-alerts-popover")).toBeInTheDocument();
    expect(getRenderedAlertRowIds(popover)).toEqual(["0700.HK:entry"]);
  });

  it("15. filters live by custom label note and alert kind", async () => {
    seedThreeMixedAlerts();
    upsertSingleLevelAlert({
      id: "MSFT:stop",
      ticker: "MSFT",
      kind: "stop",
      label: "Protective Floor",
      price: 410,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 430,
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(getRenderedAlertRowIds(popover)).toHaveLength(4);
    });

    const input = within(popover).getByTestId("nav-alerts-search-input");
    fireEvent.change(input, { target: { value: "2R Runner" } });
    expect(getRenderedAlertRowIds(popover)).toEqual(["AAPL:entry"]);

    fireEvent.change(input, { target: { value: "stop" } });
    expect(getRenderedAlertRowIds(popover)).toEqual(["MSFT:stop"]);
  });

  it("16. shows clear × button only when search is non-empty and restores full list without closing popover", async () => {
    seedThreeMixedAlerts();
    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
    });

    expect(
      within(popover).queryByTestId("nav-alerts-search-clear"),
    ).not.toBeInTheDocument();

    const input = within(popover).getByTestId("nav-alerts-search-input");
    fireEvent.change(input, { target: { value: "NVDA" } });
    expect(getRenderedAlertRowIds(popover)).toEqual(["NVDA:entry"]);

    const clearBtn = within(popover).getByTestId("nav-alerts-search-clear");
    fireEvent.mouseDown(clearBtn);
    fireEvent.click(clearBtn);

    expect(screen.getByTestId("nav-alerts-popover")).toBeInTheDocument();
    expect(input).toHaveValue("");
    expect(
      within(popover).queryByTestId("nav-alerts-search-clear"),
    ).not.toBeInTheDocument();
    expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
  });

  it("17. renders zero-match empty feedback with 1-click Clear search button that restores all alerts", async () => {
    seedThreeMixedAlerts();
    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
    });

    const input = within(popover).getByTestId("nav-alerts-search-input");
    fireEvent.change(input, { target: { value: "  TSLA  " } });

    expect(getRenderedAlertRowIds(popover)).toHaveLength(0);
    expect(
      within(popover).getByText('No alerts match "TSLA"'),
    ).toBeInTheDocument();

    const emptyClearBtn = within(popover).getByTestId(
      "nav-alerts-empty-clear-search",
    );
    fireEvent.mouseDown(emptyClearBtn);
    fireEvent.click(emptyClearBtn);

    expect(screen.getByTestId("nav-alerts-popover")).toBeInTheDocument();
    expect(input).toHaveValue("");
    expect(
      within(popover).queryByTestId("nav-alerts-empty-clear-search"),
    ).not.toBeInTheDocument();
    expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
  });

  it("18. toggling Nearest ↔ A–Z reorders rendered alerts between urgency/proximity and alphabetical+price order", async () => {
    mockDualMarketQuotes({
      usRows: [
        { ticker: "NVDA", price: 193 }, // NVDA:entry (195) triggered, NVDA:target (220) watching (~14%)
        { ticker: "AAPL", price: 210 }, // AAPL:entry (180) watching (~16.7%), AAPL:target (212) approaching (~0.94%)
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
      id: "AAPL:target",
      ticker: "AAPL",
      kind: "target",
      label: "Base Target",
      price: 212,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 208,
    });
    upsertSingleLevelAlert({
      id: "AAPL:entry",
      ticker: "AAPL",
      kind: "entry",
      label: "Limit Entry",
      price: 180,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 208,
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");

    await waitFor(() => {
      expect(getRenderedAlertRowIds(popover)).toEqual([
        "NVDA:entry", // triggered
        "AAPL:target", // approaching (0.94%)
        "NVDA:target", // watching (12.27%)
        "AAPL:entry", // watching (16.67%)
      ]);
    });

    const sortToggle = within(popover).getByTestId("nav-alerts-sort-toggle");
    fireEvent.click(sortToggle);
    expect(getRenderedAlertRowIds(popover)).toEqual([
      "AAPL:entry", // AAPL $180
      "AAPL:target", // AAPL $212
      "NVDA:entry", // NVDA $195
      "NVDA:target", // NVDA $220
    ]);

    fireEvent.click(sortToggle);
    expect(getRenderedAlertRowIds(popover)).toEqual([
      "NVDA:entry",
      "AAPL:target",
      "NVDA:target",
      "AAPL:entry",
    ]);
  });

  it("19. toggles brushed-gold active styling, aria-pressed, label Nearest ↔ A–Z, and fires playDeskSound('tick')", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    seedThreeMixedAlerts();
    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
    });

    const sortToggle = within(popover).getByTestId("nav-alerts-sort-toggle");
    expect(sortToggle).toHaveTextContent("Nearest");
    expect(sortToggle).toHaveAttribute("aria-pressed", "false");
    expect(sortToggle.className).not.toContain("bg-[#fef9eb]");

    fireEvent.click(sortToggle);
    expect(sortToggle).toHaveTextContent("A–Z");
    expect(sortToggle).toHaveAttribute("aria-pressed", "true");
    expect(sortToggle.className).toContain("border-[var(--al-gold)]");
    expect(sortToggle.className).toContain("bg-[#fef9eb]");
    expect(sortToggle.className).toContain("text-[#7c5a00]");
    expect(sortToggle.className).toContain("dark:bg-[#241d0c]");
    expect(sortToggle.className).toContain("dark:text-[#f5d57a]");
    expect(soundSpy).toHaveBeenCalledWith("tick");

    fireEvent.click(sortToggle);
    expect(sortToggle).toHaveTextContent("Nearest");
    expect(sortToggle).toHaveAttribute("aria-pressed", "false");
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
  });

  it("20. composes search and sort cleanly with All / HKEX / US market scope filters", async () => {
    seedThreeMixedAlerts();
    upsertSingleLevelAlert({
      id: "9988.HK:target",
      ticker: "9988.HK",
      kind: "target",
      label: "HK Recovery Target",
      price: 115,
      direction: "above",
      currencyPrefix: "HK$",
      armedSpot: 105,
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-market-filter"),
      ).toBeInTheDocument();
    });

    const input = within(popover).getByTestId("nav-alerts-search-input");
    fireEvent.change(input, { target: { value: "entry" } });
    expect(getRenderedAlertRowIds(popover)).toHaveLength(3);

    // Scope to HKEX -> only 0700.HK:entry matches both HKEX + "entry"
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-hk"));
    expect(getRenderedAlertRowIds(popover)).toEqual(["0700.HK:entry"]);

    // Scope to US + A–Z sort -> AAPL:entry then NVDA:entry
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-us"));
    fireEvent.click(within(popover).getByTestId("nav-alerts-sort-toggle"));
    expect(getRenderedAlertRowIds(popover)).toEqual([
      "AAPL:entry",
      "NVDA:entry",
    ]);

    // Searching NVDA while on HKEX shows clean empty search feedback
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-hk"));
    fireEvent.change(input, { target: { value: "NVDA" } });
    expect(
      within(popover).getByText('No alerts match "NVDA"'),
    ).toBeInTheDocument();
  });

  it("21. composes search and sort cleanly with Triggered / Approaching status filter tabs", async () => {
    seedThreeMixedAlerts();
    upsertSingleLevelAlert({
      id: "MSFT:entry",
      ticker: "MSFT",
      kind: "entry",
      label: "Limit Entry",
      price: 400,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 405,
    });
    mockDualMarketQuotes({
      usRows: [
        { ticker: "NVDA", price: 193 }, // triggered
        { ticker: "AAPL", price: 203 }, // approaching (1.5%)
        { ticker: "MSFT", price: 402 }, // approaching (0.5%)
      ],
      hkRows: [{ ticker: "0700.HK", price: 505 }], // triggered
    });

    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-filter-triggered"),
      ).toHaveTextContent("Triggered (2)");
    });

    // Triggered tab + search "700" -> ONLY 0700.HK:entry
    fireEvent.click(within(popover).getByTestId("nav-alerts-filter-triggered"));
    const input = within(popover).getByTestId("nav-alerts-search-input");
    fireEvent.change(input, { target: { value: "700" } });
    expect(getRenderedAlertRowIds(popover)).toEqual(["0700.HK:entry"]);

    // Clear search + Approaching tab -> Nearest puts MSFT (0.5%) before AAPL (1.5%); A–Z puts AAPL before MSFT
    fireEvent.click(within(popover).getByTestId("nav-alerts-search-clear"));
    fireEvent.click(
      within(popover).getByTestId("nav-alerts-filter-approaching"),
    );
    expect(getRenderedAlertRowIds(popover)).toEqual([
      "MSFT:entry",
      "AAPL:entry",
    ]);

    fireEvent.click(within(popover).getByTestId("nav-alerts-sort-toggle"));
    expect(getRenderedAlertRowIds(popover)).toEqual([
      "AAPL:entry",
      "MSFT:entry",
    ]);
  });

  it("22. Copy Alerts Markdown reflects active search filter and A–Z sort order and resets Copied state on change", async () => {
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
      seedThreeMixedAlerts();
      render(<AppNav />);
      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");
      await waitFor(() => {
        expect(
          within(popover).getByTestId("nav-alerts-clear-triggered-btn"),
        ).toHaveTextContent("Clear Triggered (2)");
      });

      const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");
      const sortToggle = within(popover).getByTestId("nav-alerts-sort-toggle");
      const input = within(popover).getByTestId("nav-alerts-search-input");

      // 1. Toggle A–Z and copy all 3 -> rows appear in alphabetical order: 0700.HK -> AAPL -> NVDA
      fireEvent.click(sortToggle);
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });
      const alphaMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(alphaMd).toContain("(3 active · 2 triggered)");
      const idxHk = alphaMd.indexOf("| 0700.HK |");
      const idxAapl = alphaMd.indexOf("| AAPL |");
      const idxNvda = alphaMd.indexOf("| NVDA |");
      expect(idxHk).toBeGreaterThan(-1);
      expect(idxAapl).toBeGreaterThan(idxHk);
      expect(idxNvda).toBeGreaterThan(idxAapl);

      // 2. Typing search resets ✓ Copied and copies ONLY matching alert with updated counts
      fireEvent.change(input, { target: { value: "700" } });
      expect(copyBtn).toHaveTextContent("Copy Alerts");

      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(2);
      });
      const filteredMd = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(filteredMd).toContain("(1 active · 1 triggered)");
      expect(filteredMd).toContain("| 0700.HK |");
      expect(filteredMd).not.toContain("| NVDA |");
      expect(filteredMd).not.toContain("| AAPL |");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("23. resets alertSearch cleanly on Clear all and when closing/reopening the popover", async () => {
    seedThreeMixedAlerts();
    render(<AppNav />);
    const bell = screen.getByTestId("nav-alerts-bell");
    fireEvent.click(bell);
    let popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
    });

    const input = within(popover).getByTestId("nav-alerts-search-input");
    fireEvent.change(input, { target: { value: "700" } });
    expect(getRenderedAlertRowIds(popover)).toEqual(["0700.HK:entry"]);

    // Close via Escape and reopen -> alertSearch resets to ""
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("nav-alerts-popover")).not.toBeInTheDocument();

    fireEvent.click(bell);
    popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(getRenderedAlertRowIds(popover)).toHaveLength(3);
    });
    expect(
      within(popover).getByTestId("nav-alerts-search-input"),
    ).toHaveValue("");

    // Type search then click Clear all -> resets cleanly to empty armed state
    fireEvent.change(within(popover).getByTestId("nav-alerts-search-input"), {
      target: { value: "NVDA" },
    });
    fireEvent.click(within(popover).getByTestId("nav-alerts-clear-all"));
    expect(
      within(popover).getByText(/No price alerts armed yet/i),
    ).toBeInTheDocument();
  });

  it("24. carries print:hidden, mobile min-w-0/max-w-full safety, and enforces zero .al-glass / zero backdrop-blur", async () => {
    seedThreeMixedAlerts();
    render(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-search-sort-bar"),
      ).toBeInTheDocument();
    });

    const bar = within(popover).getByTestId("nav-alerts-search-sort-bar");
    expect(bar.className).toContain("print:hidden");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("flex-wrap");

    const sortToggle = within(bar).getByTestId("nav-alerts-sort-toggle");
    expect(sortToggle.className).toContain("min-w-0");
    expect(sortToggle.className).toContain("max-w-full");

    // Trigger empty search state too and check zero glass / blur across entire popover
    const input = within(bar).getByTestId("nav-alerts-search-input");
    fireEvent.change(input, { target: { value: "ZZZNONE" } });
    expect(
      within(popover).getByTestId("nav-alerts-empty-clear-search"),
    ).toBeInTheDocument();

    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    expect(popover.innerHTML).not.toContain("al-glass");
    expect(popover.innerHTML).not.toContain("backdrop-blur");
    expect(popover.innerHTML).not.toContain("al-surface-card");
  });
});
