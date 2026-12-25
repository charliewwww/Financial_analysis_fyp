/**
 * Cycle 208 — Track 208A (`257th` Vitest Suite, 20 focused tests):
 * `AnalystDebateStrip`, `HouseVerdictInspectDrawer`, & `SignalQuickInspectDrawer`
 * Solid Opaque Emerald Sweep & Craft Guardrails:
 * - `AnalystDebateStrip` (5 tests): solid opaque Light/Dark emerald Copy Debate
 *   confirmation (`border-emerald-600/35 bg-emerald-50 text-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300`),
 *   brushed-gold Save to Note & active stance/sort pills, HKEX `0700.HK` parity,
 *   mobile `390×844` wrap safety & solid opaque subcards, and `print:hidden` controls.
 * - `HouseVerdictInspectDrawer` (5 tests): solid opaque emerald Copy Audit feedback,
 *   brushed-gold Save to Note & Pin + solid emerald Reviewed HKT toggle, HKEX `0700.HK`
 *   parity, mobile `390×844` wrap safety, and `print:hidden` backdrop/footer hiding.
 * - `SignalQuickInspectDrawer` (5 tests): solid opaque emerald Copy Brief feedback,
 *   brushed-gold Save to Note / Pin / Buy Check + solid emerald Reviewed HKT toggle,
 *   HKEX `0700.HK` parity, mobile `390×844` wrap safety, and `print:hidden` hiding.
 * - Combined Cross-Component DOM & Source Guards (5 tests): zero translucent
 *   `bg-(red|rose|amber|emerald)-500/10`, zero `.al-glass` & zero `backdrop-blur`,
 *   zero nested interactive controls (`a button, button a`), zero `setState` in
 *   `useEffect`, and zero duplicate checkmarks / private paths.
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
  AnalystDebateStrip,
  type AnalystDebateItem,
} from "@/components/AnalystDebateStrip";
import { HouseVerdictInspectDrawer } from "@/components/HouseVerdictInspectDrawer";
import { SignalQuickInspectDrawer } from "@/components/SignalQuickInspectDrawer";
import * as api from "@/lib/api";
import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
} from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import type { ChiefVerdict, SignalCard } from "@/types/api";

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

vi.mock("@/lib/api", () => ({
  fetchChiefVerdict: vi.fn(),
  fetchStoredChiefVerdict: vi.fn(),
  fetchSignalCard: vi.fn(),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
}));

const SOLID_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const DRAWER_SOLID_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const SOLID_REVIEWED_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-700",
  "dark:bg-[#0f2922]",
  "dark:text-emerald-200",
] as const;

const SOLID_GOLD_ACTIVE_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const COMPONENT_PATHS = [
  "../components/AnalystDebateStrip.tsx",
  "../components/HouseVerdictInspectDrawer.tsx",
  "../components/SignalQuickInspectDrawer.tsx",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const FORBIDDEN_TRANSLUCENT_TOKENS = [
  "bg-emerald-500/10",
  "bg-emerald-500/15",
  "bg-amber-500/10",
  "bg-amber-500/15",
  "bg-red-500/10",
  "bg-red-500/15",
  "bg-rose-500/10",
  "bg-rose-500/15",
] as const;

const SPLIT_US_ANALYSTS: AnalystDebateItem[] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "CoWoS-L packaging checks confirm backlog visibility through H2 [SOURCE: Reuters].",
    card_id: 101,
  },
  {
    agent_id: 2,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Breakout holds cleanly above rising 20d SMA on institutional accumulation.",
    card_id: 102,
  },
  {
    agent_id: 3,
    agent_name: "Value Analyst",
    signal: "NEUTRAL",
    conviction: 3,
    one_line: "Forward P/E already embeds near-term rack delivery beat.",
    card_id: 103,
  },
  {
    agent_id: 4,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 2,
    one_line: "Sovereign export licensing delays cap regional mix upside [SOURCE: BIS Filing].",
    card_id: 104,
  },
];

const SPLIT_HK_ANALYSTS: AnalystDebateItem[] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "微信視頻號AI廣告轉化率提升，毛利率穩步擴張。",
    card_id: 701,
  },
  {
    agent_id: 2,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Southbound Stock Connect inflows support higher weekly lows.",
    card_id: 702,
  },
  {
    agent_id: 4,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 3,
    one_line: "Macro gaming spend cadence could moderate Q2 domestic bookings.",
    card_id: 703,
  },
];

function makeVerdict(overrides: Partial<ChiefVerdict> = {}): ChiefVerdict {
  return {
    ticker: "NVDA",
    action: "BUY",
    conviction: 4,
    deciding_reason:
      "Hyperscaler GB200 rack demand and CoWoS-L expansion outweigh near-term export noise [SOURCE: 10-K].",
    summary:
      "Three of four desks align constructively on data-center compute demand with bounded downside risk.",
    agreement: "mixed",
    dissent: "Risk Analyst flags sovereign export licensing timing risk in Q4.",
    risk_assessment:
      "Multi-quarter cloud backlog limits drawdown depth on transient pullbacks.",
    analysts: [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "CoWoS-L packaging ramp accelerates into Q4.",
      },
      {
        agent_id: 4,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 2,
        one_line: "Export licensing review remains an overhang.",
      },
    ],
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Positive 5d earnings revision momentum into rack ramp.",
        window: "5d",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Blackwell deliveries expand gross profit dollars over 1–3m.",
        window: "1–3m",
      },
    },
    generated_at: "2026-12-25T09:00:00Z",
    ...overrides,
  };
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 501,
    ticker: "NVDA",
    run_id: "run-208a-501",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler rack orders expand CoWoS utilization into 2H.",
    key_catalyst: "Advanced packaging capacity ramp exceeds Q3 guidance.",
    key_risk: "Export licensing delays slow regional data-center shipments.",
    confidence: 0.89,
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
        quote: "Data center compute revenue grew 94% year-over-year.",
      },
    ],
    numerical_claims: [],
    sector_context: "AI & Semiconductors",
    price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "NVDA",
        sma_20: 188.0,
        support_level: 182.0,
        resistance_level: 224.0,
      },
    ],
    horizons: {
      short: {
        stance: "BULLISH",
        conviction: 4,
        why: "Channel orders accelerate ahead of earnings.",
        window: "5d",
      },
    },
    analysis_text:
      "## THESIS\nHyperscaler rack orders expand CoWoS utilization into 2H.",
    created_at: "2026-12-25T09:00:00Z",
    status: "active",
    ...overrides,
  };
}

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

function expectTokens(el: HTMLElement, tokens: readonly string[]): void {
  for (const token of tokens) {
    expect(el.className).toContain(token);
  }
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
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
  window.sessionStorage.clear();
  clearTickerNotes();
  clearPinnedTickers();
  clearPortfolioState();
  document.body.style.overflow = "";
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  clearTickerNotes();
  clearPinnedTickers();
  clearPortfolioState();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ── 1. AnalystDebateStrip Solid Opaque Sweep & Craft (5 tests) ───────────────

describe("AnalystDebateStrip solid opaque emerald & brushed-gold sweep", () => {
  it("1. flips Copy Debate button to solid opaque Light & Dark emerald confirmation (zero bg-emerald-500/10), plays tick, and resets after 1800ms", async () => {
    vi.useFakeTimers();
    try {
      const copySpy = vi
        .spyOn(tearSheet, "copyTextToClipboard")
        .mockResolvedValue(true);
      const soundSpy = vi
        .spyOn(deskAudio, "playDeskSound")
        .mockReturnValue(true);

      render(
        <AnalystDebateStrip
          ticker="NVDA"
          agreement="split"
          dissent="Export controls vs CoWoS backlog."
          analysts={SPLIT_US_ANALYSTS}
        />,
      );

      const copyBtn = screen.getByTestId("debate-copy-brief-btn");
      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn).toHaveTextContent("Copy Debate");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn).toHaveTextContent("Copied");
      expectTokens(copyBtn, SOLID_EMERALD_TOKENS);
      expect(copyBtn.className).not.toContain("bg-emerald-500/10");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn).toHaveTextContent("Copy Debate");
    } finally {
      vi.useRealTimers();
    }
  });

  it("2. activates brushed-gold Save to Note confirmation, persists to ticker-notes-store, and renders active stance & sort pills with solid brushed-gold contrast", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        dissent="Export controls vs CoWoS backlog."
        analysts={SPLIT_US_ANALYSTS}
      />,
    );

    // Save to Note -> brushed-gold confirmation & notebook persistence
    const saveBtn = screen.getByTestId("debate-save-note-btn");
    fireEvent.click(saveBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn).toHaveTextContent("Saved");
    expectTokens(saveBtn, SOLID_GOLD_ACTIVE_TOKENS);
    const savedNote = getTickerNote("NVDA");
    expect(savedNote).not.toBeNull();
    expect(savedNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    // Active stance filter pills use solid Light & Dark brushed-gold contrast
    const filterGroup = screen.getByRole("group", {
      name: /filter specialists by stance/i,
    });
    const allPill = within(filterGroup).getByRole("button", { name: /All \(4\)/i });
    const bullPill = within(filterGroup).getByRole("button", { name: /Bullish \(2\)/i });
    expectTokens(allPill, SOLID_GOLD_ACTIVE_TOKENS);

    fireEvent.click(bullPill);
    expectTokens(bullPill, SOLID_GOLD_ACTIVE_TOKENS);
    expect(allPill.className).not.toContain("bg-[#fef9eb]");

    // Active sort pills use solid Light & Dark brushed-gold contrast
    const defaultSort = screen.getByTestId("debate-sort-default");
    const dissentSort = screen.getByTestId("debate-sort-dissent");
    expectTokens(defaultSort, SOLID_GOLD_ACTIVE_TOKENS);
    fireEvent.click(dissentSort);
    expectTokens(dissentSort, SOLID_GOLD_ACTIVE_TOKENS);
    expect(defaultSort.className).not.toContain("bg-[#fef9eb]");
  });

  it("3. supports HKEX 0700.HK bilingual debate parity across Copy Debate Markdown, Save to Note, and Dissent First sort", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <AnalystDebateStrip
        ticker="0700.HK"
        agreement="split"
        dissent="Domestic gaming cadence vs Video Accounts AI ad margin expansion."
        analysts={SPLIT_HK_ANALYSTS}
      />,
    );

    const section = screen.getByTestId("analyst-debate-strip");
    expect(section).toHaveTextContent("0700.HK");
    expect(section).toHaveTextContent("微信視頻號AI廣告轉化率提升，毛利率穩步擴張。");

    const copyBtn = screen.getByTestId("debate-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expectTokens(copyBtn, SOLID_EMERALD_TOKENS);
    expect(copySpy.mock.calls[0]?.[0]).toContain("# 0700.HK — Specialist Debate Matrix");

    const saveBtn = screen.getByTestId("debate-save-note-btn");
    fireEvent.click(saveBtn);
    expectTokens(saveBtn, SOLID_GOLD_ACTIVE_TOKENS);
    const hkNote = getTickerNote("0700.HK");
    expect(hkNote?.ticker).toBe("0700.HK");
    expect(hkNote?.note).toContain("[3-Desk Debate");

    fireEvent.click(screen.getByTestId("debate-sort-dissent"));
    const cards = screen.getAllByTestId("debate-analyst-card");
    expect(cards[0]).toHaveAttribute("data-dissent", "true");
    expect(cards[0]).toHaveTextContent("Risk");
  });

  it("4. enforces mobile 390x844 wrap classes (min-w-0 max-w-full flex-wrap) and solid opaque surfaces on clash & vote-split panels", () => {
    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        dissent="Export controls vs CoWoS backlog."
        analysts={SPLIT_US_ANALYSTS}
      />,
    );

    const section = screen.getByTestId("analyst-debate-strip");
    expect(section.className).toContain("min-w-0");
    expect(section.className).toContain("max-w-full");

    const filterGroup = screen.getByRole("group", {
      name: /filter specialists by stance/i,
    });
    const sortGroup = screen.getByTestId("debate-sort-group");
    for (const group of [filterGroup, sortGroup]) {
      expect(group.className).toContain("min-w-0");
      expect(group.className).toContain("max-w-full");
      expect(group.className).toContain("flex-wrap");
    }

    for (const pill of [
      screen.getByTestId("debate-copy-brief-btn"),
      screen.getByTestId("debate-save-note-btn"),
      screen.getByTestId("debate-sort-default"),
      ...within(filterGroup).getAllByRole("button"),
    ]) {
      expect(pill.className).toContain("min-w-0");
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("whitespace-nowrap");
    }

    const clash = screen.getByTestId("bull-bear-clash");
    expect(clash.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(clash.className).not.toContain("/85");
  });

  it("5. hides interactive header actions, stance filter group, sort group, and Interrogate in Chat with print:hidden", () => {
    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        dissent="Export controls vs CoWoS backlog."
        analysts={SPLIT_US_ANALYSTS}
      />,
    );

    const copyBtn = screen.getByTestId("debate-copy-brief-btn");
    expect(copyBtn.parentElement?.className).toContain("print:hidden");

    const filterGroup = screen.getByRole("group", {
      name: /filter specialists by stance/i,
    });
    expect(filterGroup.className).toContain("print:hidden");

    const sortGroup = screen.getByTestId("debate-sort-group");
    expect(sortGroup.className).toContain("print:hidden");

    const chatBtn = screen.getByRole("button", { name: /Interrogate in Chat/i });
    expect(chatBtn.className).toContain("print:hidden");
  });
});

// ── 2. HouseVerdictInspectDrawer Solid Opaque Sweep & Craft (5 tests) ────────

describe("HouseVerdictInspectDrawer solid opaque emerald & brushed-gold sweep", () => {
  it("6. flips Copy Audit button to solid opaque Light & Dark emerald confirmation (zero bg-emerald-500/10), plays tick, and resets after 1800ms", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 4.3,
          benchmarkTicker: "SPY",
          excessPct: 2.15,
        }}
      />,
    );

    const copyBtn = await screen.findByTestId("house-verdict-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copySpy.mock.calls[0]?.[0]).toContain("# NVDA — House Verdict Audit");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn).toHaveTextContent("Copied");
      expectTokens(copyBtn, DRAWER_SOLID_EMERALD_TOKENS);
      expect(copyBtn.className).not.toContain("bg-emerald-500/10");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn).toHaveTextContent("Copy Audit");
    } finally {
      vi.useRealTimers();
    }
  });

  it("7. persists Save to Note and Pin toggles with solid brushed-gold active tokens and toggles Mark Reviewed with solid opaque emerald HKT sync", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={vi.fn()} />,
    );

    const saveBtn = await screen.findByTestId("house-verdict-save-note-btn");
    const pinBtn = screen.getByTestId("house-verdict-pin-btn");
    const reviewedBtn = screen.getByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(saveBtn).toBeEnabled());

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expectTokens(saveBtn, SOLID_GOLD_ACTIVE_TOKENS);
    expect(getTickerNote("NVDA")?.note).toContain("[House Call · BUY · 4/5]");

    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(isTickerPinned("NVDA")).toBe(true);
    expectTokens(pinBtn, SOLID_GOLD_ACTIVE_TOKENS);

    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewedBtn).toHaveTextContent("Reviewed");
    expectTokens(reviewedBtn, SOLID_REVIEWED_EMERALD_TOKENS);
    expect(reviewedBtn.className).not.toContain("bg-emerald-500/10");
    expect(readStoredReviewed()).toEqual(["NVDA"]);
    expect(soundSpy).toHaveBeenCalledWith("complete");
  });

  it("8. maintains HKEX 0700.HK parity (Tencent 騰訊 header, Copy Audit, Save to Note, canonical 0700.HK Reviewed sync, and Decision Desk link)", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({
        ticker: "0700.HK",
        deciding_reason:
          "WeChat mini-games and AI ad ranking lift gross margin [SOURCE: HKEX].",
      }),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="0700.HK"
        verdictId={88}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 5.2,
          benchmarkTicker: "^HSI",
          excessPct: 2.9,
        }}
      />,
    );

    const dialog = await screen.findByTestId("house-verdict-inspect-drawer");
    const copyBtn = within(dialog).getByTestId("house-verdict-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());

    expect(within(dialog).getByText("0700.HK")).toBeInTheDocument();
    expect(within(dialog).getByText("Tencent 騰訊")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expectTokens(copyBtn, DRAWER_SOLID_EMERALD_TOKENS);
    expect(copySpy.mock.calls[0]?.[0]).toContain("Outcome: HIT +5.20%");

    fireEvent.click(within(dialog).getByTestId("house-verdict-reviewed-btn"));
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
    expectTokens(
      within(dialog).getByTestId("house-verdict-reviewed-btn"),
      SOLID_REVIEWED_EMERALD_TOKENS,
    );

    const saveBtn = within(dialog).getByTestId("house-verdict-save-note-btn");
    fireEvent.click(saveBtn);
    expectTokens(saveBtn, SOLID_GOLD_ACTIVE_TOKENS);
    expect(getTickerNote("0700.HK")?.note).toContain("WeChat mini-games");
    expect(
      within(dialog).getByRole("link", { name: /Open Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("9. enforces mobile 390x844 wrap safety (min-w-0 max-w-full flex-wrap) across sticky footer and solid opaque vote/horizon cards", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByTestId("house-verdict-inspect-drawer");
    await within(dialog).findByTestId("house-verdict-action-pill");

    const footer = within(dialog).getByTestId("house-verdict-footer");
    expect(footer.className).toContain("min-w-0");
    expect(footer.className).toContain("max-w-full");
    expect(footer.className).toContain("flex-wrap");

    for (const testId of [
      "house-verdict-copy-btn",
      "house-verdict-save-note-btn",
      "house-verdict-reviewed-btn",
      "house-verdict-pin-btn",
    ]) {
      const btn = within(footer).getByTestId(testId);
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
    }

    const snapshot = within(dialog).getByTestId("house-verdict-analyst-snapshot");
    expect(snapshot.innerHTML).not.toContain("/85");
    const horizons = within(dialog).getByTestId("house-verdict-horizons");
    expect(horizons.innerHTML).not.toContain("/80");
  });

  it("10. marks house-verdict backdrop and sticky action footer with print:hidden for clean institutional tear-sheet printing", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={vi.fn()} />,
    );

    const backdrop = await screen.findByTestId("house-verdict-backdrop");
    const footer = screen.getByTestId("house-verdict-footer");
    expect(backdrop.className).toContain("print:hidden");
    expect(footer.className).toContain("print:hidden");
  });
});

// ── 3. SignalQuickInspectDrawer Solid Opaque Sweep & Craft (5 tests) ─────────

describe("SignalQuickInspectDrawer solid opaque emerald & brushed-gold sweep", () => {
  it("11. flips Copy Brief button to solid opaque Light & Dark emerald confirmation (zero bg-emerald-500/10), plays tick, and resets after 1800ms", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />,
    );

    const copyBtn = await screen.findByTestId("signal-inspect-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copySpy.mock.calls[0]?.[0]).toContain("NVDA");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn).toHaveTextContent("Copied");
      expectTokens(copyBtn, DRAWER_SOLID_EMERALD_TOKENS);
      expect(copyBtn.className).not.toContain("bg-emerald-500/10");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn).toHaveTextContent("Copy Brief");
    } finally {
      vi.useRealTimers();
    }
  });

  it("12. activates solid brushed-gold surfaces on Save to Note, Pin, and Buy Check alongside solid opaque emerald Reviewed toggle", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />,
    );

    const saveBtn = await screen.findByTestId("signal-inspect-save-note-btn");
    const pinBtn = screen.getByTestId("signal-inspect-pin-btn");
    const reviewedBtn = screen.getByTestId("signal-inspect-reviewed-btn");
    await waitFor(() => expect(saveBtn).toBeEnabled());

    const buyCheckBtn = screen.getByTestId("signal-inspect-buy-check-btn");
    expectTokens(buyCheckBtn, SOLID_GOLD_ACTIVE_TOKENS);

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expectTokens(saveBtn, SOLID_GOLD_ACTIVE_TOKENS);
    expect(getTickerNote("NVDA")?.note).toContain("Hyperscaler rack orders");

    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(isTickerPinned("NVDA")).toBe(true);
    expectTokens(pinBtn, SOLID_GOLD_ACTIVE_TOKENS);

    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewedBtn).toHaveTextContent("Reviewed");
    expectTokens(reviewedBtn, SOLID_REVIEWED_EMERALD_TOKENS);
    expect(reviewedBtn.className).not.toContain("bg-emerald-500/10");
    expect(readStoredReviewed()).toEqual(["NVDA"]);
  });

  it("13. maintains HKEX 0700.HK parity (Copy Brief, Save to Note, canonical Reviewed toggle from 700.HK alias, and Open Desk href)", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 700,
        ticker: "700.HK",
        one_line: "WeChat Video Accounts monetization lifts HKEX margin profile.",
        analysis_text:
          "## THESIS\nWeChat Video Accounts monetization lifts HKEX margin profile.",
        price_snapshot: [{ ticker: "0700.HK", price: 518.0, currency: "HKD" }],
      }),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={700} onClose={vi.fn()} />,
    );

    const copyBtn = await screen.findByTestId("signal-inspect-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expectTokens(copyBtn, DRAWER_SOLID_EMERALD_TOKENS);
    expect(copySpy.mock.calls[0]?.[0]).toContain("700.HK");

    fireEvent.click(screen.getByTestId("signal-inspect-reviewed-btn"));
    expect(readStoredReviewed()).toEqual(["0700.HK"]);

    const saveBtn = screen.getByTestId("signal-inspect-save-note-btn");
    fireEvent.click(saveBtn);
    expectTokens(saveBtn, SOLID_GOLD_ACTIVE_TOKENS);
    expect(getTickerNote("700.HK")?.note).toContain("WeChat Video Accounts");

    expect(screen.getByTestId("signal-inspect-open-desk-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=700.HK",
    );
  });

  it("14. enforces mobile 390x844 wrap safety (min-w-0 max-w-full flex-wrap) across sticky footer pills and solid opaque citation/horizon cards", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    await within(drawer).findByTestId("quick-inspect-evidence-score");

    const footer = within(drawer).getByTestId("signal-quick-inspect-footer");
    expect(footer.className).toContain("min-w-0");
    expect(footer.className).toContain("max-w-full");
    expect(footer.className).toContain("flex-wrap");

    for (const testId of [
      "signal-inspect-copy-btn",
      "signal-inspect-save-note-btn",
      "signal-inspect-reviewed-btn",
      "signal-inspect-pin-btn",
      "signal-inspect-buy-check-btn",
      "signal-inspect-open-desk-link",
    ]) {
      const el = within(footer).getByTestId(testId);
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
      expect(el.className).toContain("shrink-0");
      expect(el.className).toContain("whitespace-nowrap");
    }

    expect(drawer.innerHTML).not.toContain("bg-[var(--al-surface-elevated)]/85");
    expect(drawer.innerHTML).not.toContain("bg-[var(--al-surface-elevated)]/80");
  });

  it("15. marks signal-quick-inspect backdrop and sticky action footer with print:hidden for clean print output", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />,
    );

    const backdrop = await screen.findByTestId("signal-quick-inspect-backdrop");
    const footer = screen.getByTestId("signal-quick-inspect-footer");
    expect(backdrop.className).toContain("print:hidden");
    expect(footer.className).toContain("print:hidden");
  });
});

// ── 4. Combined Cross-Component DOM & Source Guards (5 tests) ────────────────

describe("Combined AnalystDebateStrip + Drawers DOM & source craft guards", () => {
  it("16. enforces ZERO translucent bg-(red|rose|amber|emerald)-500/10 (or /15) across all 3 component sources and rendered DOMs", async () => {
    const genericTranslucentBgRe = /\bbg-(?:red|rose|amber|emerald|green)-\d+\/\d+\b/;

    for (const relPath of COMPONENT_PATHS) {
      const source = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      for (const banned of FORBIDDEN_TRANSLUCENT_TOKENS) {
        expect(source).not.toContain(banned);
      }
      expect(source).not.toMatch(genericTranslucentBgRe);
    }

    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    renderWithProviders(
      <div>
        <AnalystDebateStrip
          ticker="NVDA"
          agreement="split"
          dissent="Export controls vs CoWoS backlog."
          analysts={SPLIT_US_ANALYSTS}
        />
        <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={vi.fn()} />
        <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />
      </div>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("house-verdict-copy-btn")).toBeEnabled();
      expect(screen.getByTestId("signal-inspect-copy-btn")).toBeEnabled();
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("debate-copy-brief-btn"));
      fireEvent.click(screen.getByTestId("house-verdict-copy-btn"));
      fireEvent.click(screen.getByTestId("signal-inspect-copy-btn"));
      fireEvent.click(screen.getByTestId("house-verdict-reviewed-btn"));
      fireEvent.click(screen.getByTestId("signal-inspect-reviewed-btn"));
      await Promise.resolve();
    });

    const fullHtml = document.body.innerHTML;
    for (const banned of FORBIDDEN_TRANSLUCENT_TOKENS) {
      expect(fullHtml).not.toContain(banned);
    }
    expect(fullHtml).not.toMatch(genericTranslucentBgRe);
  });

  it("17. enforces ZERO .al-glass and ZERO backdrop-blur across all 3 component sources and rendered DOMs", async () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    for (const relPath of COMPONENT_PATHS) {
      const source = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(source).not.toMatch(glassRe);
      expect(source).not.toMatch(blurRe);
    }

    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());

    renderWithProviders(
      <div>
        <AnalystDebateStrip
          ticker="NVDA"
          agreement="split"
          analysts={SPLIT_US_ANALYSTS}
        />
        <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={vi.fn()} />
        <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />
      </div>,
    );

    await screen.findByTestId("house-verdict-action-pill");
    await screen.findByTestId("quick-inspect-evidence-score");

    expect(document.body.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
    expect(document.body.innerHTML).not.toMatch(glassRe);
    expect(document.body.innerHTML).not.toMatch(blurRe);
  });

  it("18. enforces ZERO nested interactive controls (a button, button a, a a, button button) across all 3 rendered components", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());

    renderWithProviders(
      <div>
        <AnalystDebateStrip
          ticker="NVDA"
          agreement="split"
          dissent="Export controls vs CoWoS backlog."
          analysts={SPLIT_US_ANALYSTS}
        />
        <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={vi.fn()} />
        <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />
      </div>,
    );

    await screen.findByTestId("house-verdict-action-pill");
    await screen.findByTestId("quick-inspect-evidence-score");

    expect(
      document.body.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });

  it("19. enforces ZERO setState calls inside useEffect blocks across all 3 component source files", () => {
    for (const relPath of COMPONENT_PATHS) {
      const source = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      const effects = extractUseEffectBodies(source);
      expect(effects.length).toBeGreaterThanOrEqual(1);
      for (const body of effects) {
        expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }
  });

  it("20. enforces ZERO duplicate checkmarks (no double glyph or SVG + literal ✓ pairing) and ZERO private paths/handles across all 3 components", async () => {
    const doubleCheck = ["✓", "✓"].join("");

    for (const relPath of COMPONENT_PATHS) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(doubleCheck);
      expect(raw).not.toContain("Reviewed ✓");
      expect(raw).not.toContain("Reviewed ✔");
    }

    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    renderWithProviders(
      <div>
        <AnalystDebateStrip
          ticker="NVDA"
          agreement="split"
          analysts={SPLIT_US_ANALYSTS}
        />
        <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={vi.fn()} />
        <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />
      </div>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("house-verdict-copy-btn")).toBeEnabled();
      expect(screen.getByTestId("signal-inspect-copy-btn")).toBeEnabled();
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("debate-copy-brief-btn"));
      fireEvent.click(screen.getByTestId("debate-save-note-btn"));
      fireEvent.click(screen.getByTestId("house-verdict-copy-btn"));
      fireEvent.click(screen.getByTestId("house-verdict-save-note-btn"));
      fireEvent.click(screen.getByTestId("house-verdict-reviewed-btn"));
      fireEvent.click(screen.getByTestId("signal-inspect-copy-btn"));
      fireEvent.click(screen.getByTestId("signal-inspect-save-note-btn"));
      fireEvent.click(screen.getByTestId("signal-inspect-reviewed-btn"));
      await Promise.resolve();
    });

    const buttons = Array.from(document.body.querySelectorAll("button"));
    expect(buttons.length).toBeGreaterThan(8);
    for (const btn of buttons) {
      const text = btn.textContent ?? "";
      expect(text).not.toContain(doubleCheck);
      if (btn.querySelector("svg") !== null) {
        expect(text).not.toContain("✓");
        expect(text).not.toContain("✔");
      }
    }
  });
});
