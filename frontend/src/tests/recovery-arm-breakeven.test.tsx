/**
 * Unit & component tests for Cycle 161 Track 161A (126th Vitest Suite):
 * PortfolioRecoveryStrip 1-Click Arm Breakeven Exit Alert with Official HKEX Rule 501 Tick-Snap
 *
 * Covers:
 * - 7 pure unit tests for `buildRecoveryBreakevenAlertPayload`:
 *   HKEX Rule 501 "up" tick-snap across spread bands, `.HK` suffix fallback detection,
 *   US 2dp rounding, already-profitable/breakeven (`avgCost <= spotPrice`) returning `null`,
 *   invalid/null/undefined/blank/zero/NaN guards, deterministic ID (`${ticker}:recovery-breakeven`),
 *   and zero-dollar privacy-safe label formatting.
 * - 11 component tests for `PortfolioRecoveryStrip` (`recovery-arm-breakeven-<TICKER>`):
 *   renders per underwater HKEX & US holding, arms exact HKEX Rule 501 "up" tick-snapped
 *   breakeven exit alert in `level-alerts-store`, arms exact US 2dp breakeven exit alert,
 *   preserves sibling stop/entry/rebalance alerts & updates idempotently on re-arm,
 *   fires `playDeskSound("arm")`, flips ONLY clicked ticker to single-SVG emerald `<Check />`
 *   + `"Armed"` (zero literal checkmark), resets independently after `2000ms`, cleans up
 *   all pending timers safely on unmount, works seamlessly under `Hide $` privacy mask with
 *   zero dollar leaks, carries `print:hidden` + mobile-safe wrapping, and enforces zero
 *   `.al-glass` / zero `backdrop-blur`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildRecoveryBreakevenAlertPayload,
  PortfolioRecoveryStrip,
  RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS,
  type UnderwaterRecoveryRow,
  type UnderwaterRecoveryRowInput,
} from "@/components/PortfolioRecoveryStrip";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";

function readLevelAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as LevelAlertRule[];
}

function makeUnderwaterRow(
  overrides: Partial<UnderwaterRecoveryRow> = {},
): UnderwaterRecoveryRow {
  return {
    ticker: "0700.HK",
    currency: "HKD",
    currencyPrefix: "HK$",
    shares: 200,
    avgCost: 400.05,
    spotPrice: 320,
    drawdownPct: -20.0,
    requiredRallyPct: 25.0,
    gapToBreakevenLocal: 16_010,
    stopPrice: null,
    hasHardStop: false,
    boardLotSize: 100,
    ...overrides,
  };
}

const SAMPLE_UNDERWATER_INPUTS: readonly UnderwaterRecoveryRowInput[] = [
  {
    // HKEX [200, 500) band -> HK$0.20 tick -> avgCost 400.05 snaps UP to 400.20
    ticker: "0700.HK",
    shares: 200,
    avgCost: 400.05,
    spotPrice: 320,
    currency: "HKD",
  },
  {
    // US equity -> 2dp rounding -> avgCost 150.126 rounds to 150.13
    ticker: "NVDA",
    shares: 20,
    avgCost: 150.126,
    spotPrice: 120,
    currency: "USD",
    stopPrice: 112,
  },
  {
    // Profitable holding -> omitted by PortfolioRecoveryStrip
    ticker: "MSFT",
    shares: 10,
    avgCost: 400,
    spotPrice: 460,
    currency: "USD",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
});

// ── 1. Pure Unit Tests for buildRecoveryBreakevenAlertPayload (7 tests) ──────

describe("buildRecoveryBreakevenAlertPayload pure unit tests", () => {
  it("snaps HKEX avgCost UP onto official Rule 501 spread ticks across bands and keeps exact on-tick prices intact", () => {
    // [200, 500) band -> HK$0.20 tick: 400.05 -> 400.20
    const tencent = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({
        ticker: "0700.HK",
        currency: "HKD",
        avgCost: 400.05,
        spotPrice: 320,
        requiredRallyPct: 25.0,
      }),
    );
    expect(tencent).toEqual({
      id: "0700.HK:recovery-breakeven",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 400.2,
      armedSpot: 320,
      label: "Breakeven exit target (+25.0% rally)",
    });

    // [20, 100) band -> HK$0.05 tick: 72.03 -> 72.05
    const aia = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({
        ticker: "1299.HK",
        currency: "HKD",
        avgCost: 72.03,
        spotPrice: 60,
        requiredRallyPct: 20.1,
      }),
    );
    expect(aia).toEqual({
      id: "1299.HK:recovery-breakeven",
      ticker: "1299.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 72.05,
      armedSpot: 60,
      label: "Breakeven exit target (+20.1% rally)",
    });

    // Exact on-tick HKEX price remains unchanged
    const exactTick = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({
        ticker: "0700.HK",
        currency: "HKD",
        avgCost: 400,
        spotPrice: 320,
        requiredRallyPct: 25.0,
      }),
    );
    expect(exactTick?.price).toBe(400);
  });

  it("detects HKEX via lowercase .HK suffix fallback even if currency metadata is USD and snaps upper Rule 501 bands UP", () => {
    // [500, 1000) band -> HK$0.50 tick: 500.1 -> 500.5
    const payload = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({
        ticker: " 0700.hk ",
        currency: "USD",
        currencyPrefix: "$",
        avgCost: 500.1,
        spotPrice: 400,
        requiredRallyPct: 25.0,
      }),
    );

    expect(payload).toEqual({
      id: "0700.HK:recovery-breakeven",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 500.5,
      armedSpot: 400,
      label: "Breakeven exit target (+25.0% rally)",
    });
  });

  it("rounds US equity breakeven prices cleanly to 2 decimal places", () => {
    const roundUp = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({
        ticker: "nvda",
        currency: "USD",
        currencyPrefix: "$",
        avgCost: 150.126,
        spotPrice: 120.004,
        requiredRallyPct: 25.1,
      }),
    );
    expect(roundUp).toEqual({
      id: "NVDA:recovery-breakeven",
      ticker: "NVDA",
      currencyPrefix: "$",
      kind: "target",
      direction: "above",
      price: 150.13,
      armedSpot: 120,
      label: "Breakeven exit target (+25.1% rally)",
    });

    const roundDown = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({
        ticker: "AAPL",
        currency: "USD",
        currencyPrefix: "$",
        avgCost: 210.124,
        spotPrice: 185.5,
        requiredRallyPct: 13.3,
      }),
    );
    expect(roundDown).toEqual({
      id: "AAPL:recovery-breakeven",
      ticker: "AAPL",
      currencyPrefix: "$",
      kind: "target",
      direction: "above",
      price: 210.12,
      armedSpot: 185.5,
      label: "Breakeven exit target (+13.3% rally)",
    });
  });

  it("returns null for already-profitable or exact-breakeven positions (avgCost <= spotPrice)", () => {
    expect(
      buildRecoveryBreakevenAlertPayload(
        makeUnderwaterRow({ avgCost: 300, spotPrice: 350 }),
      ),
    ).toBeNull();

    expect(
      buildRecoveryBreakevenAlertPayload(
        makeUnderwaterRow({ avgCost: 320, spotPrice: 320 }),
      ),
    ).toBeNull();
  });

  it("returns null for null, undefined, blank ticker, or zero/negative/non-finite prices", () => {
    expect(buildRecoveryBreakevenAlertPayload(null)).toBeNull();
    expect(buildRecoveryBreakevenAlertPayload(undefined)).toBeNull();
    expect(
      buildRecoveryBreakevenAlertPayload(makeUnderwaterRow({ ticker: "   " })),
    ).toBeNull();
    expect(
      buildRecoveryBreakevenAlertPayload(makeUnderwaterRow({ avgCost: 0 })),
    ).toBeNull();
    expect(
      buildRecoveryBreakevenAlertPayload(makeUnderwaterRow({ avgCost: -50 })),
    ).toBeNull();
    expect(
      buildRecoveryBreakevenAlertPayload(
        makeUnderwaterRow({ avgCost: Number.NaN }),
      ),
    ).toBeNull();
    expect(
      buildRecoveryBreakevenAlertPayload(
        makeUnderwaterRow({ avgCost: Number.POSITIVE_INFINITY }),
      ),
    ).toBeNull();
    expect(
      buildRecoveryBreakevenAlertPayload(makeUnderwaterRow({ spotPrice: 0 })),
    ).toBeNull();
    expect(
      buildRecoveryBreakevenAlertPayload(makeUnderwaterRow({ spotPrice: -10 })),
    ).toBeNull();
    expect(
      buildRecoveryBreakevenAlertPayload(
        makeUnderwaterRow({ spotPrice: Number.NaN }),
      ),
    ).toBeNull();
    expect(
      buildRecoveryBreakevenAlertPayload(
        makeUnderwaterRow({ spotPrice: Number.POSITIVE_INFINITY }),
      ),
    ).toBeNull();
  });

  it("produces deterministic recovery-breakeven IDs that never collide with stop, entry, or rebalance alerts", () => {
    const first = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({ ticker: " 0700.hk " }),
    );
    const second = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({ ticker: "0700.HK", avgCost: 420 }),
    );

    expect(first?.id).toBe("0700.HK:recovery-breakeven");
    expect(second?.id).toBe("0700.HK:recovery-breakeven");
    expect(first?.id).not.toBe("0700.HK:stop");
    expect(first?.id).not.toBe("0700.HK:entry");
    expect(first?.id).not.toBe("0700.HK:target");
    expect(first?.id).not.toBe("0700.HK:rebalance-trim");
    expect(first?.id).not.toBe("0700.HK:rebalance-add");
  });

  it("enforces strictly zero-dollar privacy-safe labels across HKEX and US rows and handles non-finite requiredRallyPct cleanly", () => {
    const hkPayload = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({
        ticker: "0700.HK",
        avgCost: 400.05,
        spotPrice: 320,
        requiredRallyPct: 25.0,
        gapToBreakevenLocal: 16_010,
      }),
    );
    const usPayload = buildRecoveryBreakevenAlertPayload(
      makeUnderwaterRow({
        ticker: "NVDA",
        currency: "USD",
        currencyPrefix: "$",
        avgCost: 150,
        spotPrice: 120,
        requiredRallyPct: Number.NaN, // triggers safe fallback computation -> +25.0%
        gapToBreakevenLocal: 600,
      }),
    );

    for (const payload of [hkPayload, usPayload]) {
      expect(payload).not.toBeNull();
      expect(payload!.label).toBe("Breakeven exit target (+25.0% rally)");
      expect(payload!.label).not.toContain("$");
      expect(payload!.label).not.toContain("HK$");
      expect(payload!.label).not.toContain("16,010");
      expect(payload!.label).not.toContain("600");
      expect(payload!.label).toMatch(
        /^Breakeven exit target \(\+\d+\.\d% rally\)$/,
      );
    }
  });
});

// ── 2. Component Tests for PortfolioRecoveryStrip Arm Breakeven (11 tests) ───

describe("PortfolioRecoveryStrip 1-click Arm Breakeven component", () => {
  it("renders recovery-arm-breakeven-<TICKER> for underwater HKEX & US holdings with BellRing SVG and omits green holdings", () => {
    render(<PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />);

    const hkBtn = screen.getByTestId("recovery-arm-breakeven-0700.HK");
    const usBtn = screen.getByTestId("recovery-arm-breakeven-NVDA");

    expect(hkBtn).toHaveTextContent("Arm Breakeven");
    expect(hkBtn).toHaveAttribute("data-armed", "false");
    expect(hkBtn).not.toBeDisabled();
    expect(hkBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(hkBtn.className).toContain("bg-white");
    expect(hkBtn.className).toContain("dark:bg-[#161e2e]");

    expect(usBtn).toHaveTextContent("Arm Breakeven");
    expect(usBtn).toHaveAttribute("data-armed", "false");
    expect(usBtn).not.toBeDisabled();
    expect(usBtn.querySelectorAll("svg")).toHaveLength(1);

    // Profitable MSFT holding is not rendered
    expect(
      screen.queryByTestId("recovery-arm-breakeven-MSFT"),
    ).not.toBeInTheDocument();
  });

  it("arms the exact HKEX Rule 501 up-snapped breakeven exit alert in level-alerts-store when clicked", () => {
    render(<PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />);

    fireEvent.click(screen.getByTestId("recovery-arm-breakeven-0700.HK"));

    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      id: "0700.HK:recovery-breakeven",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 400.2,
      armedSpot: 320,
      label: "Breakeven exit target (+25.0% rally)",
    });
  });

  it("arms the exact US 2dp breakeven exit alert in level-alerts-store when clicked", () => {
    render(<PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />);

    fireEvent.click(screen.getByTestId("recovery-arm-breakeven-NVDA"));

    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      id: "NVDA:recovery-breakeven",
      ticker: "NVDA",
      currencyPrefix: "$",
      kind: "target",
      direction: "above",
      price: 150.13,
      armedSpot: 120,
      label: "Breakeven exit target (+25.1% rally)",
    });
  });

  it("preserves sibling stop/rebalance alerts, updates idempotently on re-arm, and keeps unstopped 2x caution accurate", () => {
    // Seed existing sibling alerts on 0700.HK (rebalance) and NVDA (stop)
    upsertSingleLevelAlert({
      id: "0700.HK:rebalance-add",
      ticker: "0700.HK",
      kind: "entry",
      label: "Rebalance Add 100 sh (target 18.0% wt)",
      price: 318,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 320,
    });
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 112,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 120,
    });

    const { rerender } = render(
      <PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />,
    );

    // 0700.HK has no hard stop -> unstopped 2x caution is active
    expect(
      screen.getByTestId("recovery-avgdown-caution-0700.HK"),
    ).toBeInTheDocument();

    // First arm on 0700.HK
    fireEvent.click(screen.getByTestId("recovery-arm-breakeven-0700.HK"));

    // Arming a breakeven target must NOT falsely dismiss unstopped hard-stop caution
    expect(
      screen.getByTestId("recovery-avgdown-caution-0700.HK"),
    ).toBeInTheDocument();

    // Re-arm after avgCost changes -> updates deterministic ID in place without duplicating
    rerender(
      <PortfolioRecoveryStrip
        rows={[
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 410.05, // [200, 500) band -> snaps UP to 410.20
            spotPrice: 320,
            currency: "HKD",
          },
          SAMPLE_UNDERWATER_INPUTS[1],
        ]}
      />,
    );
    fireEvent.click(screen.getByTestId("recovery-arm-breakeven-0700.HK"));

    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(3);
    expect(
      alerts.filter((rule) => rule.id === "0700.HK:recovery-breakeven"),
    ).toHaveLength(1);
    expect(
      alerts.find((rule) => rule.id === "0700.HK:recovery-breakeven"),
    ).toMatchObject({
      price: 410.2,
      kind: "target",
      direction: "above",
    });
    expect(
      alerts.find((rule) => rule.id === "0700.HK:rebalance-add"),
    ).toMatchObject({
      price: 318,
    });
    expect(alerts.find((rule) => rule.id === "NVDA:stop")).toMatchObject({
      price: 112,
    });
  });

  it("fires playDeskSound('arm') when clicking Arm Breakeven", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />);

    fireEvent.click(screen.getByTestId("recovery-arm-breakeven-0700.HK"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("arm");
  });

  it("flips ONLY the clicked ticker to single-SVG emerald <Check /> + Armed (zero literal checkmark) while sibling rows remain untouched", () => {
    render(<PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />);

    const hkBtn = screen.getByTestId("recovery-arm-breakeven-0700.HK");
    const nvdaBtn = screen.getByTestId("recovery-arm-breakeven-NVDA");

    fireEvent.click(hkBtn);

    expect(hkBtn).toHaveAttribute("data-armed", "true");
    expect(hkBtn).toHaveTextContent("Armed");
    expect(hkBtn.textContent).toBe("Armed");
    expect(hkBtn.textContent).not.toContain("\u2713");
    expect(hkBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(hkBtn.className).toContain("border-emerald-300");
    expect(hkBtn.className).toContain("dark:border-emerald-700");
    expect(hkBtn.className).toContain("bg-emerald-50");
    expect(hkBtn.className).toContain("text-emerald-700");
    expect(hkBtn.className).toContain("dark:bg-[#0d241b]");
    expect(hkBtn.className).toContain("dark:text-emerald-300");

    // Sibling NVDA row stays untouched in default state
    expect(nvdaBtn).toHaveAttribute("data-armed", "false");
    expect(nvdaBtn).toHaveTextContent("Arm Breakeven");
    expect(nvdaBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("resets per-ticker Armed confirmation independently after 2000ms and extends cleanly on rapid re-click", () => {
    vi.useFakeTimers();

    render(<PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />);

    const hkBtn = screen.getByTestId("recovery-arm-breakeven-0700.HK");
    const nvdaBtn = screen.getByTestId("recovery-arm-breakeven-NVDA");

    // Arm 0700.HK at t=0
    fireEvent.click(hkBtn);
    expect(hkBtn).toHaveTextContent("Armed");

    // Arm NVDA at t=1000ms
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.click(nvdaBtn);
    expect(hkBtn).toHaveTextContent("Armed");
    expect(nvdaBtn).toHaveTextContent("Armed");

    // At t=1900ms, 0700.HK is still Armed
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(hkBtn).toHaveTextContent("Armed");
    expect(nvdaBtn).toHaveTextContent("Armed");

    // At t=2050ms, 0700.HK resets while NVDA remains Armed
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(hkBtn).toHaveTextContent("Arm Breakeven");
    expect(hkBtn).toHaveAttribute("data-armed", "false");
    expect(nvdaBtn).toHaveTextContent("Armed");
    expect(nvdaBtn).toHaveAttribute("data-armed", "true");

    // Rapid re-click on NVDA at t=2050ms refreshes its 2000ms window
    fireEvent.click(nvdaBtn);
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(nvdaBtn).toHaveTextContent("Armed");

    // Clears after the refreshed 2000ms elapses
    act(() => {
      vi.advanceTimersByTime(550);
    });
    expect(nvdaBtn).toHaveTextContent("Arm Breakeven");
    expect(nvdaBtn).toHaveAttribute("data-armed", "false");
  });

  it("clears all pending per-ticker arm feedback timers cleanly on unmount without post-unmount state errors", () => {
    vi.useFakeTimers();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    try {
      const { unmount } = render(
        <PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />,
      );

      fireEvent.click(screen.getByTestId("recovery-arm-breakeven-0700.HK"));
      fireEvent.click(screen.getByTestId("recovery-arm-breakeven-NVDA"));

      clearTimeoutSpy.mockClear();
      unmount();

      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThanOrEqual(2);

      act(() => {
        vi.advanceTimersByTime(RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS + 1000);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("works seamlessly under Hide $ privacy mask with zero dollar-figure leaks in alert label or button DOM", () => {
    render(<PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />);

    // Enable Hide $ privacy mask
    fireEvent.click(screen.getByTestId("recovery-privacy-toggle-btn"));
    expect(screen.getByTestId("recovery-gap-0700.HK")).toHaveTextContent(
      "•••• to break even",
    );

    const hkBtn = screen.getByTestId("recovery-arm-breakeven-0700.HK");
    expect(hkBtn.getAttribute("title")).not.toContain("$");
    expect(hkBtn.getAttribute("title")).not.toContain("HK$");
    expect(hkBtn.getAttribute("title")).not.toContain("16,010");
    expect(hkBtn.getAttribute("title")).not.toContain("64,000");

    fireEvent.click(hkBtn);

    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      id: "0700.HK:recovery-breakeven",
      price: 400.2,
      label: "Breakeven exit target (+25.0% rally)",
    });
    expect(alerts[0].label).not.toContain("$");
    expect(alerts[0].label).not.toContain("HK$");
    expect(alerts[0].label).not.toContain("16,010");
    expect(alerts[0].label).not.toContain("64,000");

    expect(hkBtn.textContent).toBe("Armed");
    expect(hkBtn.getAttribute("title")).not.toContain("$");
    expect(hkBtn.getAttribute("title")).not.toContain("HK$");
    expect(hkBtn.getAttribute("aria-label")).not.toContain("$");
  });

  it("carries print:hidden and mobile-safe min-w-0 max-w-full flex-wrap classes in default and armed states", () => {
    render(<PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />);

    const hkBtn = screen.getByTestId("recovery-arm-breakeven-0700.HK");
    expect(hkBtn).toHaveClass("al-print-hide", "print:hidden", "max-w-full");
    expect(hkBtn.parentElement?.className).toContain("print:hidden");
    expect(hkBtn.parentElement?.className).toContain("min-w-0");
    expect(hkBtn.parentElement?.className).toContain("max-w-full");
    expect(hkBtn.parentElement?.className).toContain("flex-wrap");

    fireEvent.click(hkBtn);
    expect(hkBtn).toHaveClass("al-print-hide", "print:hidden", "max-w-full");
  });

  it("enforces zero .al-glass, zero backdrop-blur, and zero literal checkmarks in rendered DOM and source", () => {
    const { container } = render(
      <PortfolioRecoveryStrip rows={SAMPLE_UNDERWATER_INPUTS} />,
    );

    const strip = screen.getByTestId("portfolio-recovery-strip");
    fireEvent.click(screen.getByTestId("recovery-arm-breakeven-0700.HK"));

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("backdrop-blur");
    expect(strip.textContent).not.toContain("\u2713");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PortfolioRecoveryStrip.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toContain("\u2713");
  });
});
