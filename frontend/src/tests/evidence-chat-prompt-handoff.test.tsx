/**
 * Dedicated Vitest suite (216th) for Cycle 193 — Track 193A:
 * End-to-End Contextual Prompt Handoff across `chat-events.ts`,
 * `FloatingEvidenceChat.tsx`, and `SignalEvidenceChat.tsx`.
 *
 * Covers:
 * - Pure `normalizeEvidenceChatPrompt` & backward-compatible `openEvidenceChat`
 * - Zero-effect keyed draft state & brushed-gold `chat-prefill-banner` in `SignalEvidenceChat`
 * - Full `openEvidenceChat({ ticker, cardId?, prompt })` -> `FloatingEvidenceChat` -> `SignalEvidenceChat` flow
 * - Cross-ticker, close/Escape, and specialist-switch isolation
 * - Static craft, mobile-safe wrapping, and Light/Dark solid-surface guardrails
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
  normalizeEvidenceChatPrompt,
  OPEN_EVIDENCE_CHAT_EVENT,
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { FloatingEvidenceChat } from "@/components/FloatingEvidenceChat";
import { SignalEvidenceChat } from "@/components/SignalEvidenceChat";
import type { AgentSummary, SignalCard } from "@/types/api";

let mockedPathname = "/tickers";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
}));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrap = (node: React.ReactElement) => (
    <QueryClientProvider client={qc}>
      <MarketProvider>{node}</MarketProvider>
    </QueryClientProvider>
  );
  const view = render(wrap(ui));
  return {
    ...view,
    rerender: (nextUi: React.ReactElement) => view.rerender(wrap(nextUi)),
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
    one_line: "CoWoS checks confirm sustained hyperscaler demand.",
    key_catalyst: "Blackwell rack shipments accelerating",
    key_risk: "Export licensing tightening",
    confidence: 0.85,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-06-10T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function stripTsComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  document.documentElement.classList.remove("dark");
  window.history.replaceState({}, "", "/tickers");
  mockedPathname = "/tickers";
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure Helper & Event Dispatcher: chat-events.ts (6 tests) ──────────────

describe("normalizeEvidenceChatPrompt & openEvidenceChat", () => {
  it("returns empty string for null, undefined, non-strings, empty, and whitespace-only inputs", () => {
    expect(normalizeEvidenceChatPrompt(undefined)).toBe("");
    expect(normalizeEvidenceChatPrompt(null)).toBe("");
    expect(normalizeEvidenceChatPrompt("")).toBe("");
    expect(normalizeEvidenceChatPrompt("   \t\r\n  ")).toBe("");
    expect(
      normalizeEvidenceChatPrompt(42 as unknown as string),
    ).toBe("");
    expect(
      normalizeEvidenceChatPrompt({} as unknown as string),
    ).toBe("");
  });

  it("collapses internal whitespace/newlines and preserves HKEX/CJK and exact 500-char prompts verbatim", () => {
    expect(
      normalizeEvidenceChatPrompt(
        "  0700.HK 騰訊\r\n   HK$375   support\tlevel  &   southbound flow?  ",
      ),
    ).toBe("0700.HK 騰訊 HK$375 support level & southbound flow?");

    const exact500 = "x".repeat(500);
    expect(normalizeEvidenceChatPrompt(exact500)).toBe(exact500);
    expect(normalizeEvidenceChatPrompt(`  ${exact500}\n\t `)).toBe(exact500);
  });

  it("cleanly truncates prompts longer than 500 chars with a trailing ellipsis within the 500-char cap", () => {
    const wordsPrompt = Array.from(
      { length: 90 },
      (_, idx) => `metric${idx + 1}`,
    ).join(" ");
    expect(wordsPrompt.length).toBeGreaterThan(500);

    const cappedWords = normalizeEvidenceChatPrompt(wordsPrompt);
    expect(cappedWords.length).toBeLessThanOrEqual(500);
    expect(cappedWords.endsWith("…")).toBe(true);
    expect(cappedWords).not.toMatch(/\s…$/);
    // Clean word boundary: should not cut mid-token on spaced prose
    const lastToken = cappedWords.slice(0, -1).split(" ").pop() ?? "";
    expect(lastToken).toMatch(/^metric\d+$/);

    const continuous = "Q".repeat(620);
    const cappedContinuous = normalizeEvidenceChatPrompt(continuous);
    expect(cappedContinuous.length).toBe(500);
    expect(cappedContinuous.endsWith("…")).toBe(true);
    expect(cappedContinuous.slice(0, 499)).toBe("Q".repeat(499));
  });

  it("dispatches OPEN_EVIDENCE_CHAT_EVENT with normalized ticker, optional cardId, and normalized prompt without mutating input", () => {
    const received: OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const input: OpenEvidenceChatDetail = {
        ticker: "  nvda ",
        cardId: 42,
        prompt: "  Verify   CoWoS\n\tbacklog   and   margin floor?  ",
      };
      openEvidenceChat(input);

      expect(input).toEqual({
        ticker: "  nvda ",
        cardId: 42,
        prompt: "  Verify   CoWoS\n\tbacklog   and   margin floor?  ",
      });
      expect(received).toEqual([
        {
          ticker: "NVDA",
          cardId: 42,
          prompt: "Verify CoWoS backlog and margin floor?",
        },
      ]);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("omits the prompt key completely when omitted, undefined, null, or blank for strict toEqual backward compatibility", () => {
    const received: OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      openEvidenceChat({ ticker: " nvda " });
      openEvidenceChat({ ticker: "nvda", cardId: 42, prompt: undefined });
      openEvidenceChat({ ticker: "0700.hk", cardId: 206, prompt: null });
      openEvidenceChat({ ticker: "msft", prompt: "   \n\t  " });

      expect(received).toEqual([
        { ticker: "NVDA" },
        { ticker: "NVDA", cardId: 42 },
        { ticker: "0700.HK", cardId: 206 },
        { ticker: "MSFT" },
      ]);
      for (const item of received) {
        expect("prompt" in item).toBe(false);
      }
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("suppresses dispatch when ticker is blank or non-string even if prompt is non-empty", () => {
    const listener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      openEvidenceChat({ ticker: "   ", prompt: "Valid desk prompt" });
      openEvidenceChat({
        ticker: null as unknown as string,
        prompt: "Valid desk prompt",
      });
      expect(listener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });
});

// ── 2. SignalEvidenceChat Contextual Prefill & Banner (6 tests) ──────────────

describe("SignalEvidenceChat contextual prefillPrompt", () => {
  it("pre-populates the composer input and renders chat-prefill-banner directly above the form when prefillPrompt is active", () => {
    const { rerender } = renderWithProviders(
      <SignalEvidenceChat cardId={101} ticker="NVDA" />,
    );

    expect(screen.queryByTestId("chat-prefill-banner")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Evidence question")).toHaveValue("");

    rerender(
      <SignalEvidenceChat
        cardId={101}
        ticker="NVDA"
        prefillPrompt={{ id: 1, text: "   " }}
      />,
    );
    expect(screen.queryByTestId("chat-prefill-banner")).not.toBeInTheDocument();

    rerender(
      <SignalEvidenceChat
        cardId={101}
        ticker="NVDA"
        prefillPrompt={{
          id: 2,
          text: "  Verify Blackwell rack ramp vs gross margin guidance  ",
        }}
      />,
    );

    const banner = screen.getByTestId("chat-prefill-banner");
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveTextContent("Pre-loaded from desk context");
    expect(banner.nextElementSibling?.tagName).toBe("FORM");
    expect(
      within(banner).getByTestId("chat-prefill-clear-btn"),
    ).toHaveAttribute("aria-label", "Clear pre-loaded question");
    expect(screen.getByLabelText("Evidence question")).toHaveValue(
      "Verify Blackwell rack ramp vs gross margin guidance",
    );
  });

  it("retains prefilled prompt and user edits across async cardId resolution (undefined -> 42)", () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const prefill = {
      id: 1,
      text: "Check CoWoS capacity bottleneck citations",
    };

    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <SignalEvidenceChat
          cardId={undefined}
          ticker="NVDA"
          prefillPrompt={prefill}
        />
      </QueryClientProvider>,
    );

    const input = screen.getByLabelText("Evidence question");
    expect(input).toHaveValue("Check CoWoS capacity bottleneck citations");
    expect(input).toBeDisabled();
    expect(screen.getByTestId("chat-prefill-banner")).toBeInTheDocument();

    // Card resolves asynchronously from undefined -> 42
    rerender(
      <QueryClientProvider client={qc}>
        <SignalEvidenceChat
          cardId={42}
          ticker="NVDA"
          prefillPrompt={prefill}
        />
      </QueryClientProvider>,
    );

    expect(input).not.toBeDisabled();
    expect(input).toHaveValue("Check CoWoS capacity bottleneck citations");
    expect(screen.getByRole("button", { name: /^Ask$/i })).not.toBeDisabled();

    // User refines the prefilled prompt before a specialist cardId switch (42 -> 43)
    fireEvent.change(input, {
      target: {
        value: "Check CoWoS capacity bottleneck citations and FY26 capex",
      },
    });
    rerender(
      <QueryClientProvider client={qc}>
        <SignalEvidenceChat
          cardId={43}
          ticker="NVDA"
          prefillPrompt={prefill}
        />
      </QueryClientProvider>,
    );
    expect(input).toHaveValue(
      "Check CoWoS capacity bottleneck citations and FY26 capex",
    );
    expect(screen.getByTestId("chat-prefill-banner")).toBeInTheDocument();
  });

  it("submitting a prefilled prompt forwards response-style directive, clears draft, hides banner, and calls onClearPrefill", async () => {
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS supply tightness remains the primary near-term ceiling.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });
    const onClearPrefill = vi.fn();

    renderWithProviders(
      <SignalEvidenceChat
        cardId={101}
        ticker="NVDA"
        prefillPrompt={{ id: 1, text: "Stress-test CoWoS ramp assumptions" }}
        onClearPrefill={onClearPrefill}
      />,
    );

    // Combine with Devil's Advocate response style
    fireEvent.click(screen.getByTestId("evidence-chat-style-devils_advocate"));
    fireEvent.click(screen.getByRole("button", { name: /^Ask$/i }));

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        101,
        expect.objectContaining({
          question: expect.stringContaining(
            "Stress-test CoWoS ramp assumptions",
          ),
        }),
      );
    });
    const sentQuestion = vi.mocked(api.askSignalEvidence).mock.calls[0]?.[1]
      .question;
    expect(sentQuestion).toContain("devil's advocate");

    expect(onClearPrefill).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Evidence question")).toHaveValue("");
    expect(screen.queryByTestId("chat-prefill-banner")).not.toBeInTheDocument();
  });

  it("clicking Clear on chat-prefill-banner clears draft, hides banner, calls onClearPrefill, plays tick sound, and stays hidden on manual typing", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onClearPrefill = vi.fn();

    renderWithProviders(
      <SignalEvidenceChat
        cardId={101}
        ticker="NVDA"
        prefillPrompt={{ id: 1, text: "Audit revenue concentration risk" }}
        onClearPrefill={onClearPrefill}
      />,
    );

    const clearBtn = screen.getByTestId("chat-prefill-clear-btn");
    fireEvent.click(clearBtn);

    expect(onClearPrefill).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByLabelText("Evidence question")).toHaveValue("");
    expect(screen.queryByTestId("chat-prefill-banner")).not.toBeInTheDocument();

    // Typing a fresh manual question does not resurrect the dismissed banner
    fireEvent.change(screen.getByLabelText("Evidence question"), {
      target: { value: "Manual follow-up question" },
    });
    expect(screen.getByLabelText("Evidence question")).toHaveValue(
      "Manual follow-up question",
    );
    expect(screen.queryByTestId("chat-prefill-banner")).not.toBeInTheDocument();
  });

  it("reloads a fresh prompt when prefillPrompt.id increments even for identical text, and hides banner when input is manually erased", () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <SignalEvidenceChat
          cardId={101}
          ticker="NVDA"
          prefillPrompt={{ id: 1, text: "Check stop-loss buffer" }}
        />
      </QueryClientProvider>,
    );

    const input = screen.getByLabelText("Evidence question");
    expect(input).toHaveValue("Check stop-loss buffer");

    // Manually erasing input hides the banner
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.queryByTestId("chat-prefill-banner")).not.toBeInTheDocument();

    // Next handoff with incremented id restores the exact prompt and banner
    rerender(
      <QueryClientProvider client={qc}>
        <SignalEvidenceChat
          cardId={101}
          ticker="NVDA"
          prefillPrompt={{ id: 2, text: "Check stop-loss buffer" }}
        />
      </QueryClientProvider>,
    );
    expect(input).toHaveValue("Check stop-loss buffer");
    expect(screen.getByTestId("chat-prefill-banner")).toBeInTheDocument();
  });

  it("clears an active prefill and calls onClearPrefill when Clear Thread (chat-clear-btn) is clicked", async () => {
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Gross margins remain above 73%.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });
    const onClearPrefill = vi.fn();
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <SignalEvidenceChat
          cardId={101}
          ticker="NVDA"
          onClearPrefill={onClearPrefill}
        />
      </QueryClientProvider>,
    );

    // Seed one message so chat-clear-btn appears
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    await waitFor(() => {
      expect(
        screen.getByText("Gross margins remain above 73%."),
      ).toBeInTheDocument();
    });

    // Inject a contextual prefill while thread has history
    rerender(
      <QueryClientProvider client={qc}>
        <SignalEvidenceChat
          cardId={101}
          ticker="NVDA"
          prefillPrompt={{ id: 5, text: "Re-check valuation multiple" }}
          onClearPrefill={onClearPrefill}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("chat-prefill-banner")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("chat-clear-btn"));
    expect(onClearPrefill).toHaveBeenCalled();
    expect(screen.getByLabelText("Evidence question")).toHaveValue("");
    expect(screen.queryByTestId("chat-prefill-banner")).not.toBeInTheDocument();
  });
});

// ── 3. End-to-End FloatingEvidenceChat Integration (6 tests) ─────────────────

describe("FloatingEvidenceChat end-to-end prompt handoff", () => {
  it("opens closed dock via openEvidenceChat({ ticker, prompt }), survives async card fetch, and submits on 1-click Ask", async () => {
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    let resolveLatest!: (card: SignalCard) => void;
    const latestPromise = new Promise<SignalCard>((resolve) => {
      resolveLatest = resolve;
    });

    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockReturnValue(latestPromise);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 12,
    });
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Verified Blackwell shipment cadence from Q2 checks.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();

    act(() => {
      openEvidenceChat({
        ticker: " nvda ",
        prompt: "  Verify Blackwell   shipment\ncadence vs guidance? ",
      });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    const input = within(dialog).getByLabelText("Evidence question");
    expect(input).toHaveValue(
      "Verify Blackwell shipment cadence vs guidance?",
    );
    expect(
      within(dialog).getByTestId("chat-prefill-banner"),
    ).toBeInTheDocument();

    // Now async latest card resolves (cardId: undefined -> 101)
    await act(async () => {
      resolveLatest(nvdaCard);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(input).not.toBeDisabled();
    });
    expect(input).toHaveValue(
      "Verify Blackwell shipment cadence vs guidance?",
    );

    fireEvent.click(within(dialog).getByRole("button", { name: /^Ask$/i }));

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        101,
        expect.objectContaining({
          question: "Verify Blackwell shipment cadence vs guidance?",
        }),
      );
    });
    expect(input).toHaveValue("");
    expect(
      within(dialog).queryByTestId("chat-prefill-banner"),
    ).not.toBeInTheDocument();
  });

  it("handles HKEX ticker, specialist cardId, and bilingual HK$ prompt end-to-end", async () => {
    const hkSupply = makeCard({
      id: 205,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-06-10T10:00:00Z",
    });
    const hkRisk = makeCard({
      id: 206,
      ticker: "0700.HK",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 3,
      created_at: "2026-06-10T10:05:00Z",
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 4, name: "Risk Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(hkSupply);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hkSupply, hkRisk],
      total: 2,
      page: 1,
      page_size: 12,
    });
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "HK$375 aligns with 50-day support and northbound buyback pace.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);

    act(() => {
      openEvidenceChat({
        ticker: " 0700.hk ",
        cardId: 206,
        prompt: "0700.HK 騰訊 HK$375 stop-loss & Southbound risk?",
      });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    expect(
      await within(dialog).findByText("Risk · 0700.HK · BEARISH 3/5"),
    ).toBeInTheDocument();

    const input = within(dialog).getByLabelText("Evidence question");
    expect(input).toHaveValue(
      "0700.HK 騰訊 HK$375 stop-loss & Southbound risk?",
    );

    fireEvent.click(within(dialog).getByRole("button", { name: /^Ask$/i }));

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        206,
        expect.objectContaining({
          question: "0700.HK 騰訊 HK$375 stop-loss & Southbound risk?",
        }),
      );
    });
  });

  it("replaces prefill on consecutive contextual handoffs and clears it on plain openEvidenceChat({ ticker }) without prompt", async () => {
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    const msftCard = makeCard({ id: 202, ticker: "MSFT", agent_id: 1 });

    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockImplementation(async (sym) =>
      sym === "MSFT" ? msftCard : nvdaCard,
    );
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => ({
      items: params?.ticker === "MSFT" ? [msftCard] : [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    }));

    renderWithProviders(<FloatingEvidenceChat />);

    act(() => {
      openEvidenceChat({
        ticker: "NVDA",
        prompt: "First NVDA citation prompt",
      });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue(
      "First NVDA citation prompt",
    );

    // Second contextual handoff replaces the first
    act(() => {
      openEvidenceChat({
        ticker: "MSFT",
        prompt: "Second MSFT Azure capex prompt",
      });
    });

    await waitFor(() => {
      expect(within(dialog).getByLabelText("Chat ticker")).toHaveValue("MSFT");
    });
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue(
      "Second MSFT Azure capex prompt",
    );
    expect(
      within(dialog).getByTestId("chat-prefill-banner"),
    ).toBeInTheDocument();

    // Plain openEvidenceChat without prompt clears the prefill cleanly
    act(() => {
      openEvidenceChat({ ticker: "NVDA" });
    });

    await waitFor(() => {
      expect(within(dialog).getByLabelText("Chat ticker")).toHaveValue("NVDA");
    });
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue("");
    expect(
      within(dialog).queryByTestId("chat-prefill-banner"),
    ).not.toBeInTheDocument();
  });

  it("clears prefill when user switches ticker manually via ticker form or Personal Quick-Jump chip", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 130,
      currency: "USD",
    });
    togglePinnedTicker("MSFT");

    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    const msftCard = makeCard({ id: 202, ticker: "MSFT", agent_id: 1 });
    const aaplCard = makeCard({ id: 303, ticker: "AAPL", agent_id: 1 });

    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockImplementation(async (sym) => {
      if (sym === "MSFT") return msftCard;
      if (sym === "AAPL") return aaplCard;
      return nvdaCard;
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    // 1. Switch via Quick-Jump chip clears stale NVDA prompt
    act(() => {
      openEvidenceChat({
        ticker: "NVDA",
        prompt: "NVDA-only CoWoS question",
      });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue(
      "NVDA-only CoWoS question",
    );

    fireEvent.click(within(dialog).getByTestId("chat-quick-ticker-MSFT"));
    await waitFor(() => {
      expect(within(dialog).getByLabelText("Chat ticker")).toHaveValue("MSFT");
    });
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue("");
    expect(
      within(dialog).queryByTestId("chat-prefill-banner"),
    ).not.toBeInTheDocument();

    // 2. Switch via manual ticker form submit clears stale MSFT prompt
    act(() => {
      openEvidenceChat({
        ticker: "MSFT",
        prompt: "MSFT-only Azure question",
      });
    });
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue(
      "MSFT-only Azure question",
    );

    const tickerInput = within(dialog).getByLabelText("Chat ticker");
    fireEvent.change(tickerInput, { target: { value: "AAPL" } });
    fireEvent.submit(tickerInput.closest("form")!);

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("AAPL");
    });
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue("");
    expect(
      within(dialog).queryByTestId("chat-prefill-banner"),
    ).not.toBeInTheDocument();
  });

  it("clears prefill when closing the dock via Close button or Escape so re-opening via launcher starts clean", async () => {
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    // Close via X button
    act(() => {
      openEvidenceChat({
        ticker: "NVDA",
        prompt: "Should clear on close button",
      });
    });
    let dialog = await screen.findByTestId("floating-chat-dialog");
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue(
      "Should clear on close button",
    );

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Close evidence chat" }),
    );
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    dialog = await screen.findByTestId("floating-chat-dialog");
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue("");
    expect(
      within(dialog).queryByTestId("chat-prefill-banner"),
    ).not.toBeInTheDocument();

    // Close via Escape key
    act(() => {
      openEvidenceChat({
        ticker: "NVDA",
        prompt: "Should clear on Escape key",
      });
    });
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue(
      "Should clear on Escape key",
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    dialog = await screen.findByTestId("floating-chat-dialog");
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue("");
    expect(
      within(dialog).queryByTestId("chat-prefill-banner"),
    ).not.toBeInTheDocument();
  });

  it("preserves contextual prefill when switching specialist desk pills on the same ticker", async () => {
    const supplyCard = makeCard({
      id: 101,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
    });
    const riskCard = makeCard({
      id: 104,
      ticker: "NVDA",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 3,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 4, name: "Risk Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(supplyCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [supplyCard, riskCard],
      total: 2,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    act(() => {
      openEvidenceChat({
        ticker: "NVDA",
        prompt: "Challenge the downside invalidation price for NVDA",
      });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    const riskDeskBtn = await within(dialog).findByRole("button", {
      name: /Risk/i,
    });
    fireEvent.click(riskDeskBtn);

    expect(
      await within(dialog).findByText("Risk · NVDA · BEARISH 3/5"),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue(
      "Challenge the downside invalidation price for NVDA",
    );
    expect(
      within(dialog).getByTestId("chat-prefill-banner"),
    ).toBeInTheDocument();
  });
});

// ── 4. Static Craft, Accessibility & Mobile/Theme Guardrails (2 tests) ───────

describe("Static craft & mobile/theme guardrails for prompt handoff", () => {
  it("contains zero forbidden glass/blur tokens across all 3 touched source files, zero setState in useEffect in SignalEvidenceChat, and zero nested interactive elements", () => {
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");

    const files = [
      path.resolve(__dirname, "../lib/chat-events.ts"),
      path.resolve(__dirname, "../components/FloatingEvidenceChat.tsx"),
      path.resolve(__dirname, "../components/SignalEvidenceChat.tsx"),
    ];

    for (const filePath of files) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(forbiddenGlass);
      expect(raw).not.toContain(forbiddenBlur);
    }

    const signalChatSource = stripTsComments(
      fs.readFileSync(files[2], "utf8"),
    );
    // Ensure SignalEvidenceChat has no setState calls inside any useEffect body
    const effectMatches = signalChatSource.matchAll(
      /useEffect\s*\(\s*\(\)\s*=>\s*\{([\s\S]*?)\}\s*,\s*\[[^\]]*\]\s*\)/g,
    );
    for (const match of effectMatches) {
      expect(match[1]).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    // Verify rendered banner contains zero nested interactive elements
    renderWithProviders(
      <SignalEvidenceChat
        cardId={101}
        ticker="NVDA"
        prefillPrompt={{ id: 1, text: "Verify desk prompt" }}
      />,
    );
    const banner = screen.getByTestId("chat-prefill-banner");
    const nestedInteractive = banner.querySelector(
      "button button, button a, a button, a a",
    );
    expect(nestedInteractive).toBeNull();
  });

  it("renders chat-prefill-banner with mobile-safe wrapping, print-hide classes, and solid Light/Dark brushed-gold contrast", () => {
    renderWithProviders(
      <SignalEvidenceChat
        cardId={101}
        ticker="NVDA"
        prefillPrompt={{
          id: 1,
          text: "Long contextual prompt for mobile 390px viewport wrapping verification",
        }}
      />,
    );

    const banner = screen.getByTestId("chat-prefill-banner");
    expect(banner.className).toContain("al-print-hide");
    expect(banner.className).toContain("print:hidden");
    expect(banner.className).toContain("min-w-0");
    expect(banner.className).toContain("max-w-full");
    expect(banner.className).toContain("flex-wrap");
    expect(banner.className).toContain("border-[var(--al-gold)]");
    expect(banner.className).toContain("bg-[#fef9eb]");
    expect(banner.className).toContain("text-[#7c5a00]");
    expect(banner.className).toContain("dark:bg-[#241d0c]");
    expect(banner.className).toContain("dark:text-[#f5d57a]");

    const clearBtn = within(banner).getByTestId("chat-prefill-clear-btn");
    expect(clearBtn).toHaveAttribute("type", "button");
    expect(clearBtn.className).toContain("bg-white");
    expect(clearBtn.className).toContain("dark:bg-[#161e2e]");
    expect(clearBtn.className).toContain("shrink-0");
  });
});
