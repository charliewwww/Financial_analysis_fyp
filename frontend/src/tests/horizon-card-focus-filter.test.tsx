import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildHorizonMatrixMarkdown,
  buildHorizonNoteSummary,
  filterHorizonMap,
  HorizonCard,
  type HorizonFocusFilter,
} from "@/components/HorizonCalls";
import * as chatEvents from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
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
    why: "Blackwell rack shipments accelerate | margin mix expands [SOURCE: SEC 10-Q p.14].",
    invalidated_if: "Hyperscaler capex guidance cut >10% [SOURCE: Earnings Call].",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    why: "CUDA + networking moat compounds multi-year data center share.",
    invalidated_if: "Gross margin falls below 68% for two consecutive quarters.",
  },
};

const HKEX_TWO_HORIZONS: HorizonMap = {
  short: {
    stance: "BUY",
    conviction: 4,
    why: "Buyback pace supports near-term HKEX tape [SOURCE: HKEX Filing p.4].",
    invalidated_if: "Southbound outflows exceed HK$5B/week.",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    why: "High-margin WeChat ecosystem compounds free cash flow.",
    invalidated_if: "Regulatory cap on gaming monetization returns.",
  },
};

const HKEX_THREE_HORIZONS: HorizonMap = {
  ...HKEX_TWO_HORIZONS,
  medium: {
    stance: "BUY",
    conviction: 4,
    why: "Video accounts ad load expands operating leverage.",
  },
};

const ACTIVE_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const INACTIVE_PILL_CLASSES = [
  "border-[var(--al-outline)]",
  "bg-[var(--al-surface-elevated)]",
  "text-[var(--al-on-surface-muted)]",
  "hover:border-[var(--al-gold)]/55",
  "hover:text-[var(--al-on-surface)]",
] as const;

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

// ── 1. filterHorizonMap Pure Helper ──────────────────────────────────────────

describe("filterHorizonMap pure helper", () => {
  it('returns horizons unchanged when focus is "all", and null for null/undefined inputs', () => {
    expect(filterHorizonMap(DIVERGENT_HORIZONS, "all")).toBe(DIVERGENT_HORIZONS);
    expect(filterHorizonMap(null, "all")).toBeNull();
    expect(filterHorizonMap(undefined, "all")).toBeNull();
    expect(filterHorizonMap(null, "short")).toBeNull();
    expect(filterHorizonMap(undefined, "medium")).toBeNull();
    expect(filterHorizonMap(null, "long")).toBeNull();
  });

  it("isolates short, medium, or long into a new single-key HorizonMap without mutating input", () => {
    const snapshot = structuredClone(DIVERGENT_HORIZONS);

    for (const key of ["short", "medium", "long"] as const) {
      const filtered = filterHorizonMap(DIVERGENT_HORIZONS, key);
      expect(filtered).not.toBeNull();
      expect(filtered).not.toBe(DIVERGENT_HORIZONS);
      expect(Object.keys(filtered!)).toEqual([key]);
      expect(filtered![key]).toEqual(DIVERGENT_HORIZONS[key]);
    }

    expect(DIVERGENT_HORIZONS).toEqual(snapshot);
  });

  it("returns null when the requested horizon key is missing or has an empty stance", () => {
    expect(filterHorizonMap(HKEX_TWO_HORIZONS, "medium")).toBeNull();
    expect(filterHorizonMap({}, "short")).toBeNull();
    expect(
      filterHorizonMap(
        {
          short: { stance: "" },
          long: { stance: "BUY", conviction: 5 },
        },
        "short",
      ),
    ).toBeNull();
  });

  it("handles 2-horizon partial maps cleanly across all and each horizon key", () => {
    expect(filterHorizonMap(HKEX_TWO_HORIZONS, "all")).toBe(HKEX_TWO_HORIZONS);

    const shortOnly = filterHorizonMap(HKEX_TWO_HORIZONS, "short");
    expect(Object.keys(shortOnly!)).toEqual(["short"]);
    expect(shortOnly!.short?.stance).toBe("BUY");

    const longOnly = filterHorizonMap(HKEX_TWO_HORIZONS, "long");
    expect(Object.keys(longOnly!)).toEqual(["long"]);
    expect(longOnly!.long?.conviction).toBe(5);
  });
});

// ── 2. buildHorizonMatrixMarkdown Focus Parameter & Parity ───────────────────

describe("buildHorizonMatrixMarkdown focus support", () => {
  it('preserves exact byte-for-byte parity between 2-arg call and explicit focus="all"', () => {
    const twoArgWithTicker = buildHorizonMatrixMarkdown(
      DIVERGENT_HORIZONS,
      "NVDA",
    );
    const threeArgAllWithTicker = buildHorizonMatrixMarkdown(
      DIVERGENT_HORIZONS,
      "NVDA",
      "all",
    );
    expect(threeArgAllWithTicker).toBe(twoArgWithTicker);

    const twoArgNoTicker = buildHorizonMatrixMarkdown(DIVERGENT_HORIZONS);
    const threeArgAllNoTicker = buildHorizonMatrixMarkdown(
      DIVERGENT_HORIZONS,
      undefined,
      "all",
    );
    expect(threeArgAllNoTicker).toBe(twoArgNoTicker);
  });

  it("emits a clean single-row Markdown table for short, medium, or long focus with stripped citations and escaped pipes", () => {
    const shortMd = buildHorizonMatrixMarkdown(
      DIVERGENT_HORIZONS,
      "nvda",
      "short",
    );
    expect(shortMd).toContain("# NVDA — Multi-Horizon Stance Matrix");
    expect(shortMd).toContain(
      "| Horizon | Stance | Conviction | Thesis | Invalidation |",
    );
    expect(shortMd).toContain(
      "| 5d | Hold | 3/5 | Near-term positioning stretched ahead of earnings. | Closes below $188.00 20d SMA. |",
    );
    expect(shortMd).not.toContain("| 1–3m |");
    expect(shortMd).not.toContain("| 6–12m |");
    expect(shortMd).not.toContain("[SOURCE:");

    const mediumMd = buildHorizonMatrixMarkdown(
      DIVERGENT_HORIZONS,
      "NVDA",
      "medium",
    );
    expect(mediumMd).toContain(
      "| 1–3m | Buy | 4/5 | Blackwell rack shipments accelerate \\| margin mix expands. | Hyperscaler capex guidance cut >10%. |",
    );
    expect(mediumMd).not.toContain("| 5d |");
    expect(mediumMd).not.toContain("| 6–12m |");
    expect(mediumMd).not.toContain("[SOURCE:");

    const longMd = buildHorizonMatrixMarkdown(
      DIVERGENT_HORIZONS,
      "NVDA",
      "long",
    );
    expect(longMd).toContain(
      "| 6–12m | Buy | 5/5 | CUDA + networking moat compounds multi-year data center share. | Gross margin falls below 68% for two consecutive quarters. |",
    );
    expect(longMd).not.toContain("| 5d |");
    expect(longMd).not.toContain("| 1–3m |");
  });

  it("returns empty string when focused key is missing, empty-stance, or horizons is null/undefined", () => {
    expect(
      buildHorizonMatrixMarkdown(HKEX_TWO_HORIZONS, "0700.HK", "medium"),
    ).toBe("");
    expect(buildHorizonMatrixMarkdown(null, "NVDA", "short")).toBe("");
    expect(buildHorizonMatrixMarkdown(undefined, "NVDA", "long")).toBe("");
    expect(
      buildHorizonMatrixMarkdown(
        { short: { stance: "" }, long: { stance: "BUY" } },
        "NVDA",
        "short",
      ),
    ).toBe("");
  });
});

// ── 3. HorizonCard Conditional Focus Strip Rendering ─────────────────────────

describe("HorizonCard focus strip rendering", () => {
  it("hides horizon-focus-filter when only 1 horizon is populated and keeps single panel in md:grid-cols-1", () => {
    render(
      <HorizonCard
        ticker="NVDA"
        horizons={{
          long: {
            stance: "BUY",
            conviction: 5,
            why: "Secular AI infrastructure leader.",
          },
        }}
      />,
    );

    expect(screen.queryByTestId("horizon-focus-filter")).not.toBeInTheDocument();
    expect(screen.getByTestId("horizon-panel-long")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-panels-grid").className).toContain(
      "md:grid-cols-1",
    );
  });

  it("renders print-hidden mobile-safe horizon-focus-filter with All (2) and only active pills for 2-horizon maps", () => {
    render(<HorizonCard ticker="0700.HK" horizons={HKEX_TWO_HORIZONS} />);

    const strip = screen.getByTestId("horizon-focus-filter");
    expect(strip).toHaveAttribute("role", "group");
    expect(strip).toHaveAttribute("aria-label", "Filter horizon outlook cards");
    expect(strip.className).toContain("al-print-hide");
    expect(strip.className).toContain("print:hidden");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(strip.className).toContain("flex-wrap");

    const allPill = screen.getByTestId("horizon-filter-all");
    const shortPill = screen.getByTestId("horizon-filter-short");
    const longPill = screen.getByTestId("horizon-filter-long");

    expect(allPill).toHaveTextContent("All (2)");
    expect(allPill).toHaveAttribute("aria-pressed", "true");
    expect(shortPill).toHaveTextContent("S · 5d");
    expect(shortPill).toHaveAttribute("aria-pressed", "false");
    expect(longPill).toHaveTextContent("L · 6–12m");
    expect(longPill).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByTestId("horizon-filter-medium"),
    ).not.toBeInTheDocument();

    expect(screen.getByTestId("horizon-panels-grid").className).toContain(
      "md:grid-cols-2",
    );
  });

  it("renders All (3) and S · 5d, M · 1–3m, L · 6–12m pills with high-contrast Light/Dark brushed-gold active and solid inactive classes", () => {
    render(<HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />);

    const allPill = screen.getByTestId("horizon-filter-all");
    const shortPill = screen.getByTestId("horizon-filter-short");
    const mediumPill = screen.getByTestId("horizon-filter-medium");
    const longPill = screen.getByTestId("horizon-filter-long");

    expect(allPill).toHaveTextContent("All (3)");
    expect(shortPill).toHaveTextContent("S · 5d");
    expect(mediumPill).toHaveTextContent("M · 1–3m");
    expect(longPill).toHaveTextContent("L · 6–12m");

    for (const cls of ACTIVE_GOLD_CLASSES) {
      expect(allPill.className).toContain(cls);
    }
    for (const pill of [shortPill, mediumPill, longPill]) {
      for (const cls of INACTIVE_PILL_CLASSES) {
        expect(pill.className).toContain(cls);
      }
    }
  });
});

// ── 4. Interactive Focus Filtering, Copy Sync & Save Note Stability ──────────

describe("HorizonCard focus interactions", () => {
  it("clicking Short, Medium, Long, and All filters rendered panels, switches grid to md:grid-cols-1, updates aria-pressed & gold classes, and plays tick", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    render(<HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />);

    const grid = screen.getByTestId("horizon-panels-grid");
    expect(grid.className).toContain("md:grid-cols-3");

    const steps: Array<{
      focus: HorizonFocusFilter;
      testId: string;
      expectedPanels: string[];
      expectedGrid: string;
    }> = [
      {
        focus: "short",
        testId: "horizon-filter-short",
        expectedPanels: ["horizon-panel-short"],
        expectedGrid: "md:grid-cols-1",
      },
      {
        focus: "medium",
        testId: "horizon-filter-medium",
        expectedPanels: ["horizon-panel-medium"],
        expectedGrid: "md:grid-cols-1",
      },
      {
        focus: "long",
        testId: "horizon-filter-long",
        expectedPanels: ["horizon-panel-long"],
        expectedGrid: "md:grid-cols-1",
      },
      {
        focus: "all",
        testId: "horizon-filter-all",
        expectedPanels: [
          "horizon-panel-short",
          "horizon-panel-medium",
          "horizon-panel-long",
        ],
        expectedGrid: "md:grid-cols-3",
      },
    ];

    for (const step of steps) {
      soundSpy.mockClear();
      const targetPill = screen.getByTestId(step.testId);
      fireEvent.click(targetPill);

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(targetPill).toHaveAttribute("aria-pressed", "true");
      for (const cls of ACTIVE_GOLD_CLASSES) {
        expect(targetPill.className).toContain(cls);
      }

      const allFilterIds = [
        "horizon-filter-all",
        "horizon-filter-short",
        "horizon-filter-medium",
        "horizon-filter-long",
      ];
      for (const id of allFilterIds) {
        if (id === step.testId) continue;
        const other = screen.getByTestId(id);
        expect(other).toHaveAttribute("aria-pressed", "false");
        for (const cls of INACTIVE_PILL_CLASSES) {
          expect(other.className).toContain(cls);
        }
      }

      const panelIds = [
        "horizon-panel-short",
        "horizon-panel-medium",
        "horizon-panel-long",
      ];
      for (const panelId of panelIds) {
        if (step.expectedPanels.includes(panelId)) {
          expect(screen.getByTestId(panelId)).toBeInTheDocument();
        } else {
          expect(screen.queryByTestId(panelId)).not.toBeInTheDocument();
        }
      }

      expect(grid.className).toContain(step.expectedGrid);
    }
  });

  it("syncs Copy Horizons Markdown payload to the focused horizon and restores full matrix on All", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />);

    // Focus Long -> Copy emits single 6–12m row
    fireEvent.click(screen.getByTestId("horizon-filter-long"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("horizon-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenLastCalledWith(
      buildHorizonMatrixMarkdown(DIVERGENT_HORIZONS, "NVDA", "long"),
    );
    expect(copySpy.mock.calls[0][0]).toContain("| 6–12m |");
    expect(copySpy.mock.calls[0][0]).not.toContain("| 5d |");
    expect(copySpy.mock.calls[0][0]).not.toContain("| 1–3m |");

    // Return to All -> Copy emits complete 3-horizon matrix
    fireEvent.click(screen.getByTestId("horizon-filter-all"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("horizon-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(copySpy).toHaveBeenLastCalledWith(
      buildHorizonMatrixMarkdown(DIVERGENT_HORIZONS, "NVDA", "all"),
    );
  });

  it("resets Copied badge state and cancels pending copy timer immediately when switching focus", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />);

    const copyBtn = screen.getByTestId("horizon-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");

    clearTimeoutSpy.mockClear();
    fireEvent.click(screen.getByTestId("horizon-filter-short"));

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Horizons");
  });

  it("keeps horizon-save-note-btn saving the complete multi-horizon summary even while focused on 1 horizon", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    render(<HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />);

    fireEvent.click(screen.getByTestId("horizon-filter-short"));
    expect(screen.queryByTestId("horizon-panel-long")).not.toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("horizon-save-note-btn"));

    expect(soundSpy).toHaveBeenCalledWith("complete");
    const saved = getTickerNote("NVDA");
    expect(saved).not.toBeNull();
    expect(saved!.note).toBe(
      buildHorizonNoteSummary(DIVERGENT_HORIZONS, "NVDA"),
    );
    expect(saved!.note).toContain("5d:");
    expect(saved!.note).toContain("1–3m:");
    expect(saved!.note).toContain("6–12m:");
  });
});

// ── 5. Prop Transitions, Fallback Safety & Static Architecture Guard ─────────

describe("HorizonCard prop transitions, fallback safety, and zero-glass source guard", () => {
  it('automatically resets focus to "all" when ticker prop changes and syncs Copy Horizons to new ticker', async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(
      <HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />,
    );

    fireEvent.click(screen.getByTestId("horizon-filter-short"));
    expect(screen.getByTestId("horizon-filter-short")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByTestId("horizon-panel-long")).not.toBeInTheDocument();

    rerender(<HorizonCard ticker="0700.HK" horizons={HKEX_THREE_HORIZONS} />);

    expect(screen.getByTestId("horizon-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("horizon-panel-short")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-panel-medium")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-panel-long")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-panels-grid").className).toContain(
      "md:grid-cols-3",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("horizon-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledWith(
      buildHorizonMatrixMarkdown(HKEX_THREE_HORIZONS, "0700.HK", "all"),
    );
  });

  it('falls back cleanly to "all" when updated horizons prop removes the focused key or drops to 1 horizon', () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(
      <HorizonCard ticker="0700.HK" horizons={HKEX_THREE_HORIZONS} />,
    );

    fireEvent.click(screen.getByTestId("horizon-filter-medium"));
    expect(screen.getByTestId("horizon-panel-medium")).toBeInTheDocument();
    expect(screen.queryByTestId("horizon-panel-short")).not.toBeInTheDocument();

    // Remove medium key -> auto-fallback to All (2)
    rerender(<HorizonCard ticker="0700.HK" horizons={HKEX_TWO_HORIZONS} />);
    expect(screen.getByTestId("horizon-filter-all")).toHaveTextContent(
      "All (2)",
    );
    expect(screen.getByTestId("horizon-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("horizon-panel-short")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-panel-long")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-panels-grid").className).toContain(
      "md:grid-cols-2",
    );

    // Drop to 1 horizon -> strip unmounts, single panel stays visible
    rerender(
      <HorizonCard
        ticker="0700.HK"
        horizons={{ long: HKEX_TWO_HORIZONS.long }}
      />,
    );
    expect(screen.queryByTestId("horizon-focus-filter")).not.toBeInTheDocument();
    expect(screen.getByTestId("horizon-panel-long")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-panels-grid").className).toContain(
      "md:grid-cols-1",
    );
  });

  it("keeps per-horizon Ask Chat invalidation trigger functional on the focused panel while hiding filtered-out panels", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const chatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    render(<HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />);

    fireEvent.click(screen.getByTestId("horizon-filter-long"));
    expect(
      screen.queryByTestId("horizon-ask-invalidation-short"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("horizon-ask-invalidation-medium"),
    ).not.toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("horizon-ask-invalidation-long"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(chatSpy).toHaveBeenCalledWith({ ticker: "NVDA" });
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero setState in useEffect, and zero duplicate checkmarks in HorizonCalls.tsx", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const sourcePath = path.resolve(
      __dirname,
      "../components/HorizonCalls.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");

    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    expect(source).not.toContain("✓");

    // Ensure useEffect only handles mount/cleanup and never calls setFocusState
    const effectMatch = codeOnly.match(
      /React\.useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g,
    );
    expect(effectMatch).not.toBeNull();
    for (const block of effectMatch ?? []) {
      expect(block).not.toContain("setFocusState");
      expect(block).not.toContain("setCopiedScopeKey");
      expect(block).not.toContain("setSavedNoteScopeKey");
    }

    // Verify rendered DOM in active focus + Copied state also has zero glass/blur
    const { container } = render(
      <HorizonCard ticker="NVDA" horizons={DIVERGENT_HORIZONS} />,
    );
    fireEvent.click(screen.getByTestId("horizon-filter-medium"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("horizon-copy-btn"));
      await Promise.resolve();
    });

    expect(container.innerHTML).not.toMatch(/\bal-glass\b/);
    expect(container.innerHTML).not.toMatch(/\bbackdrop-blur\b/i);
  });
});
