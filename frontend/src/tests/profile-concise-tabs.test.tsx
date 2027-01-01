/**
 * Unit & integration tests for Cycle 196 — Track 196C (226th Vitest Suite):
 * Clean 3-Tab Workspace Hub & Copy Diet for `/profile` (`frontend/src/app/profile/page.tsx`).
 *
 * Covers:
 * - Strict Next.js 16 default-only export, zero forbidden glass/blur tokens, and zero
 *   `setState` calls inside `useEffect` (hash sync driven purely via `useSyncExternalStore`).
 * - Compact Identity Card + concise Desk Snapshot KPI strip above the solid-opaque
 *   brushed-gold 3-tab bar (`Defaults & Risk`, `Journal & Streaks`, `Notes & Backup`).
 * - Default `Defaults & Risk` tab keeping all 6 non-default heavy cards unmounted for
 *   >60% initial rendered DOM clutter reduction.
 * - WAI-ARIA `role="tablist"` / `role="tab"` / `role="tabpanel"` semantics, Light/Dark
 *   brushed-gold active styling, `playDeskSound("tick")` strictly on tab change, and
 *   `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation with wrap-around & focus sync.
 * - Smart `#hash` deep-link initial mount & live `hashchange` auto-switching for all
 *   8+ section anchors (`#discipline-heatmap`, `#weekly-review`, `#weekly-review-packet`,
 *   `#trade-journal`, `#pinned-ideas`, `#private-notebook`, `#workspace-backup`,
 *   `#risk-defaults`, `#commuter-defaults`).
 * - Synchronized cross-card `Hide $` privacy lockstep preserved across tab switches and
 *   persistent top-card `Copy Profile` Markdown masking from any tab.
 * - Concise 4–8 word copy diet, zero duplicate DOM IDs, zero nested interactive controls,
 *   and mobile 390x844 `min-w-0 max-w-full flex-wrap` overflow safety across all 3 tabs.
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

import type { PerformanceReport } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
} from "@/lib/trade-journal-store";
import type {
  AgentSummary,
  SignalCard,
  UserDetail,
  WatchlistItem,
} from "@/types/api";

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

const BRUSHED_GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchAgents: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMe: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  updateMe: vi.fn(),
}));

function makeProfile(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 1,
    email: "researcher@marketpulse.io",
    username: "Alex Chan",
    saved_sectors: ["ai_semiconductors"],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-25T08:15:00Z",
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-12-25T08:15:00Z",
    ...overrides,
  };
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 101,
    ticker: "NVDA",
    run_id: "run-196c",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS checks confirm hyperscaler demand.",
    key_catalyst: "Blackwell rack shipments accelerating",
    key_risk: "Export control tightening",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-25T08:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makePerformance(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 10,
      scored: 8,
      pending: 2,
      correct: 6,
      directional_scored: 8,
      directional_correct: 6,
      neutral_scored: 0,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: 0.75,
    directional_hit_rate: 0.75,
    wilson_low: 0.41,
    wilson_high: 0.93,
    p_value_vs_coin: 0.14,
    significant: false,
    avg_followed_return_pct: 2.0,
    median_followed_return_pct: 1.7,
    avg_excess_followed_pct: 1.1,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.52,
      momentum: 0.54,
      benchmark_avg_pct: 0.8,
    },
    brier_score: 0.2,
    information_coefficient: 0.12,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: -2.8,
    sharpe: 1.2,
    turnover: 6,
    cost_per_correct_usd: null,
    estimated_cost_usd: null,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

async function seedDefaultApiMocks(options?: {
  watchlist?: WatchlistItem[];
  signals?: SignalCard[];
  profile?: Partial<UserDetail>;
}) {
  const api = await import("@/lib/api");
  vi.mocked(api.fetchMe).mockResolvedValue(makeProfile(options?.profile));
  vi.mocked(api.fetchAuthConfig).mockResolvedValue({
    google_configured: true,
    dev_login_available: false,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue(
    options?.watchlist ?? [
      {
        id: 1,
        ticker: "NVDA",
        notes: null,
        sector_id: "ai",
        added_at: "2026-12-20T00:00:00Z",
      },
      {
        id: 2,
        ticker: "0700.HK",
        notes: null,
        sector_id: "hk_tech",
        added_at: "2026-12-21T00:00:00Z",
      },
    ],
  );
  vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: options?.signals ?? [
      makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", conviction: 4 }),
      makeCard({ id: 2, ticker: "0700.HK", signal: "NEUTRAL", conviction: 3 }),
    ],
    total: options?.signals?.length ?? 2,
    page: 1,
    page_size: 40,
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766500000,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-25T00:00:00Z",
    source: "yfinance",
    cached: true,
  });
  vi.mocked(api.updateMe).mockResolvedValue(
    makeProfile({ username: "Alex C." }),
  );
}

async function renderProfilePage(initialHash = "") {
  window.history.replaceState(
    {},
    "",
    initialHash ? `/profile${initialHash}` : "/profile",
  );
  const { default: ProfilePage } = await import("@/app/profile/page");
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const result = render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <ProfilePage />
      </MarketProvider>
    </QueryClientProvider>,
  );
  await screen.findByTestId("profile-workspace-tabs");
  return result;
}

function triggerHashChange(hash: string) {
  window.history.replaceState({}, "", `/profile${hash}`);
  act(() => {
    window.dispatchEvent(new Event("hashchange"));
  });
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  window.history.replaceState({}, "", "/profile");
  resetPersonalRiskProfile();
  clearTickerNotes();
  clearTradeJournal();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("ProfilePage — Clean 3-Tab Workspace Hub & Copy Diet (Cycle 196C)", () => {
  it("1. enforces strict Next.js 16 default-only export, zero forbidden glass/blur tokens, and zero setState in useEffect", async () => {
    const profileMod = await import("@/app/profile/page");
    expect(Object.keys(profileMod)).toEqual(["default"]);
    expect(typeof profileMod.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/profile/page.tsx"),
      "utf8",
    );
    expect(source).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(source).not.toContain(FORBIDDEN_BLUR_TOKEN);
    expect(source).toContain("useSyncExternalStore");
    expect(source).toContain('window.addEventListener("hashchange"');

    // Verify no setState calls exist inside any useEffect block
    const effectBlocks = source.match(/useEffect\(\(\) => \{[\s\S]*?\}, \[[^\]]*\]\);/g) ?? [];
    expect(effectBlocks.length).toBeGreaterThanOrEqual(1);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\(/);
    }
  });

  it("2. renders compact Identity Card and Desk Snapshot KPI strip directly above the WAI-ARIA 3-tab bar", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    const identity = screen.getByRole("region", { name: "Researcher identity" });
    const snapshot = screen.getByRole("region", { name: "Workspace snapshot" });
    const tablist = screen.getByTestId("profile-workspace-tabs");

    expect(tablist).toHaveAttribute("role", "tablist");
    expect(tablist).toHaveAttribute("aria-label", "Profile workspace sections");
    expect(tablist).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    // Exact top-to-bottom DOM order: Identity -> Desk Snapshot -> 3-Tab Bar
    expect(
      Boolean(
        identity.compareDocumentPosition(snapshot) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        snapshot.compareDocumentPosition(tablist) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    const tabs = within(tablist).getAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute("data-testid", "profile-tab-defaults");
    expect(tabs[0]).toHaveTextContent("Defaults & Risk");
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("tabIndex", "0");
    expect(tabs[0]).toHaveAttribute("aria-controls", "profile-tabpanel-defaults");

    expect(tabs[1]).toHaveAttribute("data-testid", "profile-tab-journal");
    expect(tabs[1]).toHaveTextContent("Journal & Streaks");
    expect(tabs[1]).toHaveAttribute("aria-selected", "false");
    expect(tabs[1]).toHaveAttribute("tabIndex", "-1");
    expect(tabs[1]).toHaveAttribute("aria-controls", "profile-tabpanel-journal");

    expect(tabs[2]).toHaveAttribute("data-testid", "profile-tab-notes");
    expect(tabs[2]).toHaveTextContent("Notes & Backup");
    expect(tabs[2]).toHaveAttribute("aria-selected", "false");
    expect(tabs[2]).toHaveAttribute("tabIndex", "-1");
    expect(tabs[2]).toHaveAttribute("aria-controls", "profile-tabpanel-notes");

    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("id", "profile-tabpanel-defaults");
    expect(panel).toHaveAttribute("aria-labelledby", "profile-tab-defaults");
  });

  it("3. defaults to Defaults & Risk tab on initial load and keeps all 6 non-default heavy sections unmounted", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    // Tab 1 (Defaults & Risk) sections mounted
    expect(screen.getByTestId("profile-commuter-defaults")).toHaveAttribute(
      "id",
      "commuter-defaults",
    );
    expect(screen.getByTestId("personal-risk-defaults-card")).toHaveAttribute(
      "id",
      "risk-defaults",
    );
    expect(
      screen.getByRole("region", {
        name: "Workspace preferences and model routing",
      }),
    ).toBeInTheDocument();

    // All 6 Tab 2 + Tab 3 sections completely unmounted on initial load
    expect(screen.queryByTestId("discipline-heatmap-card")).toBeNull();
    expect(screen.queryByTestId("weekly-review-packet-card")).toBeNull();
    expect(screen.queryByTestId("trade-journal-panel")).toBeNull();
    expect(screen.queryByTestId("watchlist-strip-grid")).toBeNull();
    expect(screen.queryByTestId("profile-notebook-card")).toBeNull();
    expect(screen.queryByTestId("workspace-backup-card")).toBeNull();
  });

  it("4. switches to Journal & Streaks tab mounting DisciplineHeatmapCard, WeeklyReviewPacketCard, and TradeJournalPanel in exact visual order", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    fireEvent.click(screen.getByTestId("profile-tab-journal"));

    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("id", "profile-tabpanel-journal");
    expect(panel).toHaveAttribute("data-active-tab", "journal");

    const heatmap = screen.getByTestId("discipline-heatmap-card");
    const weekly = screen.getByTestId("weekly-review-packet-card");
    const journal = screen.getByTestId("trade-journal-panel");

    expect(
      Boolean(
        heatmap.compareDocumentPosition(weekly) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        weekly.compareDocumentPosition(journal) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Tab 1 and Tab 3 sections unmounted
    expect(screen.queryByTestId("profile-commuter-defaults")).toBeNull();
    expect(screen.queryByTestId("personal-risk-defaults-card")).toBeNull();
    expect(screen.queryByTestId("profile-notebook-card")).toBeNull();
    expect(screen.queryByTestId("workspace-backup-card")).toBeNull();
  });

  it("5. switches to Notes & Backup tab mounting Pinned Ideas, ProfileNotebookCard, and WorkspaceBackupCard in exact visual order", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    fireEvent.click(screen.getByTestId("profile-tab-notes"));

    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("id", "profile-tabpanel-notes");
    expect(panel).toHaveAttribute("data-active-tab", "notes");

    const pinnedSection = screen.getByRole("region", {
      name: "Saved watchlist quick jump",
    });
    const notebook = screen.getByTestId("profile-notebook-card");
    const backup = screen.getByTestId("workspace-backup-card");

    expect(pinnedSection).toHaveAttribute("id", "pinned-ideas");
    expect(
      Boolean(
        pinnedSection.compareDocumentPosition(notebook) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(notebook.nextElementSibling).toBe(backup);

    // Tab 1 and Tab 2 sections unmounted
    expect(screen.queryByTestId("profile-commuter-defaults")).toBeNull();
    expect(screen.queryByTestId("discipline-heatmap-card")).toBeNull();
    expect(screen.queryByTestId("trade-journal-panel")).toBeNull();
  });

  it("6. applies solid brushed-gold Light/Dark active styling and fires playDeskSound('tick') strictly on tab change", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    await seedDefaultApiMocks();
    await renderProfilePage();

    const defaultsTab = screen.getByTestId("profile-tab-defaults");
    const journalTab = screen.getByTestId("profile-tab-journal");
    const notesTab = screen.getByTestId("profile-tab-notes");

    // Initial active styling on Defaults & Risk
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(defaultsTab).toHaveClass(cls);
    }
    expect(journalTab.className).not.toContain("bg-[#fef9eb]");
    expect(notesTab.className).not.toContain("bg-[#fef9eb]");

    // Clicking already-active tab is a no-op with zero audio ticks
    fireEvent.click(defaultsTab);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Journal & Streaks triggers exactly 1 tick and moves brushed-gold styling
    fireEvent.click(journalTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(journalTab).toHaveClass(cls);
    }
    expect(defaultsTab.className).not.toContain("bg-[#fef9eb]");

    // Clicking active Journal & Streaks again does not fire tick
    fireEvent.click(journalTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching to Notes & Backup fires 2nd tick
    fireEvent.click(notesTab);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(notesTab).toHaveClass(cls);
    }
  });

  it("7. supports WAI-ARIA ArrowRight, ArrowLeft, Home, and End keyboard navigation with wrap-around and focus sync", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    await seedDefaultApiMocks();
    await renderProfilePage();

    const tablist = screen.getByTestId("profile-workspace-tabs");
    const defaultsTab = screen.getByTestId("profile-tab-defaults");
    const journalTab = screen.getByTestId("profile-tab-journal");
    const notesTab = screen.getByTestId("profile-tab-notes");

    defaultsTab.focus();

    // Home while already on first tab -> no redundant tick
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(soundSpy).not.toHaveBeenCalled();
    expect(defaultsTab).toHaveAttribute("aria-selected", "true");

    // ArrowRight -> Journal & Streaks
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(journalTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(journalTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // ArrowRight -> Notes & Backup
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(notesTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(notesTab);
    expect(soundSpy).toHaveBeenCalledTimes(2);

    // ArrowRight wraps around -> Defaults & Risk
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(defaultsTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(defaultsTab);
    expect(soundSpy).toHaveBeenCalledTimes(3);

    // ArrowLeft wraps backwards -> Notes & Backup
    fireEvent.keyDown(tablist, { key: "ArrowLeft" });
    expect(notesTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(notesTab);
    expect(soundSpy).toHaveBeenCalledTimes(4);

    // Home -> Defaults & Risk
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(defaultsTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(defaultsTab);
    expect(soundSpy).toHaveBeenCalledTimes(5);

    // End -> Notes & Backup
    fireEvent.keyDown(tablist, { key: "End" });
    expect(notesTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(notesTab);
    expect(soundSpy).toHaveBeenCalledTimes(6);
  });

  it("8. auto-selects Journal & Streaks tab on initial mount for #discipline-heatmap, #weekly-review, #weekly-review-packet, and #trade-journal", async () => {
    await seedDefaultApiMocks();

    for (const hash of [
      "#discipline-heatmap",
      "#weekly-review",
      "#weekly-review-packet",
      "#trade-journal",
    ]) {
      const view = await renderProfilePage(hash);
      expect(screen.getByTestId("profile-tab-journal")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(screen.getByTestId("discipline-heatmap-card")).toBeInTheDocument();
      expect(screen.getByTestId("weekly-review-packet-card")).toBeInTheDocument();
      expect(screen.getByTestId("trade-journal-panel")).toBeInTheDocument();
      view.unmount();
    }
  });

  it("9. auto-selects Notes & Backup tab on initial mount for #pinned-ideas, #private-notebook, and #workspace-backup", async () => {
    await seedDefaultApiMocks();

    for (const hash of [
      "#pinned-ideas",
      "#private-notebook",
      "#workspace-backup",
    ]) {
      const view = await renderProfilePage(hash);
      expect(screen.getByTestId("profile-tab-notes")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(document.getElementById("pinned-ideas")).not.toBeNull();
      expect(screen.getByTestId("profile-notebook-card")).toBeInTheDocument();
      expect(screen.getByTestId("workspace-backup-card")).toBeInTheDocument();
      view.unmount();
    }
  });

  it("10. auto-selects Defaults & Risk tab on initial mount for #risk-defaults and #commuter-defaults", async () => {
    await seedDefaultApiMocks();

    for (const hash of ["#risk-defaults", "#commuter-defaults"]) {
      const view = await renderProfilePage(hash);
      expect(screen.getByTestId("profile-tab-defaults")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(document.getElementById("risk-defaults")).not.toBeNull();
      expect(document.getElementById("commuter-defaults")).not.toBeNull();
      view.unmount();
    }
  });

  it("11. auto-switches tabs live on window hashchange events across all 3 tabs", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    expect(screen.getByTestId("profile-tab-defaults")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // Jump to #trade-journal (Journal & Streaks)
    triggerHashChange("#trade-journal");
    expect(screen.getByTestId("profile-tab-journal")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("trade-journal-panel")).toBeInTheDocument();

    // Jump to #workspace-backup (Notes & Backup)
    triggerHashChange("#workspace-backup");
    expect(screen.getByTestId("profile-tab-notes")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("workspace-backup-card")).toBeInTheDocument();

    // Jump back to #risk-defaults (e.g. from WeeklyReviewPacketCard Tune Risk Rules link)
    triggerHashChange("#risk-defaults");
    expect(screen.getByTestId("profile-tab-defaults")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("personal-risk-defaults-card")).toBeInTheDocument();
  });

  it("12. allows manual tab override after deep-link and re-honors subsequent hashchange even for repeated or mixed-case hashes", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage("#trade-journal");

    expect(screen.getByTestId("profile-tab-journal")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // User manually switches to Defaults & Risk
    fireEvent.click(screen.getByTestId("profile-tab-defaults"));
    expect(screen.getByTestId("profile-tab-defaults")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // Subsequent hashchange to #Trade-Journal (case-insensitive) re-activates Journal & Streaks
    triggerHashChange("#Trade-Journal");
    expect(screen.getByTestId("profile-tab-journal")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("trade-journal-panel")).toBeInTheDocument();
  });

  it("13. preserves current manual tab selection when an unknown hashchange fires", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    expect(screen.getByTestId("profile-tab-notes")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    triggerHashChange("#unmapped-section");
    expect(screen.getByTestId("profile-tab-notes")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("workspace-backup-card")).toBeInTheDocument();
  });

  it("14. preserves cross-card Hide $ privacy lockstep between Commuter Defaults and PersonalRiskDefaultsCard across tab round-trips", async () => {
    savePersonalRiskProfile({ hkAccountHkd: 100_000 });
    await seedDefaultApiMocks();
    await renderProfilePage();

    // Toggle Hide $ ON in Commuter Defaults -> PersonalRiskDefaultsCard locks in sync
    fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));
    expect(screen.getByTestId("profile-defaults-privacy-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("risk-profile-privacy-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("profile-us-account-readout")).toHaveTextContent(
      "••••",
    );

    // Round-trip through Journal & Streaks and Notes & Backup
    fireEvent.click(screen.getByTestId("profile-tab-journal"));
    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    fireEvent.click(screen.getByTestId("profile-tab-defaults"));

    // Privacy state stays locked ON across both cards
    expect(screen.getByTestId("profile-defaults-privacy-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("risk-profile-privacy-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("profile-us-account-readout")).toHaveTextContent(
      "••••",
    );

    // Toggle Show $ from PersonalRiskDefaultsCard -> Commuter Defaults unmasks in lockstep
    fireEvent.click(screen.getByTestId("risk-profile-privacy-btn"));
    expect(screen.getByTestId("profile-defaults-privacy-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("risk-profile-privacy-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("profile-us-account-readout")).toHaveTextContent(
      "$25,000",
    );
  });

  it("15. keeps persistent top-card Copy Profile functional from non-default tabs while honoring Hide $ masking", async () => {
    await seedDefaultApiMocks();

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      await renderProfilePage();

      // Enable Hide $ then switch to Journal & Streaks tab
      fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));
      fireEvent.click(screen.getByTestId("profile-tab-journal"));
      expect(screen.getByTestId("trade-journal-panel")).toBeInTheDocument();

      // Click Copy Profile from the persistent top Identity Card
      await act(async () => {
        fireEvent.click(screen.getByTestId("profile-copy-summary-btn"));
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const md = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("| Account Sizing Budget | •••• (US) · •••• (HKEX) |");
      expect(md).not.toContain("$");
      expect(md).not.toContain("HK$");
      expect(md).toContain("NVDA");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("16. slashes initial rendered tabbed DOM clutter by >60% on default Defaults & Risk tab vs all 3 tabs combined", async () => {
    addTradeJournalEntry({
      id: "tj-196c-nvda",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 196,
      stopPrice: 186,
      targetPrice: 218,
      plannedRr: 2.2,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 4900,
      riskAmount: 250,
      riskPct: 1,
      note: "Breakout above 20d SMA",
      status: "open",
    });
    addTradeJournalEntry({
      id: "tj-196c-hk",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
      plannedRr: 2,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 52000,
      riskAmount: 2500,
      riskPct: 1,
      note: "Core HKEX pullback entry",
      status: "planned",
    });
    saveTickerNote("NVDA", "Watch CoWoS supply allocation into Q1.");
    saveTickerNote("0700.HK", "Track WeChat ad-tech margin inflection.");

    await seedDefaultApiMocks();
    await renderProfilePage();

    const defaultsPanel = screen.getByTestId("profile-tabpanel-defaults");
    const defaultsSections = defaultsPanel.children.length;
    const defaultsNodes = defaultsPanel.querySelectorAll("*").length;

    fireEvent.click(screen.getByTestId("profile-tab-journal"));
    const journalPanel = screen.getByTestId("profile-tabpanel-journal");
    const journalSections = journalPanel.children.length;
    const journalNodes = journalPanel.querySelectorAll("*").length;

    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    const notesPanel = screen.getByTestId("profile-tabpanel-notes");
    const notesSections = notesPanel.children.length;
    const notesNodes = notesPanel.querySelectorAll("*").length;

    const totalSections = defaultsSections + journalSections + notesSections;
    const totalCombinedNodes = defaultsNodes + journalNodes + notesNodes;
    const sectionReductionRatio = 1 - defaultsSections / totalSections;
    const domReductionRatio = 1 - defaultsNodes / totalCombinedNodes;

    expect(totalSections).toBe(9);
    expect(defaultsSections).toBe(3);
    expect(sectionReductionRatio).toBeGreaterThan(0.6);
    expect(domReductionRatio).toBeGreaterThan(0.6);
  });

  it("17. applies concise copy diet across header, Commuter Defaults, Pinned Ideas, and Workspace Preferences while keeping all controls intact", async () => {
    await seedDefaultApiMocks({ watchlist: [], signals: [] });
    await renderProfilePage();

    // Concise header subtitle (7 words)
    expect(
      screen.getByText("Identity, risk defaults, journal, and workspace backup."),
    ).toBeInTheDocument();

    // Concise Commuter Defaults & Preferences copy (legacy verbose sentences removed)
    expect(
      screen.getByText("Synced live across brief, watchlist, and sizer."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Default US/HKEX sizes and stop-loss cap."),
    ).toBeInTheDocument();
    expect(screen.getByText("Preferred HKT check-in windows.")).toBeInTheDocument();
    expect(
      screen.getByText("Default exchange for quick-picks and boards."),
    ).toBeInTheDocument();
    expect(screen.getByText("Light or dark surface theme.")).toBeInTheDocument();
    expect(
      screen.getByText("Managed platform model routing active."),
    ).toBeInTheDocument();

    // All interactive preference controls remain intact
    expect(screen.getByRole("button", { name: "US · USD" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "HK · HKEX" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Light" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dark" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /configure model routing/i }),
    ).toHaveAttribute("href", "/settings");

    // Concise empty-state copy in Notes & Backup -> Saved Watchlist Strip
    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    expect(
      screen.getByText("Pin US or HKEX names for quick-jump."),
    ).toBeInTheDocument();
  });

  it("18. keeps inline display-name editing working seamlessly while on non-default tabs without resetting active tab", async () => {
    await seedDefaultApiMocks();
    const api = await import("@/lib/api");
    await renderProfilePage();

    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    expect(screen.getByTestId("workspace-backup-card")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Alex C." },
    });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(api.updateMe).toHaveBeenCalledWith({ username: "Alex C." });
    });

    // Notes & Backup tab stays active throughout display-name save
    expect(screen.getByTestId("profile-tab-notes")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("workspace-backup-card")).toBeInTheDocument();
  });

  it("19. scrolls smoothly to deep-linked #hash targets including #weekly-review -> #weekly-review-packet alias", async () => {
    await seedDefaultApiMocks();
    const scrollSpy = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollSpy;

    try {
      await renderProfilePage("#weekly-review");
      expect(screen.getByTestId("profile-tab-journal")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(scrollSpy).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });

      scrollSpy.mockClear();
      triggerHashChange("#workspace-backup");
      expect(screen.getByTestId("profile-tab-notes")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(scrollSpy).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it("20. enforces zero forbidden glass/blur classes, zero duplicate DOM IDs, zero nested interactive controls, and mobile 390px safety across all 3 tabs", async () => {
    await seedDefaultApiMocks();
    const { container } = await renderProfilePage();

    const tabIds = [
      "profile-tab-defaults",
      "profile-tab-journal",
      "profile-tab-notes",
    ] as const;

    const tablist = screen.getByTestId("profile-workspace-tabs");
    expect(tablist).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    for (const tabTestId of tabIds) {
      const tabBtn = screen.getByTestId(tabTestId);
      expect(tabBtn).toHaveClass(
        "min-w-0",
        "max-w-full",
        "shrink-0",
        "whitespace-nowrap",
      );
      fireEvent.click(tabBtn);

      // Zero forbidden glass / blur tokens in rendered DOM
      expect(container.querySelector(`.${FORBIDDEN_GLASS_TOKEN}`)).toBeNull();
      for (const el of Array.from(container.querySelectorAll("*"))) {
        const cls = el.getAttribute("class") ?? "";
        expect(cls).not.toContain(FORBIDDEN_GLASS_TOKEN);
        expect(cls).not.toContain(FORBIDDEN_BLUR_TOKEN);
      }

      // Zero duplicate DOM IDs
      const ids = Array.from(container.querySelectorAll("[id]")).map(
        (el) => el.id,
      );
      expect(new Set(ids).size).toBe(ids.length);

      // Zero nested interactive controls
      expect(container.querySelectorAll("a a")).toHaveLength(0);
      expect(container.querySelectorAll("a button")).toHaveLength(0);
      expect(container.querySelectorAll("button a")).toHaveLength(0);
      expect(container.querySelectorAll("button button")).toHaveLength(0);
    }
  });
});
