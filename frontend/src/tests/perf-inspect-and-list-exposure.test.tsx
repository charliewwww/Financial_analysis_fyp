/**
 * Unit tests for Cycle 11C:
 * - SignalQuickInspectDrawer: fetches fetchSignalCard, displays thesis + realized outcome
 *   context (HIT +4.30%, benchmark excess), CatalystRiskBalance, 3-Horizon trajectory,
 *   Top 3 Grounded Citations with PageIndex p. N badges, Copy Brief (Markdown),
 *   Ask Chat (openEvidenceChat event), Open Full Memo link, Escape close & error fallback.
 * - PerformancePage: Calls row Inspect button opens SignalQuickInspectDrawer with the
 *   call's signal_card_id & outcome context without clearing active cross-filters.
 * - AccuracyPage: PredictionCard & Active Signal Card Inspect buttons open the drawer inline.
 * - ListBoard: Divergent-Pair Compare CTA inside Coverage Stance Spectrum pointing to
 *   /tickers?ticker={A}&compare={B} for BULLISH vs BEARISH/MIXED covered pairs (and fallback).
 */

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
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import { OPEN_EVIDENCE_CHAT_EVENT, type OpenEvidenceChatDetail } from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  AccuracyStats,
  ChiefVerdictAccuracy,
  ReportDetail,
  SignalCard,
} from "@/types/api";
import type {
  MarketQuotesResponse,
  PerformanceCall,
  PerformanceReport,
} from "@/lib/api";

let mockedPathname = "/performance";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  addToWatchlist: vi.fn(),
  cancelBatch: vi.fn(),
  createBatch: vi.fn(),
  fetchAblation: vi.fn(),
  fetchAccuracyStats: vi.fn(),
  fetchAgents: vi.fn(),
  fetchBatch: vi.fn(),
  fetchChiefVerdictAccuracy: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchReport: vi.fn(),
  fetchReports: vi.fn(),
  fetchRun: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
  previewBatch: vi.fn(),
  removeFromWatchlist: vi.fn(),
  resolveOutcomes: vi.fn(),
  retryBatch: vi.fn(),
  triggerBoardRun: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  buildSignalInspectNoteSummary,
  SignalQuickInspectDrawer,
} from "@/components/SignalQuickInspectDrawer";
import PerformancePage from "@/app/performance/page";
import AccuracyPage from "@/app/accuracy/page";
import { ListBoard } from "@/components/ListBoard";

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 501,
    ticker: "NVDA",
    run_id: "run-501",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler GB200 rack orders accelerate CoWoS utilization into 2H.",
    key_catalyst: "TSMC CoWoS-L packaging capacity ramp exceeds Q3 guidance.",
    key_risk: "Sovereign export licensing delays tighten China data center shipments.",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        id: "src-1",
        title: "NVIDIA FY26 Form 10-K",
        domain: "sec.gov",
        url: "https://www.sec.gov/Archives/edgar/data/1045810/10k.htm",
        page_number: 42,
        section_path: "Item 7 > Data Center Revenue",
        quote: "Data center compute revenue grew 94% year-over-year on Blackwell shipments.",
      },
      {
        id: "src-2",
        title: "TSMC Q3 Packaging Outlook",
        domain: "reuters.com",
        url: "https://www.reuters.com/technology/tsmc-cowos-ramp",
        page_number: 7,
        section_path: "Capex > Advanced Packaging",
        quote: "CoWoS output is projected to double again across the next four quarters.",
      },
      {
        id: "src-3",
        title: "Hyperscaler Capex Tracker",
        domain: "bloomberg.com",
        url: "https://www.bloomberg.com/news/hyperscaler-capex",
        quote: "Top four cloud providers raised annual AI infrastructure spend by 28%.",
      },
      {
        id: "src-4",
        title: "Fourth Overflow Citation Should Be Trimmed",
        domain: "example.com",
        url: "https://example.com/overflow",
        quote: "Should not appear in the top 3 quick-inspect list.",
      },
    ],
    numerical_claims: [
      {
        claim: "Data center compute revenue grew 94% YoY",
        verified: true,
        source: "NVIDIA FY26 10-K",
      },
    ],
    sector_context: "AI & Semiconductors",
    analysis_text:
      "## THESIS\nHyperscaler GB200 rack orders accelerate CoWoS utilization into 2H [SOURCE: NVIDIA FY26 Form 10-K].\n\n## EVIDENCE\nStrong packaging ramp [SOURCE: TSMC Q3 Packaging Outlook].",
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Near-term earnings revision momentum remains positive.",
        window: "5d",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Blackwell rack deliveries expand gross margin dollar volume.",
        window: "1–3m",
      },
      long: {
        stance: "HOLD",
        conviction: 3,
        why: "Custom ASIC competition moderates out-year multiple expansion.",
        window: "6–12m",
      },
    },
    created_at: "2026-12-12T10:00:00Z",
    status: "active",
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

function makePerformanceReport(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  const calls: PerformanceCall[] = [
    {
      id: 101,
      source: "analyst",
      ticker: "NVDA",
      agent_name: "Supply Chain Analyst",
      direction: "BULLISH",
      conviction: 4,
      change_pct: 4.3,
      excess_return_pct: 2.15,
      correct: true,
      created_at: "2026-12-12",
      signal_card_id: 501,
      market: "us",
    },
    {
      id: 102,
      source: "analyst",
      ticker: "LLY",
      agent_name: "Value Analyst",
      direction: "BULLISH",
      conviction: 3,
      change_pct: -2.25,
      excess_return_pct: -3.1,
      correct: false,
      created_at: "2026-12-10",
      signal_card_id: 601,
      market: "us",
    },
    {
      id: 103,
      source: "house",
      ticker: "MSFT",
      agent_name: null,
      direction: "HOLD",
      conviction: 3,
      change_pct: null,
      excess_return_pct: null,
      correct: null,
      created_at: "2026-12-14",
      signal_card_id: null,
      market: "us",
    },
  ];

  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: calls.length,
      scored: 2,
      pending: 1,
      correct: 1,
      directional_scored: 2,
      directional_correct: 1,
      neutral_scored: 0,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: 0.5,
    directional_hit_rate: 0.5,
    wilson_low: 0.1,
    wilson_high: 0.9,
    p_value_vs_coin: 1,
    significant: false,
    avg_followed_return_pct: 1.03,
    median_followed_return_pct: 1.03,
    avg_excess_followed_pct: -0.48,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 0.9,
    },
    brier_score: 0.22,
    information_coefficient: 0.25,
    calibration: [],
    by_agent: [
      { key: "Supply Chain Analyst", n: 1, correct: 1, hit_rate: 1.0 },
      { key: "Value Analyst", n: 1, correct: 0, hit_rate: 0.0 },
    ],
    by_source: [{ key: "analyst", n: 2, correct: 1, hit_rate: 0.5 }],
    by_market: [{ key: "us", n: 2, correct: 1, hit_rate: 0.5 }],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-12", equity: 1.02 },
    ],
    max_drawdown_pct: 2.25,
    sharpe: 1.1,
    turnover: 2,
    cost_per_correct_usd: 0.015,
    estimated_cost_usd: 0.03,
    alerts: [],
    latest: {},
    calls,
    ...overrides,
  };
}

const originalFetch = globalThis.fetch;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
  mockedPathname = "/performance";
  globalThis.fetch = vi.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  document.body.style.overflow = "";
  globalThis.fetch = originalFetch;
});

// ── 1. SignalQuickInspectDrawer ───────────────────────────────────────────────

describe("SignalQuickInspectDrawer", () => {
  it("fetches fetchSignalCard, displays thesis + realized outcome context (HIT +4.30%), citations with PageIndex badges, copies Markdown brief, dispatches openEvidenceChat, and closes on Escape", async () => {
    const card = makeSignalCard();
    vi.mocked(api.fetchSignalCard).mockResolvedValue(card);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const onClose = vi.fn();

    renderWithProviders(
      <SignalQuickInspectDrawer
        cardId={501}
        onClose={onClose}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 4.3,
          benchmarkTicker: "SPY",
          excessPct: 2.15,
        }}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(document.body.style.overflow).toBe("hidden");

    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(501);
    });

    // Ticker, Signal pill, Realized outcome badge + benchmark excess, Conviction & Evidence
    expect(
      await within(dialog).findByText(
        "Hyperscaler GB200 rack orders accelerate CoWoS utilization into 2H.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByTestId("quick-inspect-outcome-ribbon")).toHaveTextContent(
      "HIT +4.30%",
    );
    expect(within(dialog).getByTestId("quick-inspect-outcome-ribbon")).toHaveTextContent(
      "vs SPY +2.15%",
    );
    expect(within(dialog).getByTestId("quick-inspect-evidence-score")).toHaveTextContent(
      "Evidence 86%",
    );
    expect(within(dialog).getByRole("meter", { name: /Conviction 4 of 5/i })).toBeInTheDocument();

    // Catalyst & Risk balance
    expect(
      within(dialog).getByText("TSMC CoWoS-L packaging capacity ramp exceeds Q3 guidance."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Sovereign export licensing delays tighten China data center shipments.",
      ),
    ).toBeInTheDocument();

    // 3-Horizon stances & rationale
    expect(
      within(dialog).getByText("Near-term earnings revision momentum remains positive."),
    ).toBeInTheDocument();

    // Top 3 Grounded Citations with PageIndex p. N badges (4th overflow trimmed)
    expect(within(dialog).getByText("NVIDIA FY26 Form 10-K")).toBeInTheDocument();
    expect(within(dialog).getByText("p. 42")).toBeInTheDocument();
    expect(within(dialog).getByText("p. 7")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /Data center compute revenue grew 94% year-over-year on Blackwell shipments\./i,
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText("Fourth Overflow Citation Should Be Trimmed"),
    ).not.toBeInTheDocument();

    // Copy Brief copies institutional Markdown tear sheet
    const copyBtn = within(dialog).getByRole("button", { name: /Copy Brief/i });
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const copiedMarkdown = writeText.mock.calls[0][0] as string;
    expect(copiedMarkdown).toContain("# NVDA — BULLISH");
    expect(copiedMarkdown).toContain("## Executive Thesis");
    expect(copiedMarkdown).toContain("NVIDIA FY26 Form 10-K");
    expect(await within(dialog).findByText("Copied")).toBeInTheDocument();

    // Ask Chat dispatches OPEN_EVIDENCE_CHAT_EVENT with { ticker, cardId }
    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    try {
      fireEvent.click(within(dialog).getByRole("button", { name: /Ask Chat/i }));
      expect(chatListener).toHaveBeenCalledTimes(1);
      const evt = chatListener.mock.calls[0][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(evt.detail).toEqual({ ticker: "NVDA", cardId: 501 });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }

    // Primary Open Full Memo link
    const memoLink = within(dialog).getByRole("link", { name: /Open Full Memo/i });
    expect(memoLink).toHaveAttribute("href", "/signals/501");

    // Pressing Escape calls onClose
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders a graceful error fallback with direct link to /signals/{cardId} when fetchSignalCard fails", async () => {
    vi.mocked(api.fetchSignalCard).mockRejectedValue(new Error("Signal not found"));
    const onClose = vi.fn();

    renderWithProviders(<SignalQuickInspectDrawer cardId={999} onClose={onClose} />);

    const errorBox = await screen.findByTestId("quick-inspect-error");
    expect(errorBox).toHaveTextContent("Could not load Signal #999");
    expect(
      within(errorBox).getByRole("link", { name: /Open Full Memo/i }),
    ).toHaveAttribute("href", "/signals/999");
    expect(
      screen.getByTestId("signal-inspect-save-note-btn"),
    ).toBeDisabled();
  });

  it("buildSignalInspectNoteSummary strips citations, formats outcome badge, omits unstated conviction, and strictly truncates at 200 chars with ellipsis", () => {
    const concise = buildSignalInspectNoteSummary(makeSignalCard(), {
      label: "HIT",
      variant: "green",
      returnPct: 6.2,
    });
    expect(concise).toBe(
      "[Signal · BULLISH · 4/5 · HIT +6.20%] Hyperscaler GB200 rack orders accelerate CoWoS utilization into 2H.",
    );
    expect(concise.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(concise).not.toContain("[SOURCE:");

    const unstatedConviction = buildSignalInspectNoteSummary(
      makeSignalCard({ conviction_stated: false }),
      null,
    );
    expect(unstatedConviction).toContain("[Signal · BULLISH]");
    expect(unstatedConviction).not.toContain("4/5");

    const longCard = makeSignalCard({
      analysis_text:
        "## THESIS\nExtended multi-quarter sovereign infrastructure demand combines with foundry wafer allocation upgrades across advanced packaging facilities to keep operating leverage expanding faster than sell-side consensus models currently anticipate [SOURCE: Filing].",
    });
    const truncated = buildSignalInspectNoteSummary(longCard, {
      label: "HIT",
      variant: "green",
      returnPct: 6.2,
    });
    expect(truncated.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(truncated.endsWith("…")).toBe(true);
    expect(truncated).not.toContain("\n");
  });

  it("saves HKEX 0700.HK signal takeaway to ticker-notes-store via Save to Note, plays desk audio on Copy Brief & Save to Note, avoids duplicate checkmarks or al-glass, and cleans up timers on unmount", async () => {
    const hkCard = makeSignalCard({
      id: 700,
      ticker: "0700.HK",
      signal: "BULLISH",
      conviction: 4,
      analysis_text:
        "## THESIS\nTencent mini-games and AI ad ranking accelerate margin expansion into Q4 [SOURCE: HKEX Filing].",
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(hkCard);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { unmount } = renderWithProviders(
      <SignalQuickInspectDrawer
        cardId={700}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 6.2,
          benchmarkTicker: "^HSI",
          excessPct: 4.05,
        }}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    await within(dialog).findByText(
      "Tencent mini-games and AI ad ranking accelerate margin expansion into Q4.",
    );

    // Solid editorial surfaces only — zero .al-glass tokens
    expect(dialog.querySelector(".al-glass")).toBeNull();

    const copyBtn = within(dialog).getByRole("button", { name: /Copy Brief/i });
    const saveBtn = within(dialog).getByTestId("signal-inspect-save-note-btn");
    expect(saveBtn).toBeEnabled();
    expect(saveBtn).toHaveTextContent("Save to Note");

    try {
      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      // Copy Brief plays desk audio and shows "Copied" without duplicate checkmark
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.textContent).not.toContain("✓");

      // Save to Note writes to ticker-notes-store under 0700.HK and shows "Saved" without duplicate checkmark
      act(() => {
        fireEvent.click(saveBtn);
      });
      const savedEntry = getTickerNote("0700.HK");
      expect(savedEntry).not.toBeNull();
      expect(savedEntry?.ticker).toBe("0700.HK");
      expect(savedEntry?.note).toBe(
        "[Signal · BULLISH · 4/5 · HIT +6.20%] Tencent mini-games and AI ad ranking accelerate margin expansion into Q4.",
      );
      expect(savedEntry!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveTextContent("Saved");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn).toHaveAttribute("data-saved", "true");

      // Reverts cleanly after 1800ms
      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(copyBtn).toHaveTextContent("Copy Brief");
      expect(saveBtn).toHaveTextContent("Save to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");

      // Pending timer cleared on unmount
      act(() => {
        fireEvent.click(saveBtn);
      });
      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("disables Save to Note when card ticker is blank", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 702, ticker: "   " }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={702} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    await within(dialog).findByTestId("quick-inspect-evidence-score");
    expect(
      within(dialog).getByTestId("signal-inspect-save-note-btn"),
    ).toBeDisabled();
    expect(
      within(dialog).getByTestId("signal-inspect-pin-btn"),
    ).toBeDisabled();
  });

  it("toggles US ticker Pin <-> Pinned with aria-pressed, brushed-gold active pill, store persistence, and desk tick sound", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 511, ticker: "NVDA" }),
    );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={511} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    await within(dialog).findByTestId("quick-inspect-evidence-score");

    const pinBtn = within(dialog).getByTestId("signal-inspect-pin-btn");
    expect(pinBtn).toBeEnabled();
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");
    expect(pinBtn.className).not.toContain("bg-[#fef9eb]");

    fireEvent.click(pinBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(pinBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");
    expect(pinBtn.className).toContain("text-[#7c5a00]");
    expect(pinBtn.querySelector("svg")?.getAttribute("class")).toContain(
      "fill-current",
    );
    expect(readPinnedTickers()).toEqual(["NVDA"]);

    fireEvent.click(pinBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");
    expect(readPinnedTickers()).toEqual([]);
  });

  it("normalizes HKEX .HK ticker casing and whitespace when pinning from the drawer", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 703, ticker: " 0700.hk " }),
    );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={703} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    await within(dialog).findByTestId("quick-inspect-evidence-score");

    const pinBtn = within(dialog).getByTestId("signal-inspect-pin-btn");
    fireEvent.click(pinBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(readPinnedTickers()).toEqual(["0700.HK"]);
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
  });

  it("live-syncs signal-inspect-pin-btn with external pinned-tickers-store updates", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 512, ticker: "NVDA" }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={512} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    await within(dialog).findByTestId("quick-inspect-evidence-score");

    const pinBtn = within(dialog).getByTestId("signal-inspect-pin-btn");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");

    act(() => {
      togglePinnedTicker("nvda");
    });
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");

    act(() => {
      clearPinnedTickers();
    });
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");
  });

  it("hides signal-inspect-buy-check-btn cleanly when SignalCard has no extractable spot price", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 513,
        ticker: "NVDA",
        price_snapshot: [],
        technical_snapshot: [],
      }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={513} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    await within(dialog).findByTestId("quick-inspect-evidence-score");

    expect(
      within(dialog).queryByTestId("signal-inspect-buy-check-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
  });

  it("renders Buy Check for US $196.40 card, plays desk tick, and opens BuyRealityCheckModal wired with spot, SMA20, stop, target, consensusSignal, and evidencePct", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 514,
        ticker: "NVDA",
        signal: "BULLISH",
        confidence: 0.86,
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            sma_20: 188.0,
            sma_50: 175.0,
            support_level: 182.0,
            resistance_level: 224.0,
          },
        ],
      }),
    );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={514} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    const buyCheckBtn = await within(dialog).findByTestId(
      "signal-inspect-buy-check-btn",
    );
    expect(buyCheckBtn).toHaveTextContent("Buy Check");
    expect(buyCheckBtn.className).toContain("border-[var(--al-gold)]");
    expect(buyCheckBtn.className).toContain("bg-[#fef9eb]");
    expect(buyCheckBtn.className).toContain("text-[#7c5a00]");

    fireEvent.click(buyCheckBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const modal = await screen.findByTestId("buy-reality-check-modal");
    expect(modal).toHaveTextContent("NVDA");
    expect(modal).toHaveTextContent("US · USD");
    expect(modal).toHaveTextContent("Spot $196.40");
    expect(modal).toHaveTextContent("$188.00");
    expect(modal).toHaveTextContent("Stop $182.00 · Target $224.00");
    expect(modal).toHaveTextContent("BULLISH · 86% ev");
  });

  it("renders Buy Check for HKEX 0700.HK (HK$418.00) with invalidation stop fallback and HKD board-lot context", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 714,
        ticker: "0700.HK",
        signal: "BULLISH",
        confidence: 0.82,
        price_snapshot: [{ ticker: "0700.HK", price: 418.0, currency: "HKD" }],
        technical_snapshot: [
          {
            ticker: "0700.HK",
            sma_20: 405.0,
            resistance_level: 460.0,
          },
        ],
        key_risk: "Thesis invalidated on a close below HK$392.00.",
      }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={714} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    const buyCheckBtn = await within(dialog).findByTestId(
      "signal-inspect-buy-check-btn",
    );
    fireEvent.click(buyCheckBtn);

    const modal = await screen.findByTestId("buy-reality-check-modal");
    expect(modal).toHaveTextContent("0700.HK");
    expect(modal).toHaveTextContent("HKEX · HKD");
    expect(modal).toHaveTextContent("Spot HK$418.00");
    expect(modal).toHaveTextContent("HK$405.00");
    expect(modal).toHaveTextContent("Stop HK$392.00 · Target HK$460.00");
    expect(modal).toHaveTextContent("1 lot = 100 sh");
    expect(modal).toHaveTextContent("BULLISH · 82% ev");
  });

  it("Escape closes ONLY BuyRealityCheckModal first while keeping SignalQuickInspectDrawer open, then a second Escape closes the drawer", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 515,
        ticker: "NVDA",
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            sma_20: 188.0,
            support_level: 182.0,
            resistance_level: 224.0,
          },
        ],
      }),
    );
    const onClose = vi.fn();

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={515} onClose={onClose} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    const buyCheckBtn = await within(dialog).findByTestId(
      "signal-inspect-buy-check-btn",
    );
    fireEvent.click(buyCheckBtn);

    expect(await screen.findByTestId("buy-reality-check-modal")).toBeInTheDocument();

    // First Escape closes only BuyRealityCheckModal
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(
      screen.getByTestId("signal-quick-inspect-drawer"),
    ).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    // Second Escape closes SignalQuickInspectDrawer
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("auto-closes BuyRealityCheckModal when cardId switches or closes without stale ticker bleed", async () => {
    const nvdaCard = makeSignalCard({
      id: 520,
      ticker: "NVDA",
      price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: 188.0,
          support_level: 182.0,
          resistance_level: 224.0,
        },
      ],
    });
    const tencentCard = makeSignalCard({
      id: 720,
      ticker: "0700.HK",
      price_snapshot: [{ ticker: "0700.HK", price: 418.0, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          sma_20: 405.0,
          support_level: 392.0,
          resistance_level: 460.0,
        },
      ],
    });
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id) =>
      id === 720 ? tencentCard : nvdaCard,
    );

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrap = (cid: number | null) => (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <SignalQuickInspectDrawer cardId={cid} onClose={vi.fn()} />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>
    );

    const { rerender } = render(wrap(520));

    const dialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    fireEvent.click(
      await within(dialog).findByTestId("signal-inspect-buy-check-btn"),
    );
    expect(await screen.findByTestId("buy-reality-check-modal")).toHaveTextContent(
      "Spot $196.40",
    );

    // Switch cardId to 720 -> previous NVDA modal auto-closes immediately
    rerender(wrap(720));
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
    await within(
      screen.getByTestId("signal-quick-inspect-drawer"),
    ).findByText(/0700\.HK Pre-Close Thesis & Outcome/i);

    // Re-opening Buy Check on 720 binds cleanly to 0700.HK
    fireEvent.click(
      within(screen.getByTestId("signal-quick-inspect-drawer")).getByTestId(
        "signal-inspect-buy-check-btn",
      ),
    );
    const hkModal = await screen.findByTestId("buy-reality-check-modal");
    expect(hkModal).toHaveTextContent("0700.HK");
    expect(hkModal).toHaveTextContent("Spot HK$418.00");

    // Closing drawer and reopening same cardId keeps modal closed cleanly
    rerender(wrap(null));
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
    rerender(wrap(720));
    await screen.findByTestId("signal-quick-inspect-drawer");
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
  });

  it("enforces zero .al-glass, zero backdrop-blur, and mobile-safe flex-wrap footer layout", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 525,
        ticker: "NVDA",
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [{ ticker: "NVDA", sma_20: 188.0 }],
      }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={525} onClose={vi.fn()} />,
    );

    const backdrop = await screen.findByTestId("signal-quick-inspect-backdrop");
    const drawer = screen.getByTestId("signal-quick-inspect-drawer");
    const buyCheckBtn = await within(drawer).findByTestId(
      "signal-inspect-buy-check-btn",
    );
    const pinBtn = within(drawer).getByTestId("signal-inspect-pin-btn");
    const footer = within(drawer).getByTestId("signal-quick-inspect-footer");

    fireEvent.click(buyCheckBtn);
    const modal = await screen.findByTestId("buy-reality-check-modal");

    for (const root of [backdrop, drawer, modal]) {
      expect(root.className).not.toContain("al-glass");
      expect(root.className).not.toContain("backdrop-blur");
      expect(root.querySelector(".al-glass")).toBeNull();
      const blurredNodes = Array.from(root.querySelectorAll("*")).filter((el) =>
        (el.getAttribute("class") ?? "").includes("backdrop-blur"),
      );
      expect(blurredNodes).toHaveLength(0);
    }

    expect(footer.className).toContain("min-w-0");
    expect(footer.className).toContain("max-w-full");
    expect(footer.className).toContain("flex-wrap");
    expect(pinBtn.className).toContain("max-w-full");
    expect(pinBtn.className).toContain("whitespace-nowrap");
    expect(buyCheckBtn.className).toContain("max-w-full");
    expect(buyCheckBtn.className).toContain("whitespace-nowrap");
  });
});

// ── 2. PerformancePage Calls Row Quick-Inspect ────────────────────────────────

describe("PerformancePage Calls row Inspect button", () => {
  it("opens SignalQuickInspectDrawer with the call's card ID and outcome context without clearing active filters", async () => {
    mockedPathname = "/performance";
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard({ id: 501, ticker: "NVDA" }));

    renderWithProviders(<PerformancePage />);

    // Expand Deep Analytics drawer and apply an active ticker cross-filter (NVDA) first
    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const attrSection = await screen.findByTestId("ticker-attribution-section");
    const nvdaAttrRow = within(attrSection).getByTestId("ticker-attribution-row-NVDA");
    fireEvent.click(within(nvdaAttrRow).getByRole("button"));

    expect(screen.getByTestId("active-filter-chip-ticker")).toHaveTextContent("NVDA");

    // Click Inspect on the NVDA call row
    const callsSection = screen.getByTestId("scored-calls-section");
    const inspectBtn = within(callsSection).getByRole("button", {
      name: "Inspect NVDA call",
    });
    fireEvent.click(inspectBtn);

    // Drawer opens with Signal #501 and realized outcome HIT +4.30%
    const dialog = await screen.findByRole("dialog", { name: /Signal quick inspect/i });
    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(501);
    });
    expect(
      await within(dialog).findByTestId("quick-inspect-outcome-ribbon"),
    ).toHaveTextContent("HIT +4.30%");
    expect(within(dialog).getByTestId("quick-inspect-outcome-ribbon")).toHaveTextContent(
      "vs SPY +2.15%",
    );

    // Active ticker cross-filter remains intact while drawer is open and after Escape closes it
    expect(screen.getByTestId("active-filter-chip-ticker")).toHaveTextContent("NVDA");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /Signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("active-filter-chip-ticker")).toHaveTextContent("NVDA");
  });
});

// ── 3. AccuracyPage Quick-Inspect Integration ─────────────────────────────────

describe("AccuracyPage Inspect buttons", () => {
  it("opens SignalQuickInspectDrawer inline from a PredictionCard carrying signal_card_id", async () => {
    mockedPathname = "/accuracy";
    const stats: AccuracyStats = {
      total: 1,
      checked: 1,
      unchecked: 0,
      direction_correct: 1,
      direction_incorrect: 0,
      direction_accuracy_pct: 100,
      avg_absolute_error_pct: 1.4,
      by_signal_type: {},
    };
    const verdictAcc: ChiefVerdictAccuracy = {
      total: 0,
      checked: 0,
      correct: 0,
      hit_rate: null,
      buy_calls: 0,
      sell_calls: 0,
      hold_calls: 0,
      recent: [],
    };
    const reportDetail: ReportDetail = {
      id: 10,
      sector_id: "ai_semiconductors",
      sector_name: "AI & Semiconductors",
      created_at: "2026-12-10T10:00:00Z",
      status: "completed",
      confidence_score: 0.85,
      validation_status: "PASSED",
      news_used: 8,
      analysis: "",
      validation: null,
      news_summary: null,
      predictions: [
        {
          id: 77,
          signal_card_id: 501,
          report_id: 10,
          ticker: "NVDA",
          price_at_report: 185.0,
          change_1w_at_report: 2.0,
          price_1w_later: 193.0,
          actual_change_1w: 4.3,
          checked_at: "2026-12-17T10:00:00Z",
          prediction_correct: true,
          ai_direction: "BULLISH",
          ai_predicted_change: "+4% to +6%",
          ai_reasoning: "Strong Blackwell shipment ramp.",
          ai_risk: "Packaging constraints.",
        },
      ],
      prices_snapshot: [],
      technicals_snapshot: [],
      news_snapshot: [],
      filings_snapshot: [],
      timing_snapshot: {},
    };

    vi.mocked(api.fetchAccuracyStats).mockResolvedValue(stats);
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(verdictAcc);
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [reportDetail],
      total: 1,
      page: 1,
      page_size: 25,
    });
    vi.mocked(api.fetchReport).mockResolvedValue(reportDetail);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 501, ticker: "NVDA" })],
      total: 1,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchAblation).mockResolvedValue({});
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard({ id: 501, ticker: "NVDA" }));

    renderWithProviders(<AccuracyPage />);

    const inspectPredictionBtn = await screen.findByRole("button", {
      name: "Inspect NVDA prediction",
    });
    fireEvent.click(inspectPredictionBtn);

    const dialog = await screen.findByRole("dialog", { name: /Signal quick inspect/i });
    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(501);
    });
    expect(
      await within(dialog).findByTestId("quick-inspect-outcome-ribbon"),
    ).toHaveTextContent("HIT +4.30%");
  });
});

// ── 4. ListBoard Divergent-Pair Compare CTA ───────────────────────────────────

describe("ListBoard Divergent-Pair Compare CTA", () => {
  it("renders Compare {A} vs {B} → link in Coverage Stance Spectrum for a divergent covered pair (MSFT / NVDA vs LLY)", async () => {
    mockedPathname = "/list";

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 1.5,
          change_1w_pct: 3.1,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.4,
          change_1w_pct: 5.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Biotech & Pharma"],
          price: 785.0,
          change_1d_pct: -1.6,
          change_1w_pct: -3.2,
          volume: 4_200_000,
          error: null,
        },
      ],
    };

    const cards: SignalCard[] = [
      // MSFT: strong BULLISH (avg conviction 5.0/5)
      makeSignalCard({ id: 1, ticker: "MSFT", agent_id: 1, signal: "BULLISH", conviction: 5 }),
      makeSignalCard({ id: 2, ticker: "MSFT", agent_id: 2, signal: "BULLISH", conviction: 5 }),
      // NVDA: BULLISH (avg conviction 4.0/5)
      makeSignalCard({ id: 3, ticker: "NVDA", agent_id: 1, signal: "BULLISH", conviction: 4 }),
      // LLY: BEARISH (avg conviction 4.0/5)
      makeSignalCard({ id: 4, ticker: "LLY", agent_id: 1, signal: "BEARISH", conviction: 4 }),
      makeSignalCard({ id: 5, ticker: "LLY", agent_id: 2, signal: "BEARISH", conviction: 4 }),
    ];

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 2, name: "Momentum Analyst" }),
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport({ calls: [] }));

    renderWithProviders(<ListBoard />);

    const spectrum = await screen.findByRole("region", {
      name: /coverage stance spectrum/i,
    });
    const compareLink = within(spectrum).getByRole("link", {
      name: /Compare MSFT vs LLY →/i,
    });
    expect(compareLink).toHaveAttribute("href", "/tickers?ticker=MSFT&compare=LLY");
  });

  it("pairs a BULLISH ticker with a MIXED ticker (NVDA vs LLY) when no BEARISH ticker is present", async () => {
    mockedPathname = "/list";

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.1,
          change_1w_pct: 4.5,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Biotech & Pharma"],
          price: 785.0,
          change_1d_pct: -0.4,
          change_1w_pct: 0.2,
          volume: 3_500_000,
          error: null,
        },
      ],
    };

    const cards: SignalCard[] = [
      // NVDA: BULLISH
      makeSignalCard({ id: 11, ticker: "NVDA", agent_id: 1, signal: "BULLISH", conviction: 4 }),
      // LLY: 1 BULLISH + 1 BEARISH -> MIXED
      makeSignalCard({ id: 12, ticker: "LLY", agent_id: 1, signal: "BULLISH", conviction: 4 }),
      makeSignalCard({ id: 13, ticker: "LLY", agent_id: 2, signal: "BEARISH", conviction: 4 }),
    ];

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 2, name: "Risk Analyst" }),
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport({ calls: [] }));

    renderWithProviders(<ListBoard />);

    const spectrum = await screen.findByRole("region", {
      name: /coverage stance spectrum/i,
    });
    const compareLink = within(spectrum).getByRole("link", {
      name: /Compare NVDA vs LLY →/i,
    });
    expect(compareLink).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=LLY");
  });
});
