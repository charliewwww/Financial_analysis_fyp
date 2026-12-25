/**
 * Unit & integration tests for Cycle 178 Track 178C:
 * Live `/profile` Commuter Defaults `Hide $` / `Show $` Privacy Mask & Masked Profile Export.
 *
 * Covers:
 * - `profile-defaults-privacy-btn` default state, header layout beside `Live Synced`,
 *   brushed-gold light/dark active styling, print-hide & mobile-safe classes, and desk tick sound.
 * - `profile-us-account-readout`, `profile-hk-account-readout` (preset & custom), and
 *   `profile-risk-preview` dollar masking while preserving Sleep-Well concurrent trade counts.
 * - Interactive US/HK presets, Risk % pills, external storage sync, Commute Routine switches,
 *   and triage reset remaining 100% functional while privacy mode is active.
 * - `profile-copy-summary-btn` Markdown export masking with zero `$` or `HK$` leakage across
 *   default, custom, BYO routing, and clipboard-fallback flows.
 * - Next.js 16 default-only page export and solid museum-editorial surface hygiene.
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
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { LLM_CREDS_STORAGE_KEY } from "@/lib/llm-creds";
import { MarketProvider } from "@/lib/market-context";
import type { PerformanceReport } from "@/lib/api";
import type {
  AgentSummary,
  SignalCard,
  UserDetail,
  WatchlistItem,
} from "@/types/api";

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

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
    email: "commuter@marketpulse.io",
    username: "Alex Wong",
    saved_sectors: ["ai_semiconductors"],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-24T08:15:00Z",
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-12-24T08:15:00Z",
    ...overrides,
  };
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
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
    run_id: "run-101",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS checks confirm hyperscaler demand.",
    key_catalyst: "Blackwell rack shipments accelerating",
    key_risk: "Export control tightening",
    confidence: 0.84,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-24T08:00:00Z",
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
}) {
  const api = await import("@/lib/api");
  vi.mocked(api.fetchMe).mockResolvedValue(makeProfile());
  vi.mocked(api.fetchAuthConfig).mockResolvedValue({
    google_configured: true,
    dev_login_available: false,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue(options?.watchlist ?? []);
  vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: options?.signals ?? [],
    total: options?.signals?.length ?? 0,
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
    as_of: "2026-12-24T00:00:00Z",
    source: "yfinance",
    cached: true,
  });
  vi.mocked(api.updateMe).mockResolvedValue(makeProfile());
}

async function renderProfilePage() {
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
  await screen.findByTestId("profile-commuter-defaults");
  return result;
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  window.history.replaceState({}, "", "/profile");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Profile Commuter Defaults — Hide $ / Show $ Privacy Mask & Masked Profile Export", () => {
  it("renders profile-defaults-privacy-btn beside Live Synced with default unmasked state, solid neutral classes, and print suppression", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    const defaultsCard = screen.getByTestId("profile-commuter-defaults");
    const privacyBtn = within(defaultsCard).getByTestId(
      "profile-defaults-privacy-btn",
    );

    expect(privacyBtn).toHaveAttribute("type", "button");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-active", "false");
    expect(privacyBtn).toHaveAttribute("aria-label", "Hide dollar amounts");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn.querySelector("svg")).not.toBeNull();

    // Right beside Live Synced inside the print-hidden flex header container
    const headerGroup = privacyBtn.parentElement;
    expect(headerGroup).not.toBeNull();
    expect(headerGroup).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "flex-wrap",
      "items-center",
      "gap-2",
    );
    expect(within(headerGroup!).getByText("Live Synced")).toBeInTheDocument();

    // Solid inactive surface styling (never al-chip-btn, never forbidden glass/blur tokens)
    expect(privacyBtn).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
      "text-[var(--al-on-surface-muted)]",
      "hover:border-[var(--al-gold)]/55",
      "hover:text-[var(--al-on-surface)]",
    );
    expect(privacyBtn.className).not.toContain("al-chip-btn");
    expect(privacyBtn.className).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(privacyBtn.className).not.toContain(FORBIDDEN_BLUR_TOKEN);
  });

  it("toggles between Hide $ and Show $ with high-contrast light/dark brushed-gold active styling and playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    await seedDefaultApiMocks();
    await renderProfilePage();

    const privacyBtn = screen.getByTestId("profile-defaults-privacy-btn");

    // Turn privacy ON
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveAttribute("data-active", "true");
    expect(privacyBtn).toHaveAttribute("aria-label", "Show dollar amounts");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn.querySelector("svg")).not.toBeNull();
    expect(privacyBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(privacyBtn.className).not.toContain("al-chip-btn");
    expect(privacyBtn.className).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(privacyBtn.className).not.toContain(FORBIDDEN_BLUR_TOKEN);

    // Turn privacy OFF
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-active", "false");
    expect(privacyBtn).toHaveAttribute("aria-label", "Hide dollar amounts");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
      "text-[var(--al-on-surface-muted)]",
    );
    expect(privacyBtn.className).not.toContain("bg-[#fef9eb]");
  });

  it("masks US and HK preset account size readouts to •••• with zero $ or HK$ leakage and restores them on Show $", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    const usReadout = screen.getByTestId("profile-us-account-readout");
    const hkReadout = screen.getByTestId("profile-hk-account-readout");
    const privacyBtn = screen.getByTestId("profile-defaults-privacy-btn");

    expect(usReadout).toHaveTextContent("$25,000");
    expect(hkReadout).toHaveTextContent("HK$250,000");

    fireEvent.click(privacyBtn);

    expect(usReadout.textContent?.trim()).toBe("••••");
    expect(hkReadout.textContent?.trim()).toBe("••••");
    expect(usReadout.textContent).not.toContain("$");
    expect(hkReadout.textContent).not.toContain("HK$");
    expect(usReadout.textContent).not.toMatch(/\d/);
    expect(hkReadout.textContent).not.toMatch(/\d/);

    fireEvent.click(privacyBtn);

    expect(usReadout).toHaveTextContent("$25,000");
    expect(hkReadout).toHaveTextContent("HK$250,000");
  });

  it("preserves the '· Custom' suffix on non-preset US and HK account readouts while masking dollar digits", async () => {
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({
        accountUsd: 37_500,
        accountHkd: 375_000,
        riskPct: 1,
      }),
    );

    await seedDefaultApiMocks();
    await renderProfilePage();

    const usReadout = screen.getByTestId("profile-us-account-readout");
    const hkReadout = screen.getByTestId("profile-hk-account-readout");
    const privacyBtn = screen.getByTestId("profile-defaults-privacy-btn");

    expect(usReadout).toHaveTextContent("$37,500 · Custom");
    expect(hkReadout).toHaveTextContent("HK$375,000 · Custom");

    fireEvent.click(privacyBtn);

    expect(usReadout.textContent?.trim()).toBe("•••• · Custom");
    expect(hkReadout.textContent?.trim()).toBe("•••• · Custom");
    expect(usReadout.textContent).not.toContain("$");
    expect(usReadout.textContent).not.toMatch(/\d/);
    expect(hkReadout.textContent).not.toContain("HK$");
    expect(hkReadout.textContent).not.toMatch(/\d/);

    fireEvent.click(privacyBtn);
    expect(usReadout).toHaveTextContent("$37,500 · Custom");
    expect(hkReadout).toHaveTextContent("HK$375,000 · Custom");
  });

  it("masks dollar risk caps inside profile-risk-preview while keeping 5% Sleep-Well concurrent trades visible", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    const preview = screen.getByTestId("profile-risk-preview");
    const privacyBtn = screen.getByTestId("profile-defaults-privacy-btn");

    expect(preview).toHaveTextContent(
      "Max risk per trade: $250 (US) · HK$2,500 (HKEX) · 5% Sleep-Well cap = 5 concurrent trades",
    );

    fireEvent.click(privacyBtn);

    expect(preview).toHaveTextContent(
      "Max risk per trade: •••• (US) · •••• (HKEX) · 5% Sleep-Well cap = 5 concurrent trades",
    );
    expect(preview.textContent).not.toContain("$");
    expect(preview.textContent).not.toContain("HK$");
    expect(preview.textContent).not.toContain("250");
    expect(preview.textContent).not.toContain("2,500");

    fireEvent.click(privacyBtn);

    expect(preview).toHaveTextContent(
      "Max risk per trade: $250 (US) · HK$2,500 (HKEX) · 5% Sleep-Well cap = 5 concurrent trades",
    );
  });

  it("keeps Risk % pills interactive under Hide $ and updates Sleep-Well concurrent trades dynamically without leaking dollars", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    const preview = screen.getByTestId("profile-risk-preview");
    fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));

    // 0.5% Conservative -> 10 concurrent trades
    fireEvent.click(screen.getByTestId("profile-risk-pct-0.5"));
    expect(screen.getByTestId("profile-risk-pct-0.5")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(preview).toHaveTextContent(
      "Max risk per trade: •••• (US) · •••• (HKEX) · 5% Sleep-Well cap = 10 concurrent trades",
    );
    expect(preview.textContent).not.toContain("$");
    expect(
      window.localStorage.getItem("mp_watchlist_risk_per_trade_pct_v1"),
    ).toBe("0.5");

    // 2.0% Active -> 2 concurrent trades
    fireEvent.click(screen.getByTestId("profile-risk-pct-2"));
    expect(screen.getByTestId("profile-risk-pct-2")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(preview).toHaveTextContent(
      "Max risk per trade: •••• (US) · •••• (HKEX) · 5% Sleep-Well cap = 2 concurrent trades",
    );
    expect(preview.textContent).not.toContain("$");
    expect(
      window.localStorage.getItem("mp_watchlist_risk_per_trade_pct_v1"),
    ).toBe("2");

    // 1.0% Standard -> 5 concurrent trades
    fireEvent.click(screen.getByTestId("profile-risk-pct-1"));
    expect(preview).toHaveTextContent(
      "Max risk per trade: •••• (US) · •••• (HKEX) · 5% Sleep-Well cap = 5 concurrent trades",
    );
    expect(preview.textContent).not.toContain("$");
  });

  it("keeps US and HK account preset buttons interactive while Hide $ is active and reveals updated figures on Show $", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    const privacyBtn = screen.getByTestId("profile-defaults-privacy-btn");
    const usReadout = screen.getByTestId("profile-us-account-readout");
    const hkReadout = screen.getByTestId("profile-hk-account-readout");
    const preview = screen.getByTestId("profile-risk-preview");

    fireEvent.click(privacyBtn);

    fireEvent.click(screen.getByTestId("profile-us-account-100000"));
    fireEvent.click(screen.getByTestId("profile-hk-account-1000000"));
    fireEvent.click(screen.getByTestId("profile-risk-pct-2"));

    // Active preset states and storage persist while masked
    expect(screen.getByTestId("profile-us-account-100000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("profile-hk-account-1000000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      JSON.parse(window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}"),
    ).toEqual({
      accountUsd: 100_000,
      accountHkd: 1_000_000,
      riskPct: 2,
    });
    expect(usReadout.textContent?.trim()).toBe("••••");
    expect(hkReadout.textContent?.trim()).toBe("••••");
    expect(preview).toHaveTextContent(
      "Max risk per trade: •••• (US) · •••• (HKEX) · 5% Sleep-Well cap = 2 concurrent trades",
    );

    // Reveal amounts -> reflects new $100k / HK$1M / 2% values immediately
    fireEvent.click(privacyBtn);
    expect(usReadout).toHaveTextContent("$100,000");
    expect(hkReadout).toHaveTextContent("HK$1,000,000");
    expect(preview).toHaveTextContent(
      "Max risk per trade: $2,000 (US) · HK$20,000 (HKEX) · 5% Sleep-Well cap = 2 concurrent trades",
    );
  });

  it("clears the '· Custom' badge cleanly when selecting a preset while Hide $ is active", async () => {
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({
        accountUsd: 37_500,
        accountHkd: 375_000,
        riskPct: 1,
      }),
    );

    await seedDefaultApiMocks();
    await renderProfilePage();

    const usReadout = screen.getByTestId("profile-us-account-readout");
    const hkReadout = screen.getByTestId("profile-hk-account-readout");
    const privacyBtn = screen.getByTestId("profile-defaults-privacy-btn");

    fireEvent.click(privacyBtn);
    expect(usReadout.textContent?.trim()).toBe("•••• · Custom");
    expect(hkReadout.textContent?.trim()).toBe("•••• · Custom");

    fireEvent.click(screen.getByTestId("profile-us-account-50000"));
    fireEvent.click(screen.getByTestId("profile-hk-account-500000"));

    expect(usReadout.textContent?.trim()).toBe("••••");
    expect(hkReadout.textContent?.trim()).toBe("••••");

    fireEvent.click(privacyBtn);
    expect(usReadout).toHaveTextContent("$50,000");
    expect(hkReadout).toHaveTextContent("HK$500,000");
  });

  it("reacts to external marketpulse-trade-sizer-change events without unmasking dollar readouts", async () => {
    await seedDefaultApiMocks();
    await renderProfilePage();

    const usReadout = screen.getByTestId("profile-us-account-readout");
    const hkReadout = screen.getByTestId("profile-hk-account-readout");
    const preview = screen.getByTestId("profile-risk-preview");

    fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));

    act(() => {
      window.localStorage.setItem(
        "marketpulse-trade-sizer",
        JSON.stringify({
          accountUsd: 42_000,
          accountHkd: 420_000,
          riskPct: 2,
        }),
      );
      window.dispatchEvent(new Event("marketpulse-trade-sizer-change"));
    });

    expect(usReadout.textContent?.trim()).toBe("•••• · Custom");
    expect(hkReadout.textContent?.trim()).toBe("•••• · Custom");
    expect(preview).toHaveTextContent(
      "Max risk per trade: •••• (US) · •••• (HKEX) · 5% Sleep-Well cap = 2 concurrent trades",
    );
    expect(preview.textContent).not.toContain("$");
    expect(preview.textContent).not.toContain("42");
  });

  it("keeps hideAmounts in local React state with zero localStorage writes and resets to unmasked on fresh mount", async () => {
    await seedDefaultApiMocks();
    const firstRender = await renderProfilePage();

    const keysBefore = Object.keys(window.localStorage).sort();
    fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));
    expect(screen.getByTestId("profile-defaults-privacy-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(Object.keys(window.localStorage).sort()).toEqual(keysBefore);

    firstRender.unmount();

    await renderProfilePage();
    expect(screen.getByTestId("profile-defaults-privacy-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("profile-defaults-privacy-btn")).toHaveTextContent(
      "Hide $",
    );
    expect(screen.getByTestId("profile-us-account-readout")).toHaveTextContent(
      "$25,000",
    );
  });

  it("masks account budgets and per-trade dollar risk caps in Copy Profile Markdown with zero $ or HK$ leakage while preserving non-dollar rows", async () => {
    await seedDefaultApiMocks({
      watchlist: [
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
      signals: [
        makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", conviction: 4 }),
        makeCard({ id: 2, ticker: "0700.HK", signal: "BEARISH", conviction: 3 }),
      ],
    });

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

      // Wait for watchlist signal dots to load inside Notes & Backup tab, then return to Defaults & Risk
      fireEvent.click(screen.getByTestId("profile-tab-notes"));
      await waitFor(() => {
        expect(
          screen
            .getByTestId("watchlist-strip-grid")
            .querySelector('[data-signal="BULLISH"]'),
        ).toBeInTheDocument();
      });
      fireEvent.click(screen.getByTestId("profile-tab-defaults"));

      // Enable Hide $ then copy profile summary
      fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("profile-copy-summary-btn"));
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const maskedMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(maskedMd).toContain("| Default Market | US · USD |");
      expect(maskedMd).toContain(
        "| Account Sizing Budget | •••• (US) · •••• (HKEX) |",
      );
      expect(maskedMd).toContain(
        "| Risk Per Trade | 1.0% (Standard · •••• US / •••• HKEX max) |",
      );
      expect(maskedMd).toContain("| Model Routing | Platform Default |");
      expect(maskedMd).toContain(
        "| Active Commute Routine | 08:15 HKT · 12:15 HKT |",
      );
      expect(maskedMd).toContain(
        "| Watchlist Tickers | 2 saved — NVDA (BULLISH 4/5), 0700.HK (BEARISH 3/5) |",
      );

      // Strict privacy hygiene: zero '$' or 'HK$' anywhere in copied Markdown
      expect(maskedMd).not.toContain("$");
      expect(maskedMd).not.toContain("HK$");
      expect(maskedMd).not.toContain("25,000");
      expect(maskedMd).not.toContain("250,000");
      expect(maskedMd).not.toContain("2,500");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("masks Copy Profile Markdown with HKEX market, 2.0% Active risk, 21:00 HKT routine, and BYO model routing without leaking dollars or API keys", async () => {
    window.localStorage.setItem(
      LLM_CREDS_STORAGE_KEY,
      JSON.stringify({
        apiKey: "sk-or-top-secret-key",
        baseUrl: "https://openrouter.ai/api/v1",
        model: "google/gemini-2.5-flash",
      }),
    );

    await seedDefaultApiMocks({
      watchlist: [
        {
          id: 10,
          ticker: "9988.HK",
          notes: null,
          sector_id: "hk_tech",
          added_at: "2026-12-22T00:00:00Z",
        },
      ],
      signals: [
        makeCard({ id: 10, ticker: "9988.HK", signal: "NEUTRAL", conviction: 3 }),
      ],
    });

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

      fireEvent.click(screen.getByRole("button", { name: "HK · HKEX" }));
      fireEvent.click(screen.getByTestId("profile-us-account-100000"));
      fireEvent.click(screen.getByTestId("profile-hk-account-1000000"));
      fireEvent.click(screen.getByTestId("profile-risk-pct-2"));
      fireEvent.click(screen.getByTestId("profile-routine-pre_us_open"));
      fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));

      await act(async () => {
        fireEvent.click(screen.getByTestId("profile-copy-summary-btn"));
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const md = String(writeTextMock.mock.calls[0]?.[0] ?? "");

      expect(md).toContain("| Default Market | HK · HKEX |");
      expect(md).toContain(
        "| Account Sizing Budget | •••• (US) · •••• (HKEX) |",
      );
      expect(md).toContain(
        "| Risk Per Trade | 2.0% (Active · •••• US / •••• HKEX max) |",
      );
      expect(md).toContain(
        "| Model Routing | BYO (openrouter.ai · google/gemini-2.5-flash) |",
      );
      expect(md).toContain(
        "| Active Commute Routine | 08:15 HKT · 12:15 HKT · 21:00 HKT |",
      );
      expect(md).toContain(
        "| Watchlist Tickers | 1 saved — 9988.HK (NEUTRAL 3/5) |",
      );

      expect(md).not.toContain("$");
      expect(md).not.toContain("HK$");
      expect(md).not.toContain("100,000");
      expect(md).not.toContain("1,000,000");
      expect(md).not.toContain("2,000");
      expect(md).not.toContain("20,000");
      expect(md).not.toContain("sk-or-top-secret-key");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("formats 0.5% Conservative masked Risk Per Trade row cleanly in Copy Profile Markdown", async () => {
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

      fireEvent.click(screen.getByTestId("profile-risk-pct-0.5"));
      fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));

      await act(async () => {
        fireEvent.click(screen.getByTestId("profile-copy-summary-btn"));
      });

      const md = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(md).toContain(
        "| Account Sizing Budget | •••• (US) · •••• (HKEX) |",
      );
      expect(md).toContain(
        "| Risk Per Trade | 0.5% (Conservative · •••• US / •••• HKEX max) |",
      );
      expect(md).not.toContain("$");
      expect(md).not.toContain("HK$");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("switches Copy Profile Markdown dynamically from masked back to exact dollar amounts after toggling Show $", async () => {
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

      const privacyBtn = screen.getByTestId("profile-defaults-privacy-btn");
      const copyBtn = screen.getByTestId("profile-copy-summary-btn");

      // 1. Copy while Hide $ is ON
      fireEvent.click(privacyBtn);
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      const maskedMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(maskedMd).toContain(
        "| Account Sizing Budget | •••• (US) · •••• (HKEX) |",
      );
      expect(maskedMd).not.toContain("$");

      // 2. Turn Show $ (unmasked) and copy again
      fireEvent.click(privacyBtn);
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      const unmaskedMd = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(unmaskedMd).toContain(
        "| Account Sizing Budget | $25,000 (US) · HK$250,000 (HKEX) |",
      );
      expect(unmaskedMd).toContain(
        "| Risk Per Trade | 1.0% (Standard · $250 US / HK$2,500 HKEX max) |",
      );
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("falls back to execCommand('copy') while Hide $ is active and resets Copy Profile confirmation with zero duplicate checkmarks", async () => {
    await seedDefaultApiMocks();

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const originalExecCommand = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );
    const writeTextMock = vi
      .fn()
      .mockRejectedValue(new Error("Clipboard denied"));
    const execCommandMock = vi
      .fn()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: execCommandMock,
    });

    try {
      await renderProfilePage();
      vi.useFakeTimers();

      fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));
      const copyBtn = screen.getByTestId("profile-copy-summary-btn");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(String(writeTextMock.mock.calls[0]?.[0] ?? "")).not.toContain("$");
      expect(execCommandMock).toHaveBeenCalledWith("copy");

      // Single checkmark only — no duplicate checkmark glyph + SVG icon
      expect(copyBtn.textContent).toBe("✓ Copied profile");
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(0);

      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Profile");
    } finally {
      vi.useRealTimers();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        Reflect.deleteProperty(document, "execCommand");
      }
    }
  });

  it("keeps HKT Auto-Brief Routine switches and Today's Commute Triage reset working while Hide $ is active", async () => {
    const reviewedKey = getCommuteReviewedStorageKey();
    window.localStorage.setItem(reviewedKey, JSON.stringify(["NVDA", "0700.HK"]));

    await seedDefaultApiMocks();
    await renderProfilePage();

    const defaultsCard = screen.getByTestId("profile-commuter-defaults");
    fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));

    // Toggle 21:00 HKT routine window on while masked
    const preUsOpen = screen.getByTestId("profile-routine-pre_us_open");
    expect(preUsOpen).toHaveAttribute("aria-checked", "false");
    fireEvent.click(preUsOpen);
    expect(preUsOpen).toHaveAttribute("aria-checked", "true");
    expect(within(defaultsCard).getByText("3/3 active")).toBeInTheDocument();

    // Reset today's commute triage checkmarks while masked
    expect(screen.getByTestId("profile-reviewed-count")).toHaveTextContent(
      "2 reviewed today",
    );
    fireEvent.click(screen.getByTestId("profile-reset-reviewed-btn"));
    expect(screen.getByTestId("profile-reviewed-count")).toHaveTextContent(
      "0 reviewed today",
    );

    // Dollar readouts remain masked throughout
    expect(
      screen.getByTestId("profile-us-account-readout").textContent?.trim(),
    ).toBe("••••");
    expect(
      screen.getByTestId("profile-hk-account-readout").textContent?.trim(),
    ).toBe("••••");
  });

  it("synchronizes profile-defaults-privacy-btn with PersonalRiskDefaultsCard privacy toggle and masks HKEX Fit All amounts in lockstep", async () => {
    savePersonalRiskProfile({ hkAccountHkd: 100_000 });
    try {
      await seedDefaultApiMocks();
      await renderProfilePage();

      const commuterPrivacyBtn = screen.getByTestId(
        "profile-defaults-privacy-btn",
      );
      const riskProfilePrivacyBtn = screen.getByTestId(
        "risk-profile-privacy-btn",
      );
      const fitAllBtn = screen.getByTestId("hkex-lot-fit-all-btn");

      expect(commuterPrivacyBtn).toHaveAttribute("aria-pressed", "false");
      expect(riskProfilePrivacyBtn).toHaveAttribute("aria-pressed", "false");
      expect(fitAllBtn).toHaveTextContent("Set HK$140,000 to Fit All");

      // Enabling commuter defaults Hide $ masks PersonalRiskDefaultsCard & Fit All in lockstep
      fireEvent.click(commuterPrivacyBtn);
      expect(commuterPrivacyBtn).toHaveAttribute("aria-pressed", "true");
      expect(riskProfilePrivacyBtn).toHaveAttribute("aria-pressed", "true");
      expect(fitAllBtn).toHaveTextContent("Set Min Account to Fit All");
      expect(fitAllBtn.textContent).not.toContain("HK$");
      expect(fitAllBtn.textContent).not.toContain("$");
      expect(fitAllBtn.getAttribute("title") ?? "").not.toContain("HK$");
      expect(fitAllBtn.getAttribute("title") ?? "").not.toContain("$");

      // Toggling PersonalRiskDefaultsCard Show $ restores both cards in lockstep
      fireEvent.click(riskProfilePrivacyBtn);
      expect(commuterPrivacyBtn).toHaveAttribute("aria-pressed", "false");
      expect(riskProfilePrivacyBtn).toHaveAttribute("aria-pressed", "false");
      expect(fitAllBtn).toHaveTextContent("Set HK$140,000 to Fit All");
    } finally {
      cleanup();
      resetPersonalRiskProfile();
    }
  });

  it("enforces mobile-safe min-w-0 max-w-full layout classes and zero forbidden glass/blur classes in rendered DOM", async () => {
    await seedDefaultApiMocks();
    const { container } = await renderProfilePage();

    const defaultsCard = screen.getByTestId("profile-commuter-defaults");
    const privacyBtn = screen.getByTestId("profile-defaults-privacy-btn");
    const riskPreview = screen.getByTestId("profile-risk-preview");

    expect(defaultsCard).toHaveClass("min-w-0", "max-w-full", "overflow-hidden");
    expect(privacyBtn).toHaveClass("max-w-full", "shrink-0", "whitespace-nowrap");
    expect(privacyBtn.parentElement).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    expect(riskPreview).toHaveClass("min-w-0", "max-w-full");

    // Toggle Hide $ and inspect every element in the Commuter Defaults section
    fireEvent.click(privacyBtn);
    const elements = [
      defaultsCard,
      ...Array.from(defaultsCard.querySelectorAll("*")),
    ];
    for (const el of elements) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toContain(FORBIDDEN_GLASS_TOKEN);
      expect(cls).not.toContain(FORBIDDEN_BLUR_TOKEN);
    }
    expect(container.querySelector(`.${FORBIDDEN_GLASS_TOKEN}`)).toBeNull();
  });

  it("enforces strict Next.js 16 default-only export and zero forbidden glass/blur tokens in src/app/profile/page.tsx", async () => {
    const profileMod = await import("@/app/profile/page");
    expect(Object.keys(profileMod)).toEqual(["default"]);
    expect(typeof profileMod.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/profile/page.tsx"),
      "utf8",
    );
    expect(source).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(source).not.toContain(FORBIDDEN_BLUR_TOKEN);
    expect(source).toContain('data-testid="profile-defaults-privacy-btn"');
    expect(source).toContain('data-testid="profile-us-account-readout"');
    expect(source).toContain('data-testid="profile-hk-account-readout"');
  });
});
