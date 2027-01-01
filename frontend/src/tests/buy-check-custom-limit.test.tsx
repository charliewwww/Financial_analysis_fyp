/**
 * Unit + component + static-craft tests for Cycle 159 Track 159A:
 * BuyRealityCheckModal Custom Pullback Limit Price + HKEX Rule 501 Tick-Snap
 * - 7 pure unit tests for `parseBuyCheckCustomLimit`
 * - 11 component & zero-glass / mobile-safety tests covering Custom pill,
 *   live US R:R upgrade, HKEX Rule 501 snap chip, validation fallback,
 *   Arm Pullback Alert, Save to Note, Copy Verdict (.md), Log Plan, Hide $ mask,
 *   preset/reopen reset, and static + DOM zero `.al-glass` / `backdrop-blur` guards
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BuyRealityCheckModal,
  parseBuyCheckCustomLimit,
} from "@/components/BuyRealityCheckModal";
import * as deskAudio from "@/lib/desk-audio";
import * as levelAlertsStore from "@/lib/level-alerts-store";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";

function stripCommentsForCssGuard(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");
}

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  document.body.style.overflow = "";
});

// ── 1. Pure Helper: parseBuyCheckCustomLimit (7 tests) ───────────────────────

describe("parseBuyCheckCustomLimit", () => {
  it("parses a valid US decimal limit price with 2-decimal snappedPrice and needsTickSnap false", () => {
    const res = parseBuyCheckCustomLimit("135.50", {
      isHk: false,
      stopPrice: 130,
      spotPrice: 150,
    });

    expect(res).toEqual({
      valid: true,
      price: 135.5,
      snappedPrice: 135.5,
      needsTickSnap: false,
      error: null,
    });

    const threeDecimals = parseBuyCheckCustomLimit("135.126", {
      isHk: false,
      stopPrice: 130,
      spotPrice: 150,
    });
    expect(threeDecimals).toEqual({
      valid: true,
      price: 135.126,
      snappedPrice: 135.13,
      needsTickSnap: false,
      error: null,
    });
  });

  it("parses optional commas and surrounding or internal whitespace cleanly", () => {
    const usComma = parseBuyCheckCustomLimit(" 1,250.50 ", {
      isHk: false,
      stopPrice: 1100,
      spotPrice: 1300,
    });
    expect(usComma).toEqual({
      valid: true,
      price: 1250.5,
      snappedPrice: 1250.5,
      needsTickSnap: false,
      error: null,
    });

    const hkSpaced = parseBuyCheckCustomLimit(" 1,050.00 ", {
      isHk: true,
      stopPrice: 980,
      spotPrice: 1100,
    });
    expect(hkSpaced).toEqual({
      valid: true,
      price: 1050,
      snappedPrice: 1050,
      needsTickSnap: false,
      error: null,
    });
  });

  it("accepts an exact HKEX Rule 501 spread tick with needsTickSnap false", () => {
    // [200, 500) band tick is HK$0.20 -> 340.20 sits exactly on tick
    const exactBand200 = parseBuyCheckCustomLimit("340.20", {
      isHk: true,
      stopPrice: 320,
      spotPrice: 350,
    });
    expect(exactBand200).toEqual({
      valid: true,
      price: 340.2,
      snappedPrice: 340.2,
      needsTickSnap: false,
      error: null,
    });

    // [20, 100) band tick is HK$0.05 -> 58.35 sits exactly on tick
    const exactBand20 = parseBuyCheckCustomLimit("58.35", {
      isHk: true,
      stopPrice: 52,
      spotPrice: 60,
    });
    expect(exactBand20).toEqual({
      valid: true,
      price: 58.35,
      snappedPrice: 58.35,
      needsTickSnap: false,
      error: null,
    });
  });

  it("flags off-tick HKEX prices with needsTickSnap true and snaps down to official Rule 501 spread tick", () => {
    // 0700.HK: [200, 500) band tick HK$0.20 -> 340.13 snaps down to 340.00
    const offTickTencent = parseBuyCheckCustomLimit("340.13", {
      isHk: true,
      stopPrice: 320,
      spotPrice: 350,
    });
    expect(offTickTencent).toEqual({
      valid: true,
      price: 340.13,
      snappedPrice: 340,
      needsTickSnap: true,
      error: null,
    });

    // [10, 20) band tick HK$0.02 -> 12.03 snaps down to 12.02
    const offTickMid = parseBuyCheckCustomLimit("12.03", {
      isHk: true,
      stopPrice: 10,
      spotPrice: 13,
    });
    expect(offTickMid).toEqual({
      valid: true,
      price: 12.03,
      snappedPrice: 12.02,
      needsTickSnap: true,
      error: null,
    });
  });

  it("rejects prices equal to or below stopPrice with clear stop-loss validation error", () => {
    const equalStop = parseBuyCheckCustomLimit("130.00", {
      isHk: false,
      stopPrice: 130,
      spotPrice: 150,
    });
    expect(equalStop).toEqual({
      valid: false,
      price: null,
      snappedPrice: null,
      needsTickSnap: false,
      error: "Limit must stay above stop loss.",
    });

    const belowStop = parseBuyCheckCustomLimit("315.40", {
      isHk: true,
      stopPrice: 320,
      spotPrice: 341,
    });
    expect(belowStop).toEqual({
      valid: false,
      price: null,
      snappedPrice: null,
      needsTickSnap: false,
      error: "Limit must stay above stop loss.",
    });
  });

  it("rejects empty, whitespace-only, non-numeric, NaN, and Infinity inputs", () => {
    for (const bad of ["", "   ", ",", "abc", "NaN", "Infinity", "12.34.56"]) {
      expect(
        parseBuyCheckCustomLimit(bad, {
          isHk: false,
          stopPrice: 130,
          spotPrice: 150,
        }),
      ).toEqual({
        valid: false,
        price: null,
        snappedPrice: null,
        needsTickSnap: false,
        error: "Enter a valid positive limit price.",
      });
    }
  });

  it("rejects zero/negative inputs and safely handles null stopPrice plus tight HKEX stop boundaries", () => {
    for (const nonPositive of ["0", "0.00", "-1", "-340.20"]) {
      expect(
        parseBuyCheckCustomLimit(nonPositive, {
          isHk: true,
          stopPrice: null,
          spotPrice: 341,
        }),
      ).toEqual({
        valid: false,
        price: null,
        snappedPrice: null,
        needsTickSnap: false,
        error: "Enter a valid positive limit price.",
      });
    }

    const noStop = parseBuyCheckCustomLimit("340.13", {
      isHk: true,
      stopPrice: null,
      spotPrice: 341,
    });
    expect(noStop).toEqual({
      valid: true,
      price: 340.13,
      snappedPrice: 340,
      needsTickSnap: true,
      error: null,
    });

    // Just above stop (320.13 > 320): downward snap would hit stop 320.00 -> stays safely above stop at 320.20
    const tightStopHk = parseBuyCheckCustomLimit("320.13", {
      isHk: true,
      stopPrice: 320,
      spotPrice: 341,
    });
    expect(tightStopHk).toEqual({
      valid: true,
      price: 320.13,
      snappedPrice: 320.2,
      needsTickSnap: true,
      error: null,
    });
  });
});

// ── 2. BuyRealityCheckModal Custom Pullback Limit Component Tests (11 tests) ─

describe("BuyRealityCheckModal Custom Pullback Limit & HKEX Rule 501 Tick-Snap", () => {
  it("renders Custom brushed-gold pill inside buy-check-limit-presets, initializes draft to 2 decimals, shows print:hidden custom row, and fires playDeskSound('tick')", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );

    const presetsBar = screen.getByTestId("buy-check-limit-presets");
    const customBtn = within(presetsBar).getByTestId(
      "buy-check-limit-preset-custom",
    );

    expect(customBtn).toHaveTextContent("Custom");
    expect(customBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByTestId("buy-check-custom-limit-row"),
    ).not.toBeInTheDocument();

    fireEvent.click(customBtn);

    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(customBtn).toHaveAttribute("aria-pressed", "true");
    for (const cls of [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ]) {
      expect(customBtn.className).toContain(cls);
    }

    const customRow = screen.getByTestId("buy-check-custom-limit-row");
    expect(customRow).toHaveClass("print:hidden");
    expect(customRow).toHaveClass("flex");
    expect(customRow).toHaveClass("flex-wrap");
    expect(customRow).toHaveClass("items-center");
    expect(customRow).toHaveClass("gap-2");
    expect(
      within(customRow).getByTestId("buy-check-custom-limit-currency"),
    ).toHaveTextContent("$");

    const input = screen.getByTestId("buy-check-custom-limit-input");
    expect(input).toHaveValue("139.31");
    expect(input).toHaveAttribute("aria-label", "Custom limit price");
    expect(input).toHaveAttribute("inputmode", "decimal");
    expect(input.className).toContain("bg-white");
    expect(input.className).toContain("dark:bg-[#0f172a]");
  });

  it("entering a lower US custom limit improves buy-check-pullback-rr live and recomputes book impact & fees without showing HKEX snap chip", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 40, avgCost: 100 });
    upsertPortfolioHolding({ ticker: "JPM", shares: 50, avgCost: 200 });
    setPortfolioIdleCash({ idleCashUsd: 5_000 });

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );

    // Baseline Recommended $139.31 -> R:R = 4.2:1, 35 sh ($4,875.85 ticket)
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "4.2:1",
    );
    expect(screen.getByTestId("buy-check-impact-ticket")).toHaveTextContent(
      "$4,875.85 ticket",
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    const input = screen.getByTestId("buy-check-custom-limit-input");

    // Enter $135.00 -> R:R = (178 - 135) / (135 - 130) = 43 / 5 = 8.6:1
    // $5,000 budget @ $135.00 -> floor(5000 / 135) = 37 sh = $4,995 deployed
    fireEvent.change(input, { target: { value: "135.00" } });

    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "$135.00",
    );
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "8.6:1",
    );
    expect(screen.getByTestId("buy-check-impact-ticket")).toHaveTextContent(
      "$4,995 ticket",
    );
    expect(screen.getByTestId("buy-check-fee-reality")).toHaveTextContent(
      "37 sh",
    );
    expect(
      screen.queryByTestId("buy-check-custom-snap-tick-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("buy-check-custom-limit-error"),
    ).not.toBeInTheDocument();
  });

  it("entering an off-tick HKEX custom limit (0700.HK 340.13) surfaces buy-check-custom-snap-tick-btn and snaps cleanly to Official Rule 501 tick HK$340.00 with tick audio", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    expect(
      screen.getByTestId("buy-check-custom-limit-currency"),
    ).toHaveTextContent("HK$");

    const input = screen.getByTestId("buy-check-custom-limit-input");
    // Initial 336.00 sits on valid HK$0.20 tick -> snap chip hidden
    expect(input).toHaveValue("336.00");
    expect(
      screen.queryByTestId("buy-check-custom-snap-tick-btn"),
    ).not.toBeInTheDocument();

    // Type off-tick HK$340.13 -> snap chip appears offering HK$340.00 (Rule 501 [200,500) tick HK$0.20)
    playSpy.mockClear();
    fireEvent.change(input, { target: { value: "340.13" } });

    const snapBtn = screen.getByTestId("buy-check-custom-snap-tick-btn");
    expect(snapBtn).toHaveTextContent("Snap HK$340.00");

    fireEvent.click(snapBtn);

    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(input).toHaveValue("340.00");
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "HK$340.00",
    );
    // R:R @ 340.00: (390 - 340) / (340 - 320) = 50 / 20 = 2.5:1
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "2.5:1",
    );
    // Valid tick -> snap button disappears cleanly
    expect(
      screen.queryByTestId("buy-check-custom-snap-tick-btn"),
    ).not.toBeInTheDocument();
  });

  it("shows buy-check-custom-limit-error (role=alert) for price <= stopPrice or blank/invalid input and falls back safely to recommended limit without breaking R:R", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    const input = screen.getByTestId("buy-check-custom-limit-input");

    // Equal to stop ($130) -> alert shown, falls back safely to recommended $139.31 / 4.2:1
    fireEvent.change(input, { target: { value: "130" } });
    const stopErr = screen.getByTestId("buy-check-custom-limit-error");
    expect(stopErr).toHaveAttribute("role", "alert");
    expect(stopErr).toHaveTextContent("Limit must stay above stop loss.");
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "$139.31",
    );
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "4.2:1",
    );

    // Blank / invalid -> positive price error shown, still falls back safely
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getByTestId("buy-check-custom-limit-error")).toHaveTextContent(
      "Enter a valid positive limit price.",
    );
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "$139.31",
    );
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "4.2:1",
    );
  });

  it("Arm Pullback Limit (buy-check-arm-trap-btn) arms level-alerts-store at the custom limit price with Custom limit label", () => {
    const upsertSpy = vi.spyOn(levelAlertsStore, "upsertSingleLevelAlert");

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "134.50" },
    });

    const armBtn = screen.getByTestId("buy-check-arm-trap-btn");
    fireEvent.click(armBtn);

    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Pullback (Custom limit)",
        price: 134.5,
        direction: "below",
      }),
    );
    expect(armBtn).toHaveAttribute("data-armed", "true");

    const stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)!,
    ) as Array<{ kind: string; price: number; label: string }>;
    expect(stored).toHaveLength(3);
    expect(stored.find((rule) => rule.kind === "entry")).toMatchObject({
      price: 134.5,
      label: "Pullback (Custom limit)",
    });
  });

  it("Save Verdict to Note persists the custom limit price and custom R:R into ticker-notes-store", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    // Verdict is GO, but switching to Custom limit ($135.00 -> R:R 6.0:1) writes pullback limit $135.00
    expect(screen.getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "GO",
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "135.00" },
    });

    fireEvent.click(screen.getByTestId("buy-check-save-note-btn"));

    const saved = getTickerNote("NVDA");
    expect(saved?.note).toBe(
      "[Buy Check · GO] NVDA pullback limit $135.00 · Stop $130.00 · R:R 6.0:1",
    );
  });

  it("Copy Verdict (.md) emits the custom limit price, Custom limit basis, and recomputed custom R:R", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "330.00" },
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("buy-check-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = copySpy.mock.calls[0][0];
    // R:R @ 330.00 = (390 - 330) / (330 - 320) = 60 / 10 = 6.0:1
    expect(md).toContain("Pullback Limit HK$330.00 (Custom limit)");
    expect(md).toContain("Pullback 6.0:1");
  });

  it("Log Plan persists custom limit entry price, recomputed share sizing, custom R:R, and Custom limit note", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "135.00" },
    });

    fireEvent.click(screen.getByTestId("buy-check-log-plan-btn"));

    const entries = readTradeJournal();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      ticker: "NVDA",
      entryPrice: 135,
      stopPrice: 130,
      targetPrice: 178,
      plannedRr: 8.6,
      shares: 37,
      notional: 4995,
      status: "planned",
    });
    expect(entries[0].note).toContain("Custom limit @ $135.00");
  });

  it("Hide $ masks personal capital and fees cleanly without breaking custom limit input or live custom R:R", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350 });
    setPortfolioIdleCash({ idleCashHkd: 40_000 });

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-privacy-btn"));
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "330.00" },
    });

    // Public custom limit price and live custom R:R remain 100% functional
    expect(screen.getByTestId("buy-check-custom-limit-input")).toHaveValue(
      "330.00",
    );
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "HK$330.00",
    );
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "6.0:1",
    );

    // Personal capital figures stay masked to ••••
    expect(screen.getByTestId("buy-check-budget-input")).toHaveValue("••••");
    expect(screen.getByTestId("buy-check-impact-ticket")).toHaveTextContent(
      "· •••• ticket",
    );
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Covered (••••)",
    );
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent("••••");

    await act(async () => {
      fireEvent.click(screen.getByTestId("buy-check-copy-btn"));
      await Promise.resolve();
    });
    const maskedMd = copySpy.mock.calls[0][0];
    expect(maskedMd).toContain("Pullback Limit HK$330.00 (Custom limit)");
    expect(maskedMd).toContain("Pullback 6.0:1");
    expect(maskedMd).toContain("[Hidden]");
    expect(maskedMd).not.toContain("HK$33,000");
    expect(maskedMd).not.toContain("HK$40,000");
  });

  it("hides buy-check-custom-limit-row when switching back to Recommended and resets draft cleanly on ticker change or modal reopen", () => {
    const { rerender } = render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "135.00" },
    });
    expect(screen.getByTestId("buy-check-custom-limit-row")).toBeInTheDocument();

    // Switching back to Recommended hides custom row and restores Recommended limit
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-recommended"));
    expect(
      screen.queryByTestId("buy-check-custom-limit-row"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("buy-check-limit-preset-custom"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "$139.31",
    );

    // Re-enter custom, then switch ticker -> resets preset to Recommended & clears draft
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "135.00" },
    });
    rerender(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
      />,
    );
    expect(
      screen.queryByTestId("buy-check-custom-limit-row"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("buy-check-limit-preset-recommended"),
    ).toHaveAttribute("aria-pressed", "true");

    // Re-enter custom on 0700.HK, close and reopen -> resets cleanly
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "330.00" },
    });
    rerender(
      <BuyRealityCheckModal
        open={false}
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
      />,
    );
    rerender(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
      />,
    );
    expect(
      screen.queryByTestId("buy-check-custom-limit-row"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("buy-check-limit-preset-recommended"),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("enforces static source + live DOM zero .al-glass, zero backdrop-blur, and mobile-safe min-w-0 max-w-full layout across custom limit controls", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/BuyRealityCheckModal.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    const strippedSource = stripCommentsForCssGuard(source);

    expect(strippedSource).not.toMatch(/\bal-glass\b/);
    expect(strippedSource).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]]+)?\b/);

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "340.13" },
    });

    const modal = screen.getByTestId("buy-reality-check-modal");
    const customRow = screen.getByTestId("buy-check-custom-limit-row");
    const customBtn = screen.getByTestId("buy-check-limit-preset-custom");
    const snapBtn = screen.getByTestId("buy-check-custom-snap-tick-btn");

    expect(customRow.className).toContain("min-w-0");
    expect(customRow.className).toContain("max-w-full");
    expect(customBtn.className).toContain("min-w-0");
    expect(customBtn.className).toContain("max-w-full");
    expect(snapBtn.className).toContain("min-w-0");
    expect(snapBtn.className).toContain("max-w-full");

    expect(modal.querySelector(".al-glass")).toBeNull();
    expect(modal.className).not.toContain("al-glass");
    expect(modal.innerHTML).not.toContain("al-glass");
    expect(modal.className).not.toContain("backdrop-blur");
    expect(modal.innerHTML).not.toContain("backdrop-blur");
  });
});
