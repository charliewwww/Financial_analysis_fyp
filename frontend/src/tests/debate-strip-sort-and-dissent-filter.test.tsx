/**
 * Unit & component tests for Cycle 163 Track 163C (134th Vitest suite):
 * AnalystDebateStrip specialist sort (Default / Conviction / Dissent First),
 * pure sortDebateAnalysts helper, and simultaneous Stance Filter + Sort composition.
 */

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AnalystDebateStrip,
  sortDebateAnalysts,
  type AnalystDebateItem,
  type DebateAnalystSortMode,
} from "@/components/AnalystDebateStrip";
import * as deskAudio from "@/lib/desk-audio";

const SPLIT_WITH_DISSENT_ANALYSTS: AnalystDebateItem[] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 3,
    one_line: "CoWoS-L packaging checks confirm backlog visibility.",
    card_id: 101,
  },
  {
    agent_id: 2,
    agent_name: "Value Analyst",
    signal: "NEUTRAL",
    conviction: 2,
    one_line: "Forward multiple already prices near-term beat.",
    card_id: 102,
  },
  {
    agent_id: 3,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "Constructive breakout holds above 20d SMA.",
    card_id: 103,
  },
  {
    agent_id: 4,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 4,
    one_line: "Export controls cap upside asymmetry.",
    card_id: 104,
  },
];

const UNANIMOUS_BULLISH_ANALYSTS: AnalystDebateItem[] = [
  {
    agent_id: 11,
    agent_name: "Value Analyst",
    signal: "BULLISH",
    conviction: 3,
    one_line: "Free cash flow yield supports compounding.",
    card_id: 201,
  },
  {
    agent_id: 12,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "Foundry capacity booked through next year.",
    card_id: 202,
  },
  {
    agent_id: 13,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Higher lows with expanding institutional volume.",
    card_id: 203,
  },
];

const TWO_VS_TWO_SPLIT_ANALYSTS: AnalystDebateItem[] = [
  {
    agent_id: 21,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 3,
    one_line: "Order book remains firm.",
    card_id: 301,
  },
  {
    agent_id: 22,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 5,
    one_line: "Regulatory overhang intensifies.",
    card_id: 302,
  },
  {
    agent_id: 23,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Relative strength breaks multi-month base.",
    card_id: 303,
  },
  {
    agent_id: 24,
    agent_name: "Value Analyst",
    signal: "BEARISH",
    conviction: 2,
    one_line: "EV/EBITDA stretched versus 5y median.",
    card_id: 304,
  },
];

function cardTitles(container: HTMLElement = document.body): string[] {
  return within(container)
    .getAllByTestId("debate-analyst-card")
    .map((card) => card.textContent ?? "");
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. Pure unit tests for sortDebateAnalysts (7 tests) ──────────────────────

describe("sortDebateAnalysts (pure helper)", () => {
  it("default mode (and omitted sortBy) preserves original input order in a fresh array", () => {
    const implicit = sortDebateAnalysts(SPLIT_WITH_DISSENT_ANALYSTS);
    const explicit = sortDebateAnalysts(SPLIT_WITH_DISSENT_ANALYSTS, "default");

    expect(implicit).not.toBe(SPLIT_WITH_DISSENT_ANALYSTS);
    expect(explicit).not.toBe(SPLIT_WITH_DISSENT_ANALYSTS);
    expect(implicit.map((a) => a.agent_name)).toEqual([
      "Supply Chain Analyst",
      "Value Analyst",
      "Momentum Analyst",
      "Risk Analyst",
    ]);
    expect(explicit.map((a) => a.agent_name)).toEqual(implicit.map((a) => a.agent_name));
  });

  it("conviction mode ranks 5 -> 4 -> 2 -> 0 -> null stably using original input index on ties", () => {
    const items: AnalystDebateItem[] = [
      { agent_name: "Null Desk", signal: "NEUTRAL", conviction: null },
      { agent_name: "Conv 2 Desk", signal: "BEARISH", conviction: 2 },
      { agent_name: "Conv 4 First", signal: "BULLISH", conviction: 4 },
      { agent_name: "Conv 0 Desk", signal: "NEUTRAL", conviction: 0 },
      { agent_name: "Conv 5 Desk", signal: "BULLISH", conviction: 5 },
      { agent_name: "Conv 4 Second", signal: "BEARISH", conviction: 4 },
      { agent_name: "Undefined Desk", signal: "BULLISH" },
    ];

    const sorted = sortDebateAnalysts(items, "conviction");
    expect(sorted.map((a) => a.agent_name)).toEqual([
      "Conv 5 Desk",
      "Conv 4 First",
      "Conv 4 Second",
      "Conv 2 Desk",
      "Conv 0 Desk",
      "Null Desk",
      "Undefined Desk",
    ]);
  });

  it("dissent mode floats minority bear/bull ahead of majority with descending conviction tie-break", () => {
    // 1. Bullish majority -> Bearish dissenter floats first, then remaining by conviction desc
    const bullMajSorted = sortDebateAnalysts(SPLIT_WITH_DISSENT_ANALYSTS, "dissent");
    expect(bullMajSorted.map((a) => a.agent_name)).toEqual([
      "Risk Analyst", // BEARISH dissenter (4)
      "Momentum Analyst", // BULLISH non-dissenter (5)
      "Supply Chain Analyst", // BULLISH non-dissenter (3)
      "Value Analyst", // NEUTRAL non-dissenter (2)
    ]);

    // 2. Bearish majority -> Bullish dissenter floats first even with lower conviction than majority
    const bearMajority: AnalystDebateItem[] = [
      { agent_name: "Risk Analyst", signal: "BEARISH", conviction: 5 },
      { agent_name: "Value Analyst", signal: "BEARISH", conviction: 4 },
      { agent_name: "Supply Chain Analyst", signal: "BULLISH", conviction: 2 },
    ];
    expect(
      sortDebateAnalysts(bearMajority, "dissent").map((a) => a.agent_name),
    ).toEqual(["Supply Chain Analyst", "Risk Analyst", "Value Analyst"]);

    // 3. Neutral majority -> multiple dissenters (BULLISH + BEARISH) tie-break by conviction desc
    const neutralMajority: AnalystDebateItem[] = [
      { agent_name: "Neutral A", signal: "NEUTRAL", conviction: 4 },
      { agent_name: "Bull Dissenter", signal: "BULLISH", conviction: 2 },
      { agent_name: "Neutral B", signal: "NEUTRAL", conviction: 3 },
      { agent_name: "Bear Dissenter", signal: "BEARISH", conviction: 5 },
      { agent_name: "Neutral C", signal: "NEUTRAL", conviction: 4 },
    ];
    expect(
      sortDebateAnalysts(neutralMajority, "dissent").map((a) => a.agent_name),
    ).toEqual([
      "Bear Dissenter",
      "Bull Dissenter",
      "Neutral A",
      "Neutral C",
      "Neutral B",
    ]);
  });

  it("unanimous panel leaves order stable under dissent mode when convictions are tied or already aligned", () => {
    const equalUnanimous: AnalystDebateItem[] = [
      { agent_name: "Supply Chain Analyst", signal: "BULLISH", conviction: 4 },
      { agent_name: "Value Analyst", signal: "BULLISH", conviction: 4 },
      { agent_name: "Momentum Analyst", signal: "BULLISH", conviction: 4 },
      { agent_name: "Risk Analyst", signal: "BULLISH", conviction: 4 },
    ];

    const sorted = sortDebateAnalysts(equalUnanimous, "dissent");
    expect(sorted.map((a) => a.agent_name)).toEqual([
      "Supply Chain Analyst",
      "Value Analyst",
      "Momentum Analyst",
      "Risk Analyst",
    ]);
  });

  it("split 2-vs-2 tie has no majority posture so neither side is promoted as a dissenter", () => {
    // Equal conviction 2-vs-2 preserves original order (neither BEARISH nor BULLISH promoted)
    const equalTie: AnalystDebateItem[] = [
      { agent_name: "Bull 1", signal: "BULLISH", conviction: 3 },
      { agent_name: "Bear 1", signal: "BEARISH", conviction: 3 },
      { agent_name: "Bull 2", signal: "BULLISH", conviction: 3 },
      { agent_name: "Bear 2", signal: "BEARISH", conviction: 3 },
    ];
    expect(sortDebateAnalysts(equalTie, "dissent").map((a) => a.agent_name)).toEqual([
      "Bull 1",
      "Bear 1",
      "Bull 2",
      "Bear 2",
    ]);

    // Mixed conviction 2-vs-2 falls through to descending conviction + original index tie-break
    expect(
      sortDebateAnalysts(TWO_VS_TWO_SPLIT_ANALYSTS, "dissent").map((a) => a.agent_name),
    ).toEqual([
      "Risk Analyst", // 5
      "Momentum Analyst", // 4
      "Supply Chain Analyst", // 3
      "Value Analyst", // 2
    ]);
  });

  it("handles empty and singleton arrays across all sort modes without error", () => {
    const modes: DebateAnalystSortMode[] = ["default", "conviction", "dissent"];
    const single: AnalystDebateItem[] = [
      { agent_name: "Solo Desk", signal: "BULLISH", conviction: 4 },
    ];

    for (const mode of modes) {
      const emptyRes = sortDebateAnalysts([], mode);
      expect(emptyRes).toEqual([]);

      const singleRes = sortDebateAnalysts(single, mode);
      expect(singleRes).not.toBe(single);
      expect(singleRes).toEqual(single);
    }
  });

  it("never mutates frozen input arrays or frozen analyst objects across all sort modes", () => {
    const frozenInput = Object.freeze(
      SPLIT_WITH_DISSENT_ANALYSTS.map((item) => Object.freeze({ ...item })),
    );
    const snapshot = frozenInput.map((a) => a.agent_name);

    for (const mode of ["default", "conviction", "dissent"] as const) {
      const result = sortDebateAnalysts(frozenInput, mode);
      expect(result).not.toBe(frozenInput);
      expect(frozenInput.map((a) => a.agent_name)).toEqual(snapshot);
    }
  });
});

// ── 2. Component tests for AnalystDebateStrip Sort Controls (11 tests) ───────

describe("AnalystDebateStrip interactive sort controls & composition", () => {
  it("hides debate-sort-group when fewer than 2 analysts are provided (0 or 1)", () => {
    const { rerender } = render(
      <AnalystDebateStrip ticker="NVDA" analysts={[]} />,
    );
    expect(screen.queryByTestId("debate-sort-group")).not.toBeInTheDocument();

    rerender(
      <AnalystDebateStrip
        ticker="NVDA"
        analysts={[SPLIT_WITH_DISSENT_ANALYSTS[0]]}
      />,
    );
    expect(screen.queryByTestId("debate-sort-group")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("debate-analyst-card")).toHaveLength(1);
  });

  it("activates Default initially with solid brushed-gold Light/Dark styling and solid editorial inactive styling (never .al-chip-btn)", () => {
    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );

    const defaultBtn = screen.getByTestId("debate-sort-default");
    const convictionBtn = screen.getByTestId("debate-sort-conviction");
    const dissentBtn = screen.getByTestId("debate-sort-dissent");

    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).toHaveAttribute("data-active", "true");
    expect(defaultBtn.className).toContain("border-[var(--al-gold)]");
    expect(defaultBtn.className).toContain("bg-[#fef9eb]");
    expect(defaultBtn.className).toContain("text-[#7c5a00]");
    expect(defaultBtn.className).toContain("dark:bg-[#241d0c]");
    expect(defaultBtn.className).toContain("dark:text-[#f5d57a]");
    expect(defaultBtn.className).not.toContain("al-chip-btn");
    expect(defaultBtn.style.background).toBe("");

    for (const inactiveBtn of [convictionBtn, dissentBtn]) {
      expect(inactiveBtn).toHaveAttribute("aria-pressed", "false");
      expect(inactiveBtn).toHaveAttribute("data-active", "false");
      expect(inactiveBtn.className).toContain("border-[var(--al-outline)]");
      expect(inactiveBtn.className).toContain("bg-[var(--al-surface-elevated)]");
      expect(inactiveBtn.className).not.toContain("bg-[#fef9eb]");
      expect(inactiveBtn.className).not.toContain("al-chip-btn");
    }
  });

  it("shows Dissent First only when a dissenter exists and hides it on unanimous panels (while keeping standalone sort row visible)", () => {
    const { rerender } = render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );
    expect(screen.getByTestId("debate-sort-group")).toBeInTheDocument();
    expect(screen.getByTestId("debate-sort-dissent")).toBeInTheDocument();

    // Unanimous panel -> stance filters hidden, sort group remains visible, Dissent First hidden
    rerender(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="aligned"
        analysts={UNANIMOUS_BULLISH_ANALYSTS}
      />,
    );
    expect(
      screen.queryByRole("group", { name: /filter specialists by stance/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("debate-sort-group")).toBeInTheDocument();
    expect(screen.getByTestId("debate-sort-default")).toBeInTheDocument();
    expect(screen.getByTestId("debate-sort-conviction")).toBeInTheDocument();
    expect(screen.queryByTestId("debate-sort-dissent")).not.toBeInTheDocument();

    // 2-vs-2 split tie (no majority -> zero dissenters) -> Dissent First also hidden
    rerender(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={TWO_VS_TWO_SPLIT_ANALYSTS}
      />,
    );
    expect(screen.queryByTestId("debate-sort-dissent")).not.toBeInTheDocument();
  });

  it("clicking Conviction reorders debate-analyst-card elements highest-conviction first and plays tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );

    // Initial Default order: Supply Chain (3), Value (2), Momentum (5), Risk (4)
    expect(cardTitles()[0]).toContain("Supply Chain");
    expect(cardTitles()[1]).toContain("Value");
    expect(cardTitles()[2]).toContain("Momentum");
    expect(cardTitles()[3]).toContain("Risk");

    fireEvent.click(screen.getByTestId("debate-sort-conviction"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("debate-sort-conviction")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("debate-sort-conviction")).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("debate-sort-default")).toHaveAttribute("aria-pressed", "false");

    // Conviction descending order: Momentum (5), Risk (4), Supply Chain (3), Value (2)
    const titles = cardTitles();
    expect(titles[0]).toContain("Momentum");
    expect(titles[1]).toContain("Risk");
    expect(titles[2]).toContain("Supply Chain");
    expect(titles[3]).toContain("Value");
  });

  it("clicking Dissent First floats the dissenter card (data-dissent='true') to position 0", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );

    fireEvent.click(screen.getByTestId("debate-sort-dissent"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("debate-sort-dissent")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("debate-sort-dissent")).toHaveAttribute("data-active", "true");

    const cards = screen.getAllByTestId("debate-analyst-card");
    expect(cards).toHaveLength(4);
    expect(cards[0]).toHaveAttribute("data-dissent", "true");
    expect(cards[0].textContent).toContain("Risk");
    // Remaining non-dissenters ordered by conviction desc: Momentum (5), Supply Chain (3), Value (2)
    expect(cards[1].textContent).toContain("Momentum");
    expect(cards[2].textContent).toContain("Supply Chain");
    expect(cards[3].textContent).toContain("Value");
  });

  it("auto-falls back cleanly to Default when analysts update from a dissenter panel to a unanimous panel (zero setState-in-effect)", () => {
    const { rerender } = render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );

    fireEvent.click(screen.getByTestId("debate-sort-dissent"));
    expect(screen.getByTestId("debate-sort-dissent")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByTestId("debate-analyst-card")[0]).toHaveAttribute(
      "data-dissent",
      "true",
    );

    // Rerender with unanimous panel on the same ticker -> Dissent First vanishes and Default activates
    rerender(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="aligned"
        analysts={UNANIMOUS_BULLISH_ANALYSTS}
      />,
    );

    expect(screen.queryByTestId("debate-sort-dissent")).not.toBeInTheDocument();
    expect(screen.getByTestId("debate-sort-default")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("debate-sort-default")).toHaveAttribute("data-active", "true");

    // Cards follow unanimous default input order: Value (3), Supply Chain (5), Momentum (4)
    const titles = cardTitles();
    expect(titles[0]).toContain("Value");
    expect(titles[1]).toContain("Supply Chain");
    expect(titles[2]).toContain("Momentum");
  });

  it("switching tickers auto-resets active sort mode to Default immediately", () => {
    const { rerender } = render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );

    fireEvent.click(screen.getByTestId("debate-sort-conviction"));
    expect(screen.getByTestId("debate-sort-conviction")).toHaveAttribute("aria-pressed", "true");
    expect(cardTitles()[0]).toContain("Momentum");

    // Switch ticker to HKEX 0700.HK -> sort resets to Default
    rerender(
      <AnalystDebateStrip
        ticker="0700.HK"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );

    expect(screen.getByTestId("debate-sort-default")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("debate-sort-default")).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("debate-sort-conviction")).toHaveAttribute("aria-pressed", "false");
    expect(cardTitles()[0]).toContain("Supply Chain");
  });

  it("suppresses playDeskSound('tick') when clicking the already-active sort pill", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );

    // Default is already active -> clicking Default does not play tick
    fireEvent.click(screen.getByTestId("debate-sort-default"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Conviction fires tick once; re-clicking Conviction fires nothing
    fireEvent.click(screen.getByTestId("debate-sort-conviction"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("debate-sort-conviction"));
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching to Dissent First fires tick once; re-clicking Dissent First fires nothing
    fireEvent.click(screen.getByTestId("debate-sort-dissent"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByTestId("debate-sort-dissent"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("composes Stance Filter and Sort simultaneously while evaluating dissent against the full panel majority", () => {
    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );

    const filterGroup = screen.getByRole("group", {
      name: /filter specialists by stance/i,
    });
    const bullishFilter = within(filterGroup).getByRole("button", {
      name: /Bullish \(2\)/i,
    });
    const bearishFilter = within(filterGroup).getByRole("button", {
      name: /Bearish \(1\)/i,
    });
    const allFilter = within(filterGroup).getByRole("button", {
      name: /All \(4\)/i,
    });

    // 1. Filter to Bullish (Supply Chain 3, Momentum 5) + sort by Conviction -> Momentum (5) then Supply Chain (3)
    fireEvent.click(bullishFilter);
    expect(cardTitles()).toHaveLength(2);
    expect(cardTitles()[0]).toContain("Supply Chain");
    expect(cardTitles()[1]).toContain("Momentum");

    fireEvent.click(screen.getByTestId("debate-sort-conviction"));
    expect(cardTitles()).toHaveLength(2);
    expect(cardTitles()[0]).toContain("Momentum");
    expect(cardTitles()[1]).toContain("Supply Chain");

    // 2. While filtered to Bearish, Dissent First remains available (evaluated on full desk) and marks Risk as dissenter
    fireEvent.click(bearishFilter);
    expect(screen.getByTestId("debate-sort-dissent")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("debate-sort-dissent"));
    const bearCards = screen.getAllByTestId("debate-analyst-card");
    expect(bearCards).toHaveLength(1);
    expect(bearCards[0]).toHaveAttribute("data-dissent", "true");
    expect(bearCards[0].textContent).toContain("Risk");

    // 3. Returning to All keeps Dissent First active with dissenter Risk at index 0
    fireEvent.click(allFilter);
    const allCards = screen.getAllByTestId("debate-analyst-card");
    expect(allCards).toHaveLength(4);
    expect(allCards[0]).toHaveAttribute("data-dissent", "true");
    expect(allCards[0].textContent).toContain("Risk");
  });

  it("renders debate-sort-group with print:hidden, mobile-safe flex-wrap min-w-0 max-w-full, ARIA group label, and Sort: prefix", () => {
    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_WITH_DISSENT_ANALYSTS}
      />,
    );

    const sortGroup = screen.getByTestId("debate-sort-group");
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort specialists");
    expect(sortGroup.className).toContain("print:hidden");
    expect(sortGroup.className).toContain("flex-wrap");
    expect(sortGroup.className).toContain("min-w-0");
    expect(sortGroup.className).toContain("max-w-full");
    expect(within(sortGroup).getByText("Sort:")).toBeInTheDocument();

    // Parent toolbar is also mobile-safe and wrap-safe
    expect(sortGroup.parentElement?.className).toContain("flex-wrap");
    expect(sortGroup.parentElement?.className).toContain("min-w-0");
    expect(sortGroup.parentElement?.className).toContain("max-w-full");
  });

  it("preserves structural craft invariants: zero nested <a>/<button>, zero .al-glass, zero backdrop-blur, and debate-analyst-card on both Link and article cards", () => {
    const mixedLinkAndArticle: AnalystDebateItem[] = [
      { ...SPLIT_WITH_DISSENT_ANALYSTS[0], card_id: 101 }, // renders <Link>
      { ...SPLIT_WITH_DISSENT_ANALYSTS[1], card_id: null }, // renders <article>
      { ...SPLIT_WITH_DISSENT_ANALYSTS[2], card_id: 103 }, // renders <Link>
      { ...SPLIT_WITH_DISSENT_ANALYSTS[3], card_id: null }, // renders <article>
    ];

    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        dissent="Export controls vs CoWoS backlog."
        analysts={mixedLinkAndArticle}
      />,
    );

    const section = screen.getByTestId("analyst-debate-strip");
    expect(section.className).toContain("min-w-0");
    expect(section.className).toContain("max-w-full");
    expect(section.className).not.toContain("al-glass");
    expect(section.className).not.toContain("backdrop-blur");
    expect(section.innerHTML).not.toContain("al-glass");
    expect(section.innerHTML).not.toContain("backdrop-blur");

    // Zero nested interactive controls (<a> inside <a>/<button>, <button> inside <a>/<button>)
    expect(section.querySelectorAll("a a, a button, button a, button button")).toHaveLength(0);

    // Both linked (<Link> -> <a>) and unlinked (<article>) specialist cards expose debate-analyst-card
    const cards = screen.getAllByTestId("debate-analyst-card");
    expect(cards).toHaveLength(4);
    expect(cards.filter((el) => el.tagName === "A")).toHaveLength(2);
    expect(cards.filter((el) => el.tagName === "ARTICLE")).toHaveLength(2);
  });
});
