/**
 * Unit & integration tests for Cycle 90 Track 90B:
 * Centralized Private Investment Notebook Manager (`ProfileNotebookCard.tsx`)
 * mounted on `/profile` (`#private-notebook`, directly above `WorkspaceBackupCard`).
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildPrivateNotebookMarkdown,
  downloadPrivateNotebookMarkdown,
  NOTEBOOK_TEMPLATE_CHIPS,
  ProfileNotebookCard,
} from "@/components/ProfileNotebookCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  readPinnedTickers,
  removePinnedTicker,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  removePortfolioHolding,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  readTickerNotes,
  removeTickerNote,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMe: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
  updateMe: vi.fn(),
}));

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

// ── 1. Empty State & Quick Add with HKEX Normalization ───────────────────────

describe("ProfileNotebookCard empty state & Quick Add form", () => {
  it("renders calm empty state with solid .al-magnetic-card (zero .al-glass), normalizes bare HKEX code 700 -> 0700.HK on Quick Add, plays complete cue, and clears inputs", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const fixedNow = new Date("2026-12-23T09:15:00.000Z");

    render(<ProfileNotebookCard now={fixedNow} />);

    const card = screen.getByTestId("profile-notebook-card");
    expect(card).toHaveAttribute("id", "private-notebook");
    expect(card.className).toContain("al-magnetic-card");
    expect(card.className).toContain("scroll-mt-24");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    expect(card).toHaveTextContent("Private Investment Notebook");
    expect(screen.getByTestId("notebook-count-badge")).toHaveTextContent(
      "0 saved",
    );
    expect(screen.getByTestId("notebook-empty-state")).toHaveTextContent(
      "No private ticker notes yet — add one above or from any Decision Desk jump bar.",
    );

    // Header export/clear controls and search input are hidden when 0 notes exist
    expect(screen.queryByTestId("notebook-copy-btn")).toBeNull();
    expect(screen.queryByTestId("notebook-clear-all-btn")).toBeNull();
    expect(screen.queryByTestId("notebook-search-input")).toBeNull();

    // Quick Add form has print:hidden and proper placeholders / maxLength
    const addForm = screen.getByTestId("notebook-add-form");
    expect(addForm.className).toContain("print:hidden");

    const tickerInput = screen.getByTestId(
      "notebook-add-ticker",
    ) as HTMLInputElement;
    const textInput = screen.getByTestId(
      "notebook-add-text",
    ) as HTMLInputElement;
    const submitBtn = screen.getByTestId("notebook-add-submit");

    expect(tickerInput).toHaveAttribute("placeholder", "NVDA or 700");
    expect(textInput).toHaveAttribute(
      "placeholder",
      "Private entry trigger, thesis, or anti-panic rule...",
    );
    expect(textInput).toHaveAttribute(
      "maxlength",
      String(TICKER_NOTE_MAX_LENGTH),
    );
    expect(submitBtn).toBeDisabled();

    // Enter bare HKEX code "700" and thesis reminder
    fireEvent.change(tickerInput, { target: { value: "700" } });
    fireEvent.change(textInput, {
      target: { value: "Accumulate on pullback toward HK$480 support" },
    });
    expect(submitBtn).not.toBeDisabled();

    fireEvent.submit(addForm);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(tickerInput.value).toBe("");
    expect(textInput.value).toBe("");

    // Normalized to 0700.HK in store and rendered ledger
    expect(readTickerNotes()["0700.HK"]?.note).toBe(
      "Accumulate on pullback toward HK$480 support",
    );
    expect(screen.getByTestId("notebook-count-badge")).toHaveTextContent(
      "1 saved",
    );
    expect(screen.queryByTestId("notebook-empty-state")).toBeNull();

    const hkRow = screen.getByTestId("notebook-row-0700.HK");
    expect(hkRow).toHaveTextContent("0700.HK");
    expect(screen.getByTestId("notebook-market-0700.HK")).toHaveTextContent(
      "HKEX",
    );
    expect(hkRow).toHaveTextContent(
      "Accumulate on pullback toward HK$480 support",
    );
    expect(hkRow).toHaveTextContent("2026-12-23");

    // Desk link routes cleanly with zero nested interactive controls
    const deskLink = screen.getByTestId("notebook-desk-link-0700.HK");
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(deskLink).toHaveTextContent("Desk →");
    expect(deskLink.querySelector("button")).toBeNull();

    // Header Copy & Clear All buttons now appear with print:hidden, while search stays hidden at 1 note
    expect(screen.getByTestId("notebook-copy-btn").className).toContain(
      "print:hidden",
    );
    expect(screen.getByTestId("notebook-clear-all-btn").className).toContain(
      "print:hidden",
    );
    expect(screen.queryByTestId("notebook-search-input")).toBeNull();
  });
});

// ── 2. Sorting, Market Tags & Live Search Filtering ──────────────────────────

describe("ProfileNotebookCard sorting & live search filtering", () => {
  it("sorts notes by updatedAt descending, shows search when >= 2 notes exist, filters by ticker/HKEX code/keyword, and clears cleanly", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote(
      "NVDA",
      "Wait for 20d SMA retest before adding",
      new Date("2026-12-21T10:00:00.000Z"),
    );
    saveTickerNote(
      "0700.HK",
      "Core China tech compounder — hold through noise",
      new Date("2026-12-23T08:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "Anti-panic rule: keep size under 1% risk cap",
      new Date("2026-12-22T14:00:00.000Z"),
    );

    render(<ProfileNotebookCard />);

    expect(screen.getByTestId("notebook-count-badge")).toHaveTextContent(
      "3 saved",
    );

    // Verify descending updatedAt order: 0700.HK (Dec 23), LLY (Dec 22), NVDA (Dec 21)
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((el) => el.getAttribute("data-testid"))).toEqual([
      "notebook-row-0700.HK",
      "notebook-row-LLY",
      "notebook-row-NVDA",
    ]);

    expect(screen.getByTestId("notebook-market-0700.HK")).toHaveTextContent(
      "HKEX",
    );
    expect(screen.getByTestId("notebook-market-LLY")).toHaveTextContent("US");
    expect(screen.getByTestId("notebook-market-NVDA")).toHaveTextContent("US");

    // Search input appears when >= 2 notes
    const searchInput = screen.getByTestId(
      "notebook-search-input",
    ) as HTMLInputElement;
    expect(searchInput.closest("div")?.className).toContain("print:hidden");

    // 1. Filter by keyword in note text
    fireEvent.change(searchInput, { target: { value: "anti-panic" } });
    expect(screen.queryByTestId("notebook-row-0700.HK")).toBeNull();
    expect(screen.getByTestId("notebook-row-LLY")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-NVDA")).toBeNull();

    // 2. Filter by bare HKEX numeric code ("700" -> matches "0700.HK")
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-LLY")).toBeNull();
    expect(screen.queryByTestId("notebook-row-NVDA")).toBeNull();

    // 3. No-match filter displays calm empty search state
    fireEvent.change(searchInput, { target: { value: "nonexistent-xyz" } });
    expect(screen.getByTestId("notebook-search-empty")).toHaveTextContent(
      /No notes matching.*nonexistent-xyz/i,
    );

    // 4. Click clear × button restores all 3 rows and fires tick cue
    soundSpy.mockClear();
    const clearSearchBtn = screen.getByTestId("notebook-search-clear");
    fireEvent.click(clearSearchBtn);
    expect(searchInput.value).toBe("");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });
});

// ── 3. Inline Edit (Enter/Escape) & Delete ───────────────────────────────────

describe("ProfileNotebookCard inline Edit & Delete", () => {
  it("supports inline Edit (Escape cancels cleanly, Enter saves with complete cue) and single-row Delete with tick cue", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const fixedNow = new Date("2026-12-23T12:00:00.000Z");

    saveTickerNote("NVDA", "Initial NVDA thesis", fixedNow);
    saveTickerNote("9988.HK", "Watch cloud margin inflection", fixedNow);

    render(<ProfileNotebookCard now={fixedNow} />);

    // 1. Open inline edit on NVDA, type temporary text, then press Escape -> cancels untouched
    fireEvent.click(screen.getByTestId("notebook-edit-btn-NVDA"));
    const editInput = screen.getByTestId(
      "notebook-edit-input-NVDA",
    ) as HTMLInputElement;
    expect(editInput.value).toBe("Initial NVDA thesis");

    fireEvent.change(editInput, { target: { value: "Draft to discard" } });
    fireEvent.keyDown(editInput, { key: "Escape" });

    expect(screen.queryByTestId("notebook-edit-input-NVDA")).toBeNull();
    expect(screen.getByTestId("notebook-row-NVDA")).toHaveTextContent(
      "Initial NVDA thesis",
    );
    expect(readTickerNotes().NVDA?.note).toBe("Initial NVDA thesis");

    // 2. Open inline edit again, update text, and press Enter -> saves & plays complete cue
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("notebook-edit-btn-NVDA"));
    const editInput2 = screen.getByTestId(
      "notebook-edit-input-NVDA",
    ) as HTMLInputElement;
    fireEvent.change(editInput2, {
      target: { value: "Updated NVDA rule: hold above 50d SMA" },
    });
    fireEvent.keyDown(editInput2, { key: "Enter" });

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.queryByTestId("notebook-edit-input-NVDA")).toBeNull();
    expect(screen.getByTestId("notebook-row-NVDA")).toHaveTextContent(
      "Updated NVDA rule: hold above 50d SMA",
    );
    expect(readTickerNotes().NVDA?.note).toBe(
      "Updated NVDA rule: hold above 50d SMA",
    );

    // 3. Delete 9988.HK row -> removes immediately and plays tick cue
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("notebook-delete-btn-9988.HK"));

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("notebook-row-9988.HK")).toBeNull();
    expect(readTickerNotes()["9988.HK"]).toBeUndefined();
    expect(screen.getByTestId("notebook-count-badge")).toHaveTextContent(
      "1 saved",
    );
  });

  it("supports inline Edit Save/Cancel buttons, disables blank Save, and syncs live when external ticker-notes-store mutations occur", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const fixedNow = new Date("2026-12-23T12:30:00.000Z");

    render(<ProfileNotebookCard now={fixedNow} />);
    expect(screen.getByTestId("notebook-count-badge")).toHaveTextContent(
      "0 saved",
    );

    // External store mutation (e.g., from TickerDeskJumpBar popover) appears immediately
    act(() => {
      saveTickerNote("MSFT", "Cloud AI margin floor", fixedNow);
    });
    expect(screen.getByTestId("notebook-count-badge")).toHaveTextContent(
      "1 saved",
    );
    expect(screen.getByTestId("notebook-row-MSFT")).toHaveTextContent(
      "Cloud AI margin floor",
    );

    // Open Edit -> clearing text disables Save button; Cancel button restores view cleanly
    fireEvent.click(screen.getByTestId("notebook-edit-btn-MSFT"));
    const input = screen.getByTestId("notebook-edit-input-MSFT");
    const saveBtn = screen.getByTestId("notebook-edit-save-MSFT");
    const cancelBtn = screen.getByTestId("notebook-edit-cancel-MSFT");

    fireEvent.change(input, { target: { value: "   " } });
    expect(saveBtn).toBeDisabled();

    fireEvent.click(cancelBtn);
    expect(screen.queryByTestId("notebook-edit-input-MSFT")).toBeNull();
    expect(readTickerNotes().MSFT?.note).toBe("Cloud AI margin floor");

    // Re-open Edit -> update text and click Save button
    fireEvent.click(screen.getByTestId("notebook-edit-btn-MSFT"));
    fireEvent.change(screen.getByTestId("notebook-edit-input-MSFT"), {
      target: { value: "Hold core position into Azure earnings" },
    });
    fireEvent.click(screen.getByTestId("notebook-edit-save-MSFT"));

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(readTickerNotes().MSFT?.note).toBe(
      "Hold core position into Azure earnings",
    );
    expect(screen.getByTestId("notebook-row-MSFT")).toHaveTextContent(
      "Hold core position into Azure earnings",
    );
  });
});

// ── 4. Two-Step Clear All & Timer Safety ─────────────────────────────────────

describe("ProfileNotebookCard two-step Clear All", () => {
  it("requires confirmation before wiping all notes, supports Cancel, and cleans up confirmation timer on unmount", () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    saveTickerNote("NVDA", "Hold core position");
    saveTickerNote("0700.HK", "Trim above HK$560");

    try {
      const { unmount } = render(<ProfileNotebookCard />);

      const clearBtn = screen.getByTestId("notebook-clear-all-btn");
      expect(clearBtn).toHaveTextContent("Clear All");

      // First click arms two-step confirmation without deleting yet
      fireEvent.click(clearBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(clearBtn).toHaveTextContent("Confirm Clear");
      expect(Object.keys(readTickerNotes())).toHaveLength(2);

      // Cancel button disarms safely
      fireEvent.click(screen.getByTestId("notebook-clear-cancel-btn"));
      expect(clearBtn).toHaveTextContent("Clear All");
      expect(Object.keys(readTickerNotes())).toHaveLength(2);

      // Confirm clear on second click wipes store cleanly
      soundSpy.mockClear();
      fireEvent.click(clearBtn);
      fireEvent.click(clearBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(Object.keys(readTickerNotes())).toHaveLength(0);
      expect(screen.getByTestId("notebook-empty-state")).toBeInTheDocument();

      // Re-add, arm confirmation, then unmount mid-timer -> zero React warnings
      act(() => {
        saveTickerNote("MSFT", "Cloud compounder");
      });
      fireEvent.click(screen.getByTestId("notebook-clear-all-btn"));
      unmount();
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});

// ── 5. buildPrivateNotebookMarkdown & Copy Button Timer Safety ───────────────

describe("buildPrivateNotebookMarkdown & Copy Notebook action", () => {
  it("generates a clean Markdown table sorted by updatedAt descending, escapes pipes, and handles empty input", () => {
    const fixedNow = new Date("2026-12-23T15:00:00.000Z");

    const entries: TickerNoteEntry[] = [
      {
        ticker: "NVDA",
        note: "Buy pullback | stop below $180",
        updatedAt: "2026-12-21T08:00:00.000Z",
      },
      {
        ticker: "0700.HK",
        note: "Core HKEX compounder",
        updatedAt: "2026-12-23T09:30:00.000Z",
      },
    ];

    const md = buildPrivateNotebookMarkdown(entries, fixedNow);
    expect(md).toContain(
      "# MarketPulse Private Investment Notebook (2026-12-23)",
    );
    expect(md).toContain(
      "| Ticker | Market | Personal Thesis Note | Updated |",
    );
    expect(md).toContain("| --- | --- | --- | --- |");
    expect(md).toContain(
      "| 0700.HK | HKEX | Core HKEX compounder | 2026-12-23 |",
    );
    expect(md).toContain(
      "| NVDA | US | Buy pullback \\| stop below $180 | 2026-12-21 |",
    );
    // 0700.HK (newer) precedes NVDA (older)
    expect(md.indexOf("| 0700.HK |")).toBeLessThan(md.indexOf("| NVDA |"));

    const emptyMd = buildPrivateNotebookMarkdown([], fixedNow);
    expect(emptyMd).toContain(
      "# MarketPulse Private Investment Notebook (2026-12-23)",
    );
    expect(emptyMd).toContain(
      "| Ticker | Market | Personal Thesis Note | Updated |",
    );
    expect(emptyMd).toContain("No private ticker notes saved yet.");
  });

  it("copies Markdown via notebook-copy-btn with tick cue, 2s emerald ✓ Copied state, and unmount-safe timer cleanup", async () => {
    vi.useFakeTimers();

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const fixedNow = new Date("2026-12-23T10:00:00.000Z");
    saveTickerNote("NVDA", "Add on 20d SMA pullback", fixedNow);
    saveTickerNote("0700.HK", "Hold above HK$490", fixedNow);

    try {
      const { unmount } = render(<ProfileNotebookCard now={fixedNow} />);

      const copyBtn = screen.getByTestId("notebook-copy-btn");
      expect(copyBtn).toHaveTextContent("Copy Notebook");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const copiedText = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(copiedText).toContain(
        "# MarketPulse Private Investment Notebook (2026-12-23)",
      );
      expect(copiedText).toContain(
        "| Ticker | Market | Personal Thesis Note | Updated |",
      );
      expect(copiedText).toContain("| 0700.HK | HKEX | Hold above HK$490 |");
      expect(copiedText).toContain(
        "| NVDA | US | Add on 20d SMA pullback |",
      );

      // Emerald confirmation flips on for 2s
      expect(copyBtn).toHaveTextContent("✓ Copied");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Notebook");

      // Unmount mid-timer emits zero React state-update warnings
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied");
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });
});

// ── 6. /profile Integration, Zero .al-glass & Default-Only Export ────────────

describe("ProfilePage mount verification & Next.js 16 export compliance", () => {
  it("exports strictly default ONLY from profile/page.tsx, maintains zero .al-glass, and mounts ProfileNotebookCard directly above WorkspaceBackupCard", async () => {
    const profileSource = fs.readFileSync(
      path.resolve(__dirname, "../app/profile/page.tsx"),
      "utf8",
    );
    const cardSource = fs.readFileSync(
      path.resolve(__dirname, "../components/ProfileNotebookCard.tsx"),
      "utf8",
    );

    expect(profileSource).not.toMatch(/\bal-glass\b/);
    expect(cardSource).not.toMatch(/\bal-glass\b/);
    expect(cardSource).not.toMatch(/\bbackdrop-blur\b/);

    const profileMod = await import("@/app/profile/page");
    expect(Object.keys(profileMod)).toEqual(["default"]);
    expect(typeof profileMod.default).toBe("function");
    const ProfilePage = profileMod.default;

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "trader@fund.io",
      username: "Alex Chan",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: "2026-12-23T08:00:00Z",
      created_at: "2026-01-10T08:00:00Z",
      updated_at: "2026-12-23T08:00:00Z",
    });
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      horizon_trading_days: 5,
      meaningful_min: 30,
      meaningful: false,
      counts: { calls: 0, scored: 0, pending: 0, correct: 0 },
      hit_rate: null,
      directional_hit_rate: null,
      wilson_low: null,
      wilson_high: null,
      p_value_vs_coin: null,
      significant: false,
      avg_followed_return_pct: null,
      median_followed_return_pct: null,
      avg_excess_followed_pct: null,
      baselines: {
        coin_flip: 0.5,
        always_up: null,
        momentum: null,
        benchmark_avg_pct: null,
      },
      brier_score: null,
      information_coefficient: null,
      calibration: [],
      by_agent: [],
      by_source: [],
      by_market: [],
      equity_curve: [],
      max_drawdown_pct: 0,
      sharpe: null,
      turnover: 0,
      cost_per_correct_usd: null,
      estimated_cost_usd: null,
      alerts: [],
      latest: {},
      calls: [],
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <ProfilePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    // Switch to Journal & Streaks tab to verify TradeJournalPanel mounts cleanly
    fireEvent.click(await screen.findByTestId("profile-tab-journal"));
    expect(await screen.findByTestId("trade-journal-panel")).toBeInTheDocument();

    // Switch to Notes & Backup tab to verify ProfileNotebookCard directly above WorkspaceBackupCard
    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    const notebookCard = await screen.findByTestId("profile-notebook-card");
    const backupCard = await screen.findByTestId("workspace-backup-card");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(notebookCard).toHaveAttribute("id", "private-notebook");

    // Mounted cleanly directly above WorkspaceBackupCard inside Notes & Backup tab
    expect(
      Boolean(
        notebookCard.compareDocumentPosition(backupCard) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(notebookCard.nextElementSibling).toBe(backupCard);

    // Quick-adding a note directly on /profile immediately updates WorkspaceBackupCard live counts!
    const notebookScope = within(notebookCard);
    fireEvent.change(notebookScope.getByTestId("notebook-add-ticker"), {
      target: { value: "700" },
    });
    fireEvent.change(notebookScope.getByTestId("notebook-add-text"), {
      target: { value: "Live cross-card sync verification" },
    });
    fireEvent.submit(notebookScope.getByTestId("notebook-add-form"));

    expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
      "1 note",
    );
  });
});

// ── 7. Cycle 103 Track 103B: Market Filter Pills, Quick-Template Chips & Download (.md) ──

describe("Cycle 103 Track 103B: Market filter pills, quick-template chips & Download (.md)", () => {
  it("renders Market Filter Pills (All / HKEX / US) when >= 2 notes exist with live counts, high-contrast brushed-gold styling (zero .al-chip-btn), tick cue, and combined search filtering", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // 1 note -> filter bar remains hidden
    saveTickerNote("NVDA", "Hold above 50d SMA", new Date("2026-12-21T10:00:00.000Z"));
    const { rerender } = render(<ProfileNotebookCard />);
    expect(screen.queryByTestId("notebook-market-filter-group")).toBeNull();

    // Add 1 HKEX + 1 more US note -> 3 total notes -> filter bar appears with live counts
    act(() => {
      saveTickerNote("0700.HK", "Core HKEX compounder", new Date("2026-12-23T08:00:00.000Z"));
      saveTickerNote("LLY", "Keep position under 1% risk", new Date("2026-12-22T12:00:00.000Z"));
    });
    rerender(<ProfileNotebookCard />);

    const filterGroup = screen.getByTestId("notebook-market-filter-group");
    expect(filterGroup.className).toContain("print:hidden");
    expect(filterGroup.className).toContain("min-w-0");
    expect(filterGroup.className).toContain("max-w-full");
    expect(filterGroup.className).toContain("flex-wrap");

    const allBtn = screen.getByTestId("notebook-filter-all");
    const hkBtn = screen.getByTestId("notebook-filter-hk");
    const usBtn = screen.getByTestId("notebook-filter-us");

    expect(allBtn).toHaveTextContent("All (3)");
    expect(hkBtn).toHaveTextContent("HKEX (1)");
    expect(usBtn).toHaveTextContent("US (2)");

    // Active brushed-gold light/dark styling on All; solid neutral on inactive; NEVER .al-chip-btn or .al-glass
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(usBtn).toHaveAttribute("aria-pressed", "false");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");
    for (const btn of [allBtn, hkBtn, usBtn]) {
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.className).not.toContain("al-glass");
    }

    // Filter to HKEX
    soundSpy.mockClear();
    fireEvent.click(hkBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn.className).toContain("bg-[#fef9eb]");
    expect(hkBtn.className).toContain("dark:bg-[#241d0c]");
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-NVDA")).toBeNull();
    expect(screen.queryByTestId("notebook-row-LLY")).toBeNull();

    // Filter to US and combine with search keyword
    soundSpy.mockClear();
    fireEvent.click(usBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("notebook-row-0700.HK")).toBeNull();
    expect(screen.getByTestId("notebook-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("notebook-row-LLY")).toBeInTheDocument();

    const searchInput = screen.getByTestId("notebook-search-input");
    fireEvent.change(searchInput, { target: { value: "risk" } });
    expect(screen.getByTestId("notebook-row-LLY")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-NVDA")).toBeNull();

    // Clear search and return to All
    fireEvent.click(screen.getByTestId("notebook-search-clear"));
    fireEvent.click(allBtn);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("handles empty market filter results cleanly and avoids stale market filter lock when deleting down to 1 note", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // 2 US notes, 0 HKEX notes
    saveTickerNote("NVDA", "Semiconductor leader", new Date("2026-12-22T10:00:00.000Z"));
    saveTickerNote("MSFT", "Cloud compounder", new Date("2026-12-23T10:00:00.000Z"));

    render(<ProfileNotebookCard />);
    expect(screen.getByTestId("notebook-filter-hk")).toHaveTextContent("HKEX (0)");

    fireEvent.click(screen.getByTestId("notebook-filter-hk"));
    expect(screen.getByTestId("notebook-search-empty")).toHaveTextContent(
      "No HKEX notes saved yet.",
    );

    // Clicking Clear filter restores All
    fireEvent.click(within(screen.getByTestId("notebook-search-empty")).getByRole("button", { name: "Clear filter" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    // Add an HKEX note, filter to HKEX, then delete that HKEX note when only 2 notes exist -> remaining US note stays visible
    act(() => {
      clearTickerNotes();
      saveTickerNote("NVDA", "US core", new Date("2026-12-22T10:00:00.000Z"));
      saveTickerNote("0700.HK", "HK core", new Date("2026-12-23T10:00:00.000Z"));
    });

    fireEvent.click(screen.getByTestId("notebook-filter-hk"));
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-NVDA")).toBeNull();

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("notebook-delete-btn-0700.HK"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("notebook-market-filter-group")).toBeNull();
    expect(screen.getByTestId("notebook-row-NVDA")).toBeInTheDocument();
  });

  it("exposes NOTEBOOK_TEMPLATE_CHIPS and populates/prepends quick-template prefixes into addText within TICKER_NOTE_MAX_LENGTH with tick cue", () => {
    expect(NOTEBOOK_TEMPLATE_CHIPS).toEqual([
      { id: "support", label: "Support Zone", prefix: "Support buy zone: " },
      { id: "earnings", label: "Earnings Watch", prefix: "Earnings catalyst: " },
      { id: "trim", label: "Trim Target", prefix: "Trim target: " },
      { id: "risk", label: "Thesis Risk", prefix: "Key invalidation risk: " },
    ]);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    render(<ProfileNotebookCard />);

    const chipRow = screen.getByTestId("notebook-template-chips");
    expect(chipRow.className).toContain("print:hidden");
    expect(chipRow.className).toContain("min-w-0");
    expect(chipRow.className).toContain("max-w-full");
    expect(chipRow.className).toContain("flex-wrap");

    const textInput = screen.getByTestId("notebook-add-text") as HTMLInputElement;
    const supportChip = screen.getByTestId("notebook-template-support");
    const earningsChip = screen.getByTestId("notebook-template-earnings");
    const trimChip = screen.getByTestId("notebook-template-trim");
    const riskChip = screen.getByTestId("notebook-template-risk");

    for (const chipBtn of [supportChip, earningsChip, trimChip, riskChip]) {
      expect(chipBtn.className).not.toContain("al-chip-btn");
      expect(chipBtn.className).not.toContain("al-glass");
    }

    // 1. Empty addText -> sets prefix cleanly and fires tick cue
    fireEvent.click(supportChip);
    expect(textInput.value).toBe("Support buy zone: ");
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // 2. Clicking same chip again is idempotent (no duplicated prefix)
    fireEvent.click(supportChip);
    expect(textInput.value).toBe("Support buy zone: ");

    // 3. Existing note text without prefix -> prepends cleanly
    fireEvent.change(textInput, { target: { value: "HK$480 20d SMA bounce" } });
    soundSpy.mockClear();
    fireEvent.click(earningsChip);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(textInput.value).toBe("Earnings catalyst: HK$480 20d SMA bounce");

    // 4. Trim chip on clean text
    fireEvent.change(textInput, { target: { value: "Scale 25% above $220" } });
    fireEvent.click(trimChip);
    expect(textInput.value).toBe("Trim target: Scale 25% above $220");

    // 5. Long text at max length -> prepends and slices strictly within TICKER_NOTE_MAX_LENGTH
    const maxFiller = "A".repeat(TICKER_NOTE_MAX_LENGTH);
    fireEvent.change(textInput, { target: { value: maxFiller } });
    fireEvent.click(riskChip);
    expect(textInput.value.startsWith("Key invalidation risk: ")).toBe(true);
    expect(textInput.value.length).toBe(TICKER_NOTE_MAX_LENGTH);
  });

  it("downloadPrivateNotebookMarkdown downloads marketpulse-notebook-YYYY-MM-DD.md via Blob URL, revokes URL cleanly, and returns false in non-browser environments", () => {
    const fixedNow = new Date("2026-12-23T14:00:00.000Z");
    const entries: TickerNoteEntry[] = [
      {
        ticker: "0700.HK",
        note: "Support buy zone: HK$480",
        updatedAt: "2026-12-23T09:00:00.000Z",
      },
      {
        ticker: "NVDA",
        note: "Trim target: $220",
        updatedAt: "2026-12-22T09:00:00.000Z",
      },
    ];

    let capturedBlob: Blob | null = null;
    const downloadedFiles: string[] = [];
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-private-notebook";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedFiles.push(this.download);
      });

    try {
      const ok = downloadPrivateNotebookMarkdown(entries, fixedNow);
      expect(ok).toBe(true);
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(capturedBlob).toBeInstanceOf(Blob);
      expect((capturedBlob as Blob | null)?.type).toBe(
        "text/markdown;charset=utf-8",
      );
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(downloadedFiles).toEqual(["marketpulse-notebook-2026-12-23.md"]);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
        "blob:mock-private-notebook",
      );
    } finally {
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }

    // SSR / non-browser fallback when URL.createObjectURL is unavailable -> returns false cleanly
    const originalCreateDescriptor = Object.getOwnPropertyDescriptor(
      URL,
      "createObjectURL",
    );
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    try {
      expect(downloadPrivateNotebookMarkdown(entries, fixedNow)).toBe(false);
    } finally {
      if (originalCreateDescriptor) {
        Object.defineProperty(URL, "createObjectURL", originalCreateDescriptor);
      }
    }
  });

  it("notebook-download-md-btn downloads marketpulse-notebook-YYYY-MM-DD.md, shows single-check emerald Saved .md for 2s (zero duplicate checkmark), and cleans up timeout on unmount", () => {
    const fixedNow = new Date("2026-12-23T11:30:00.000Z");
    saveTickerNote("NVDA", "Wait for 20d SMA retest", fixedNow);
    saveTickerNote("0700.HK", "Accumulate near HK$480", fixedNow);

    const downloadedFiles: string[] = [];
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-notebook-btn");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedFiles.push(this.download);
      });

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    try {
      const { unmount } = render(<ProfileNotebookCard now={fixedNow} />);

      const copyBtn = screen.getByTestId("notebook-copy-btn");
      const downloadBtn = screen.getByTestId("notebook-download-md-btn");
      expect(downloadBtn.className).toContain("print:hidden");
      expect(downloadBtn.className).not.toContain("al-glass");
      expect(downloadBtn).not.toBeDisabled();
      expect(downloadBtn).toHaveTextContent("Download (.md)");
      // Placed directly beside Copy Notebook in the header action bar
      expect(copyBtn.nextElementSibling).toBe(downloadBtn);

      fireEvent.click(downloadBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(downloadedFiles).toEqual(["marketpulse-notebook-2026-12-23.md"]);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-notebook-btn");

      // Single-check emerald confirmation: <Check /> icon + "Saved .md" with ZERO literal "✓"
      expect(downloadBtn.textContent).toBe("Saved .md");
      expect(downloadBtn.textContent).not.toContain("✓");
      expect(downloadBtn.querySelector("svg")).not.toBeNull();
      expect(downloadBtn.className).toContain("bg-emerald-50");
      expect(downloadBtn.className).toContain("text-emerald-800");
      expect(downloadBtn.className).toContain("dark:bg-[#0f2922]");
      expect(downloadBtn.className).toContain("dark:text-emerald-200");

      // Stays confirmed at 1900ms, reverts cleanly at 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(downloadBtn.textContent).toBe("Saved .md");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(downloadBtn).toHaveTextContent("Download (.md)");

      // Click again and unmount mid-timer -> clearTimeout called cleanly & zero React warnings
      fireEvent.click(downloadBtn);
      expect(downloadBtn.textContent).toBe("Saved .md");
      clearTimeoutSpy.mockClear();

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      clearTimeoutSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("enforces zero .al-glass / backdrop-blur and wrap-safe mobile ergonomics across all Cycle 103B controls", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/ProfileNotebookCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    saveTickerNote("NVDA", "Hold above 50d SMA");
    saveTickerNote("0700.HK", "Accumulate on pullback");

    const { container } = render(<ProfileNotebookCard />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Verify zero .al-chip-btn on new filter pills, template chips, and Download (.md) button
    expect(screen.getByTestId("notebook-download-md-btn").className).not.toContain(
      "al-chip-btn",
    );
    for (const id of ["all", "hk", "us"] as const) {
      expect(screen.getByTestId(`notebook-filter-${id}`).className).not.toContain(
        "al-chip-btn",
      );
    }
    for (const chip of NOTEBOOK_TEMPLATE_CHIPS) {
      expect(
        screen.getByTestId(`notebook-template-${chip.id}`).className,
      ).not.toContain("al-chip-btn");
    }
  });
});

// ── 8. Cycle 120 Track 120B: Live Portfolio In Book Badges, In Book Filter Pill & Pin Stalking Toggle ──

describe("Cycle 120 Track 120B: Live portfolio In Book badges, In Book filter pill & Pin stalking toggle", () => {
  it("renders solid brushed-gold In Book micro-badges beside market tags for owned tickers (normalizing HKEX 700.HK -> 0700.HK), omits non-owned tickers, and updates live", () => {
    saveTickerNote(
      "0700.HK",
      "Core HKEX cash-flow compounder",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "Add on 20d SMA pullback",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "Keep under 1% risk cap",
      new Date("2026-12-21T09:00:00.000Z"),
    );

    // Deliberately store unpadded HKEX holding ticker "700.HK" to verify normalizeNoteTicker matching
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    render(<ProfileNotebookCard />);

    // Owned tickers render crisp brushed-gold In Book micro-badge directly beside market tag
    const hkMarket = screen.getByTestId("notebook-market-0700.HK");
    const hkInBook = screen.getByTestId("notebook-in-book-0700.HK");
    expect(hkMarket.nextElementSibling).toBe(hkInBook);
    expect(hkInBook.textContent).toBe("In Book");
    expect(hkInBook.className).toContain("border-[var(--al-gold)]");
    expect(hkInBook.className).toContain("bg-[#fef9eb]");
    expect(hkInBook.className).toContain("text-[#7c5a00]");
    expect(hkInBook.className).toContain("dark:bg-[#241d0c]");
    expect(hkInBook.className).toContain("dark:text-[#f5d57a]");
    expect(hkInBook.className).not.toContain("al-glass");
    expect(hkInBook.className).not.toContain("backdrop-blur");

    const nvdaMarket = screen.getByTestId("notebook-market-NVDA");
    const nvdaInBook = screen.getByTestId("notebook-in-book-NVDA");
    expect(nvdaMarket.nextElementSibling).toBe(nvdaInBook);
    expect(nvdaInBook.textContent).toBe("In Book");

    // Non-owned ticker has no In Book micro-badge
    expect(screen.queryByTestId("notebook-in-book-LLY")).toBeNull();

    // Live reactivity: adding LLY to portfolio immediately displays its In Book badge; removing hides it
    let addedLlyId = "";
    act(() => {
      const saved = upsertPortfolioHolding({
        ticker: "LLY",
        shares: 5,
        avgCost: 820,
        currency: "USD",
      });
      addedLlyId = saved?.id ?? "";
    });
    expect(screen.getByTestId("notebook-in-book-LLY")).toHaveTextContent(
      "In Book",
    );

    act(() => {
      removePortfolioHolding(addedLlyId);
    });
    expect(screen.queryByTestId("notebook-in-book-LLY")).toBeNull();
  });

  it("renders In Book micro-badge on a single owned note while keeping filter bar hidden for < 2 notes", () => {
    saveTickerNote("700", "Hold core HKEX position");
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 100,
      avgCost: 360,
      currency: "HKD",
    });

    render(<ProfileNotebookCard />);

    expect(screen.getByTestId("notebook-in-book-0700.HK")).toHaveTextContent(
      "In Book",
    );
    expect(screen.queryByTestId("notebook-market-filter-group")).toBeNull();
    expect(screen.queryByTestId("notebook-filter-in-book")).toBeNull();
  });

  it("conditionally hides In Book (N) filter pill when ownedNoteCount === 0 and shows it live when owned notes > 0", () => {
    saveTickerNote("NVDA", "Semiconductor leader");
    saveTickerNote("0700.HK", "Core HKEX compounder");
    saveTickerNote("LLY", "Healthcare compounder");

    render(<ProfileNotebookCard />);

    // Empty portfolio -> ownedNoteCount === 0 -> pill hidden
    expect(screen.getByTestId("notebook-market-filter-group")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-filter-in-book")).toBeNull();

    // Holding an unrelated ticker without a note -> ownedNoteCount still 0 -> pill remains hidden
    act(() => {
      upsertPortfolioHolding({
        ticker: "AAPL",
        shares: 10,
        avgCost: 220,
        currency: "USD",
      });
    });
    expect(screen.queryByTestId("notebook-filter-in-book")).toBeNull();

    // Adding owned holdings matching 2 notes (including unpadded 700.HK) -> pill appears live with count 2
    act(() => {
      upsertPortfolioHolding({
        ticker: "700.HK",
        shares: 200,
        avgCost: 350,
        currency: "HKD",
      });
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 136.5,
        currency: "USD",
      });
    });

    const inBookFilter = screen.getByTestId("notebook-filter-in-book");
    expect(inBookFilter).toHaveTextContent("In Book (2)");
    expect(inBookFilter).toHaveAttribute("aria-pressed", "false");
    expect(inBookFilter.className).not.toContain("al-chip-btn");
    expect(inBookFilter.className).not.toContain("al-glass");
  });

  it("filters rows accurately via In Book (N), fires tick cue, and composes cleanly with search input and Clear filter", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote("0700.HK", "HKEX gaming moat", new Date("2026-12-23T09:00:00.000Z"));
    saveTickerNote("NVDA", "AI GPU leader", new Date("2026-12-22T09:00:00.000Z"));
    saveTickerNote("LLY", "GLP-1 compounder", new Date("2026-12-21T09:00:00.000Z"));

    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    render(<ProfileNotebookCard />);

    const allFilter = screen.getByTestId("notebook-filter-all");
    const inBookFilter = screen.getByTestId("notebook-filter-in-book");
    expect(inBookFilter).toHaveTextContent("In Book (2)");

    // Activate In Book (2) filter
    soundSpy.mockClear();
    fireEvent.click(inBookFilter);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(inBookFilter).toHaveAttribute("aria-pressed", "true");
    expect(allFilter).toHaveAttribute("aria-pressed", "false");
    expect(inBookFilter.className).toContain("border-[var(--al-gold)]");
    expect(inBookFilter.className).toContain("bg-[#fef9eb]");
    expect(inBookFilter.className).toContain("text-[#7c5a00]");
    expect(inBookFilter.className).toContain("dark:bg-[#241d0c]");
    expect(inBookFilter.className).toContain("dark:text-[#f5d57a]");

    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("notebook-row-NVDA")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-LLY")).toBeNull();

    // Compose with instant search query ("700" matches owned 0700.HK only)
    const searchInput = screen.getByTestId("notebook-search-input");
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-NVDA")).toBeNull();

    // Searching an unowned ticker while In Book is active shows calm empty search state + Clear filter
    fireEvent.change(searchInput, { target: { value: "LLY" } });
    expect(screen.getByTestId("notebook-search-empty")).toHaveTextContent(
      /No notes matching.*LLY/i,
    );

    // Clear filter resets both search and market filter back to All with tick cue
    soundSpy.mockClear();
    fireEvent.click(
      within(screen.getByTestId("notebook-search-empty")).getByRole("button", {
        name: "Clear filter",
      }),
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(allFilter).toHaveAttribute("aria-pressed", "true");
    expect(inBookFilter).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("auto-falls back cleanly to All via derived effectiveMarketFilter when portfolio is cleared live or all held notes are deleted (zero stale empty state)", () => {
    saveTickerNote("0700.HK", "Core HKEX holding", new Date("2026-12-23T09:00:00.000Z"));
    saveTickerNote("NVDA", "Core US AI holding", new Date("2026-12-22T09:00:00.000Z"));
    saveTickerNote("LLY", "Watchlist thesis", new Date("2026-12-21T09:00:00.000Z"));

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    render(<ProfileNotebookCard />);

    // Select In Book (2) -> only 2 rows visible
    fireEvent.click(screen.getByTestId("notebook-filter-in-book"));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByTestId("notebook-row-LLY")).toBeNull();

    // 1. Clearing portfolio live drops ownedNoteCount -> 0, hides pill, and falls back to All (3 rows visible)
    act(() => {
      clearPortfolioState();
    });
    expect(screen.queryByTestId("notebook-filter-in-book")).toBeNull();
    expect(screen.getByTestId("notebook-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByTestId("notebook-search-empty")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByTestId("notebook-row-LLY")).toBeInTheDocument();

    // 2. Re-add single holding (0700.HK), select In Book (1), then delete 0700.HK note -> auto-falls back to All
    act(() => {
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 352,
        currency: "HKD",
      });
    });
    fireEvent.click(screen.getByTestId("notebook-filter-in-book"));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("notebook-delete-btn-0700.HK"));
    expect(screen.queryByTestId("notebook-filter-in-book")).toBeNull();
    expect(screen.getByTestId("notebook-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByTestId("notebook-search-empty")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByTestId("notebook-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("notebook-row-LLY")).toBeInTheDocument();
  });

  it("toggles 1-click Pin / Pinned stalking button per row, syncs with pinned-tickers-store, updates aria-pressed & brushed-gold tokens, and fires tick cue", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote("NVDA", "Hold above 50d SMA", new Date("2026-12-23T09:00:00.000Z"));
    saveTickerNote("0700.HK", "Accumulate near HK$480", new Date("2026-12-22T09:00:00.000Z"));

    render(<ProfileNotebookCard />);

    const pinBtn = screen.getByTestId("notebook-pin-btn-NVDA");
    const editBtn = screen.getByTestId("notebook-edit-btn-NVDA");
    const deleteBtn = screen.getByTestId("notebook-delete-btn-NVDA");
    const deskLink = screen.getByTestId("notebook-desk-link-NVDA");

    // Sibling of Edit / Delete / Desk → (zero nested interactive controls)
    expect(pinBtn.parentElement).toBe(editBtn.parentElement);
    expect(pinBtn.parentElement).toBe(deleteBtn.parentElement);
    expect(pinBtn.parentElement).toBe(deskLink.parentElement);
    expect(pinBtn.closest("a")).toBeNull();
    expect(deskLink.querySelector("button")).toBeNull();

    // Unpinned initial state
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("aria-label", "Pin NVDA");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn.textContent).not.toContain("Pinned");
    expect(pinBtn.className).toContain("al-print-hide");
    expect(pinBtn.className).toContain("print:hidden");
    expect(pinBtn.className).toContain("border-[var(--al-outline)]");
    expect(pinBtn.className).toContain("bg-white");
    expect(pinBtn.className).toContain("dark:bg-[#161e2e]");
    expect(pinBtn.querySelector("svg")?.getAttribute("class") ?? "").not.toContain(
      "fill-current",
    );

    // Click to pin -> syncs to pinned-tickers-store, updates brushed-gold tokens, fills Star, plays tick cue
    soundSpy.mockClear();
    fireEvent.click(pinBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(readPinnedTickers()).toContain("NVDA");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("aria-label", "Unpin NVDA");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");
    expect(pinBtn.className).toContain("text-[#7c5a00]");
    expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
    expect(pinBtn.querySelector("svg")?.getAttribute("class") ?? "").toContain(
      "fill-current",
    );

    // Other row remains unpinned
    const hkPinBtn = screen.getByTestId("notebook-pin-btn-0700.HK");
    expect(hkPinBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkPinBtn).toHaveAttribute("aria-label", "Pin 0700.HK");
    expect(hkPinBtn).toHaveTextContent("Pin");

    // Click again to unpin -> removes from pinned-tickers-store, reverts styling, plays tick cue
    soundSpy.mockClear();
    fireEvent.click(pinBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(readPinnedTickers()).not.toContain("NVDA");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("aria-label", "Pin NVDA");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn.className).toContain("border-[var(--al-outline)]");
    expect(pinBtn.className).toContain("bg-white");
    expect(pinBtn.className).toContain("dark:bg-[#161e2e]");
    expect(pinBtn.querySelector("svg")?.getAttribute("class") ?? "").not.toContain(
      "fill-current",
    );
  });

  it("syncs Pin / Pinned row state live when external pinned-tickers-store updates occur", () => {
    saveTickerNote("0700.HK", "Core HKEX compounder");
    saveTickerNote("NVDA", "Core US AI leader");

    render(<ProfileNotebookCard />);

    const hkPinBtn = screen.getByTestId("notebook-pin-btn-0700.HK");
    const nvdaPinBtn = screen.getByTestId("notebook-pin-btn-NVDA");
    expect(hkPinBtn).toHaveAttribute("aria-pressed", "false");
    expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "false");

    act(() => {
      togglePinnedTicker("0700.HK");
    });
    expect(hkPinBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkPinBtn).toHaveAttribute("aria-label", "Unpin 0700.HK");
    expect(hkPinBtn).toHaveTextContent("Pinned");
    expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "false");

    act(() => {
      clearPinnedTickers();
    });
    expect(hkPinBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkPinBtn).toHaveAttribute("aria-label", "Pin 0700.HK");
    expect(hkPinBtn).toHaveTextContent("Pin");
  });

  it("enforces Cycle 120B craft invariants: zero .al-glass/backdrop-blur, zero setState in useEffect, zero duplicate checkmarks, print:hidden controls, and wrap-safe mobile classes", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/ProfileNotebookCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    // Verify no useEffect contains a setState call (strictly derived effectiveMarketFilter)
    const effectMatches = source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    expect(effectMatches.length).toBe(1);
    for (const effectBlock of effectMatches) {
      expect(effectBlock).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    saveTickerNote("0700.HK", "Core HKEX compounder");
    saveTickerNote("NVDA", "AI GPU leader");
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    togglePinnedTicker("0700.HK");

    const { container } = render(<ProfileNotebookCard />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Zero duplicate checkmarks (no button/badge with both SVG icon and literal ✓)
    for (const el of container.querySelectorAll("button, span")) {
      if (el.querySelector("svg")) {
        expect(el.textContent ?? "").not.toContain("✓");
      }
    }

    // Print hiding on filter pill group & Pin buttons; In Book micro-badge stays print-visible
    const filterGroup = screen.getByTestId("notebook-market-filter-group");
    expect(filterGroup.className).toContain("al-print-hide");
    expect(filterGroup.className).toContain("print:hidden");
    expect(filterGroup.className).toContain("min-w-0");
    expect(filterGroup.className).toContain("max-w-full");
    expect(filterGroup.className).toContain("flex-wrap");

    for (const ticker of ["0700.HK", "NVDA"] as const) {
      const pinBtn = screen.getByTestId(`notebook-pin-btn-${ticker}`);
      expect(pinBtn.className).toContain("al-print-hide");
      expect(pinBtn.className).toContain("print:hidden");
      expect(pinBtn.className).not.toContain("al-glass");
      expect(pinBtn.parentElement?.className).toContain("min-w-0");
      expect(pinBtn.parentElement?.className).toContain("max-w-full");
      expect(pinBtn.parentElement?.className).toContain("flex-wrap");

      const inBookBadge = screen.getByTestId(`notebook-in-book-${ticker}`);
      expect(inBookBadge.className).not.toContain("print:hidden");
      expect(inBookBadge.textContent).not.toContain("✓");
    }
  });
});

// ── 9. Cycle 139 Track 139A: Conditional Pinned (N) Filter & 1-Click Blitz Noted (N) Launcher ──

describe("Cycle 139 Track 139A: Conditional Pinned (N) filter & 1-Click Blitz Noted (N) launcher", () => {
  it("hides notebook-filter-pinned when 0 pinned notes match and renders beside In Book with exact count for US + HKEX .HK normalized pins", () => {
    saveTickerNote(
      "0700.HK",
      "Core HKEX internet compounder",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "Add on 20d SMA retest",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "Keep under 1% risk budget",
      new Date("2026-12-21T09:00:00.000Z"),
    );
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135,
      currency: "USD",
    });

    render(<ProfileNotebookCard />);

    // 0 pins -> filter pill hidden
    expect(screen.getByTestId("notebook-filter-in-book")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-filter-pinned")).toBeNull();

    // Pin an unrelated ticker without a saved note -> still 0 pinned notes -> pill remains hidden
    act(() => {
      togglePinnedTicker("AAPL");
    });
    expect(screen.queryByTestId("notebook-filter-pinned")).toBeNull();

    // Pin unpadded HKEX "700.HK" + US "NVDA" -> normalizes via normalizeNoteTicker to count 2
    act(() => {
      togglePinnedTicker("700.HK");
      togglePinnedTicker("NVDA");
    });

    const inBookBtn = screen.getByTestId("notebook-filter-in-book");
    const pinnedBtn = screen.getByTestId("notebook-filter-pinned");
    expect(inBookBtn.nextElementSibling).toBe(pinnedBtn);
    expect(pinnedBtn).toHaveTextContent("Pinned (2)");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinnedBtn).toHaveAttribute("data-active", "false");
    expect(pinnedBtn.className).toContain("al-print-hide");
    expect(pinnedBtn.className).toContain("print:hidden");
    expect(pinnedBtn.className).toContain("whitespace-nowrap");
    expect(pinnedBtn.querySelector("svg")).not.toBeNull();
    expect(
      pinnedBtn.querySelector("svg")?.getAttribute("class") ?? "",
    ).not.toContain("fill-current");

    // Also verify bare numeric "700" pin deduplicates cleanly with "700.HK" against 0700.HK
    act(() => {
      togglePinnedTicker("700");
    });
    expect(screen.getByTestId("notebook-filter-pinned")).toHaveTextContent(
      "Pinned (2)",
    );
  });

  it("filters notes via notebook-filter-pinned with brushed-gold active state, filled Star, tick cue, search composition, and 1-click toggle off", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote(
      "0700.HK",
      "HKEX buy zone HK$480",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "AI data-center leader",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "GLP-1 pipeline watch",
      new Date("2026-12-21T09:00:00.000Z"),
    );
    togglePinnedTicker("700.HK");
    togglePinnedTicker("NVDA");

    render(<ProfileNotebookCard />);

    const allBtn = screen.getByTestId("notebook-filter-all");
    const pinnedBtn = screen.getByTestId("notebook-filter-pinned");

    // Toggle Pinned ON
    soundSpy.mockClear();
    fireEvent.click(pinnedBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinnedBtn).toHaveAttribute("data-active", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinnedBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinnedBtn.className).toContain("bg-[#fef9eb]");
    expect(pinnedBtn.className).toContain("text-[#7c5a00]");
    expect(pinnedBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinnedBtn.className).toContain("dark:text-[#f5d57a]");
    expect(
      pinnedBtn.querySelector("svg")?.getAttribute("class") ?? "",
    ).toContain("fill-current");

    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("notebook-row-NVDA")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-LLY")).toBeNull();

    // Compose with live search query
    const searchInput = screen.getByTestId("notebook-search-input");
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-NVDA")).toBeNull();

    fireEvent.click(screen.getByTestId("notebook-search-clear"));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    // Toggle Pinned OFF by clicking it again -> returns to All with tick cue
    soundSpy.mockClear();
    fireEvent.click(pinnedBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinnedBtn).toHaveAttribute("data-active", "false");
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("auto-falls back cleanly to All when the last pinned note is unpinned live (row button, external store clear, or note deletion)", () => {
    saveTickerNote(
      "0700.HK",
      "Core HKEX thesis",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "Core US AI thesis",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "Watchlist healthcare thesis",
      new Date("2026-12-21T09:00:00.000Z"),
    );
    // Unpadded HKEX pin to verify row unpin matches normalized canonical ticker
    togglePinnedTicker("700.HK");

    render(<ProfileNotebookCard />);

    fireEvent.click(screen.getByTestId("notebook-filter-pinned"));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();

    // 1. Unpin last pinned note via row button -> hides pill & restores all 3 notes
    fireEvent.click(screen.getByTestId("notebook-pin-btn-0700.HK"));
    expect(screen.queryByTestId("notebook-filter-pinned")).toBeNull();
    expect(screen.getByTestId("notebook-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByTestId("notebook-search-empty")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);

    // 2. External removePinnedTicker / clearPinnedTickers while Pinned filter active -> derives fallback to All
    act(() => {
      togglePinnedTicker("NVDA");
    });
    fireEvent.click(screen.getByTestId("notebook-filter-pinned"));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);

    act(() => {
      removePinnedTicker("NVDA");
    });
    expect(screen.queryByTestId("notebook-filter-pinned")).toBeNull();
    expect(screen.getByTestId("notebook-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(3);

    // 3. Deleting the last pinned note while Pinned filter active -> derives fallback to All
    act(() => {
      togglePinnedTicker("NVDA");
    });
    fireEvent.click(screen.getByTestId("notebook-filter-pinned"));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);

    act(() => {
      removeTickerNote("NVDA");
    });
    expect(screen.queryByTestId("notebook-filter-pinned")).toBeNull();
    expect(screen.getByTestId("notebook-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("notebook-row-LLY")).toBeInTheDocument();
  });

  it("hides notebook-blitz-btn when 0 visible notes exist and renders brushed-gold pill beside Copy Notebook when >= 1 visible note", () => {
    render(<ProfileNotebookCard />);

    // 0 saved notes -> hidden
    expect(screen.queryByTestId("notebook-blitz-btn")).toBeNull();

    // 1 saved note -> appears beside Copy Notebook with exact brushed-gold classes
    act(() => {
      saveTickerNote("NVDA", "Hold above 50d SMA");
    });

    const blitzBtn = screen.getByTestId("notebook-blitz-btn");
    const copyBtn = screen.getByTestId("notebook-copy-btn");
    expect(blitzBtn.nextElementSibling).toBe(copyBtn);
    expect(blitzBtn).toHaveTextContent("Blitz Noted (1)");
    expect(blitzBtn.querySelector("svg")).not.toBeNull();
    expect(blitzBtn.className).toContain("al-print-hide");
    expect(blitzBtn.className).toContain("print:hidden");
    expect(blitzBtn.className).toContain("whitespace-nowrap");
    expect(blitzBtn.className).toContain("border-[var(--al-gold)]");
    expect(blitzBtn.className).toContain("bg-[#fef9eb]");
    expect(blitzBtn.className).toContain("text-[#7c5a00]");
    expect(blitzBtn.className).toContain("dark:bg-[#241d0c]");
    expect(blitzBtn.className).toContain("dark:text-[#f5d57a]");

    // Add 2nd US note -> switching to HKEX (0 visible) hides Blitz Noted while keeping Copy Notebook visible
    act(() => {
      saveTickerNote("LLY", "Keep under 1% risk");
    });
    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (2)",
    );

    fireEvent.click(screen.getByTestId("notebook-filter-hk"));
    expect(screen.queryByTestId("notebook-blitz-btn")).toBeNull();
    expect(screen.getByTestId("notebook-copy-btn")).toBeInTheDocument();

    // Return to All -> search yielding 0 matches also hides Blitz Noted
    fireEvent.click(screen.getByTestId("notebook-filter-all"));
    fireEvent.change(screen.getByTestId("notebook-search-input"), {
      target: { value: "no-match-xyz" },
    });
    expect(screen.queryByTestId("notebook-blitz-btn")).toBeNull();

    // Clearing search restores Blitz Noted (2)
    fireEvent.click(screen.getByTestId("notebook-search-clear"));
    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (2)",
    );
  });

  it("updates notebook-blitz-btn count dynamically across All, HKEX, US, In Book, Pinned, and live search filters", () => {
    saveTickerNote(
      "0700.HK",
      "HKEX gaming moat",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "9988.HK",
      "Cloud margin recovery",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "AI semiconductor leader",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "Metabolic franchise",
      new Date("2026-12-21T09:00:00.000Z"),
    );

    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 135,
      currency: "USD",
    });

    togglePinnedTicker("700.HK");
    togglePinnedTicker("NVDA");
    togglePinnedTicker("LLY");

    render(<ProfileNotebookCard />);

    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (4)",
    );

    fireEvent.click(screen.getByTestId("notebook-filter-hk"));
    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (2)",
    );

    fireEvent.click(screen.getByTestId("notebook-filter-us"));
    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (2)",
    );

    fireEvent.click(screen.getByTestId("notebook-filter-in-book"));
    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (2)",
    );

    fireEvent.click(screen.getByTestId("notebook-filter-pinned"));
    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (3)",
    );

    fireEvent.change(screen.getByTestId("notebook-search-input"), {
      target: { value: "NVDA" },
    });
    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (1)",
    );

    fireEvent.click(screen.getByTestId("notebook-search-clear"));
    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (3)",
    );
  });

  it("launches InstantThesisPulseModal on visibleNoteTickers[0] with exact filtered tickerQueue, steps strictly through filtered notes, and plays desk tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote(
      "0700.HK",
      "HKEX buy zone HK$480",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "Wait for 20d SMA retest",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "9988.HK",
      "Watch cloud margin expansion",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "Hold under 1% risk budget",
      new Date("2026-12-21T09:00:00.000Z"),
    );

    // Pin 0700.HK and LLY only -> filtered Pinned order is strictly ["0700.HK", "LLY"]
    togglePinnedTicker("700.HK");
    togglePinnedTicker("LLY");

    render(<ProfileNotebookCard />);

    fireEvent.click(screen.getByTestId("notebook-filter-pinned"));
    const blitzBtn = screen.getByTestId("notebook-blitz-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Noted (2)");

    soundSpy.mockClear();
    fireEvent.click(blitzBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "0700.HK" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 2");
    expect(
      within(drawer).getByTestId("pulse-saved-note-preview"),
    ).toHaveTextContent("HKEX buy zone HK$480");

    // Step forward -> advances strictly to LLY (never visits NVDA or 9988.HK)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    await waitFor(() => {
      expect(
        within(drawer).getByRole("heading", { name: "LLY" }),
      ).toBeInTheDocument();
    });
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("2 / 2");
    expect(
      within(drawer).getByTestId("pulse-saved-note-preview"),
    ).toHaveTextContent("Hold under 1% risk budget");

    // Step forward again -> wraps cleanly back to 0700.HK
    fireEvent.keyDown(document, { key: "ArrowRight" });
    await waitFor(() => {
      expect(
        within(drawer).getByRole("heading", { name: "0700.HK" }),
      ).toBeInTheDocument();
    });
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 2");
  });

  it("snapshots visibleNoteTickers while Blitz modal is open and resets cleanly on Escape close", async () => {
    saveTickerNote(
      "0700.HK",
      "HKEX flagship",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "US AI compute",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "US biotech leader",
      new Date("2026-12-22T09:00:00.000Z"),
    );
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("NVDA");

    render(<ProfileNotebookCard />);

    // Filter to Pinned (2) and launch Blitz snapshot ["0700.HK", "NVDA"]
    fireEvent.click(screen.getByTestId("notebook-filter-pinned"));
    fireEvent.click(screen.getByTestId("notebook-blitz-btn"));

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 2");

    // Clearing pins live widens the underlying card back to All (3 notes),
    // while the open Blitz modal remains locked to its 2-ticker snapshot
    act(() => {
      clearPinnedTickers();
    });
    expect(screen.getByTestId("notebook-blitz-btn")).toHaveTextContent(
      "Blitz Noted (3)",
    );
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 2");

    fireEvent.keyDown(document, { key: "ArrowRight" });
    await waitFor(() => {
      expect(
        within(drawer).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
    });
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("2 / 2");

    // Escape closes cleanly and clears the snapshot queue
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).toBeNull();
    });

    // Launching Blitz again picks up the live 3-ticker queue cleanly
    fireEvent.click(screen.getByTestId("notebook-blitz-btn"));
    const reopened = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(reopened).getByRole("heading", { name: "0700.HK" }),
    ).toBeInTheDocument();
    expect(
      within(reopened).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 3");
  });

  it("launches single-ticker Blitz cleanly from search-narrowed view and closes on Escape", async () => {
    saveTickerNote(
      "0700.HK",
      "HKEX flagship",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "Single search thesis note",
      new Date("2026-12-23T09:00:00.000Z"),
    );

    render(<ProfileNotebookCard />);

    fireEvent.change(screen.getByTestId("notebook-search-input"), {
      target: { value: "NVDA" },
    });
    const blitzBtn = screen.getByTestId("notebook-blitz-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Noted (1)");

    fireEvent.click(blitzBtn);

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("pulse-saved-note-preview"),
    ).toHaveTextContent("Single search thesis note");
    expect(within(drawer).queryByTestId("instant-brief-stepper")).toBeNull();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).toBeNull();
    });
  });

  it("enforces Cycle 139A craft invariants: zero .al-glass/backdrop-blur, zero useEffect setState, zero duplicate icons/checkmarks, print:hidden, and mobile-safe flex-wrap classes", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/ProfileNotebookCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    const effectMatches =
      source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    expect(effectMatches.length).toBe(1);
    for (const effectBlock of effectMatches) {
      expect(effectBlock).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    saveTickerNote("0700.HK", "Core HKEX holding");
    saveTickerNote("NVDA", "Core US AI holding");
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135,
      currency: "USD",
    });
    togglePinnedTicker("0700.HK");

    const { container } = render(<ProfileNotebookCard />);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Zero duplicate checkmarks / stars alongside SVG icons
    for (const el of container.querySelectorAll("button, span")) {
      if (el.querySelector("svg")) {
        expect(el.textContent ?? "").not.toContain("✓");
        expect(el.textContent ?? "").not.toContain("★");
      }
    }

    const pinnedBtn = screen.getByTestId("notebook-filter-pinned");
    expect(pinnedBtn.className).toContain("al-print-hide");
    expect(pinnedBtn.className).toContain("print:hidden");
    expect(pinnedBtn.className).toContain("whitespace-nowrap");
    expect(pinnedBtn.className).toContain("max-w-full");
    expect(pinnedBtn.className).toContain("shrink-0");
    expect(pinnedBtn.className).not.toContain("al-chip-btn");
    expect(pinnedBtn.className).not.toContain("al-glass");
    expect(pinnedBtn.className).not.toContain("backdrop-blur");

    const blitzBtn = screen.getByTestId("notebook-blitz-btn");
    expect(blitzBtn.className).toContain("al-print-hide");
    expect(blitzBtn.className).toContain("print:hidden");
    expect(blitzBtn.className).toContain("whitespace-nowrap");
    expect(blitzBtn.className).toContain("max-w-full");
    expect(blitzBtn.className).toContain("shrink-0");
    expect(blitzBtn.className).not.toContain("al-chip-btn");
    expect(blitzBtn.className).not.toContain("al-glass");
    expect(blitzBtn.className).not.toContain("backdrop-blur");

    // Mobile-safe wrapping parents
    const actionBar = blitzBtn.parentElement;
    expect(actionBar?.className).toContain("min-w-0");
    expect(actionBar?.className).toContain("max-w-full");
    expect(actionBar?.className).toContain("flex-wrap");
    expect(actionBar?.className).toContain("print:hidden");

    const filterGroup = screen.getByTestId("notebook-market-filter-group");
    expect(filterGroup.className).toContain("min-w-0");
    expect(filterGroup.className).toContain("max-w-full");
    expect(filterGroup.className).toContain("flex-wrap");
    expect(filterGroup.className).toContain("print:hidden");
  });
});
