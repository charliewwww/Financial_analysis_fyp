import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildHorizonMatrixMarkdown,
  buildHorizonNoteSummary,
  hasHorizonCall,
  HorizonBadges,
  HorizonCard,
  stanceColor,
  stanceLabel,
} from "@/components/HorizonCalls";
import * as chatEvents from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import type { HorizonMap } from "@/types/api";

const DIVERGENT_HORIZONS: HorizonMap = {
  short: {
    stance: "HOLD",
    conviction: 3,
    why: "Near-term positioning stretched ahead of earnings [SOURCE: Desk Flow].",
    invalidated_if: "Closes below $188.00 20d SMA [SOURCE: Market Data].",
  },
  medium: {
    stance: "BUY",
    conviction: 4,
    why: "Blackwell rack shipments accelerate into Q3 [SOURCE: SEC 10-Q p.14].",
    invalidated_if: "Hyperscaler capex guidance cut >10% [SOURCE: Earnings Call].",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    why: "CUDA + networking moat compounds multi-year data center share.",
    invalidated_if: "Gross margin falls below 68% for two consecutive quarters.",
  },
};

const HKEX_ALIGNED_HORIZONS: HorizonMap = {
  short: {
    stance: "BUY",
    conviction: 4,
    why: "Buyback pace supports near-term HKEX tape [SOURCE: HKEX Filing p.4].",
    invalidated_if: "Southbound outflows exceed HK$5B/week.",
  },
  medium: {
    stance: "BUY",
    conviction: 4,
    why: "Domestic games & video accounts ad monetization expand operating margin.",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    why: "High-margin WeChat ecosystem compounds free cash flow.",
    invalidated_if: "Regulatory cap on gaming monetization returns.",
  },
};

beforeEach(() => {
  window.localStorage.clear();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  clearTickerNotes();
  vi.restoreAllMocks();
});

// ── 1. Core Helper Functions & HorizonBadges ──────────────────────────────────

describe("HorizonCalls core helpers & HorizonBadges", () => {
  it("maps stanceLabel across BUY, HOLD, AVOID, NO_EDGE, and undefined", () => {
    expect(stanceLabel("BUY")).toBe("Buy");
    expect(stanceLabel("HOLD")).toBe("Hold");
    expect(stanceLabel("AVOID")).toBe("Avoid");
    expect(stanceLabel("NO_EDGE")).toBe("No clear call");
    expect(stanceLabel("UNKNOWN")).toBe("No clear call");
    expect(stanceLabel(undefined)).toBe("No clear call");
  });

  it("maps stanceColor to accessible semantic CSS variables", () => {
    expect(stanceColor("BUY")).toBe("var(--al-bullish)");
    expect(stanceColor("AVOID")).toBe("var(--al-bearish)");
    expect(stanceColor("HOLD")).toBe("var(--al-amber-bold)");
    expect(stanceColor("NO_EDGE")).toBe("var(--al-on-surface-muted)");
    expect(stanceColor(undefined)).toBe("var(--al-on-surface-muted)");
  });

  it("evaluates hasHorizonCall accurately across null, empty, and partial maps", () => {
    expect(hasHorizonCall(null)).toBe(false);
    expect(hasHorizonCall(undefined)).toBe(false);
    expect(hasHorizonCall({})).toBe(false);
    expect(hasHorizonCall({ short: { stance: "" } })).toBe(false);
    expect(hasHorizonCall({ short: { stance: "HOLD" } })).toBe(true);
    expect(hasHorizonCall({ medium: { stance: "BUY" } })).toBe(true);
    expect(hasHorizonCall({ long: { stance: "AVOID" } })).toBe(true);
  });

  it("renders HorizonBadges with semantic colors, conviction tooltips, custom window labels, and null when empty", () => {
    const emptyRender = render(<HorizonBadges horizons={{}} />);
    expect(emptyRender.container.firstChild).toBeNull();
    emptyRender.unmount();

    render(
      <HorizonBadges
        horizons={{
          short: { stance: "AVOID", conviction: 3, window: "5d tactical" },
          medium: { stance: "HOLD" },
          long: { stance: "BUY", conviction: 5 },
        }}
      />,
    );

    const sBadge = screen.getByText("S");
    const mBadge = screen.getByText("M");
    const lBadge = screen.getByText("L");

    expect(sBadge).toHaveAttribute("title", "S (5d tactical): Avoid · Conv 3/5");
    expect(mBadge).toHaveAttribute("title", "M (1–3 months): Hold");
    expect(lBadge).toHaveAttribute("title", "L (6–12 months): Buy · Conv 5/5");
    expect(sBadge.style.backgroundColor).toBe("var(--al-red-bg)");
    expect(mBadge.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(lBadge.style.backgroundColor).toBe("var(--al-green-bg)");
  });
});

// ── 2. buildHorizonMatrixMarkdown Pure Helper ─────────────────────────────────

describe("buildHorizonMatrixMarkdown", () => {
  it("builds a clean institutional Markdown table with ticker, trajectory callout, stripped citations, and escaped pipes", () => {
    const horizonsWithPipe: HorizonMap = {
      short: {
        stance: "HOLD",
        conviction: 3,
        why: "Watch $188 | $192 range [SOURCE: Desk Flow].",
        invalidated_if: "Breaks below $188 [SOURCE: Tape].",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Blackwell supply inflection [SOURCE: SEC 10-Q].",
      },
      long: {
        stance: "BUY",
        why: "Multi-year AI infrastructure spend.",
        invalidated_if: "Gross margin < 68% [SOURCE: Filing].",
      },
    };

    const md = buildHorizonMatrixMarkdown(horizonsWithPipe, "nvda");

    expect(md).toContain("# NVDA — Multi-Horizon Stance Matrix");
    expect(md).toContain("> Trajectory: Near-Term Caution · Long-Term Constructive");
    expect(md).toContain(
      "| Horizon | Stance | Conviction | Thesis | Invalidation |",
    );
    expect(md).toContain("| --- | --- | --- | --- | --- |");
    expect(md).toContain(
      "| 5d | Hold | 3/5 | Watch $188 \\| $192 range. | Breaks below $188. |",
    );
    expect(md).toContain(
      "| 1–3m | Buy | 4/5 | Blackwell supply inflection. | — |",
    );
    expect(md).toContain(
      "| 6–12m | Buy | — | Multi-year AI infrastructure spend. | Gross margin < 68%. |",
    );
    expect(md).not.toContain("[SOURCE:");
  });

  it("omits ticker prefix when ticker is missing or whitespace-only", () => {
    const mdUndefined = buildHorizonMatrixMarkdown(DIVERGENT_HORIZONS);
    const mdBlank = buildHorizonMatrixMarkdown(DIVERGENT_HORIZONS, "   ");

    expect(mdUndefined.startsWith("# Multi-Horizon Stance Matrix\n")).toBe(true);
    expect(mdBlank.startsWith("# Multi-Horizon Stance Matrix\n")).toBe(true);
    expect(mdUndefined).not.toContain("[SOURCE:");
  });

  it("handles partial 1-horizon and 2-horizon maps and returns empty string for empty maps", () => {
    expect(buildHorizonMatrixMarkdown(null, "NVDA")).toBe("");
    expect(buildHorizonMatrixMarkdown(undefined, "NVDA")).toBe("");
    expect(buildHorizonMatrixMarkdown({}, "NVDA")).toBe("");

    const oneHorizon = buildHorizonMatrixMarkdown(
      {
        long: {
          stance: "BUY",
          conviction: 5,
          why: "Secular compounder.",
        },
      },
      "0700.HK",
    );
    expect(oneHorizon).toContain("# 0700.HK — Multi-Horizon Stance Matrix");
    expect(oneHorizon).toContain("> Trajectory: Aligned Bullish Trajectory");
    expect(oneHorizon).toContain("| 6–12m | Buy | 5/5 | Secular compounder. | — |");
    expect(oneHorizon).not.toContain("| 5d |");
    expect(oneHorizon).not.toContain("| 1–3m |");

    const twoHorizons = buildHorizonMatrixMarkdown(
      {
        short: { stance: "AVOID", conviction: 4, why: "Overbought." },
        long: { stance: "BUY", conviction: 5, why: "Long runway." },
      },
      "MSFT",
    );
    expect(twoHorizons).toContain("| 5d | Avoid | 4/5 | Overbought. | — |");
    expect(twoHorizons).toContain("| 6–12m | Buy | 5/5 | Long runway. | — |");
    expect(twoHorizons).not.toContain("| 1–3m |");
  });
});

// ── 3. buildHorizonNoteSummary Pure Helper ────────────────────────────────────

describe("buildHorizonNoteSummary", () => {
  it("builds a concise single-line note summary with and without ticker and returns empty string when empty", () => {
    expect(buildHorizonNoteSummary(null, "NVDA")).toBe("");
    expect(buildHorizonNoteSummary({}, "NVDA")).toBe("");

    const compactNoDetail: HorizonMap = {
      short: { stance: "HOLD", conviction: 3 },
      medium: { stance: "BUY", conviction: 4 },
      long: { stance: "BUY", conviction: 5 },
    };

    expect(buildHorizonNoteSummary(compactNoDetail)).toBe(
      "[Horizons] 5d: Hold (3/5) · 1–3m: Buy (4/5) · 6–12m: Buy (5/5) — Near-Term Caution · Long-Term Constructive",
    );

    const withTicker = buildHorizonNoteSummary(compactNoDetail, "nvda");
    expect(withTicker).toBe(
      "[Horizons · NVDA] 5d: Hold (3/5) · 1–3m: Buy (4/5) · 6–12m: Buy (5/5) — Near-Term Caution · Long-Term Constructive",
    );
    expect(withTicker.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
  });

  it("strips [SOURCE: ...] tags and collapses newlines in note summaries", () => {
    const withCitations: HorizonMap = {
      short: {
        stance: "HOLD",
        conviction: 3,
        why: "Near-term chop [SOURCE: Desk].",
        invalidated_if: "Closes below\n$188 support [SOURCE: Chart p.2].",
      },
      long: { stance: "BUY", conviction: 5 },
    };

    const noteFromInvalidation = buildHorizonNoteSummary(withCitations, "NVDA");
    expect(noteFromInvalidation).not.toContain("[SOURCE:");
    expect(noteFromInvalidation).not.toMatch(/[\r\n]/);
    expect(noteFromInvalidation).toContain("Invalidated if Closes below $188 support.");

    const whyOnly: HorizonMap = {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Buyback floor\nintact [SOURCE: HKEX Filing p.9].",
      },
    };
    const noteFromWhy = buildHorizonNoteSummary(whyOnly, "0700.HK");
    expect(noteFromWhy).not.toContain("[SOURCE:");
    expect(noteFromWhy).not.toMatch(/[\r\n]/);
    expect(noteFromWhy).toContain("Buyback floor intact.");
  });

  it("strictly caps long horizon note summaries at TICKER_NOTE_MAX_LENGTH (200 chars) with clean ellipsis", () => {
    const verboseHorizons: HorizonMap = {
      short: {
        stance: "HOLD",
        conviction: 3,
        invalidated_if:
          "Broad semiconductor inventory correction deepens across hyperscale cloud accounts while export licensing tightens further across Asia-Pacific data center deployments [SOURCE: SEC 10-K Risk Factors p.29].",
      },
      medium: { stance: "BUY", conviction: 4 },
      long: { stance: "BUY", conviction: 5 },
    };

    const note = buildHorizonNoteSummary(verboseHorizons, "NVDA");
    expect(note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(note.endsWith("…")).toBe(true);
    expect(note).not.toContain("[SOURCE:");
    expect(note).not.toMatch(/[\r\n]/);
  });
});

// ── 4. HorizonCard Rendering & Trajectory Variants ────────────────────────────

describe("HorizonCard rendering & trajectory variants", () => {
  it("renders null when empty, and adapts grid layout & trajectory rail for 1, 2, and 3 horizons", () => {
    const { container, rerender } = render(<HorizonCard horizons={{}} />);
    expect(container.firstChild).toBeNull();

    // 1 horizon: md:grid-cols-1, no trajectory rail
    rerender(
      <HorizonCard
        ticker="NVDA"
        horizons={{
          long: {
            stance: "BUY",
            conviction: 5,
            why: "Compounder thesis.",
          },
        }}
      />,
    );
    expect(
      screen.queryByLabelText("Horizon trajectory rail"),
    ).not.toBeInTheDocument();
    expect(container.querySelectorAll("article")).toHaveLength(1);
    expect(container.querySelector(".md\\:grid-cols-1")).not.toBeNull();

    // 2 horizons: md:grid-cols-2 + trajectory rail
    rerender(
      <HorizonCard
        ticker="NVDA"
        horizons={{
          short: { stance: "HOLD", conviction: 3, why: "Wait for dip." },
          long: { stance: "BUY", conviction: 5, why: "Compounder thesis." },
        }}
      />,
    );
    expect(screen.getByLabelText("Horizon trajectory rail")).toBeInTheDocument();
    expect(container.querySelectorAll("article")).toHaveLength(2);
    expect(container.querySelector(".md\\:grid-cols-2")).not.toBeNull();

    // 3 horizons: md:grid-cols-3 + trajectory rail + 3 meters
    rerender(
      <HorizonCard
        ticker="NVDA"
        title="Multi-horizon trajectory"
        horizons={DIVERGENT_HORIZONS}
      />,
    );
    expect(screen.getByText("Multi-horizon trajectory")).toBeInTheDocument();
    expect(screen.getByLabelText("Horizon trajectory rail")).toBeInTheDocument();
    expect(container.querySelectorAll("article")).toHaveLength(3);
    expect(container.querySelector(".md\\:grid-cols-3")).not.toBeNull();
    expect(screen.getAllByRole("meter")).toHaveLength(3);
  });

  it("renders all trajectory pill variants (Aligned Bullish, Near-Term Caution · Long-Term Constructive, Defensive, Mixed, Selective)", () => {
    const { rerender } = render(
      <HorizonCard horizons={HKEX_ALIGNED_HORIZONS} ticker="0700.HK" />,
    );
    expect(screen.getByText("Aligned Bullish Trajectory")).toBeInTheDocument();

    rerender(<HorizonCard horizons={DIVERGENT_HORIZONS} ticker="NVDA" />);
    expect(
      screen.getByText("Near-Term Caution · Long-Term Constructive"),
    ).toBeInTheDocument();

    rerender(
      <HorizonCard
        horizons={{
          short: { stance: "AVOID", conviction: 4 },
          medium: { stance: "AVOID", conviction: 4 },
          long: { stance: "AVOID", conviction: 3 },
        }}
      />,
    );
    expect(screen.getByText("Defensive Across Horizons")).toBeInTheDocument();

    rerender(
      <HorizonCard
        horizons={{
          short: { stance: "BUY", conviction: 4 },
          medium: { stance: "HOLD", conviction: 2 },
          long: { stance: "AVOID", conviction: 3 },
        }}
      />,
    );
    expect(screen.getByText("Mixed Horizon Stances")).toBeInTheDocument();

    rerender(
      <HorizonCard
        horizons={{
          short: { stance: "HOLD", conviction: 2 },
          medium: { stance: "NO_EDGE" },
          long: { stance: "HOLD", conviction: 2 },
        }}
      />,
    );
    expect(screen.getByText("Selective / Waiting")).toBeInTheDocument();
  });
});

// ── 5. Copy Horizons, Save Note, & Per-Horizon Ask Chat Interactions ──────────

describe("HorizonCard interactive actions", () => {
  it("horizon-copy-btn copies Markdown matrix, plays tick, flips to solid emerald single-check Copied for 2000ms, and cleans up timer on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { unmount } = render(
      <HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />,
    );

    const copyBtn = screen.getByTestId("horizon-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Horizons");
    expect(copyBtn).toHaveAttribute("data-copied", "false");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      buildHorizonMatrixMarkdown(DIVERGENT_HORIZONS, "NVDA"),
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Solid emerald single-check <Check /> + "Copied" (ZERO duplicate "✓ ")
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelector("svg")).not.toBeNull();
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("dark:bg-emerald-500");

    // Still Copied just before 2000ms, resets at 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Horizons");

    // Re-trigger and unmount early -> cancels pending timer cleanly
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("horizon-copy-btn stays in resting state if clipboard copy fails", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(false);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    render(<HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />);

    const copyBtn = screen.getByTestId("horizon-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Horizons");
  });

  it("horizon-save-note-btn is hidden when ticker is omitted or whitespace-only, and persists note with complete sound & 2000ms solid emerald single-check Saved Note when ticker is provided", () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { rerender, unmount } = render(
      <HorizonCard horizons={DIVERGENT_HORIZONS} />,
    );
    expect(screen.getByTestId("horizon-copy-btn")).toBeInTheDocument();
    expect(
      screen.queryByTestId("horizon-save-note-btn"),
    ).not.toBeInTheDocument();

    rerender(<HorizonCard ticker="   " horizons={DIVERGENT_HORIZONS} />);
    expect(
      screen.queryByTestId("horizon-save-note-btn"),
    ).not.toBeInTheDocument();

    // US ticker: NVDA
    rerender(<HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />);
    const saveBtn = screen.getByTestId("horizon-save-note-btn");
    expect(saveBtn).toHaveTextContent("Save Note");
    expect(saveBtn).toHaveAttribute("data-saved", "false");

    fireEvent.click(saveBtn);

    const nvdaNote = getTickerNote("NVDA");
    expect(nvdaNote).not.toBeNull();
    expect(nvdaNote!.ticker).toBe("NVDA");
    expect(nvdaNote!.note).toBe(
      buildHorizonNoteSummary(DIVERGENT_HORIZONS, "NVDA"),
    );
    expect(nvdaNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(nvdaNote!.note).not.toContain("[SOURCE:");

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn).toHaveTextContent("Saved Note");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelector("svg")).not.toBeNull();
    expect(saveBtn.className).toContain("bg-emerald-600");
    expect(saveBtn.className).toContain("dark:bg-emerald-500");

    // Switching ticker immediately resets saved state
    rerender(
      <HorizonCard ticker="0700.HK" horizons={HKEX_ALIGNED_HORIZONS} />,
    );
    const hkSaveBtn = screen.getByTestId("horizon-save-note-btn");
    expect(hkSaveBtn).toHaveAttribute("data-saved", "false");
    expect(hkSaveBtn).toHaveTextContent("Save Note");

    // Save HKEX note, verify 2000ms reset & unmount cleanup
    soundSpy.mockClear();
    fireEvent.click(hkSaveBtn);
    const hkNote = getTickerNote("0700.HK");
    expect(hkNote).not.toBeNull();
    expect(hkNote!.ticker).toBe("0700.HK");
    expect(hkNote!.note).toContain("[Horizons · 0700.HK]");
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(hkSaveBtn).toHaveAttribute("data-saved", "true");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(hkSaveBtn).toHaveAttribute("data-saved", "false");
    expect(hkSaveBtn).toHaveTextContent("Save Note");

    fireEvent.click(hkSaveBtn);
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("horizon-ask-invalidation-<key> renders when ticker + invalidated_if exist, dispatches openEvidenceChat with exact ticker, and plays tick", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const chatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const receivedDetails: chatEvents.OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      const custom = event as CustomEvent<chatEvents.OpenEvidenceChatDetail>;
      receivedDetails.push(custom.detail);
    };
    window.addEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(<HorizonCard ticker="0700.HK" horizons={HKEX_ALIGNED_HORIZONS} />);

      const shortAsk = screen.getByTestId("horizon-ask-invalidation-short");
      const longAsk = screen.getByTestId("horizon-ask-invalidation-long");
      // Medium horizon has no invalidated_if -> no Ask Chat button
      expect(
        screen.queryByTestId("horizon-ask-invalidation-medium"),
      ).not.toBeInTheDocument();

      expect(shortAsk).toHaveTextContent("Ask Chat");
      expect(shortAsk).toHaveAttribute(
        "title",
        "Ask Evidence Chat about 0700.HK 5 trading days invalidation",
      );
      expect(shortAsk.className).toContain("print:hidden");

      expect(longAsk).toHaveAttribute(
        "title",
        "Ask Evidence Chat about 0700.HK 6–12 months invalidation",
      );

      fireEvent.click(shortAsk);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(chatSpy).toHaveBeenCalledWith({ ticker: "0700.HK" });
      expect(receivedDetails).toEqual([{ ticker: "0700.HK" }]);

      soundSpy.mockClear();
      fireEvent.click(longAsk);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(chatSpy).toHaveBeenLastCalledWith({ ticker: "0700.HK" });
      expect(receivedDetails).toHaveLength(2);
    } finally {
      window.removeEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("hides horizon-ask-invalidation-<key> when ticker is omitted or invalidation text is empty after citation stripping", () => {
    const { rerender } = render(
      <HorizonCard horizons={DIVERGENT_HORIZONS} />,
    );
    expect(
      screen.queryByTestId("horizon-ask-invalidation-short"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("horizon-ask-invalidation-medium"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("horizon-ask-invalidation-long"),
    ).not.toBeInTheDocument();

    rerender(
      <HorizonCard
        ticker="NVDA"
        horizons={{
          short: {
            stance: "HOLD",
            conviction: 3,
            why: "Waiting for print.",
            invalidated_if: "[SOURCE: Only Citation Tag]",
          },
        }}
      />,
    );
    expect(
      screen.queryByTestId("horizon-ask-invalidation-short"),
    ).not.toBeInTheDocument();
  });

  it("enforces zero .al-glass, zero backdrop-blur, print:hidden controls, and mobile-safe flex-wrap across HorizonCard and HorizonBadges", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <div>
        <HorizonBadges horizons={DIVERGENT_HORIZONS} />
        <HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />
      </div>,
    );

    const card = screen.getByTestId("horizon-card");
    const copyBtn = screen.getByTestId("horizon-copy-btn");
    const saveBtn = screen.getByTestId("horizon-save-note-btn");

    // Trigger active emerald states to verify zero glass/blur in active state too
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    fireEvent.click(saveBtn);

    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.querySelectorAll("[class*='al-glass']")).toHaveLength(0);
    expect(container.querySelectorAll("[class*='backdrop-blur']")).toHaveLength(
      0,
    );

    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(copyBtn.parentElement?.className).toContain("flex-wrap");
    expect(copyBtn.parentElement?.className).toContain("print:hidden");
    expect(saveBtn.parentElement).toBe(copyBtn.parentElement);
  });
});
