/**
 * Unit & component tests for Cycle 158 Track 158A:
 * Pure `sortPrivateNotebookEntries` helper & interactive Notebook Sort Pill Bar
 * (`Newest`, `A–Z`, `Pinned First`, `Longest`) in `ProfileNotebookCard.tsx`.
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ProfileNotebookCard,
  sortPrivateNotebookEntries,
  type NotebookSortMode,
} from "@/components/ProfileNotebookCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  saveTickerNote,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
}));

function getRenderedRowTickers(): string[] {
  return screen
    .getAllByRole("listitem")
    .map((el) => (el.getAttribute("data-testid") ?? "").replace("notebook-row-", ""));
}

beforeEach(() => {
  window.localStorage.clear();
  clearTickerNotes();
  clearPortfolioState();
  clearPinnedTickers();
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766500000,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  clearTickerNotes();
  clearPortfolioState();
  clearPinnedTickers();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests for sortPrivateNotebookEntries (8 tests) ──────────────

describe("sortPrivateNotebookEntries pure helper", () => {
  const sampleEntries: readonly TickerNoteEntry[] = [
    {
      ticker: "NVDA",
      note: "Short note",
      updatedAt: "2026-12-21T10:00:00.000Z",
    },
    {
      ticker: "0700.HK",
      note: "Core HKEX internet compounder — accumulate on pullbacks toward 50d SMA support.",
      updatedAt: "2026-12-23T09:00:00.000Z",
    },
    {
      ticker: "LLY",
      note: "GLP-1 pipeline leader with strong margin expansion.",
      updatedAt: "2026-12-22T14:00:00.000Z",
    },
    {
      ticker: "9988.HK",
      note: "Cloud AI inflection watch.",
      updatedAt: "2026-12-24T08:30:00.000Z",
    },
  ];

  it('sorts entries by updatedAt descending in "newest" mode', () => {
    const result = sortPrivateNotebookEntries(sampleEntries, "newest", new Set());
    expect(result.map((e) => e.ticker)).toEqual([
      "9988.HK",
      "0700.HK",
      "LLY",
      "NVDA",
    ]);
  });

  it('sorts entries alphabetically by ticker (A–Z) in "alpha" mode', () => {
    const result = sortPrivateNotebookEntries(sampleEntries, "alpha", new Set());
    expect(result.map((e) => e.ticker)).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
      "NVDA",
    ]);
  });

  it('places pinned tickers first in "pinned" mode ordered newest-first within each group', () => {
    // Include unpadded HKEX pin "700.HK" alongside US pin "NVDA"
    const pinned = new Set(["NVDA", "700.HK"]);
    const result = sortPrivateNotebookEntries(sampleEntries, "pinned", pinned);
    // Pinned: 0700.HK (Dec 23) before NVDA (Dec 21); Unpinned: 9988.HK (Dec 24) before LLY (Dec 22)
    expect(result.map((e) => e.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "9988.HK",
      "LLY",
    ]);
  });

  it('falls back to newest-descending order in "pinned" mode when no tickers are pinned', () => {
    const result = sortPrivateNotebookEntries(sampleEntries, "pinned", new Set());
    expect(result.map((e) => e.ticker)).toEqual([
      "9988.HK",
      "0700.HK",
      "LLY",
      "NVDA",
    ]);
  });

  it('sorts entries by descending trimmed note length in "longest" mode', () => {
    const paddedEntries: TickerNoteEntry[] = [
      {
        ticker: "AAPL",
        note: "          tiny          ", // trimmed length 4
        updatedAt: "2026-12-24T10:00:00.000Z",
      },
      {
        ticker: "0700.HK",
        note: "Medium thesis note for Tencent", // trimmed length 30
        updatedAt: "2026-12-22T10:00:00.000Z",
      },
      {
        ticker: "NVDA",
        note: "Comprehensive semiconductor AI infrastructure thesis with strict 50d SMA risk control.", // trimmed length 86
        updatedAt: "2026-12-21T10:00:00.000Z",
      },
    ];
    const result = sortPrivateNotebookEntries(paddedEntries, "longest", new Set());
    expect(result.map((e) => e.ticker)).toEqual(["NVDA", "0700.HK", "AAPL"]);
  });

  it("applies deterministic tie-breaking (newest updatedAt descending, then ticker A–Z) across modes", () => {
    const tiedEntries: TickerNoteEntry[] = [
      {
        ticker: "MSFT",
        note: "1234567890", // len 10, older
        updatedAt: "2026-12-20T09:00:00.000Z",
      },
      {
        ticker: "NVDA",
        note: "abcdefghij", // len 10, same newest ts as AAPL
        updatedAt: "2026-12-24T09:00:00.000Z",
      },
      {
        ticker: "AAPL",
        note: "klmnopqrst", // len 10, same newest ts as NVDA -> A–Z wins
        updatedAt: "2026-12-24T09:00:00.000Z",
      },
    ];

    expect(
      sortPrivateNotebookEntries(tiedEntries, "newest", new Set()).map(
        (e) => e.ticker,
      ),
    ).toEqual(["AAPL", "NVDA", "MSFT"]);

    expect(
      sortPrivateNotebookEntries(tiedEntries, "longest", new Set()).map(
        (e) => e.ticker,
      ),
    ).toEqual(["AAPL", "NVDA", "MSFT"]);

    expect(
      sortPrivateNotebookEntries(
        tiedEntries,
        "pinned",
        new Set(["NVDA", "AAPL"]),
      ).map((e) => e.ticker),
    ).toEqual(["AAPL", "NVDA", "MSFT"]);
  });

  it("handles empty and singleton arrays cleanly and always returns a fresh array reference", () => {
    const empty: TickerNoteEntry[] = [];
    const emptyRes = sortPrivateNotebookEntries(empty, "newest", new Set());
    expect(emptyRes).toEqual([]);
    expect(emptyRes).not.toBe(empty);

    const single: TickerNoteEntry[] = [
      {
        ticker: "0700.HK",
        note: "Only note",
        updatedAt: "2026-12-24T09:00:00.000Z",
      },
    ];
    const singleRes = sortPrivateNotebookEntries(single, "alpha", new Set());
    expect(singleRes).toEqual(single);
    expect(singleRes).not.toBe(single);
  });

  it("never mutates frozen input arrays or frozen entry objects across every sort mode", () => {
    const frozenInput = Object.freeze([
      Object.freeze({
        ticker: "NVDA",
        note: "Short",
        updatedAt: "2026-12-21T09:00:00.000Z",
      }),
      Object.freeze({
        ticker: "0700.HK",
        note: "A much longer HKEX thesis note for Tencent Holdings",
        updatedAt: "2026-12-23T09:00:00.000Z",
      }),
      Object.freeze({
        ticker: "AAPL",
        note: "Medium thesis note",
        updatedAt: "2026-12-22T09:00:00.000Z",
      }),
    ]);
    const pinned = new Set(["NVDA"]);
    const modes: readonly NotebookSortMode[] = [
      "newest",
      "alpha",
      "pinned",
      "longest",
    ];

    for (const mode of modes) {
      const sorted = sortPrivateNotebookEntries(frozenInput, mode, pinned);
      expect(sorted).not.toBe(frozenInput);
      expect(frozenInput.map((e) => e.ticker)).toEqual([
        "NVDA",
        "0700.HK",
        "AAPL",
      ]);
    }
  });
});

// ── 2. Component Tests for Notebook Sort Pill Bar (10 tests) ─────────────────

describe("ProfileNotebookCard interactive sort pill bar", () => {
  it("hides notebook-sort-bar when 0 or 1 note is saved", () => {
    render(<ProfileNotebookCard />);
    expect(screen.queryByTestId("notebook-sort-bar")).toBeNull();

    act(() => {
      saveTickerNote(
        "NVDA",
        "Single note only",
        new Date("2026-12-23T09:00:00.000Z"),
      );
    });
    expect(screen.queryByTestId("notebook-sort-bar")).toBeNull();
  });

  it("renders notebook-sort-bar with Sort label and all 4 pills when 2+ HKEX & US notes exist", () => {
    saveTickerNote(
      "0700.HK",
      "Core HKEX internet compounder",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "AI data-center GPU franchise",
      new Date("2026-12-22T09:00:00.000Z"),
    );

    render(<ProfileNotebookCard />);

    const sortBar = screen.getByTestId("notebook-sort-bar");
    expect(sortBar).toBeInTheDocument();
    expect(within(sortBar).getByText("Sort")).toBeInTheDocument();

    expect(screen.getByTestId("notebook-sort-newest")).toHaveTextContent(
      "Newest",
    );
    expect(screen.getByTestId("notebook-sort-alpha")).toHaveTextContent("A–Z");
    expect(screen.getByTestId("notebook-sort-pinned")).toHaveTextContent(
      "Pinned First",
    );
    expect(screen.getByTestId("notebook-sort-longest")).toHaveTextContent(
      "Longest",
    );
  });

  it("defaults to Newest active with aria-pressed='true', brushed-gold light/dark tokens, and solid editorial inactive pills", () => {
    saveTickerNote("0700.HK", "HKEX leader", new Date("2026-12-23T09:00:00.000Z"));
    saveTickerNote("NVDA", "US leader", new Date("2026-12-22T09:00:00.000Z"));

    render(<ProfileNotebookCard />);

    const newestBtn = screen.getByTestId("notebook-sort-newest");
    const alphaBtn = screen.getByTestId("notebook-sort-alpha");
    const pinnedBtn = screen.getByTestId("notebook-sort-pinned");
    const longestBtn = screen.getByTestId("notebook-sort-longest");

    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(newestBtn.className).toContain("border-[var(--al-gold)]");
    expect(newestBtn.className).toContain("bg-[#fef9eb]");
    expect(newestBtn.className).toContain("text-[#7c5a00]");
    expect(newestBtn.className).toContain("dark:bg-[#241d0c]");
    expect(newestBtn.className).toContain("dark:text-[#f5d57a]");

    for (const inactive of [alphaBtn, pinnedBtn, longestBtn]) {
      expect(inactive).toHaveAttribute("aria-pressed", "false");
      expect(inactive.className).toContain("border-[var(--al-outline)]");
      expect(inactive.className).toContain("bg-white");
      expect(inactive.className).toContain("text-[var(--al-on-surface-muted)]");
      expect(inactive.className).toContain("hover:border-[var(--al-gold)]/50");
      expect(inactive.className).toContain("dark:bg-[#161e2e]");
    }
  });

  it("reorders rendered note cards accurately across A–Z, Pinned First, Longest, and back to Newest", () => {
    saveTickerNote(
      "NVDA",
      "Short US note",
      new Date("2026-12-21T09:00:00.000Z"),
    );
    saveTickerNote(
      "0700.HK",
      "Longer HKEX core compounder thesis note with clear HK$480 accumulation trigger and stop discipline.",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "Medium healthcare compounder thesis note.",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "9988.HK",
      "Brief cloud note",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    togglePinnedTicker("NVDA");
    togglePinnedTicker("9988.HK");

    render(<ProfileNotebookCard />);

    // Default Newest: LLY (Dec 24), 9988.HK (Dec 23), 0700.HK (Dec 22), NVDA (Dec 21)
    expect(getRenderedRowTickers()).toEqual([
      "LLY",
      "9988.HK",
      "0700.HK",
      "NVDA",
    ]);

    // A–Z: 0700.HK, 9988.HK, LLY, NVDA
    fireEvent.click(screen.getByTestId("notebook-sort-alpha"));
    expect(screen.getByTestId("notebook-sort-alpha")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("notebook-sort-newest")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(getRenderedRowTickers()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
      "NVDA",
    ]);

    // Pinned First: pinned (9988.HK Dec 23, NVDA Dec 21) then unpinned (LLY Dec 24, 0700.HK Dec 22)
    fireEvent.click(screen.getByTestId("notebook-sort-pinned"));
    expect(screen.getByTestId("notebook-sort-pinned")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getRenderedRowTickers()).toEqual([
      "9988.HK",
      "NVDA",
      "LLY",
      "0700.HK",
    ]);

    // Longest: 0700.HK (98), LLY (41), 9988.HK (16), NVDA (13)
    fireEvent.click(screen.getByTestId("notebook-sort-longest"));
    expect(screen.getByTestId("notebook-sort-longest")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getRenderedRowTickers()).toEqual([
      "0700.HK",
      "LLY",
      "9988.HK",
      "NVDA",
    ]);

    // Back to Newest
    fireEvent.click(screen.getByTestId("notebook-sort-newest"));
    expect(screen.getByTestId("notebook-sort-newest")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getRenderedRowTickers()).toEqual([
      "LLY",
      "9988.HK",
      "0700.HK",
      "NVDA",
    ]);
  });

  it('fires playDeskSound("tick") only on inactive sort pill clicks and stays silent when re-clicking the active pill', () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote("0700.HK", "HKEX note", new Date("2026-12-23T09:00:00.000Z"));
    saveTickerNote("NVDA", "US note", new Date("2026-12-22T09:00:00.000Z"));

    render(<ProfileNotebookCard />);
    soundSpy.mockClear();

    // Re-clicking already-active Newest pill is completely silent
    fireEvent.click(screen.getByTestId("notebook-sort-newest"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Clicking inactive A–Z pill fires tick once
    fireEvent.click(screen.getByTestId("notebook-sort-alpha"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Re-clicking active A–Z pill is silent
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("notebook-sort-alpha"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Clicking inactive Longest pill fires tick once
    fireEvent.click(screen.getByTestId("notebook-sort-longest"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("composes active sort cleanly with All, HKEX, US, In Book, and Pinned filters", () => {
    saveTickerNote(
      "9988.HK",
      "Short cloud note",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "0700.HK",
      "Detailed Tencent gaming and WeChat cash-flow compounding note",
      new Date("2026-12-21T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "Short GPU note",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "AAPL",
      "Detailed Apple ecosystem services and capital return note",
      new Date("2026-12-22T09:00:00.000Z"),
    );

    upsertPortfolioHolding({
      ticker: "9988.HK",
      shares: 100,
      avgCost: 85,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 10,
      avgCost: 220,
      currency: "USD",
    });

    togglePinnedTicker("0700.HK");
    togglePinnedTicker("NVDA");
    togglePinnedTicker("AAPL");

    render(<ProfileNotebookCard />);

    // Activate A–Z sort
    fireEvent.click(screen.getByTestId("notebook-sort-alpha"));
    expect(getRenderedRowTickers()).toEqual([
      "0700.HK",
      "9988.HK",
      "AAPL",
      "NVDA",
    ]);

    // HKEX + A–Z
    fireEvent.click(screen.getByTestId("notebook-filter-hk"));
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "9988.HK"]);

    // US + A–Z
    fireEvent.click(screen.getByTestId("notebook-filter-us"));
    expect(getRenderedRowTickers()).toEqual(["AAPL", "NVDA"]);

    // In Book + Longest (AAPL note is longer than 9988.HK)
    fireEvent.click(screen.getByTestId("notebook-filter-in-book"));
    fireEvent.click(screen.getByTestId("notebook-sort-longest"));
    expect(getRenderedRowTickers()).toEqual(["AAPL", "9988.HK"]);

    // Pinned + Longest (0700.HK > AAPL > NVDA)
    fireEvent.click(screen.getByTestId("notebook-filter-pinned"));
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "AAPL", "NVDA"]);

    // Back to All preserves Longest sort
    fireEvent.click(screen.getByTestId("notebook-filter-all"));
    expect(getRenderedRowTickers()).toEqual([
      "0700.HK",
      "AAPL",
      "9988.HK",
      "NVDA",
    ]);
  });

  it("composes active sort cleanly with instant search input filtering", () => {
    saveTickerNote(
      "NVDA",
      "AI chip moat",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "0700.HK",
      "AI gaming and cloud moat with very detailed long-term valuation guardrails",
      new Date("2026-12-21T09:00:00.000Z"),
    );
    saveTickerNote(
      "MSFT",
      "AI enterprise software moat with strong cash flow",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "Healthcare obesity franchise",
      new Date("2026-12-23T09:00:00.000Z"),
    );

    render(<ProfileNotebookCard />);

    fireEvent.change(screen.getByTestId("notebook-search-input"), {
      target: { value: "AI" },
    });
    // Default Newest among AI matches: NVDA, MSFT, 0700.HK
    expect(getRenderedRowTickers()).toEqual(["NVDA", "MSFT", "0700.HK"]);

    // Switch to A–Z while search stays active
    fireEvent.click(screen.getByTestId("notebook-sort-alpha"));
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "MSFT", "NVDA"]);

    // Switch to Longest while search stays active
    fireEvent.click(screen.getByTestId("notebook-sort-longest"));
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "MSFT", "NVDA"]);
  });

  it("exports Markdown via notebook-copy-btn and Download (.md) in the active sorted order", async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    let capturedBlobText = "";
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        // Capture serialized markdown payload from Blob via Blob.prototype.text or constructor check
        void (obj as Blob).text().then((txt) => {
          capturedBlobText = txt;
        });
        return "blob:mock-sorted-md";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    const fixedNow = new Date("2026-12-24T10:00:00.000Z");
    saveTickerNote(
      "NVDA",
      "Short note",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "0700.HK",
      "Very detailed HKEX investment thesis covering buyback yield and gaming recovery",
      new Date("2026-12-21T09:00:00.000Z"),
    );
    saveTickerNote(
      "AAPL",
      "Medium Apple ecosystem note",
      new Date("2026-12-22T09:00:00.000Z"),
    );

    try {
      render(<ProfileNotebookCard now={fixedNow} />);

      // Switch to Longest: 0700.HK -> AAPL -> NVDA (opposite of Newest!)
      fireEvent.click(screen.getByTestId("notebook-sort-longest"));
      expect(getRenderedRowTickers()).toEqual(["0700.HK", "AAPL", "NVDA"]);

      await act(async () => {
        fireEvent.click(screen.getByTestId("notebook-copy-btn"));
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const copiedMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      const idxHk = copiedMd.indexOf("| 0700.HK |");
      const idxAapl = copiedMd.indexOf("| AAPL |");
      const idxNvda = copiedMd.indexOf("| NVDA |");
      expect(idxHk).toBeGreaterThan(-1);
      expect(idxAapl).toBeGreaterThan(idxHk);
      expect(idxNvda).toBeGreaterThan(idxAapl);

      // Download (.md) also follows active Longest sort order
      fireEvent.click(screen.getByTestId("notebook-download-md-btn"));
      await waitFor(() => {
        expect(capturedBlobText).toContain("| 0700.HK |");
      });
      expect(capturedBlobText.indexOf("| 0700.HK |")).toBeLessThan(
        capturedBlobText.indexOf("| AAPL |"),
      );
      expect(capturedBlobText.indexOf("| AAPL |")).toBeLessThan(
        capturedBlobText.indexOf("| NVDA |"),
      );
    } finally {
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("launches Blitz Noted in the active sorted order", async () => {
    saveTickerNote(
      "NVDA",
      "Newest US note",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "0700.HK",
      "Oldest HKEX note",
      new Date("2026-12-21T09:00:00.000Z"),
    );
    saveTickerNote(
      "AAPL",
      "Middle US note",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    togglePinnedTicker("AAPL");

    render(<ProfileNotebookCard />);

    // Sort Pinned First -> AAPL first, then NVDA (Dec 24), then 0700.HK (Dec 21)
    fireEvent.click(screen.getByTestId("notebook-sort-pinned"));
    fireEvent.click(screen.getByTestId("notebook-blitz-btn"));

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "AAPL" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "ArrowRight" });
    await waitFor(() => {
      expect(
        within(drawer).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
    });
  });

  it("enforces print:hidden, mobile-safe wrapping, zero .al-glass, zero backdrop-blur, and zero duplicate checkmarks", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/ProfileNotebookCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    saveTickerNote("0700.HK", "Core HKEX holding", new Date("2026-12-23T09:00:00.000Z"));
    saveTickerNote("NVDA", "Core US AI holding", new Date("2026-12-22T09:00:00.000Z"));

    const { container } = render(<ProfileNotebookCard />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    const sortBar = screen.getByTestId("notebook-sort-bar");
    expect(sortBar.className).toContain("print:hidden");
    expect(sortBar.className).toContain("al-print-hide");
    expect(sortBar.className).toContain("flex");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).toContain("flex-wrap");

    for (const id of ["newest", "alpha", "pinned", "longest"] as const) {
      const btn = screen.getByTestId(`notebook-sort-${id}`);
      expect(btn.className).toContain("print:hidden");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("whitespace-nowrap");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.textContent ?? "").not.toContain("✓");
    }

    for (const el of container.querySelectorAll("button, span")) {
      if (el.querySelector("svg")) {
        expect(el.textContent ?? "").not.toContain("✓");
      }
    }
  });
});
