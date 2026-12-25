/**
 * Unit & component tests for Milestone Cycle 175 Track 175A (166th Vitest Suite):
 * Live `/accuracy` SignalTypeBreakdownSection 3-Lens Sort (`Hit Rate %` / `Volume` / `A–Z`)
 * & 1-Click `Copy Breakdown` Markdown export.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AccuracyPage from "@/app/accuracy/page";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  AccuracyStats,
  ChiefVerdictAccuracy,
  SignalTypeBreakdown,
} from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/accuracy",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api", () => ({
  fetchAccuracyStats: vi.fn(),
  fetchChiefVerdictAccuracy: vi.fn(),
  fetchAblation: vi.fn(),
  fetchReports: vi.fn(),
  fetchReport: vi.fn(),
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignalPredictions: vi.fn(),
  fetchAgents: vi.fn(),
}));

const THREE_DISTINCT_LENS_TYPES: Record<string, SignalTypeBreakdown> = {
  media_narrative: { total: 14, correct: 7, accuracy_pct: 50.0 },
  technical_only: { total: 6, correct: 5, accuracy_pct: 83.3 },
  fundamental_shift: { total: 10, correct: 4, accuracy_pct: 40.0 },
  unused_zero_type: { total: 0, correct: 0, accuracy_pct: null },
};

function makeStats(
  bySignalType: Record<string, SignalTypeBreakdown> = THREE_DISTINCT_LENS_TYPES,
): AccuracyStats {
  return {
    total: 30,
    checked: 30,
    unchecked: 0,
    direction_correct: 16,
    direction_incorrect: 14,
    direction_accuracy_pct: 53.3,
    avg_absolute_error_pct: 2.4,
    by_signal_type: bySignalType,
  };
}

const SAMPLE_CHIEF_VERDICT: ChiefVerdictAccuracy = {
  total: 4,
  checked: 4,
  correct: 3,
  hit_rate: 0.75,
  buy_calls: 2,
  sell_calls: 1,
  hold_calls: 1,
  recent: [],
};

function setupMocks(
  bySignalType: Record<string, SignalTypeBreakdown> = THREE_DISTINCT_LENS_TYPES,
) {
  vi.mocked(api.fetchAccuracyStats).mockResolvedValue(makeStats(bySignalType));
  vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
    SAMPLE_CHIEF_VERDICT,
  );
  vi.mocked(api.fetchAblation).mockResolvedValue({
    total_reports_analyzed: 10,
    retry_rate_pct: 15.0,
    discrepancy_reduction_pct: 58.0,
    avg_citation_rate_pct: 90.0,
    summary_bullets: [],
  });
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 25,
  });
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 50,
  });
}

function renderAccuracyPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <AccuracyPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
  // Cycle 198 Track 198B tucks SignalTypeBreakdownSection inside the collapsible Deep Audit drawer
  fireEvent.click(screen.getByTestId("accuracy-deep-audit-toggle"));
  return utils;
}

function getRenderedSignalTypeRowKeys(): string[] {
  const section = screen.getByTestId("accuracy-page-signal-type-section");
  const rows = section.querySelectorAll<HTMLElement>(
    '[data-testid^="accuracy-page-signal-type-row-"]',
  );
  return Array.from(rows).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace(
      "accuracy-page-signal-type-row-",
      "",
    ),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  setupMocks();
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  vi.restoreAllMocks();
});

describe("Cycle 175 Track 175A: /accuracy SignalTypeBreakdownSection 3-Lens Sort & Copy Breakdown", () => {
  it("enforces strict Next.js 16 default-only export on app/accuracy/page.tsx", async () => {
    const pageModule = await import("@/app/accuracy/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");
  });

  it("renders accuracy-page-signal-type-section with live rows sorted by Hit Rate % descending by default and omits zero-total entries", async () => {
    renderAccuracyPage();

    const section = await screen.findByTestId(
      "accuracy-page-signal-type-section",
    );
    expect(section).toHaveTextContent("Hit rate by signal type");

    // Hit Rate % descending: technical_only (83.3%) -> media_narrative (50.0%) -> fundamental_shift (40.0%)
    expect(getRenderedSignalTypeRowKeys()).toEqual([
      "technical_only",
      "media_narrative",
      "fundamental_shift",
    ]);
    expect(
      screen.queryByTestId("accuracy-page-signal-type-row-unused_zero_type"),
    ).toBeNull();

    const techRow = screen.getByTestId(
      "accuracy-page-signal-type-row-technical_only",
    );
    expect(techRow).toHaveTextContent("technical only");
    expect(techRow).toHaveTextContent("Strong");
    expect(techRow).toHaveTextContent("83.3%");
    expect(techRow).toHaveTextContent("(5/6)");

    const mediaRow = screen.getByTestId(
      "accuracy-page-signal-type-row-media_narrative",
    );
    expect(mediaRow).toHaveTextContent("media narrative");
    expect(mediaRow).toHaveTextContent("Mid");
    expect(mediaRow).toHaveTextContent("50.0%");
    expect(mediaRow).toHaveTextContent("(7/14)");

    const fundRow = screen.getByTestId(
      "accuracy-page-signal-type-row-fundamental_shift",
    );
    expect(fundRow).toHaveTextContent("fundamental shift");
    expect(fundRow).toHaveTextContent("Weak");
    expect(fundRow).toHaveTextContent("40.0%");
    expect(fundRow).toHaveTextContent("(4/10)");
  });

  it("hides accuracy-page-type-sort-bar when only 1 signal type has total > 0 while keeping Copy Breakdown rendered", async () => {
    setupMocks({
      fundamental_shift: { total: 5, correct: 4, accuracy_pct: 80.0 },
      media_narrative: { total: 0, correct: 0, accuracy_pct: null },
    });

    renderAccuracyPage();

    const section = await screen.findByTestId(
      "accuracy-page-signal-type-section",
    );
    expect(getRenderedSignalTypeRowKeys()).toEqual(["fundamental_shift"]);
    expect(
      within(section).queryByTestId("accuracy-page-type-sort-bar"),
    ).toBeNull();
    expect(
      within(section).getByTestId("accuracy-page-copy-breakdown-btn"),
    ).toBeInTheDocument();
  });

  it("omits accuracy-page-signal-type-section cleanly when no signal type has total > 0", async () => {
    setupMocks({
      technical_only: { total: 0, correct: 0, accuracy_pct: null },
    });

    renderAccuracyPage();

    const kpiCards = await screen.findAllByTestId("accuracy-kpi-card");
    expect(kpiCards).toHaveLength(4);
    expect(
      screen.queryByTestId("accuracy-page-signal-type-section"),
    ).toBeNull();
  });

  it("renders the 3-lens role=group sort bar with print:hidden, aria-pressed, and mobile-safe classes when >= 2 signal types exist", async () => {
    renderAccuracyPage();

    const section = await screen.findByTestId(
      "accuracy-page-signal-type-section",
    );
    expect(section.className).toContain("min-w-0");
    expect(section.className).toContain("max-w-full");

    const sortBar = within(section).getByTestId("accuracy-page-type-sort-bar");
    expect(sortBar).toHaveAttribute("role", "group");
    expect(sortBar).toHaveAttribute("aria-label", "Sort signal type hit rates");
    expect(sortBar.className).toContain("al-print-hide");
    expect(sortBar.className).toContain("print:hidden");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).toContain("flex-wrap");

    const accBtn = within(sortBar).getByTestId(
      "accuracy-page-type-sort-accuracy",
    );
    const volBtn = within(sortBar).getByTestId("accuracy-page-type-sort-total");
    const alphaBtn = within(sortBar).getByTestId(
      "accuracy-page-type-sort-alpha",
    );

    expect(accBtn).toHaveTextContent("Hit Rate %");
    expect(volBtn).toHaveTextContent("Volume");
    expect(alphaBtn).toHaveTextContent("A–Z");

    expect(accBtn).toHaveAttribute("aria-pressed", "true");
    expect(volBtn).toHaveAttribute("aria-pressed", "false");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("applies exact brushed-gold Light/Dark active styling and solid neutral inactive styling across all 3 sort pills", async () => {
    renderAccuracyPage();

    const accBtn = await screen.findByTestId(
      "accuracy-page-type-sort-accuracy",
    );
    const volBtn = screen.getByTestId("accuracy-page-type-sort-total");
    const alphaBtn = screen.getByTestId("accuracy-page-type-sort-alpha");

    const activeTokens = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ];
    const inactiveTokens = [
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "text-slate-600",
      "hover:border-[var(--al-gold)]/60",
      "hover:text-slate-900",
      "dark:bg-[#0f172a]",
      "dark:text-slate-300",
      "dark:hover:text-white",
    ];

    for (const token of activeTokens) {
      expect(accBtn.className).toContain(token);
    }
    for (const token of inactiveTokens) {
      expect(volBtn.className).toContain(token);
      expect(alphaBtn.className).toContain(token);
    }

    fireEvent.click(volBtn);
    for (const token of activeTokens) {
      expect(volBtn.className).toContain(token);
    }
    for (const token of inactiveTokens) {
      expect(accBtn.className).toContain(token);
      expect(alphaBtn.className).toContain(token);
    }

    fireEvent.click(alphaBtn);
    for (const token of activeTokens) {
      expect(alphaBtn.className).toContain(token);
    }
    for (const token of inactiveTokens) {
      expect(accBtn.className).toContain(token);
      expect(volBtn.className).toContain(token);
    }
  });

  it("reorders accuracy-page-signal-type-row-* rows live across Volume, A–Z, and Hit Rate %", async () => {
    renderAccuracyPage();

    const accBtn = await screen.findByTestId(
      "accuracy-page-type-sort-accuracy",
    );
    const volBtn = screen.getByTestId("accuracy-page-type-sort-total");
    const alphaBtn = screen.getByTestId("accuracy-page-type-sort-alpha");

    // Default: Hit Rate % (83.3% -> 50.0% -> 40.0%)
    expect(getRenderedSignalTypeRowKeys()).toEqual([
      "technical_only",
      "media_narrative",
      "fundamental_shift",
    ]);

    // Volume (14 -> 10 -> 6)
    fireEvent.click(volBtn);
    expect(volBtn).toHaveAttribute("aria-pressed", "true");
    expect(accBtn).toHaveAttribute("aria-pressed", "false");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedSignalTypeRowKeys()).toEqual([
      "media_narrative",
      "fundamental_shift",
      "technical_only",
    ]);

    // A–Z (fundamental_shift -> media_narrative -> technical_only)
    fireEvent.click(alphaBtn);
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(volBtn).toHaveAttribute("aria-pressed", "false");
    expect(accBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedSignalTypeRowKeys()).toEqual([
      "fundamental_shift",
      "media_narrative",
      "technical_only",
    ]);

    // Back to Hit Rate %
    fireEvent.click(accBtn);
    expect(accBtn).toHaveAttribute("aria-pressed", "true");
    expect(getRenderedSignalTypeRowKeys()).toEqual([
      "technical_only",
      "media_narrative",
      "fundamental_shift",
    ]);
  });

  it("sorts mixed-case signal type keys case-insensitively and deterministically under A–Z", async () => {
    setupMocks({
      Zebra_Catalyst: { total: 4, correct: 4, accuracy_pct: 100.0 },
      alpha_earnings: { total: 6, correct: 3, accuracy_pct: 50.0 },
      Beta_Macro: { total: 8, correct: 6, accuracy_pct: 75.0 },
    });

    renderAccuracyPage();

    const alphaBtn = await screen.findByTestId("accuracy-page-type-sort-alpha");
    fireEvent.click(alphaBtn);

    expect(getRenderedSignalTypeRowKeys()).toEqual([
      "alpha_earnings",
      "Beta_Macro",
      "Zebra_Catalyst",
    ]);
  });

  it('plays playDeskSound("tick") on each sort pill click', async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAccuracyPage();
    soundSpy.mockClear();

    const volBtn = await screen.findByTestId("accuracy-page-type-sort-total");
    const alphaBtn = screen.getByTestId("accuracy-page-type-sort-alpha");
    const accBtn = screen.getByTestId("accuracy-page-type-sort-accuracy");

    fireEvent.click(volBtn);
    fireEvent.click(alphaBtn);
    fireEvent.click(accBtn);

    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(soundSpy).toHaveBeenNthCalledWith(1, "tick");
    expect(soundSpy).toHaveBeenNthCalledWith(2, "tick");
    expect(soundSpy).toHaveBeenNthCalledWith(3, "tick");
  });

  it("sorts null/pending accuracy_pct strictly last under Hit Rate % while preserving volume order under Volume", async () => {
    setupMocks({
      catalyst_pending: { total: 25, correct: 0, accuracy_pct: null },
      fundamental_shift: { total: 4, correct: 0, accuracy_pct: 0.0 },
      media_narrative: { total: 14, correct: 7, accuracy_pct: 50.0 },
      technical_only: { total: 6, correct: 5, accuracy_pct: 83.3 },
    });

    renderAccuracyPage();

    await screen.findByTestId("accuracy-page-signal-type-section");

    // Hit Rate %: 83.3 -> 50.0 -> 0.0 -> null (pending strictly last, even after 0.0%)
    expect(getRenderedSignalTypeRowKeys()).toEqual([
      "technical_only",
      "media_narrative",
      "fundamental_shift",
      "catalyst_pending",
    ]);

    const pendingRow = screen.getByTestId(
      "accuracy-page-signal-type-row-catalyst_pending",
    );
    expect(pendingRow).toHaveTextContent("pending");
    expect(pendingRow).toHaveTextContent("Pending");
    expect(pendingRow).toHaveTextContent("(0/25)");

    // Volume: 25 -> 14 -> 6 -> 4
    fireEvent.click(screen.getByTestId("accuracy-page-type-sort-total"));
    expect(getRenderedSignalTypeRowKeys()).toEqual([
      "catalyst_pending",
      "media_narrative",
      "technical_only",
      "fundamental_shift",
    ]);
  });

  it("tie-breaks equal accuracy_pct rows by higher volume descending under Hit Rate %", async () => {
    setupMocks({
      technical_only: { total: 4, correct: 3, accuracy_pct: 75.0 },
      fundamental_shift: { total: 12, correct: 9, accuracy_pct: 75.0 },
      media_narrative: { total: 8, correct: 6, accuracy_pct: 75.0 },
    });

    renderAccuracyPage();

    await screen.findByTestId("accuracy-page-signal-type-section");

    expect(getRenderedSignalTypeRowKeys()).toEqual([
      "fundamental_shift",
      "media_narrative",
      "technical_only",
    ]);
  });

  it("Copy Breakdown copies crisp Markdown table matching the current active sort order across Hit Rate %, Volume, and A–Z", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAccuracyPage();

    const copyBtn = await screen.findByTestId(
      "accuracy-page-copy-breakdown-btn",
    );

    // 1. Default: Hit Rate %
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const mdAcc = copySpy.mock.calls[0]?.[0] ?? "";
    expect(mdAcc).toContain("# MarketPulse Hit Rate by Signal Type");
    expect(mdAcc).toContain("**Sorted by:** Hit Rate %");
    expect(mdAcc).toContain(
      "| Signal Type | Hit Rate | Correct / Total | Tier |",
    );
    const accRows = mdAcc
      .split("\n")
      .filter(
        (line) =>
          line.startsWith("| ") &&
          !line.startsWith("| Signal Type ") &&
          !line.startsWith("| --- "),
      );
    expect(accRows).toEqual([
      "| technical only | 83.3% | 5/6 | Strong |",
      "| media narrative | 50.0% | 7/14 | Mid |",
      "| fundamental shift | 40.0% | 4/10 | Weak |",
    ]);

    // 2. Volume
    fireEvent.click(screen.getByTestId("accuracy-page-type-sort-total"));
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const mdVol = copySpy.mock.calls[1]?.[0] ?? "";
    expect(mdVol).toContain("**Sorted by:** Volume");
    const volRows = mdVol
      .split("\n")
      .filter(
        (line) =>
          line.startsWith("| ") &&
          !line.startsWith("| Signal Type ") &&
          !line.startsWith("| --- "),
      );
    expect(volRows).toEqual([
      "| media narrative | 50.0% | 7/14 | Mid |",
      "| fundamental shift | 40.0% | 4/10 | Weak |",
      "| technical only | 83.3% | 5/6 | Strong |",
    ]);

    // 3. A–Z
    fireEvent.click(screen.getByTestId("accuracy-page-type-sort-alpha"));
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const mdAlpha = copySpy.mock.calls[2]?.[0] ?? "";
    expect(mdAlpha).toContain("**Sorted by:** A–Z");
    const alphaRows = mdAlpha
      .split("\n")
      .filter(
        (line) =>
          line.startsWith("| ") &&
          !line.startsWith("| Signal Type ") &&
          !line.startsWith("| --- "),
      );
    expect(alphaRows).toEqual([
      "| fundamental shift | 40.0% | 4/10 | Weak |",
      "| media narrative | 50.0% | 7/14 | Mid |",
      "| technical only | 83.3% | 5/6 | Strong |",
    ]);
  });

  it("Copy Breakdown formats pending signal types and escapes pipe characters cleanly in Markdown", async () => {
    setupMocks({
      "macro|rates": { total: 5, correct: 4, accuracy_pct: 80.0 },
      catalyst_pending: { total: 9, correct: 0, accuracy_pct: null },
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    const copyBtn = await screen.findByTestId(
      "accuracy-page-copy-breakdown-btn",
    );
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("| macro\\|rates | 80.0% | 4/5 | Strong |");
    expect(md).toContain("| catalyst pending | pending | 0/9 | Pending |");
  });

  it("flips Copy Breakdown to solid emerald Copied with single Check SVG, zero duplicate ✓, plays tick, and resets after 1800ms", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAccuracyPage();
    soundSpy.mockClear();

    const copyBtn = await screen.findByTestId(
      "accuracy-page-copy-breakdown-btn",
    );
    expect(copyBtn).toHaveTextContent("Copy Breakdown");
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn.textContent?.trim()).toBe("Copied");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(copyBtn.className).toContain("bg-emerald-600");
      expect(copyBtn.className).toContain("border-emerald-600");
      expect(copyBtn.className).toContain("text-white");

      // Still Copied at 1750ms
      act(() => {
        vi.advanceTimersByTime(1750);
      });
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn.textContent?.trim()).toBe("Copied");

      // Resets right after 1800ms
      act(() => {
        vi.advanceTimersByTime(60);
      });
      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn.textContent?.trim()).toBe("Copy Breakdown");
    } finally {
      vi.useRealTimers();
    }
  });

  it("synchronously clears Copied feedback and cancels the pending 1800ms reset timer when switching sort pills", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAccuracyPage();

    const copyBtn = await screen.findByTestId(
      "accuracy-page-copy-breakdown-btn",
    );

    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn.textContent?.trim()).toBe("Copied");

      clearTimeoutSpy.mockClear();
      fireEvent.click(screen.getByTestId("accuracy-page-type-sort-total"));

      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn.textContent?.trim()).toBe("Copy Breakdown");
      expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);

      // Advancing past 1800ms leaves clean reset state with zero errors
      expect(() => {
        act(() => {
          vi.advanceTimersByTime(3000);
        });
      }).not.toThrow();
      expect(copyBtn).toHaveAttribute("data-copied", "false");
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores a stale in-flight Copy Breakdown promise that resolves after switching sort mode", async () => {
    let resolveCopy: ((value: boolean) => void) | null = null;
    vi.spyOn(tearSheet, "copyTextToClipboard").mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolveCopy = resolve;
        }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAccuracyPage();

    const copyBtn = await screen.findByTestId(
      "accuracy-page-copy-breakdown-btn",
    );

    // Start copy while on Hit Rate %, before promise settles switch to A–Z
    fireEvent.click(copyBtn);
    soundSpy.mockClear();

    fireEvent.click(screen.getByTestId("accuracy-page-type-sort-alpha"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Resolve stale clipboard promise
    soundSpy.mockClear();
    await act(async () => {
      resolveCopy?.(true);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.textContent?.trim()).toBe("Copy Breakdown");
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("handles clipboard false return and rejected promise cleanly, and clears the pending 1800ms timer on unmount", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard permission denied"))
      .mockResolvedValueOnce(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { unmount } = renderAccuracyPage();
    soundSpy.mockClear();

    const copyBtn = await screen.findByTestId(
      "accuracy-page-copy-breakdown-btn",
    );

    // 1. Clipboard returns false -> stays Copy Breakdown, no tick
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.textContent?.trim()).toBe("Copy Breakdown");
    expect(soundSpy).not.toHaveBeenCalled();

    // 2. Clipboard rejects -> caught cleanly, stays Copy Breakdown, no tick
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.textContent?.trim()).toBe("Copy Breakdown");
    expect(soundSpy).not.toHaveBeenCalled();

    // 3. Clipboard resolves true -> flips to Copied, then unmount cancels pending 1800ms timer
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveAttribute("data-copied", "true");

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      expect(() => {
        act(() => {
          vi.advanceTimersByTime(3000);
        });
      }).not.toThrow();
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces static source and DOM guards: zero .al-glass, zero backdrop-blur, zero duplicate ✓, reused sortAccuracyBySignalType, and zero setState in useEffect", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    renderAccuracyPage();

    const section = await screen.findByTestId(
      "accuracy-page-signal-type-section",
    );
    fireEvent.click(screen.getByTestId("accuracy-page-type-sort-total"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-page-copy-breakdown-btn"));
      await Promise.resolve();
    });

    expect(section.querySelector(".al-glass")).toBeNull();
    expect(section.innerHTML).not.toContain("al-glass");
    expect(section.innerHTML).not.toContain("backdrop-blur");
    expect(section.textContent).not.toContain("✓");

    const pagePath = path.resolve(__dirname, "../app/accuracy/page.tsx");
    const source = fs.readFileSync(pagePath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toContain("✓");
    expect(source).toContain("sortAccuracyBySignalType");

    const useEffectBlocks =
      source.match(/useEffect\s*\([\s\S]*?,\s*\[[^\]]*\]\s*,?\s*\)/g) ?? [];
    expect(useEffectBlocks.length).toBeGreaterThan(0);
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset(?:SortMode|CopiedBreakdown)\s*\(/);
    }
  });
});
