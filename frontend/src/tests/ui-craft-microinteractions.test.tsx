/**
 * Unit & component tests for Cycle 71 Track 71B:
 * Phase C Extra-Mile UI/UX Craft #1–#3:
 * 1. Spring-animated tabular number odometer (`AnimatedNumber`)
 * 2. 2px brushed-gold reading progress hairline (`ReadingProgressBar`)
 * 3. Magnetic brushed-gold specular hover (`useMagneticPointerProps` + `.al-magnetic-card` / `.al-celebrate-shimmer`)
 * 4. Next.js 16 route export compliance (`reports/[id]/page.tsx` and `signals/[id]/page.tsx` strictly export `default` ONLY)
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { AppChrome } from "@/components/AppChrome";
import { FactorAngleMatrix } from "@/components/FactorAngleMatrix";
import { FullResearchDossierPanel } from "@/components/FullResearchDossierPanel";
import { OvernightDock } from "@/components/overnight/OvernightDock";
import type { OvernightStatus } from "@/components/overnight/OvernightContext";
import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import { ReadingProgressBar } from "@/components/ReadingProgressBar";
import { RequireAdmin } from "@/components/RequireAdmin";
import { EmptyState, ErrorState } from "@/components/StateMessage";
import * as api from "@/lib/api";
import type { TickerDossier } from "@/lib/api";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { MarketProvider } from "@/lib/market-context";
import { clearPortfolioState, loadSampleHkUsPortfolio } from "@/lib/portfolio-store";
import type { AgentSummary, SignalCard } from "@/types/api";

const IDLE_OVERNIGHT_STATUS: OvernightStatus = {
  running: false,
  mode: null,
  label: null,
  tickers: [],
  currentTicker: null,
  currentIndex: 0,
  cycle: 0,
  completedRuns: 0,
  failedRuns: 0,
  startedAt: null,
  lastError: null,
};

const {
  mockUsePathname,
  mockUseOvernight,
  mockTriggerKeyboardShortcutsModal,
} = vi.hoisted(() => ({
  mockUsePathname: vi.fn<() => string | null>(() => "/portfolio"),
  mockUseOvernight: vi.fn(() => ({
    status: {
      running: false,
      mode: null,
      label: null,
      tickers: [],
      currentTicker: null,
      currentIndex: 0,
      cycle: 0,
      completedRuns: 0,
      failedRuns: 0,
      startedAt: null,
      lastError: null,
    } as OvernightStatus,
    start: vi.fn(),
    stop: vi.fn(),
  })),
  mockTriggerKeyboardShortcutsModal: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "1" }),
  usePathname: () => mockUsePathname(),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/AppNav", () => ({
  AppNav: () => <div data-testid="mock-app-nav" />,
}));
vi.mock("@/components/CommandPalette", () => ({
  CommandPalette: () => <div data-testid="mock-command-palette" />,
}));
vi.mock("@/components/MobileNav", () => ({
  MobileNav: () => <div data-testid="mock-mobile-nav" />,
}));
vi.mock("@/components/MarketToggle", () => ({
  MarketToggle: () => <div data-testid="mock-market-toggle" />,
}));
vi.mock("@/components/FloatingEvidenceChat", () => ({
  FloatingEvidenceChat: () => <div data-testid="mock-floating-chat" />,
}));
vi.mock("@/components/UserMenu", () => ({
  UserMenu: () => <div data-testid="mock-user-menu" />,
}));
vi.mock("@/components/RunProgressDock", () => ({
  RunProgressDock: () => <div data-testid="mock-run-progress-dock" />,
}));
vi.mock("@/components/AuthGate", () => ({
  AuthGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/KeyboardShortcuts", () => ({
  KeyboardShortcuts: () => null,
  triggerKeyboardShortcutsModal: () => mockTriggerKeyboardShortcutsModal(),
}));
vi.mock("@/components/overnight/OvernightContext", () => ({
  useOvernight: () => mockUseOvernight(),
}));

vi.mock("@/lib/api", () => ({
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
  fetchSignals: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchReport: vi.fn(),
  fetchReports: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignalPredictions: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchAccuracyStats: vi.fn(),
  fetchChiefVerdictAccuracy: vi.fn(),
  fetchAblation: vi.fn(),
  resolveOutcomes: vi.fn(),
  fetchAuthConfig: vi.fn(),
  devLoginUrl: () => "/api/auth/dev",
  googleLoginUrl: () => "/api/auth/google",
  fetchMe: vi.fn(),
  fetchWatchlist: vi.fn(),
  updateMe: vi.fn(),
}));

const originalMatchMedia = window.matchMedia;

function mockMatchMedia(matchesByQuery: Record<string, boolean>) {
  const impl = vi.fn((query: string) => ({
    matches: Boolean(matchesByQuery[query]),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: impl,
  });
  return impl;
}

function createManualRafController() {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();

  const requestSpy = vi
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation((cb: FrameRequestCallback) => {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    });

  const cancelSpy = vi
    .spyOn(window, "cancelAnimationFrame")
    .mockImplementation((id: number) => {
      callbacks.delete(id);
    });

  const flushFrame = (timestamp: number) => {
    const entries = Array.from(callbacks.entries());
    callbacks.clear();
    for (const [, cb] of entries) {
      cb(timestamp);
    }
  };

  return {
    requestSpy,
    cancelSpy,
    callbacks,
    flushFrame,
  };
}

function setDocumentScrollMetrics({
  scrollHeight,
  innerHeight,
  scrollY,
}: {
  scrollHeight: number;
  innerHeight: number;
  scrollY: number;
}) {
  Object.defineProperty(document.documentElement, "scrollHeight", {
    configurable: true,
    value: scrollHeight,
  });
  Object.defineProperty(document.body, "scrollHeight", {
    configurable: true,
    value: scrollHeight,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: innerHeight,
  });
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    writable: true,
    value: scrollY,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  mockUsePathname.mockReset();
  mockUsePathname.mockReturnValue("/portfolio");
  mockTriggerKeyboardShortcutsModal.mockReset();
  mockUseOvernight.mockReset();
  mockUseOvernight.mockReturnValue({
    status: { ...IDLE_OVERNIGHT_STATUS },
    start: vi.fn(),
    stop: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
  clearPortfolioState();
});

// ── 1. AnimatedNumber ────────────────────────────────────────────────────────

describe("AnimatedNumber", () => {
  it("renders the exact initial value immediately with tabular-nums and zero rAF calls", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    const raf = createManualRafController();

    render(
      <AnimatedNumber
        value={1250}
        format={(v) => `$${Math.round(v).toLocaleString("en-US")}`}
        testId="odometer"
      />,
    );

    const el = screen.getByTestId("odometer");
    expect(el).toHaveTextContent("$1,250");
    expect(el).toHaveClass("tabular-nums");
    expect(raf.requestSpy).not.toHaveBeenCalled();
  });

  it("smoothly tweens from previous value to new target using cubic-out easing via rAF", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    const raf = createManualRafController();

    const format = (v: number) => `${v.toFixed(1)}`;
    const { rerender } = render(
      <AnimatedNumber
        value={100}
        format={format}
        durationMs={200}
        testId="odometer"
      />,
    );

    expect(screen.getByTestId("odometer")).toHaveTextContent("100.0");

    // Update target from 100 -> 200 (delta = 100, duration = 200ms)
    rerender(
      <AnimatedNumber
        value={200}
        format={format}
        durationMs={200}
        testId="odometer"
      />,
    );

    expect(raf.requestSpy).toHaveBeenCalledTimes(1);

    // Frame 0 at t=1000ms anchors startTime -> still 100.0
    act(() => {
      raf.flushFrame(1000);
    });
    expect(screen.getByTestId("odometer")).toHaveTextContent("100.0");

    // Mid-frame at t=1100ms (t = 0.5 -> cubic-out = 1 - (1 - 0.5)^3 = 0.875 -> 187.5)
    act(() => {
      raf.flushFrame(1100);
    });
    expect(screen.getByTestId("odometer")).toHaveTextContent("187.5");

    // Final frame at t=1200ms (t = 1.0 -> exact target 200.0, stops scheduling rAF)
    act(() => {
      raf.flushFrame(1200);
    });
    expect(screen.getByTestId("odometer")).toHaveTextContent("200.0");
    expect(raf.callbacks.size).toBe(0);
  });

  it("snaps immediately with zero rAF delay when prefers-reduced-motion: reduce matches or durationMs <= 0", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": true });
    const raf = createManualRafController();

    const format = (v: number) => `$${v.toFixed(0)}`;
    const { rerender } = render(
      <AnimatedNumber value={50} format={format} durationMs={260} testId="odometer" />,
    );
    expect(screen.getByTestId("odometer")).toHaveTextContent("$50");

    rerender(
      <AnimatedNumber value={500} format={format} durationMs={260} testId="odometer" />,
    );
    expect(screen.getByTestId("odometer")).toHaveTextContent("$500");
    expect(raf.requestSpy).not.toHaveBeenCalled();

    // Also verify durationMs <= 0 snaps immediately even when reduced motion is false
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    rerender(
      <AnimatedNumber value={999} format={format} durationMs={0} testId="odometer" />,
    );
    expect(screen.getByTestId("odometer")).toHaveTextContent("$999");
    expect(raf.requestSpy).not.toHaveBeenCalled();
  });

  it("cancels active requestAnimationFrame cleanly on unmount and rapid consecutive updates", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    const raf = createManualRafController();

    const format = (v: number) => v.toFixed(0);
    const { rerender, unmount } = render(
      <AnimatedNumber value={0} format={format} durationMs={300} testId="odometer" />,
    );

    rerender(
      <AnimatedNumber value={100} format={format} durationMs={300} testId="odometer" />,
    );
    expect(raf.callbacks.size).toBe(1);

    // Rapid subsequent update cancels previous pending rAF before scheduling new one
    rerender(
      <AnimatedNumber value={250} format={format} durationMs={300} testId="odometer" />,
    );
    expect(raf.cancelSpy).toHaveBeenCalled();
    expect(raf.callbacks.size).toBe(1);

    // Unmount cancels active rAF cleanly
    unmount();
    expect(raf.callbacks.size).toBe(0);
    expect(raf.cancelSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});

// ── 2. ReadingProgressBar ────────────────────────────────────────────────────

describe("ReadingProgressBar", () => {
  it("tracks window scroll accurately (0 -> 50 -> 100), hides on print, and cleans up passive listeners on unmount", () => {
    const raf = createManualRafController();
    const addListenerSpy = vi.spyOn(window, "addEventListener");
    const removeListenerSpy = vi.spyOn(window, "removeEventListener");

    // Max scrollable = 2800 - 800 = 2000px
    setDocumentScrollMetrics({ scrollHeight: 2800, innerHeight: 800, scrollY: 0 });

    const { unmount } = render(<ReadingProgressBar />);

    const bar = screen.getByTestId("reading-progress-bar");
    const fill = screen.getByTestId("reading-progress-fill");

    expect(bar).toHaveAttribute("role", "progressbar");
    expect(bar).toHaveAttribute("aria-label", "Reading progress");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuenow", "0");
    expect(bar).toHaveClass("al-print-hide", "print:hidden", "pointer-events-none");
    expect(fill.style.transformOrigin).toBe("left");
    expect(fill.style.transform).toBe("scaleX(0)");

    // Passive scroll & resize listeners attached
    const scrollCall = addListenerSpy.mock.calls.find(([type]) => type === "scroll");
    const resizeCall = addListenerSpy.mock.calls.find(([type]) => type === "resize");
    expect(scrollCall?.[2]).toEqual({ passive: true });
    expect(resizeCall?.[2]).toEqual({ passive: true });

    // Scroll to 50% (1000 / 2000)
    setDocumentScrollMetrics({ scrollHeight: 2800, innerHeight: 800, scrollY: 1000 });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
      raf.flushFrame(16);
    });
    expect(bar).toHaveAttribute("aria-valuenow", "50");
    expect(fill.style.transform).toBe("scaleX(0.5)");

    // Scroll to 100% (2000 / 2000)
    setDocumentScrollMetrics({ scrollHeight: 2800, innerHeight: 800, scrollY: 2000 });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
      raf.flushFrame(32);
    });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(fill.style.transform).toBe("scaleX(1)");

    // Schedule one more scroll without flushing, then unmount -> cancels rAF & removes listeners
    setDocumentScrollMetrics({ scrollHeight: 2800, innerHeight: 800, scrollY: 500 });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(raf.callbacks.size).toBe(1);

    unmount();
    expect(raf.cancelSpy).toHaveBeenCalled();
    expect(raf.callbacks.size).toBe(0);
    expect(
      removeListenerSpy.mock.calls.some(([type]) => type === "scroll"),
    ).toBe(true);
    expect(
      removeListenerSpy.mock.calls.some(([type]) => type === "resize"),
    ).toBe(true);
  });

  it("mounts inside FullResearchDossierPanel when report tab is active and unmounts on audit tab", async () => {
    const sampleDossier: TickerDossier = {
      id: 99,
      ticker: "NVDA",
      consensus_signal: "BULLISH",
      conviction: 4.0,
      evidence_score_pct: 90,
      executive_summary: "NVDA consensus summary.",
      full_markdown: "# NVDA Dossier",
      sections: [
        {
          id: "executive-summary",
          title: "Executive Summary",
          summary: "Summary",
          markdown: "Body text.",
          word_count: 120,
        },
      ],
      scenarios: [],
      evidence_math: [],
      audit_claims: [],
      outcome_receipt: null,
      raw_data_locker: { prices: [], technicals: [], filings: [], news: [], macro: [] },
      sources: [],
      source_card_ids: [1, 2],
      model_used: "gpt-4.1",
      generated_at: "2026-12-23T00:00:00Z",
    };

    vi.mocked(api.fetchTickerDossier).mockResolvedValue(sampleDossier);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("reading-progress-bar")).toBeInTheDocument();
    });

    // Switch to Audit Proof & Raw Data tab -> ReadingProgressBar unmounts cleanly
    fireEvent.click(screen.getByRole("tab", { name: /Audit Proof/i }));
    expect(screen.queryByTestId("reading-progress-bar")).not.toBeInTheDocument();

    // Switch back to Full Research Report tab -> ReadingProgressBar remounts
    fireEvent.click(screen.getByRole("tab", { name: /Full Research Report/i }));
    expect(screen.getByTestId("reading-progress-bar")).toBeInTheDocument();
  });
});

// ── 3. Magnetic Specular Hover & Tokens CSS ──────────────────────────────────

function MagneticHarness() {
  const magneticProps = useMagneticPointerProps<HTMLDivElement>();
  return (
    <div
      data-testid="magnetic-surface"
      className="al-magnetic-card"
      {...magneticProps}
    >
      Magnetic KPI Tile
    </div>
  );
}

describe("useMagneticPointerProps & tokens.css specular hover rules", () => {
  it("sets --mx and --my CSS variables via rAF throttling on mouseMove and cancels pending rAF on mouseLeave", () => {
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });
    const raf = createManualRafController();

    render(<MagneticHarness />);
    const card = screen.getByTestId("magnetic-surface");
    vi.spyOn(card, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 50,
      right: 400,
      bottom: 200,
      width: 300,
      height: 150,
      x: 100,
      y: 50,
      toJSON: () => ({}),
    });

    // Coalesce two mouse moves within the same frame into 1 rAF write
    fireEvent.mouseMove(card, { clientX: 160, clientY: 90 });
    fireEvent.mouseMove(card, { clientX: 225, clientY: 112 });
    expect(raf.requestSpy).toHaveBeenCalledTimes(1);

    act(() => {
      raf.flushFrame(16);
    });
    expect(card.style.getPropertyValue("--mx")).toBe("125px");
    expect(card.style.getPropertyValue("--my")).toBe("62px");

    // Queue another move then immediately leave -> pending rAF is cancelled
    fireEvent.mouseMove(card, { clientX: 110, clientY: 60 });
    expect(raf.callbacks.size).toBe(1);
    fireEvent.mouseLeave(card);
    expect(raf.cancelSpy).toHaveBeenCalled();
    expect(raf.callbacks.size).toBe(0);
    expect(card.style.getPropertyValue("--mx")).toBe("125px");
  });

  it("skips setting --mx/--my under prefers-reduced-motion: reduce and under coarse touch pointers", () => {
    const raf = createManualRafController();

    // 1. prefers-reduced-motion: reduce
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": true,
      "(pointer: coarse)": false,
    });
    const { rerender } = render(<MagneticHarness />);
    const card = screen.getByTestId("magnetic-surface");
    vi.spyOn(card, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 200,
      bottom: 100,
      width: 200,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent.mouseMove(card, { clientX: 80, clientY: 40 });
    expect(raf.requestSpy).not.toHaveBeenCalled();
    expect(card.style.getPropertyValue("--mx")).toBe("");
    expect(card.style.getPropertyValue("--my")).toBe("");

    // 2. coarse pointer (touch devices)
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": true,
    });
    rerender(<MagneticHarness />);
    fireEvent.mouseMove(card, { clientX: 90, clientY: 45 });
    expect(raf.requestSpy).not.toHaveBeenCalled();
    expect(card.style.getPropertyValue("--mx")).toBe("");
    expect(card.style.getPropertyValue("--my")).toBe("");
  });

  it("applies al-magnetic-card to all 4 executive KPI tiles in PortfolioCopilotPanel", async () => {
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: 1766500000,
      count: 0,
      rows: [],
    });
    vi.mocked(api.fetchMarketFx).mockResolvedValue({
      pair: "USDHKD",
      rate: 7.78,
      inverse_rate: 1 / 7.78,
      as_of: "2026-12-23T00:00:00Z",
      source: "yfinance",
      cached: true,
    });
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [],
    });

    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-kpi-strip")).toBeInTheDocument();
    });

    const kpiStrip = screen.getByTestId("portfolio-kpi-strip");
    const magneticTiles = kpiStrip.querySelectorAll(".al-magnetic-card");
    expect(magneticTiles).toHaveLength(4);
  });

  it("defines .al-magnetic-card and .al-celebrate-shimmer with reduced-motion and print suppression in tokens.css", () => {
    const tokensPath = path.resolve(__dirname, "../styles/tokens.css");
    const css = fs.readFileSync(tokensPath, "utf8");

    expect(css).toContain(".al-magnetic-card");
    expect(css).toContain("var(--mx, 50%) var(--my, 50%)");
    expect(css).toContain(".al-celebrate-shimmer");
    expect(css).toContain("@keyframes al-celebrate-sweep");
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.al-magnetic-card/);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.al-celebrate-shimmer/);
    expect(css).toMatch(/@media\s+print[\s\S]*\.al-magnetic-card::after/);
  });
});

// ── 4. Next.js 16 Route Export Compliance ────────────────────────────────────

describe("Next.js 16 route page export compliance", () => {
  it("reports/[id]/page.tsx and signals/[id]/page.tsx export strictly default ONLY", async () => {
    const reportPageModule = await import("@/app/reports/[id]/page");
    expect(Object.keys(reportPageModule)).toEqual(["default"]);
    expect(typeof reportPageModule.default).toBe("function");

    const signalPageModule = await import("@/app/signals/[id]/page");
    expect(Object.keys(signalPageModule)).toEqual(["default"]);
    expect(typeof signalPageModule.default).toBe("function");
  });
});

// ── 5. Cycle 79C: Core-Route Solid Editorial Craft & Route Hygiene ───────────

describe("Cycle 79C: core-route solid editorial craft & route hygiene", () => {
  it("keeps zero legacy .al-glass occurrences across all 7 upgraded UI files and wires magnetic hover on FactorAngleMatrix and /profile", () => {
    const upgradedFiles = [
      "../app/signals/page.tsx",
      "../app/reports/page.tsx",
      "../app/performance/page.tsx",
      "../app/profile/page.tsx",
      "../components/FullResearchDossierPanel.tsx",
      "../components/FactorAngleMatrix.tsx",
      "../components/StateMessage.tsx",
    ] as const;

    for (const relPath of upgradedFiles) {
      const source = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(source, `${relPath} must contain zero legacy .al-glass`).not.toMatch(/\bal-glass\b/);
      expect(source, `${relPath} must use solid editorial surface tokens`).toContain(
        "border border-[var(--al-outline)] bg-[var(--al-surface-card)]",
      );
    }

    const factorMatrixSource = fs.readFileSync(
      path.resolve(__dirname, "../components/FactorAngleMatrix.tsx"),
      "utf8",
    );
    expect(factorMatrixSource).toContain("useMagneticPointerProps");
    expect(factorMatrixSource).toContain("al-magnetic-card");

    const profileSource = fs.readFileSync(
      path.resolve(__dirname, "../app/profile/page.tsx"),
      "utf8",
    );
    expect(profileSource).toContain("useMagneticPointerProps");
    expect(profileSource).toContain("al-magnetic-card");
  });

  it("renders FactorAngleMatrix with solid opaque .al-magnetic-card angle cards, zero .al-glass, and StateMessage solid cards", () => {
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });
    const raf = createManualRafController();

    const sampleAgents: AgentSummary[] = [
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain",
        is_builtin: true,
        created_at: "2026-06-01T00:00:00Z",
        updated_at: null,
      },
      {
        id: 2,
        name: "Momentum Analyst",
        description: "Momentum",
        is_builtin: true,
        created_at: "2026-06-01T00:00:00Z",
        updated_at: null,
      },
    ];

    const sampleCards: SignalCard[] = [
      {
        id: 501,
        ticker: "NVDA",
        run_id: "r-501",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        one_line: "CoWoS allocation supports strong GPU demand.",
        key_catalyst: "Data-center capex upgrades",
        key_risk: "Break below 50d SMA",
        confidence: 0.9,
        signal_type: "FUNDAMENTAL_SHIFT",
        conviction_stated: true,
        validation_score: "PASSED",
        supply_chain_impact: [{ ticker: "TSM", direction: "▲", reason: "Packaging demand" }],
        sources: [],
        numerical_claims: [],
        sector_context: null,
        price_snapshot: [{ ticker: "NVDA", price: 196.4, pe_ratio: 31.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            current_price: 196.4,
            sma_20: 194.2,
            sma_50: 191.5,
            support_level: 186.0,
            resistance_level: 208.0,
            rsi_14: 55.0,
          },
        ],
        created_at: "2026-06-15T10:00:00Z",
        status: "active",
      },
    ];

    const { container } = render(
      <FactorAngleMatrix ticker="NVDA" cards={sampleCards} agents={sampleAgents} />,
    );

    const matrixSection = screen.getByTestId("factor-angle-matrix");
    expect(matrixSection.className).not.toContain("al-glass");
    expect(matrixSection.className).toContain("bg-[var(--al-surface-card)]");
    expect(matrixSection.className).toContain("shadow-[var(--al-shadow-premium)]");
    expect(container.querySelector(".al-glass")).toBeNull();

    const angleIds = [
      "supply-chain",
      "technical-momentum",
      "valuation-margin",
      "risk-invalidation",
      "filing-citations",
      "evidence-audit",
    ] as const;

    const angleCards = angleIds.map((id) => screen.getByTestId(`factor-row-${id}`));
    expect(angleCards).toHaveLength(6);
    for (const card of angleCards) {
      expect(card).toHaveClass("al-magnetic-card");
      expect(card.className).toContain("bg-[var(--al-surface-card)]");
      expect(card.className).not.toContain("al-glass");
    }

    // Verify magnetic pointer tracking updates --mx/--my on angle card hover
    const firstAngleCard = angleCards[0];
    vi.spyOn(firstAngleCard, "getBoundingClientRect").mockReturnValue({
      left: 20,
      top: 40,
      right: 320,
      bottom: 100,
      width: 300,
      height: 60,
      x: 20,
      y: 40,
      toJSON: () => ({}),
    });
    fireEvent.mouseMove(firstAngleCard, { clientX: 110, clientY: 65 });
    act(() => {
      raf.flushFrame(16);
    });
    expect(firstAngleCard.style.getPropertyValue("--mx")).toBe("90px");
    expect(firstAngleCard.style.getPropertyValue("--my")).toBe("25px");

    // Verify StateMessage ErrorState and EmptyState render crisp solid cards with zero .al-glass
    const stateResult = render(
      <>
        <ErrorState title="Transient network error" detail="Retry later" />
        <EmptyState title="No items yet" detail="Run an analysis to populate." />
      </>,
    );
    expect(stateResult.container.querySelector(".al-glass")).toBeNull();
    expect(screen.getByRole("alert").className).toContain("bg-[var(--al-surface-card)]");
    expect(screen.getByRole("status").className).toContain("bg-[var(--al-surface-card)]");
  });

  it("enforces strict Next.js 16 default-only exports across /signals, /reports, /performance, and /profile and applies magnetic specular tiles on /profile with zero .al-glass", async () => {
    const [signalsMod, reportsMod, performanceMod, profileMod] = await Promise.all([
      import("@/app/signals/page"),
      import("@/app/reports/page"),
      import("@/app/performance/page"),
      import("@/app/profile/page"),
    ]);

    for (const mod of [signalsMod, reportsMod, performanceMod, profileMod]) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }

    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": true,
      "(pointer: coarse)": false,
    });
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "researcher@marketpulse.io",
      username: "Desk Lead",
      saved_sectors: [],
      preferences: {},
      role: "admin",
      status: "active",
      picture: null,
      last_login_at: "2026-12-23T00:00:00Z",
      created_at: "2026-01-10T00:00:00Z",
      updated_at: "2026-12-23T00:00:00Z",
    });
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: false,
      dev_login_available: true,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      counts: { scored: 0, correct: 0, pending: 0 },
      hit_rate: null,
      directional_hit_rate: null,
    } as unknown as Awaited<ReturnType<typeof api.fetchPerformance>>);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const ProfilePage = profileMod.default;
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

    await waitFor(() => {
      expect(screen.getByRole("region", { name: "Researcher identity" })).toBeInTheDocument();
    });

    expect(container.querySelector(".al-glass")).toBeNull();
    const identityCard = screen.getByRole("region", { name: "Researcher identity" });
    expect(identityCard).toHaveClass("al-magnetic-card");
    const snapshotSection = screen.getByRole("region", { name: "Workspace snapshot" });
    expect(snapshotSection.querySelectorAll(".al-magnetic-card")).toHaveLength(3);
  });
});

// ── 6. Cycle 80B: Final Auth/Admin/Accuracy Zero-.al-glass Sweep & Global Guard ──

function stripTsxComments(source: string): string {
  // Strip JS/JSX block comments (/* ... */ and {/* ... */}) first, then // line
  // comments without touching URL schemes like https:// or JSX apostrophes.
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function collectTsxFiles(dirPath: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".tsx")) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

describe("Cycle 80B: auth/admin/accuracy zero-.al-glass sweep & permanent global architecture guard", () => {
  it("enforces zero .al-glass tokens recursively across src/app/ and src/components/ (ignoring comments) and verifies museum-editorial surfaces on all 5 Cycle 80B files", () => {
    const srcRoot = path.resolve(__dirname, "..");

    // 1. Verify all 5 Cycle 80B owned UI files have zero .al-glass and crisp solid editorial tokens
    const cycle80BFiles = [
      "app/accuracy/page.tsx",
      "app/login/page.tsx",
      "app/signup/page.tsx",
      "app/admin/page.tsx",
      "components/RequireAdmin.tsx",
    ] as const;

    for (const relPath of cycle80BFiles) {
      const source = fs.readFileSync(path.join(srcRoot, relPath), "utf8");
      expect(stripTsxComments(source), `${relPath} must have zero .al-glass`).not.toMatch(
        /\bal-glass\b/,
      );
      expect(source, `${relPath} must use solid editorial surface tokens`).toContain(
        "border border-[var(--al-outline)] bg-[var(--al-surface-card)]",
      );
      expect(source, `${relPath} must use premium shadow token`).toContain(
        "shadow-[var(--al-shadow-premium)]",
      );
    }

    // 2. Verify magnetic specular polish is wired on /accuracy, /login, and /signup
    for (const relPath of [
      "app/accuracy/page.tsx",
      "app/login/page.tsx",
      "app/signup/page.tsx",
    ] as const) {
      const source = fs.readFileSync(path.join(srcRoot, relPath), "utf8");
      expect(source, `${relPath} must wire useMagneticPointerProps`).toContain(
        "useMagneticPointerProps",
      );
      expect(source, `${relPath} must apply .al-magnetic-card`).toContain(
        "al-magnetic-card",
      );
    }

    // 3. Permanent recursive architecture guard across EVERY .tsx under src/app/ and src/components/.
    // 100.0% zero legacy .al-glass invariant — NO allowlist remains!
    const pendingExternalAllowlist = new Set<string>();

    const allUiFiles = [
      ...collectTsxFiles(path.join(srcRoot, "app")),
      ...collectTsxFiles(path.join(srcRoot, "components")),
    ];
    expect(allUiFiles.length).toBeGreaterThan(50);

    const violations: string[] = [];
    for (const absPath of allUiFiles) {
      const relPath = path.relative(srcRoot, absPath).split(path.sep).join("/");
      if (pendingExternalAllowlist.has(relPath)) continue;

      const raw = fs.readFileSync(absPath, "utf8");
      const codeOnly = stripTsxComments(raw);
      if (/\bal-glass\b/.test(codeOnly)) {
        violations.push(relPath);
      }
    }

    expect(
      violations,
      `Found forbidden legacy .al-glass class in: ${violations.join(", ")}`,
    ).toEqual([]);
  });

  it("enforces strictly default-only Next.js 16 exports on /accuracy, /login, /signup, and /admin and renders magnetic solid cards with zero .al-glass", async () => {
    const [accuracyMod, loginMod, signupMod, adminMod] = await Promise.all([
      import("@/app/accuracy/page"),
      import("@/app/login/page"),
      import("@/app/signup/page"),
      import("@/app/admin/page"),
    ]);

    for (const mod of [accuracyMod, loginMod, signupMod, adminMod]) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }

    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });
    const raf = createManualRafController();

    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 2,
      email: "member@marketpulse.io",
      username: "Member",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-01-10T00:00:00Z",
      updated_at: "2026-01-10T00:00:00Z",
    });
    vi.mocked(api.fetchAccuracyStats).mockResolvedValue({
      total: 12,
      checked: 8,
      unchecked: 4,
      direction_correct: 6,
      direction_incorrect: 2,
      direction_accuracy_pct: 75,
      avg_absolute_error_pct: 2.15,
      by_signal_type: {},
    });
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue({
      total: 0,
      checked: 0,
      correct: 0,
      hit_rate: null,
      buy_calls: 0,
      sell_calls: 0,
      hold_calls: 0,
      recent: [],
    });
    vi.mocked(api.fetchAblation).mockResolvedValue({
      total_reports_analyzed: 0,
    });
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 25,
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 50,
    });

    const LoginPage = loginMod.default;
    const SignupPage = signupMod.default;
    const AdminHome = adminMod.default;
    const AccuracyPage = accuracyMod.default;

    const makeQc = () =>
      new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // 1. /login: magnetic auth card with pointer tracking & zero .al-glass
    const loginView = render(
      <QueryClientProvider client={makeQc()}>
        <LoginPage />
      </QueryClientProvider>,
    );
    const loginCard = await screen.findByTestId("login-auth-card");
    expect(loginCard).toHaveClass("al-magnetic-card");
    expect(loginCard.className).toContain("bg-[var(--al-surface-card)]");
    expect(loginView.container.querySelector(".al-glass")).toBeNull();

    vi.spyOn(loginCard, "getBoundingClientRect").mockReturnValue({
      left: 50,
      top: 40,
      right: 450,
      bottom: 440,
      width: 400,
      height: 400,
      x: 50,
      y: 40,
      toJSON: () => ({}),
    });
    fireEvent.mouseMove(loginCard, { clientX: 170, clientY: 120 });
    act(() => {
      raf.flushFrame(16);
    });
    expect(loginCard.style.getPropertyValue("--mx")).toBe("120px");
    expect(loginCard.style.getPropertyValue("--my")).toBe("80px");
    loginView.unmount();

    // 2. /signup: magnetic auth card & zero .al-glass
    const signupView = render(
      <QueryClientProvider client={makeQc()}>
        <SignupPage />
      </QueryClientProvider>,
    );
    const signupCard = await screen.findByTestId("signup-auth-card");
    expect(signupCard).toHaveClass("al-magnetic-card");
    expect(signupCard.className).toContain("bg-[var(--al-surface-card)]");
    expect(signupView.container.querySelector(".al-glass")).toBeNull();
    signupView.unmount();

    // 3. /admin + RequireAdmin 403 gate: solid editorial cards & zero .al-glass
    const adminView = render(<AdminHome />);
    expect(adminView.container.querySelector(".al-glass")).toBeNull();
    adminView.unmount();

    const gateView = render(
      <QueryClientProvider client={makeQc()}>
        <RequireAdmin>
          <div>Secret</div>
        </RequireAdmin>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText("Admin access required")).toBeInTheDocument();
    });
    expect(gateView.container.querySelector(".al-glass")).toBeNull();
    gateView.unmount();

    // 4. /accuracy: 4 top magnetic KPI cards & zero .al-glass anywhere in DOM
    const accuracyView = render(
      <QueryClientProvider client={makeQc()}>
        <MarketProvider>
          <AccuracyPage />
        </MarketProvider>
      </QueryClientProvider>,
    );
    const kpiCards = await screen.findAllByTestId("accuracy-kpi-card");
    expect(kpiCards).toHaveLength(4);
    for (const card of kpiCards) {
      expect(card).toHaveClass("al-magnetic-card");
      expect(card.className).toContain("bg-[var(--al-surface-card)]");
    }
    expect(accuracyView.container.querySelector(".al-glass")).toBeNull();
    accuracyView.unmount();
  });
});

// ── 7. Cycle 140A: Final Zero-backdrop-blur Solidification & Permanent CI Guard ──

function collectUiSourceFiles(dirPath: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectUiSourceFiles(fullPath));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts"))
    ) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

const BACKDROP_BLUR_UTILITY_RE = /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/gi;
const ZERO_BACKDROP_BLUR_PROSE_RE = /\bzero\s+[^"'<>{}=\n]*?`?\bbackdrop-blur\b`?(?!-)/gi;

function findBackdropBlurTokens(source: string): string[] {
  const codeOnly = stripTsxComments(source);
  const tokens: string[] = [];
  for (const line of codeOnly.split(/\r?\n/)) {
    const isClassExpr = /\bclassName\s*=|\bcn\s*\(/.test(line);
    const sanitized = isClassExpr
      ? line
      : line.replace(ZERO_BACKDROP_BLUR_PROSE_RE, "");
    const lineMatches = sanitized.match(BACKDROP_BLUR_UTILITY_RE);
    if (lineMatches) {
      tokens.push(...lineMatches);
    }
  }
  return tokens;
}

function assertDomHasZeroGlassOrBackdropBlur(container: HTMLElement): void {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls, `Element <${el.tagName.toLowerCase()}> must have zero .al-glass`).not.toMatch(
      /\bal-glass\b/,
    );
    expect(
      cls,
      `Element <${el.tagName.toLowerCase()}> must have zero backdrop-blur`,
    ).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i);
  }
}

describe("Cycle 140A: Final Zero-backdrop-blur Museum-Editorial Solidification & Permanent CI Guard", () => {
  it("enforces 100.0% zero backdrop-blur utility classes recursively across EVERY .ts and .tsx file in src/app/ and src/components/", () => {
    const srcRoot = path.resolve(__dirname, "..");

    // 1. Explicitly assert the two solidified shell components use crisp solid opaque museum-editorial tokens
    const appChromeSource = fs.readFileSync(
      path.join(srcRoot, "components/AppChrome.tsx"),
      "utf8",
    );
    expect(appChromeSource).toContain(
      '<header className="sticky top-0 z-40 border-b border-[var(--al-outline)] bg-white dark:bg-[#0f172a] print:hidden">',
    );
    expect(findBackdropBlurTokens(appChromeSource)).toEqual([]);
    expect(stripTsxComments(appChromeSource)).not.toMatch(/\bal-glass\b/);

    const overnightDockSource = fs.readFileSync(
      path.join(srcRoot, "components/overnight/OvernightDock.tsx"),
      "utf8",
    );
    expect(overnightDockSource).toContain(
      "border-[var(--al-outline)] bg-white shadow-xl dark:bg-[#161e2e]",
    );
    expect(findBackdropBlurTokens(overnightDockSource)).toEqual([]);
    expect(stripTsxComments(overnightDockSource)).not.toMatch(/\bal-glass\b/);

    // 2. Permanent recursive 100.0% zero-backdrop-blur CI guard across EVERY .ts & .tsx under src/app/ and src/components/
    const allUiSourceFiles = [
      ...collectUiSourceFiles(path.join(srcRoot, "app")),
      ...collectUiSourceFiles(path.join(srcRoot, "components")),
    ];
    expect(allUiSourceFiles.length).toBeGreaterThan(50);

    const violations: string[] = [];
    for (const absPath of allUiSourceFiles) {
      const relPath = path.relative(srcRoot, absPath).split(path.sep).join("/");
      const raw = fs.readFileSync(absPath, "utf8");
      const found = findBackdropBlurTokens(raw);
      if (found.length > 0) {
        violations.push(`${relPath} (${found.join(", ")})`);
      }
    }

    expect(
      violations,
      `Found forbidden backdrop-blur utility class in: ${violations.join("; ")}`,
    ).toEqual([]);
  });

  it("verifies findBackdropBlurTokens catches Tailwind backdrop-blur utilities while ignoring comments and plain 'Zero ... backdrop-blur' prose", () => {
    // Must flag all utility forms
    expect(
      findBackdropBlurTokens('<header className="sticky top-0 bg-background/85 backdrop-blur-md">'),
    ).toEqual(["backdrop-blur-md"]);
    expect(
      findBackdropBlurTokens('<div className="rounded-2xl bg-background/95 backdrop-blur">'),
    ).toEqual(["backdrop-blur"]);
    expect(
      findBackdropBlurTokens(
        'const cls = cn("border", open && "backdrop-blur-xs backdrop-blur-sm backdrop-blur-lg backdrop-blur-[12px]");',
      ),
    ).toEqual([
      "backdrop-blur-xs",
      "backdrop-blur-sm",
      "backdrop-blur-lg",
      "backdrop-blur-[12px]",
    ]);
    expect(
      findBackdropBlurTokens('const surface = "dark:backdrop-blur-xl";'),
    ).toEqual(["backdrop-blur-xl"]);

    // Must ignore // comments, /* ... */ block comments, JSX {/* ... */} comments, and plain proof prose
    const allowedSample = [
      "// Solid surface — zero backdrop-blur-md allowed",
      "/* Solid opaque institutional surface (ZERO glassmorphism, ZERO backdrop-blur). */",
      "{/* Crisp solid translucent scrim — zero backdrop-blur */}",
      "<p>Zero card/nav-pill backdrop-blur · strict Next.js 16 default-only exports</p>",
      '"100.0% Zero-Glass Solid Editorial Craft (zero card/nav-pill `backdrop-blur`)"',
    ].join("\n");
    expect(findBackdropBlurTokens(allowedSample)).toEqual([]);
  });

  it("OvernightDock returns null when no overnight session is running", () => {
    mockUseOvernight.mockReturnValue({
      status: { ...IDLE_OVERNIGHT_STATUS, running: false },
      start: vi.fn(),
      stop: vi.fn(),
    });

    const { container } = render(<OvernightDock />);
    expect(container.firstChild).toBeNull();
  });

  it("OvernightDock renders solid opaque bg-white dark:bg-[#161e2e] with zero .al-glass, zero backdrop-blur, and live progress telemetry", () => {
    mockUseOvernight.mockReturnValue({
      status: {
        running: true,
        mode: "loop",
        label: null,
        tickers: ["NVDA", "0700.HK"],
        currentTicker: "NVDA",
        currentIndex: 0,
        cycle: 2,
        completedRuns: 3,
        failedRuns: 1,
        startedAt: Date.now() - 65_000,
        lastError: "Transient provider timeout",
      },
      start: vi.fn(),
      stop: vi.fn(),
    });

    const { container } = render(<OvernightDock />);
    const dock = screen.getByRole("status");

    expect(dock).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-white",
      "shadow-xl",
      "dark:bg-[#161e2e]",
    );
    expect(dock.className).not.toContain("bg-background/95");
    assertDomHasZeroGlassOrBackdropBlur(container);

    expect(screen.getByText("Overnight loop active")).toBeInTheDocument();
    expect(screen.getByText("NVDA")).toBeInTheDocument();
    expect(screen.getByText("1/2")).toBeInTheDocument();
    expect(screen.getByText(/Cycle 2/)).toBeInTheDocument();
    expect(screen.getByText("3 done")).toBeInTheDocument();
    expect(screen.getByText(/1 failed/)).toBeInTheDocument();
    expect(screen.getByText("Transient provider timeout")).toBeInTheDocument();
  });

  it("OvernightDock stops cleanly when the Stop button is clicked", () => {
    const stopMock = vi.fn();
    mockUseOvernight.mockReturnValue({
      status: {
        running: true,
        mode: "once",
        label: "Watchlist Night Sweep",
        tickers: ["AAPL"],
        currentTicker: "AAPL",
        currentIndex: 0,
        cycle: 1,
        completedRuns: 0,
        failedRuns: 0,
        startedAt: Date.now() - 5_000,
        lastError: null,
      },
      start: vi.fn(),
      stop: stopMock,
    });

    render(<OvernightDock />);
    expect(screen.getByText("Watchlist Night Sweep")).toBeInTheDocument();

    const stopBtn = screen.getByRole("button", { name: "Stop overnight session" });
    fireEvent.click(stopBtn);
    expect(stopMock).toHaveBeenCalledTimes(1);
  });

  it("AppChrome renders a sticky solid opaque museum-editorial <header> (bg-white dark:bg-[#0f172a]) with zero backdrop-blur and zero .al-glass", () => {
    mockUsePathname.mockReturnValue("/portfolio");

    const { container } = render(
      <AppChrome>
        <div data-testid="desk-page-body">Portfolio Desk Body</div>
      </AppChrome>,
    );

    const header = screen.getByRole("banner");
    expect(header).toHaveClass(
      "sticky",
      "top-0",
      "z-40",
      "border-b",
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:bg-[#0f172a]",
    );
    expect(header.className).not.toContain("bg-background/85");
    assertDomHasZeroGlassOrBackdropBlur(container);

    expect(screen.getByRole("main")).toContainElement(
      screen.getByTestId("desk-page-body"),
    );
    expect(screen.getByLabelText("MarketPulse — Desk")).toBeInTheDocument();
  });

  it("AppChrome renders the footer disclaimer and ? Shortcuts trigger that invokes triggerKeyboardShortcutsModal", () => {
    mockUsePathname.mockReturnValue("/signals");

    render(
      <AppChrome>
        <div>Signals View</div>
      </AppChrome>,
    );

    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveTextContent("Not financial advice.");

    const shortcutsButton = screen.getByRole("button", {
      name: "Show keyboard shortcuts",
    });
    expect(shortcutsButton).toHaveTextContent("?");
    expect(shortcutsButton).toHaveTextContent("Shortcuts");

    fireEvent.click(shortcutsButton);
    expect(mockTriggerKeyboardShortcutsModal).toHaveBeenCalledTimes(1);
  });

  it("AppChrome omits header, nav, footer, and floating docks on /login and /signup bare routes (including nested sub-paths)", () => {
    for (const barePath of ["/login", "/login/callback", "/signup", "/signup/verify"]) {
      mockUsePathname.mockReturnValue(barePath);

      const { container, unmount } = render(
        <AppChrome>
          <div data-testid="bare-auth-page">Auth Route {barePath}</div>
        </AppChrome>,
      );

      expect(screen.getByTestId("bare-auth-page")).toHaveTextContent(barePath);
      expect(screen.queryByRole("banner")).not.toBeInTheDocument();
      expect(screen.queryByRole("main")).not.toBeInTheDocument();
      expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Show keyboard shortcuts" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-app-nav")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-run-progress-dock")).not.toBeInTheDocument();
      assertDomHasZeroGlassOrBackdropBlur(container);

      unmount();
    }
  });
});
