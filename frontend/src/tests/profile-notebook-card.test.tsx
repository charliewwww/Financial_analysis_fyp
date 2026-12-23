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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildPrivateNotebookMarkdown,
  ProfileNotebookCard,
} from "@/components/ProfileNotebookCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearTickerNotes,
  readTickerNotes,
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

    const journal = await screen.findByTestId("trade-journal-panel");
    const notebookCard = await screen.findByTestId("profile-notebook-card");
    const backupCard = await screen.findByTestId("workspace-backup-card");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(notebookCard).toHaveAttribute("id", "private-notebook");

    // Mounted cleanly between TradeJournalPanel and directly above WorkspaceBackupCard
    expect(
      Boolean(
        journal.compareDocumentPosition(notebookCard) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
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
