/**
 * Track 151B — Unit & component tests for `AppChrome` and `isBareRoute`:
 * - `isBareRoute`: trailing-slash normalization across `/login`, `/login/`,
 *   `/login/callback`, `/signup`, `/signup/step-2`, `/signup/verify`, `null`,
 *   `""`, `/`, `/login-help`, `/tickers`, `/portfolio`
 * - Bare routes (`/login`, `/signup/step-2`) render children directly without
 *   skip link, header, footer, `AuthGate`, or persistent floating docks
 * - Normal routes (`/`, `/tickers`) render WCAG-AA `skip-to-main-link` before
 *   `<header>`, print-hidden sticky solid `<header>` with `BrandMark` `/` link
 *   and nav controls, `<main id="main-content" tabIndex={-1}>` wrapping
 *   `<AuthGate>{children}</AuthGate>`, footer disclaimer, `footer-quick-links`
 *   (`/plans`, `/settings`), and all persistent docks
 * - Clicking `footer-shortcuts-btn` plays `playDeskSound("tick")` strictly
 *   before invoking `triggerKeyboardShortcutsModal`
 * - Static + DOM zero `.al-glass` and zero `backdrop-blur` guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppChrome, isBareRoute } from "@/components/AppChrome";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";

const { mockUsePathname, mockTriggerKeyboardShortcutsModal } = vi.hoisted(
  () => ({
    mockUsePathname: vi.fn<() => string | null>(() => "/"),
    mockTriggerKeyboardShortcutsModal: vi.fn(),
  }),
);

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
}));

vi.mock("@/components/AppNav", () => ({
  AppNav: () => <div data-testid="mock-app-nav">AppNav</div>,
}));
vi.mock("@/components/CommandPalette", () => ({
  CommandPalette: () => (
    <div data-testid="mock-command-palette">CommandPalette</div>
  ),
}));
vi.mock("@/components/MobileNav", () => ({
  MobileNav: () => <div data-testid="mock-mobile-nav">MobileNav</div>,
}));
vi.mock("@/components/MarketToggle", () => ({
  MarketToggle: () => <div data-testid="mock-market-toggle">MarketToggle</div>,
}));
vi.mock("@/components/FloatingEvidenceChat", () => ({
  FloatingEvidenceChat: () => (
    <div data-testid="mock-floating-evidence-chat">FloatingEvidenceChat</div>
  ),
}));
vi.mock("@/components/UserMenu", () => ({
  UserMenu: () => <div data-testid="mock-user-menu">UserMenu</div>,
}));
vi.mock("@/components/RunProgressDock", () => ({
  RunProgressDock: () => (
    <div data-testid="mock-run-progress-dock">RunProgressDock</div>
  ),
}));
vi.mock("@/components/overnight/OvernightDock", () => ({
  OvernightDock: () => (
    <div data-testid="mock-overnight-dock">OvernightDock</div>
  ),
}));
vi.mock("@/components/AuthGate", () => ({
  AuthGate: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="mock-auth-gate">{children}</div>
  ),
}));
vi.mock("@/components/KeyboardShortcuts", () => ({
  KeyboardShortcuts: () => (
    <div data-testid="mock-keyboard-shortcuts">KeyboardShortcuts</div>
  ),
  triggerKeyboardShortcutsModal: () => mockTriggerKeyboardShortcutsModal(),
}));

function stripComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

function assertDomZeroGlassOrBlur(container: HTMLElement): void {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  }
}

beforeEach(() => {
  mockUsePathname.mockReset();
  mockUsePathname.mockReturnValue("/");
  mockTriggerKeyboardShortcutsModal.mockReset();
  window.localStorage.clear();
  setDeskSoundEnabled(false);
});

afterEach(() => {
  cleanup();
  setDeskSoundEnabled(false);
  window.localStorage.clear();
  vi.restoreAllMocks();
});

// ── 1. Pure helper: isBareRoute ──────────────────────────────────────────────

describe("isBareRoute", () => {
  it("returns true for /login, trailing slashes, and nested /login/callback paths", () => {
    expect(isBareRoute("/login")).toBe(true);
    expect(isBareRoute("/login/")).toBe(true);
    expect(isBareRoute("/login///")).toBe(true);
    expect(isBareRoute("/login/callback")).toBe(true);
    expect(isBareRoute("/login/callback/")).toBe(true);
  });

  it("returns true for /signup, trailing slashes, and nested signup sub-paths", () => {
    expect(isBareRoute("/signup")).toBe(true);
    expect(isBareRoute("/signup/")).toBe(true);
    expect(isBareRoute("/signup/step-2")).toBe(true);
    expect(isBareRoute("/signup/verify")).toBe(true);
    expect(isBareRoute("/signup/verify/")).toBe(true);
  });

  it("returns false for null, empty string, whitespace, and root /", () => {
    expect(isBareRoute(null)).toBe(false);
    expect(isBareRoute("")).toBe(false);
    expect(isBareRoute("   ")).toBe(false);
    expect(isBareRoute("/")).toBe(false);
    expect(isBareRoute("///")).toBe(false);
  });

  it("returns false for look-alike route prefixes and standard desk routes", () => {
    expect(isBareRoute("/login-help")).toBe(false);
    expect(isBareRoute("/signup-faq")).toBe(false);
    expect(isBareRoute("/tickers")).toBe(false);
    expect(isBareRoute("/portfolio")).toBe(false);
    expect(isBareRoute("/plans")).toBe(false);
    expect(isBareRoute("/settings")).toBe(false);
  });
});

// ── 2. Bare routes render children directly without shell chrome ─────────────

describe("<AppChrome /> bare routes", () => {
  it("renders children directly on /login and /login/ without header, footer, AuthGate, or docks", () => {
    for (const pathValue of ["/login", "/login/"]) {
      mockUsePathname.mockReturnValue(pathValue);

      const { unmount } = render(
        <AppChrome>
          <section data-testid="bare-login-page">Login View {pathValue}</section>
        </AppChrome>,
      );

      expect(screen.getByTestId("bare-login-page")).toHaveTextContent(pathValue);
      expect(screen.queryByTestId("skip-to-main-link")).not.toBeInTheDocument();
      expect(screen.queryByRole("banner")).not.toBeInTheDocument();
      expect(screen.queryByRole("main")).not.toBeInTheDocument();
      expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-auth-gate")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-app-nav")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-command-palette")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-market-toggle")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-user-menu")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-mobile-nav")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-keyboard-shortcuts")).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("mock-floating-evidence-chat"),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-run-progress-dock")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-overnight-dock")).not.toBeInTheDocument();
      expect(screen.queryByTestId("footer-quick-links")).not.toBeInTheDocument();
      expect(screen.queryByTestId("footer-shortcuts-btn")).not.toBeInTheDocument();

      unmount();
    }
  });

  it("renders children directly on /signup and nested bare sub-paths (/login/callback, /signup/step-2)", () => {
    for (const barePath of ["/signup", "/login/callback", "/signup/step-2"]) {
      mockUsePathname.mockReturnValue(barePath);

      const { unmount } = render(
        <AppChrome>
          <div data-testid="bare-subroute-page">Auth Step {barePath}</div>
        </AppChrome>,
      );

      expect(screen.getByTestId("bare-subroute-page")).toHaveTextContent(
        barePath,
      );
      expect(screen.queryByRole("banner")).not.toBeInTheDocument();
      expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-auth-gate")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-overnight-dock")).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("mock-floating-evidence-chat"),
      ).not.toBeInTheDocument();

      unmount();
    }
  });

  it("mounts the full institutional shell when transitioning from /login to /tickers", () => {
    mockUsePathname.mockReturnValue("/login");
    const { rerender } = render(
      <AppChrome>
        <div data-testid="page-body">Screen</div>
      </AppChrome>,
    );

    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mock-auth-gate")).not.toBeInTheDocument();

    mockUsePathname.mockReturnValue("/tickers");
    rerender(
      <AppChrome>
        <div data-testid="page-body">Screen</div>
      </AppChrome>,
    );

    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByTestId("mock-auth-gate")).toContainElement(
      screen.getByTestId("page-body"),
    );
  });
});

// ── 3. Normal routes: accessibility, print hygiene, nav & footer controls ───

describe("<AppChrome /> normal routes", () => {
  it("renders WCAG-AA skip-to-main-link pointing to #main-content directly before <header>", () => {
    mockUsePathname.mockReturnValue("/");

    render(
      <AppChrome>
        <div>Home Desk</div>
      </AppChrome>,
    );

    const skipLink = screen.getByTestId("skip-to-main-link");
    const header = screen.getByRole("banner");

    expect(skipLink.tagName.toLowerCase()).toBe("a");
    expect(skipLink).toHaveAttribute("href", "#main-content");
    expect(skipLink).toHaveTextContent("Skip to main content");
    expect(skipLink).toHaveClass("sr-only", "focus:not-sr-only", "print:hidden");
    expect(skipLink.nextElementSibling).toBe(header);
  });

  it("renders print-hidden solid sticky <header> with BrandMark '/' link and all header nav controls on /", () => {
    mockUsePathname.mockReturnValue("/");

    render(
      <AppChrome>
        <div>Home Overview</div>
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
      "print:hidden",
    );

    const brandLink = within(header).getByRole("link", {
      name: "MarketPulse — Desk",
    });
    expect(brandLink).toHaveAttribute("href", "/");
    expect(brandLink.querySelector("svg")).not.toBeNull();
    expect(brandLink).toHaveTextContent("MarketPulse");

    expect(within(header).getByTestId("mock-app-nav")).toBeInTheDocument();
    expect(
      within(header).getByTestId("mock-command-palette"),
    ).toBeInTheDocument();
    expect(
      within(header).getByTestId("mock-market-toggle"),
    ).toBeInTheDocument();
    expect(within(header).getByTestId("mock-user-menu")).toBeInTheDocument();
    expect(within(header).getByTestId("mock-mobile-nav")).toBeInTheDocument();
  });

  it("renders <main id='main-content' tabIndex={-1}> with focus:outline-none wrapping AuthGate and children on /tickers", () => {
    mockUsePathname.mockReturnValue("/tickers");

    render(
      <AppChrome>
        <article data-testid="ticker-desk">NVDA Decision Desk</article>
      </AppChrome>,
    );

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(main).toHaveClass("focus:outline-none");

    const authGate = within(main).getByTestId("mock-auth-gate");
    expect(authGate).toContainElement(screen.getByTestId("ticker-desk"));

    // Verify skip link target resolves to the exact <main> element
    const skipHref = screen
      .getByTestId("skip-to-main-link")
      .getAttribute("href");
    expect(skipHref).toBe(`#${main.id}`);
  });

  it("renders footer disclaimer and print-hidden overflow-safe footer-quick-links to /plans and /settings", () => {
    mockUsePathname.mockReturnValue("/tickers");

    render(
      <AppChrome>
        <div>Decision Desk</div>
      </AppChrome>,
    );

    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveTextContent("Not financial advice.");
    expect(footer).toHaveTextContent(
      "MarketPulse is a research and educational tool.",
    );

    const quickLinks = within(footer).getByTestId("footer-quick-links");
    expect(quickLinks).toHaveClass(
      "flex",
      "flex-wrap",
      "items-center",
      "gap-3",
      "text-[11px]",
      "font-medium",
      "min-w-0",
      "max-w-full",
      "print:hidden",
    );

    const plansLink = within(quickLinks).getByRole("link", {
      name: "Plans & Proof",
    });
    expect(plansLink).toHaveAttribute("href", "/plans");

    const settingsLink = within(quickLinks).getByRole("link", {
      name: "Settings",
    });
    expect(settingsLink).toHaveAttribute("href", "/settings");
  });

  it("mounts KeyboardShortcuts, FloatingEvidenceChat, RunProgressDock, and OvernightDock on normal routes", () => {
    mockUsePathname.mockReturnValue("/tickers");

    render(
      <AppChrome>
        <div>Tickers</div>
      </AppChrome>,
    );

    const main = screen.getByRole("main");
    for (const testId of [
      "mock-keyboard-shortcuts",
      "mock-floating-evidence-chat",
      "mock-run-progress-dock",
      "mock-overnight-dock",
    ]) {
      const dock = screen.getByTestId(testId);
      expect(dock).toBeInTheDocument();
      expect(main).not.toContainElement(dock);
    }
  });

  it("clicks footer-shortcuts-btn to play playDeskSound('tick') right before triggerKeyboardShortcutsModal", () => {
    mockUsePathname.mockReturnValue("/");
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <AppChrome>
        <div>Home</div>
      </AppChrome>,
    );

    const shortcutsBtn = screen.getByTestId("footer-shortcuts-btn");
    expect(shortcutsBtn).toHaveAttribute("type", "button");
    expect(shortcutsBtn).toHaveAttribute(
      "aria-label",
      "Show keyboard shortcuts",
    );
    expect(shortcutsBtn).toHaveClass("print:hidden");
    expect(shortcutsBtn).toHaveTextContent("?");
    expect(shortcutsBtn).toHaveTextContent("Shortcuts");

    fireEvent.click(shortcutsBtn);

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(mockTriggerKeyboardShortcutsModal).toHaveBeenCalledTimes(1);
    expect(playSpy.mock.invocationCallOrder[0]).toBeLessThan(
      mockTriggerKeyboardShortcutsModal.mock.invocationCallOrder[0],
    );
  });

  it("renders full chrome shell for look-alike /login-help and null pathnames", () => {
    for (const pathValue of ["/login-help", null] as const) {
      mockUsePathname.mockReturnValue(pathValue);

      const { unmount } = render(
        <AppChrome>
          <div data-testid="non-bare-body">Non-bare content</div>
        </AppChrome>,
      );

      expect(screen.getByTestId("skip-to-main-link")).toBeInTheDocument();
      expect(screen.getByRole("banner")).toBeInTheDocument();
      expect(screen.getByRole("main")).toContainElement(
        screen.getByTestId("non-bare-body"),
      );
      expect(screen.getByRole("contentinfo")).toBeInTheDocument();
      expect(screen.getByTestId("footer-quick-links")).toBeInTheDocument();

      unmount();
    }
  });
});

// ── 4. Zero .al-glass & Zero backdrop-blur craft guards ─────────────────────

describe("AppChrome zero .al-glass & zero backdrop-blur guards", () => {
  it("renders zero .al-glass and zero backdrop-blur DOM classes across normal and bare routes", () => {
    for (const route of ["/", "/tickers", "/login", "/signup/step-2"]) {
      mockUsePathname.mockReturnValue(route);

      const { container, unmount } = render(
        <AppChrome>
          <div>Route {route}</div>
        </AppChrome>,
      );

      assertDomZeroGlassOrBlur(container);
      unmount();
    }
  });

  it("enforces zero .al-glass and zero backdrop-blur tokens statically in AppChrome.tsx", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/AppChrome.tsx"),
      "utf8",
    );
    const codeOnly = stripComments(source);

    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    expect(codeOnly).toContain("export function isBareRoute");
    expect(codeOnly).toContain('data-testid="skip-to-main-link"');
    expect(codeOnly).toContain('data-testid="footer-quick-links"');
    expect(codeOnly).toContain('data-testid="footer-shortcuts-btn"');
    expect(codeOnly).toContain("print:hidden");
  });
});
