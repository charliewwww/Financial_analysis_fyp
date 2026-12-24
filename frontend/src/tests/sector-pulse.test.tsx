/**
 * Unit & component tests for Track 146B — `SectorPulse`:
 * - Pure helpers: `computeSectorBreadthPct` & `selectSectorComparePair`
 * - `SectorPulseCard` visual breadth bar (`>= 60%` emerald, `40%–59%` brushed gold, `< 40%` muted crimson, omitted on total <= 0)
 * - Clickable mover `<Link>`s (`sector-pulse-mover-*`) with exact `/tickers?ticker=...` hrefs & hover gold border craft
 * - 1-click `Compare ${leader} vs ${laggard}` pill link (`sector-pulse-compare-*`) with `ArrowLeftRight`, brushed-gold styling & `print:hidden`
 * - Zero-API-call `In Book` & `★` pinned personal badges across US & HKEX canonicalized tickers (zero `$` / dollar leaks)
 * - `SectorPulse` loading skeleton, error + Retry recovery, empty state, and populated US/HK market queries
 * - `.al-magnetic-card` specular hover craft + strict zero `.al-glass` / zero `backdrop-blur` / mobile-safe invariants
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
  SectorPulse,
  SectorPulseCard,
  computeSectorBreadthPct,
  selectSectorComparePair,
} from "@/components/SectorPulse";
import * as api from "@/lib/api";
import type { MarketSectorsResponse, SectorRead } from "@/lib/api";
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
      { ticker: "AMD", price: 142.3, change_1w_pct: -1.65, market_cap: 230e9 },
    ],
    ...overrides,
  };
}

function makeHkSector(overrides: Partial<SectorRead> = {}): SectorRead {
  return {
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
    constituent_count: 10,
    top_movers: [
      { ticker: "700.HK", price: 412.6, change_1w_pct: 4.5, market_cap: 3_800e9 },
    ],
    bottom_movers: [
      { ticker: "9988.HK", price: 96.4, change_1w_pct: -2.4, market_cap: 1_850e9 },
      { ticker: "0005.HK", price: 78.2, change_1w_pct: -0.9, market_cap: 1_450e9 },
    ],
    ...overrides,
  };
}

function renderSectorPulse(queryClient?: QueryClient) {
  const qc =
    queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  const result = render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <SectorPulse />
      </MarketProvider>
    </QueryClientProvider>,
  );
  return { ...result, qc };
}

function resetStores() {
  clearPortfolioState();
  clearPinnedTickers();
  window.localStorage.clear();
}

describe("Track 146B — SectorPulse pure helpers", () => {
  it("computeSectorBreadthPct computes rounded 0..100 percentages, clamps out-of-range inputs, and returns null for invalid/non-positive totals", () => {
    expect(computeSectorBreadthPct(0, 10)).toBe(0);
    expect(computeSectorBreadthPct(5, 10)).toBe(50);
    expect(computeSectorBreadthPct(10, 10)).toBe(100);
    expect(computeSectorBreadthPct(2, 3)).toBe(67);
    expect(computeSectorBreadthPct(1, 3)).toBe(33);

    // Clamping
    expect(computeSectorBreadthPct(15, 10)).toBe(100);
    expect(computeSectorBreadthPct(-4, 10)).toBe(0);

    // Invalid / non-positive totals or non-finite inputs
    expect(computeSectorBreadthPct(3, 0)).toBeNull();
    expect(computeSectorBreadthPct(3, -8)).toBeNull();
    expect(computeSectorBreadthPct(3, Number.NaN)).toBeNull();
    expect(computeSectorBreadthPct(Number.NaN, 10)).toBeNull();
    expect(computeSectorBreadthPct(3, Number.POSITIVE_INFINITY)).toBeNull();
    expect(computeSectorBreadthPct(Number.NEGATIVE_INFINITY, 10)).toBeNull();
  });

  it("selectSectorComparePair returns normalized uppercase leader/laggard for distinct movers and null for missing or identical tickers", () => {
    expect(
      selectSectorComparePair({
        top_movers: [
          { ticker: " nvda ", price: 196, change_1w_pct: 5, market_cap: null },
        ],
        bottom_movers: [
          { ticker: " intc ", price: 21, change_1w_pct: -4, market_cap: null },
        ],
      }),
    ).toEqual({ leader: "NVDA", laggard: "INTC" });

    expect(
      selectSectorComparePair({
        top_movers: [
          { ticker: "0700.hk", price: 410, change_1w_pct: 3, market_cap: null },
        ],
        bottom_movers: [
          { ticker: "9988.hk", price: 96, change_1w_pct: -2, market_cap: null },
        ],
      }),
    ).toEqual({ leader: "0700.HK", laggard: "9988.HK" });

    // Same ticker (case-insensitive & HKEX canonical equivalence) -> null
    expect(
      selectSectorComparePair({
        top_movers: [
          { ticker: "NVDA", price: 196, change_1w_pct: 5, market_cap: null },
        ],
        bottom_movers: [
          { ticker: "nvda", price: 196, change_1w_pct: 5, market_cap: null },
        ],
      }),
    ).toBeNull();

    expect(
      selectSectorComparePair({
        top_movers: [
          { ticker: "700.HK", price: 410, change_1w_pct: 3, market_cap: null },
        ],
        bottom_movers: [
          { ticker: "0700.HK", price: 410, change_1w_pct: 3, market_cap: null },
        ],
      }),
    ).toBeNull();

    // Missing / empty movers or blank ticker -> null
    expect(
      selectSectorComparePair({ top_movers: [], bottom_movers: [] }),
    ).toBeNull();
    expect(
      selectSectorComparePair({
        top_movers: [
          { ticker: "NVDA", price: 196, change_1w_pct: 5, market_cap: null },
        ],
        bottom_movers: [],
      }),
    ).toBeNull();
    expect(
      selectSectorComparePair({
        top_movers: [],
        bottom_movers: [
          { ticker: "INTC", price: 21, change_1w_pct: -4, market_cap: null },
        ],
      }),
    ).toBeNull();
    expect(
      selectSectorComparePair({
        top_movers: [
          { ticker: "   ", price: 100, change_1w_pct: 1, market_cap: null },
        ],
        bottom_movers: [
          { ticker: "INTC", price: 21, change_1w_pct: -4, market_cap: null },
        ],
      }),
    ).toBeNull();
  });
});

describe("Track 146B — SectorPulseCard UI, Breadth Bar, Personal Overlay & Compare Link", () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetStores();
  });

  it("renders breadth visual bar with emerald (>= 60%), brushed-gold (40%-59%), and muted crimson (< 40%) tones and omits when total <= 0", () => {
    const { rerender } = render(
      <SectorPulseCard
        sector={makeSector({
          id: "strong",
          breadth: { advancers: 6, decliners: 4, total: 10 },
        })}
      />,
    );

    const strongBar = screen.getByTestId("sector-pulse-breadth-bar-strong");
    expect(strongBar).toHaveTextContent("60% advancing");
    expect(strongBar).toHaveAttribute("data-breadth-tone", "emerald");
    const strongFill = screen.getByTestId("sector-pulse-breadth-fill-strong");
    expect(strongFill).toHaveAttribute("data-tone", "emerald");
    expect(strongFill.style.width).toBe("60%");
    expect(strongFill.className).toContain("bg-emerald-600");

    rerender(
      <SectorPulseCard
        sector={makeSector({
          id: "balanced",
          breadth: { advancers: 5, decliners: 5, total: 10 },
        })}
      />,
    );

    const goldBar = screen.getByTestId("sector-pulse-breadth-bar-balanced");
    expect(goldBar).toHaveTextContent("50% advancing");
    expect(goldBar).toHaveAttribute("data-breadth-tone", "gold");
    const goldFill = screen.getByTestId("sector-pulse-breadth-fill-balanced");
    expect(goldFill).toHaveAttribute("data-tone", "gold");
    expect(goldFill.style.width).toBe("50%");
    expect(goldFill.className).toContain("bg-[var(--al-gold)]");

    rerender(
      <SectorPulseCard
        sector={makeSector({
          id: "weak",
          breadth: { advancers: 3, decliners: 7, total: 10 },
        })}
      />,
    );

    const crimsonBar = screen.getByTestId("sector-pulse-breadth-bar-weak");
    expect(crimsonBar).toHaveTextContent("30% advancing");
    expect(crimsonBar).toHaveAttribute("data-breadth-tone", "crimson");
    const crimsonFill = screen.getByTestId("sector-pulse-breadth-fill-weak");
    expect(crimsonFill).toHaveAttribute("data-tone", "crimson");
    expect(crimsonFill.style.width).toBe("30%");
    expect(crimsonFill.className).toContain("bg-rose-700");

    // Total <= 0 omits breadth visual bar cleanly
    rerender(
      <SectorPulseCard
        sector={makeSector({
          id: "unpriced",
          breadth: { advancers: 0, decliners: 0, total: 0 },
        })}
      />,
    );

    expect(
      screen.queryByTestId("sector-pulse-breadth-bar-unpriced"),
    ).not.toBeInTheDocument();
  });

  it("upgrades all top & bottom mover pills into clickable Decision Desk <Link>s with exact /tickers?ticker=... hrefs and gold hover border", () => {
    render(
      <SectorPulseCard
        sector={makeSector({
          top_movers: [
            { ticker: "NVDA", price: 196.4, change_1w_pct: 6.25, market_cap: null },
            { ticker: "BRK.B", price: 468.2, change_1w_pct: 1.85, market_cap: null },
          ],
          bottom_movers: [
            { ticker: "INTC", price: 21.5, change_1w_pct: -4.8, market_cap: null },
          ],
        })}
      />,
    );

    const nvdaLink = screen.getByTestId("sector-pulse-mover-NVDA");
    expect(nvdaLink.tagName).toBe("A");
    expect(nvdaLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaLink).toHaveTextContent("NVDA");
    expect(nvdaLink).toHaveTextContent("+6.25%");
    expect(nvdaLink.className).toContain("hover:border-[var(--al-gold)]/60");

    const brkLink = screen.getByTestId("sector-pulse-mover-BRK.B");
    expect(brkLink).toHaveAttribute("href", "/tickers?ticker=BRK.B");

    const intcLink = screen.getByTestId("sector-pulse-mover-INTC");
    expect(intcLink.tagName).toBe("A");
    expect(intcLink).toHaveAttribute("href", "/tickers?ticker=INTC");
    expect(intcLink).toHaveTextContent("-4.80%");
  });

  it("renders bottom movers even when top_movers is empty and omits Compare link when pair is unavailable", () => {
    render(
      <SectorPulseCard
        sector={makeSector({
          id: "bottom-only",
          top_movers: [],
          bottom_movers: [
            { ticker: "INTC", price: 21.5, change_1w_pct: -4.8, market_cap: null },
          ],
        })}
      />,
    );

    const intcLink = screen.getByTestId("sector-pulse-mover-INTC");
    expect(intcLink).toHaveAttribute("href", "/tickers?ticker=INTC");
    expect(
      screen.queryByTestId("sector-pulse-compare-bottom-only"),
    ).not.toBeInTheDocument();
  });

  it("renders sleek 1-click Compare Top vs Bottom pill link with brushed-gold styling & print:hidden, and hides it when top & bottom tickers match", () => {
    const { rerender } = render(<SectorPulseCard sector={makeSector()} />);

    const compareLink = screen.getByTestId("sector-pulse-compare-ai-semis");
    expect(compareLink.tagName).toBe("A");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=INTC",
    );
    expect(compareLink).toHaveTextContent("Compare NVDA vs INTC");
    expect(compareLink.querySelector("svg")).not.toBeNull();
    expect(compareLink.className).toContain("border-[var(--al-gold)]");
    expect(compareLink.className).toContain("bg-[#fef9eb]");
    expect(compareLink.className).toContain("text-[#7c5a00]");
    expect(compareLink.className).toContain("dark:bg-[#241d0c]");
    expect(compareLink.className).toContain("dark:text-[#f5d57a]");
    expect(compareLink.className).toContain("print:hidden");

    // Identical top and bottom mover -> Compare link hidden
    rerender(
      <SectorPulseCard
        sector={makeSector({
          id: "single-name",
          top_movers: [
            { ticker: "NVDA", price: 196.4, change_1w_pct: 2.1, market_cap: null },
          ],
          bottom_movers: [
            { ticker: "nvda", price: 196.4, change_1w_pct: 2.1, market_cap: null },
          ],
        })}
      />,
    );

    expect(
      screen.queryByTestId("sector-pulse-compare-single-name"),
    ).not.toBeInTheDocument();
  });

  it("overlays zero-API-call In Book & ★ pinned badges on US movers with zero dollar/cost leaks", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 45,
      avgCost: 136.5,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 18500, idleCashHkd: 120000 });
    togglePinnedTicker("NVDA");
    togglePinnedTicker("AMD");

    render(<SectorPulseCard sector={makeSector()} />);

    const card = screen.getByTestId("sector-pulse-card-ai-semis");
    const nvdaLink = screen.getByTestId("sector-pulse-mover-NVDA");
    const amdLink = screen.getByTestId("sector-pulse-mover-AMD");
    const intcLink = screen.getByTestId("sector-pulse-mover-INTC");

    // NVDA is both held in book and pinned
    expect(nvdaLink).toHaveAttribute("data-in-book", "true");
    expect(nvdaLink).toHaveAttribute("data-pinned", "true");
    expect(within(nvdaLink).getByTestId("sector-pulse-in-book-NVDA")).toHaveTextContent(
      "In Book",
    );
    expect(within(nvdaLink).getByTestId("sector-pulse-pinned-NVDA")).toHaveTextContent(
      "★",
    );

    // AMD is pinned only
    expect(amdLink).not.toHaveAttribute("data-in-book");
    expect(amdLink).toHaveAttribute("data-pinned", "true");
    expect(within(amdLink).queryByTestId("sector-pulse-in-book-AMD")).not.toBeInTheDocument();
    expect(within(amdLink).getByTestId("sector-pulse-pinned-AMD")).toHaveTextContent("★");

    // INTC is neither held nor pinned
    expect(intcLink).not.toHaveAttribute("data-in-book");
    expect(intcLink).not.toHaveAttribute("data-pinned");

    // Strict privacy invariant: zero dollar/HK$/cash/cost/share leaks, zero fetch calls
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(card.textContent).not.toContain("$");
    expect(card.textContent).not.toContain("HK$");
    expect(card.textContent).not.toContain("18500");
    expect(card.textContent).not.toContain("120000");
    expect(card.textContent).not.toContain("136.5");
    expect(nvdaLink.getAttribute("title") ?? "").not.toContain("$");
    expect(nvdaLink.getAttribute("title") ?? "").not.toContain("45");
  });

  it("canonicalizes HKEX tickers (700.HK === 0700.HK, 5.HK === 0005.HK) and reacts live to store updates", () => {
    // Store holds padded 0700.HK while sector mover uses unpadded 700.HK;
    // store pins unpadded 5.HK while sector mover uses padded 0005.HK
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    togglePinnedTicker("5.HK");

    render(<SectorPulseCard sector={makeHkSector()} />);

    const tencentLink = screen.getByTestId("sector-pulse-mover-700.HK");
    expect(tencentLink).toHaveAttribute("data-in-book", "true");
    expect(
      within(tencentLink).getByTestId("sector-pulse-in-book-700.HK"),
    ).toHaveTextContent("In Book");
    expect(tencentLink).not.toHaveAttribute("data-pinned");

    const hsbcLink = screen.getByTestId("sector-pulse-mover-0005.HK");
    expect(hsbcLink).toHaveAttribute("data-pinned", "true");
    expect(within(hsbcLink).getByTestId("sector-pulse-pinned-0005.HK")).toHaveTextContent(
      "★",
    );
    expect(hsbcLink).not.toHaveAttribute("data-in-book");

    // Live reactive update: pin 0700.HK and clear portfolio without remounting
    act(() => {
      togglePinnedTicker("0700.HK");
      clearPortfolioState();
    });

    expect(tencentLink).not.toHaveAttribute("data-in-book");
    expect(tencentLink).toHaveAttribute("data-pinned", "true");
    expect(
      within(tencentLink).getByTestId("sector-pulse-pinned-700.HK"),
    ).toHaveTextContent("★");

    // Zero dollar / HK$ leaks
    const card = screen.getByTestId("sector-pulse-card-hk-tech");
    expect(card.textContent).not.toContain("$");
    expect(card.textContent).not.toContain("HK$");
    expect(card.textContent).not.toContain("352");
  });

  it("handles breadth boundary thresholds (0%, 39%, 40%, 59%, 60%, 100%) and null price/change fallbacks cleanly", () => {
    const { rerender } = render(
      <SectorPulseCard
        sector={makeSector({
          id: "b-39",
          instrument: {
            ticker: "SMH",
            name: "VanEck Semiconductor ETF",
            price: null,
            change_1w_pct: null,
            change_1m_pct: null,
          },
          cap_weighted_change_1w_pct: null,
          breadth: { advancers: 39, decliners: 61, total: 100 },
        })}
      />,
    );

    expect(screen.getByTestId("sector-pulse-card-b-39")).toHaveTextContent(
      "the sector instrument",
    );
    expect(screen.getByTestId("sector-pulse-breadth-bar-b-39")).toHaveAttribute(
      "data-breadth-tone",
      "crimson",
    );

    rerender(
      <SectorPulseCard
        sector={makeSector({
          id: "b-40",
          breadth: { advancers: 40, decliners: 60, total: 100 },
        })}
      />,
    );
    expect(screen.getByTestId("sector-pulse-breadth-bar-b-40")).toHaveAttribute(
      "data-breadth-tone",
      "gold",
    );

    rerender(
      <SectorPulseCard
        sector={makeSector({
          id: "b-59",
          breadth: { advancers: 59, decliners: 41, total: 100 },
        })}
      />,
    );
    expect(screen.getByTestId("sector-pulse-breadth-bar-b-59")).toHaveAttribute(
      "data-breadth-tone",
      "gold",
    );

    rerender(
      <SectorPulseCard
        sector={makeSector({
          id: "b-100",
          breadth: { advancers: 10, decliners: 0, total: 10 },
        })}
      />,
    );
    expect(screen.getByTestId("sector-pulse-breadth-bar-b-100")).toHaveAttribute(
      "data-breadth-tone",
      "emerald",
    );
    expect(screen.getByTestId("sector-pulse-breadth-bar-b-100")).toHaveTextContent(
      "100% advancing",
    );
  });

  it("applies .al-magnetic-card specular craft with solid opaque surface, mobile-safe classes, zero .al-glass, zero backdrop-blur, and zero duplicate checkmarks", () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(16);
      return 1;
    });

    try {
      const { container } = render(<SectorPulseCard sector={makeSector()} />);
      const card = screen.getByTestId("sector-pulse-card-ai-semis");

      expect(card.className).toContain("al-magnetic-card");
      expect(card.className).toContain("bg-white");
      expect(card.className).toContain("dark:bg-[#161e2e]");
      expect(card.className).toContain("min-w-0");
      expect(card.className).toContain("max-w-full");

      // Magnetic pointer updates --mx and --my
      vi.spyOn(card, "getBoundingClientRect").mockReturnValue({
        x: 10,
        y: 20,
        top: 20,
        left: 10,
        right: 310,
        bottom: 220,
        width: 300,
        height: 200,
        toJSON: () => ({}),
      } as DOMRect);

      fireEvent.mouseMove(card, { clientX: 85, clientY: 60 });
      expect(card.style.getPropertyValue("--mx")).toBe("75px");
      expect(card.style.getPropertyValue("--my")).toBe("40px");

      // DOM-wide zero al-glass, zero backdrop-blur, zero duplicate checkmarks
      expect(container.querySelector(".al-glass")).toBeNull();
      const allElements = Array.from(container.querySelectorAll("*"));
      for (const el of allElements) {
        const cls = typeof el.className === "string" ? el.className : "";
        expect(cls).not.toContain("al-glass");
        expect(cls).not.toContain("backdrop-blur");
      }
      expect(card.textContent).not.toContain("✓✓");

      // Source-level CI craft guard on SectorPulse.tsx
      const source = fs.readFileSync(
        path.resolve(process.cwd(), "src/components/SectorPulse.tsx"),
        "utf8",
      );
      expect(source).not.toContain("al-glass");
      expect(source).not.toContain("backdrop-blur");
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });
});

describe("Track 146B — SectorPulse data states & US/HK market integration", () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetStores();
  });

  it("renders 4 loading skeleton placeholders while market sectors query is pending", () => {
    vi.spyOn(api, "fetchMarketSectors").mockReturnValue(
      new Promise<MarketSectorsResponse>(() => {
        /* stay pending */
      }),
    );

    renderSectorPulse();

    const loadingGrid = screen.getByTestId("sector-pulse-loading");
    expect(loadingGrid.children).toHaveLength(4);
  });

  it("renders ErrorState on failure and retries cleanly into populated sector cards when Try again is clicked", async () => {
    const fetchSpy = vi
      .spyOn(api, "fetchMarketSectors")
      .mockRejectedValueOnce(new Error("Upstream sectors timeout"))
      .mockResolvedValueOnce({
        market: { id: "us", name: "United States", currency: "USD" },
        sectors: [makeSector()],
      });

    renderSectorPulse();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Failed to load sector data");
    expect(alert).toHaveTextContent("Upstream sectors timeout");

    const retryBtn = within(alert).getByRole("button", { name: /try again/i });
    fireEvent.click(retryBtn);

    const card = await screen.findByTestId("sector-pulse-card-ai-semis");
    expect(card).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy).toHaveBeenLastCalledWith("us");
  });

  it("renders EmptyState when backend returns zero configured sectors", async () => {
    vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [],
    });

    renderSectorPulse();

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("No sectors configured for this market");
  });

  it("fetches and renders populated US market sectors with breadth bars, mover links, and compare pills", async () => {
    const fetchSpy = vi.spyOn(api, "fetchMarketSectors").mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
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
            { ticker: "PLTR", price: 82.1, change_1w_pct: 5.1, market_cap: null },
          ],
          bottom_movers: [
            { ticker: "CRM", price: 292.0, change_1w_pct: -3.2, market_cap: null },
          ],
        }),
      ],
    });

    renderSectorPulse();

    const grid = await screen.findByTestId("sector-pulse-grid");
    expect(grid).toHaveAttribute("data-market", "us");
    expect(fetchSpy).toHaveBeenCalledWith("us");

    expect(screen.getByTestId("sector-pulse-card-ai-semis")).toBeInTheDocument();
    expect(screen.getByTestId("sector-pulse-card-cloud-software")).toBeInTheDocument();
    expect(screen.getByTestId("sector-pulse-compare-cloud-software")).toHaveAttribute(
      "href",
      "/tickers?ticker=PLTR&compare=CRM",
    );
  });

  it("fetches and renders populated HK market sectors when localStorage market is hk", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");

    const fetchSpy = vi
      .spyOn(api, "fetchMarketSectors")
      .mockImplementation(async (market: string) => {
        if (market === "hk") {
          return {
            market: { id: "hk", name: "Hong Kong", currency: "HKD" },
            sectors: [makeHkSector()],
          };
        }
        return {
          market: { id: "us", name: "United States", currency: "USD" },
          sectors: [],
        };
      });

    renderSectorPulse();

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith("hk");
    });

    const hkCard = await screen.findByTestId("sector-pulse-card-hk-tech");
    expect(hkCard).toBeInTheDocument();
    expect(screen.getByTestId("sector-pulse-grid")).toHaveAttribute(
      "data-market",
      "hk",
    );
    expect(screen.getByTestId("sector-pulse-breadth-bar-hk-tech")).toHaveTextContent(
      "50% advancing",
    );
    expect(screen.getByTestId("sector-pulse-compare-hk-tech")).toHaveAttribute(
      "href",
      "/tickers?ticker=700.HK&compare=9988.HK",
    );
    expect(screen.getByTestId("sector-pulse-mover-700.HK")).toHaveAttribute(
      "href",
      "/tickers?ticker=700.HK",
    );
  });
});
