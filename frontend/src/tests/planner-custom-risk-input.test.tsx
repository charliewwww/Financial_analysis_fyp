/**
 * Unit & component tests for Milestone Cycle 170 Track 170B (153rd Vitest Suite):
 * Interactive Custom Risk % Direct Input (`0.25%–3.0%` step `0.25%`) inside `TradeDisciplinePlanner`
 *
 * Covers:
 * - Pure deterministic helper `clampCustomRiskPct` + `CUSTOM_RISK_MIN_PCT` / `CUSTOM_RISK_MAX_PCT`
 * - Accessible numeric input (`planner-custom-risk-input`) inside `Max Risk / Trade` group
 * - Live recalculation of `maxRiskDollars`, shares, capital, `actualMaxLoss`, profit ladder, and localStorage persistence
 * - Out-of-bounds clamping on blur (`5 -> 3.0`, `0.1 -> 0.25`) and invalid/empty draft reversion
 * - Immediate synchronization with preset pills (`0.5%`, `1.0%`, `2.0%`), Earnings Halve Risk, and HKEX recovery chip
 * - HKEX (`0700.HK` 100 sh/lot) live recalculation at `1.5%` and `2.5%`
 * - `Hide $` privacy mode compatibility (editable risk % with zero dollar leak)
 * - `Save as Default` persistence to `PersonalRiskProfile` and `1.5% Moderate` profile compatibility
 * - Static source guard confirming zero `.al-glass` and zero `backdrop-blur` in `TradeDisciplinePlanner.tsx`
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CUSTOM_RISK_MAX_PCT,
  CUSTOM_RISK_MIN_PCT,
  clampCustomRiskPct,
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

const STORAGE_KEY = "marketpulse-trade-sizer";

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
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  vi.mocked(api.fetchMarketCatalysts).mockReset();
  vi.mocked(api.fetchMarketFx).mockReset();
  vi.mocked(api.fetchMarketRegime).mockReset();
  vi.restoreAllMocks();
});

describe("clampCustomRiskPct pure helper", () => {
  it("accepts valid numeric and percentage-suffixed inputs within [0.25, 3.0]", () => {
    expect(CUSTOM_RISK_MIN_PCT).toBe(0.25);
    expect(CUSTOM_RISK_MAX_PCT).toBe(3.0);

    expect(clampCustomRiskPct(0.75)).toBe(0.75);
    expect(clampCustomRiskPct(1.25)).toBe(1.25);
    expect(clampCustomRiskPct(2.5)).toBe(2.5);
    expect(clampCustomRiskPct("1.5%")).toBe(1.5);
    expect(clampCustomRiskPct(" 0.25 % ")).toBe(0.25);
    expect(clampCustomRiskPct("3.0%")).toBe(3);
  });

  it("clamps positive values below min (0.1 -> 0.25) and above max (4.5 -> 3.0)", () => {
    expect(clampCustomRiskPct(0.1)).toBe(0.25);
    expect(clampCustomRiskPct("0.05")).toBe(0.25);
    expect(clampCustomRiskPct(4.5)).toBe(3);
    expect(clampCustomRiskPct("5%")).toBe(3);
    expect(clampCustomRiskPct(100)).toBe(3);
  });

  it("rounds fractional values cleanly to 2 decimal places (1.337 -> 1.34)", () => {
    expect(clampCustomRiskPct(1.337)).toBe(1.34);
    expect(clampCustomRiskPct("0.664")).toBe(0.66);
    expect(clampCustomRiskPct(2.999)).toBe(3);
    expect(clampCustomRiskPct(0.251)).toBe(0.25);
  });

  it("returns null for empty, whitespace, non-numeric, zero, negative, and non-finite inputs", () => {
    expect(clampCustomRiskPct("")).toBeNull();
    expect(clampCustomRiskPct("   ")).toBeNull();
    expect(clampCustomRiskPct("%")).toBeNull();
    expect(clampCustomRiskPct("abc")).toBeNull();
    expect(clampCustomRiskPct(0)).toBeNull();
    expect(clampCustomRiskPct("0")).toBeNull();
    expect(clampCustomRiskPct(-1)).toBeNull();
    expect(clampCustomRiskPct("-0.5%")).toBeNull();
    expect(clampCustomRiskPct(Number.NaN)).toBeNull();
    expect(clampCustomRiskPct(Number.POSITIVE_INFINITY)).toBeNull();
    expect(clampCustomRiskPct(Number.NEGATIVE_INFINITY)).toBeNull();
  });
});

describe("TradeDisciplinePlanner custom risk % direct input", () => {
  it("renders planner-custom-risk-input inside Max Risk / Trade group with initial synced value 1.0 and solid surface classes", () => {
    const { container } = renderPlanner();

    const riskGroup = screen.getByRole("group", {
      name: /max risk per trade/i,
    });
    const input = within(riskGroup).getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;

    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute("type", "number");
    expect(input).toHaveAttribute("inputmode", "decimal");
    expect(input).toHaveAttribute("min", "0.25");
    expect(input).toHaveAttribute("max", "3");
    expect(input).toHaveAttribute("step", "0.25");
    expect(input).toHaveAttribute(
      "aria-label",
      "Custom max risk per trade percent",
    );
    expect(input.value).toBe("1.0");

    // Solid surface + mobile-safe classes, zero glassmorphism
    expect(input.className).toContain("bg-[var(--al-surface-card)]");
    expect(input.className).toContain("border-[var(--al-outline)]");
    expect(input.className).toContain("w-20");
    expect(input.className).toContain("min-w-0");
    expect(input.className).toContain("max-w-full");
    expect(container.querySelector(".al-glass")).toBeNull();

    // Decorative trailing % suffix inside the input wrapper
    const suffix = input.parentElement?.querySelector('span[aria-hidden="true"]');
    expect(suffix).not.toBeNull();
    expect(suffix).toHaveTextContent("%");
  });

  it("recomputes maxRiskDollars, shares, and actualMaxLoss live on 1.25%, plays tick sound, and persists to localStorage", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderPlanner();

    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;

    // $25,000 × 1.25% = $312.50 risk budget ÷ $10/sh = 31 shares ($6,200 = 24.8%), actualMaxLoss = $310 (-1.2%)
    fireEvent.change(input, { target: { value: "1.25" } });

    expect(input.value).toBe("1.25");
    expect(screen.getByTestId("planner-max-risk-readout")).toHaveTextContent(
      "1.25% · $312.50 cap",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "31 shares (24.8%)",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "Capital: $6,200",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -$310 (-1.2%)",
    );
    expect(playSpy).toHaveBeenCalledWith("tick");

    const stored = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "{}",
    ) as { riskPct?: number };
    expect(stored.riskPct).toBe(1.25);
  });

  it("recomputes live on 0.75%, updates profit ladder R-multiples, and persists to localStorage", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderPlanner();

    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;

    // $25,000 × 0.75% = $187.50 risk budget ÷ $10/sh = 18 shares ($3,600 = 14.4%), actualMaxLoss = $180 (-0.7%)
    fireEvent.change(input, { target: { value: "0.75" } });

    expect(input.value).toBe("0.75");
    expect(screen.getByTestId("planner-max-risk-readout")).toHaveTextContent(
      "0.75% · $187.50 cap",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "18 shares (14.4%)",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -$180 (-0.7%)",
    );
    expect(screen.getByTestId("planner-r-ladder-1r")).toHaveTextContent(
      "+$180",
    );
    expect(screen.getByTestId("planner-r-ladder-2r")).toHaveTextContent(
      "+$360",
    );
    expect(playSpy).toHaveBeenCalledWith("tick");

    const stored = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "{}",
    ) as { riskPct?: number };
    expect(stored.riskPct).toBe(0.75);
  });

  it("holds out-of-range high draft while typing 5 and clamps cleanly to 3.0% on blur", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderPlanner();

    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;

    // Typing "5" preserves draft without mutating position sizing until blur
    fireEvent.change(input, { target: { value: "5" } });
    expect(input.value).toBe("5");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "25 shares (20.0%)",
    );
    expect(playSpy).not.toHaveBeenCalled();

    // Blur commits clamped 3.0% -> $750 risk budget ÷ $10/sh = 75 shares ($15,000 = 60.0%)
    fireEvent.blur(input);
    expect(input.value).toBe("3.0");
    expect(screen.getByTestId("planner-max-risk-readout")).toHaveTextContent(
      "3.0% · $750 cap",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "75 shares (60.0%)",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -$750 (-3.0%)",
    );
    expect(playSpy).toHaveBeenCalledWith("tick");

    const stored = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "{}",
    ) as { riskPct?: number };
    expect(stored.riskPct).toBe(3);
  });

  it("holds out-of-range low draft 0.1 while typing and clamps cleanly to 0.25% Event Cap on blur", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderPlanner();

    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;

    fireEvent.change(input, { target: { value: "0.1" } });
    expect(input.value).toBe("0.1");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "25 shares (20.0%)",
    );
    expect(playSpy).not.toHaveBeenCalled();

    // Blur clamps to 0.25% -> $62.50 risk budget ÷ $10/sh = 6 shares, -$60 max loss
    fireEvent.blur(input);
    expect(input.value).toBe("0.25");
    expect(screen.getByTestId("planner-max-risk-readout")).toHaveTextContent(
      "0.25% · $62.50 cap",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "6 shares (4.8%)",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -$60 (-0.2%)",
    );
    const riskGroup = screen.getByRole("group", {
      name: /max risk per trade/i,
    });
    expect(
      within(riskGroup).getByRole("button", { name: /0\.25%.*event cap/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(playSpy).toHaveBeenCalledWith("tick");

    const stored = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "{}",
    ) as { riskPct?: number };
    expect(stored.riskPct).toBe(0.25);
  });

  it("reverts empty, zero, and negative drafts back to the active valid risk % on blur without corrupting sizing", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderPlanner();

    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;

    for (const invalidDraft of ["", "0", "-1"]) {
      fireEvent.change(input, { target: { value: invalidDraft } });
      fireEvent.blur(input);
      expect(input.value).toBe("1.0");
      expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
        "25 shares (20.0%)",
      );
    }

    expect(playSpy).not.toHaveBeenCalled();
  });

  it("syncs planner-custom-risk-input immediately when clicking 0.5%, 2.0%, and 1.0% preset pills", () => {
    renderPlanner();

    const riskGroup = screen.getByRole("group", {
      name: /max risk per trade/i,
    });
    const input = within(riskGroup).getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;

    // Leave an uncommitted draft in the input, then click a preset pill
    fireEvent.change(input, { target: { value: "5" } });
    expect(input.value).toBe("5");

    fireEvent.click(within(riskGroup).getByRole("button", { name: /0\.5%/i }));
    expect(input.value).toBe("0.5");

    fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));
    expect(input.value).toBe("2.0");

    fireEvent.click(within(riskGroup).getByRole("button", { name: /1\.0%/i }));
    expect(input.value).toBe("1.0");
  });

  it("syncs planner-custom-risk-input immediately when clicking Earnings Halve Risk down to the 0.25% floor", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-26",
          days_to_earnings: 6,
          is_earnings_estimate: false,
          eps_estimate_avg: 1.05,
          eps_estimate_low: 1.0,
          eps_estimate_high: 1.1,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });

    renderPlanner();

    const halveBtn = await screen.findByTestId("planner-halve-risk-btn");
    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;

    // Start from custom 1.5% -> Halve Risk -> 0.75% -> 0.38% -> 0.25% floor
    fireEvent.change(input, { target: { value: "1.5" } });
    expect(input.value).toBe("1.5");

    fireEvent.click(halveBtn);
    expect(input.value).toBe("0.75");

    fireEvent.click(halveBtn);
    expect(input.value).toBe("0.38");

    fireEvent.click(halveBtn);
    expect(input.value).toBe("0.25");
    expect(halveBtn).toBeDisabled();
  });

  it("recalculates HKEX 0700.HK (100 sh/lot) board lots live when raising custom risk from 1.0% to 1.5% and 2.5%", () => {
    // 0700.HK near-miss on HK$250k: 1-lot risk = 100 sh × HK$25.43 = HK$2,543
    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520.43,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;
    expect(input.value).toBe("1.0");
    expect(
      screen.getByTestId("trade-planner-hkex-min-lot-warning"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "0 sh (0 lots) · 0.0%",
    );

    // Raise custom risk to 1.5%: budget HK$3,750 >= HK$2,543 -> 100 sh (1 lot), clears warning
    fireEvent.change(input, { target: { value: "1.5" } });
    expect(
      screen.queryByTestId("trade-planner-hkex-min-lot-warning"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("planner-max-risk-readout")).toHaveTextContent(
      "1.5% · HK$3,750 cap",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "100 sh (1 lot) · 20.8%",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -HK$2,543 (-1.0%)",
    );

    // Raise custom risk to 2.5%: budget HK$6,250 >= 2 × HK$2,543 (HK$5,086) -> 200 sh (2 lots)
    fireEvent.change(input, { target: { value: "2.5" } });
    expect(screen.getByTestId("planner-max-risk-readout")).toHaveTextContent(
      "2.5% · HK$6,250 cap",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "200 sh (2 lots) · 41.6%",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -HK$5,086 (-2.0%)",
    );
  });

  it("syncs planner-custom-risk-input immediately when clicking HKEX 1-click recovery chip hkex-recover-risk2", () => {
    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520.43,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "0.1" } });
    expect(input.value).toBe("0.1");

    fireEvent.click(screen.getByTestId("hkex-recover-risk2"));
    expect(input.value).toBe("2.0");
    expect(
      screen.queryByTestId("trade-planner-hkex-min-lot-warning"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "100 sh (1 lot)",
    );
  });

  it("keeps planner-custom-risk-input visible and editable under Hide $ privacy mode while masking maxRiskDollars with zero dollar leak", () => {
    renderPlanner();

    fireEvent.click(screen.getByTestId("planner-privacy-toggle-btn"));

    // Account size input is masked, but custom risk % input remains usable (zero dollar leak)
    expect(
      screen.getByTestId("planner-custom-account-masked"),
    ).toHaveTextContent("••••");
    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;
    expect(input).toBeVisible();
    expect(input.value).toBe("1.0");

    fireEvent.change(input, { target: { value: "1.25" } });
    expect(input.value).toBe("1.25");

    const readout = screen.getByTestId("planner-max-risk-readout");
    expect(readout).toHaveTextContent("1.25% · •••• cap");
    expect(readout.textContent).not.toContain("$312.50");

    const entryRow = screen.getByTestId("order-leg-entry");
    expect(entryRow).toHaveTextContent("31 shares (24.8%)");
    expect(entryRow).toHaveTextContent("Capital: ••••");
    expect(entryRow.textContent).not.toContain("$6,200");

    const stopRow = screen.getByTestId("order-leg-stop");
    expect(stopRow).toHaveTextContent("Max Loss: •••• (-1.2%)");
    expect(stopRow.textContent).not.toContain("$310");
  });

  it("enables Save as Default when custom risk 1.25% differs from saved profile and persists 1.25% to PersonalRiskProfile", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.0,
      preferredBroker: "IBKR",
    });

    const firstMount = renderPlanner();

    expect(
      screen.queryByTestId("planner-save-default-btn"),
    ).not.toBeInTheDocument();

    const input = screen.getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "1.25" } });

    const saveBtn = screen.getByTestId("planner-save-default-btn");
    expect(saveBtn).toHaveTextContent("Save as Default");

    fireEvent.click(saveBtn);
    expect(playSpy).toHaveBeenCalledWith("complete");
    expect(saveBtn).toHaveTextContent("✓ Saved Default");
    expect(readPersonalRiskProfile()).toMatchObject({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.25,
      preferredBroker: "IBKR",
      customized: true,
    });

    // Fresh mount hydrates 1.25% directly from saved PersonalRiskProfile
    firstMount.unmount();
    renderPlanner();
    expect(
      (
        screen.getByTestId(
          "planner-custom-risk-input",
        ) as HTMLInputElement
      ).value,
    ).toBe("1.25");
    expect(screen.getByTestId("planner-profile-synced-pill")).toHaveTextContent(
      "Profile Default · IBKR",
    );
  });

  it("hydrates saved 1.5% Moderate profile risk into planner-custom-risk-input and preserves the 1.5% Moderate pill", () => {
    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.5,
      preferredBroker: "Futu / Moomoo",
    });

    renderPlanner();

    const riskGroup = screen.getByRole("group", {
      name: /max risk per trade/i,
    });
    const input = within(riskGroup).getByTestId(
      "planner-custom-risk-input",
    ) as HTMLInputElement;
    expect(input.value).toBe("1.5");
    expect(
      within(riskGroup).getByRole("button", { name: /1\.5%.*moderate/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("planner-profile-synced-pill")).toHaveTextContent(
      "Profile Default · Futu / Moomoo",
    );

    // Changing to 1.75% locally labels the active custom pill as Custom and surfaces Save as Default
    fireEvent.change(input, { target: { value: "1.75" } });
    expect(
      within(riskGroup).getByRole("button", { name: /1\.75%.*custom/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("planner-save-default-btn")).toHaveTextContent(
      "Save as Default",
    );
  });
});

describe("TradeDisciplinePlanner static craft guard", () => {
  it("contains zero .al-glass, zero backdrop-blur, and exports clampCustomRiskPct with custom risk input testid", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/TradeDisciplinePlanner.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toMatch(/al-glass/);
    expect(source).not.toMatch(/backdrop-blur/);
    expect(source).toContain("export const CUSTOM_RISK_MIN_PCT = 0.25;");
    expect(source).toContain("export const CUSTOM_RISK_MAX_PCT = 3.0;");
    expect(source).toContain("export function clampCustomRiskPct(");
    expect(source).toContain('data-testid="planner-custom-risk-input"');
  });
});
