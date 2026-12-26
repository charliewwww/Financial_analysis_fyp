/**
 * Cycle 206 — Track 206C (`253rd` Vitest Suite, 20 focused tests):
 * `SectorPulse` & `SupplyChainGraph` Concise Copy, Solid Brushed-Gold Active Contrast
 * & Zero-Nested-Interactive Polish:
 * - `SectorPulse`: crisp 4–8 word helper/empty copy, high-contrast Light/Dark brushed-gold
 *   active sort/book/compare pills, interactive sort/book/copy flows, solid opaque Light/Dark
 *   surfaces, mobile `390×844` wrap safety (`min-w-0 max-w-full flex-wrap`), and `al-print-hide print:hidden`
 * - `SupplyChainGraph`: concise 4–8 word legend & empty copy, solid brushed-gold active layer
 *   & ripple-direction pills, keyboard/click selection & jump chips, solid opaque canvas/HUD
 *   with mobile scroll/wrap safety & print hygiene
 * - Combined DOM + source guards: zero nested interactive controls (`a button, button a`),
 *   zero `.al-glass`, zero `backdrop-blur`, zero `setState` in `useEffect`, zero duplicate
 *   checkmarks, and zero private paths/handles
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SectorPulse,
  SectorPulseCard,
} from "@/components/SectorPulse";
import {
  SupplyChainGraph,
  type GraphFlow,
  type GraphLayer,
} from "@/components/SupplyChainGraph";
import * as api from "@/lib/api";
import type { MarketSectorsResponse, SectorRead } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";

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

const GOLD_ACTIVE_PILL_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const COMPONENT_FILES = [
  "../components/SectorPulse.tsx",
  "../components/SupplyChainGraph.tsx",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");

function countWords(text: string | null | undefined): number {
  const cleaned = (text ?? "").replace(/[—–·→←↗]/g, " ").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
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

function assertGoldActiveClasses(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of GOLD_ACTIVE_PILL_CLASSES) {
    expect(cls).toContain(token);
  }
}

function assertZeroGlassOrBlurInDom(container: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
  for (const el of [container, ...Array.from(container.querySelectorAll("*"))]) {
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

function makeSector(overrides: Partial<SectorRead> = {}): SectorRead {
  return {
    id: "ai-semis",
    name: "AI & Semiconductors",
    instrument: {
      ticker: "SMH",
      name: "VanEck Semiconductor ETF",
      price: 254.8,
      change_1w_pct: 3.45,
      change_1m_pct: 8.12,
    },
    cap_weighted_change_1w_pct: 4.18,
    breadth: { advancers: 8, decliners: 2, total: 10 },
    constituent_count: 10,
    top_movers: [
      { ticker: "NVDA", price: 196.4, change_1w_pct: 6.25, market_cap: 3_200e9 },
      { ticker: "AVGO", price: 221.1, change_1w_pct: 4.1, market_cap: 1_040e9 },
    ],
    bottom_movers: [
      { ticker: "INTC", price: 21.5, change_1w_pct: -4.8, market_cap: 92e9 },
    ],
    ...overrides,
  };
}

function makeUsSectors(): SectorRead[] {
  return [
    makeSector({
      id: "energy",
      name: "Energy & Power",
      instrument: {
        ticker: "XLE",
        name: "Energy Select Sector SPDR",
        price: 92.4,
        change_1w_pct: 1.05,
        change_1m_pct: 3.1,
      },
      cap_weighted_change_1w_pct: 1.2,
      breadth: { advancers: 9, decliners: 1, total: 10 },
      top_movers: [
        { ticker: "XOM", price: 118.2, change_1w_pct: 2.1, market_cap: 520e9 },
      ],
      bottom_movers: [
        { ticker: "SLB", price: 42.6, change_1w_pct: -1.1, market_cap: 61e9 },
      ],
    }),
    makeSector(),
    makeSector({
      id: "cloud-software",
      name: "Cloud & Software",
      instrument: {
        ticker: "IGV",
        name: "iShares Expanded Tech-Software ETF",
        price: 98.4,
        change_1w_pct: -1.15,
        change_1m_pct: 2.3,
      },
      cap_weighted_change_1w_pct: -0.85,
      breadth: { advancers: 3, decliners: 7, total: 10 },
      top_movers: [
        { ticker: "PLTR", price: 82.1, change_1w_pct: 5.1, market_cap: 185e9 },
      ],
      bottom_movers: [
        { ticker: "CRM", price: 292.0, change_1w_pct: -3.2, market_cap: 280e9 },
      ],
    }),
  ];
}

function makeHkSectors(): SectorRead[] {
  return [
    makeSector({
      id: "hk-tech",
      name: "Hang Seng Tech",
      instrument: {
        ticker: "3033.HK",
        name: "CSOP Hang Seng TECH Index ETF",
        price: 5.42,
        change_1w_pct: 2.15,
        change_1m_pct: 5.8,
      },
      cap_weighted_change_1w_pct: 2.85,
      breadth: { advancers: 5, decliners: 5, total: 10 },
      top_movers: [
        { ticker: "700.HK", price: 412.6, change_1w_pct: 4.5, market_cap: 3_800e9 },
      ],
      bottom_movers: [
        { ticker: "9988.HK", price: 96.4, change_1w_pct: -2.4, market_cap: 1_850e9 },
      ],
    }),
    makeSector({
      id: "hk-financials",
      name: "HK Financials",
      instrument: {
        ticker: "2800.HK",
        name: "Tracker Fund of Hong Kong",
        price: 21.4,
        change_1w_pct: 0.9,
        change_1m_pct: 2.4,
      },
      cap_weighted_change_1w_pct: 1.15,
      breadth: { advancers: 7, decliners: 3, total: 10 },
      top_movers: [
        { ticker: "1299.HK", price: 66.2, change_1w_pct: 2.3, market_cap: 740e9 },
      ],
      bottom_movers: [
        { ticker: "0005.HK", price: 78.2, change_1w_pct: -0.9, market_cap: 1_450e9 },
      ],
    }),
  ];
}

const GRAPH_LAYERS: GraphLayer[] = [
  {
    name: "Lithography",
    color: "#64748b",
    nodes: [
      { id: "SILICON", name: "Ultra-Pure Silicon", hasCompany: false },
      { id: "ASML", name: "ASML Holding", hasCompany: true },
    ],
  },
  {
    name: "Foundry & Memory",
    color: "#5a7ea6",
    nodes: [
      { id: "TSM", name: "TSMC", hasCompany: true },
      { id: "MU", name: "Micron Technology", hasCompany: true },
    ],
  },
  {
    name: "AI Silicon",
    color: "#b8860b",
    nodes: [
      { id: "NVDA", name: "NVIDIA", hasCompany: true },
      { id: "ISO_NODE", name: "Standalone Node", hasCompany: true },
    ],
  },
  {
    name: "Hyperscalers",
    color: "#5c8a72",
    nodes: [
      { id: "MSFT", name: "Microsoft", hasCompany: true },
      { id: "0700.HK", name: "Tencent Holdings", hasCompany: true },
    ],
  },
];

const GRAPH_FLOWS: GraphFlow[] = [
  { from: "SILICON", to: "TSM", label: "300mm wafers", value: 4 },
  { from: "ASML", to: "TSM", label: "EUV lithography", value: 9 },
  { from: "TSM", to: "NVDA", label: "3nm foundry & CoWoS", value: 10 },
  { from: "MU", to: "NVDA", label: "HBM3E memory", value: 8 },
  { from: "NVDA", to: "MSFT", label: "Blackwell racks", value: 10 },
  { from: "NVDA", to: "0700.HK", label: "Inference clusters", value: 6 },
];

function renderSectorPulse() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <SectorPulse />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function getCardOrder(container: HTMLElement): string[] {
  const grid = within(container).getByTestId("sector-pulse-grid");
  return Array.from(
    grid.querySelectorAll<HTMLElement>('[data-testid^="sector-pulse-card-"]'),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("sector-pulse-card-", ""),
  );
}

function resetAll() {
  clearPortfolioState();
  clearPinnedTickers();
  window.localStorage.clear();
}

beforeEach(() => {
  resetAll();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  resetAll();
});

// ── 1. SectorPulse Concise Copy, Brushed-Gold Contrast & Hygiene (9 tests) ───

describe("SectorPulse concise copy, solid brushed-gold contrast & mobile/print hygiene", () => {
  it("1. renders crisp 4–8 word empty-state copy and concise error-state messaging", async () => {
    vi.spyOn(api, "fetchMarketSectors")
      .mockResolvedValueOnce({
        market: { id: "us", name: "United States", currency: "USD" },
        sectors: [],
      })
      .mockRejectedValueOnce(new Error("Sector feed offline"));

    const emptyView = renderSectorPulse();
    const status = await screen.findByRole("status");
    const titleText = "No sectors configured for this market";
    const detailText = "Switch market or refresh live sector data.";

    expect(status).toHaveTextContent(titleText);
    expect(status).toHaveTextContent(detailText);
    expect(countWords(titleText)).toBeGreaterThanOrEqual(4);
    expect(countWords(titleText)).toBeLessThanOrEqual(8);
    expect(countWords(detailText)).toBeGreaterThanOrEqual(4);
    expect(countWords(detailText)).toBeLessThanOrEqual(8);
    emptyView.unmount();

    renderSectorPulse();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Failed to load sector data");
    expect(alert).toHaveTextContent("Sector feed offline");
    expect(countWords("Failed to load sector data")).toBeLessThanOrEqual(8);
  });

  it("2. renders concise metric chip labels, preserves null-price fallback, and styles gold breadth text with high Light/Dark contrast", () => {
    const { rerender } = render(
      <SectorPulseCard
        sector={makeSector({
          id: "gold-tier",
          breadth: { advancers: 5, decliners: 5, total: 10 },
        })}
      />,
    );

    const card = screen.getByTestId("sector-pulse-card-gold-tier");
    expect(card).toHaveTextContent("Index / ETF · 1W");
    expect(card).toHaveTextContent("Cap-weighted · 1W");
    expect(card).toHaveTextContent("Market-cap weighted");
    expect(card).toHaveTextContent("Level 254.8");
    expect(card.textContent).not.toContain("Cap-weighted basket");

    const breadthBar = screen.getByTestId("sector-pulse-breadth-bar-gold-tier");
    const pctLabel = within(breadthBar).getByText("50% advancing");
    expect(pctLabel.className).toContain("text-[#7c5a00]");
    expect(pctLabel.className).toContain("dark:text-[#f5d57a]");

    rerender(
      <SectorPulseCard
        sector={makeSector({
          id: "null-price",
          instrument: {
            ticker: "SMH",
            name: "VanEck Semiconductor ETF",
            price: null,
            change_1w_pct: null,
            change_1m_pct: null,
          },
        })}
      />,
    );
    expect(screen.getByTestId("sector-pulse-card-null-price")).toHaveTextContent(
      "the sector instrument",
    );
  });

  it("3. applies exact solid Light/Dark brushed-gold active contrast to sort pills and reorders cards deterministically", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectors(),
    });

    const { container } = renderSectorPulse();
    await screen.findByTestId("sector-pulse-toolbar");

    const defaultBtn = screen.getByTestId("sector-pulse-sort-default");
    const perfBtn = screen.getByTestId("sector-pulse-sort-perf_1w");
    const breadthBtn = screen.getByTestId("sector-pulse-sort-breadth");

    assertGoldActiveClasses(defaultBtn);
    expect(perfBtn.className).toContain("bg-white");
    expect(perfBtn.className).toContain("dark:bg-[#161e2e]");

    fireEvent.click(perfBtn);
    assertGoldActiveClasses(perfBtn);
    expect(defaultBtn.className).not.toContain("bg-[#fef9eb]");
    expect(getCardOrder(container)).toEqual([
      "ai-semis",
      "energy",
      "cloud-software",
    ]);

    fireEvent.click(breadthBtn);
    assertGoldActiveClasses(breadthBtn);
    expect(perfBtn.className).not.toContain("bg-[#fef9eb]");
    expect(getCardOrder(container)).toEqual([
      "energy",
      "ai-semis",
      "cloud-software",
    ]);
  });

  it("4. activates My Book (N) with brushed-gold Light/Dark contrast, HKEX canonical matching, Book Breadth update, and tick audio", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      sectors: makeHkSectors(),
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 300,
      avgCost: 360,
      currency: "HKD",
    });

    const { container } = renderSectorPulse();
    const bookBtn = await screen.findByTestId("sector-pulse-book-filter");
    expect(bookBtn).toHaveTextContent("My Book (1)");
    expect(bookBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(bookBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(bookBtn).toHaveAttribute("aria-pressed", "true");
    assertGoldActiveClasses(bookBtn);
    expect(getCardOrder(container)).toEqual(["hk-tech"]);
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "Showing 1 of 2 sectors",
    );
  });

  it("5. executes Copy Pulse with single-SVG emerald confirmation (zero literal ✓) and resets on sort change or 2000ms timer", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectors(),
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSectorPulse();
    const copyBtn = await screen.findByTestId("sector-pulse-copy-btn");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0][0]).toContain(
      "# MarketPulse Sector Rotation Brief — US",
    );
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent).toBe("Copied Pulse");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("dark:bg-emerald-500");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.textContent).toBe("Copy Pulse");

    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    fireEvent.click(screen.getByTestId("sector-pulse-sort-perf_1w"));
    expect(copyBtn).toHaveAttribute("data-copied", "false");
  });

  it("6. styles Compare leader-vs-laggard link with brushed-gold contrast & print hiding, and keeps mover badges non-nested with zero currency leaks", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 20,
      avgCost: 132.5,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 25000, idleCashHkd: 80000 });
    togglePinnedTicker("NVDA");

    const { container } = render(<SectorPulseCard sector={makeSector()} />);
    const compareLink = screen.getByTestId("sector-pulse-compare-ai-semis");
    assertGoldActiveClasses(compareLink);
    expect(compareLink.className).toContain("al-print-hide");
    expect(compareLink.className).toContain("print:hidden");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=INTC",
    );

    const nvdaMover = screen.getByTestId("sector-pulse-mover-NVDA");
    expect(within(nvdaMover).getByTestId("sector-pulse-in-book-NVDA")).toHaveTextContent(
      "In Book",
    );
    expect(within(nvdaMover).getByTestId("sector-pulse-pinned-NVDA")).toHaveTextContent(
      "★",
    );
    assertZeroNestedInteractives(container);
    expect(container.textContent).not.toContain("$");
    expect(container.textContent).not.toContain("25000");
    expect(container.textContent).not.toContain("132.5");
  });

  it("7. enforces solid opaque Light/Dark surfaces and 390×844 mobile wrap/clamp classes across toolbar, summary strip, and cards", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectors(),
    });

    renderSectorPulse();
    const toolbar = await screen.findByTestId("sector-pulse-toolbar");
    const summary = screen.getByTestId("sector-rotation-summary");
    const grid = screen.getByTestId("sector-pulse-grid");
    const card = screen.getByTestId("sector-pulse-card-ai-semis");

    for (const surface of [toolbar, summary, card]) {
      expect(surface.className).toContain("bg-white");
      expect(surface.className).toContain("dark:bg-[#161e2e]");
      expect(surface.className).toContain("min-w-0");
      expect(surface.className).toContain("max-w-full");
    }

    expect(toolbar.className).toContain("flex-wrap");
    expect(summary.className).toContain("flex-wrap");
    expect(grid.className).toContain("min-w-0");
    expect(grid.className).toContain("max-w-full");

    for (const testId of [
      "sector-rotation-breadth",
      "sector-rotation-avg",
      "sector-rotation-leader",
      "sector-rotation-laggard",
    ]) {
      const readout = screen.getByTestId(testId);
      expect(readout.className).toContain("min-w-0");
      expect(readout.className).toContain("max-w-full");
    }
  });

  it("8. enforces al-print-hide print:hidden across all interactive controls in SectorPulse", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectors(),
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 130,
      currency: "USD",
    });

    renderSectorPulse();
    const toolbar = await screen.findByTestId("sector-pulse-toolbar");

    const printHiddenControls = [
      toolbar,
      screen.getByTestId("sector-pulse-sort-default"),
      screen.getByTestId("sector-pulse-sort-perf_1w"),
      screen.getByTestId("sector-pulse-sort-breadth"),
      screen.getByTestId("sector-pulse-book-filter"),
      screen.getByTestId("sector-pulse-copy-btn"),
      screen.getByTestId("sector-pulse-compare-ai-semis"),
    ];

    for (const el of printHiddenControls) {
      expect(el.className).toContain("al-print-hide");
      expect(el.className).toContain("print:hidden");
      expect(el.className).toContain("max-w-full");
    }
  });

  it("9. renders mobile-safe loading skeleton grid with zero forbidden glass/blur classes while pending", () => {
    vi.spyOn(api, "fetchMarketSectors").mockReturnValue(
      new Promise<MarketSectorsResponse>(() => {
        /* pending */
      }),
    );

    const { container } = renderSectorPulse();
    const loading = screen.getByTestId("sector-pulse-loading");
    expect(loading.className).toContain("min-w-0");
    expect(loading.className).toContain("max-w-full");
    expect(loading.children).toHaveLength(4);
    assertZeroGlassOrBlurInDom(container);
  });
});

// ── 2. SupplyChainGraph Concise Copy, Brushed-Gold Contrast & Interactions (7 tests) ─

describe("SupplyChainGraph concise copy, brushed-gold active contrast & mobile safety", () => {
  it("10. tightens graph legend to a crisp 4–8 word line with high-contrast Light/Dark gold accent and concise copy tooltip", () => {
    render(
      <SupplyChainGraph
        layers={GRAPH_LAYERS}
        flows={GRAPH_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const legend = screen.getByTestId("supply-chain-graph-legend");
    expect(legend).toHaveTextContent("Hover or select nodes to trace gold links.");
    expect(countWords(legend.textContent)).toBeGreaterThanOrEqual(4);
    expect(countWords(legend.textContent)).toBeLessThanOrEqual(8);
    expect(legend.textContent).not.toContain(". ");

    const goldSpan = within(legend).getByText("gold");
    expect(goldSpan.className).toContain("text-[#7c5a00]");
    expect(goldSpan.className).toContain("dark:text-[#f5d57a]");

    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");
    expect(copyBtn).toHaveAttribute("title", "Copy NVDA ripple map Markdown");
    expect(countWords(copyBtn.getAttribute("title"))).toBeLessThanOrEqual(6);
  });

  it("11. renders a crisp 4–8 word solid opaque empty state when layers are empty while keeping Copy Map disabled", () => {
    render(
      <SupplyChainGraph
        layers={[]}
        flows={[]}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    const empty = screen.getByTestId("supply-chain-graph-empty");
    expect(empty).toHaveAttribute("role", "status");
    expect(empty).toHaveTextContent("No supply chain layers mapped yet.");
    expect(countWords(empty.textContent)).toBeGreaterThanOrEqual(4);
    expect(countWords(empty.textContent)).toBeLessThanOrEqual(8);
    expect(empty.className).toContain("bg-white");
    expect(empty.className).toContain("dark:bg-[#161e2e]");
    expect(empty.className).toContain("min-w-0");
    expect(empty.className).toContain("max-w-full");

    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");
    expect(copyBtn).toBeDisabled();
    expect(copyBtn).toHaveAttribute("title", "Copy supply chain map Markdown");
  });

  it("12. renders brushed-gold active layer badge and SVG data-active-layer highlight for selected, hovered, and isolated nodes", () => {
    const findLayerGroup = (root: HTMLElement, name: string) =>
      Array.from(root.querySelectorAll("g[data-layer-name]")).find(
        (el) => el.getAttribute("data-layer-name") === name,
      ) ?? null;

    const { container, rerender } = render(
      <SupplyChainGraph
        layers={GRAPH_LAYERS}
        flows={GRAPH_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const activeLayerPill = screen.getByTestId("supply-chain-active-layer");
    expect(activeLayerPill).toHaveTextContent("AI Silicon");
    assertGoldActiveClasses(activeLayerPill);
    expect(findLayerGroup(container, "AI Silicon")).toHaveAttribute(
      "data-active-layer",
      "true",
    );
    expect(findLayerGroup(container, "Foundry & Memory")).toHaveAttribute(
      "data-active-layer",
      "false",
    );

    // Hovering TSM transiently shifts active layer highlight to Foundry & Memory
    fireEvent.mouseEnter(screen.getByTestId("sc-node-TSM"));
    expect(screen.getByTestId("supply-chain-active-layer")).toHaveTextContent(
      "Foundry & Memory",
    );
    expect(findLayerGroup(container, "Foundry & Memory")).toHaveAttribute(
      "data-active-layer",
      "true",
    );
    fireEvent.mouseLeave(screen.getByTestId("sc-node-TSM"));
    expect(screen.getByTestId("supply-chain-active-layer")).toHaveTextContent(
      "AI Silicon",
    );

    // Isolated node still surfaces brushed-gold active stage badge
    rerender(
      <SupplyChainGraph
        layers={GRAPH_LAYERS}
        flows={GRAPH_FLOWS}
        activeTicker="ISO_NODE"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByTestId("supply-chain-active-layer")).toHaveTextContent(
      "AI Silicon",
    );
  });

  it("13. switches ripple-direction pills with solid brushed-gold active contrast, filters SVG paths & jump chips, and syncs Copy Map", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <SupplyChainGraph
        layers={GRAPH_LAYERS}
        flows={GRAPH_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const allBtn = screen.getByTestId("supply-chain-dir-all");
    const upBtn = screen.getByTestId("supply-chain-dir-upstream");
    const downBtn = screen.getByTestId("supply-chain-dir-downstream");

    assertGoldActiveClasses(allBtn);
    expect(upBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(upBtn);
    assertGoldActiveClasses(upBtn);
    expect(upBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn.className).not.toContain("bg-[#fef9eb]");

    const hotPaths = Array.from(
      container.querySelectorAll<SVGPathElement>('svg path[data-hot="true"]'),
    ).map((p) => `${p.getAttribute("data-from")}->${p.getAttribute("data-to")}`);
    expect(hotPaths).toEqual(["TSM->NVDA", "MU->NVDA"]);
    expect(screen.getByTestId("sc-jump-TSM")).toBeInTheDocument();
    expect(screen.queryByTestId("sc-jump-MSFT")).not.toBeInTheDocument();

    fireEvent.click(downBtn);
    assertGoldActiveClasses(downBtn);
    await act(async () => {
      fireEvent.click(screen.getByTestId("supply-chain-graph-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0][0]).toContain("Downstream Customers Only");
    expect(copySpy.mock.calls[0][0]).toContain("| NVDA | 0700.HK |");
    expect(copySpy.mock.calls[0][0]).not.toContain("| TSM | NVDA |");
  });

  it("14. supports mouse click, Enter, and Space keyboard selection on company nodes while leaving external nodes non-interactive", () => {
    const onSelect = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={GRAPH_LAYERS}
        flows={GRAPH_FLOWS}
        activeTicker="NVDA"
        onSelect={onSelect}
      />,
    );

    const nvda = screen.getByTestId("sc-node-NVDA");
    const tsm = screen.getByTestId("sc-node-TSM");
    const silicon = screen.getByTestId("sc-node-SILICON");

    expect(nvda).toHaveAttribute("data-active", "true");
    expect(tsm).toHaveAttribute("data-active", "false");

    fireEvent.click(tsm);
    fireEvent.keyDown(tsm, { key: "Enter" });
    fireEvent.keyDown(tsm, { key: " " });
    expect(onSelect).toHaveBeenCalledTimes(3);
    expect(onSelect).toHaveBeenLastCalledWith("TSM");
    expect(soundSpy).toHaveBeenCalledTimes(3);

    // Focus/blur previews ripple state cleanly
    fireEvent.focus(tsm);
    expect(screen.getByTestId("supply-chain-graph-connections")).toHaveTextContent(
      "TSM: 2 upstream · 1 downstream",
    );
    fireEvent.blur(tsm);
    expect(screen.getByTestId("supply-chain-graph-connections")).toHaveTextContent(
      "NVDA: 2 upstream · 2 downstream",
    );

    // External raw-input node is non-tabbable and non-clickable
    expect(silicon).not.toHaveAttribute("tabindex");
    fireEvent.click(silicon);
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it("15. renders US and HKEX neighbor jump chips with tactile tick cue, brushed-gold hover, and print hiding", () => {
    const onSelect = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={GRAPH_LAYERS}
        flows={GRAPH_FLOWS}
        activeTicker="NVDA"
        onSelect={onSelect}
      />,
    );

    const hkJump = screen.getByTestId("sc-jump-0700.HK");
    expect(hkJump.className).toContain("al-print-hide");
    expect(hkJump.className).toContain("print:hidden");
    expect(hkJump.className).toContain("hover:bg-[#fef9eb]");
    expect(hkJump.className).toContain("dark:hover:bg-[#241d0c]");

    fireEvent.click(hkJump);
    expect(onSelect).toHaveBeenCalledWith("0700.HK");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("16. enforces solid opaque Light/Dark canvas & HUD, mobile 390×844 scroll/wrap classes, and print-hidden interactive controls", () => {
    render(
      <SupplyChainGraph
        layers={GRAPH_LAYERS}
        flows={GRAPH_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const root = screen.getByTestId("supply-chain-graph");
    const canvas = screen.getByTestId("supply-chain-graph-canvas");
    const hud = screen.getByTestId("supply-chain-graph-hud");
    const dirGroup = screen.getByTestId("supply-chain-direction-filter");
    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");
    const legend = screen.getByTestId("supply-chain-graph-legend");

    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");

    expect(canvas.className).toContain("overflow-x-auto");
    expect(canvas.className).toContain("bg-white");
    expect(canvas.className).toContain("dark:bg-[#161e2e]");
    expect(canvas.className).toContain("min-w-0");
    expect(canvas.className).toContain("max-w-full");

    expect(hud.className).toContain("bg-slate-50");
    expect(hud.className).toContain("dark:bg-[#0f172a]");
    expect(hud.className).toContain("min-w-0");
    expect(hud.className).toContain("max-w-full");
    expect(hud.className).toContain("flex-wrap");

    expect(dirGroup.className).toContain("al-print-hide");
    expect(dirGroup.className).toContain("print:hidden");
    expect(dirGroup.className).toContain("min-w-0");
    expect(dirGroup.className).toContain("max-w-full");
    expect(dirGroup.className).toContain("flex-wrap");

    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");
    expect(legend.className).toContain("min-w-0");
    expect(legend.className).toContain("max-w-full");
    expect(legend.className).toContain("break-words");
  });
});

// ── 3. Combined Cross-Component DOM & Source Craft / Privacy Guards (4 tests) ─

describe("Combined SectorPulse + SupplyChainGraph DOM & source craft guards", () => {
  it("17. enforces zero nested interactive controls (a button, button a) and zero duplicate checkmarks across both rendered components", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectors(),
    });
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 135,
      currency: "USD",
    });
    togglePinnedTicker("NVDA");

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SectorPulse />
          <SupplyChainGraph
            layers={GRAPH_LAYERS}
            flows={GRAPH_FLOWS}
            activeTicker="NVDA"
            onSelect={vi.fn()}
          />
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findByTestId("sector-pulse-toolbar");
    fireEvent.click(screen.getByTestId("sector-pulse-sort-perf_1w"));
    fireEvent.click(screen.getByTestId("sector-pulse-book-filter"));
    fireEvent.click(screen.getByTestId("supply-chain-dir-upstream"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("sector-pulse-copy-btn"));
      fireEvent.click(screen.getByTestId("supply-chain-graph-copy-btn"));
      await Promise.resolve();
    });

    assertZeroNestedInteractives(container);
    expect(container.textContent).not.toContain("✓");
  });

  it("18. enforces 100% zero .al-glass and zero backdrop-blur across both rendered DOMs and source files", async () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    for (const relPath of COMPONENT_FILES) {
      const source = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(source).not.toMatch(glassRe);
      expect(source).not.toMatch(blurRe);
    }

    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: makeUsSectors(),
    });
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SectorPulse />
          <SupplyChainGraph
            layers={GRAPH_LAYERS}
            flows={GRAPH_FLOWS}
            activeTicker="NVDA"
            onSelect={vi.fn()}
          />
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findByTestId("sector-pulse-toolbar");
    assertZeroGlassOrBlurInDom(container);
  });

  it("19. enforces zero useEffect in SectorPulse.tsx and zero React setState calls inside useEffect in SupplyChainGraph.tsx", () => {
    const sectorPulseCode = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../components/SectorPulse.tsx"),
        "utf8",
      ),
    );
    expect(sectorPulseCode).not.toMatch(/\buseEffect\b/);

    const graphCode = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../components/SupplyChainGraph.tsx"),
        "utf8",
      ),
    );
    const effectBodies = extractUseEffectBodies(graphCode);
    expect(effectBodies.length).toBeGreaterThanOrEqual(1);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("20. enforces zero private local paths, zero private handles, and zero duplicate checkmark glyphs across both component source files", () => {
    const doubleCheck = ["✓", "✓"].join("");

    for (const relPath of COMPONENT_FILES) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(doubleCheck);
    }
  });
});
