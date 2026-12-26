/**
 * Unit tests for v2 UI/UX upgrades:
 * - 4-step primary AppNav + compact Tools dropdown & HubSubNav routing
 * - CommandPalette (open/filter/custom ticker/actions)
 * - CitationDrawer & ProvenanceSummaryBar (PageIndex breadcrumb + page badge + filters)
 * - AnalystDebateStrip (4-desk debate matrix + vote split + dissent callout)
 * - Upgraded citation parser & linkifier (numeric + [SOURCE: ...] markers)
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as api from "@/lib/api";
import { MarketProvider } from "@/lib/market-context";
import { AppNav } from "@/components/AppNav";
import { UserMenu } from "@/components/UserMenu";
import {
  KeyboardShortcuts,
  triggerKeyboardShortcutsModal,
} from "@/components/KeyboardShortcuts";
import { KeyboardShortcutsModal, OPEN_SHORTCUTS_EVENT } from "@/components/KeyboardShortcutsModal";
import { MobileNav } from "@/components/MobileNav";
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
import {
  DESK_SUB_NAV,
  PERFORMANCE_SUB_NAV,
  RESEARCH_SUB_NAV,
  SYSTEM_SUB_NAV,
} from "@/lib/hub-nav";

let mockedPathname = "/tickers";

const mockRouterPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
  useRouter: () => ({ push: mockRouterPush }),
}));

afterEach(() => {
  cleanup();
  mockedPathname = "/tickers";
  window.localStorage.removeItem("marketpulse-portfolio-holdings-v1");
  vi.clearAllMocks();
});

// ── 5-Step Primary Navigation + Tools Dropdown ───────────────────────────────

describe("AppNav (5-step primary navigation + Tools dropdown)", () => {
  it("renders all 5 primary destinations (including Portfolio) plus the compact Tools dropdown button", () => {
    render(<AppNav />);
    const links = screen.getAllByRole("link");
    expect(links.map((el) => el.textContent?.trim())).toEqual([
      "Insight",
      "Analyze",
      "Portfolio",
      "Library",
      "Track Record",
    ]);
    expect(links.map((el) => el.getAttribute("href"))).toEqual([
      "/",
      "/tickers",
      "/portfolio",
      "/signals",
      "/performance",
    ]);

    const toolsBtn = screen.getByRole("button", { name: /tools/i });
    expect(toolsBtn).toHaveAttribute("aria-haspopup", "menu");
    expect(toolsBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("highlights Insight exclusively on /", () => {
    mockedPathname = "/";
    render(<AppNav />);
    expect(screen.getByRole("link", { name: "Insight" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Analyze" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: /tools/i })).toHaveAttribute("data-active", "false");
  });

  it("highlights Analyze when visiting /list or /sectors routes", () => {
    mockedPathname = "/sectors";
    render(<AppNav />);
    expect(screen.getByRole("link", { name: "Analyze" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Library" })).not.toHaveAttribute("aria-current");
  });

  it("highlights Library when visiting /reports and Track Record when visiting /accuracy", () => {
    mockedPathname = "/reports";
    const { rerender } = render(<AppNav />);
    expect(screen.getByRole("link", { name: "Library" })).toHaveAttribute("aria-current", "page");

    mockedPathname = "/accuracy";
    rerender(<AppNav />);
    expect(screen.getByRole("link", { name: "Track Record" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Library" })).not.toHaveAttribute("aria-current");
  });

  it("opens Tools dropdown with all 6 workspace/system/plans tools, highlights active tool route, and closes on Escape or outside click", () => {
    mockedPathname = "/spend";
    render(<AppNav />);

    const toolsBtn = screen.getByRole("button", { name: /tools/i });
    expect(toolsBtn).toHaveAttribute("data-active", "true");

    // Open Tools dropdown
    fireEvent.click(toolsBtn);
    expect(toolsBtn).toHaveAttribute("aria-expanded", "true");

    const menu = screen.getByRole("menu", { name: /workspace tools/i });
    expect(menu).toHaveAttribute("id", "workspace-tools-menu");
    // 100% solid opaque Light & Dark surface (never al-glass or backdrop-blur)
    expect(menu.className).toContain("bg-white");
    expect(menu.className).toContain("dark:bg-[#161e2e]");
    expect(menu.className).not.toContain("al-glass");
    expect(menu.className).not.toContain("backdrop-blur");
    expect(menu.style.isolation).toBe("isolate");
    const items = within(menu).getAllByRole("menuitem");
    const routeItems = items.filter((el) => el.hasAttribute("href"));
    expect(routeItems.map((el) => el.getAttribute("href"))).toEqual([
      "/agents",
      "/supply-chain",
      "/observability",
      "/spend",
      "/settings",
      "/plans",
    ]);
    expect(within(menu).getByRole("menuitem", { name: /Specialist Analysts/i })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /Supply Chain Map/i })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /Telemetry & RAG/i })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /Token Spend/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(menu).getByRole("menuitem", { name: /Model Settings/i })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /Plans & Proof/i })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /Keyboard Shortcuts/i })).toBeInTheDocument();

    // Closes on Escape
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: /workspace tools/i })).not.toBeInTheDocument();
    expect(toolsBtn).toHaveAttribute("aria-expanded", "false");

    // Re-open and close on outside click
    fireEvent.click(toolsBtn);
    expect(screen.getByRole("menu", { name: /workspace tools/i })).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu", { name: /workspace tools/i })).not.toBeInTheDocument();
  });

  it("closes Tools dropdown automatically on route change", () => {
    mockedPathname = "/";
    const { rerender } = render(<AppNav />);
    const toolsBtn = screen.getByRole("button", { name: /tools/i });
    fireEvent.click(toolsBtn);
    expect(screen.getByRole("menu", { name: /workspace tools/i })).toBeInTheDocument();

    mockedPathname = "/agents";
    rerender(<AppNav />);
    expect(screen.queryByRole("menu", { name: /workspace tools/i })).not.toBeInTheDocument();
    expect(toolsBtn).toHaveAttribute("data-active", "true");
  });

  it("MobileNav mirrors the 5 primary destinations and separated Workspace Tools section", () => {
    mockedPathname = "/supply-chain";
    render(<MobileNav />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));

    const dialog = screen.getByRole("dialog", { name: /navigation/i });
    expect(within(dialog).getByText("Workspace Tools")).toBeInTheDocument();
    const links = within(dialog).getAllByRole("link");
    expect(links.map((el) => el.getAttribute("href"))).toEqual([
      "/",
      "/tickers",
      "/portfolio",
      "/signals",
      "/performance",
      "/agents",
      "/supply-chain",
      "/observability",
      "/spend",
      "/settings",
      "/plans",
    ]);
    expect(within(dialog).getByRole("link", { name: /Supply Chain Map/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("highlights Tools button when visiting /agents, /supply-chain, /observability, /settings, or /plans", () => {
    for (const route of ["/agents", "/supply-chain", "/observability", "/settings", "/plans"]) {
      mockedPathname = route;
      const { unmount } = render(<AppNav />);
      expect(screen.getByRole("button", { name: /tools/i })).toHaveAttribute("data-active", "true");
      expect(screen.getByRole("link", { name: "Insight" })).not.toHaveAttribute("aria-current");
      expect(screen.getByRole("link", { name: "Analyze" })).not.toHaveAttribute("aria-current");
      expect(screen.getByTestId("nav-portfolio-link")).not.toHaveAttribute("aria-current");
      expect(screen.getByRole("link", { name: "Library" })).not.toHaveAttribute("aria-current");
      expect(screen.getByRole("link", { name: "Track Record" })).not.toHaveAttribute("aria-current");
      unmount();
    }
  });

  it("renders Portfolio link in AppNav & MobileNav pointing to /portfolio, shows live holdings count badge only when holdings exist, and reacts to mp-portfolio-change & storage events", () => {
    mockedPathname = "/portfolio";
    render(
      <div>
        <AppNav />
        <MobileNav />
      </div>,
    );

    // 1. Empty state: Portfolio links exist & highlight on /portfolio with ZERO count badge
    const desktopPortfolioLink = screen.getByTestId("nav-portfolio-link");
    expect(desktopPortfolioLink).toHaveAttribute("href", "/portfolio");
    expect(desktopPortfolioLink).toHaveAttribute("aria-current", "page");
    expect(desktopPortfolioLink.textContent?.trim()).toBe("Portfolio");
    expect(screen.queryByTestId("nav-portfolio-count")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const mobileDrawer = document.getElementById("mobile-nav-drawer");
    expect(mobileDrawer).not.toBeNull();
    expect(mobileDrawer!.className).toContain("bg-white");
    expect(mobileDrawer!.className).toContain("dark:bg-[#161e2e]");
    expect(mobileDrawer!.className).not.toContain("al-glass");
    expect(mobileDrawer!.style.isolation).toBe("isolate");

    const mobilePortfolioLink = screen.getByTestId("mobile-nav-portfolio-link");
    expect(mobilePortfolioLink).toHaveAttribute("href", "/portfolio");
    expect(mobilePortfolioLink).toHaveAttribute("aria-current", "page");
    expect(screen.queryByTestId("mobile-nav-portfolio-count")).not.toBeInTheDocument();

    // 2. Populated object payload ({ holdings: [...] }) + mp-portfolio-change -> live count pill "4"
    window.localStorage.setItem(
      "marketpulse-portfolio-holdings-v1",
      JSON.stringify({
        holdings: [
          { ticker: "NVDA", shares: 10, avgCost: 120 },
          { ticker: "MSFT", shares: 5, avgCost: 410 },
          { ticker: "0700.HK", shares: 100, avgCost: 380 },
          { ticker: "LLY", shares: 2, avgCost: 780 },
        ],
        cashUsd: 5000,
      }),
    );
    fireEvent(window, new Event("mp-portfolio-change"));

    expect(screen.getByTestId("nav-portfolio-count")).toHaveTextContent("4");
    expect(screen.getByTestId("mobile-nav-portfolio-count")).toHaveTextContent("4");

    // 3. Array payload + cross-tab storage event -> live updates to "2" (ignoring zero-share items)
    window.localStorage.setItem(
      "marketpulse-portfolio-holdings-v1",
      JSON.stringify([
        { ticker: "NVDA", shares: 10 },
        { ticker: "0700.HK", shares: 100 },
        { ticker: "TSLA", shares: 0 },
      ]),
    );
    fireEvent(
      window,
      new StorageEvent("storage", { key: "marketpulse-portfolio-holdings-v1" }),
    );

    expect(screen.getByTestId("nav-portfolio-count")).toHaveTextContent("2");
    expect(screen.getByTestId("mobile-nav-portfolio-count")).toHaveTextContent("2");

    // 4. Malformed JSON or empty array -> stays clean with zero badge
    window.localStorage.setItem("marketpulse-portfolio-holdings-v1", "{broken");
    fireEvent(window, new Event("mp-portfolio-change"));
    expect(screen.queryByTestId("nav-portfolio-count")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mobile-nav-portfolio-count")).not.toBeInTheDocument();

    window.localStorage.setItem("marketpulse-portfolio-holdings-v1", JSON.stringify([]));
    fireEvent(window, new Event("mp-portfolio-change"));
    expect(screen.queryByTestId("nav-portfolio-count")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mobile-nav-portfolio-count")).not.toBeInTheDocument();
  });
});

// ── KeyboardShortcutsModal (? Cheatsheet) ────────────────────────────────────

describe("KeyboardShortcutsModal (? cheatsheet & AppNav Tools wiring)", () => {
  it("opens on pressing ?, uses a solid-surface dialog, lists all 7 shortcuts, and closes on Escape or backdrop", () => {
    render(<AppNav />);
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();

    // Press `?` globally to open
    fireEvent.keyDown(document, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    expect(modal).toBeInTheDocument();
    expect(modal).toHaveAttribute("role", "dialog");
    expect(modal).toHaveAttribute("aria-modal", "true");

    // Solid-surface modal rule: solid elevated surface, never al-glass or backdrop-blur on panel
    expect(modal.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(modal.className).not.toContain("al-glass");
    expect(modal.className).not.toContain("backdrop-blur");

    // Verify all 10 live Superhuman & 30s Blitz shortcuts are rendered cleanly
    const list = within(modal).getByRole("list", { name: /available keyboard shortcuts/i });
    expect(within(list).getAllByRole("listitem")).toHaveLength(10);
    expect(within(list).getByText(/Pin \/ Unpin Stock Inside 30s Blitz/i)).toBeInTheDocument();
    expect(within(list).getByText(/Open Anti-FOMO Buy Check Inside 30s Blitz/i)).toBeInTheDocument();
    expect(screen.getByTestId("keyboard-shortcuts-backdrop").className).not.toContain("backdrop-blur");
    expect(within(modal).getByTestId("shortcuts-scope-filter")).toBeInTheDocument();

    expect(within(list).getByText("⌘K")).toBeInTheDocument();
    expect(within(list).getByText("Ctrl+K")).toBeInTheDocument();
    expect(within(list).getByText("U")).toBeInTheDocument();
    expect(within(list).getByText(/NVDA vs MSFT/i)).toBeInTheDocument();

    expect(within(list).getByText("J")).toBeInTheDocument();
    expect(within(list).getByText("K")).toBeInTheDocument();
    expect(
      within(list).getByText(/Step down \/ up rows in Library \(\/signals\) & Watchlist \(\/list\)/i),
    ).toBeInTheDocument();

    expect(within(list).getByText("I")).toBeInTheDocument();
    expect(
      within(list).getByText(/Open Quick-Inspect \(\/signals\) or 30s Instant Brief \(\/list\)/i),
    ).toBeInTheDocument();

    expect(within(list).getByText("←")).toBeInTheDocument();
    expect(within(list).getByText("→")).toBeInTheDocument();
    expect(
      within(list).getByText(/Step Prev \/ Next stock inside 30s Instant Brief & Quick-Inspect Drawers/i),
    ).toBeInTheDocument();

    expect(within(list).getByText("R")).toBeInTheDocument();
    expect(
      within(list).getByText(
        /Mark stock reviewed & auto-advance inside 30s Instant Brief \(Commute Blitz\)/i,
      ),
    ).toBeInTheDocument();

    expect(within(list).getByText("Esc")).toBeInTheDocument();
    expect(
      within(list).getByText(/Close any open drawer, modal, or clear keyboard focus/i),
    ).toBeInTheDocument();

    expect(within(list).getByText("?")).toBeInTheDocument();
    expect(within(list).getByText(/Toggle this Keyboard Shortcuts guide/i)).toBeInTheDocument();

    // Press Escape to close
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();

    // Re-open via Tools dropdown button, then close via backdrop click
    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    fireEvent.click(screen.getByTestId("tools-keyboard-shortcuts-btn"));
    expect(screen.queryByRole("menu", { name: /workspace tools/i })).not.toBeInTheDocument();
    expect(screen.getByTestId("keyboard-shortcuts-modal")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("keyboard-shortcuts-backdrop"));
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();
  });

  it("ignores ? while typing inside an <input>, <textarea>, or with modifier keys, and supports marketpulse:open-shortcuts", () => {
    render(
      <div>
        <input aria-label="Ticker search" />
        <textarea aria-label="Analyst note" />
        <KeyboardShortcutsModal />
      </div>,
    );

    const input = screen.getByLabelText("Ticker search");
    input.focus();
    fireEvent.keyDown(input, { key: "?", shiftKey: true });
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();

    const textarea = screen.getByLabelText("Analyst note");
    textarea.focus();
    fireEvent.keyDown(textarea, { key: "?", shiftKey: true });
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();

    // Blur editable fields, then verify modifier combos are ignored
    textarea.blur();
    fireEvent.keyDown(document, { key: "?", ctrlKey: true });
    fireEvent.keyDown(document, { key: "?", metaKey: true });
    fireEvent.keyDown(document, { key: "?", altKey: true });
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();

    // Programmatic custom window event opens it cleanly, and X button closes it
    fireEvent(window, new CustomEvent(OPEN_SHORTCUTS_EVENT));
    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    expect(modal).toBeInTheDocument();
    fireEvent.click(within(modal).getByRole("button", { name: /close keyboard shortcuts/i }));
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();
  });

  it("unifies footer ? Shortcuts and ? hotkey across AppNav + KeyboardShortcuts into one solid-opaque modal with G chords and never stacks two dialogs", async () => {
    render(
      <div>
        <AppNav />
        <button
          type="button"
          onClick={triggerKeyboardShortcutsModal}
          aria-label="Show keyboard shortcuts"
        >
          ? Shortcuts
        </button>
        <KeyboardShortcuts />
      </div>,
    );

    const footerBtn = screen.getByRole("button", { name: /show keyboard shortcuts/i });
    footerBtn.focus();

    // 1. Clicking footer ? Shortcuts opens EXACTLY ONE solid-opaque unified modal
    fireEvent.click(footerBtn);
    const dialogsAfterFooter = screen.getAllByRole("dialog");
    expect(dialogsAfterFooter).toHaveLength(1);

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    expect(modal.className).toContain("bg-white");
    expect(modal.className).toContain("dark:bg-[#161e2e]");
    expect(modal.className).not.toContain("al-glass");
    expect(modal.className).not.toContain("backdrop-blur");
    expect(modal.style.isolation).toBe("isolate");

    // Contains BOTH Workspace & 60s Blitz commands (including R, U, P, B and ←/→) AND Quick Navigation Chords (G then H/D/L/R/P/A/S)
    const commandsList = within(modal).getByRole("list", {
      name: /available keyboard shortcuts/i,
    });
    expect(within(commandsList).getAllByRole("listitem")).toHaveLength(10);
    expect(within(commandsList).getByText("R")).toBeInTheDocument();
    expect(within(commandsList).getByText("U")).toBeInTheDocument();
    expect(within(commandsList).getByText("P")).toBeInTheDocument();
    expect(within(commandsList).getByText("B")).toBeInTheDocument();
    expect(within(modal).getByTestId("shortcuts-scope-blitz")).toBeInTheDocument();
    expect(screen.getByTestId("keyboard-shortcuts-backdrop").className).not.toContain("backdrop-blur");
    expect(within(commandsList).getByText("←")).toBeInTheDocument();
    expect(within(commandsList).getByText("→")).toBeInTheDocument();

    const chordsRegion = within(modal).getByRole("region", {
      name: /workspace navigation chords/i,
    });
    expect(within(chordsRegion).getByText("Quick Navigation Chords")).toBeInTheDocument();
    const chordLinks = within(chordsRegion).getAllByRole("link");
    expect(chordLinks.map((el) => el.getAttribute("href"))).toEqual([
      "/",
      "/tickers",
      "/list",
      "/signals",
      "/performance",
      "/agents",
      "/observability",
    ]);

    // 2. Pressing ? while open via footer closes the single dialog (never stacks a second modal)
    fireEvent.keyDown(document, { key: "?", shiftKey: true });
    expect(screen.queryAllByRole("dialog")).toHaveLength(0);

    // 3. Pressing ? opens the EXACT SAME single unified modal (still 1 dialog, never 2)
    footerBtn.focus();
    fireEvent.keyDown(document, { key: "?", shiftKey: true });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    const modalFromKey = screen.getByTestId("keyboard-shortcuts-modal");
    expect(
      within(modalFromKey).getByRole("region", { name: /workspace navigation chords/i }),
    ).toBeInTheDocument();

    // 4. Pressing Escape closes cleanly and restores focus to the previous trigger
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryAllByRole("dialog")).toHaveLength(0);
    await waitFor(() => {
      expect(document.activeElement).toBe(footerBtn);
    });
  });
});

describe("HubSubNav", () => {
  it("marks active Track Record sub-route tab with aria-current='page'", () => {
    mockedPathname = "/accuracy";
    render(<HubSubNav items={PERFORMANCE_SUB_NAV} ariaLabel="Performance navigation" />);
    expect(screen.getByRole("link", { name: "Audit Ledger" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current");
  });

  it("renders updated Analyze, Library, and System sub-tabs", () => {
    mockedPathname = "/tickers";
    const { rerender } = render(<HubSubNav items={DESK_SUB_NAV} />);
    expect(screen.getByRole("link", { name: "Single Stock" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Watchlist" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sectors" })).toBeInTheDocument();

    mockedPathname = "/signals";
    rerender(<HubSubNav items={RESEARCH_SUB_NAV} />);
    expect(screen.getByRole("link", { name: "Signal History" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Sector Reports" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Supply Chain/i })).not.toBeInTheDocument();

    mockedPathname = "/settings";
    rerender(<HubSubNav items={SYSTEM_SUB_NAV} />);
    expect(screen.getByRole("link", { name: "Telemetry" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Token Spend" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Model Settings" })).toHaveAttribute("aria-current", "page");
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

// ── UserMenu Solid-Opaque Dark Mode Dropdown ──────────────────────────────────

describe("UserMenu (solid-opaque dropdown & Escape focus restoration)", () => {
  it("opens with 100% solid opaque Light/Dark classes (zero al-glass/backdrop-blur), closes on Escape, and restores focus to trigger", async () => {
    const fetchMeSpy = vi.spyOn(api, "fetchMe").mockResolvedValue({
      id: 1,
      email: "alice@fund.io",
      username: "Alice Chen",
      saved_sectors: [],
      preferences: {},
      role: "admin",
      status: "active",
      picture: null,
      last_login_at: "2026-06-09T12:00:00Z",
      created_at: "2026-01-15T08:00:00Z",
      updated_at: "2026-06-09T12:00:00Z",
    });

    try {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={qc}>
          <UserMenu />
        </QueryClientProvider>,
      );

      const trigger = screen.getByTestId("user-menu-trigger");
      expect(trigger).toHaveAttribute("aria-haspopup", "menu");
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();

      // Open dropdown
      fireEvent.click(trigger);
      expect(trigger).toHaveAttribute("aria-expanded", "true");

      const menu = screen.getByRole("menu", { name: /account menu/i });
      expect(menu.className).toContain("rounded-2xl");
      expect(menu.className).toContain("bg-white");
      expect(menu.className).toContain("dark:bg-[#161e2e]");
      expect(menu.className).toContain("dark:border-slate-700");
      expect(menu.className).toContain("shadow-2xl");
      expect(menu.className).not.toContain("al-glass");
      expect(menu.className).not.toContain("backdrop-blur");
      expect(menu.innerHTML).not.toContain("al-glass");
      expect(menu.innerHTML).not.toContain("backdrop-blur");
      expect(menu.style.opacity).toBe("1");
      expect(menu.style.isolation).toBe("isolate");

      // Crisp solid Dark Mode item hover surfaces
      const profileItem = within(menu).getByRole("menuitem", { name: "Profile" });
      expect(profileItem.className).toContain("dark:hover:bg-[#1e293b]");
      expect(within(menu).getByRole("menuitem", { name: /Analysts/i })).toBeInTheDocument();
      expect(within(menu).getByRole("menuitem", { name: /Model Settings/i })).toBeInTheDocument();
      expect(within(menu).getByRole("menuitem", { name: "Sign out" })).toBeInTheDocument();

      // Escape closes menu and restores focus to trigger
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByRole("menu", { name: /account menu/i })).not.toBeInTheDocument();
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(document.activeElement).toBe(trigger);

      // Re-open and close on outside click
      fireEvent.click(trigger);
      expect(screen.getByRole("menu", { name: /account menu/i })).toBeInTheDocument();
      fireEvent.mouseDown(document.body);
      expect(screen.queryByRole("menu", { name: /account menu/i })).not.toBeInTheDocument();
    } finally {
      fetchMeSpy.mockRestore();
    }
  });
});
