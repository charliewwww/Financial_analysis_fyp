/**
 * Unit & component tests for Cycle 160 Track 160A:
 * 1-Click Log Tranche to Trade Journal (`buildTrancheJournalPayload` &
 * `tranche-log-journal-btn` inside `ScaledEntryTrancheCard.tsx`).
 *
 * Covers:
 * - Pure `buildTrancheJournalPayload` builder: US full 3-tranche ladder,
 *   HKEX board-lot partial & full fills (100 sh & 400 sh lots), SHORT
 *   direction inference, invalid/zero/blank guards, and privacy-safe zero-dollar note.
 * - Component UX: hidden in `single` mode, visible in `50/50`, `40/35/25`,
 *   and `25/35/40` action bars, `Log Plan` vs `Log Fill` partial-fill labels,
 *   persistence to `trade-journal-store`, `playDeskSound("complete")`,
 *   2000ms solid emerald `<Check />` + `"Logged"` (zero `"✓ "`), unmount timer
 *   cleanup, automatic reset on preset/partial-fill/ticker change, HKEX 0-lot
 *   disable guard, `Hide $` privacy compatibility, `print:hidden`, and zero
 *   `.al-glass` / `backdrop-blur`.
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildTrancheJournalPayload,
  ScaledEntryTrancheCard,
  type ScaledEntryTrancheCardProps,
} from "@/components/ScaledEntryTrancheCard";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";

function renderUsCard(overrides: Partial<ScaledEntryTrancheCardProps> = {}) {
  const props: ScaledEntryTrancheCardProps = {
    ticker: "NVDA",
    currencyPrefix: "$",
    entryPrice: 200,
    stopPrice: 190,
    targetPrice: 220,
    maxRiskDollars: 250,
    maxPositionDollars: 25_000,
    isHkex: false,
    direction: "LONG",
    ...overrides,
  };
  return render(<ScaledEntryTrancheCard {...props} />);
}

function renderHkCard(overrides: Partial<ScaledEntryTrancheCardProps> = {}) {
  const props: ScaledEntryTrancheCardProps = {
    ticker: "0700.HK",
    currencyPrefix: "HK$",
    entryPrice: 341,
    stopPrice: 334.4,
    targetPrice: 359.2,
    maxRiskDollars: 2_500,
    maxPositionDollars: 250_000,
    isHkex: true,
    boardLot: 100,
    direction: "LONG",
    ...overrides,
  };
  return render(<ScaledEntryTrancheCard {...props} />);
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearTradeJournal();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearTradeJournal();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests for buildTrancheJournalPayload (6 tests) ──────────────

describe("buildTrancheJournalPayload pure helper", () => {
  it("builds a complete US full 3-tranche ladder payload with planned status and accurate R:R", () => {
    const payload = buildTrancheJournalPayload({
      ticker: "  nvda ",
      companyName: "NVIDIA",
      currencyPrefix: "$",
      presetLabel: "40 / 35 / 25 Pyramid",
      blendedEntry: 196.59,
      stopPrice: 190,
      targetPrice: 220,
      totalShares: 37,
      riskPct: 0.98,
      filledLegCount: 3,
      totalLegCount: 3,
      totalLots: null,
    });

    expect(payload).toEqual({
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 196.59,
      stopPrice: 190,
      targetPrice: 220,
      plannedRr: 3.55,
      shares: 37,
      lots: null,
      lotSize: null,
      notional: 7_273.83,
      riskAmount: 243.83,
      riskPct: 0.98,
      note: "NVIDIA · Scaled 40 / 35 / 25 Pyramid (3/3 tranches · 37 sh)",
      status: "planned",
    });
  });

  it("builds an HKEX board-lot partial T1 fill payload with open status and persists lots + lotSize cleanly", () => {
    const payload = buildTrancheJournalPayload({
      ticker: "0700.hk",
      currencyPrefix: "HK$",
      presetLabel: "40 / 35 / 25 Pyramid",
      blendedEntry: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      totalShares: 100,
      riskPct: 0.26,
      filledLegCount: 1,
      totalLegCount: 3,
      totalLots: 1,
    });

    expect(payload).toEqual({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      plannedRr: 2.76,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 34_100,
      riskAmount: 660,
      riskPct: 0.26,
      note: "Scaled 40 / 35 / 25 Pyramid (1/3 tranches · 1 lot · 100 sh)",
      status: "open",
    });

    const persisted = addTradeJournalEntry(payload!);
    expect(persisted.lots).toBe(1);
    expect(persisted.lotSize).toBe(100);
    expect(persisted.status).toBe("open");
    expect(readTradeJournal()[0].lots).toBe(1);
    expect(readTradeJournal()[0].lotSize).toBe(100);
  });

  it("derives exact HKEX board lot sizes for 100-sh and 400-sh multi-lot ladders and auto-normalizes .HK currency", () => {
    const hsbcPayload = buildTrancheJournalPayload({
      ticker: "0005.HK",
      currencyPrefix: "$",
      presetLabel: "50 / 50 Split",
      blendedEntry: 74.13,
      stopPrice: 70,
      targetPrice: 85,
      totalShares: 800,
      riskPct: 0.66,
      filledLegCount: 2,
      totalLegCount: 2,
      totalLots: 2,
    });

    expect(hsbcPayload).not.toBeNull();
    expect(hsbcPayload!.currencyPrefix).toBe("HK$");
    expect(hsbcPayload!.lots).toBe(2);
    expect(hsbcPayload!.lotSize).toBe(400);
    expect(hsbcPayload!.status).toBe("planned");
    expect(hsbcPayload!.note).toBe(
      "Scaled 50 / 50 Split (2/2 tranches · 2 lots · 800 sh)",
    );
  });

  it("infers SHORT direction and BEARISH stance when stopPrice exceeds blendedEntry", () => {
    const shortPayload = buildTrancheJournalPayload({
      ticker: "TSLA",
      currencyPrefix: "$",
      presetLabel: "40 / 35 / 25 Pyramid",
      blendedEntry: 203.41,
      stopPrice: 210,
      targetPrice: 180,
      totalShares: 22,
      riskPct: 0.58,
      filledLegCount: 2,
      totalLegCount: 3,
      totalLots: null,
    });

    expect(shortPayload).not.toBeNull();
    expect(shortPayload!.direction).toBe("SHORT");
    expect(shortPayload!.stance).toBe("BEARISH");
    expect(shortPayload!.plannedRr).toBe(3.55);
    expect(shortPayload!.riskAmount).toBe(144.98);
    expect(shortPayload!.status).toBe("open");
    expect(shortPayload!.note).toBe(
      "Scaled 40 / 35 / 25 Pyramid (2/3 tranches · 22 sh)",
    );
  });

  it("returns null for blank ticker or invalid/zero/negative/non-finite entry, stop, or share counts", () => {
    const validBase = {
      ticker: "NVDA",
      currencyPrefix: "$" as const,
      presetLabel: "50 / 50 Split",
      blendedEntry: 197.85,
      stopPrice: 190,
      targetPrice: 220,
      totalShares: 31,
      riskPct: 0.97,
      filledLegCount: 2,
      totalLegCount: 2,
    };

    expect(buildTrancheJournalPayload({ ...validBase, ticker: "" })).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, ticker: "   " }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, blendedEntry: 0 }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, blendedEntry: -120 }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, blendedEntry: Number.NaN }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({
        ...validBase,
        blendedEntry: Number.POSITIVE_INFINITY,
      }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, stopPrice: 0 }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, stopPrice: -5 }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, stopPrice: Number.NaN }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, totalShares: 0 }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, totalShares: -10 }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, totalShares: 0.2 }),
    ).toBeNull();
    expect(
      buildTrancheJournalPayload({ ...validBase, totalShares: Number.NaN }),
    ).toBeNull();

    // Non-positive targetPrice & negative riskPct degrade gracefully without rejecting valid trade
    const noTarget = buildTrancheJournalPayload({
      ...validBase,
      targetPrice: 0,
      riskPct: -1,
    });
    expect(noTarget).not.toBeNull();
    expect(noTarget!.targetPrice).toBeNull();
    expect(noTarget!.plannedRr).toBeNull();
    expect(noTarget!.riskPct).toBe(0);
  });

  it("writes strictly privacy-safe zero-dollar notes across US and HKEX full and partial payloads", () => {
    const payloads = [
      buildTrancheJournalPayload({
        ticker: "NVDA",
        currencyPrefix: "$",
        presetLabel: "40 / 35 / 25 Pyramid",
        blendedEntry: 196.59,
        stopPrice: 190,
        targetPrice: 220,
        totalShares: 37,
        riskPct: 0.98,
        filledLegCount: 3,
        totalLegCount: 3,
      }),
      buildTrancheJournalPayload({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        presetLabel: "25 / 35 / 40 Dip-Weighted",
        blendedEntry: 337.54,
        stopPrice: 334.4,
        targetPrice: 359.2,
        totalShares: 400,
        riskPct: 0.54,
        filledLegCount: 2,
        totalLegCount: 2,
        totalLots: 4,
      }),
    ];

    for (const payload of payloads) {
      expect(payload).not.toBeNull();
      expect(payload!.note).toBeTruthy();
      expect(payload!.note).not.toMatch(/\$|HK\$/i);
      expect(payload!.note).not.toContain(String(payload!.notional));
      expect(payload!.note).not.toContain(String(payload!.riskAmount));
    }
  });
});

// ── 2. Component Tests for 1-Click Log Tranche to Trade Journal (12 tests) ──

describe("ScaledEntryTrancheCard 1-Click Log Tranche to Trade Journal", () => {
  it("hides tranche-log-journal-btn in single (All-In) mode and removes it again when collapsing back", () => {
    renderUsCard();

    expect(
      screen.queryByTestId("tranche-log-journal-btn"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    expect(screen.getByTestId("tranche-log-journal-btn")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("scaled-entry-preset-single"));
    expect(
      screen.queryByTestId("tranche-log-journal-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders tranche-log-journal-btn in 50/50, 40/35/25, and 25/35/40 expanded action bars beside Save Ladder to Note and Copy Broker Ladder", () => {
    renderUsCard();

    for (const presetId of [
      "split_50_50",
      "pyramid_40_35_25",
      "dip_25_35_40",
    ] as const) {
      fireEvent.click(screen.getByTestId(`scaled-entry-preset-${presetId}`));

      const logBtn = screen.getByTestId("tranche-log-journal-btn");
      const saveBtn = screen.getByTestId("tranche-save-note-btn");
      const ladderBtn = screen.getByTestId("tranche-copy-broker-ladder-btn");

      expect(logBtn).toBeInTheDocument();
      expect(logBtn.parentElement).toBe(saveBtn.parentElement);
      expect(logBtn.parentElement).toBe(ladderBtn.parentElement);
      expect(logBtn.textContent).toBe("Log Plan");
      expect(logBtn).toHaveAttribute("data-logged", "false");
      expect(logBtn.querySelectorAll("svg")).toHaveLength(1);
    }
  });

  it("logs the full US (NVDA) scaled ladder into trade-journal-store on click", () => {
    renderUsCard({ companyName: "NVIDIA" });

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-log-journal-btn"));

    const entries = readTradeJournal();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 196.59,
      stopPrice: 190,
      targetPrice: 220,
      plannedRr: 3.55,
      shares: 37,
      lots: null,
      lotSize: null,
      notional: 7_273.83,
      riskAmount: 243.83,
      riskPct: 0.98,
      status: "planned",
      note: "NVIDIA · Scaled 40 / 35 / 25 Pyramid (3/3 tranches · 37 sh)",
    });
    expect(entries[0].note).not.toMatch(/\$|HK\$/i);
  });

  it("plays complete cue, flips to solid emerald single-SVG <Check /> + Logged (zero ✓) for 2000ms, and resets cleanly", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.useFakeTimers();

    renderUsCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    playSpy.mockClear();

    const logBtn = screen.getByTestId("tranche-log-journal-btn");
    fireEvent.click(logBtn);

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("complete");
    expect(logBtn).toHaveAttribute("data-logged", "true");
    expect(logBtn.textContent).toBe("Logged");
    expect(logBtn.textContent).not.toContain("✓");
    expect(logBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(logBtn).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-700",
      "dark:border-emerald-700",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(logBtn.textContent).toBe("Logged");
    expect(logBtn).toHaveAttribute("data-logged", "true");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(logBtn.textContent).toBe("Log Plan");
    expect(logBtn).toHaveAttribute("data-logged", "false");
  });

  it("switches button label to Log Fill on T1 Only partial fill and logs exact T1 blended entry, shares, riskPct, and open status", () => {
    renderUsCard();

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    const logBtn = screen.getByTestId("tranche-log-journal-btn");
    expect(logBtn.textContent).toBe("Log Plan");

    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));
    expect(logBtn.textContent).toBe("Log Fill");

    fireEvent.click(logBtn);

    const entries = readTradeJournal();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      plannedRr: 2,
      shares: 10,
      notional: 2_000,
      riskAmount: 100,
      riskPct: 0.4,
      status: "open",
      note: "Scaled 40 / 35 / 25 Pyramid (1/3 tranches · 10 sh)",
    });
  });

  it("logs exact T1+T2 partial fill blended entry and shares under Log Fill and restores Log Plan on All Filled", () => {
    renderUsCard();

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-fill-sim-2"));

    const logBtn = screen.getByTestId("tranche-log-journal-btn");
    expect(logBtn.textContent).toBe("Log Fill");

    fireEvent.click(logBtn);

    const entries = readTradeJournal();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      ticker: "NVDA",
      entryPrice: 198.36,
      stopPrice: 190,
      targetPrice: 220,
      plannedRr: 2.59,
      shares: 22,
      notional: 4_363.92,
      riskAmount: 183.92,
      riskPct: 0.74,
      status: "open",
      note: "Scaled 40 / 35 / 25 Pyramid (2/3 tranches · 22 sh)",
    });

    fireEvent.click(screen.getByTestId("tranche-fill-sim-all"));
    expect(logBtn.textContent).toBe("Log Plan");
    expect(logBtn).toHaveAttribute("data-logged", "false");
  });

  it("clears the 2000ms confirmation timer cleanly on unmount without warnings or throws", () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    const view = renderUsCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-log-journal-btn"));
    expect(screen.getByTestId("tranche-log-journal-btn").textContent).toBe(
      "Logged",
    );

    clearTimeoutSpy.mockClear();
    view.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    expect(() => {
      act(() => {
        vi.advanceTimersByTime(2500);
      });
    }).not.toThrow();
  });

  it("resets Logged state immediately on preset switch, partial-fill switch, and ticker change", () => {
    vi.useFakeTimers();

    const { rerender } = renderUsCard({ ticker: "NVDA" });
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    const logBtn = screen.getByTestId("tranche-log-journal-btn");
    fireEvent.click(logBtn);
    expect(logBtn.textContent).toBe("Logged");

    // 1. Preset switch resets confirmation cleanly
    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));
    expect(logBtn.textContent).toBe("Log Plan");
    expect(logBtn).toHaveAttribute("data-logged", "false");

    // 2. Partial-fill switch resets confirmation cleanly
    fireEvent.click(logBtn);
    expect(logBtn.textContent).toBe("Logged");
    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));
    expect(logBtn.textContent).toBe("Log Fill");
    expect(logBtn).toHaveAttribute("data-logged", "false");

    // 3. Ticker prop change resets via scoped key with zero setState-in-effect
    fireEvent.click(logBtn);
    expect(logBtn.textContent).toBe("Logged");
    rerender(
      <ScaledEntryTrancheCard
        ticker="MSFT"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );
    expect(logBtn.textContent).toBe("Log Fill");
    expect(logBtn).toHaveAttribute("data-logged", "false");
  });

  it("logs HKEX (0700.HK) full ladder and partial T1 board-lot fills accurately with HK$, lots, and lotSize", () => {
    renderHkCard();

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-log-journal-btn"));

    let entries = readTradeJournal();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      entryPrice: 338.53,
      stopPrice: 334.4,
      targetPrice: 359.2,
      shares: 400,
      lots: 4,
      lotSize: 100,
      riskPct: 0.66,
      status: "planned",
      note: "Scaled 40 / 35 / 25 Pyramid (3/3 tranches · 4 lots · 400 sh)",
    });
    expect(entries[0].note).not.toMatch(/\$|HK\$/i);

    // Partial T1 Only on 0700.HK
    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));
    expect(screen.getByTestId("tranche-log-journal-btn").textContent).toBe(
      "Log Fill",
    );
    fireEvent.click(screen.getByTestId("tranche-log-journal-btn"));

    entries = readTradeJournal();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      plannedRr: 2.76,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 34_100,
      riskAmount: 660,
      riskPct: 0.26,
      status: "open",
      note: "Scaled 40 / 35 / 25 Pyramid (1/3 tranches · 1 lot · 100 sh)",
    });
  });

  it("disables tranche-log-journal-btn when HKEX plan falls below 1 board lot (0 shares) and writes nothing", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderHkCard({
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
      maxRiskDollars: 1_000,
      maxPositionDollars: 100_000,
    });

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    playSpy.mockClear();

    const logBtn = screen.getByTestId("tranche-log-journal-btn");
    expect(logBtn).toBeDisabled();

    fireEvent.click(logBtn);
    expect(readTradeJournal()).toHaveLength(0);
    expect(playSpy).not.toHaveBeenCalledWith("complete");
  });

  it("remains 100% privacy-safe under Hide $ mode with zero dollar amounts in button, title, or logged note", () => {
    renderUsCard();

    const card = screen.getByTestId("scaled-entry-tranche-card");
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    const logBtn = screen.getByTestId("tranche-log-journal-btn");
    expect(logBtn.textContent).toBe("Log Plan");
    expect(logBtn.getAttribute("title") ?? "").not.toMatch(/\$|HK\$/i);

    fireEvent.click(logBtn);
    expect(logBtn.textContent).toBe("Logged");

    // Zero personal dollar amounts leak on screen
    for (const leaked of ["$7,274", "$244", "$250", "$2,000"]) {
      expect(card.textContent).not.toContain(leaked);
    }

    // Logged Trade Journal note also carries zero dollar figures
    const entries = readTradeJournal();
    expect(entries).toHaveLength(1);
    expect(entries[0].note).toBe(
      "Scaled 40 / 35 / 25 Pyramid (3/3 tranches · 37 sh)",
    );
    expect(entries[0].note).not.toMatch(/\$|HK\$/i);
  });

  it("carries print:hidden, mobile-safe min-w-0 max-w-full, and zero .al-glass / backdrop-blur in DOM and source", () => {
    const { container } = renderUsCard();

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    const logBtn = screen.getByTestId("tranche-log-journal-btn");

    expect(logBtn).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
    );

    fireEvent.click(logBtn);
    expect(logBtn).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-700",
      "dark:border-emerald-700",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );

    expect(container.querySelector(".al-glass")).toBeNull();
    for (const el of Array.from(container.querySelectorAll("*"))) {
      expect(el.getAttribute("class") ?? "").not.toMatch(
        /al-glass|backdrop-blur/,
      );
    }

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/ScaledEntryTrancheCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/backdrop-blur/);
  });
});
