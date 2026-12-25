/**
 * Unit & integration tests for Cycle 179 Track 179A — Active-Demo 1-Click
 * Persona Hot-Switch Strip (`GuidedDemoLauncher`):
 * 1. Inactive state keeps hot-switch strip hidden and never auto-seeds stores.
 * 2. Active state renders `guided-demo-active-persona-switcher` (`role="group"`,
 *    `aria-label="Switch active demo persona"`, `Switch persona:` micro-label,
 *    and 3 tactile pill buttons mapped from `GUIDED_DEMO_PERSONAS`).
 * 3. Active/inactive `aria-pressed`, `data-active`, `title`, and solid high-contrast
 *    light/dark brushed-gold classes across all 3 personas.
 * 4. 1-click hot-swapping across `hk-commuter`, `dividend-income`, and `us-growth`
 *    updates `data-demo-persona`, active badge, subtitle, `Decision Desk →` href,
 *    tailored `guided-demo-compare-link`, all 7 live stores, and fires `playDeskSound("complete")`.
 * 5. Clicking the already-active persona pill is a strict no-op (no re-seed, no audio).
 * 6. Pre-demo user private notes & custom desk weights survive multi-step UI hot-swaps
 *    and restore cleanly on `Reset Demo`, while switcher hides and selector resets to default.
 * 7. Multi-instance & cross-tab reactivity, `/` Home + `/plans` mount integration,
 *    zero duplicate records on rapid cycling, and permanent solid-surface / zero-useEffect guards.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GuidedDemoLauncher } from "@/components/GuidedDemoLauncher";
import {
  DEFAULT_GUIDED_DEMO_PERSONA,
  GUIDED_DEMO_CHANGE_EVENT,
  GUIDED_DEMO_PERSONAS,
  GUIDED_DEMO_PERSONA_STORAGE_KEY,
  GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY,
  GUIDED_DEMO_PRE_NOTES_BACKUP_KEY,
  GUIDED_DEMO_STORAGE_KEY,
  getGuidedDemoPersona,
  isGuidedDemoActive,
  resetGuidedDemoWorkspace,
  seedGuidedHkUsDemoWorkspace,
  useGuidedDemoActive,
  useGuidedDemoPersona,
  type GuidedDemoPersonaId,
} from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  computeDisciplineStreak,
  useDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  clearAllLevelAlerts,
  useLevelAlerts,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  readPinnedTickers,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  getPortfolioState,
  usePortfolioState,
} from "@/lib/portfolio-store";
import {
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
  usePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  clearTickerNotes,
  readTickerNotes,
  saveTickerNote,
  useTickerNotes,
} from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  computeJournalDisciplineStats,
  readTradeJournal,
  useTradeJournal,
} from "@/lib/trade-journal-store";
import {
  DESK_WEIGHTS_STORAGE_KEY,
  readStoredDeskWeights,
} from "@/lib/workspace-backup";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(actual.playDeskSound),
  };
});

vi.mock("@/lib/api", () => ({
  fetchSignals: vi
    .fn()
    .mockResolvedValue({ items: [], total: 0, page: 1, page_size: 80 }),
  fetchPerformance: vi.fn().mockRejectedValue(new Error("offline")),
  fetchWatchlist: vi.fn().mockResolvedValue([]),
  fetchAgents: vi.fn().mockResolvedValue([]),
  fetchPipelineTrust: vi.fn().mockResolvedValue(null),
  fetchPipelineHealth: vi.fn().mockResolvedValue(null),
  fetchMarketCatalysts: vi.fn().mockRejectedValue(new Error("offline")),
  fetchMarketQuotes: vi.fn().mockRejectedValue(new Error("offline")),
  fetchMarketRegime: vi.fn().mockRejectedValue(new Error("offline")),
  fetchMarketFx: vi.fn().mockRejectedValue(new Error("offline")),
}));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

/**
 * Live subscriber probe verifying all 7 workspace stores plus demo flags update
 * synchronously in the same render cycle when hot-swapping personas.
 */
function LiveWorkspaceProbe() {
  const demoActive = useGuidedDemoActive();
  const activePersona = useGuidedDemoPersona();
  const portfolio = usePortfolioState();
  const trades = useTradeJournal();
  const history = useDisciplineHistory();
  const risk = usePersonalRiskProfile();
  const alerts = useLevelAlerts();
  const pinned = usePinnedTickers();
  const notes = useTickerNotes();
  const streak = computeDisciplineStreak(history);

  return (
    <div data-testid="live-workspace-probe">
      <span data-testid="ws-active">{String(demoActive)}</span>
      <span data-testid="ws-persona">{activePersona}</span>
      <span data-testid="ws-tickers">
        {portfolio.holdings.map((h) => h.ticker).join(",")}
      </span>
      <span data-testid="ws-cash-usd">{portfolio.idleCashUsd}</span>
      <span data-testid="ws-cash-hkd">{portfolio.idleCashHkd}</span>
      <span data-testid="ws-trade-tickers">
        {trades.map((t) => t.ticker).join(",")}
      </span>
      <span data-testid="ws-streak">{streak.currentStreakDays}</span>
      <span data-testid="ws-risk-pct">{risk.defaultRiskPct}</span>
      <span data-testid="ws-risk-broker">{risk.preferredBroker}</span>
      <span data-testid="ws-alert-tickers">
        {alerts
          .map((a) => a.ticker)
          .sort()
          .join(",")}
      </span>
      <span data-testid="ws-pinned">{pinned.join(",")}</span>
      <span data-testid="ws-notes">{Object.keys(notes).sort().join(",")}</span>
    </div>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetGuidedDemoWorkspace();
  vi.mocked(deskAudio.playDeskSound).mockClear();
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearDisciplineHistory();
  resetPersonalRiskProfile();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe("Cycle 179A — Active-Demo 1-Click Persona Hot-Switch Strip (GuidedDemoLauncher)", () => {
  it("keeps the active hot-switch strip hidden when inactive in both inline and banner variants without auto-seeding", () => {
    const { rerender } = render(<GuidedDemoLauncher variant="inline" />);

    expect(
      screen.queryByTestId("guided-demo-active-persona-switcher"),
    ).not.toBeInTheDocument();
    for (const persona of GUIDED_DEMO_PERSONAS) {
      expect(
        screen.queryByTestId(`guided-demo-switch-${persona.id}`),
      ).not.toBeInTheDocument();
    }
    expect(isGuidedDemoActive()).toBe(false);
    expect(getPortfolioState().holdings).toHaveLength(0);

    rerender(<GuidedDemoLauncher variant="banner" />);
    expect(
      screen.queryByTestId("guided-demo-active-persona-switcher"),
    ).not.toBeInTheDocument();
    expect(isGuidedDemoActive()).toBe(false);
  });

  it("renders the active hot-switch strip with exact group ARIA, micro-label, responsive wrapping, and all 3 persona shortLabels", () => {
    render(<GuidedDemoLauncher variant="inline" />);
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    const switcher = screen.getByTestId("guided-demo-active-persona-switcher");
    expect(switcher).toHaveAttribute("role", "group");
    expect(switcher).toHaveAttribute("aria-label", "Switch active demo persona");
    expect(switcher.className).toContain("min-w-0");
    expect(switcher.className).toContain("max-w-full");
    expect(switcher.className).toContain("flex-wrap");
    expect(switcher.className).toContain("border-t");
    expect(switcher.className).toContain("pt-2.5");
    expect(within(switcher).getByText("Switch persona:")).toBeInTheDocument();

    const buttons = within(switcher).getAllByRole("button");
    expect(buttons).toHaveLength(3);
    expect(buttons.map((b) => b.textContent)).toEqual(
      GUIDED_DEMO_PERSONAS.map((p) => p.shortLabel),
    );
  });

  it("sets exact aria-pressed, data-active, and tooltip title attributes on active vs inactive switch pills", () => {
    render(<GuidedDemoLauncher variant="inline" />);
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    const hkBtn = screen.getByTestId("guided-demo-switch-hk-commuter");
    const divBtn = screen.getByTestId("guided-demo-switch-dividend-income");
    const usBtn = screen.getByTestId("guided-demo-switch-us-growth");

    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("data-active", "true");
    expect(hkBtn).toHaveAttribute("title", "HK Office Commuter (active)");

    expect(divBtn).toHaveAttribute("aria-pressed", "false");
    expect(divBtn).toHaveAttribute("data-active", "false");
    expect(divBtn).toHaveAttribute(
      "title",
      "Switch demo to HKEX Dividend Builder — 4 HKEX holdings · 4 trades · 5d streak · 2 stops",
    );

    expect(usBtn).toHaveAttribute("aria-pressed", "false");
    expect(usBtn).toHaveAttribute("data-active", "false");
    expect(usBtn).toHaveAttribute(
      "title",
      "Switch demo to US AI & Growth Swing — 4 US holdings · 4 trades · 5d streak · 2 stops",
    );
  });

  it("applies high-contrast solid light/dark brushed-gold styling to the active pill and neutral elevated styling to inactive pills", () => {
    render(<GuidedDemoLauncher variant="banner" />);
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    const hkBtn = screen.getByTestId("guided-demo-switch-hk-commuter");
    const divBtn = screen.getByTestId("guided-demo-switch-dividend-income");
    const usBtn = screen.getByTestId("guided-demo-switch-us-growth");

    // Active brushed-gold light & dark tokens
    for (const token of [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ]) {
      expect(hkBtn.className).toContain(token);
    }

    // Inactive elevated surface tokens
    for (const inactiveBtn of [divBtn, usBtn]) {
      expect(inactiveBtn.className).toContain("border-[var(--al-outline)]");
      expect(inactiveBtn.className).toContain("bg-[var(--al-surface-elevated)]");
      expect(inactiveBtn.className).toContain("text-[var(--al-on-surface-muted)]");
      expect(inactiveBtn.className).not.toContain("bg-[#fef9eb]");
      expect(inactiveBtn.className).not.toContain("dark:bg-[#241d0c]");
    }
  });

  it("hot-swaps hk-commuter -> dividend-income in 1 click, immediately updating persona metadata, Decision Desk href, Compare link, pills, and audio", () => {
    render(<GuidedDemoLauncher variant="inline" />);
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(screen.getByTestId("guided-demo-switch-dividend-income"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-active", "true");
    expect(launcher).toHaveAttribute("data-demo-persona", "dividend-income");
    expect(
      within(launcher).getByTestId("guided-demo-active-persona"),
    ).toHaveTextContent("HKEX Dividend Builder");
    expect(
      within(launcher).getByTestId("guided-demo-active-subtitle"),
    ).toHaveTextContent("4 HKEX holdings · 4 trades · 5d streak · 2 stops");

    expect(
      within(launcher).getByRole("link", { name: /Portfolio Co-Pilot/i }),
    ).toHaveAttribute("href", "/portfolio");
    expect(
      within(launcher).getByRole("link", { name: /Discipline & Autopsy/i }),
    ).toHaveAttribute("href", "/profile");
    expect(
      within(launcher).getByRole("link", { name: /Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0005.HK");

    const compareLink = within(launcher).getByTestId("guided-demo-compare-link");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0005.HK&compare=1299.HK",
    );
    expect(compareLink).toHaveTextContent("Compare 0005.HK vs 1299.HK →");

    const divBtn = screen.getByTestId("guided-demo-switch-dividend-income");
    const hkBtn = screen.getByTestId("guided-demo-switch-hk-commuter");
    expect(divBtn).toHaveAttribute("aria-pressed", "true");
    expect(divBtn).toHaveAttribute("data-active", "true");
    expect(divBtn).toHaveAttribute("title", "HKEX Dividend Builder (active)");
    expect(divBtn.className).toContain("bg-[#fef9eb]");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn).toHaveAttribute("data-active", "false");
    expect(hkBtn).toHaveAttribute(
      "title",
      "Switch demo to HK Office Commuter — 4 holdings · 4 trades · 5d streak · 2 stops",
    );
  });

  it("atomically re-seeds all 7 live stores on hot-swap from hk-commuter -> dividend-income", () => {
    render(
      <>
        <GuidedDemoLauncher variant="inline" />
        <LiveWorkspaceProbe />
      </>,
    );

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    expect(screen.getByTestId("ws-persona")).toHaveTextContent("hk-commuter");
    expect(screen.getByTestId("ws-tickers")).toHaveTextContent(
      "0700.HK,NVDA,MSFT,1299.HK",
    );

    fireEvent.click(screen.getByTestId("guided-demo-switch-dividend-income"));

    expect(screen.getByTestId("ws-active")).toHaveTextContent("true");
    expect(screen.getByTestId("ws-persona")).toHaveTextContent("dividend-income");
    expect(screen.getByTestId("ws-tickers")).toHaveTextContent(
      "0005.HK,0941.HK,1299.HK,0700.HK",
    );
    expect(screen.getByTestId("ws-cash-usd")).toHaveTextContent("5000");
    expect(screen.getByTestId("ws-cash-hkd")).toHaveTextContent("155000");
    expect(screen.getByTestId("ws-streak")).toHaveTextContent("5");
    expect(screen.getByTestId("ws-risk-pct")).toHaveTextContent("0.5");
    expect(screen.getByTestId("ws-risk-broker")).toHaveTextContent(
      "Futu / Moomoo",
    );
    expect(screen.getByTestId("ws-alert-tickers")).toHaveTextContent(
      "0005.HK,1299.HK",
    );
    expect(screen.getByTestId("ws-pinned")).toHaveTextContent("0388.HK,0941.HK");
    expect(screen.getByTestId("ws-notes")).toHaveTextContent(
      "0005.HK,0388.HK,0941.HK",
    );

    const stats = computeJournalDisciplineStats(readTradeJournal());
    expect(stats.total).toBe(4);
    expect(stats.withDefinedStopPct).toBe(100);
    expect(window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY)).toBe(
      "dividend-income",
    );
  });

  it("hot-swaps dividend-income -> us-growth in 1 click, updating IBKR profile, US holdings, NVDA desk link, and NVDA vs MSFT compare link", () => {
    render(
      <>
        <GuidedDemoLauncher variant="banner" />
        <LiveWorkspaceProbe />
      </>,
    );

    fireEvent.click(screen.getByTestId("guided-demo-persona-dividend-income"));
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-persona", "us-growth");
    expect(
      within(launcher).getByTestId("guided-demo-active-persona"),
    ).toHaveTextContent("US AI & Growth Swing");
    expect(
      within(launcher).getByTestId("guided-demo-active-subtitle"),
    ).toHaveTextContent("4 US holdings · 4 trades · 5d streak · 2 stops");
    expect(
      within(launcher).getByRole("link", { name: /Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      within(launcher).getByTestId("guided-demo-compare-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");
    expect(
      within(launcher).getByTestId("guided-demo-compare-link"),
    ).toHaveTextContent("Compare NVDA vs MSFT →");

    expect(screen.getByTestId("ws-persona")).toHaveTextContent("us-growth");
    expect(screen.getByTestId("ws-tickers")).toHaveTextContent(
      "NVDA,MSFT,LLY,AMD",
    );
    expect(screen.getByTestId("ws-cash-usd")).toHaveTextContent("18000");
    expect(screen.getByTestId("ws-cash-hkd")).toHaveTextContent("30000");
    expect(screen.getByTestId("ws-risk-pct")).toHaveTextContent("1.5");
    expect(screen.getByTestId("ws-risk-broker")).toHaveTextContent("IBKR");
    expect(screen.getByTestId("ws-alert-tickers")).toHaveTextContent("MSFT,NVDA");
    expect(screen.getByTestId("ws-pinned")).toHaveTextContent("AVGO,TSM");
    expect(screen.getByTestId("ws-notes")).toHaveTextContent("AVGO,NVDA,TSM");
  });

  it("supports a full 3-way round-trip (hk-commuter -> dividend-income -> us-growth -> hk-commuter) without resetting", () => {
    render(<GuidedDemoLauncher variant="inline" />);
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(screen.getByTestId("guided-demo-switch-dividend-income"));
    expect(getGuidedDemoPersona()).toBe("dividend-income");

    fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));
    expect(getGuidedDemoPersona()).toBe("us-growth");

    fireEvent.click(screen.getByTestId("guided-demo-switch-hk-commuter"));
    expect(getGuidedDemoPersona()).toBe("hk-commuter");

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(3);
    expect(deskAudio.playDeskSound).toHaveBeenNthCalledWith(1, "complete");
    expect(deskAudio.playDeskSound).toHaveBeenNthCalledWith(2, "complete");
    expect(deskAudio.playDeskSound).toHaveBeenNthCalledWith(3, "complete");

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-persona", "hk-commuter");
    expect(
      within(launcher).getByTestId("guided-demo-active-persona"),
    ).toHaveTextContent("HK Office Commuter");
    expect(
      within(launcher).getByRole("link", { name: /Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(
      within(launcher).getByTestId("guided-demo-compare-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK&compare=NVDA");
    expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "MSFT",
      "1299.HK",
    ]);
    expect(readPinnedTickers()).toEqual(["LLY", "9988.HK"]);
  });

  it("treats clicking the already-active persona pill as a clean no-op across all 3 personas (no re-seed event, no sound)", () => {
    const personas: GuidedDemoPersonaId[] = [
      "hk-commuter",
      "dividend-income",
      "us-growth",
    ];

    for (const persona of personas) {
      cleanup();
      resetGuidedDemoWorkspace();
      render(<GuidedDemoLauncher variant="inline" />);

      fireEvent.click(screen.getByTestId(`guided-demo-persona-${persona}`));
      fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
      vi.mocked(deskAudio.playDeskSound).mockClear();

      const changeEvents: Event[] = [];
      const onChange = (event: Event) => changeEvents.push(event);
      window.addEventListener(GUIDED_DEMO_CHANGE_EVENT, onChange);

      try {
        const activePill = screen.getByTestId(`guided-demo-switch-${persona}`);
        expect(activePill).toHaveAttribute("aria-pressed", "true");
        expect(activePill).toHaveAttribute("data-active", "true");

        fireEvent.click(activePill);
        fireEvent.click(activePill);

        expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
        expect(changeEvents).toHaveLength(0);
        expect(getGuidedDemoPersona()).toBe(persona);
        expect(isGuidedDemoActive()).toBe(true);
      } finally {
        window.removeEventListener(GUIDED_DEMO_CHANGE_EVENT, onChange);
      }
    }
  });

  it("reflects a non-default starting persona (us-growth) in the switcher and hot-swaps cleanly back to hk-commuter", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    fireEvent.click(screen.getByTestId("guided-demo-persona-us-growth"));
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    vi.mocked(deskAudio.playDeskSound).mockClear();

    expect(
      screen.getByTestId("guided-demo-switch-us-growth"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("guided-demo-switch-hk-commuter"),
    ).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByTestId("guided-demo-switch-hk-commuter"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");
    expect(
      screen.getByTestId("guided-demo-switch-hk-commuter"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("guided-demo-switch-us-growth"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(readPersonalRiskProfile().preferredBroker).toBe("Futu / Moomoo");
  });

  it("preserves pre-existing user private ticker notes across multiple UI hot-swaps and restores them on Reset Demo", () => {
    const fixedNow = new Date("2026-06-15T06:00:00Z");
    saveTickerNote("AAPL", "Personal pre-demo AAPL thesis", fixedNow);

    render(<GuidedDemoLauncher variant="inline" />);

    // Activate default demo, then hot-swap through the other 2 personas
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    expect(readTickerNotes().AAPL).toBeUndefined();

    fireEvent.click(screen.getByTestId("guided-demo-switch-dividend-income"));
    expect(Object.keys(readTickerNotes()).sort()).toEqual([
      "0005.HK",
      "0388.HK",
      "0941.HK",
    ]);

    fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));
    expect(Object.keys(readTickerNotes()).sort()).toEqual([
      "AVGO",
      "NVDA",
      "TSM",
    ]);

    // Reset must restore the original AAPL note and remove the backup key
    fireEvent.click(screen.getByTestId("reset-guided-demo-btn"));
    expect(Object.keys(readTickerNotes())).toEqual(["AAPL"]);
    expect(readTickerNotes().AAPL?.note).toBe("Personal pre-demo AAPL thesis");
    expect(
      window.localStorage.getItem(GUIDED_DEMO_PRE_NOTES_BACKUP_KEY),
    ).toBeNull();
  });

  it("preserves pre-existing custom desk weights across multiple UI hot-swaps and restores them on Reset Demo", () => {
    const preDemoWeights = {
      preset: "risk_first" as const,
      supply_chain: 1.0,
      momentum: 1.0,
      value: 1.0,
      risk: 2.0,
    };
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify(preDemoWeights),
    );
    expect(readStoredDeskWeights()).toEqual(preDemoWeights);

    render(<GuidedDemoLauncher variant="banner" />);

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    expect(readStoredDeskWeights()).toBeNull();

    fireEvent.click(screen.getByTestId("guided-demo-switch-dividend-income"));
    fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));
    expect(readStoredDeskWeights()).toBeNull();

    fireEvent.click(screen.getByTestId("reset-guided-demo-btn"));
    expect(readStoredDeskWeights()).toEqual(preDemoWeights);
    expect(
      window.localStorage.getItem(GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY),
    ).toBeNull();
  });

  it("hides the hot-switch strip, resets selectedPersona to DEFAULT_GUIDED_DEMO_PERSONA, clears storage, and plays tick on Reset Demo after hot-swap", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));
    expect(screen.getByTestId("guided-demo-launcher")).toHaveAttribute(
      "data-demo-persona",
      "us-growth",
    );
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(screen.getByTestId("reset-guided-demo-btn"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("guided-demo-active-persona-switcher"),
    ).not.toBeInTheDocument();

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-active", "false");
    expect(launcher).toHaveAttribute(
      "data-demo-persona",
      DEFAULT_GUIDED_DEMO_PERSONA,
    );
    expect(
      screen.getByTestId(`guided-demo-persona-${DEFAULT_GUIDED_DEMO_PERSONA}`),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (HK/US)",
    );
    expect(window.localStorage.getItem(GUIDED_DEMO_STORAGE_KEY)).toBeNull();
    expect(
      window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY),
    ).toBeNull();
  });

  it("retains every pre-existing active-demo testid and all 3 jump links before and after hot-swap", () => {
    render(<GuidedDemoLauncher variant="inline" />);
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    const assertAllActiveControls = (expectedDeskHref: string) => {
      const launcher = screen.getByTestId("guided-demo-launcher");
      expect(
        within(launcher).getByTestId("guided-demo-status-dot"),
      ).toBeInTheDocument();
      expect(
        within(launcher).getByTestId("guided-demo-active-persona"),
      ).toBeInTheDocument();
      expect(
        within(launcher).getByTestId("guided-demo-active-subtitle"),
      ).toBeInTheDocument();
      expect(
        within(launcher).getByTestId("guided-demo-compare-link"),
      ).toBeInTheDocument();
      expect(
        within(launcher).getByTestId("reset-guided-demo-btn"),
      ).toBeInTheDocument();
      expect(
        within(launcher).getByTestId("guided-demo-active-persona-switcher"),
      ).toBeInTheDocument();
      expect(
        within(launcher).getByRole("link", { name: /Portfolio Co-Pilot/i }),
      ).toHaveAttribute("href", "/portfolio");
      expect(
        within(launcher).getByRole("link", { name: /Discipline & Autopsy/i }),
      ).toHaveAttribute("href", "/profile");
      expect(
        within(launcher).getByRole("link", { name: /Decision Desk/i }),
      ).toHaveAttribute("href", expectedDeskHref);
    };

    assertAllActiveControls("/tickers?ticker=0700.HK");

    fireEvent.click(screen.getByTestId("guided-demo-switch-dividend-income"));
    assertAllActiveControls("/tickers?ticker=0005.HK");

    fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));
    assertAllActiveControls("/tickers?ticker=NVDA");
  });

  it("renders working hot-switch strips in both inline and banner variants while preserving variant attributes", () => {
    for (const variant of ["inline", "banner"] as const) {
      cleanup();
      resetGuidedDemoWorkspace();
      render(<GuidedDemoLauncher variant={variant} />);

      fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
      const launcher = screen.getByTestId("guided-demo-launcher");
      expect(launcher).toHaveAttribute("data-variant", variant);
      expect(
        within(launcher).getByTestId("guided-demo-active-persona-switcher"),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));
      expect(launcher).toHaveAttribute("data-variant", variant);
      expect(launcher).toHaveAttribute("data-demo-persona", "us-growth");
      expect(
        within(launcher).getByTestId("guided-demo-active-persona"),
      ).toHaveTextContent("US AI & Growth Swing");
    }
  });

  it("reactively updates the hot-switch strip when persona changes externally via seedGuidedHkUsDemoWorkspace or cross-tab StorageEvent", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    act(() => {
      seedGuidedHkUsDemoWorkspace({ persona: "hk-commuter" });
    });
    expect(
      screen.getByTestId("guided-demo-switch-hk-commuter"),
    ).toHaveAttribute("aria-pressed", "true");

    // External programmatic re-seed (e.g. from CommandPalette)
    act(() => {
      seedGuidedHkUsDemoWorkspace({ persona: "us-growth" });
    });
    expect(
      screen.getByTestId("guided-demo-switch-us-growth"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("guided-demo-switch-us-growth"),
    ).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("guided-demo-active-persona")).toHaveTextContent(
      "US AI & Growth Swing",
    );

    // Cross-tab storage sync to dividend-income
    act(() => {
      window.localStorage.setItem(
        GUIDED_DEMO_PERSONA_STORAGE_KEY,
        "dividend-income",
      );
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: GUIDED_DEMO_PERSONA_STORAGE_KEY,
          newValue: "dividend-income",
        }),
      );
    });
    expect(
      screen.getByTestId("guided-demo-switch-dividend-income"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("guided-demo-switch-us-growth"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("guided-demo-active-persona")).toHaveTextContent(
      "HKEX Dividend Builder",
    );
    expect(screen.getByTestId("guided-demo-compare-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=0005.HK&compare=1299.HK",
    );
  });

  it("keeps multiple mounted GuidedDemoLauncher instances synchronized on 1-click hot-swap", () => {
    render(
      <>
        <div data-testid="launcher-slot-a">
          <GuidedDemoLauncher variant="inline" />
        </div>
        <div data-testid="launcher-slot-b">
          <GuidedDemoLauncher variant="banner" />
        </div>
      </>,
    );

    const slotA = screen.getByTestId("launcher-slot-a");
    const slotB = screen.getByTestId("launcher-slot-b");

    fireEvent.click(within(slotA).getByTestId("load-guided-demo-btn"));
    expect(
      within(slotB).getByTestId("guided-demo-active-persona-switcher"),
    ).toBeInTheDocument();

    fireEvent.click(
      within(slotA).getByTestId("guided-demo-switch-dividend-income"),
    );

    expect(
      within(slotB).getByTestId("guided-demo-switch-dividend-income"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(slotB).getByTestId("guided-demo-active-persona"),
    ).toHaveTextContent("HKEX Dividend Builder");
    expect(
      within(slotB).getByTestId("guided-demo-compare-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0005.HK&compare=1299.HK");
  });

  it("integrates live hot-switching on both / Home and /plans routes with clean reset", async () => {
    const [{ default: HomePage }, { default: PlansPage }] = await Promise.all([
      import("@/app/page"),
      import("@/app/plans/page"),
    ]);

    // 1. Live Home `/` route (expand Daily Desk & Tools drawer first)
    const homeView = renderWithProviders(<HomePage />);
    expect(screen.queryByTestId("guided-demo-launcher")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
    const homeLauncher = screen.getByTestId("guided-demo-launcher");
    fireEvent.click(within(homeLauncher).getByTestId("load-guided-demo-btn"));
    expect(
      within(homeLauncher).getByTestId("guided-demo-active-persona-switcher"),
    ).toBeInTheDocument();

    fireEvent.click(
      within(homeLauncher).getByTestId("guided-demo-switch-us-growth"),
    );
    expect(homeLauncher).toHaveAttribute("data-demo-persona", "us-growth");
    expect(
      within(homeLauncher).getByTestId("guided-demo-compare-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");
    fireEvent.click(within(homeLauncher).getByTestId("reset-guided-demo-btn"));
    expect(
      within(homeLauncher).queryByTestId("guided-demo-active-persona-switcher"),
    ).not.toBeInTheDocument();
    homeView.unmount();

    // 2. Live Plans `/plans` route
    const plansView = renderWithProviders(<PlansPage />);
    const plansLauncher = screen.getByTestId("guided-demo-launcher");
    fireEvent.click(within(plansLauncher).getByTestId("load-guided-demo-btn"));
    fireEvent.click(
      within(plansLauncher).getByTestId("guided-demo-switch-dividend-income"),
    );
    expect(plansLauncher).toHaveAttribute(
      "data-demo-persona",
      "dividend-income",
    );
    expect(
      within(plansLauncher).getByTestId("guided-demo-active-persona"),
    ).toHaveTextContent("HKEX Dividend Builder");
    expect(
      within(plansLauncher).getByRole("link", { name: /Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0005.HK");
    plansView.unmount();
  });

  it("maintains exact store counts with zero duplication across rapid sequential hot-swaps", () => {
    render(<GuidedDemoLauncher variant="inline" />);
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    const sequence: GuidedDemoPersonaId[] = [
      "dividend-income",
      "us-growth",
      "hk-commuter",
      "us-growth",
      "dividend-income",
    ];
    for (const target of sequence) {
      fireEvent.click(screen.getByTestId(`guided-demo-switch-${target}`));
    }

    expect(getGuidedDemoPersona()).toBe("dividend-income");
    expect(getPortfolioState().holdings).toHaveLength(4);
    expect(readTradeJournal()).toHaveLength(4);
    expect(readPinnedTickers()).toHaveLength(2);
    expect(Object.keys(readTickerNotes())).toHaveLength(3);
  });

  it("enforces permanent solid-surface, zero-legacy-chip, zero-useEffect, and mobile-safe layout invariants across DOM and source", () => {
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");
    const forbiddenChip = ["al", "chip", "btn"].join("-");

    const { container } = render(<GuidedDemoLauncher variant="banner" />);
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    for (const persona of GUIDED_DEMO_PERSONAS) {
      fireEvent.click(screen.getByTestId(`guided-demo-switch-${persona.id}`));
      expect(container.innerHTML).not.toContain(forbiddenGlass);
      expect(container.innerHTML).not.toContain(forbiddenBlur);
      expect(container.innerHTML).not.toContain(forbiddenChip);

      const switcher = screen.getByTestId("guided-demo-active-persona-switcher");
      expect(switcher.className).toContain("min-w-0");
      expect(switcher.className).toContain("max-w-full");
      expect(switcher.className).toContain("flex-wrap");
    }

    const launcherSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/GuidedDemoLauncher.tsx"),
      "utf8",
    );
    expect(launcherSource).not.toContain(forbiddenGlass);
    expect(launcherSource).not.toContain(forbiddenBlur);
    expect(launcherSource).not.toContain(forbiddenChip);
    expect(launcherSource).not.toMatch(/\buseEffect\b/);
  });
});
