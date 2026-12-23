/**
 * Unit tests for Cycle 111 Track 111B:
 * AnalystDebateStrip 1-Click Copy Debate Brief, Save to Note, and Solid Museum-Editorial Craft
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AnalystDebateStrip,
  buildAnalystDebateMarkdown,
  buildAnalystDebateNoteSummary,
  type AnalystDebateItem,
} from "@/components/AnalystDebateStrip";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";

const SPLIT_ANALYSTS: AnalystDebateItem[] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS-L packaging checks confirm backlog visibility [SOURCE: Reuters].",
    card_id: 101,
  },
  {
    agent_id: 2,
    agent_name: "Value Analyst",
    signal: "NEUTRAL",
    conviction: 2,
    one_line: "Forward multiple already prices near-term beat [SOURCE: SEC 10-Q].",
    card_id: 102,
  },
  {
    agent_id: 3,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 3,
    one_line: "Constructive breakout holds above 20d SMA.",
    card_id: 103,
  },
  {
    agent_id: 4,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 2,
    one_line: "Export controls cap upside asymmetry [SOURCE: BIS Filing].",
    card_id: 104,
  },
];

const ALIGNED_ANALYSTS: AnalystDebateItem[] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "Foundry capacity booked through next year [SOURCE: Channel Check].",
    card_id: 201,
  },
  {
    agent_id: 2,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Higher lows with expanding institutional volume.",
    card_id: 202,
  },
  {
    agent_id: 3,
    agent_name: "Value Analyst",
    signal: "BULLISH",
    conviction: 3,
    one_line: "Free cash flow yield supports compounding.",
    card_id: 203,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  clearTickerNotes();
  vi.restoreAllMocks();
});

describe("AnalystDebateStrip helpers & interactive controls", () => {
  it("buildAnalystDebateMarkdown returns empty string for empty list and formats split clash, breakdown, tension, and citation stripping", () => {
    expect(buildAnalystDebateMarkdown([], { ticker: "NVDA" })).toBe("");

    const md = buildAnalystDebateMarkdown(SPLIT_ANALYSTS, {
      ticker: "nvda",
      agreement: "split",
      dissent:
        "Risk desk flags sovereign export controls [SOURCE: BIS Filing] while Supply Chain stays bullish.",
    });

    expect(md).toContain("# NVDA — Specialist Debate Matrix (Split Debate)");
    expect(md).toContain(
      "Vote Split: 2 Bullish / 1 Neutral / 1 Bearish · Net +5 Bullish Conviction",
    );
    expect(md).toContain("## Bull vs Bear Clash");
    expect(md).toContain(
      "- **Strongest Bull Case · Supply Chain · 4/5:** “CoWoS-L packaging checks confirm backlog visibility.”",
    );
    expect(md).toContain(
      "- **Strongest Bear Case · Risk · 2/5:** “Export controls cap upside asymmetry.”",
    );
    expect(md).toContain("## Desk Breakdown");
    expect(md).toContain(
      "- **Supply Chain Analyst** (BULLISH, 4/5): CoWoS-L packaging checks confirm backlog visibility.",
    );
    expect(md).toContain(
      "- **Value Analyst** (NEUTRAL, 2/5): Forward multiple already prices near-term beat.",
    );
    expect(md).toContain(
      "- **Risk Analyst** (BEARISH, 2/5): Export controls cap upside asymmetry.",
    );
    expect(md).toContain("## Key Point of Tension");
    expect(md).toContain(
      "Risk desk flags sovereign export controls while Supply Chain stays bullish.",
    );
    expect(md).not.toContain("[SOURCE:");

    // Handles omitted ticker and null conviction gracefully
    const minimalMd = buildAnalystDebateMarkdown([
      {
        agent_name: "Macro Desk",
        signal: "NEUTRAL",
        conviction: null,
        one_line: "Awaiting rate decision.",
      },
    ]);
    expect(minimalMd).toContain("# Specialist Debate Matrix (Aligned)");
    expect(minimalMd).toContain("- **Macro Desk** (NEUTRAL): Awaiting rate decision.");
  });

  it("buildAnalystDebateMarkdown omits Bull vs Bear Clash and Key Point of Tension when desks align without dissent", () => {
    const md = buildAnalystDebateMarkdown(ALIGNED_ANALYSTS, {
      ticker: "0700.HK",
      agreement: "aligned",
    });

    expect(md).toContain("# 0700.HK — Specialist Debate Matrix (Aligned)");
    expect(md).toContain(
      "Vote Split: 3 Bullish / 0 Neutral / 0 Bearish · Net +12 Bullish Conviction",
    );
    expect(md).not.toContain("## Bull vs Bear Clash");
    expect(md).not.toContain("## Key Point of Tension");
    expect(md).toContain("## Desk Breakdown");
    expect(md).toContain(
      "- **Supply Chain Analyst** (BULLISH, 5/5): Foundry capacity booked through next year.",
    );
    expect(md).not.toContain("[SOURCE:");
  });

  it("buildAnalystDebateNoteSummary formats split vs consensus takeaways, strips citations, and enforces 200-char ellipsis cap", () => {
    expect(buildAnalystDebateNoteSummary([])).toBe("");

    // Split debate note summary
    const splitNote = buildAnalystDebateNoteSummary(SPLIT_ANALYSTS, {
      ticker: "NVDA",
      agreement: "split",
      dissent: "Export controls vs CoWoS backlog [SOURCE: Reuters].",
    });
    expect(splitNote).not.toMatch(/[\r\n]/);
    expect(splitNote).not.toContain("[SOURCE:");
    expect(splitNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(splitNote).toContain("[4-Desk Debate · Split Debate · Net +5 Bullish]");
    expect(splitNote).toContain("Bull: Supply Chain (4/5) vs Bear: Risk (2/5)");
    expect(splitNote).toContain("Export controls vs CoWoS backlog.");

    // Unanimous consensus note summary (falls back to top thesis when no dissent)
    const alignedNote = buildAnalystDebateNoteSummary(ALIGNED_ANALYSTS, {
      ticker: "NVDA",
      agreement: "aligned",
    });
    expect(alignedNote).not.toMatch(/[\r\n]/);
    expect(alignedNote).not.toContain("[SOURCE:");
    expect(alignedNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(alignedNote).toContain("[3-Desk Debate · Aligned · Net +12 Bullish]");
    expect(alignedNote).toContain("3/3 Bullish · Lead: Supply Chain (5/5)");
    expect(alignedNote).toContain("Foundry capacity booked through next year.");

    // Stress-test 200-char cap with verbose multi-line dissent -> single line ending in "…"
    const longDissent =
      "Sovereign export licensing constraints, hyperscaler custom ASIC substitution risk,\nand trailing gross margin compression create asymmetric downside if next-quarter guidance slows below consensus expectations across data center racks.";
    const cappedNote = buildAnalystDebateNoteSummary(SPLIT_ANALYSTS, {
      ticker: "NVDA",
      agreement: "split",
      dissent: longDissent,
    });
    expect(cappedNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(cappedNote.endsWith("…")).toBe(true);
    expect(cappedNote).not.toMatch(/[\r\n]/);
  });

  it("debate-copy-brief-btn copies Markdown, flips to Check + Copied (zero duplicate ✓), plays tick, resets after 1800ms, and cleans up timer on unmount", async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
      const copySpy = vi
        .spyOn(tearSheet, "copyTextToClipboard")
        .mockResolvedValue(true);

      const { unmount } = render(
        <AnalystDebateStrip
          ticker="NVDA"
          agreement="split"
          dissent="Export controls vs CoWoS backlog."
          analysts={SPLIT_ANALYSTS}
        />,
      );

      const copyBtn = screen.getByTestId("debate-copy-brief-btn");
      expect(copyBtn).toHaveTextContent("Copy Debate");
      expect(copyBtn).toHaveAttribute("data-copied", "false");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedMarkdown = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copiedMarkdown).toContain("# NVDA — Specialist Debate Matrix (Split Debate)");
      expect(copiedMarkdown).toContain("## Bull vs Bear Clash");
      expect(copiedMarkdown).toContain("## Desk Breakdown");
      expect(copiedMarkdown).toContain("## Key Point of Tension");
      expect(copiedMarkdown).not.toContain("[SOURCE:");

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();

      // Resets cleanly after 1800ms
      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn).toHaveTextContent("Copy Debate");

      // Re-trigger and unmount early -> cleans up pending timeout
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("debate-save-note-btn persists summary to ticker-notes-store (NVDA & HKEX 0700.HK), shows Check + Saved (zero duplicate ✓), plays complete, resets after 1800ms, and cleans up timer on unmount", () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

      // 1. US ticker (NVDA)
      const usView = render(
        <AnalystDebateStrip
          ticker="NVDA"
          agreement="split"
          dissent="Export controls vs CoWoS backlog."
          analysts={SPLIT_ANALYSTS}
        />,
      );

      const saveBtn = screen.getByTestId("debate-save-note-btn");
      expect(saveBtn).toHaveTextContent("Save to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");

      fireEvent.click(saveBtn);

      const nvdaNote = getTickerNote("NVDA");
      expect(nvdaNote).not.toBeNull();
      expect(nvdaNote!.ticker).toBe("NVDA");
      expect(nvdaNote!.note).toContain("[4-Desk Debate · Split Debate · Net +5 Bullish]");
      expect(nvdaNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn).toHaveTextContent("Saved");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelector("svg")).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save to Note");
      usView.unmount();

      // 2. HKEX ticker (0700.HK) + unmount timer cleanup
      soundSpy.mockClear();
      const hkView = render(
        <AnalystDebateStrip
          ticker="0700.HK"
          agreement="aligned"
          analysts={ALIGNED_ANALYSTS}
        />,
      );

      const hkSaveBtn = screen.getByTestId("debate-save-note-btn");
      fireEvent.click(hkSaveBtn);

      const hkNote = getTickerNote("0700.HK");
      expect(hkNote).not.toBeNull();
      expect(hkNote!.ticker).toBe("0700.HK");
      expect(hkNote!.note).toContain("[3-Desk Debate · Aligned · Net +12 Bullish]");
      expect(hkNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(hkSaveBtn).toHaveAttribute("data-saved", "true");
      expect(hkSaveBtn).toHaveTextContent("Saved");
      expect(hkSaveBtn.textContent).not.toContain("✓");

      clearTimeoutSpy.mockClear();
      hkView.unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("hides debate-save-note-btn when ticker is omitted or whitespace-only and resets saved state cleanly on ticker switch", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(
      <AnalystDebateStrip analysts={SPLIT_ANALYSTS} agreement="split" />,
    );
    expect(screen.getByTestId("debate-copy-brief-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("debate-save-note-btn")).not.toBeInTheDocument();

    rerender(
      <AnalystDebateStrip ticker="   " analysts={SPLIT_ANALYSTS} agreement="split" />,
    );
    expect(screen.queryByTestId("debate-save-note-btn")).not.toBeInTheDocument();

    // Mount with NVDA, save note, then switch ticker to 0700.HK -> saved indicator resets immediately
    rerender(
      <AnalystDebateStrip ticker="NVDA" analysts={SPLIT_ANALYSTS} agreement="split" />,
    );
    const saveBtn = screen.getByTestId("debate-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(soundSpy).toHaveBeenCalledWith("complete");

    rerender(
      <AnalystDebateStrip ticker="0700.HK" analysts={SPLIT_ANALYSTS} agreement="split" />,
    );
    const nextSaveBtn = screen.getByTestId("debate-save-note-btn");
    expect(nextSaveBtn).toHaveAttribute("data-saved", "false");
    expect(nextSaveBtn).toHaveTextContent("Save to Note");
  });

  it("stance filter pills switch with high-contrast brushed-gold active classes, zero inline linear-gradient, and playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_ANALYSTS}
      />,
    );

    const filterGroup = screen.getByRole("group", {
      name: /filter specialists by stance/i,
    });
    const allBtn = within(filterGroup).getByRole("button", { name: /All \(4\)/i });
    const bullBtn = within(filterGroup).getByRole("button", { name: /Bullish \(2\)/i });
    const bearBtn = within(filterGroup).getByRole("button", { name: /Bearish \(1\)/i });

    // Default active pill ("All") uses solid brushed-gold classes and NO inline gradient
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("data-active", "true");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");
    expect(allBtn.style.background).toBe("");

    // Switch to Bullish
    fireEvent.click(bullBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(bullBtn).toHaveAttribute("aria-pressed", "true");
    expect(bullBtn).toHaveAttribute("data-active", "true");
    expect(bullBtn.className).toContain("border-[var(--al-gold)]");
    expect(bullBtn.className).toContain("bg-[#fef9eb]");
    expect(bullBtn.className).toContain("text-[#7c5a00]");
    expect(bullBtn.className).toContain("dark:bg-[#241d0c]");
    expect(bullBtn.className).toContain("dark:text-[#f5d57a]");
    expect(bullBtn.style.background).toBe("");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(allBtn).toHaveAttribute("data-active", "false");

    // Only Bullish specialist cards remain visible (Supply Chain & Momentum, not Value or Risk)
    expect(screen.queryByText(/Forward multiple already prices/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Constructive breakout holds above 20d SMA/i)).toBeInTheDocument();

    // Switch to Bearish
    soundSpy.mockClear();
    fireEvent.click(bearBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(bearBtn).toHaveAttribute("aria-pressed", "true");
    expect(bearBtn).toHaveAttribute("data-active", "true");
    expect(bearBtn.className).toContain("bg-[#fef9eb]");
    expect(screen.queryByText(/Constructive breakout holds above 20d SMA/i)).not.toBeInTheDocument();
  });

  it("renders zero .al-glass and zero backdrop-blur tokens on AnalystDebateStrip (populated & empty) with flex-wrap print:hidden header actions", () => {
    const { rerender } = render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        dissent="Export controls vs CoWoS backlog."
        analysts={SPLIT_ANALYSTS}
      />,
    );

    const section = screen.getByTestId("analyst-debate-strip");
    expect(section.className).not.toContain("al-glass");
    expect(section.className).not.toContain("backdrop-blur");
    expect(section.querySelectorAll("[class*='al-glass']")).toHaveLength(0);
    expect(section.querySelectorAll("[class*='backdrop-blur']")).toHaveLength(0);
    expect(section.innerHTML).not.toContain("al-glass");
    expect(section.innerHTML).not.toContain("backdrop-blur");

    // Header actions wrap cleanly & hide in print
    const copyBtn = screen.getByTestId("debate-copy-brief-btn");
    const saveBtn = screen.getByTestId("debate-save-note-btn");
    expect(copyBtn.parentElement?.className).toContain("flex-wrap");
    expect(copyBtn.parentElement?.className).toContain("print:hidden");
    expect(saveBtn.parentElement).toBe(copyBtn.parentElement);

    // Empty state also contains zero .al-glass / backdrop-blur tokens
    rerender(<AnalystDebateStrip ticker="NVDA" analysts={[]} />);
    const emptySection = screen.getByTestId("analyst-debate-strip");
    expect(emptySection.className).not.toContain("al-glass");
    expect(emptySection.className).not.toContain("backdrop-blur");
    expect(emptySection.innerHTML).not.toContain("al-glass");
    expect(emptySection.innerHTML).not.toContain("backdrop-blur");
  });
});
