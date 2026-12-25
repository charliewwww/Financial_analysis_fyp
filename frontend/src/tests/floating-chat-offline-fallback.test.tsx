/**
 * Dedicated Vitest suite (`266th` suite, 20 focused tests) for Cycle 211 — Track 211B:
 * Fast Offline Chat Fallback & 1-Click Inline `Settings →` Reconnect Link.
 *
 * Covers:
 * - Pure `isOfflineFallbackLimitation(limitation)` helper across offline/unavailable,
 *   Ollama, Settings, API key, provider_offline, normal analytical, and empty inputs (5 tests)
 * - `<FloatingEvidenceChat />` end-to-end offline fallback reply + clean limitation note +
 *   inline `floating-chat-fallback-settings-link` (`href="/settings"`), omission on normal
 *   non-offline limitations, answer preservation on click, and HKEX `0700.HK` parity (7 tests)
 * - Standalone `<SignalEvidenceChat />` parity, multi-turn isolation, 3-item cap & duplicate
 *   limitation key hygiene (3 tests)
 * - Solid opaque Light/Dark amber & gold craft, mobile `390×844` wrapping, zero nested
 *   interactive controls, and static source hygiene guards on both `FloatingEvidenceChat.tsx`
 *   and `SignalEvidenceChat.tsx` (5 tests)
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FloatingEvidenceChat } from "@/components/FloatingEvidenceChat";
import {
  isOfflineFallbackLimitation,
  SignalEvidenceChat,
} from "@/components/SignalEvidenceChat";
import * as api from "@/lib/api";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

let mockedPathname = "/tickers";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    askSignalEvidence: vi.fn(),
    fetchAgents: vi.fn(),
    fetchLatestSignal: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
  };
});

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const SEMANTIC_TRANSLUCENT_RE =
  /bg-(?:red|rose|amber|emerald|green)-500\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE =
  /dark:bg-(?:emerald|rose|red|amber|green)-950\//;

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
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

function setupDefaultCardMocks(card: SignalCard = makeCard()) {
  vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
  vi.mocked(api.fetchLatestSignal).mockResolvedValue(card);
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [card],
    total: 1,
    page: 1,
    page_size: 12,
  });
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\buseEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let body = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      if (depth > 0) body += ch;
      idx += 1;
    }
    bodies.push(body);
  }
  return bodies;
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
});

// ── 1. Pure Helper: isOfflineFallbackLimitation (5 tests) ────────────────────

describe("isOfflineFallbackLimitation pure helper", () => {
  it("1. matches backend fast offline preflight limitation strings", () => {
    expect(
      isOfflineFallbackLimitation(
        "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
      ),
    ).toBe(true);
    expect(
      isOfflineFallbackLimitation(
        "Engine offline — answered from saved card evidence. Check Settings to reconnect.",
      ),
    ).toBe(true);
  });

  it("2. matches runtime LLM evidence chat unavailable and provider offline strings", () => {
    expect(
      isOfflineFallbackLimitation(
        "LLM evidence chat unavailable: Connection refused",
      ),
    ).toBe(true);
    expect(
      isOfflineFallbackLimitation("provider_offline: local LLM unreachable"),
    ).toBe(true);
    expect(
      isOfflineFallbackLimitation(
        "Provider offline — serving deterministic card fields.",
      ),
    ).toBe(true);
  });

  it("3. matches Ollama, API key, api_key, and Settings hints case-insensitively", () => {
    expect(
      isOfflineFallbackLimitation("Start OLLAMA to enable live synthesis."),
    ).toBe(true);
    expect(
      isOfflineFallbackLimitation("Verify your API key before retrying."),
    ).toBe(true);
    expect(
      isOfflineFallbackLimitation("Missing OPENROUTER api_key configuration."),
    ).toBe(true);
    expect(
      isOfflineFallbackLimitation("Open settings to configure a provider."),
    ).toBe(true);
  });

  it("4. returns false for normal non-offline analytical and coverage limitations", () => {
    const nonOfflineCases = [
      "Card lacks 2027 guidance.",
      "This fallback answer uses only structured signal-card fields.",
      "Single-quarter data point.",
      "Intraday Southbound flow lags by 15 minutes.",
      "No forward capex breakdown reported in Q3 filing.",
    ];
    for (const item of nonOfflineCases) {
      expect(isOfflineFallbackLimitation(item)).toBe(false);
    }
  });

  it("5. returns false safely for empty, whitespace, or non-string values", () => {
    expect(isOfflineFallbackLimitation("")).toBe(false);
    expect(isOfflineFallbackLimitation("   \t\n  ")).toBe(false);
    expect(isOfflineFallbackLimitation(null as unknown as string)).toBe(false);
    expect(isOfflineFallbackLimitation(undefined as unknown as string)).toBe(
      false,
    );
  });
});

// ── 2. FloatingEvidenceChat End-to-End Offline Fallback & Settings Link (7 tests)

describe("FloatingEvidenceChat offline fallback & inline Settings link", () => {
  it("6. renders fallback answer, clean offline limitation note, and inline Settings → link on fast offline preflight reply", async () => {
    setupDefaultCardMocks();
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Catalyst: Blackwell rack shipments accelerating.",
      citations: [
        {
          label: "analysis: catalyst",
          source_type: "analysis",
          source: "",
          url: null,
          quote: "Blackwell rack shipments accelerating",
        },
      ],
      limitations: [
        "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
      ],
      grounded: true,
      suggested_questions: ["What changed?"],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "What changed?" }));

    expect(
      await within(dialog).findByText(
        "Catalyst: Blackwell rack shipments accelerating.",
      ),
    ).toBeInTheDocument();

    const limitationsBox = within(dialog).getByTestId(
      "evidence-chat-limitations",
    );
    expect(limitationsBox).toHaveAttribute("data-offline-fallback", "true");
    expect(limitationsBox).toHaveTextContent(
      "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
    );

    const settingsLink = within(limitationsBox).getByTestId(
      "floating-chat-fallback-settings-link",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
  });

  it("7. renders a single inline Settings → link when runtime fallback returns structured-fields note plus LLM unavailable note", async () => {
    setupDefaultCardMocks();
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Risk: Export licensing tightening.",
      citations: [],
      limitations: [
        "This fallback answer uses only structured signal-card fields.",
        "LLM evidence chat unavailable: Connection refused on localhost:11434",
      ],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "What would invalidate this?",
      }),
    );

    const limitationsBox = await within(dialog).findByTestId(
      "evidence-chat-limitations",
    );
    expect(limitationsBox).toHaveTextContent(
      "This fallback answer uses only structured signal-card fields.",
    );
    expect(limitationsBox).toHaveTextContent(
      "LLM evidence chat unavailable: Connection refused on localhost:11434",
    );

    const settingsLinks = within(limitationsBox).getAllByTestId(
      "floating-chat-fallback-settings-link",
    );
    expect(settingsLinks).toHaveLength(1);
    expect(settingsLinks[0]).toHaveAttribute("href", "/settings");
    expect(settingsLinks[0]).toHaveTextContent("Settings →");
  });

  it("8. renders inline Settings → link when limitation signals missing API key / provider auth fallback", async () => {
    setupDefaultCardMocks();
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS checks confirm sustained hyperscaler demand.",
      citations: [],
      limitations: ["Verify your API key in Settings."],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "What changed?" }));

    const settingsLink = await within(dialog).findByTestId(
      "floating-chat-fallback-settings-link",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
  });

  it("9. omits floating-chat-fallback-settings-link for normal non-offline analytical limitations", async () => {
    setupDefaultCardMocks();
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Hyperscaler bookings remain elevated into FY26.",
      citations: [],
      limitations: ["Card lacks 2027 guidance."],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "What changed?" }));

    const limitationsBox = await within(dialog).findByTestId(
      "evidence-chat-limitations",
    );
    expect(limitationsBox).toHaveAttribute("data-offline-fallback", "false");
    expect(limitationsBox).toHaveTextContent("Card lacks 2027 guidance.");
    expect(
      within(limitationsBox).queryByTestId(
        "floating-chat-fallback-settings-link",
      ),
    ).not.toBeInTheDocument();
  });

  it("10. omits the limitations container completely when reply has no limitations", async () => {
    setupDefaultCardMocks();
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS utilization remains above 90%.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "What changed?" }));

    expect(
      await within(dialog).findByText("CoWoS utilization remains above 90%."),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByTestId("evidence-chat-limitations"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByTestId("floating-chat-fallback-settings-link"),
    ).not.toBeInTheDocument();
  });

  it("11. clicking floating-chat-fallback-settings-link keeps the floating drawer and grounded fallback answer open", async () => {
    setupDefaultCardMocks();
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS checks confirm sustained hyperscaler demand.",
      citations: [],
      limitations: [
        "Engine offline — answered from saved card evidence. Check Settings to reconnect.",
      ],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "What changed?" }));

    const settingsLink = await within(dialog).findByTestId(
      "floating-chat-fallback-settings-link",
    );
    fireEvent.click(settingsLink);

    // Drawer and card answer stay mounted so Charlie never loses the evidence answer
    expect(screen.getByTestId("floating-chat-dialog")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "CoWoS checks confirm sustained hyperscaler demand.",
      ),
    ).toBeInTheDocument();
  });

  it("12. supports HKEX 0700.HK offline fallback with HK$ prose and inline Settings → link", async () => {
    window.history.replaceState({}, "", "/tickers?ticker=0700.HK");
    const hkCard = makeCard({
      id: 205,
      ticker: "0700.HK",
      one_line: "Tencent buyback cadence supports HK$375.00 floor.",
      key_catalyst: "Mini-game monetization expanding gross margins",
      key_risk: "Southbound outflow volatility",
    });
    setupDefaultCardMocks(hkCard);
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Tencent buyback cadence supports HK$375.00 floor.",
      citations: [
        {
          label: "analysis: thesis",
          source_type: "analysis",
          source: "",
          url: null,
          quote: "Tencent buyback cadence supports HK$375.00 floor.",
        },
      ],
      limitations: [
        "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
      ],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("0700.HK");
    });

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Key HK$ support & invalidation?",
      }),
    );

    expect(
      await within(dialog).findByText(
        "Tencent buyback cadence supports HK$375.00 floor.",
      ),
    ).toBeInTheDocument();
    const settingsLink = within(dialog).getByTestId(
      "floating-chat-fallback-settings-link",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
  });
});

// ── 3. Standalone SignalEvidenceChat Parity & Multi-Turn Behavior (3 tests) ──

describe("SignalEvidenceChat standalone parity & multi-turn limitation hygiene", () => {
  it("13. renders floating-chat-fallback-settings-link in standalone SignalEvidenceChat on offline fallback and omits on normal limitation", async () => {
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Blackwell rack shipments accelerating.",
      citations: [],
      limitations: [
        "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
      ],
      grounded: true,
      suggested_questions: [],
    });

    const view1 = renderWithProviders(
      <SignalEvidenceChat cardId={101} ticker="NVDA" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const link = await screen.findByTestId(
      "floating-chat-fallback-settings-link",
    );
    expect(link).toHaveAttribute("href", "/settings");
    expect(link).toHaveTextContent("Settings →");
    view1.unmount();

    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Blackwell rack shipments accelerating.",
      citations: [],
      limitations: ["Card lacks 2027 guidance."],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<SignalEvidenceChat cardId={102} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const normalBox = await screen.findByTestId("evidence-chat-limitations");
    expect(normalBox).toHaveTextContent("Card lacks 2027 guidance.");
    expect(
      within(normalBox).queryByTestId("floating-chat-fallback-settings-link"),
    ).not.toBeInTheDocument();
  });

  it("14. isolates offline Settings link per turn in multi-turn conversations", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockResolvedValueOnce({
        answer: "Turn 1 fallback answer from saved thesis.",
        citations: [],
        limitations: [
          "Engine offline — answered from saved card evidence. Check Settings to reconnect.",
        ],
        grounded: true,
        suggested_questions: ["What changed?", "What would invalidate this?"],
      })
      .mockResolvedValueOnce({
        answer: "Turn 2 live synthesized risk answer.",
        citations: [],
        limitations: ["Card lacks 2027 guidance."],
        grounded: true,
        suggested_questions: [],
      });

    renderWithProviders(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    await screen.findByText("Turn 1 fallback answer from saved thesis.");

    fireEvent.click(
      screen.getByRole("button", { name: "What would invalidate this?" }),
    );
    await screen.findByText("Turn 2 live synthesized risk answer.");

    const boxes = screen.getAllByTestId("evidence-chat-limitations");
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toHaveAttribute("data-offline-fallback", "true");
    expect(
      within(boxes[0]).getByTestId("floating-chat-fallback-settings-link"),
    ).toBeInTheDocument();

    expect(boxes[1]).toHaveAttribute("data-offline-fallback", "false");
    expect(
      within(boxes[1]).queryByTestId("floating-chat-fallback-settings-link"),
    ).not.toBeInTheDocument();
  });

  it("15. caps rendered limitations at 3, ignores blank entries, and emits zero React duplicate-key warnings", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Saved card summary.",
      citations: [],
      limitations: [
        "   ",
        "Engine offline — answered from saved card evidence.",
        "Engine offline — answered from saved card evidence.",
        "Check Settings to reconnect.",
        "Fourth overflow limitation should be truncated.",
      ],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const box = await screen.findByTestId("evidence-chat-limitations");
    expect(box).toHaveTextContent("Check Settings to reconnect.");
    expect(box).not.toHaveTextContent(
      "Fourth overflow limitation should be truncated.",
    );
    expect(
      within(box).getAllByTestId("floating-chat-fallback-settings-link"),
    ).toHaveLength(1);
    expect(errorSpy).not.toHaveBeenCalled();
  });
});

// ── 4. Solid Opaque Light/Dark Craft, Mobile 390×844 & Source Hygiene (5 tests)

describe("Offline fallback solid Light/Dark craft, mobile wrapping & source hygiene", () => {
  it("16. enforces solid opaque Light/Dark amber surface on limitations box (zero color-mix, zero /10, zero dark:bg-amber-950/)", async () => {
    setupDefaultCardMocks();
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS checks confirm sustained hyperscaler demand.",
      citations: [],
      limitations: [
        "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
      ],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "What changed?" }));

    const box = await within(dialog).findByTestId("evidence-chat-limitations");
    expect(box.className).toContain("border-amber-500/35");
    expect(box.className).toContain("bg-amber-50");
    expect(box.className).toContain("text-amber-900");
    expect(box.className).toContain("dark:border-amber-500/30");
    expect(box.className).toContain("dark:bg-[#241d0c]");
    expect(box.className).toContain("dark:text-amber-200");
    expect(box.getAttribute("style") ?? "").not.toContain("color-mix");
    expect(box.className).not.toMatch(SEMANTIC_TRANSLUCENT_RE);
    expect(box.className).not.toMatch(DARK_950_TRANSLUCENT_RE);
  });

  it("17. enforces brushed-gold solid Light/Dark pill craft, print:hidden, and zero duplicate checkmarks on Settings → link", async () => {
    setupDefaultCardMocks();
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS checks confirm sustained hyperscaler demand.",
      citations: [],
      limitations: [
        "Engine offline — answered from saved card evidence. Check Settings to reconnect.",
      ],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "What changed?" }));

    const link = await within(dialog).findByTestId(
      "floating-chat-fallback-settings-link",
    );
    expect(link.className).toContain("al-print-hide");
    expect(link.className).toContain("print:hidden");
    expect(link.className).toContain("border-[var(--al-gold)]");
    expect(link.className).toContain("bg-white");
    expect(link.className).toContain("text-[#7c5a00]");
    expect(link.className).toContain("dark:bg-[#161e2e]");
    expect(link.className).toContain("dark:text-[#f5d57a]");
    expect(link.className).toContain("whitespace-nowrap");
    expect(link.className).toContain("shrink-0");
    expect(link.className).not.toContain("al-chip-btn");
    expect(link.textContent).not.toContain("✓");
  });

  it("18. enforces mobile 390×844 wrap classes, zero nested interactives, and zero glass/blur across rendered FloatingEvidenceChat DOM", async () => {
    setupDefaultCardMocks();
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS checks confirm sustained hyperscaler demand.",
      citations: [],
      limitations: [
        "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings at http://127.0.0.1:11434/v1.",
      ],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "What changed?" }));

    const box = await within(dialog).findByTestId("evidence-chat-limitations");
    expect(box.className).toContain("flex");
    expect(box.className).toContain("min-w-0");
    expect(box.className).toContain("max-w-full");
    expect(box.className).toContain("flex-wrap");

    expect(
      dialog.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);

    expect(dialog.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
    const nodes = [dialog, ...Array.from(dialog.querySelectorAll("*"))];
    for (const node of nodes) {
      const cls = node.getAttribute("class") ?? "";
      expect(cls).not.toContain(FORBIDDEN_GLASS);
      expect(cls).not.toContain(FORBIDDEN_BLUR);
      expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_RE);
      expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    }
  });

  it("19. static source hygiene guard on FloatingEvidenceChat.tsx: zero glass, zero blur, zero semantic translucent fills, zero private paths", () => {
    const floatingPath = path.resolve(
      __dirname,
      "../components/FloatingEvidenceChat.tsx",
    );
    const raw = fs.readFileSync(floatingPath, "utf8");
    const code = stripTsxComments(raw);

    expect(code).not.toContain(FORBIDDEN_GLASS);
    expect(code).not.toContain(FORBIDDEN_BLUR);
    expect(code).not.toMatch(SEMANTIC_TRANSLUCENT_RE);
    expect(code).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
    expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
    expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
    expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
  });

  it("20. static source hygiene guard on SignalEvidenceChat.tsx: zero glass, zero blur, zero color-mix, zero semantic translucent fills, zero setState in useEffect", () => {
    const signalChatPath = path.resolve(
      __dirname,
      "../components/SignalEvidenceChat.tsx",
    );
    const raw = fs.readFileSync(signalChatPath, "utf8");
    const code = stripTsxComments(raw);

    expect(code).not.toContain(FORBIDDEN_GLASS);
    expect(code).not.toContain(FORBIDDEN_BLUR);
    expect(code).not.toContain("color-mix");
    expect(code).not.toMatch(SEMANTIC_TRANSLUCENT_RE);
    expect(code).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
    expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
    expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
    expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

    const effectBodies = extractUseEffectBodies(code);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });
});
