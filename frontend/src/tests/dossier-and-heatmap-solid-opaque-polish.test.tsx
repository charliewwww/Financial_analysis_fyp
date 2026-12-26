/**
 * Cycle 214 — Track 214A (`274th` Vitest Suite, EXACTLY 20 focused tests):
 * `FullResearchDossierPanel` & `DisciplineHeatmapCard` Solid Opaque Light/Dark
 * Editorial Polish & Zero `color-mix` Surface Guards:
 * - Behavioral RTL tests on `FullResearchDossierPanel` (8 tests):
 *   1. Solid opaque Executive Bottom Line & Section Bottom-Line banners
 *      (`bg-[#fef9eb] dark:bg-[#241d0c]`), zero `color-mix` in DOM
 *   2. Sticky TOC jump buttons, Focus Width & Collapse All solid brushed-gold
 *      active highlights with zero `color-mix` inline styles
 *   3. Scenario Matrix Arm Scenario Alerts & Copy Scenarios solid opaque
 *      Light/Dark borders/surfaces with zero `color-mix`
 *   4. Header toolbar actions (Copy Exec Memo, Save to Note, Pin, Trade Plan)
 *      & per-section Copy Section solid opaque feedback states
 *   5. Audit Proof tab count badge (`bg-slate-50 dark:bg-[#0f172a]`, zero `/10`
 *      or `/15`) & Claim Verification Table solid brushed-gold / emerald actions
 *   6. Section keyword search active count pill & zero-match Clear Search CTA
 *      solid brushed-gold surfaces with zero `color-mix`
 *   7. HKEX `0700.HK` dossier HK$ scenarios & Rule 501 tick-snapped alerts
 *      with zero `color-mix` backgrounds or borders
 *   8. Mobile `390×844` overflow-safe wrapping & zero nested interactives
 *      across Report and Audit tabs
 * - Behavioral RTL tests on `DisciplineHeatmapCard` (8 tests):
 *   9. Solid stepped gold intensity palette (levels 0/1/2/3) on cells & legend
 *      with zero `bg-[color-mix`
 *  10. Interactive day-cell click inspector (rest/partial/complete, gold ring,
 *      Jump to Today) with solid opaque `bg-slate-50 dark:bg-[#1e293b]` readout
 *  11. 7d / 14d / 30d window zoom brushed-gold pills with zero `color-mix`
 *  12. Weekly Mon–Fri 5-day market goal bar (`2 / 5` → `5 / 5 Goal Met`) &
 *      `Mark Today Done` live sync
 *  13. Quick `Log 3/3` / `Clear Day` backfill toggle recalculating cell levels,
 *      streaks, and weekly goal live
 *  14. Unlocked vs locked habit milestone cards & `Unlocked` pills using crisp
 *      solid brushed-gold Light/Dark surfaces with zero `bg-[color-mix`
 *  15. `Copy Streak Brief` & `Share Streak` solid opaque emerald feedback with
 *      zero `color-mix` inline borders
 *  16. Mobile `390×844` overflow-safe wrapping, zero nested interactives &
 *      zero `color-mix` across the entire card
 * - Static source hygiene guards on BOTH components (4 tests):
 *  17. Zero `background.*color-mix`, zero `bg-[color-mix`, zero `color-mix(`
 *  18. Zero forbidden glass/blur tokens, zero `/10`/`/15`/`/20`, zero `dark:bg-*-950/`
 *  19. Required solid opaque Light/Dark editorial hex tokens verified
 *  20. Zero private host paths, zero duplicate checkmarks, zero `setState` in `useEffect`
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
  DisciplineHeatmapCard,
  HEATMAP_WINDOW_PRESETS,
} from "@/components/DisciplineHeatmapCard";
import { FullResearchDossierPanel } from "@/components/FullResearchDossierPanel";
import * as api from "@/lib/api";
import type { TickerDossier } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  getDisciplineHistory,
  recordDailyDisciplineProgress,
} from "@/lib/discipline-streak-store";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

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
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
}));

const DOSSIER_PATH = path.resolve(
  __dirname,
  "../components/FullResearchDossierPanel.tsx",
);
const HEATMAP_PATH = path.resolve(
  __dirname,
  "../components/DisciplineHeatmapCard.tsx",
);
const SELF_TEST_PATH = path.resolve(
  __dirname,
  "./dossier-and-heatmap-solid-opaque-polish.test.tsx",
);

const GOLD_ACTIVE_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const HEATMAP_LEVEL_1_TOKENS = [
  "bg-[#fef9eb]",
  "border-[#e6cc80]",
  "dark:bg-[#241d0c]",
  "dark:border-[#6e5415]",
] as const;

const HEATMAP_LEVEL_2_TOKENS = [
  "bg-[#f6e09e]",
  "border-[var(--al-gold)]",
  "dark:bg-[#3f2f0d]",
  "dark:border-[var(--al-gold)]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const DARK_TRANSLUCENT_950_RE =
  /\bdark:bg-(?:emerald|rose|red|amber|green|slate|zinc|neutral|gray|sky|blue)-950\/\d+\b/;
const SLASH_ALPHA_10_15_20_RE =
  /\b(?:hover:|group-hover:|dark:|focus-visible:)?(?:bg|border|ring|text)-[a-z0-9[\]()_-]+\/(?:10|15|20)\b/;
const DOM_BG_ALPHA_10_15_20_RE =
  /\b(?:hover:|group-hover:|dark:)?(?:bg|border)-(?:black|white|red|rose|amber|emerald|green|slate|zinc|neutral|gray|sky|blue)(?:-\d+)?\/(?:10|15|20)\b/;
const BACKGROUND_COLOR_MIX_RE = /background[\s\S]{0,40}color-mix\s*\(/i;
const BG_COLOR_MIX_CLASS_RE = /bg-\[color-mix/i;

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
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

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertZeroColorMixAndGlassInDom(root: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    expect(cls).not.toContain("color-mix");
    expect(styleAttr).not.toContain("color-mix");
    expect(cls).not.toMatch(glassRe);
    expect(cls).not.toMatch(blurRe);
    expect(cls).not.toMatch(DARK_TRANSLUCENT_950_RE);
    expect(cls).not.toMatch(DOM_BG_ALPHA_10_15_20_RE);
  }
}

function renderDossier(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

function makeDossier(overrides: Partial<TickerDossier> = {}): TickerDossier {
  return {
    id: 214,
    ticker: "NVDA",
    consensus_signal: "BULLISH",
    conviction: 4.0,
    evidence_score_pct: 93,
    executive_summary:
      "NVIDIA Corporation (NVDA) carries a **BULLISH** Stage-2 desk consensus backed by CoWoS-L allocation checks [1].",
    full_markdown: "# NVDA Institutional Initiation Dossier\n\nFull dossier markdown.",
    sections: [
      {
        id: "executive-summary",
        title: "Executive Summary & Investment Thesis",
        summary: "Consensus balance and cross-horizon stance.",
        markdown: "CoWoS-L allocation checks remain tightly booked [1].",
        word_count: 260,
        key_takeaway:
          "NVDA screens BULLISH with a BUY house stance and $206.94 EV.",
        metrics: [
          {
            label: "Desk Consensus",
            value: "BULLISH",
            sub: "3 Bull / 1 Neutral",
            tone: "bull",
          },
          {
            label: "Prob-Weighted EV",
            value: "$206.94",
            sub: "+5.37% vs spot",
            tone: "bull",
          },
        ],
        bullets: [
          {
            lead: "Margin Support",
            detail: "Gross margins remain above 70% into fiscal year-end.",
            citation_ids: [1],
            tone: "bull",
          },
        ],
      },
      {
        id: "technical-geometry",
        title: "Technical Regime, Positioning & Entry Geometry",
        summary: "SMA50 trend anchor and RSI(14).",
        markdown: "Spot $196.40 holds cleanly above SMA50 $192.10 [2].",
        word_count: 220,
        key_takeaway: "Uptrend stays intact above $192.10 SMA50 support.",
        metrics: [
          { label: "Trend", value: "UPTREND", sub: "Above SMA50", tone: "bull" },
          { label: "RSI (14)", value: "54.2", sub: "Balanced", tone: "neutral" },
        ],
      },
      {
        id: "premortem-risks",
        title: "Pre-Mortem & Key Risks",
        summary: "Invalidation triggers and export controls.",
        markdown: "Export licensing curbs could cap near-term upside [2].",
        word_count: 210,
        key_takeaway: "Thesis invalidates on weekly close below $190.00.",
      },
    ],
    scenarios: [
      {
        case: "Bull",
        probability_pct: 35,
        target_price: 222.74,
        expected_return_pct: 13.41,
        trigger: "Sustained breakout above $207.20 resistance.",
        invalidation: "Close back below $192.10 SMA50.",
      },
      {
        case: "Base",
        probability_pct: 45,
        target_price: 207.2,
        expected_return_pct: 5.5,
        trigger: "In-line quarterly rack ramp.",
        invalidation: "Close below $190.00 support.",
      },
      {
        case: "Bear",
        probability_pct: 20,
        target_price: 178.72,
        expected_return_pct: -9.0,
        trigger: "Capex pause across hyperscalers.",
        invalidation: "Reclaim $207.20 resistance.",
      },
    ],
    audit_claims: [
      {
        claim: "NVDA Spot Price",
        claimed_value: "$196.40",
        observed_value: "$196.40",
        delta: "0.00%",
        tolerance_rule: "±1.0% spot",
        source: "Yahoo Finance OHLCV",
        status: "VERIFIED",
      },
      {
        claim: "NVDA RSI(14)",
        claimed_value: "61.5",
        observed_value: "54.2",
        delta: "+7.3 pts",
        tolerance_rule: "±0.5 RSI",
        source: "Technical Snapshot",
        status: "WARNING",
      },
    ],
    evidence_math: [
      {
        key: "price_data",
        label: "Price Data Quality",
        earned: 2.0,
        max: 2.0,
        note: "Live OHLCV verified",
      },
      {
        key: "filings",
        label: "Primary Filings",
        earned: 0.5,
        max: 0.5,
        note: "SEC 10-Q anchored",
      },
    ],
    raw_data_locker: {
      prices: [
        {
          ticker: "NVDA",
          price: 196.4,
          pe_ratio: 31.4,
          market_cap: 4.82e12,
          currency: "USD",
        },
      ],
      technicals: [
        {
          ticker: "NVDA",
          current_price: 196.4,
          sma_20: 194.8,
          sma_50: 192.1,
          rsi_14: 54.2,
        },
      ],
      filings: [
        {
          citation_index: 1,
          title: "NVDA Form 10-Q (SEC EDGAR)",
          domain: "sec.gov",
          section_path: "Item 2 — MD&A",
          page_number: 14,
          quote: "Data Center revenue expanded while gross margins held above 70%.",
        },
      ],
      news_macro: [],
    },
    outcome_receipt: null,
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/edgar/browse/?ticker=NVDA",
        title: "NVDA Form 10-Q (SEC EDGAR)",
        domain: "sec.gov",
        source_type: "sec_filing",
        page_number: 14,
        quote: "Gross margins held above 70%.",
        verified: true,
      },
      {
        id: "src-2",
        url: "https://finance.yahoo.com/quote/NVDA",
        title: "NVDA Market Telemetry",
        domain: "finance.yahoo.com",
        source_type: "web_news",
        quote: "NVDA spot $196.40 above SMA50 $192.10.",
        verified: true,
      },
    ],
    source_card_ids: [101, 102, 103],
    model_used: "deterministic-stage2-synthesis",
    generated_at: "2026-12-25T12:00:00Z",
    ...overrides,
  };
}

const TODAY_HKT = "2026-12-25"; // Friday

beforeEach(() => {
  window.localStorage.clear();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  vi.clearAllMocks();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// 1. FullResearchDossierPanel — Solid Opaque Editorial Polish (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("FullResearchDossierPanel — solid opaque Light/Dark editorial polish", () => {
  // 1
  it("1. renders solid opaque Executive Bottom Line and Section Bottom-Line banners with zero color-mix in rendered DOM", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { container } = renderDossier(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const execBanner = await screen.findByTestId(
      "dossier-executive-summary-banner",
    );
    expect(execBanner).toHaveClass(
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "border-l-[var(--al-gold)]",
    );
    expect(execBanner.getAttribute("style")).toBeNull();

    const sectionBanners = screen.getAllByTestId("dossier-section-bottom-line");
    expect(sectionBanners).toHaveLength(3);
    for (const banner of sectionBanners) {
      expect(banner).toHaveClass(
        "bg-[#fef9eb]",
        "dark:bg-[#241d0c]",
        "border-l-[var(--al-gold)]",
      );
      expect(banner.getAttribute("style")).toBeNull();
    }

    assertZeroColorMixAndGlassInDom(container);
  });

  // 2
  it("2. toggles sticky TOC jump pills, Focus Width, and Collapse All in solid brushed-gold Light/Dark classes with zero color-mix", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { container } = renderDossier(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const execToc = await screen.findByTestId(
      "dossier-toc-btn-executive-summary",
    );
    const techToc = screen.getByTestId("dossier-toc-btn-technical-geometry");
    const widthBtn = screen.getByTestId("dossier-reading-width-toggle");
    const collapseBtn = screen.getByTestId("dossier-collapse-all-btn");

    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(execToc.className).toContain(token);
    }
    expect(execToc.getAttribute("style")).toBeNull();

    const techArticle = document.getElementById(
      "dossier-section-technical-geometry",
    );
    if (techArticle) {
      techArticle.scrollIntoView = vi.fn();
    }

    fireEvent.click(techToc);
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(techToc.className).toContain(token);
    }
    expect(techToc.getAttribute("style")).toBeNull();

    fireEvent.click(widthBtn);
    expect(widthBtn).toHaveAttribute("aria-pressed", "true");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(widthBtn.className).toContain(token);
    }
    expect(widthBtn.getAttribute("style")).toBeNull();

    fireEvent.click(collapseBtn);
    expect(collapseBtn).toHaveAttribute("aria-pressed", "true");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(collapseBtn.className).toContain(token);
    }
    expect(collapseBtn.getAttribute("style")).toBeNull();

    assertZeroColorMixAndGlassInDom(container);
  });

  // 3
  it("3. styles Scenario Matrix Arm Scenario Alerts and Copy Scenarios in solid opaque Light/Dark tokens with zero color-mix", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      const { container } = renderDossier(
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
      );

      const armBtn = await screen.findByTestId(
        "dossier-arm-scenario-alerts-btn",
      );
      const copyScenariosBtn = screen.getByTestId(
        "dossier-copy-scenarios-btn",
      );

      // Idle states: solid opaque borders/surfaces, zero color-mix
      expect(armBtn.className).toContain("bg-[#fef9eb]");
      expect(armBtn.className).toContain("dark:bg-[#241d0c]");
      expect(armBtn.getAttribute("style")).toBeNull();
      expect(copyScenariosBtn.className).toContain("border-[#d4b054]");
      expect(copyScenariosBtn.className).toContain("dark:border-[#6e5415]");
      expect(copyScenariosBtn.getAttribute("style")).toBeNull();

      // Armed state
      fireEvent.click(armBtn);
      expect(armBtn).toHaveAttribute("data-armed", "true");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(armBtn.className).toContain(token);
      }
      expect(armBtn.getAttribute("style")).toBeNull();

      // Copied state
      fireEvent.click(copyScenariosBtn);
      await waitFor(() => {
        expect(copyScenariosBtn).toHaveAttribute("data-copied", "true");
      });
      expect(copyScenariosBtn.className).toContain("border-emerald-300");
      expect(copyScenariosBtn.className).toContain("dark:border-emerald-800");
      expect(copyScenariosBtn.getAttribute("style") ?? "").not.toContain(
        "color-mix",
      );

      assertZeroColorMixAndGlassInDom(container);
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  // 4
  it("4. styles header toolbar actions and per-section Copy Section cleanly with solid opaque surfaces and zero color-mix", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      const { container } = renderDossier(
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
      );

      const memoBtn = await screen.findByTestId("dossier-copy-exec-memo");
      const saveBtn = screen.getByTestId("dossier-save-note-btn");
      const pinBtn = screen.getByTestId("dossier-pin-btn");
      const tradePlanLink = screen.getByTestId("dossier-open-trade-plan-btn");
      const copySecBtn = screen.getByTestId(
        "dossier-copy-section-executive-summary",
      );

      expect(tradePlanLink.className).toContain("border-[#d4b054]");
      expect(tradePlanLink.className).toContain("dark:border-[#6e5415]");
      expect(tradePlanLink.getAttribute("style")).toBeNull();

      fireEvent.click(memoBtn);
      await waitFor(() => {
        expect(memoBtn).toHaveTextContent(/Memo copied/i);
      });
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(memoBtn.className).toContain(token);
      }

      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(saveBtn.className).toContain(token);
      }

      fireEvent.click(pinBtn);
      expect(pinBtn).toHaveAttribute("data-pinned", "true");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(pinBtn.className).toContain(token);
      }

      fireEvent.click(copySecBtn);
      await waitFor(() => {
        expect(copySecBtn).toHaveTextContent(/Copied/i);
      });
      expect(copySecBtn.className).toContain("border-emerald-300");
      expect(copySecBtn.className).toContain("dark:border-emerald-800");

      assertZeroColorMixAndGlassInDom(container);
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  // 5
  it("5. renders solid opaque Audit Proof tab badge (bg-slate-50 dark:bg-[#0f172a]) and Claim Verification filter highlights with zero /10|/15 and zero color-mix", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { container } = renderDossier(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const auditCount = await screen.findByTestId("dossier-audit-tab-count");
    expect(auditCount).toHaveTextContent("1/2");
    expect(auditCount.className).toContain("bg-slate-50");
    expect(auditCount.className).toContain("dark:bg-[#0f172a]");
    expect(auditCount.className).not.toContain("/10");
    expect(auditCount.className).not.toContain("/15");

    fireEvent.click(
      screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }),
    );

    const warningFilter = await screen.findByTestId(
      "dossier-claims-filter-warning",
    );
    fireEvent.click(warningFilter);
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(warningFilter.className).toContain(token);
    }
    expect(screen.getAllByTestId("dossier-audit-claim-row")).toHaveLength(1);

    const askBtn = screen.getByTestId("dossier-ask-claims-btn");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(askBtn.className).toContain(token);
    }

    assertZeroColorMixAndGlassInDom(container);
  });

  // 6
  it("6. highlights section keyword search count pill and zero-match Clear Search CTA in solid brushed-gold with zero color-mix", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { container } = renderDossier(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const input = await screen.findByTestId("dossier-section-search-input");
    fireEvent.change(input, { target: { value: "SMA50" } });

    const countPill = screen.getByTestId("dossier-section-search-count");
    expect(countPill).toHaveTextContent("Matching 1 of 3 sections");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(countPill.className).toContain(token);
    }

    fireEvent.change(input, { target: { value: "nonexistent-signal-xyz" } });
    const resetBtn = screen.getByTestId("dossier-section-search-reset-btn");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(resetBtn.className).toContain(token);
    }

    assertZeroColorMixAndGlassInDom(container);

    fireEvent.click(resetBtn);
    expect(countPill).toHaveTextContent("3 sections");
  });

  // 7
  it("7. renders HKEX 0700.HK dossier in HK$ and snaps scenario alerts onto Rule 501 ticks with zero color-mix", async () => {
    const hkDossier = makeDossier({
      ticker: "0700.HK",
      executive_summary:
        "Tencent Holdings (0700.HK) sustains buyback support above HK$374.20.",
      scenarios: [
        {
          case: "Bull",
          probability_pct: 40,
          target_price: 440.87,
          expected_return_pct: 13.5,
          trigger: "WeChat ad expansion.",
          invalidation: "Close below HK$374.20.",
        },
        {
          case: "Base",
          probability_pct: 40,
          target_price: 409.76,
          expected_return_pct: 5.5,
          trigger: "Steady domestic gaming.",
          invalidation: "Close below HK$372.00.",
        },
        {
          case: "Bear",
          probability_pct: 20,
          target_price: 350.17,
          expected_return_pct: -9.84,
          trigger: "Macro contraction.",
          invalidation: "Reclaim HK$410.00.",
        },
      ],
      raw_data_locker: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [],
        filings: [],
        news_macro: [],
      },
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(hkDossier);

    const { container } = renderDossier(
      <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />,
    );

    expect(
      await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    const armBtn = screen.getByTestId("dossier-arm-scenario-alerts-btn");
    fireEvent.click(armBtn);

    const stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(2);
    for (const rule of stored) {
      expect(rule.currencyPrefix).toBe("HK$");
      expect(isValidHkexTick(rule.price)).toBe(true);
    }

    assertZeroColorMixAndGlassInDom(container);
  });

  // 8
  it("8. enforces mobile 390×844 wrap classes and strictly zero nested interactives across both Report and Audit tabs", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { container } = renderDossier(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const toc = await screen.findByTestId("dossier-section-toc");
    expect(toc.className).toContain("min-w-0");
    expect(toc.className).toContain("max-w-full");
    expect(toc.className).toContain("flex-wrap");

    const searchBar = screen.getByTestId("dossier-section-search-bar");
    expect(searchBar.className).toContain("min-w-0");
    expect(searchBar.className).toContain("max-w-full");

    assertZeroNestedInteractives(container);
    assertZeroColorMixAndGlassInDom(container);

    fireEvent.click(
      screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }),
    );
    await screen.findByText("Claim-by-Claim Verification Table");

    const filterGroup = screen.getByTestId("dossier-claims-filter-group");
    expect(filterGroup.className).toContain("min-w-0");
    expect(filterGroup.className).toContain("max-w-full");
    expect(filterGroup.className).toContain("flex-wrap");

    assertZeroNestedInteractives(container);
    assertZeroColorMixAndGlassInDom(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. DisciplineHeatmapCard — Solid Stepped Gold & Interactive Polish (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("DisciplineHeatmapCard — solid stepped gold palette & interactive polish", () => {
  // 9
  it("9. renders solid stepped gold intensity levels 0, 1, 2, 3 across heatmap cells and legend with zero color-mix", () => {
    recordDailyDisciplineProgress("2026-12-22", 1); // Level 1
    recordDailyDisciplineProgress("2026-12-23", 2); // Level 2
    recordDailyDisciplineProgress("2026-12-25", 3); // Level 3

    const { container } = render(
      <DisciplineHeatmapCard todayHktKey={TODAY_HKT} />,
    );

    const cell0 = screen.getByTestId("heatmap-cell-2026-12-20");
    const cell1 = screen.getByTestId("heatmap-cell-2026-12-22");
    const cell2 = screen.getByTestId("heatmap-cell-2026-12-23");
    const cell3 = screen.getByTestId("heatmap-cell-2026-12-25");

    expect(cell0).toHaveAttribute("data-level", "0");
    expect(cell0.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(cell0.className).toContain("border-[var(--al-outline)]");

    expect(cell1).toHaveAttribute("data-level", "1");
    for (const token of HEATMAP_LEVEL_1_TOKENS) {
      expect(cell1.className).toContain(token);
    }

    expect(cell2).toHaveAttribute("data-level", "2");
    for (const token of HEATMAP_LEVEL_2_TOKENS) {
      expect(cell2.className).toContain(token);
    }

    expect(cell3).toHaveAttribute("data-level", "3");
    expect(cell3.className).toContain("bg-[var(--al-gold)]");
    expect(cell3.className).toContain("border-[var(--al-gold)]");

    assertZeroColorMixAndGlassInDom(container);
  });

  // 10
  it("10. updates interactive day-cell click inspector cleanly across rest, partial, and complete cells with solid opaque readout", () => {
    recordDailyDisciplineProgress("2026-12-22", 1);
    recordDailyDisciplineProgress("2026-12-23", 2);
    recordDailyDisciplineProgress("2026-12-25", 3);

    const { container } = render(
      <DisciplineHeatmapCard todayHktKey={TODAY_HKT} />,
    );

    const inspector = screen.getByTestId("heatmap-day-inspector");
    expect(inspector.className).toContain("bg-slate-50");
    expect(inspector.className).toContain("dark:bg-[#1e293b]");
    expect(inspector).toHaveTextContent(
      "2026-12-25 (Today) · 3/3 steps completed · Full Sleep-Well Day",
    );

    const restCell = screen.getByTestId("heatmap-cell-2026-12-20");
    fireEvent.click(restCell);
    expect(restCell).toHaveAttribute("aria-selected", "true");
    expect(restCell.className).toContain("ring-[var(--al-gold)]");
    expect(inspector).toHaveTextContent("2026-12-20 · 0/3 steps · Rest day");

    const partialCell = screen.getByTestId("heatmap-cell-2026-12-23");
    fireEvent.click(partialCell);
    expect(partialCell).toHaveAttribute("aria-selected", "true");
    expect(inspector).toHaveTextContent(
      "2026-12-23 · 2/3 steps logged · Partial check-in",
    );

    fireEvent.click(screen.getByTestId("heatmap-jump-today-btn"));
    expect(inspector).toHaveTextContent(
      "2026-12-25 (Today) · 3/3 steps completed · Full Sleep-Well Day",
    );

    assertZeroColorMixAndGlassInDom(container);
  });

  // 11
  it("11. switches 7d / 14d / 30d window zoom brushed-gold pills cleanly and keeps zero color-mix across all presets", () => {
    recordDailyDisciplineProgress("2026-12-21", 1);
    recordDailyDisciplineProgress("2026-12-23", 2);
    recordDailyDisciplineProgress("2026-12-25", 3);

    const { container } = render(
      <DisciplineHeatmapCard todayHktKey={TODAY_HKT} />,
    );

    for (const preset of HEATMAP_WINDOW_PRESETS) {
      const btn = screen.getByTestId(`heatmap-window-${preset}`);
      fireEvent.click(btn);

      expect(btn).toHaveAttribute("aria-pressed", "true");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(btn.className).toContain(token);
      }
      expect(screen.getAllByRole("gridcell")).toHaveLength(preset);
      assertZeroColorMixAndGlassInDom(container);
    }
  });

  // 12
  it("12. advances Mon–Fri 5-day market goal bar from 4/5 to solid emerald 5/5 Goal Met via Mark Today Done", () => {
    for (const key of [
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
    ]) {
      recordDailyDisciplineProgress(key, 3);
    }

    const { container } = render(
      <DisciplineHeatmapCard todayHktKey={TODAY_HKT} />,
    );

    const goalBar = screen.getByTestId("heatmap-weekly-goal-bar");
    expect(goalBar).toHaveAttribute("data-week-met", "false");
    expect(goalBar).toHaveTextContent("This Week (Mon–Fri) · 4 / 5 market days");
    expect(screen.getByTestId("heatmap-weekly-goal-status")).toHaveTextContent(
      "1 left",
    );

    const markTodayBtn = screen.getByTestId("heatmap-quick-log-today-btn");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(markTodayBtn.className).toContain(token);
    }

    fireEvent.click(markTodayBtn);

    expect(goalBar).toHaveAttribute("data-week-met", "true");
    expect(goalBar).toHaveTextContent("This Week (Mon–Fri) · 5 / 5 market days");
    const status = screen.getByTestId("heatmap-weekly-goal-status");
    expect(status).toHaveTextContent("Goal Met");
    expect(status.textContent).not.toContain("✓");
    expect(status.querySelectorAll("svg")).toHaveLength(1);
    expect(status.className).toContain("bg-emerald-50");
    expect(status.className).toContain("dark:bg-[#0f2922]");

    assertZeroColorMixAndGlassInDom(container);
  });

  // 13
  it("13. supports 1-click Log 3/3 and Clear Day backfill on inspected past cells with live streak & goal sync", () => {
    recordDailyDisciplineProgress("2026-12-21", 3);
    recordDailyDisciplineProgress("2026-12-23", 3);
    recordDailyDisciplineProgress("2026-12-24", 3);
    recordDailyDisciplineProgress("2026-12-25", 3);

    const { container } = render(
      <DisciplineHeatmapCard todayHktKey={TODAY_HKT} />,
    );

    // Pin missed Tuesday 2026-12-22 -> Log 3/3 in solid brushed-gold
    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-22"));
    const toggleBtn = screen.getByTestId("heatmap-toggle-day-btn");
    expect(toggleBtn).toHaveTextContent("Log 3/3");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(toggleBtn.className).toContain(token);
    }

    fireEvent.click(toggleBtn);
    expect(getDisciplineHistory()["2026-12-22"]).toMatchObject({
      stepsDone: 3,
      completed: true,
    });
    expect(screen.getByTestId("heatmap-cell-2026-12-22")).toHaveAttribute(
      "data-level",
      "3",
    );
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("5d");
    expect(screen.getByTestId("heatmap-weekly-goal-bar")).toHaveAttribute(
      "data-week-met",
      "true",
    );

    // Clear Day drops cell back to Level 0 & updates streak live
    expect(toggleBtn).toHaveTextContent("Clear Day");
    fireEvent.click(toggleBtn);
    expect(screen.getByTestId("heatmap-cell-2026-12-22")).toHaveAttribute(
      "data-level",
      "0",
    );
    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("3d");
    expect(screen.getByTestId("heatmap-weekly-goal-bar")).toHaveAttribute(
      "data-week-met",
      "false",
    );

    assertZeroColorMixAndGlassInDom(container);
  });

  // 14
  it("14. renders unlocked discipline milestone cards and Unlocked pills with solid brushed-gold Light/Dark classes and zero color-mix", () => {
    for (const key of [
      "2026-12-19",
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
    ]) {
      recordDailyDisciplineProgress(key, 3);
    }

    const { container } = render(
      <DisciplineHeatmapCard todayHktKey={TODAY_HKT} />,
    );

    const spark3 = screen.getByTestId("discipline-milestone-spark3");
    const week7 = screen.getByTestId("discipline-milestone-week7");
    const iron14 = screen.getByTestId("discipline-milestone-iron14");

    for (const unlockedCard of [spark3, week7]) {
      expect(unlockedCard).toHaveAttribute("data-unlocked", "true");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(unlockedCard.className).toContain(token);
      }
      const pill = within(unlockedCard).getByText("Unlocked");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(pill.className).toContain(token);
      }
    }

    expect(iron14).toHaveAttribute("data-unlocked", "false");
    expect(iron14.className).toContain("bg-white");
    expect(iron14.className).toContain("dark:bg-[#161e2e]");

    assertZeroColorMixAndGlassInDom(container);
  });

  // 15
  it("15. renders Copy Streak Brief and Share Streak confirmation states in solid opaque emerald with zero color-mix", async () => {
    recordDailyDisciplineProgress("2026-12-24", 3);
    recordDailyDisciplineProgress("2026-12-25", 3);

    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(
      shareCardExport,
      "downloadDisciplineStreakShareCardPng",
    ).mockResolvedValue(true);

    const { container } = render(
      <DisciplineHeatmapCard todayHktKey={TODAY_HKT} />,
    );

    const copyBtn = screen.getByTestId("heatmap-copy-brief-btn");
    const shareBtn = screen.getByTestId("discipline-share-streak-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied Brief");
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("dark:bg-[#0f2922]");

    await act(async () => {
      fireEvent.click(shareBtn);
      await Promise.resolve();
    });
    expect(shareBtn).toHaveTextContent(/Saved PNG/i);
    expect(shareBtn.className).toContain("border-emerald-300");
    expect(shareBtn.className).toContain("dark:border-emerald-800");
    expect(shareBtn.getAttribute("style") ?? "").not.toContain("color-mix");

    assertZeroColorMixAndGlassInDom(container);
  });

  // 16
  it("16. enforces mobile 390×844 wrap safety, zero nested interactives, and zero color-mix across DisciplineHeatmapCard", () => {
    recordDailyDisciplineProgress("2026-12-22", 1);
    recordDailyDisciplineProgress("2026-12-23", 2);
    recordDailyDisciplineProgress("2026-12-24", 3);
    recordDailyDisciplineProgress("2026-12-25", 3);

    const { container } = render(
      <DisciplineHeatmapCard todayHktKey={TODAY_HKT} />,
    );

    const card = screen.getByTestId("discipline-heatmap-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).toContain("overflow-hidden");

    const zoomGroup = screen.getByTestId("heatmap-window-group");
    expect(zoomGroup.className).toContain("min-w-0");
    expect(zoomGroup.className).toContain("max-w-full");
    expect(zoomGroup.className).toContain("flex-wrap");

    const inspector = screen.getByTestId("heatmap-day-inspector");
    expect(inspector.className).toContain("min-w-0");
    expect(inspector.className).toContain("max-w-full");
    expect(inspector.className).toContain("flex-wrap");

    assertZeroNestedInteractives(container);
    assertZeroColorMixAndGlassInDom(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. Static Source Hygiene Guards on BOTH Components (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Static source hygiene guards — FullResearchDossierPanel & DisciplineHeatmapCard", () => {
  // 17
  it("17. enforces 0 background.*color-mix, 0 bg-[color-mix, and 0 color-mix( across BOTH source files", () => {
    for (const [label, filePath] of [
      ["FullResearchDossierPanel.tsx", DOSSIER_PATH],
      ["DisciplineHeatmapCard.tsx", HEATMAP_PATH],
    ] as const) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped, `${label}: background.*color-mix`).not.toMatch(
        BACKGROUND_COLOR_MIX_RE,
      );
      expect(stripped, `${label}: bg-[color-mix`).not.toMatch(
        BG_COLOR_MIX_CLASS_RE,
      );
      expect(stripped, `${label}: any color-mix(`).not.toContain("color-mix(");
    }
  });

  // 18
  it("18. enforces 0 .al-glass, 0 backdrop-blur, 0 /10|/15|/20 opacity washes, and 0 dark:bg-*-950/ across BOTH source files", () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}\\b`);

    for (const [label, filePath] of [
      ["FullResearchDossierPanel.tsx", DOSSIER_PATH],
      ["DisciplineHeatmapCard.tsx", HEATMAP_PATH],
    ] as const) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped, `${label}: glass`).not.toMatch(glassRe);
      expect(stripped, `${label}: blur`).not.toMatch(blurRe);
      expect(stripped, `${label}: /10|/15|/20`).not.toMatch(
        SLASH_ALPHA_10_15_20_RE,
      );
      expect(stripped, `${label}: dark:bg-*-950/`).not.toMatch(
        DARK_TRANSLUCENT_950_RE,
      );
    }
  });

  // 19
  it("19. locks required solid opaque Light/Dark editorial surfaces and stepped gold tokens in BOTH components", () => {
    const dossierSource = stripTsxComments(
      fs.readFileSync(DOSSIER_PATH, "utf8"),
    );
    expect(dossierSource).toContain("bg-[#fef9eb]");
    expect(dossierSource).toContain("dark:bg-[#241d0c]");
    expect(dossierSource).toContain("bg-slate-50");
    expect(dossierSource).toContain("dark:bg-[#0f172a]");

    const heatmapSource = stripTsxComments(
      fs.readFileSync(HEATMAP_PATH, "utf8"),
    );
    expect(heatmapSource).toContain(
      "bg-[#fef9eb] border border-[#e6cc80] dark:bg-[#241d0c] dark:border-[#6e5415]",
    );
    expect(heatmapSource).toContain(
      "bg-[#f6e09e] border border-[var(--al-gold)] dark:bg-[#3f2f0d] dark:border-[var(--al-gold)]",
    );
    expect(heatmapSource).toContain(
      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
    );
  });

  // 20
  it("20. enforces 0 private host paths, 0 duplicate checkmarks, and 0 setState inside useEffect across BOTH components and this suite", () => {
    for (const [label, filePath] of [
      ["FullResearchDossierPanel.tsx", DOSSIER_PATH],
      ["DisciplineHeatmapCard.tsx", HEATMAP_PATH],
      ["dossier-and-heatmap-solid-opaque-polish.test.tsx", SELF_TEST_PATH],
    ] as const) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, `${label}: win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label}: mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label}: home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw, `${label}: handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${label}: double check`).not.toContain(DOUBLE_CHECK);
    }

    for (const [label, filePath] of [
      ["FullResearchDossierPanel.tsx", DOSSIER_PATH],
      ["DisciplineHeatmapCard.tsx", HEATMAP_PATH],
    ] as const) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      for (const body of extractUseEffectBodies(stripped)) {
        expect(body, `${label}: setState inside useEffect`).not.toMatch(
          /\bset[A-Z]\w*\s*\(/,
        );
      }
    }
  });
});
