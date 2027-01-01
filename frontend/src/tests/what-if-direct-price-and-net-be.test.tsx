/**
 * 125th Vitest Suite — Cycle 160 Track 160B:
 * WhatIfPriceSimulator Direct Exact Price Input + Conditional Net BE Jump Preset.
 *
 * Covers:
 * - 7 pure unit tests for `parseWhatIfDirectPrice` (US decimals, currency/comma/whitespace
 *   stripping, lower/upper clamping, HKEX Rule 501 nearest tick snapping, and invalid inputs).
 * - 11 component tests for `what-if-direct-price-input` (Enter commit, blur commit, Escape
 *   cancellation with modal-safe `stopPropagation`, invalid draft clearing, clamping, HKEX
 *   Rule 501 snap) and `what-if-preset-net_be` (conditional fee visibility, US & HKEX Rule 501
 *   "up" tick jump with brushed-gold active state & `"tick"` audio, SHORT support, `Hide $`
 *   privacy composition, `Reset` composition, `print:hidden`, and zero `.al-glass` /
 *   zero `backdrop-blur`).
 */

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  parseWhatIfDirectPrice,
  WhatIfPriceSimulator,
} from "@/components/WhatIfPriceSimulator";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure Unit Tests for parseWhatIfDirectPrice (7 tests) ──────────────────

describe("parseWhatIfDirectPrice pure parser & clamper", () => {
  it("parses US decimal strings and rounds cleanly to 2 decimal places", () => {
    const opts = { minPrice: 178.6, maxPrice: 232.5, isHk: false };

    expect(parseWhatIfDirectPrice("218.4", opts)).toBe(218.4);
    expect(parseWhatIfDirectPrice("218.456", opts)).toBe(218.46);
    expect(parseWhatIfDirectPrice("218.454", opts)).toBe(218.45);
    expect(parseWhatIfDirectPrice("205", opts)).toBe(205);
    expect(parseWhatIfDirectPrice("1.005", { minPrice: 0.5, maxPrice: 5, isHk: false })).toBe(
      1.01,
    );
  });

  it("strips optional HK$, US$, $ currency symbols, commas, and whitespace", () => {
    const usOpts = { minPrice: 100, maxPrice: 2_500, isHk: false };
    const hkOpts = { minPrice: 400, maxPrice: 1_500, isHk: true };

    expect(parseWhatIfDirectPrice("$218.40", usOpts)).toBe(218.4);
    expect(parseWhatIfDirectPrice("  US$ 1,234.567  ", usOpts)).toBe(1234.57);
    expect(parseWhatIfDirectPrice("us$215.25", usOpts)).toBe(215.25);
    expect(parseWhatIfDirectPrice("HK$ 545.50", hkOpts)).toBe(545.5);
    expect(parseWhatIfDirectPrice("  hk$ 1,005.20 ", hkOpts)).toBe(1005);
  });

  it("clamps inputs strictly below minPrice up to minPrice (US and HKEX)", () => {
    expect(
      parseWhatIfDirectPrice("50", { minPrice: 178.6, maxPrice: 232.5, isHk: false }),
    ).toBe(178.6);
    expect(
      parseWhatIfDirectPrice("$0.50", { minPrice: 178.6, maxPrice: 232.5, isHk: false }),
    ).toBe(178.6);

    // HKEX clamping: 465.30 snaps nearest on HK$0.20 grid to 465.40 (strictly inside bounds)
    const hkClamped = parseWhatIfDirectPrice("100", {
      minPrice: 465.3,
      maxPrice: 601.25,
      isHk: true,
    });
    expect(hkClamped).toBe(465.4);
    expect(hkClamped).toBeGreaterThanOrEqual(465.3);
    expect(hkClamped).toBeLessThanOrEqual(601.25);

    // Re-clamps back inside [minPrice, maxPrice] if nearest tick would drop below minPrice
    const hkStrictMin = parseWhatIfDirectPrice("100", {
      minPrice: 465.25,
      maxPrice: 601.25,
      isHk: true,
    });
    expect(hkStrictMin).toBe(465.25);
  });

  it("clamps inputs strictly above maxPrice down to maxPrice (US and HKEX)", () => {
    expect(
      parseWhatIfDirectPrice("999.99", { minPrice: 178.6, maxPrice: 232.5, isHk: false }),
    ).toBe(232.5);
    expect(
      parseWhatIfDirectPrice("US$ 5,000", { minPrice: 178.6, maxPrice: 232.5, isHk: false }),
    ).toBe(232.5);

    // HKEX: 601.25 nearest tick (601.50) would exceed maxPrice -> re-clamps strictly to 601.25
    const hkStrictMax = parseWhatIfDirectPrice("999", {
      minPrice: 465.3,
      maxPrice: 601.25,
      isHk: true,
    });
    expect(hkStrictMax).toBe(601.25);

    // HKEX with valid tick at maxPrice (600.00) stays exact
    const hkTickMax = parseWhatIfDirectPrice("900", {
      minPrice: 465,
      maxPrice: 600,
      isHk: true,
    });
    expect(hkTickMax).toBe(600);
    expect(isValidHkexTick(hkTickMax!)).toBe(true);
  });

  it("snaps HKEX (isHk: true) prices cleanly via official HKEX Rule 501 nearest spread ticks", () => {
    // HK$20-100 band (HK$0.05 tick)
    const band50 = parseWhatIfDirectPrice("HK$ 88.13", {
      minPrice: 50,
      maxPrice: 120,
      isHk: true,
    });
    expect(band50).toBe(88.15);
    expect(isValidHkexTick(band50!)).toBe(true);

    // HK$100-200 band (HK$0.10 tick)
    const band150 = parseWhatIfDirectPrice("142.34", {
      minPrice: 100,
      maxPrice: 200,
      isHk: true,
    });
    expect(band150).toBe(142.3);
    expect(isValidHkexTick(band150!)).toBe(true);

    // HK$200-500 band (HK$0.20 tick)
    const band400 = parseWhatIfDirectPrice("HK$470.25", {
      minPrice: 400,
      maxPrice: 600,
      isHk: true,
    });
    expect(band400).toBe(470.2);
    expect(isValidHkexTick(band400!)).toBe(true);

    // HK$500-1000 band (HK$0.50 tick)
    const band545 = parseWhatIfDirectPrice("HK$ 545.30", {
      minPrice: 465.3,
      maxPrice: 601.25,
      isHk: true,
    });
    expect(band545).toBe(545.5);
    expect(isValidHkexTick(band545!)).toBe(true);
  });

  it("returns null for blank, whitespace, currency-only, non-numeric, NaN, and malformed strings", () => {
    const opts = { minPrice: 178.6, maxPrice: 232.5, isHk: false };

    for (const invalid of [
      "",
      "   ",
      "$",
      "HK$",
      "US$",
      "abc",
      "210abc",
      "NaN",
      "Infinity",
      "-Infinity",
      "210.5.3",
      "0x10",
    ]) {
      expect(parseWhatIfDirectPrice(invalid, opts), `expected null for "${invalid}"`).toBeNull();
    }
  });

  it("returns null for zero, negative numbers, and invalid [minPrice, maxPrice] bounds", () => {
    const opts = { minPrice: 178.6, maxPrice: 232.5, isHk: false };

    for (const nonPositive of ["0", "0.00", "$0", "-1", "-200", "-$200", "$-200", "-HK$500"]) {
      expect(
        parseWhatIfDirectPrice(nonPositive, opts),
        `expected null for "${nonPositive}"`,
      ).toBeNull();
    }

    expect(
      parseWhatIfDirectPrice("200", { minPrice: 250, maxPrice: 200, isHk: false }),
    ).toBeNull();
    expect(
      parseWhatIfDirectPrice("200", { minPrice: Number.NaN, maxPrice: 250, isHk: false }),
    ).toBeNull();
    expect(
      parseWhatIfDirectPrice("200", { minPrice: 0, maxPrice: 0, isHk: false }),
    ).toBeNull();
  });
});

// ── 2. Component Tests for Direct Exact Price Input & Net BE Pill (11 tests) ─

describe("WhatIfPriceSimulator direct exact price input & Net BE jump preset", () => {
  it("commits an exact US price on Enter, updates readout & P&L, clears draft, and fires playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const input = within(simulator).getByTestId(
      "what-if-direct-price-input",
    ) as HTMLInputElement;
    const readout = within(simulator).getByTestId("what-if-price-readout");
    const pnl = within(simulator).getByTestId("what-if-pnl");

    // Default +1R = $210.00 (+$250)
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(pnl).toHaveTextContent("+$250");

    // Type "$218.40" and press Enter -> $218.40 (+9.2%), +$460, draft cleared, "tick" played
    fireEvent.change(input, { target: { value: "$218.40" } });
    expect(input.value).toBe("$218.40");

    fireEvent.keyDown(input, { key: "Enter" });

    expect(readout).toHaveTextContent("$218.40 (+9.2%)");
    expect(pnl).toHaveTextContent("+$460");
    expect(input.value).toBe("");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Existing stepper buttons remain intact & functional alongside direct input
    expect(within(simulator).getByTestId("what-if-step-down")).toBeEnabled();
    expect(within(simulator).getByTestId("what-if-step-up")).toBeEnabled();
  });

  it("commits an exact price on blur when non-empty and stays silent when blurred while empty", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const input = within(simulator).getByTestId(
      "what-if-direct-price-input",
    ) as HTMLInputElement;
    const readout = within(simulator).getByTestId("what-if-price-readout");
    const pnl = within(simulator).getByTestId("what-if-pnl");

    // Empty blur -> no-op, zero audio
    fireEvent.blur(input);
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(soundSpy).not.toHaveBeenCalled();

    // Non-empty blur -> commits exact target $224.20 (+12.1%, +$605) & fires "tick"
    fireEvent.change(input, { target: { value: "224.20" } });
    fireEvent.blur(input);

    expect(readout).toHaveTextContent("$224.20 (+12.1%)");
    expect(pnl).toHaveTextContent("+$605");
    expect(input.value).toBe("");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("cancels draft on Escape without changing simulated price or firing audio and stops propagation to parent modals", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const parentKeyDownSpy = vi.fn();

    render(
      <div onKeyDown={parentKeyDownSpy}>
        <WhatIfPriceSimulator
          ticker="NVDA"
          currencyPrefix="$"
          entryPrice={200}
          stopPrice={190}
          shares={25}
          direction="LONG"
          accountSize={25_000}
        />
      </div>,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const input = within(simulator).getByTestId(
      "what-if-direct-price-input",
    ) as HTMLInputElement;
    const readout = within(simulator).getByTestId("what-if-price-readout");

    fireEvent.change(input, { target: { value: "225.50" } });
    expect(input.value).toBe("225.50");

    fireEvent.keyDown(input, { key: "Escape" });

    expect(input.value).toBe("");
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(soundSpy).not.toHaveBeenCalled();
    expect(parentKeyDownSpy).not.toHaveBeenCalled();

    // Subsequent blur after Escape stays silent and leaves price unchanged
    fireEvent.blur(input);
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("silently clears invalid direct price drafts on Enter and blur without changing price or playing sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const input = within(simulator).getByTestId(
      "what-if-direct-price-input",
    ) as HTMLInputElement;
    const readout = within(simulator).getByTestId("what-if-price-readout");

    fireEvent.change(input, { target: { value: "not-a-price" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input.value).toBe("");
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(soundSpy).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "-50" } });
    fireEvent.blur(input);
    expect(input.value).toBe("");
    expect(readout).toHaveTextContent("$210.00 (+5.0%)");
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("clamps out-of-range direct price inputs cleanly to minPrice and maxPrice", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const input = within(simulator).getByTestId("what-if-direct-price-input");
    const readout = within(simulator).getByTestId("what-if-price-readout");

    // Below minPrice ($178.60) -> clamps to $178.60 & disables step-down
    fireEvent.change(input, { target: { value: "100" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(readout).toHaveTextContent("$178.60 (-10.7%)");
    expect(within(simulator).getByTestId("what-if-step-down")).toBeDisabled();
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Above maxPrice ($232.50) -> clamps to $232.50 & disables step-up
    fireEvent.change(input, { target: { value: "$999.99" } });
    fireEvent.blur(input);
    expect(readout).toHaveTextContent("$232.50 (+16.3%)");
    expect(within(simulator).getByTestId("what-if-step-up")).toBeDisabled();
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("snaps HKEX (0700.HK) direct price input cleanly onto official Rule 501 spread ticks", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        shares={100}
        direction="LONG"
        accountSize={250_000}
        boardLotSize={100}
        boardLots={1}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const input = within(simulator).getByTestId("what-if-direct-price-input");
    const readout = within(simulator).getByTestId("what-if-price-readout");
    const pnl = within(simulator).getByTestId("what-if-pnl");

    // HK$500-1000 band (HK$0.50 grid): "HK$ 545.30" snaps nearest to HK$545.50
    fireEvent.change(input, { target: { value: "HK$ 545.30" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(readout).toHaveTextContent("HK$545.50 (+4.9%)");
    expect(pnl).toHaveTextContent("+HK$2,550");
    expect(isValidHkexTick(545.5)).toBe(true);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // HK$200-500 band (HK$0.20 grid): "470.25" snaps nearest to HK$470.20
    fireEvent.change(input, { target: { value: "470.25" } });
    fireEvent.blur(input);
    expect(readout).toHaveTextContent("HK$470.20 (-9.6%)");
    expect(pnl).toHaveTextContent("-HK$4,980");
    expect(isValidHkexTick(470.2)).toBe(true);
  });

  it("hides what-if-preset-net_be when Est. Fees is OFF and reveals it inside the preset strip when toggled ON", () => {
    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const presetGroup = within(simulator).getByRole("group", {
      name: "What-if price scenarios",
    });

    // Hidden by default when includeFees is OFF
    expect(
      within(presetGroup).queryByTestId("what-if-preset-net_be"),
    ).not.toBeInTheDocument();

    // Toggle Est. Fees ON -> Net BE pill mounts cleanly inside preset strip
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    const netBePill = within(presetGroup).getByTestId("what-if-preset-net_be");
    expect(netBePill).toBeInTheDocument();
    expect(netBePill).toHaveTextContent("Net BE");
    expect(netBePill).toHaveAttribute("aria-pressed", "false");
    expect(netBePill).toHaveAttribute("data-active", "false");

    // Toggle Est. Fees OFF -> Net BE pill unmounts cleanly
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    expect(
      within(presetGroup).queryByTestId("what-if-preset-net_be"),
    ).not.toBeInTheDocument();
  });

  it("snaps US equity to exact fee-adjusted break-even on Net BE click with brushed-gold active state and 'tick' audio", () => {
    savePersonalRiskProfile({ preferredBroker: "IBKR" });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    soundSpy.mockClear();

    const netBePill = within(simulator).getByTestId("what-if-preset-net_be");
    fireEvent.click(netBePill);

    // IBKR US 25 sh @ $200: $2.00 round-trip fees -> exact break-even $200.08, Net P&L $0
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$200.08 (0.0%)",
    );
    expect(within(simulator).getByTestId("whatif-net-pnl")).toHaveTextContent("$0");
    expect(netBePill).toHaveAttribute("aria-pressed", "true");
    expect(netBePill).toHaveAttribute("data-active", "true");
    expect(netBePill.className).toContain("border-[var(--al-gold)]");
    expect(netBePill.className).toContain("bg-[#fef9eb]");
    expect(netBePill.className).toContain("text-[#7c5a00]");
    expect(netBePill.className).toContain("dark:bg-[#241d0c]");
    expect(netBePill.className).toContain("dark:text-[#f5d57a]");
  });

  it("snaps HKEX (0700.HK) via Rule 501 'up' tick on Net BE click guaranteeing net P&L >= 0 and supports SHORT break-even", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // 1. HKEX 0700.HK LONG (Futu default): move to +2R first, enable Est. Fees, click Net BE
    const hkView = render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        shares={100}
        direction="LONG"
        accountSize={250_000}
        boardLotSize={100}
        boardLots={1}
      />,
    );

    const hkSim = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(hkSim).getByTestId("what-if-preset-r2"));
    fireEvent.click(within(hkSim).getByTestId("whatif-fee-toggle"));
    soundSpy.mockClear();

    const hkNetBePill = within(hkSim).getByTestId("what-if-preset-net_be");
    fireEvent.click(hkNetBePill);

    // Snaps to HK$521.50 (valid HK$0.50 Rule 501 "up" tick above HK$521.48) -> Net P&L +HK$2.15 >= 0
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(isValidHkexTick(521.5)).toBe(true);
    expect(within(hkSim).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$521.50 (+0.3%)",
    );
    expect(within(hkSim).getByTestId("whatif-net-pnl")).toHaveTextContent("+HK$2.15");
    expect(hkNetBePill).toHaveAttribute("aria-pressed", "true");
    expect(hkNetBePill).toHaveAttribute("data-active", "true");
    hkView.unmount();

    // 2. US SHORT TSLA (Futu default): Net BE snaps below entry to $199.84 (+$0.02 net >= 0)
    render(
      <WhatIfPriceSimulator
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        shares={25}
        direction="SHORT"
        accountSize={25_000}
      />,
    );

    const shortSim = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(shortSim).getByTestId("whatif-fee-toggle"));
    const shortNetBePill = within(shortSim).getByTestId("what-if-preset-net_be");
    fireEvent.click(shortNetBePill);

    expect(within(shortSim).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$199.84 (-0.1%)",
    );
    expect(within(shortSim).getByTestId("whatif-net-pnl")).toHaveTextContent("+$0.02");
    expect(shortNetBePill).toHaveAttribute("aria-pressed", "true");
  });

  it("composes direct price input and Net BE preset cleanly with Hide $ privacy mask and Reset button", () => {
    render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        shares={100}
        direction="LONG"
        accountSize={250_000}
        boardLotSize={100}
        boardLots={1}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    fireEvent.click(within(simulator).getByTestId("what-if-privacy-btn"));

    const input = within(simulator).getByTestId("what-if-direct-price-input");
    const netBePill = within(simulator).getByTestId("what-if-preset-net_be");

    // Direct input works while Hide $ is active: price & R-multiple update, dollar P&L stays masked
    fireEvent.change(input, { target: { value: "560" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$560.00 (+7.7%)",
    );
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("••••");
    expect(within(simulator).getByTestId("whatif-net-pnl")).toHaveTextContent("••••");

    // Net BE jump works under Hide $ while keeping Fee Break-Even & price readout readable
    fireEvent.click(netBePill);
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$521.50 (+0.3%)",
    );
    expect(within(simulator).getByTestId("whatif-breakeven-price")).toHaveTextContent(
      "HK$521.48",
    );
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("••••");
    expect(within(simulator).getByTestId("whatif-net-pnl")).toHaveTextContent("••••");
    expect(netBePill).toHaveAttribute("aria-pressed", "true");

    // Reset button returns cleanly to default +1R (HK$545.00) and deactivates Net BE pill
    const resetBtn = within(simulator).getByTestId("what-if-reset-btn");
    fireEvent.click(resetBtn);
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$545.00 (+4.8%)",
    );
    expect(netBePill).toHaveAttribute("aria-pressed", "false");
    expect(
      within(simulator).queryByTestId("what-if-reset-btn"),
    ).not.toBeInTheDocument();
  });

  it("enforces accessibility, solid Light/Dark editorial styling, print:hidden, mobile-safe classes, and zero .al-glass / zero backdrop-blur", () => {
    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));

    const input = within(simulator).getByTestId("what-if-direct-price-input");
    const netBePill = within(simulator).getByTestId("what-if-preset-net_be");

    // Direct input accessibility, solid Light/Dark surface, print:hidden & mobile overflow guards
    expect(input).toHaveAttribute("aria-label", "Exact simulated target price");
    expect(input).toHaveAttribute("inputmode", "decimal");
    expect(input).toHaveAttribute("placeholder", "Exact price");
    expect(input).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "bg-white",
      "dark:bg-[#0f172a]",
      "border-[var(--al-outline)]",
      "tabular-nums",
      "min-w-0",
      "max-w-full",
    );

    // Net BE pill print:hidden, mobile-safe, zero .al-chip-btn override conflict
    expect(netBePill).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "max-w-full",
      "shrink-0",
      "tabular-nums",
    );
    expect(netBePill.className).not.toContain("al-chip-btn");

    // Zero .al-glass and zero backdrop-blur anywhere in the rendered simulator DOM
    expect(simulator.querySelector(".al-glass")).toBeNull();
    expect(simulator.innerHTML).not.toContain("al-glass");
    expect(simulator.innerHTML).not.toContain("backdrop-blur");
  });
});
