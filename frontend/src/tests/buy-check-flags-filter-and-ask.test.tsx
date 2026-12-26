/**
 * Unit + component + craft tests for Cycle 186 Track 186A:
 * BuyRealityCheckModal Conditional `Flags Only (N)` Checklist Filter & 1-Click `Ask Chat on Flags`
 * - 4 pure tests for `filterBuyCheckCriteria`
 * - 4 pure tests for `buildBuyCheckFlagsPrompt`
 * - 6 component tests for conditional `Flags Only (N)` toggle, high-contrast Light/Dark gold styling,
 *   derived state (zero empty-list trap), and reopen/ticker reset
 * - 6 component & guard tests for conditional `Ask Chat (N Flag/Flags)` CTA, `openEvidenceChat`
 *   event dispatch + tick audio + modal close, strict privacy hygiene, HKEX dual-market support,
 *   and static + live DOM solid-editorial / mobile-safety guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildBuyCheckFlagsPrompt,
  BuyRealityCheckModal,
  evaluateBuyRealityCheck,
  filterBuyCheckCriteria,
  type BuyCheckCriterion,
} from "@/components/BuyRealityCheckModal";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as chatEvents from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";

type ChatEventWithPrompt = OpenEvidenceChatDetail & { prompt?: string };

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

function stripCommentsForCssGuard(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");
}

const SAMPLE_CRITERIA: BuyCheckCriterion[] = [
  {
    id: "chase",
    label: "20d SMA Extension",
    status: "fail",
    metric: "+7.7%",
    detail: "Extended +7.7% above 20d SMA ($139.31)",
  },
  {
    id: "rr",
    label: "Spot Reward-to-Risk",
    status: "caution",
    metric: "1.8:1",
    detail: "Asymmetry 1.8:1 — workable, under 2.0:1 ideal",
  },
  {
    id: "event",
    label: "Earnings Trap Guard",
    status: "pass",
    metric: "35d",
    detail: "Earnings in 35d — outside 14d binary trap",
  },
  {
    id: "lot",
    label: "Budget & Share Sizing",
    status: "pass",
    metric: "33 sh",
    detail: "Deploys $4,950 · $50 buffer",
  },
  {
    id: "desk",
    label: "Desk & Concentration",
    status: "pass",
    metric: "BULLISH · 86% ev",
    detail: "Bullish desk alignment · Concentration clear",
  },
];

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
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
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  document.body.style.overflow = "";
});

// ── 1. Pure Helper: filterBuyCheckCriteria (4 tests) ─────────────────────────

describe("filterBuyCheckCriteria", () => {
  it("returns a shallow copy of all criteria in original order when flagsOnly is false", () => {
    const filtered = filterBuyCheckCriteria(SAMPLE_CRITERIA, false);

    expect(filtered).toEqual(SAMPLE_CRITERIA);
    expect(filtered).not.toBe(SAMPLE_CRITERIA);
    expect(filtered.map((item) => item.id)).toEqual([
      "chase",
      "rr",
      "event",
      "lot",
      "desk",
    ]);
  });

  it("keeps only caution and fail criteria in original relative order when flagsOnly is true", () => {
    const filtered = filterBuyCheckCriteria(SAMPLE_CRITERIA, true);

    expect(filtered).toHaveLength(2);
    expect(filtered.map((item) => item.id)).toEqual(["chase", "rr"]);
    expect(filtered.map((item) => item.status)).toEqual(["fail", "caution"]);
  });

  it("handles empty, all-pass, and all-flagged criterion arrays safely", () => {
    expect(filterBuyCheckCriteria([], false)).toEqual([]);
    expect(filterBuyCheckCriteria([], true)).toEqual([]);

    const allPass = SAMPLE_CRITERIA.filter((item) => item.status === "pass");
    expect(filterBuyCheckCriteria(allPass, true)).toEqual([]);
    expect(filterBuyCheckCriteria(allPass, false)).toHaveLength(3);

    const allFlagged = SAMPLE_CRITERIA.filter((item) => item.status !== "pass");
    expect(filterBuyCheckCriteria(allFlagged, true)).toEqual(allFlagged);
  });

  it("integrates accurately with evaluateBuyRealityCheck across GO, WAIT_PULLBACK, and DO_NOT_CHASE verdicts", () => {
    const goRes = evaluateBuyRealityCheck({
      ticker: "NVDA",
      budget: 5_000,
      spot: 140,
      sma20: 138,
      sma50: 130,
      stop: 130,
      target: 165,
      consensusSignal: "BULLISH",
      evidencePct: 86,
      daysToEarnings: 35,
    });
    expect(filterBuyCheckCriteria(goRes.criteria, true)).toHaveLength(0);
    expect(filterBuyCheckCriteria(goRes.criteria, false)).toHaveLength(5);

    const chaseRes = evaluateBuyRealityCheck({
      ticker: "NVDA",
      budget: 10_000,
      spot: 150,
      sma20: 139.31,
      sma50: 130,
      stop: 130,
      target: 178,
      consensusSignal: "BULLISH",
      evidencePct: 84,
      daysToEarnings: 42,
    });
    expect(chaseRes.verdict).toBe("DO_NOT_CHASE");
    expect(
      filterBuyCheckCriteria(chaseRes.criteria, true).map((c) => c.id),
    ).toEqual(["chase", "rr"]);
  });
});

// ── 2. Pure Helper: buildBuyCheckFlagsPrompt (4 tests) ───────────────────────

describe("buildBuyCheckFlagsPrompt", () => {
  it("builds a concise interrogation prompt naming ticker, verdict, each flagged check, and asking for catalyst or pullback level", () => {
    const prompt = buildBuyCheckFlagsPrompt({
      ticker: "  nvda ",
      verdict: "DO NOT CHASE",
      flaggedCriteria: [
        { label: "20d SMA Extension", status: "fail", metric: "+7.7%" },
        { label: "Spot Reward-to-Risk", status: "caution", metric: "1.8:1" },
      ],
    });

    expect(prompt).toContain("NVDA");
    expect(prompt).toContain("DO NOT CHASE");
    expect(prompt).toContain("20d SMA Extension (+7.7%, FAIL)");
    expect(prompt).toContain("Spot Reward-to-Risk (1.8:1, CAUTION)");
    expect(prompt).toMatch(/catalyst or pullback level/i);
    expect(prompt).toContain("these flags");
  });

  it("uses singular grammar for 1 flag and cleanly omits null, undefined, empty, or em-dash metrics", () => {
    const prompt = buildBuyCheckFlagsPrompt({
      ticker: "0700.hk",
      verdict: "WAIT FOR PULLBACK",
      flaggedCriteria: [
        { label: "Spot Reward-to-Risk", status: "caution", metric: "—" },
      ],
    });

    expect(prompt).toContain("0700.HK");
    expect(prompt).toContain("Spot Reward-to-Risk (CAUTION)");
    expect(prompt).not.toContain("—");
    expect(prompt).toContain("this flag");

    const nullMetricPrompt = buildBuyCheckFlagsPrompt({
      ticker: "AAPL",
      verdict: "WAIT FOR PULLBACK",
      flaggedCriteria: [
        { label: "Earnings Trap Guard", status: "fail", metric: null },
        { label: "Desk & Concentration", status: "caution" },
      ],
    });
    expect(nullMetricPrompt).toContain("Earnings Trap Guard (FAIL)");
    expect(nullMetricPrompt).toContain("Desk & Concentration (CAUTION)");
    expect(nullMetricPrompt).not.toContain("null");
    expect(nullMetricPrompt).not.toContain("undefined");
  });

  it("enforces strict privacy hygiene by excluding currency or dollar ticket figures from metrics", () => {
    const prompt = buildBuyCheckFlagsPrompt({
      ticker: "NVDA",
      verdict: "PASS",
      flaggedCriteria: [
        { label: "Budget & Share Sizing", status: "fail", metric: "$25,000" },
        { label: "HKEX Board-Lot Sizing", status: "fail", metric: "HK$50,000" },
        { label: "Desk & Concentration", status: "caution", metric: "10000 USD" },
        { label: "20d SMA Extension", status: "fail", metric: "+8.4%" },
      ],
    });

    expect(prompt).not.toContain("$25,000");
    expect(prompt).not.toContain("HK$50,000");
    expect(prompt).not.toContain("10000 USD");
    expect(prompt).not.toContain("$");
    expect(prompt).toContain("Budget & Share Sizing (FAIL)");
    expect(prompt).toContain("HKEX Board-Lot Sizing (FAIL)");
    expect(prompt).toContain("20d SMA Extension (+8.4%, FAIL)");
  });

  it("handles empty flaggedCriteria or blank labels with a clean fallback interrogation prompt", () => {
    const emptyPrompt = buildBuyCheckFlagsPrompt({
      ticker: "MSFT",
      verdict: "WAIT FOR PULLBACK",
      flaggedCriteria: [],
    });
    expect(emptyPrompt).toContain("MSFT");
    expect(emptyPrompt).toContain("WAIT FOR PULLBACK");
    expect(emptyPrompt).toMatch(/catalyst or pullback level/i);

    const blankLabelPrompt = buildBuyCheckFlagsPrompt({
      ticker: "   ",
      verdict: "   ",
      flaggedCriteria: [{ label: "   ", status: "fail", metric: "9d" }],
    });
    expect(blankLabelPrompt).toContain("this ticker");
    expect(blankLabelPrompt).toContain("FLAGGED");
  });
});

// ── 3. Conditional `Flags Only (N)` Filter Toggle (6 tests) ──────────────────

describe("BuyRealityCheckModal — Flags Only (N) checklist filter", () => {
  it("renders a visible checklist top bar with '5 Gate Checks' and 'Flags Only (N)' when flagged and passing checks coexist", () => {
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
        daysToEarnings={35}
      />,
    );

    const criteria = screen.getByTestId("buy-check-criteria");
    const toolbar = within(criteria).getByTestId("buy-check-criteria-toolbar");
    const summary = within(toolbar).getByTestId("buy-check-criteria-summary");
    const flagsBtn = within(toolbar).getByTestId("buy-check-flags-only-btn");

    expect(toolbar.className).not.toContain("hidden");
    expect(toolbar.className).toContain("flex");
    expect(toolbar.className).toContain("flex-wrap");
    expect(summary).toHaveTextContent("5 Gate Checks");

    expect(flagsBtn).toHaveTextContent("Flags Only (2)");
    expect(flagsBtn).toHaveAttribute("aria-pressed", "false");
    expect(flagsBtn).toHaveAttribute("data-active", "false");
    expect(within(criteria).getAllByRole("listitem")).toHaveLength(5);
  });

  it("toggles Flags Only (N) on and off, filtering rows to flagged checks, updating summary copy, and firing tick audio", () => {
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
        daysToEarnings={35}
      />,
    );

    const criteria = screen.getByTestId("buy-check-criteria");
    const summary = within(criteria).getByTestId("buy-check-criteria-summary");
    const flagsBtn = within(criteria).getByTestId("buy-check-flags-only-btn");

    // Turn ON Flags Only
    fireEvent.click(flagsBtn);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(flagsBtn).toHaveAttribute("aria-pressed", "true");
    expect(flagsBtn).toHaveAttribute("data-active", "true");
    expect(summary).toHaveTextContent("Showing 2 flagged of 5");

    const flaggedRows = within(criteria).getAllByRole("listitem");
    expect(flaggedRows).toHaveLength(2);
    expect(within(criteria).getByTestId("buy-check-row-chase")).toBeInTheDocument();
    expect(within(criteria).getByTestId("buy-check-row-rr")).toBeInTheDocument();
    expect(within(criteria).queryByTestId("buy-check-row-event")).not.toBeInTheDocument();
    expect(within(criteria).queryByTestId("buy-check-row-lot")).not.toBeInTheDocument();
    expect(within(criteria).queryByTestId("buy-check-row-desk")).not.toBeInTheDocument();

    // Turn OFF Flags Only -> restores all 5 rows
    fireEvent.click(flagsBtn);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(flagsBtn).toHaveAttribute("aria-pressed", "false");
    expect(flagsBtn).toHaveAttribute("data-active", "false");
    expect(summary).toHaveTextContent("5 Gate Checks");
    expect(within(criteria).getAllByRole("listitem")).toHaveLength(5);
  });

  it("uses solid Light & Dark brushed-gold styling when active and crisp slate styling when inactive (zero chip-btn or duplicate checkmarks)", () => {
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
        daysToEarnings={35}
      />,
    );

    const flagsBtn = screen.getByTestId("buy-check-flags-only-btn");

    // Inactive styling
    for (const cls of [
      "border-slate-300",
      "bg-white",
      "text-slate-700",
      "dark:border-slate-600",
      "dark:bg-[#161e2e]",
      "dark:text-slate-200",
    ]) {
      expect(flagsBtn.className).toContain(cls);
    }
    expect(flagsBtn.className).not.toContain("al-chip-btn");
    expect(flagsBtn.textContent).not.toContain("✓");

    // Active brushed-gold Light & Dark styling
    fireEvent.click(flagsBtn);
    for (const cls of [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ]) {
      expect(flagsBtn.className).toContain(cls);
    }
    expect(flagsBtn.className).not.toContain("al-chip-btn");
    expect(flagsBtn.textContent).not.toContain("✓");
  });

  it("omits Flags Only toggle cleanly on an all-pass GO verdict while keeping '5 Gate Checks' summary visible", () => {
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
        evidencePct={88}
        daysToEarnings={40}
      />,
    );

    expect(screen.getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "GO",
    );
    expect(screen.getByTestId("buy-check-criteria-summary")).toHaveTextContent(
      "5 Gate Checks",
    );
    expect(
      screen.queryByTestId("buy-check-flags-only-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("buy-check-criteria")).getAllByRole("listitem"),
    ).toHaveLength(5);
  });

  it("omits Flags Only toggle when all 5 criteria are flagged (zero redundant filter chrome) while keeping all 5 rows visible", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={135}
        sma50={125}
        stop={130}
        target={170}
        consensusSignal="BEARISH"
        evidencePct={80}
        daysToEarnings={7}
        initialBudget={100}
      />,
    );

    const criteria = screen.getByTestId("buy-check-criteria");
    const rows = within(criteria).getAllByRole("listitem");
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row).toHaveAttribute("data-status", "fail");
    }

    expect(
      screen.queryByTestId("buy-check-flags-only-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("buy-check-criteria-summary")).toHaveTextContent(
      "5 Gate Checks",
    );
  });

  it("derives effectiveFlagsOnly=false when budget resolves the only flag and resets cleanly on reopen or ticker switch", () => {
    const { rerender } = render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent"
        spot={341}
        sma20={338}
        sma50={325}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
        initialBudget={20_000}
      />,
    );

    const criteria = screen.getByTestId("buy-check-criteria");
    fireEvent.click(screen.getByTestId("buy-check-flags-only-btn"));
    expect(within(criteria).getAllByRole("listitem")).toHaveLength(1);
    expect(within(criteria).getByTestId("buy-check-row-lot")).toBeInTheDocument();
    expect(screen.getByTestId("buy-check-criteria-summary")).toHaveTextContent(
      "Showing 1 flagged of 5",
    );

    // Increase budget to HK$50k -> lot check passes -> all 5 pass -> never shows empty list!
    fireEvent.click(screen.getByTestId("buy-check-preset-50000"));
    expect(
      screen.queryByTestId("buy-check-flags-only-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("buy-check-criteria-summary")).toHaveTextContent(
      "5 Gate Checks",
    );
    expect(within(criteria).getAllByRole("listitem")).toHaveLength(5);

    // Switch to NVDA with 2 flags, activate filter, then close & reopen -> resets to unfiltered
    rerender(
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
        daysToEarnings={35}
      />,
    );
    expect(
      screen.getByTestId("buy-check-flags-only-btn"),
    ).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByTestId("buy-check-flags-only-btn"));
    expect(
      screen.getByTestId("buy-check-flags-only-btn"),
    ).toHaveAttribute("aria-pressed", "true");

    // Reopen modal -> flagsOnly resets to false
    rerender(
      <BuyRealityCheckModal
        open={false}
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
        daysToEarnings={35}
      />,
    );
    rerender(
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
        daysToEarnings={35}
      />,
    );
    expect(
      screen.getByTestId("buy-check-flags-only-btn"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(screen.getByTestId("buy-check-criteria")).getAllByRole("listitem"),
    ).toHaveLength(5);
  });
});

// ── 4. Conditional 1-Click `Ask Chat on Flags` & Craft Guards (6 tests) ──────

describe("BuyRealityCheckModal — Ask Chat on Flags CTA & Craft Guards", () => {
  it("renders Ask Chat inside buy-check-utility-actions with singular '1 Flag' and plural 'N Flags' (including all-5-flagged state)", () => {
    const { rerender } = render(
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
        evidencePct={88}
        daysToEarnings={9}
      />,
    );

    const utilityRow = screen.getByTestId("buy-check-utility-actions");
    const askBtn = within(utilityRow).getByTestId("buy-check-ask-flags-btn");
    expect(askBtn).toHaveTextContent("Ask Chat (1 Flag)");

    // All 5 criteria flagged -> Flags Only hidden, but Ask Chat (5 Flags) still rendered!
    rerender(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={135}
        sma50={125}
        stop={130}
        target={170}
        consensusSignal="BEARISH"
        evidencePct={80}
        daysToEarnings={7}
        initialBudget={100}
      />,
    );
    expect(
      screen.queryByTestId("buy-check-flags-only-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("buy-check-utility-actions")).getByTestId(
        "buy-check-ask-flags-btn",
      ),
    ).toHaveTextContent("Ask Chat (5 Flags)");
  });

  it("omits Ask Chat button cleanly when all 5 criteria pass (GO verdict)", () => {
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
        evidencePct={88}
        daysToEarnings={40}
      />,
    );

    const utilityRow = screen.getByTestId("buy-check-utility-actions");
    expect(
      within(utilityRow).queryByTestId("buy-check-ask-flags-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(utilityRow).getByTestId("buy-check-save-note-btn"),
    ).toBeInTheDocument();
    expect(
      within(utilityRow).getByTestId("buy-check-copy-btn"),
    ).toBeInTheDocument();
  });

  it("dispatches openEvidenceChat with ticker + buildBuyCheckFlagsPrompt, plays tick sound, and closes the modal on click", () => {
    const onClose = vi.fn();
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    const dispatched: ChatEventWithPrompt[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<ChatEventWithPrompt>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <BuyRealityCheckModal
          open
          onClose={onClose}
          ticker="  nvda "
          companyName="NVIDIA"
          spot={150}
          sma20={139.31}
          sma50={130}
          stop={130}
          target={178}
          consensusSignal="BULLISH"
          evidencePct={86}
          daysToEarnings={35}
        />,
      );

      const askBtn = screen.getByTestId("buy-check-ask-flags-btn");
      expect(askBtn).toHaveTextContent("Ask Chat (2 Flags)");
      fireEvent.click(askBtn);

      expect(openChatSpy).toHaveBeenCalledTimes(1);
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toBe(
        buildBuyCheckFlagsPrompt({
          ticker: "NVDA",
          verdict: "DO NOT CHASE",
          flaggedCriteria: [
            { label: "20d SMA Extension", status: "fail", metric: "+7.7%" },
            { label: "Spot Reward-to-Risk", status: "fail", metric: "1.4:1" },
          ],
        }),
      );
      expect(playSpy).toHaveBeenCalledWith("tick");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("never leaks personal account dollars, ticket budgets, or idle cash in Ask Chat prompts (with or without Hide $ active)", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 200,
      avgCost: 110,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 42_750 });

    const dispatched: ChatEventWithPrompt[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<ChatEventWithPrompt>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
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
          daysToEarnings={9}
          initialBudget={25_000}
        />,
      );

      fireEvent.click(screen.getByTestId("buy-check-ask-flags-btn"));
      expect(dispatched).toHaveLength(1);
      const prompt = dispatched[0]?.prompt ?? "";

      expect(prompt).toContain("NVDA");
      expect(prompt).toContain("20d SMA Extension");
      expect(prompt).toContain("Earnings Trap Guard");
      expect(prompt).not.toContain("$");
      expect(prompt).not.toContain("25,000");
      expect(prompt).not.toContain("25000");
      expect(prompt).not.toContain("42,750");
      expect(prompt).not.toContain("42750");
      expect(prompt).not.toContain("22,000");

      // Also verify with Hide $ privacy mask toggled ON
      fireEvent.click(screen.getByTestId("buy-check-privacy-btn"));
      fireEvent.click(screen.getByTestId("buy-check-ask-flags-btn"));
      expect(dispatched).toHaveLength(2);
      expect(dispatched[1]?.prompt).toBe(prompt);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("supports HKEX 0700.HK board-lot and earnings flags across both Flags Only filter and Ask Chat dispatch", () => {
    const onClose = vi.fn();
    const dispatched: ChatEventWithPrompt[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<ChatEventWithPrompt>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <BuyRealityCheckModal
          open
          onClose={onClose}
          ticker="0700.HK"
          companyName="Tencent"
          spot={341}
          sma20={338}
          sma50={325}
          stop={320}
          target={390}
          consensusSignal="BULLISH"
          evidencePct={88}
          daysToEarnings={10}
          initialBudget={20_000}
        />,
      );

      const flagsBtn = screen.getByTestId("buy-check-flags-only-btn");
      expect(flagsBtn).toHaveTextContent("Flags Only (2)");
      fireEvent.click(flagsBtn);

      const criteria = screen.getByTestId("buy-check-criteria");
      expect(within(criteria).getAllByRole("listitem")).toHaveLength(2);
      expect(within(criteria).getByTestId("buy-check-row-event")).toBeInTheDocument();
      expect(within(criteria).getByTestId("buy-check-row-lot")).toBeInTheDocument();

      const askBtn = screen.getByTestId("buy-check-ask-flags-btn");
      expect(askBtn).toHaveTextContent("Ask Chat (2 Flags)");
      fireEvent.click(askBtn);

      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("0700.HK");
      const prompt = dispatched[0]?.prompt ?? "";
      expect(prompt).toContain("0700.HK");
      expect(prompt).toContain("PASS");
      expect(prompt).toContain("Earnings Trap Guard (10d, FAIL)");
      expect(prompt).toContain("HKEX Board-Lot Sizing (0 lots, FAIL)");
      expect(prompt).not.toContain("HK$");
      expect(prompt).not.toContain("20,000");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("enforces print:hidden, mobile-safe min-w-0 max-w-full layout, zero duplicate checkmarks, and static + live DOM solid-surface guards", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/BuyRealityCheckModal.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    const strippedSource = stripCommentsForCssGuard(source);

    expect(strippedSource).not.toMatch(
      new RegExp(`\\b${FORBIDDEN_GLASS_TOKEN}\\b`),
    );
    expect(strippedSource).not.toMatch(
      new RegExp(`\\b${FORBIDDEN_BLUR_TOKEN}(?:-[a-z0-9[\\]]+)?\\b`),
    );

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
        daysToEarnings={35}
      />,
    );

    const modal = screen.getByTestId("buy-reality-check-modal");
    const toolbar = screen.getByTestId("buy-check-criteria-toolbar");
    const flagsBtn = screen.getByTestId("buy-check-flags-only-btn");
    const askBtn = screen.getByTestId("buy-check-ask-flags-btn");

    // Mobile-safe & print-hidden contracts
    expect(toolbar.className).toContain("flex-wrap");
    expect(toolbar.className).toContain("min-w-0");
    expect(toolbar.className).toContain("max-w-full");

    expect(flagsBtn.className).toContain("al-print-hide");
    expect(flagsBtn.className).toContain("print:hidden");
    expect(flagsBtn.className).toContain("min-w-0");
    expect(flagsBtn.className).toContain("max-w-full");

    expect(askBtn.className).toContain("al-print-hide");
    expect(askBtn.className).toContain("print:hidden");
    expect(askBtn.className).toContain("min-w-0");
    expect(askBtn.className).toContain("max-w-full");

    // Zero duplicate checkmarks on new buttons
    expect(flagsBtn.textContent).not.toContain("✓");
    expect(askBtn.textContent).not.toContain("✓");

    // Live DOM solid-surface guard
    expect(modal.querySelector(`.${FORBIDDEN_GLASS_TOKEN}`)).toBeNull();
    expect(modal.className).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(modal.innerHTML).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(modal.className).not.toContain(FORBIDDEN_BLUR_TOKEN);
    expect(modal.innerHTML).not.toContain(FORBIDDEN_BLUR_TOKEN);
  });
});
