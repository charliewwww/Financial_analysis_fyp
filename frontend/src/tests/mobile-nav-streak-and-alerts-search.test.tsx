/**
 * Dedicated Vitest suite for Milestone Cycle 185 Track 185A (194th suite, 20 tests):
 * - Pure `filterAndSortMobileAlerts` helper (HKEX shorthand 700 -> 0700.HK, ticker/kind/label/note, nearest vs alpha)
 * - Live `Streak (Nd)` & `Triaged (N)` workspace pills in `mobile-nav-personal-pills`
 * - Conditional mobile alerts search (`type="search"`), `Nearest <-> A-Z` sort toggle,
 *   dashed empty-search recovery, dual-market composition, clipboard export, and solid zero-blur mobile craft.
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MobileNav,
  filterAndSortMobileAlerts,
  type MobileAlertSortMode,
} from "@/components/MobileNav";
import * as api from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  getDisciplineHktDateKey,
  recordDailyDisciplineProgress,
  seedSampleDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
  type EvaluatedLevelAlert,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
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
  fetchMarketQuotes: vi.fn(),
}));

const BRUSHED_GOLD_ACTIVE_CLASS =
  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";

function makeEvaluatedAlert(
  overrides: Partial<EvaluatedLevelAlert> & {
    id: string;
    ticker: string;
    note?: string;
  },
): EvaluatedLevelAlert & { note?: string } {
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

function setCommuteReviewedTickers(tickers: string[]): void {
  const key = getCommuteReviewedStorageKey();
  if (tickers.length === 0) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(tickers));
  }
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function mockDualMarketQuotes(options: {
  usRows?: Array<{ ticker: string; price: number }>;
  hkRows?: Array<{ ticker: string; price: number }>;
}): void {
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    const isHk = market === "hk";
    const rows = (isHk ? options.hkRows : options.usRows) ?? [];
    return {
      market: isHk
        ? { id: "hk", name: "Hong Kong", currency: "HKD" }
        : { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_700_000_000,
      count: rows.length,
      rows: rows.map((row) => ({
        ticker: row.ticker,
        sectors: [isHk ? "hk_china_tech" : "us_technology"],
        price: row.price,
        change_1d_pct: -0.5,
        change_1w_pct: 1.0,
        volume: 18_000_000,
        error: null,
      })),
    };
  });
}

function openMobileDrawer(): HTMLElement {
  fireEvent.click(
    screen.getByRole("button", { name: /open navigation menu/i }),
  );
  const drawer = document.getElementById("mobile-nav-drawer");
  expect(drawer).not.toBeNull();
  return drawer!;
}

function getMobileAlertRowIds(section: HTMLElement): string[] {
  const rows = section.querySelectorAll<HTMLElement>(
    '[data-testid^="mobile-nav-alert-row-"]',
  );
  return Array.from(rows).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("mobile-nav-alert-row-", ""),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearDisciplineHistory();
  setCommuteReviewedTickers([]);
  deskAudio.setDeskSoundEnabled(false);
  document.body.style.overflow = "";
  mockDualMarketQuotes({});
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearDisciplineHistory();
  setCommuteReviewedTickers([]);
  window.localStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ── 1. Pure filterAndSortMobileAlerts Helper (Tests 1–7) ─────────────────────

describe("filterAndSortMobileAlerts (pure unit tests)", () => {
  const sampleAlerts: ReadonlyArray<EvaluatedLevelAlert & { note?: string }> =
    Object.freeze([
      makeEvaluatedAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Limit Entry (20d SMA)",
        price: 195,
        status: "triggered",
        distancePct: 0,
      }),
      makeEvaluatedAlert({
        id: "0700.HK:stop",
        ticker: "0700.HK",
        kind: "stop",
        label: "Hard Floor Protect",
        note: "Tencent support line",
        price: 495,
        status: "approaching",
        distancePct: 1.2,
      }),
      makeEvaluatedAlert({
        id: "MSFT:target",
        ticker: "MSFT",
        kind: "target",
        label: "2R Core Trim",
        price: 500,
        direction: "above",
        status: "watching",
        distancePct: 8.4,
      }),
      makeEvaluatedAlert({
        id: "0005.HK:target",
        ticker: "0005.HK",
        kind: "target",
        label: "Dividend Yield Target",
        price: 82,
        direction: "above",
        status: "watching",
        distancePct: null,
        spot: null,
      }),
    ]);

  it("1. returns a fresh non-mutated copy preserving exact evaluateLevelAlerts order on default nearest mode and empty/whitespace query", () => {
    const defaultRes = filterAndSortMobileAlerts(sampleAlerts);
    const spaceRes = filterAndSortMobileAlerts(sampleAlerts, {
      query: "   \t  ",
      sortBy: "nearest",
    });

    expect(defaultRes).not.toBe(sampleAlerts);
    expect(defaultRes.map((a) => a.id)).toEqual([
      "NVDA:entry",
      "0700.HK:stop",
      "MSFT:target",
      "0005.HK:target",
    ]);
    expect(spaceRes.map((a) => a.id)).toEqual(defaultRes.map((a) => a.id));
  });

  it("2. matches ticker substrings case-insensitively and trims leading/trailing whitespace across US & HKEX alerts", () => {
    expect(
      filterAndSortMobileAlerts(sampleAlerts, { query: "  nvda  " }).map(
        (a) => a.id,
      ),
    ).toEqual(["NVDA:entry"]);

    expect(
      filterAndSortMobileAlerts(sampleAlerts, {
        query: " .HK ",
        sortBy: "alpha",
      }).map((a) => a.id),
    ).toEqual(["0005.HK:target", "0700.HK:stop"]);
  });

  it("3. matches HKEX numeric shorthand (700, 00700, HKEX:700, 5) to padded .HK tickers", () => {
    expect(
      filterAndSortMobileAlerts(sampleAlerts, { query: "700" }).map(
        (a) => a.id,
      ),
    ).toEqual(["0700.HK:stop"]);

    expect(
      filterAndSortMobileAlerts(sampleAlerts, { query: "00700" }).map(
        (a) => a.id,
      ),
    ).toEqual(["0700.HK:stop"]);

    expect(
      filterAndSortMobileAlerts(sampleAlerts, { query: "HKEX:700" }).map(
        (a) => a.id,
      ),
    ).toEqual(["0700.HK:stop"]);

    expect(
      filterAndSortMobileAlerts(sampleAlerts, { query: "5" }).map((a) => a.id),
    ).toEqual(["0005.HK:target"]);
  });

  it("4. matches alert kind (entry/stop/target), custom label text, and optional note field case-insensitively", () => {
    // Matches kind even when label does not contain the word "stop"
    expect(
      filterAndSortMobileAlerts(sampleAlerts, { query: "STOP" }).map(
        (a) => a.id,
      ),
    ).toEqual(["0700.HK:stop"]);

    // Matches label substring
    expect(
      filterAndSortMobileAlerts(sampleAlerts, { query: "2r core" }).map(
        (a) => a.id,
      ),
    ).toEqual(["MSFT:target"]);

    // Matches optional note field when present
    expect(
      filterAndSortMobileAlerts(sampleAlerts, { query: "tencent support" }).map(
        (a) => a.id,
      ),
    ).toEqual(["0700.HK:stop"]);
  });

  it("5. sorts alpha mode by ticker localeCompare then trigger price ascending without mutating the input array", () => {
    const mutable = [
      makeEvaluatedAlert({
        id: "NVDA:target",
        ticker: "NVDA",
        price: 220,
        status: "watching",
      }),
      makeEvaluatedAlert({
        id: "AAPL:target",
        ticker: "AAPL",
        price: 240,
        status: "watching",
      }),
      makeEvaluatedAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        price: 190,
        status: "triggered",
      }),
      makeEvaluatedAlert({
        id: "0700.HK:entry",
        ticker: "0700.HK",
        price: 510,
        status: "approaching",
      }),
      makeEvaluatedAlert({
        id: "AAPL:entry",
        ticker: "AAPL",
        price: 195,
        status: "triggered",
      }),
    ];
    const originalOrder = mutable.map((a) => a.id);

    const mode: MobileAlertSortMode = "alpha";
    const sorted = filterAndSortMobileAlerts(mutable, { sortBy: mode });

    expect(sorted).not.toBe(mutable);
    expect(mutable.map((a) => a.id)).toEqual(originalOrder);
    expect(sorted.map((a) => a.id)).toEqual([
      "0700.HK:entry",
      "AAPL:entry",
      "AAPL:target",
      "NVDA:entry",
      "NVDA:target",
    ]);
  });

  it("6. combines query filtering with alpha sorting cleanly and handles non-finite prices safely", () => {
    const items = [
      makeEvaluatedAlert({
        id: "NVDA:nan",
        ticker: "NVDA",
        kind: "target",
        price: Number.NaN,
      }),
      makeEvaluatedAlert({
        id: "NVDA:220",
        ticker: "NVDA",
        kind: "target",
        price: 220,
      }),
      makeEvaluatedAlert({
        id: "AAPL:180",
        ticker: "AAPL",
        kind: "target",
        price: 180,
      }),
      makeEvaluatedAlert({
        id: "NVDA:190",
        ticker: "NVDA",
        kind: "entry",
        price: 190,
      }),
    ];

    const filtered = filterAndSortMobileAlerts(items, {
      query: "target",
      sortBy: "alpha",
    });

    expect(filtered.map((a) => a.id)).toEqual([
      "AAPL:180",
      "NVDA:220",
      "NVDA:nan",
    ]);
  });

  it("7. returns an empty array when no alert matches the query", () => {
    expect(
      filterAndSortMobileAlerts(sampleAlerts, {
        query: "TSLA-NOT-ARMED",
        sortBy: "nearest",
      }),
    ).toEqual([]);
  });
});

// ── 2. Live Streak & Triaged Workspace Pills (Tests 8–13) ────────────────────

describe("MobileNav live Streak & Triaged personal workspace pills", () => {
  it("8. hides Streak and Triaged pills and mobile-nav-personal-pills when streak is 0 and reviewedTodayCount is 0", () => {
    render(<MobileNav />);
    const drawer = openMobileDrawer();

    expect(
      within(drawer).queryByTestId("mobile-nav-personal-pills"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("mobile-nav-pill-streak"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("mobile-nav-pill-triaged"),
    ).not.toBeInTheDocument();
  });

  it("9. shows Streak (Nd) pill alone when discipline streak > 0, linking to /profile#discipline-heatmap with gold Flame icon", () => {
    seedSampleDisciplineHistory(); // 4-day current streak ending today HKT

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const pillsRow = within(drawer).getByTestId("mobile-nav-personal-pills");

    const streakPill = within(pillsRow).getByTestId("mobile-nav-pill-streak");
    expect(streakPill).toHaveTextContent("Streak (4d)");
    expect(streakPill).toHaveAttribute("href", "/profile#discipline-heatmap");
    expect(streakPill.className).toContain("border-[var(--al-gold)]/45");
    expect(streakPill.className).toContain("bg-[#fef9eb]");
    expect(streakPill.className).toContain("dark:bg-[#241d0c]");
    expect(streakPill.className).toContain("tabular-nums");

    const icon = streakPill.querySelector("svg");
    expect(icon).not.toBeNull();
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect((icon as SVGElement).style.color).toBe("var(--al-gold)");

    expect(
      within(pillsRow).queryByTestId("mobile-nav-pill-triaged"),
    ).not.toBeInTheDocument();
    expect(
      within(pillsRow).queryByTestId("mobile-nav-pill-portfolio"),
    ).not.toBeInTheDocument();
  });

  it("10. shows Triaged (N) pill alone when today's HKT commute reviewed count > 0, linking to / with gold CheckCircle2 icon and zero duplicate checkmarks", () => {
    setCommuteReviewedTickers(["NVDA", "0700.HK", "MSFT"]);

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const pillsRow = within(drawer).getByTestId("mobile-nav-personal-pills");

    const triagedPill = within(pillsRow).getByTestId("mobile-nav-pill-triaged");
    expect(triagedPill).toHaveTextContent("Triaged (3)");
    expect(triagedPill).toHaveAttribute("href", "/");
    expect(triagedPill.textContent).not.toContain("✓");
    expect(triagedPill.className).toContain("border-[var(--al-gold)]/45");
    expect(triagedPill.className).toContain("bg-[#fef9eb]");

    const icon = triagedPill.querySelector("svg");
    expect(icon).not.toBeNull();
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect((icon as SVGElement).style.color).toBe("var(--al-gold)");

    expect(
      within(pillsRow).queryByTestId("mobile-nav-pill-streak"),
    ).not.toBeInTheDocument();
  });

  it("11. renders all 5 personal workspace pills together (Book, Pinned, Notes, Streak, Triaged) inside flex-wrap mobile-nav-personal-pills", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 140 });
    togglePinnedTicker("0700.HK");
    saveTickerNote("NVDA", "Hyperscaler capex runway");
    recordDailyDisciplineProgress(getDisciplineHktDateKey(), 3);
    setCommuteReviewedTickers(["NVDA", "0700.HK"]);

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const pillsRow = within(drawer).getByTestId("mobile-nav-personal-pills");

    expect(pillsRow.className).toContain("min-w-0");
    expect(pillsRow.className).toContain("max-w-full");
    expect(pillsRow.className).toContain("flex-wrap");

    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-portfolio"),
    ).toHaveTextContent("Book (1)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-pinned"),
    ).toHaveTextContent("Pinned (1)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-notes"),
    ).toHaveTextContent("Notes (1)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-streak"),
    ).toHaveTextContent("Streak (1d)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-triaged"),
    ).toHaveTextContent("Triaged (2)");
  });

  it("12. updates Streak and Triaged pill counts reactively on live store updates and hides them cleanly when cleared back to 0", () => {
    render(<MobileNav />);
    const drawer = openMobileDrawer();

    expect(
      within(drawer).queryByTestId("mobile-nav-personal-pills"),
    ).not.toBeInTheDocument();

    act(() => {
      recordDailyDisciplineProgress(getDisciplineHktDateKey(), 3);
      setCommuteReviewedTickers(["0700.HK"]);
    });

    const pillsRow = within(drawer).getByTestId("mobile-nav-personal-pills");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-streak"),
    ).toHaveTextContent("Streak (1d)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-triaged"),
    ).toHaveTextContent("Triaged (1)");

    act(() => {
      seedSampleDisciplineHistory();
      setCommuteReviewedTickers(["0700.HK", "NVDA", "AAPL"]);
    });

    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-streak"),
    ).toHaveTextContent("Streak (4d)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-triaged"),
    ).toHaveTextContent("Triaged (3)");

    act(() => {
      clearDisciplineHistory();
      setCommuteReviewedTickers([]);
    });

    expect(
      within(drawer).queryByTestId("mobile-nav-personal-pills"),
    ).not.toBeInTheDocument();
  });

  it("13. clicking mobile-nav-pill-streak and mobile-nav-pill-triaged plays playDeskSound('tick') and closes the drawer cleanly", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    seedSampleDisciplineHistory();
    setCommuteReviewedTickers(["NVDA", "0700.HK"]);

    render(<MobileNav />);

    // 1. Click Streak pill
    const drawer1 = openMobileDrawer();
    fireEvent.click(within(drawer1).getByTestId("mobile-nav-pill-streak"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();
    expect(document.body.style.overflow).toBe("");

    // 2. Reopen and click Triaged pill
    const drawer2 = openMobileDrawer();
    fireEvent.click(within(drawer2).getByTestId("mobile-nav-pill-triaged"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });
});

// ── 3. Mobile Alerts Search & Nearest ↔ A–Z Sort UI (Tests 14–20) ────────────

describe("MobileNav conditional alerts search & Nearest ↔ A–Z sort UI", () => {
  function seedMixedMobileAlerts() {
    mockDualMarketQuotes({
      usRows: [
        { ticker: "NVDA", price: 193 }, // NVDA:entry (195) triggered, NVDA:target (220) watching (~12.3%)
        { ticker: "AAPL", price: 203 }, // AAPL:entry (200) approaching (~1.5%)
      ],
      hkRows: [
        { ticker: "0700.HK", price: 505 }, // 0700.HK:entry (510) triggered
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
      id: "AAPL:entry",
      ticker: "AAPL",
      kind: "entry",
      label: "2R Pullback Watch",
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

  it("14. hides mobile-nav-alerts-search-sort at 1 armed alert and renders it at >= 2 alerts with full-width search wrapper, type='search', exact placeholder, and default Nearest sort", async () => {
    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
    });

    const first = render(<MobileNav />);
    const drawer1 = openMobileDrawer();
    const section1 = within(drawer1).getByTestId("mobile-nav-alerts-section");
    expect(
      within(section1).queryByTestId("mobile-nav-alerts-search-sort"),
    ).not.toBeInTheDocument();
    first.unmount();

    // Add a 2nd alert -> search-sort bar appears cleanly
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Core HK Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
    });

    render(<MobileNav />);
    const drawer2 = openMobileDrawer();
    const section2 = within(drawer2).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });

    const bar = within(section2).getByTestId("mobile-nav-alerts-search-sort");
    expect(bar.className).toContain("flex");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("flex-col");

    const input = within(bar).getByTestId("mobile-nav-alerts-search");
    expect(input).toHaveAttribute("type", "search");
    expect(input).toHaveAttribute("aria-label", "Filter armed alerts");
    expect(input).toHaveAttribute(
      "placeholder",
      "Filter ticker (e.g. 700, NVDA)…",
    );
    expect(input.className).toContain("w-full");
    expect(input.className).toContain("min-w-0");
    expect(input.parentElement?.className).toContain("w-full");
    expect(input.parentElement?.className).toContain("min-w-0");
    expect(
      within(bar).queryByTestId("mobile-nav-alerts-search-clear"),
    ).not.toBeInTheDocument();

    const sortToggle = within(bar).getByTestId("mobile-nav-alerts-sort-toggle");
    expect(sortToggle).toHaveTextContent("Nearest");
    expect(sortToggle).toHaveAttribute("aria-pressed", "false");
    expect(sortToggle).toHaveAttribute("data-sort", "nearest");
  });

  it("15. filters armed alerts live by ticker, HKEX shorthand (700 / 00700), kind, and custom label without closing the drawer, and clears via mobile-nav-alerts-search-clear with tick audio", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    seedMixedMobileAlerts();
    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(getMobileAlertRowIds(section)).toHaveLength(4);
    });

    const input = within(section).getByTestId("mobile-nav-alerts-search");

    // HKEX shorthand "700" -> matches 0700.HK
    fireEvent.change(input, { target: { value: "700" } });
    expect(document.getElementById("mobile-nav-drawer")).not.toBeNull();
    expect(getMobileAlertRowIds(section)).toEqual(["0700.HK:entry"]);

    // Leading-zero HKEX shorthand "00700" -> matches 0700.HK
    fireEvent.change(input, { target: { value: "00700" } });
    expect(getMobileAlertRowIds(section)).toEqual(["0700.HK:entry"]);

    // Kind match "target" -> matches NVDA:target
    fireEvent.change(input, { target: { value: "target" } });
    expect(getMobileAlertRowIds(section)).toEqual(["NVDA:target"]);

    // Label match "2R Pullback" -> matches AAPL:entry
    fireEvent.change(input, { target: { value: "2R Pullback" } });
    expect(getMobileAlertRowIds(section)).toEqual(["AAPL:entry"]);

    // Clear via X button -> restores all 4 rows and plays tick cue
    const clearBtn = within(section).getByTestId(
      "mobile-nav-alerts-search-clear",
    );
    fireEvent.click(clearBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(input).toHaveValue("");
    expect(
      within(section).queryByTestId("mobile-nav-alerts-search-clear"),
    ).not.toBeInTheDocument();
    expect(getMobileAlertRowIds(section)).toHaveLength(4);
  });

  it("16. toggles Nearest ↔ A–Z via mobile-nav-alerts-sort-toggle with aria-pressed, data-sort, brushed-gold active styling, playDeskSound('tick'), and exact row reordering", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    seedMixedMobileAlerts();
    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");

    await waitFor(() => {
      // Triggered (0700.HK, NVDA:entry) first, then approaching (AAPL:entry), then watching (NVDA:target)
      const ids = getMobileAlertRowIds(section);
      expect(ids).toHaveLength(4);
      expect(ids[2]).toBe("AAPL:entry");
      expect(ids[3]).toBe("NVDA:target");
    });

    const nearestOrder = getMobileAlertRowIds(section);
    const sortToggle = within(section).getByTestId(
      "mobile-nav-alerts-sort-toggle",
    );
    expect(sortToggle).toHaveTextContent("Nearest");
    expect(sortToggle).toHaveAttribute("aria-pressed", "false");
    expect(sortToggle).toHaveAttribute("data-sort", "nearest");
    expect(sortToggle.className).not.toContain("bg-[#fef9eb]");

    // Toggle to A–Z
    fireEvent.click(sortToggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(sortToggle).toHaveTextContent("A–Z");
    expect(sortToggle).toHaveAttribute("aria-pressed", "true");
    expect(sortToggle).toHaveAttribute("data-sort", "alpha");
    expect(sortToggle.className).toContain(BRUSHED_GOLD_ACTIVE_CLASS);
    expect(getMobileAlertRowIds(section)).toEqual([
      "0700.HK:entry",
      "AAPL:entry",
      "NVDA:entry",
      "NVDA:target",
    ]);

    // Toggle back to Nearest
    fireEvent.click(sortToggle);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(sortToggle).toHaveTextContent("Nearest");
    expect(sortToggle).toHaveAttribute("aria-pressed", "false");
    expect(sortToggle).toHaveAttribute("data-sort", "nearest");
    expect(getMobileAlertRowIds(section)).toEqual(nearestOrder);
  });

  it("17. renders dashed empty-search box mobile-nav-alerts-empty-search with exact no-match copy and 1-click Clear search button firing playDeskSound('tick')", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    seedMixedMobileAlerts();
    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(getMobileAlertRowIds(section)).toHaveLength(4);
    });

    const input = within(section).getByTestId("mobile-nav-alerts-search");
    fireEvent.change(input, { target: { value: "  TSLA  " } });

    expect(getMobileAlertRowIds(section)).toHaveLength(0);
    const emptyBox = within(section).getByTestId(
      "mobile-nav-alerts-empty-search",
    );
    expect(emptyBox.className).toContain("border-dashed");
    expect(emptyBox).toHaveTextContent('No alerts match "TSLA".');

    const clearBtn = within(emptyBox).getByTestId(
      "mobile-nav-alerts-clear-search",
    );
    expect(clearBtn).toHaveTextContent("Clear search");

    fireEvent.click(clearBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(input).toHaveValue("");
    expect(
      within(section).queryByTestId("mobile-nav-alerts-empty-search"),
    ).not.toBeInTheDocument();
    expect(getMobileAlertRowIds(section)).toHaveLength(4);
  });

  it("18. composes search and A–Z sort cleanly with All / HKEX / US dual-market filter chips and scopes Copy Markdown to visible alerts", async () => {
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
      seedMixedMobileAlerts();
      render(<MobileNav />);
      const drawer = openMobileDrawer();
      const section = within(drawer).getByTestId("mobile-nav-alerts-section");
      await waitFor(() => {
        expect(
          within(section).getByTestId("mobile-nav-alerts-market-filter"),
        ).toBeInTheDocument();
      });

      const input = within(section).getByTestId("mobile-nav-alerts-search");
      const sortToggle = within(section).getByTestId(
        "mobile-nav-alerts-sort-toggle",
      );
      const copyBtn = within(section).getByTestId("mobile-nav-alerts-copy-btn");

      // Scope to US + sort A–Z -> AAPL:entry, NVDA:entry, NVDA:target
      fireEvent.click(within(section).getByTestId("mobile-nav-alerts-market-us"));
      fireEvent.click(sortToggle);
      expect(getMobileAlertRowIds(section)).toEqual([
        "AAPL:entry",
        "NVDA:entry",
        "NVDA:target",
      ]);

      // Filter by "NVDA" inside US and copy Markdown -> ONLY NVDA alerts in A–Z/price order
      fireEvent.change(input, { target: { value: "NVDA" } });
      expect(getMobileAlertRowIds(section)).toEqual([
        "NVDA:entry",
        "NVDA:target",
      ]);

      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });
      const copiedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain("(2 active · 1 triggered)");
      expect(copiedMd).toContain("| NVDA | Limit Entry |");
      expect(copiedMd).toContain("| NVDA | Base Target |");
      expect(copiedMd).not.toContain("| AAPL |");
      expect(copiedMd).not.toContain("| 0700.HK |");

      // Switching to HKEX (1 alert) while alertSearch="NVDA" keeps search bar visible and shows empty state
      fireEvent.click(within(section).getByTestId("mobile-nav-alerts-market-hk"));
      expect(
        within(section).getByTestId("mobile-nav-alerts-search-sort"),
      ).toBeInTheDocument();
      expect(
        within(section).getByTestId("mobile-nav-alerts-empty-search"),
      ).toHaveTextContent('No alerts match "NVDA".');

      // Clearing search reveals the 1 HKEX alert and auto-hides the search-sort bar
      fireEvent.click(
        within(section).getByTestId("mobile-nav-alerts-clear-search"),
      );
      expect(getMobileAlertRowIds(section)).toEqual(["0700.HK:entry"]);
      expect(
        within(section).queryByTestId("mobile-nav-alerts-search-sort"),
      ).not.toBeInTheDocument();
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("19. resets alertSearch and alertSort cleanly on Clear all and when closing/reopening the drawer", async () => {
    seedMixedMobileAlerts();
    render(<MobileNav />);

    // 1. Apply search + alpha sort, then close via Escape and reopen -> both reset cleanly
    const drawer1 = openMobileDrawer();
    const section1 = within(drawer1).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(getMobileAlertRowIds(section1)).toHaveLength(4);
    });

    fireEvent.change(within(section1).getByTestId("mobile-nav-alerts-search"), {
      target: { value: "700" },
    });
    fireEvent.click(
      within(section1).getByTestId("mobile-nav-alerts-sort-toggle"),
    );
    expect(getMobileAlertRowIds(section1)).toEqual(["0700.HK:entry"]);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();

    const drawer2 = openMobileDrawer();
    const section2 = within(drawer2).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(getMobileAlertRowIds(section2)).toHaveLength(4);
    });
    expect(within(section2).getByTestId("mobile-nav-alerts-search")).toHaveValue(
      "",
    );
    expect(
      within(section2).getByTestId("mobile-nav-alerts-sort-toggle"),
    ).toHaveAttribute("data-sort", "nearest");

    // 2. Apply search + alpha sort, click Clear all, re-arm 2 alerts -> both start cleanly reset
    fireEvent.change(within(section2).getByTestId("mobile-nav-alerts-search"), {
      target: { value: "NVDA" },
    });
    fireEvent.click(
      within(section2).getByTestId("mobile-nav-alerts-sort-toggle"),
    );
    fireEvent.click(
      within(section2).getByTestId("mobile-nav-alerts-clear-all"),
    );
    expect(
      within(drawer2).queryByTestId("mobile-nav-alerts-section"),
    ).not.toBeInTheDocument();

    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Limit Entry",
        price: 195,
        direction: "below",
        currencyPrefix: "$",
      });
      upsertSingleLevelAlert({
        id: "0700.HK:entry",
        ticker: "0700.HK",
        kind: "entry",
        label: "Core HK Entry",
        price: 510,
        direction: "below",
        currencyPrefix: "HK$",
      });
    });

    const section3 = within(drawer2).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(within(section3).getByText(/Spot \$193\.00/i)).toBeInTheDocument();
    });
    expect(within(section3).getByTestId("mobile-nav-alerts-search")).toHaveValue(
      "",
    );
    expect(
      within(section3).getByTestId("mobile-nav-alerts-sort-toggle"),
    ).toHaveAttribute("data-sort", "nearest");
    expect(getMobileAlertRowIds(section3)).toHaveLength(2);
  });

  it("20. enforces 390px min-w-0/max-w-full layout safety, w-full search wrapper, zero duplicate checkmarks, and strict zero forbidden glass/blur tokens across DOM and MobileNav.tsx source", async () => {
    seedSampleDisciplineHistory();
    setCommuteReviewedTickers(["NVDA", "0700.HK"]);
    seedMixedMobileAlerts();

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(getMobileAlertRowIds(section)).toHaveLength(4);
    });

    const bar = within(section).getByTestId("mobile-nav-alerts-search-sort");
    const searchInput = within(bar).getByTestId("mobile-nav-alerts-search");
    const sortToggle = within(bar).getByTestId("mobile-nav-alerts-sort-toggle");

    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("print:hidden");
    expect(searchInput.className).toContain("w-full");
    expect(searchInput.className).toContain("min-w-0");
    expect(searchInput.parentElement?.className).toContain("w-full");
    expect(searchInput.parentElement?.className).toContain("min-w-0");
    expect(sortToggle.className).toContain("min-w-0");
    expect(sortToggle.className).toContain("max-w-full");

    // Trigger empty search state and audit entire dialog DOM
    fireEvent.change(searchInput, { target: { value: "UNMATCHED" } });
    const emptyBox = within(section).getByTestId(
      "mobile-nav-alerts-empty-search",
    );
    expect(emptyBox.className).toContain("min-w-0");
    expect(emptyBox.className).toContain("max-w-full");

    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");

    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    expect(dialog.outerHTML).not.toContain(forbiddenGlassToken);
    expect(dialog.outerHTML).not.toContain(forbiddenBlurToken);

    const mobileNavPath = path.resolve(__dirname, "../components/MobileNav.tsx");
    const mobileNavSource = fs.readFileSync(mobileNavPath, "utf8");
    expect(mobileNavSource).not.toContain(forbiddenGlassToken);
    expect(mobileNavSource).not.toContain(forbiddenBlurToken);
  });
});
