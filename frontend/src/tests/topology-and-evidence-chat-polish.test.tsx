/**
 * Cycle 204 — Track 204C (`248th` Vitest Suite, 20 focused tests):
 * `PipelineTopology` & `FloatingEvidenceChat` Concise Copy Diet + Engine-Offline Recovery:
 * - `PipelineTopology`: crisp 4–8 word stage descriptions, high-contrast brushed-gold
 *   Light/Dark active cards & summary status pill, solid completed/failed/pending surfaces,
 *   duration badges, and mobile `390×844` wrap safety
 * - `FloatingEvidenceChat`: launcher & drawer `al-print-hide print:hidden`, solid opaque
 *   Light/Dark surfaces, concise missing-card notice, quiet non-nested `Settings` engine-offline
 *   recovery link (`href="/settings"`), contextual `openEvidenceChat` handoff preservation,
 *   active specialist/quick-jump brushed-gold contrast, and mobile `390×844` width safety
 * - Cross-component guards: zero `.al-glass` / `backdrop-blur`, zero nested interactive
 *   controls, zero duplicate `✓`, zero direct `setState` in `useEffect`, and zero private paths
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
  PipelineTopology,
  summarizePipelineTopology,
  type TopologyNodeState,
} from "@/components/PipelineTopology";
import { FloatingEvidenceChat } from "@/components/FloatingEvidenceChat";
import * as api from "@/lib/api";
import { openEvidenceChat } from "@/lib/chat-events";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { PIPELINE_STAGES, formatDuration } from "@/lib/pipeline-progress";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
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

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
}));

const GOLD_ACTIVE_PILL_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const COMPONENT_FILES = [
  "../components/PipelineTopology.tsx",
  "../components/FloatingEvidenceChat.tsx",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");

function countWords(text: string | null | undefined): number {
  const cleaned = (text ?? "").replace(/[—–·→↗]/g, " ").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractTopLevelUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\buseEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let topLevel = "";

    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
      } else if (depth === 1) {
        topLevel += ch;
      }
      idx += 1;
    }
    bodies.push(topLevel);
  }
  return bodies;
}

function assertZeroGlassOrBlurInDom(container: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
  const nodes = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(glassRe);
    expect(cls).not.toMatch(blurRe);
  }
}

function assertZeroNestedInteractives(container: HTMLElement): void {
  expect(
    container.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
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
    one_line: "CoWoS demand checks remain tight through Q4.",
    key_catalyst: "Blackwell rack deliveries accelerating",
    key_risk: "Export licensing constraints",
    confidence: 0.86,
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

function allCompletedStates(): TopologyNodeState[] {
  return PIPELINE_STAGES.map((stage) => ({
    node: stage.id,
    status: "completed",
  }));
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

// ── 1. PipelineTopology Concise Copy Diet & Editorial Surface Polish (7 tests) ─

describe("PipelineTopology concise copy diet, brushed-gold contrast & mobile wrap", () => {
  it("1. keeps every stage description within a crisp 4–8 word budget and omits verbose outputs in compact mode", () => {
    const { rerender } = render(<PipelineTopology states={[]} />);

    for (const stage of PIPELINE_STAGES) {
      const desc = screen.getByTestId(`topology-stage-desc-${stage.id}`);
      const descWords = countWords(desc.textContent);
      expect(descWords, `Stage ${stage.id} description should be 4–8 words`).toBeGreaterThanOrEqual(4);
      expect(descWords, `Stage ${stage.id} description should be 4–8 words`).toBeLessThanOrEqual(8);
      expect(desc.textContent).not.toContain(". ");

      const output = screen.getByTestId(`topology-stage-output-${stage.id}`);
      const outWords = countWords(output.textContent);
      expect(outWords).toBeGreaterThanOrEqual(2);
      expect(outWords).toBeLessThanOrEqual(5);
    }

    rerender(<PipelineTopology states={[]} compact />);
    for (const stage of PIPELINE_STAGES) {
      expect(screen.getByTestId(`topology-stage-desc-${stage.id}`)).toBeInTheDocument();
      expect(screen.queryByTestId(`topology-stage-output-${stage.id}`)).toBeNull();
    }
  });

  it("2. upgrades both the active/running stage card and top summary status pill to solid Light/Dark brushed-gold contrast", () => {
    render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
          { node: "analyze", status: "running" },
        ]}
      />,
    );

    const runningCard = screen.getByTestId("topology-stage-analyze");
    const statusPill = screen.getByTestId("pipeline-topology-summary-status");

    expect(runningCard).toHaveAttribute("data-status", "running");
    expect(statusPill).toHaveAttribute("data-status", "running");
    expect(statusPill).toHaveTextContent("Running: Analyst reasoning");

    for (const el of [runningCard, statusPill]) {
      for (const token of GOLD_ACTIVE_PILL_CLASSES) {
        expect(el.className).toContain(token);
      }
      expect(el.className).not.toContain("bg-blue");
      expect(el.className).not.toContain("text-blue");
    }

    const spinner = runningCard.querySelector("svg");
    expect(spinner).not.toBeNull();
    const spinnerCls = spinner?.getAttribute("class") ?? "";
    expect(spinnerCls).toContain("text-[#7c5a00]");
    expect(spinnerCls).toContain("dark:text-[#f5d57a]");
  });

  it("3. applies high-contrast solid Light/Dark emerald and rose styling on completed and failed cards & summary status pills", () => {
    const { rerender } = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "validate", status: "failed" },
        ]}
      />,
    );

    const failedCard = screen.getByTestId("topology-stage-validate");
    const failedSummaryPill = screen.getByTestId("pipeline-topology-summary-status");
    expect(failedSummaryPill).toHaveAttribute("data-status", "failed");
    expect(failedSummaryPill).toHaveTextContent("Failed: Claim validation");

    for (const el of [failedCard, failedSummaryPill]) {
      expect(el.className).toContain("border-rose-500/45");
      expect(el.className).toContain("bg-rose-50");
      expect(el.className).toContain("text-rose-800");
      expect(el.className).toContain("dark:bg-[#2c1419]");
      expect(el.className).toContain("dark:text-rose-200");
    }

    rerender(<PipelineTopology states={allCompletedStates()} />);

    const completedCard = screen.getByTestId("topology-stage-save");
    const completedSummaryPill = screen.getByTestId("pipeline-topology-summary-status");
    expect(completedSummaryPill).toHaveAttribute("data-status", "completed");
    expect(completedSummaryPill).toHaveTextContent("Pipeline complete");

    for (const el of [completedCard, completedSummaryPill]) {
      expect(el.className).toContain("border-emerald-500/45");
      expect(el.className).toContain("bg-emerald-50");
      expect(el.className).toContain("text-emerald-800");
      expect(el.className).toContain("dark:bg-[#0f2922]");
      expect(el.className).toContain("dark:text-emerald-200");
    }
  });

  it("4. renders solid opaque root & pending surfaces and deduplicates stage summary accurately", () => {
    render(<PipelineTopology states={[]} />);

    const root = screen.getByTestId("pipeline-topology");
    expect(root.className).toContain("bg-white");
    expect(root.className).toContain("dark:bg-[#161e2e]");

    const pendingCard = screen.getByTestId("topology-stage-fetch");
    const pendingPill = screen.getByTestId("pipeline-topology-summary-status");
    expect(pendingPill).toHaveAttribute("data-status", "pending");
    expect(pendingPill).toHaveTextContent("Awaiting start");
    for (const el of [pendingCard, pendingPill]) {
      expect(el.className).toContain("bg-slate-50");
      expect(el.className).toContain("dark:bg-[#0f172a]");
    }

    expect(
      summarizePipelineTopology([
        { node: "fetch", status: "running" },
        { node: "fetch", status: "completed" },
        { node: "summarize", status: "running" },
        { node: "nonexistent", status: "completed" },
      ]),
    ).toEqual({
      totalStages: 7,
      completedCount: 1,
      runningCount: 1,
      failedCount: 0,
      runningStageLabel: "Signal extraction",
      failedStageLabel: null,
      pct: 20,
    });
  });

  it("5. renders tabular-nums duration badges cleanly while filtering invalid numbers and emitting zero duplicate checkmarks", () => {
    const { container } = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
          { node: "analyze", status: "running" },
        ]}
        durationsByNode={{
          fetch: 16,
          summarize: 90,
          analyze: 0,
          reflect: -4,
          validate: Number.NaN,
        }}
      />,
    );

    const fetchDur = screen.getByTestId("topology-stage-duration-fetch");
    const sumDur = screen.getByTestId("topology-stage-duration-summarize");
    expect(fetchDur).toHaveTextContent(formatDuration(16));
    expect(sumDur).toHaveTextContent(formatDuration(90));
    expect(fetchDur.className).toContain("tabular-nums");
    expect(fetchDur.className).toContain("max-w-full");
    expect(screen.queryByTestId("topology-stage-duration-analyze")).toBeNull();
    expect(screen.queryByTestId("topology-stage-duration-reflect")).toBeNull();
    expect(screen.queryByTestId("topology-stage-duration-validate")).toBeNull();
    expect(container.textContent).not.toContain("✓");
  });

  it("6. enforces mobile 390×844 wrap safety (min-w-0, max-w-full, flex-wrap, break-words) across PipelineTopology", () => {
    render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "analyze", status: "running" },
        ]}
        durationsByNode={{ fetch: 24 }}
      />,
    );

    const root = screen.getByTestId("pipeline-topology");
    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");

    const summary = screen.getByTestId("pipeline-topology-summary");
    expect(summary.className).toContain("min-w-0");
    expect(summary.className).toContain("max-w-full");

    const statusPill = screen.getByTestId("pipeline-topology-summary-status");
    expect(statusPill.className).toContain("min-w-0");
    expect(statusPill.className).toContain("max-w-full");
    expect(statusPill.parentElement?.className).toContain("flex-wrap");

    const list = root.querySelector("ol");
    expect(list?.className).toContain("min-w-0");
    expect(list?.className).toContain("max-w-full");

    for (const stage of PIPELINE_STAGES) {
      const card = screen.getByTestId(`topology-stage-${stage.id}`);
      const desc = screen.getByTestId(`topology-stage-desc-${stage.id}`);
      const output = screen.getByTestId(`topology-stage-output-${stage.id}`);
      expect(card.className).toContain("min-w-0");
      expect(card.className).toContain("max-w-full");
      expect(desc.className).toContain("break-words");
      expect(output.className).toContain("break-words");
    }
  });

  it("7. enforces zero nested interactives, zero .al-glass/backdrop-blur, and zero useEffect in PipelineTopology", () => {
    const { container } = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
          { node: "reflect", status: "failed" },
        ]}
      />,
    );

    assertZeroGlassOrBlurInDom(container);
    assertZeroNestedInteractives(container);

    const source = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../components/PipelineTopology.tsx"),
        "utf8",
      ),
    );
    expect(source).not.toMatch(/\buseEffect\s*\(/);
  });
});

// ── 2. FloatingEvidenceChat Concise Copy, Handoff & Settings Recovery (9 tests)

describe("FloatingEvidenceChat concise copy, handoff, print-hide & Settings recovery", () => {
  it("8. hides launcher and drawer in print (al-print-hide print:hidden) and toggles open/close cleanly on button and Escape", async () => {
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    const launcher = screen.getByTestId("floating-chat-launcher");
    expect(launcher.className).toContain("al-print-hide");
    expect(launcher.className).toContain("print:hidden");

    fireEvent.click(launcher);
    const dialog = await screen.findByTestId("floating-chat-dialog");
    expect(dialog.className).toContain("al-print-hide");
    expect(dialog.className).toContain("print:hidden");
    expect(dialog.className).toContain("bg-white");
    expect(dialog.className).toContain("dark:bg-[#161e2e]");

    // Close via Escape
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();

    // Re-open and close via X button
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const reopened = await screen.findByTestId("floating-chat-dialog");
    fireEvent.click(
      within(reopened).getByRole("button", { name: "Close evidence chat" }),
    );
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();
  });

  it("9. keeps drawer mobile-safe at 390×844 across default, expanded, and minimized states", async () => {
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    const body = within(dialog).getByTestId("floating-chat-body");

    // Mobile 390px horizontal overflow guard + viewport-clamped desktop width
    expect(dialog.className).toContain("left-3");
    expect(dialog.className).toContain("right-3");
    expect(dialog.className).toContain("w-auto");
    expect(dialog.className).toContain("min-w-0");
    expect(dialog.className).toContain("max-w-full");
    expect(dialog.className).toContain("sm:max-w-[calc(100vw-2.5rem)]");
    expect(dialog.className).toContain("sm:w-[392px]");
    expect(body.className).toContain("min-w-0");
    expect(body.className).toContain("max-w-full");
    expect(body.className).toContain("overflow-x-hidden");

    // Expand drawer -> still viewport-clamped cleanly
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Expand evidence chat" }),
    );
    expect(dialog.className).toContain("sm:w-[640px]");
    expect(dialog.className).toContain("sm:max-w-[calc(100vw-2.5rem)]");

    // Minimize hides body cleanly
    const minimizeButtons = within(dialog).getAllByRole("button", {
      name: "Minimize evidence chat",
    });
    fireEvent.click(minimizeButtons[minimizeButtons.length - 1]);
    expect(body.className).toContain("hidden");
  });

  it("10. displays concise solid-surface notice when no signal card exists for the target ticker", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockRejectedValue(
      new Error("404 Not Found"),
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    const notice = await within(dialog).findByTestId(
      "floating-chat-no-card-notice",
    );
    expect(notice).toHaveAttribute("role", "status");
    expect(notice).toHaveTextContent("No signal card yet. Run the board first.");
    expect(countWords(notice.textContent)).toBeLessThanOrEqual(8);
    expect(notice.className).toContain("bg-amber-50");
    expect(notice.className).toContain("dark:bg-[#241d0c]");
    expect(notice.className).toContain("min-w-0");
    expect(notice.className).toContain("max-w-full");
    expect(notice.className).toContain("break-words");
  });

  it("11. renders a quiet non-nested Settings recovery link (href='/settings') in the print-hidden footer and closes drawer on click", async () => {
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    const footer = within(dialog).getByTestId("floating-chat-footer");
    expect(footer.className).toContain("al-print-hide");
    expect(footer.className).toContain("print:hidden");
    expect(footer.className).toContain("bg-slate-50");
    expect(footer.className).toContain("dark:bg-[#0f172a]");
    expect(footer.className).toContain("flex-wrap");
    expect(footer).toHaveTextContent("Engine offline or slow?");

    const settingsLink = within(footer).getByTestId(
      "floating-chat-settings-link",
    );
    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings");
    expect(settingsLink.closest("button")).toBeNull();
    expect(settingsLink.querySelector("button, a")).toBeNull();
    expect(settingsLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(settingsLink.className).toContain("hover:bg-[#fef9eb]");
    expect(settingsLink.className).toContain("dark:hover:bg-[#241d0c]");

    fireEvent.click(settingsLink);
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();
  });

  it("12. keeps the 1-click Settings recovery link visible immediately when chat encounters an offline LLM error", async () => {
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });
    vi.mocked(api.askSignalEvidence).mockRejectedValueOnce(
      new Error("LLM engine unreachable: Ollama offline on localhost:11434"),
    );

    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(within(dialog).getByLabelText("Evidence question")).not.toBeDisabled();
    });

    fireEvent.click(
      within(dialog).getByRole("button", { name: "What changed?" }),
    );

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent(/Ollama offline/i);

    const settingsLink = within(dialog).getByTestId(
      "floating-chat-settings-link",
    );
    expect(settingsLink).toBeVisible();
    expect(settingsLink).toHaveAttribute("href", "/settings");
  });

  it("13. preserves contextual openEvidenceChat({ ticker, cardId, prompt }) handoff end-to-end", async () => {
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
      answer: "HK$375 support aligns with buyback cadence.",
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
        prompt: "Audit 0700.HK downside invalidation near HK$375?",
      });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    expect(
      await within(dialog).findByText("Risk · 0700.HK · BEARISH 3/5"),
    ).toBeInTheDocument();
    expect(within(dialog).getByTestId("chat-prefill-banner")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue(
      "Audit 0700.HK downside invalidation near HK$375?",
    );

    fireEvent.click(within(dialog).getByRole("button", { name: /^Ask$/i }));

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        206,
        expect.objectContaining({
          question: "Audit 0700.HK downside invalidation near HK$375?",
        }),
      );
    });
  });

  it("14. styles active specialist desk and active quick-jump ticker pills with solid Light/Dark brushed-gold contrast", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 130,
      currency: "USD",
    });
    togglePinnedTicker("0700.HK");

    const supplyCard = makeCard({
      id: 301,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
    });
    const riskCard = makeCard({
      id: 302,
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

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    const supplyBtn = await within(dialog).findByRole("button", {
      name: /Supply Chain 4\/5/i,
    });
    const riskBtn = within(dialog).getByRole("button", {
      name: /Risk 3\/5/i,
    });
    const nvdaQuickPill = within(dialog).getByTestId("chat-quick-ticker-NVDA");

    expect(supplyBtn).toHaveAttribute("aria-pressed", "true");
    expect(nvdaQuickPill).toHaveAttribute("aria-pressed", "true");

    for (const activePill of [supplyBtn, nvdaQuickPill]) {
      for (const token of GOLD_ACTIVE_PILL_CLASSES) {
        expect(activePill.className).toContain(token);
      }
      expect(activePill.className).not.toContain("bg-[var(--al-gold-container)]/50");
      expect(activePill.className).not.toContain("bg-[var(--al-surface-elevated)]/85");
    }

    // Inactive specialist pill uses crisp solid surface
    expect(riskBtn).toHaveAttribute("aria-pressed", "false");
    expect(riskBtn.className).toContain("bg-white");
    expect(riskBtn.className).toContain("dark:bg-[#161e2e]");
    expect(riskBtn.className).not.toContain("bg-[var(--al-surface-elevated)]/85");
  });

  it("15. enforces mobile 390×844 flex-wrap and overflow guards across personal strip, actions, quick filter, specialist desks, and footer", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 20,
      avgCost: 135,
      currency: "USD",
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("NVDA", "Hold while CoWoS utilization remains above 90%.");
    saveTickerNote("AMD", "MI350 rack ramp tracking.");
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 185,
      stopPrice: 175,
      targetPrice: 225,
    });

    const nvdaCard = makeCard({ id: 401, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · NVDA · BULLISH 4/5");

    const flexWrapContainers = [
      within(dialog).getByTestId("floating-chat-personal-strip"),
      within(dialog).getByTestId("floating-chat-header-actions"),
      within(dialog).getByTestId("floating-chat-quick-filter"),
      within(dialog).getByRole("group", { name: "Switch specialist desk" }),
      within(dialog).getByTestId("floating-chat-footer"),
    ];

    for (const group of flexWrapContainers) {
      expect(group.className).toContain("min-w-0");
      expect(group.className).toContain("max-w-full");
      expect(group.className).toContain("flex-wrap");
    }

    const noteBanner = within(dialog).getByTestId("chat-active-note");
    expect(noteBanner.className).toContain("min-w-0");
    expect(noteBanner.className).toContain("max-w-full");
  });

  it("16. keeps Settings recovery link and Open Desk link intact on /signals/[id] routes", async () => {
    mockedPathname = "/signals/501";
    const routeCard = makeCard({ id: 501, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchSignalCard).mockResolvedValue(routeCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [routeCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    expect(await within(dialog).findByText("Signal #501")).toBeInTheDocument();
    expect(
      within(dialog).getByTestId("floating-chat-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      within(dialog).getByTestId("floating-chat-settings-link"),
    ).toHaveAttribute("href", "/settings");
  });
});

// ── 3. Cross-Component Static Craft, Effect Hygiene & Privacy Guards (4 tests) ─

describe("Cross-component craft, nesting, effect hygiene & privacy guards", () => {
  it("17. enforces zero .al-glass and zero backdrop-blur across source files and rendered DOMs", async () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    for (const relPath of COMPONENT_FILES) {
      const codeOnly = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(codeOnly, `${relPath} must have zero glass class`).not.toMatch(glassRe);
      expect(codeOnly, `${relPath} must have zero blur class`).not.toMatch(blurRe);
    }

    const topologyView = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
        ]}
      />,
    );
    assertZeroGlassOrBlurInDom(topologyView.container);
    topologyView.unmount();

    const nvdaCard = makeCard({ id: 601, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const chatView = renderWithProviders(<FloatingEvidenceChat />);
    assertZeroGlassOrBlurInDom(chatView.container);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    await screen.findByTestId("floating-chat-dialog");
    assertZeroGlassOrBlurInDom(chatView.container);
    chatView.unmount();
  });

  it("18. enforces zero nested interactive controls and zero duplicate literal checkmarks (✓) across DOM and source", async () => {
    for (const relPath of COMPONENT_FILES) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(raw, `${relPath} must contain zero literal checkmarks`).not.toContain("✓");
    }

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 130,
      currency: "USD",
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("NVDA", "Track CoWoS yield updates.");

    const nvdaCard = makeCard({ id: 701, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const chatView = renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · NVDA · BULLISH 4/5");

    assertZeroNestedInteractives(dialog);
    expect(dialog.textContent).not.toContain("✓✓");
    chatView.unmount();
  });

  it("19. enforces zero direct synchronous setState calls inside useEffect across both components", () => {
    for (const relPath of COMPONENT_FILES) {
      const codeOnly = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      const topLevelBodies = extractTopLevelUseEffectBodies(codeOnly);
      for (const body of topLevelBodies) {
        expect(
          body,
          `${relPath} must not call synchronous setState directly inside useEffect`,
        ).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }
  });

  it("20. enforces zero private names, handles, or local filesystem paths across both source files", () => {
    for (const relPath of COMPONENT_FILES) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(raw, `${relPath} must have zero Windows user paths`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${relPath} must have zero macOS user paths`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${relPath} must have zero Linux home paths`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(
        raw.toLowerCase(),
        `${relPath} must have zero private handles`,
      ).not.toContain(FORBIDDEN_HANDLE);
    }
  });
});
