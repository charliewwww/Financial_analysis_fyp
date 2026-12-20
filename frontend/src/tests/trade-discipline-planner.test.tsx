/**
 * Unit tests for Track 15C:
 * Sleep-Well Set-and-Forget Trade Plan, Position Sizer & Anti-FOMO Guardrail
 *
 * Covers:
 * - Exact USD position-sizing math ($25,000 × 1% = $250 max loss ÷ risk/share -> shares & R:R)
 * - HKEX (0700.HK) currency formatting (HK$) and HK presets (HK$100k / HK$250k / HK$500k / HK$1M)
 * - Dynamic updates when switching Risk % (0.5% -> 2.0%) and Entry Anchor (Spot -> 20d SMA)
 * - Anti-FOMO RSI stretch guardrail flagging rsi14 = 74.5 ("Overbought FOMO risk")
 * - Copy Broker Order Plan plaintext clipboard export + 2s "Copied plan" confirmation
 * - Safety guards: spot=null returns null, entry <= stop warning with 0 shares (zero NaN/Infinity),
 *   100% cash allocation cap, BEARISH defensive labeling, localStorage persistence, collapse/expand
 */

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
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";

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
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("TradeDisciplinePlanner", () => {
  it("computes exact USD position-sizing math ($25,000 × 1% risk = $250 max loss) and 4/4 Ready to Stage verdict", () => {
    renderPlanner();

    const card = screen.getByTestId("trade-discipline-planner");
    expect(card).toBeInTheDocument();
    expect(
      screen.getByText("Sleep-Well Trade Plan & Position Sizer"),
    ).toBeInTheDocument();

    // Summary verdict: 4/4 guardrails pass
    const verdict = screen.getByTestId("trade-planner-verdict");
    expect(verdict).toHaveTextContent("4/4 Ready to Stage");
    expect(verdict).toHaveAttribute("data-verdict-status", "pass");

    // Spot = $200.00, stop = min(192, 190) = $190.00 -> risk/share = $10.00
    // $25,000 * 1.0% = $250 -> 25 shares, $5,000 cost (20.0%)
    const entryRow = screen.getByTestId("order-leg-entry");
    expect(entryRow).toHaveTextContent("$200.00");
    expect(entryRow).toHaveTextContent("25 shares (20.0%)");
    expect(entryRow).toHaveTextContent("Capital: $5,000");
    expect(entryRow).toHaveTextContent("Selected anchor (Spot)");

    // Hard stop: $190.00 (-5.0%), Max Loss: -$250 (-1.0%)
    const stopRow = screen.getByTestId("order-leg-stop");
    expect(stopRow).toHaveTextContent("$190.00");
    expect(stopRow).toHaveTextContent("(-5.0%)");
    expect(stopRow).toHaveTextContent("100% exit");
    expect(stopRow).toHaveTextContent("Max Loss: -$250 (-1.0%)");

    // Target 1 (Base): $220.00 (+10.0%) -> +$500 (2.0:1 R)
    const target1Row = screen.getByTestId("order-leg-target1");
    expect(target1Row).toHaveTextContent("$220.00");
    expect(target1Row).toHaveTextContent("(+10.0%)");
    expect(target1Row).toHaveTextContent("Trim 50% / Move stop to BE");
    expect(target1Row).toHaveTextContent("+$500 (2.0:1 R)");

    // Target 2 (Bull): round(220 * 1.075, 2) = $236.50 (+18.3%) -> 25 * 36.50 = +$912.50 (3.6:1 R)
    const target2Row = screen.getByTestId("order-leg-target2");
    expect(target2Row).toHaveTextContent("$236.50");
    expect(target2Row).toHaveTextContent("Exit remaining 50%");
    expect(target2Row).toHaveTextContent("+$912.50 (3.6:1 R)");

    // Guardrail checks all pass
    expect(screen.getByTestId("guardrail-evidence")).toHaveAttribute("data-status", "pass");
    expect(screen.getByTestId("guardrail-rr")).toHaveAttribute("data-status", "pass");
    expect(screen.getByTestId("guardrail-rsi")).toHaveAttribute("data-status", "pass");
    expect(screen.getByTestId("guardrail-direction")).toHaveAttribute("data-status", "pass");
  });

  it("formats HKEX (0700.HK) with HK$ currency and HK presets (HK$100k, HK$250k, HK$500k, HK$1M)", () => {
    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58.0,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    const presetGroup = screen.getByRole("group", { name: /account size presets/i });
    expect(within(presetGroup).getByRole("button", { name: "HK$100k" })).toBeInTheDocument();
    expect(within(presetGroup).getByRole("button", { name: "HK$250k" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(presetGroup).getByRole("button", { name: "HK$500k" })).toBeInTheDocument();
    expect(within(presetGroup).getByRole("button", { name: "HK$1M" })).toBeInTheDocument();

    // Default HK$250,000 × 1% = HK$2,500 ÷ (520 - 495 = HK$25) = 100 shares
    const entryRow = screen.getByTestId("order-leg-entry");
    expect(entryRow).toHaveTextContent("HK$520.00");
    expect(entryRow).toHaveTextContent("100 shares (20.8%)");
    expect(entryRow).toHaveTextContent("Capital: HK$52,000");

    const stopRow = screen.getByTestId("order-leg-stop");
    expect(stopRow).toHaveTextContent("HK$495.00");
    expect(stopRow).toHaveTextContent("Max Loss: -HK$2,500 (-1.0%)");

    const target1Row = screen.getByTestId("order-leg-target1");
    expect(target1Row).toHaveTextContent("HK$570.00");
    expect(target1Row).toHaveTextContent("+HK$5,000 (2.0:1 R)");

    // Clicking HK$500k doubles position size to 200 shares and persists to localStorage
    fireEvent.click(within(presetGroup).getByRole("button", { name: "HK$500k" }));
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("200 shares (20.8%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -HK$5,000 (-1.0%)");

    const stored = JSON.parse(
      window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}",
    ) as { accountHkd?: number; riskPct?: number };
    expect(stored.accountHkd).toBe(500_000);
    expect(stored.riskPct).toBe(1);
  });

  it("dynamically recalculates share count and R:R when switching Risk % (0.5% -> 2.0%) and Entry Anchor (Spot -> 20d SMA)", () => {
    renderPlanner();

    const riskGroup = screen.getByRole("group", { name: /max risk per trade/i });
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });

    // Switch Risk % to 0.5% -> $125 risk budget / $10 = 12 shares
    fireEvent.click(within(riskGroup).getByRole("button", { name: /0\.5%/i }));
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("12 shares (9.6%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$120 (-0.5%)");
    expect(screen.getByTestId("order-leg-target1")).toHaveTextContent("+$240 (2.0:1 R)");

    // Switch Risk % to 2.0% -> $500 risk budget / $10 = 50 shares
    fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("50 shares (40.0%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$500 (-2.0%)");
    expect(screen.getByTestId("order-leg-target1")).toHaveTextContent("+$1,000 (2.0:1 R)");

    // Switch back to 1.0% and switch Entry Anchor from Spot ($200) -> 20d SMA ($195)
    // Risk/share shrinks from $10 to $5 -> shares double to 50, R:R jumps from 2.0:1 to 5.0:1
    fireEvent.click(within(riskGroup).getByRole("button", { name: /1\.0%/i }));
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "20d SMA" }));

    const entryRow = screen.getByTestId("order-leg-entry");
    expect(entryRow).toHaveTextContent("$195.00");
    expect(entryRow).toHaveTextContent("50 shares (39.0%)");
    expect(entryRow).toHaveTextContent("Capital: $9,750");
    expect(entryRow).toHaveTextContent("Selected anchor (20d SMA)");

    expect(screen.getByTestId("order-leg-target1")).toHaveTextContent("+$1,250 (5.0:1 R)");
    expect(screen.getByTestId("guardrail-rr")).toHaveTextContent("5.0:1");
  });

  it("flags Anti-FOMO RSI stretch guardrail when rsi14 = 74.5 (Overbought FOMO risk)", () => {
    renderPlanner({ rsi14: 74.5 });

    const rsiGuardrail = screen.getByTestId("guardrail-rsi");
    expect(rsiGuardrail).toHaveAttribute("data-status", "caution");
    expect(rsiGuardrail).toHaveTextContent("74.5");
    expect(rsiGuardrail).toHaveTextContent("Overbought FOMO risk");

    // 3/4 checks pass -> 3/4 Review Caution
    const verdict = screen.getByTestId("trade-planner-verdict");
    expect(verdict).toHaveTextContent("3/4 Review Caution");
    expect(verdict).toHaveAttribute("data-verdict-status", "caution");
  });

  it("copies structured Broker Order Plan plaintext to clipboard with 2s Copied plan confirmation", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderPlanner();

    const copyBtn = screen.getByRole("button", {
      name: /copy broker order plan/i,
    });

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0][0] as string;
    expect(copiedText).toContain("MARKETPULSE SLEEP-WELL TRADE PLAN — NVDA");
    expect(copiedText).toContain("1. LIMIT ENTRY");
    expect(copiedText).toContain("$200.00 | 25 shares (20.0%, $5,000) | Anchor: Spot");
    expect(copiedText).toContain("2. HARD STOP-LOSS");
    expect(copiedText).toContain("$190.00 (-5.0%) | 100% exit | Max Loss: -$250 (-1.0%)");
    expect(copiedText).toContain("3. TARGET 1 (BASE)");
    expect(copiedText).toContain("$220.00 (+10.0%) | Trim 50% / Move stop to BE | +$500 (2.0:1 R)");
    expect(copiedText).toContain("4. TARGET 2 (BULL)");
    expect(copiedText).toContain("Math-only sizing helper — not financial advice.");

    // Confirmation holds for 2s then reverts
    expect(
      screen.getByRole("button", { name: /copied plan/i }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(
      screen.getByRole("button", { name: /copied plan/i }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(
      screen.getByRole("button", { name: /copy broker order plan/i }),
    ).toBeInTheDocument();
  });

  it("returns null when spot price telemetry is absent", () => {
    const { container } = renderPlanner({ spot: null });
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId("trade-discipline-planner")).not.toBeInTheDocument();
  });

  it("warns cleanly and sets 0 shares (zero NaN/Infinity) when selected entry is at or below stop", () => {
    renderPlanner({
      spot: 200,
      sma20: 195,
      sma50: 185, // min(185, 190) = 185 -> selecting 50d SMA makes entry === stop
      support: 190,
      resistance: 220,
    });

    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "50d SMA" }));

    expect(screen.getByTestId("trade-planner-stop-warning")).toHaveTextContent(
      "Entry is at or below stop level — pick a higher anchor or wait for structure.",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("0 shares (0.0%)");
    expect(screen.getByTestId("trade-planner-verdict")).toHaveTextContent(
      "Hold Off — Low Edge",
    );
    expect(screen.getByTestId("trade-discipline-planner").textContent).not.toMatch(
      /NaN|Infinity/,
    );
  });

  it("caps position cost at <= 100% of account size and labels BEARISH posture as defensive", () => {
    renderPlanner({
      spot: 100,
      sma20: 99.5,
      sma50: 99.5,
      support: 99.5, // tight $0.50 stop -> $250 / 0.50 = 500 shares ($50k), must cap at 250 shares ($25k)
      resistance: 108,
      consensusSignal: "BEARISH",
    });

    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("250 shares (100.0%)");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("Capital: $25,000");
    expect(screen.getByText("100% cash cap")).toBeInTheDocument();

    const dirGuardrail = screen.getByTestId("guardrail-direction");
    expect(dirGuardrail).toHaveAttribute("data-status", "flag");
    expect(dirGuardrail).toHaveTextContent("Avoid Long");
    expect(screen.getByTestId("trade-planner-verdict")).toHaveTextContent(
      "Hold Off — Low Edge",
    );
  });

  it("supports collapsing to a compact summary ribbon and expanding back", () => {
    renderPlanner();

    fireEvent.click(screen.getByRole("button", { name: /hide/i }));
    expect(screen.getByTestId("trade-planner-collapsed-summary")).toHaveTextContent(
      "25 shares @ $200.00 (Spot)",
    );
    expect(screen.queryByTestId("trade-planner-order-table")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /expand/i }));
    expect(screen.getByTestId("trade-planner-order-table")).toBeInTheDocument();
  });

  it("handles custom numeric account input, localStorage persistence, and explicit bullTarget prop", () => {
    renderPlanner({ bullTarget: 250 });

    // Explicit bullTarget overrides default 1.075x extension: $250.00 (+25.0%) -> 5.0:1 R
    expect(screen.getByTestId("order-leg-target2")).toHaveTextContent("$250.00");
    expect(screen.getByTestId("order-leg-target2")).toHaveTextContent("+$1,250 (5.0:1 R)");

    const input = screen.getByLabelText("Custom account size") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "40000" } });
    fireEvent.blur(input);

    // $40,000 × 1% = $400 ÷ $10 = 40 shares ($8,000 capital, 20.0% alloc)
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("40 shares (20.0%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$400 (-1.0%)");

    const stored = JSON.parse(
      window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}",
    ) as { accountUsd?: number };
    expect(stored.accountUsd).toBe(40_000);
  });
});
