/**
 * Unit tests for v2 UI/UX upgrades:
 * - 5-hub AppNav & HubSubNav longest-prefix active routing
 * - CommandPalette (open/filter/custom ticker/actions)
 * - CitationDrawer & ProvenanceSummaryBar (PageIndex breadcrumb + page badge + filters)
 * - AnalystDebateStrip (4-desk debate matrix + vote split + dissent callout)
 * - Upgraded citation parser & linkifier (numeric + [SOURCE: ...] markers)
 */

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MarketProvider } from "@/lib/market-context";
import { AppNav } from "@/components/AppNav";
import { HubSubNav } from "@/components/HubSubNav";
import { CommandPalette } from "@/components/CommandPalette";
import {
  CitationDrawer,
  ProvenanceSummaryBar,
  type RichSource,
} from "@/components/CitationDrawer";
import { AnalystDebateStrip } from "@/components/AnalystDebateStrip";
import {
  buildInteractiveCitationHref,
  linkifyCitations,
  parseInteractiveCitationHref,
  resolveCitationEntry,
  stripCitationTags,
} from "@/lib/citations";
import { DESK_SUB_NAV, PERFORMANCE_SUB_NAV } from "@/lib/hub-nav";

let mockedPathname = "/tickers";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

afterEach(() => {
  cleanup();
  mockedPathname = "/tickers";
  vi.clearAllMocks();
});

// ── 5-Hub Navigation ──────────────────────────────────────────────────────────

describe("AppNav (5-hub consolidation)", () => {
  it("renders exactly 5 focused top-level hubs", () => {
    render(<AppNav />);
    const links = screen.getAllByRole("link");
    expect(links.map((el) => el.textContent?.trim())).toEqual([
      "Desk",
      "Research",
      "Performance",
      "Analysts",
      "System",
    ]);
  });

  it("highlights Desk when visiting legacy /list or /sectors routes", () => {
    mockedPathname = "/sectors";
    render(<AppNav />);
    expect(screen.getByRole("link", { name: "Desk" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Research" })).not.toHaveAttribute("aria-current");
  });

  it("highlights Performance when visiting legacy /accuracy route", () => {
    mockedPathname = "/accuracy";
    render(<AppNav />);
    expect(screen.getByRole("link", { name: "Performance" })).toHaveAttribute("aria-current", "page");
  });

  it("highlights System when visiting /spend or /settings", () => {
    mockedPathname = "/spend";
    render(<AppNav />);
    expect(screen.getByRole("link", { name: "System" })).toHaveAttribute("aria-current", "page");
  });
});

describe("HubSubNav", () => {
  it("marks active sub-route tab with aria-current='page'", () => {
    mockedPathname = "/accuracy";
    render(<HubSubNav items={PERFORMANCE_SUB_NAV} ariaLabel="Performance navigation" />);
    expect(screen.getByRole("link", { name: "Track Record" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Performance" })).not.toHaveAttribute("aria-current");
  });

  it("renders all Desk sub-tabs", () => {
    mockedPathname = "/tickers";
    render(<HubSubNav items={DESK_SUB_NAV} />);
    expect(screen.getByRole("link", { name: "Decision Desk" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Watchlist" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sectors" })).toBeInTheDocument();
  });
});

// ── Command Palette ───────────────────────────────────────────────────────────

describe("CommandPalette", () => {
  it("opens on button click, filters HKEX tickers, and offers dynamic ticker analysis", () => {
    render(
      <MarketProvider>
        <CommandPalette />
      </MarketProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    expect(dialog).toBeInTheDocument();

    const input = screen.getByLabelText(/search commands and tickers/i);
    fireEvent.change(input, { target: { value: "0700.HK" } });
    expect(screen.getByText("0700.HK")).toBeInTheDocument();
    expect(screen.getByText(/Tencent/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "AVGO" } });
    expect(screen.getByText("Analyze AVGO on Decision Desk →")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();
  });
});

// ── Citation Drawer & ProvenanceSummaryBar ────────────────────────────────────

const SAMPLE_SOURCES: RichSource[] = [
  {
    id: "src-1",
    url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    title: "NVIDIA Q1 FY2027 Form 10-Q",
    domain: "sec.gov",
    source_type: "sec_filing",
    section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
    page_number: 14,
    quote: "Data Center revenue increased 42% year-over-year driven by Blackwell architecture demand.",
    retrieval_method: "page_index",
    published: "2026-05-28",
    verified: true,
  },
  {
    id: "src-2",
    url: "https://www.reuters.com/technology/nvda-cowos-2026",
    title: "TSMC expands CoWoS packaging capacity for hyperscaler AI demand",
    domain: "reuters.com",
    source_type: "web_news",
    quote: "Foundry utilization for advanced packaging remains fully booked through Q4.",
    retrieval_method: "hybrid_rrf",
    published: "2026-06-10",
    verified: true,
  },
  {
    id: "src-3",
    url: "",
    title: "Prior Supply Chain Analyst Episode (2026-06-04)",
    domain: "agent_memory",
    source_type: "episodic_memory",
    quote: "Prior BULLISH call hit +3.4% over 5d; lesson: confirm volume ratio > 1.0x.",
    retrieval_method: "episodic_memory",
    published: "2026-06-04",
    verified: true,
  },
];

describe("CitationDrawer & ProvenanceSummaryBar", () => {
  it("renders summary counts and triggers inspection", () => {
    const onInspect = vi.fn();
    render(
      <ProvenanceSummaryBar
        sources={SAMPLE_SOURCES}
        ragMetadata={{ page_index_hits: 1, hybrid_hits: 1, memory_hits: 1 }}
        onInspect={onInspect}
      />,
    );
    expect(screen.getByText("Verified Citations")).toBeInTheDocument();
    expect(screen.getByText("PageIndex Sections")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /inspect evidence/i }));
    expect(onInspect).toHaveBeenCalledTimes(1);
  });

  it("displays PageIndex breadcrumb, page number badge, verbatim quote, and category filtering", () => {
    const onClose = vi.fn();
    render(
      <CitationDrawer
        open
        onClose={onClose}
        sources={SAMPLE_SOURCES}
        activeSourceId="src-1"
        activeLabel="SEC NVDA 10-Q · p.14"
        ragMetadata={{ page_index_hits: 1, hybrid_hits: 1, memory_hits: 1 }}
      />,
    );

    expect(screen.getByRole("dialog", { name: /evidence & source provenance/i })).toBeInTheDocument();
    expect(screen.getAllByText("Data Center Revenue").length).toBeGreaterThan(0);
    expect(screen.getAllByText("p. 14").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Data Center revenue increased 42% year-over-year/).length,
    ).toBeGreaterThan(0);

    // Filter to Memory category only
    fireEvent.click(screen.getByRole("tab", { name: /memory/i }));
    expect(screen.getAllByText("Prior Supply Chain Analyst Episode (2026-06-04)").length).toBeGreaterThan(0);
    expect(screen.queryByText("TSMC expands CoWoS packaging capacity for hyperscaler AI demand")).not.toBeInTheDocument();
  });
});

// ── AnalystDebateStrip ────────────────────────────────────────────────────────

describe("AnalystDebateStrip", () => {
  it("renders specialist cards, vote split counts, and dissent callout", () => {
    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="mixed"
        dissent="Risk desk flags export-control overhang while Supply Chain & Momentum stay bullish."
        analysts={[
          { agent_id: 1, agent_name: "Supply Chain Analyst", signal: "BULLISH", conviction: 4, one_line: "CoWoS checks confirm strong demand.", card_id: 101 },
          { agent_id: 2, agent_name: "Value Analyst", signal: "NEUTRAL", conviction: 2, one_line: "Valuation prices in near-term beat.", card_id: 102 },
          { agent_id: 3, agent_name: "Momentum Analyst", signal: "BULLISH", conviction: 4, one_line: "Constructive breakout above 20d SMA.", card_id: 103 },
          { agent_id: 4, agent_name: "Risk Analyst", signal: "BEARISH", conviction: 3, one_line: "Customer concentration and rate risk.", card_id: 104 },
        ]}
      />,
    );

    expect(screen.getByText("Specialist Debate Matrix")).toBeInTheDocument();
    expect(screen.getByText("Mixed Views")).toBeInTheDocument();
    expect(screen.getByText("Key Point of Tension")).toBeInTheDocument();
    expect(screen.getByText("CoWoS checks confirm strong demand.")).toBeInTheDocument();
    expect(screen.getAllByRole("link").some((a) => a.getAttribute("href") === "/signals/101")).toBe(true);
  });
});

// ── Citations Library ─────────────────────────────────────────────────────────

describe("citations helpers", () => {
  it("resolves numeric and [SOURCE: ...] markers and round-trips interactive hrefs", () => {
    const href = buildInteractiveCitationHref("SEC NVDA 10-Q · p.14");
    expect(parseInteractiveCitationHref(href)).toBe("SEC NVDA 10-Q · p.14");

    const md = linkifyCitations(
      "Margins held above 70% [SOURCE: SEC NVDA 10-Q] backed by capacity [2].",
      buildInteractiveCitationHref,
      { includeNumeric: true },
    );
    expect(md).toContain("[↗ SEC NVDA 10-Q](#cite:SEC%20NVDA%2010-Q)");
    expect(md).toContain("[↗ [2]](#cite:2)");

    const byIndex = resolveCitationEntry("2", SAMPLE_SOURCES);
    expect(byIndex.sourceId).toBe("src-2");
    expect(byIndex.verified).toBe(true);

    const byTitle = resolveCitationEntry("SEC NVDA 10-Q", SAMPLE_SOURCES);
    expect(byTitle.sourceId).toBe("src-1");

    expect(
      stripCitationTags("Hyperscaler capex revisions up 14% YoY [SOURCE: Yahoo Finance]."),
    ).toBe("Hyperscaler capex revisions up 14% YoY.");
    expect(stripCitationTags(null)).toBe("");
  });
});
