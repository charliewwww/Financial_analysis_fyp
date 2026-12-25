/**
 * Cycle 177 (Track 177B — 172nd Vitest Suite):
 * Unit, integration & static-guard tests for LIVE `/signals/[id]` Tear-Sheet Masthead
 * 1-Click `Mark Reviewed` / `Reviewed` (HKT daily triage sync) & HKEX alias parity.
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

import SignalDetailPage from "@/app/signals/[id]/page";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  isTickerPinned,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import type { AgentSummary, Prediction, SignalCard } from "@/types/api";

const mockFetchSignalCard = vi.fn();
const mockFetchSignalPredictions = vi.fn();
const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "177" }),
  usePathname: () => "/signals/177",
}));

vi.mock("@/lib/api", () => ({
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchSignalPredictions: (...args: unknown[]) =>
    mockFetchSignalPredictions(...args),
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
}));

type RawStateCard = SignalCard & {
  raw_pipeline_state?: {
    prices?: Array<Record<string, unknown>>;
    technicals?: Array<Record<string, unknown>>;
  };
};

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & semiconductor checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

const RESOLVED_PREDICTION: Prediction = {
  id: 701,
  signal_card_id: 177,
  report_id: null,
  ticker: "NVDA",
  price_at_report: 196.4,
  change_1w_at_report: 2.1,
  price_1w_later: 205.8,
  actual_change_1w: 4.8,
  checked_at: "2026-06-19T16:00:00Z",
  prediction_correct: true,
  ai_direction: "BULLISH",
  ai_predicted_change: "+4% to +7%",
  ai_reasoning: "Blackwell rack shipment ramp supports expansion.",
  ai_risk: "Daily close below $180.00 breaks breakout structure.",
};

function makeSignalCard(overrides: Partial<RawStateCard> = {}): RawStateCard {
  return {
    id: 177,
    ticker: "NVDA",
    run_id: "run-177",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line:
      "Blackwell rack deliveries lift datacenter revenue [1] while foundry capacity stays tight [2].",
    key_catalyst:
      "Data Center revenue expanded 42% YoY [1] alongside CoWoS expansion [2].",
    key_risk:
      "Invalidated on a daily close below $180.00 if export controls tighten [2].",
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      {
        ticker: "TSM",
        direction: "▲",
        reason: "CoWoS advanced packaging fully booked through Q4.",
      },
    ],
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Momentum holds above 20d SMA with institutional inflows [1].",
        invalidated_if: "Daily close below $180.00",
      },
      medium: {
        stance: "BUY",
        conviction: 5,
        why: "Gross-margin expansion lifts FY2027 earnings visibility [1].",
        invalidated_if: "Hyperscaler capex guidance cut >10%",
      },
    },
    raw_pipeline_state: {
      prices: [{ ticker: "NVDA", price: 196.4, change_1d_pct: 1.8, currency: "USD" }],
      technicals: [
        {
          ticker: "NVDA",
          current_price: 196.4,
          sma_20: 188.2,
          sma_50: 176.5,
          support_level: 182.0,
          resistance_level: 229.2,
          rsi_14: 61.4,
          trend: "Uptrend",
        },
      ],
    },
    numerical_claims: [
      {
        claim: "Data Center revenue rose 42% YoY.",
        verified: true,
        source: "NVIDIA Form 10-Q p. 14",
      },
    ],
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        title: "NVIDIA Q1 FY2027 Form 10-Q",
        domain: "sec.gov",
        source_type: "sec_filing",
        section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
        page_number: 14,
        quote: "Data Center revenue increased 42% year-over-year.",
        retrieval_method: "page_index",
        published: "2026-05-28",
        verified: true,
      },
    ],
    sector_context: "AI Semiconductors",
    analysis_text: [
      "## THESIS",
      "Blackwell rack deliveries lift datacenter revenue [1] while foundry capacity stays tight [2].",
      "",
      "## EVIDENCE",
      "Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
    ].join("\n"),
    rag_metadata: {
      total_results: 1,
      page_index_hits: 1,
      hybrid_hits: 0,
      memory_hits: 0,
    },
    created_at: "2026-06-12T10:00:00Z",
    status: "published",
    ...overrides,
  };
}

function makeHkexCard(ticker = "0700.HK"): RawStateCard {
  return makeSignalCard({
    id: 177,
    ticker,
    one_line:
      "WeChat video ads accelerate gross-margin expansion on steady gaming cadence [1].",
    key_risk: "Invalidated on daily close below HK$386.00.",
    raw_pipeline_state: {
      prices: [{ ticker, price: 418.0, change_1d_pct: 1.9, currency: "HKD" }],
      technicals: [
        {
          ticker,
          current_price: 418.0,
          sma_20: 392.0,
          sma_50: 375.0,
          support_level: 386.0,
          resistance_level: 465.0,
          rsi_14: 63.1,
          trend: "Uptrend",
        },
      ],
    },
  });
}

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <SignalDetailPage />
    </QueryClientProvider>,
  );
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

function mockCardResponse(card: RawStateCard) {
  mockFetchSignalCard.mockResolvedValue(card);
  mockFetchSignals.mockResolvedValue({
    items: [card],
    total: 1,
    page: 1,
    page_size: 16,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();

  const defaultCard = makeSignalCard();
  mockCardResponse(defaultCard);
  mockFetchSignalPredictions.mockResolvedValue([RESOLVED_PREDICTION]);
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("SignalDetailPage 1-Click Mark Reviewed / Reviewed HKT Daily Sync", () => {
  it("enforces strict Next.js 16 default-only export and reuses canonicalizeInspectTicker & useCommuteReviewed", async () => {
    const SignalDetailModule = await import("@/app/signals/[id]/page");
    expect(Object.keys(SignalDetailModule)).toEqual(["default"]);
    expect(typeof SignalDetailModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/[id]/page.tsx"),
      "utf8",
    );
    expect(source).toContain(
      'import { canonicalizeInspectTicker } from "@/components/SignalQuickInspectDrawer"',
    );
    expect(source).toContain(
      'import { useCommuteReviewed } from "@/lib/commute-review-store"',
    );
    expect(source.match(/^[ \t]*export\s+/gm)).toEqual(["export "]);
    expect(
      source.match(/^[ \t]*export\s+default\s+function\s+SignalDetailPage\b/gm),
    ).toHaveLength(1);
  });

  it("renders unreviewed signal-detail-reviewed-btn directly beside signal-detail-pin-btn inside the masthead with print:hidden and solid surface", async () => {
    renderPage();

    const masthead = await screen.findByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    const pinBtn = within(masthead).getByTestId("signal-detail-pin-btn");
    const reviewedBtn = within(masthead).getByTestId("signal-detail-reviewed-btn");

    expect(pinBtn.nextElementSibling).toBe(reviewedBtn);
    expect(reviewedBtn.tagName).toBe("BUTTON");
    expect(reviewedBtn).toHaveAttribute("type", "button");
    expect(reviewedBtn).toBeEnabled();
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewedBtn).toHaveTextContent("Mark Reviewed");
    expect(reviewedBtn.textContent).not.toContain("✓");
    expect(reviewedBtn.textContent).not.toContain("✔");
    expect(reviewedBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(reviewedBtn).toHaveAttribute(
      "title",
      "Mark NVDA reviewed in today's HKT triage",
    );

    expect(reviewedBtn.className).toContain("al-print-hide");
    expect(reviewedBtn.className).toContain("print:hidden");
    expect(reviewedBtn.className).toContain("border-[var(--al-outline)]");
    expect(reviewedBtn.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(reviewedBtn.className).toContain("text-[var(--al-on-surface)]");
    expect(reviewedBtn.className).toContain("hover:border-[var(--al-gold)]/55");
    expect(reviewedBtn.className).toContain("hover:text-[var(--al-gold)]");
  });

  it("clicking Mark Reviewed persists canonical US ticker, flips to solid Light/Dark emerald Reviewed with single SVG and zero duplicate checkmarks, and plays complete sound", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(btn).not.toHaveTextContent("Mark Reviewed");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.textContent).not.toContain("✔");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(btn).toHaveAttribute(
      "title",
      "NVDA marked reviewed today (HKT) — click to unmark",
    );

    // Solid Light & Dark emerald surface classes
    expect(btn.className).toContain("border-emerald-300");
    expect(btn.className).toContain("bg-emerald-50");
    expect(btn.className).toContain("text-emerald-800");
    expect(btn.className).toContain("hover:border-emerald-500");
    expect(btn.className).toContain("hover:bg-emerald-100");
    expect(btn.className).toContain("focus-visible:ring-emerald-500");
    expect(btn.className).toContain("dark:border-emerald-700");
    expect(btn.className).toContain("dark:bg-[#0f2922]");
    expect(btn.className).toContain("dark:text-emerald-200");
    expect(btn.className).toContain("dark:hover:border-emerald-500");
    expect(btn.className).toContain("dark:hover:bg-[#14352c]");

    expect(readStoredReviewed()).toEqual(["NVDA"]);
  });

  it("clicking Reviewed unmarks the ticker, removes the empty HKT storage key cleanly, reverts to Mark Reviewed, and plays tick sound", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(soundSpy).toHaveBeenCalledWith("complete");

    soundSpy.mockClear();
    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(btn.className).not.toContain("bg-emerald-50");
    expect(btn.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
  });

  it("canonicalizes lowercase and whitespace-padded US card tickers before persisting to commute-review-store", async () => {
    mockCardResponse(makeSignalCard({ ticker: "  nvda  " }));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(readStoredReviewed()).toEqual(["NVDA"]);
  });

  it("persists canonical 0700.HK when marking an unpadded HKEX card ticker (700.hk / 700.HK)", async () => {
    mockCardResponse(makeHkexCard(" 700.hk "));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
  });

  it("recognizes pre-reviewed HKEX short alias 700.HK on a 0700.HK tear-sheet as Reviewed and unmarks cleanly with tick sound", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["700.HK"]),
    );
    mockCardResponse(makeHkexCard("0700.HK"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);

    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
  });

  it("recognizes pre-reviewed leading-zero HKEX alias 00700.HK on a 0700.HK tear-sheet as Reviewed and clears it cleanly", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["00700.HK"]),
    );
    mockCardResponse(makeHkexCard("0700.HK"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");

    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
  });

  it("clears all matching HKEX alias keys (700.HK, 00700.HK, 0700.HK) in one click while preserving unrelated tickers and re-marks canonical 0700.HK", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["700.HK", "00700.HK", "0700.HK", "MSFT"]),
    );
    mockCardResponse(makeHkexCard("0700.HK"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    expect(btn).toHaveAttribute("aria-pressed", "true");

    // Unmarking clears all Tencent alias variants while preserving MSFT
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(readStoredReviewed()).toEqual(["MSFT"]);

    // Re-marking persists single canonical 0700.HK alongside MSFT
    soundSpy.mockClear();
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["MSFT", "0700.HK"]);
  });

  it("preserves 5-digit HKEX tickers (12345.HK) cleanly without truncation across mark and unmark", async () => {
    mockCardResponse(makeHkexCard("12345.HK"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["12345.HK"]);

    soundSpy.mockClear();
    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
  });

  it("syncs live with external same-tab COMMUTE_REVIEWED_CHANGED_EVENT updates including HKEX alias keys", async () => {
    mockCardResponse(makeHkexCard("0700.HK"));

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    expect(btn).toHaveAttribute("aria-pressed", "false");

    // Sibling surface marks alias 700.HK reviewed
    act(() => {
      window.localStorage.setItem(
        getCommuteReviewedStorageKey(),
        JSON.stringify(["700.HK"]),
      );
      window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
    });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");

    // Sibling surface clears today's reviewed list
    act(() => {
      window.localStorage.removeItem(getCommuteReviewedStorageKey());
      window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
  });

  it("syncs live across tabs via StorageEvent on today's HKT reviewed key and ignores unrelated storage keys", async () => {
    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    expect(btn).toHaveAttribute("aria-pressed", "false");

    // Unrelated localStorage key must not flip reviewed state
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "unrelated-marketpulse-key",
          newValue: '["NVDA"]',
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");

    // Cross-tab update on today's HKT reviewed key marks NVDA Reviewed
    act(() => {
      window.localStorage.setItem(
        getCommuteReviewedStorageKey(),
        JSON.stringify(["NVDA"]),
      );
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: getCommuteReviewedStorageKey(),
          newValue: JSON.stringify(["NVDA"]),
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");

    // Cross-tab clear via StorageEvent reverts to Mark Reviewed
    act(() => {
      window.localStorage.removeItem(getCommuteReviewedStorageKey());
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: getCommuteReviewedStorageKey(),
          newValue: null,
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
  });

  it("does not mount signal-detail-reviewed-btn during loading or card-not-found error states", async () => {
    mockFetchSignalCard.mockReturnValueOnce(new Promise<SignalCard>(() => {}));
    const loadingView = renderPage();
    expect(screen.queryByTestId("signal-detail-reviewed-btn")).toBeNull();
    loadingView.unmount();

    mockFetchSignalCard.mockRejectedValueOnce(new Error("Signal not found"));
    renderPage();
    expect(await screen.findByText(/Signal card not found\./i)).toBeInTheDocument();
    expect(screen.queryByTestId("signal-detail-reviewed-btn")).toBeNull();
  });

  it("disables signal-detail-reviewed-btn cleanly when a card has a blank ticker without writing to storage or playing audio", async () => {
    mockCardResponse(makeSignalCard({ ticker: "   " }));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPage();

    const btn = await screen.findByTestId("signal-detail-reviewed-btn");
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");

    fireEvent.click(btn);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(readStoredReviewed()).toEqual([]);
  });

  it("coexists cleanly with Pin and Buy Check without cross-store or modal interference", async () => {
    renderPage();

    const reviewedBtn = await screen.findByTestId("signal-detail-reviewed-btn");
    const pinBtn = screen.getByTestId("signal-detail-pin-btn");
    const buyCheckBtn = screen.getByTestId("signal-detail-buy-check-btn");

    // Mark Reviewed does not pin NVDA
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(isTickerPinned("NVDA")).toBe(false);

    // Pinning NVDA keeps Reviewed active
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(isTickerPinned("NVDA")).toBe(true);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");

    // Opening and closing Buy Check modal preserves Reviewed & Pin state
    fireEvent.click(buyCheckBtn);
    expect(await screen.findByTestId("buy-reality-check-modal")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("buy-reality-check-modal")).toBeNull();
    });
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("coexists cleanly with Save to Note, Arm Alerts, and Log Plan without clearing Reviewed state", async () => {
    renderPage();

    const reviewedBtn = await screen.findByTestId("signal-detail-reviewed-btn");
    const saveNoteBtn = screen.getByTestId("signal-detail-save-note-btn");
    const armAlertsBtn = screen.getByTestId("signal-detail-arm-alerts-btn");
    const logPlanBtn = screen.getByTestId("signal-detail-log-plan-btn");

    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    // Save to Note works and keeps Reviewed intact
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("NVDA")).toBeTruthy();
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");

    // Arm Alerts works and keeps Reviewed intact
    fireEvent.click(armAlertsBtn);
    expect(armAlertsBtn).toHaveAttribute("aria-pressed", "true");
    const armedAlerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as unknown[];
    expect(armedAlerts.length).toBeGreaterThan(0);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");

    // Log Plan works and keeps Reviewed intact
    fireEvent.click(logPlanBtn);
    expect(logPlanBtn).toHaveAttribute("data-logged", "true");
    expect(readTradeJournal().length).toBe(1);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["NVDA"]);
  });

  it("preserves Compare vs peer, Ask Chat, Copy Brief, and Print actions in the masthead alongside Mark Reviewed", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    togglePinnedTicker("MSFT");
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    renderPage();

    const masthead = await screen.findByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    const reviewedBtn = within(masthead).getByTestId("signal-detail-reviewed-btn");
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");

    // Compare vs peer link remains intact
    const compareLink = within(masthead).getByTestId("signal-detail-compare-link");
    expect(compareLink).toHaveTextContent("Compare vs 0700.HK");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );

    // Ask Chat dispatches evidence chat event cleanly
    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    try {
      fireEvent.click(within(masthead).getByRole("button", { name: /Ask Chat/i }));
      expect(chatListener).toHaveBeenCalledTimes(1);
      const evt = chatListener.mock.calls[0][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(evt.detail).toEqual({ ticker: "NVDA", cardId: 177 });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }

    // Copy Brief and Print buttons stay intact
    expect(
      within(masthead).getByRole("button", { name: /Copy Brief/i }),
    ).toBeInTheDocument();
    const printBtn = within(masthead).getByRole("button", { name: /Print/i });
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("enforces static + DOM guards: zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, and mobile-safe flex-wrap layout", async () => {
    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/[id]/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(/\bal-glass\b/);
    expect(pageSource).not.toMatch(/backdrop-blur/);
    expect(pageSource).not.toContain(["C:", "Users", ""].join("\\"));

    const { container } = renderPage();

    const masthead = await screen.findByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    const reviewedBtn = within(masthead).getByTestId("signal-detail-reviewed-btn");

    // Verify unreviewed + reviewed DOM surfaces
    for (const step of ["unreviewed", "reviewed"] as const) {
      if (step === "reviewed") {
        fireEvent.click(reviewedBtn);
      }
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(masthead.outerHTML).not.toMatch(/\bal-glass\b/);
      expect(masthead.outerHTML).not.toMatch(/backdrop-blur/);
      expect(reviewedBtn.textContent).not.toContain("✓");
      expect(reviewedBtn.textContent).not.toContain("✔");
      expect(reviewedBtn.querySelectorAll("svg")).toHaveLength(1);
    }

    // Mobile 390x844 overflow-safe wrapping
    expect(reviewedBtn.className).toContain("min-w-0");
    expect(reviewedBtn.className).toContain("max-w-full");
    expect(reviewedBtn.className).toContain("shrink-0");
    expect(reviewedBtn.className).toContain("whitespace-nowrap");
    expect(reviewedBtn.className).toContain("al-print-hide");
    expect(reviewedBtn.className).toContain("print:hidden");

    const strip = reviewedBtn.parentElement as HTMLElement;
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(strip.className).toContain("flex-wrap");
  });
});
