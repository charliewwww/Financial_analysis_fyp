import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import NotFound from "@/app/not-found";
import * as deskAudio from "@/lib/desk-audio";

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

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

describe("Custom Museum-Editorial 404 Not Found page (src/app/not-found.tsx)", () => {
  it("renders not-found-card with 404 eyebrow, heading, and recovery guidance copy", () => {
    render(<NotFound />);

    const card = screen.getByTestId("not-found-card");
    expect(card).toBeInTheDocument();

    const eyebrow = screen.getByText("404 — Desk Route Not Found");
    expect(eyebrow).toHaveClass("al-eyebrow");

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "This page isn't on the desk",
    });
    expect(heading).toHaveClass(
      "text-2xl",
      "font-heading",
      "font-extrabold",
      "tracking-tight",
    );

    expect(
      screen.getByText(
        "The ticker, report, or route you opened may have moved or doesn't exist. Jump straight back to an active desk below.",
      ),
    ).toBeInTheDocument();
  });

  it("renders the brushed-gold circular medallion wrapping BrandMark at size 32", () => {
    render(<NotFound />);

    const medallion = screen.getByTestId("not-found-medallion");
    expect(medallion).toHaveClass(
      "rounded-full",
      "border",
      "border-[var(--al-gold)]/40",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );

    const mark = within(medallion).getByRole("img", { name: "MarketPulse" });
    expect(mark.tagName.toLowerCase()).toBe("svg");
    expect(mark).toHaveAttribute("width", "32");
    expect(mark).toHaveAttribute("height", "32");
  });

  it("renders the not-found-shortcuts responsive grid with all 4 recovery hrefs in order", () => {
    render(<NotFound />);

    const shortcutsGrid = screen.getByTestId("not-found-shortcuts");
    expect(shortcutsGrid).toHaveClass(
      "grid",
      "grid-cols-1",
      "gap-2.5",
      "text-left",
      "sm:grid-cols-2",
    );

    const links = within(shortcutsGrid).getAllByRole("link");
    expect(links).toHaveLength(4);
    expect(links.map((el) => el.getAttribute("href"))).toEqual([
      "/",
      "/tickers",
      "/portfolio",
      "/plans",
    ]);
  });

  it("renders Today's Brief recovery card pointing to / with solid light/dark surface tokens", () => {
    render(<NotFound />);

    const shortcutsGrid = screen.getByTestId("not-found-shortcuts");
    const link = within(shortcutsGrid).getByRole("link", {
      name: /Today's Brief/i,
    });

    expect(link).toHaveAttribute("href", "/");
    expect(link).toHaveTextContent("Today's Brief");
    expect(link).toHaveTextContent("60-second US + HKEX commute queue");
    expect(link).toHaveClass(
      "rounded-xl",
      "border",
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "px-3.5",
      "py-3",
      "hover:border-[var(--al-gold)]/60",
      "hover:bg-[#fef9eb]",
      "dark:bg-[#0f172a]",
      "dark:hover:bg-[#241d0c]",
    );
  });

  it("renders Decision Desk recovery card pointing to /tickers with exact copy", () => {
    render(<NotFound />);

    const shortcutsGrid = screen.getByTestId("not-found-shortcuts");
    const link = within(shortcutsGrid).getByRole("link", {
      name: /Decision Desk/i,
    });

    expect(link).toHaveAttribute("href", "/tickers");
    expect(link).toHaveTextContent("Decision Desk");
    expect(link).toHaveTextContent("4-analyst consensus & full dossiers");
  });

  it("renders Portfolio Co-Pilot recovery card pointing to /portfolio with exact copy", () => {
    render(<NotFound />);

    const shortcutsGrid = screen.getByTestId("not-found-shortcuts");
    const link = within(shortcutsGrid).getByRole("link", {
      name: /Portfolio Co-Pilot/i,
    });

    expect(link).toHaveAttribute("href", "/portfolio");
    expect(link).toHaveTextContent("Portfolio Co-Pilot");
    expect(link).toHaveTextContent("HKD/USD holdings & risk guard");
  });

  it("renders Plans & Proof recovery card pointing to /plans with exact copy", () => {
    render(<NotFound />);

    const shortcutsGrid = screen.getByTestId("not-found-shortcuts");
    const link = within(shortcutsGrid).getByRole("link", {
      name: /Plans & Proof/i,
    });

    expect(link).toHaveAttribute("href", "/plans");
    expect(link).toHaveTextContent("Plans & Proof");
    expect(link).toHaveTextContent("Verified 5-day eval & ROI");
  });

  it("renders not-found-home-link pointing cleanly to / with gold gradient pill styling", () => {
    render(<NotFound />);

    const homeLink = screen.getByTestId("not-found-home-link");
    expect(homeLink.tagName.toLowerCase()).toBe("a");
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink).toHaveTextContent("Back to Today");
    expect(homeLink).toHaveClass("al-gold-gradient", "rounded-full", "px-5");
    expect(homeLink.querySelector("button")).toBeNull();
  });

  it("renders not-found-search-btn as an outline pill button with Search Desk label and ⌘K keycap", () => {
    render(<NotFound />);

    const searchBtn = screen.getByTestId("not-found-search-btn");
    expect(searchBtn.tagName.toLowerCase()).toBe("button");
    expect(searchBtn).toHaveAttribute("type", "button");
    expect(searchBtn).toHaveClass("rounded-full", "px-5", "cursor-pointer");
    expect(searchBtn).toHaveTextContent("Search Desk");

    const kbd = searchBtn.querySelector("kbd");
    expect(kbd).not.toBeNull();
    expect(kbd).toHaveTextContent("⌘K");
  });

  it("calls playDeskSound('tick') and dispatches bubbling Cmd+K keydown on document (reaching CommandPalette and window)", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const docEvents: KeyboardEvent[] = [];
    const winEvents: KeyboardEvent[] = [];
    const handleDocKeyDown = (event: KeyboardEvent) => {
      docEvents.push(event);
    };
    const handleWinKeyDown = (event: KeyboardEvent) => {
      winEvents.push(event);
    };
    document.addEventListener("keydown", handleDocKeyDown);
    window.addEventListener("keydown", handleWinKeyDown);

    try {
      render(<NotFound />);
      const searchBtn = screen.getByTestId("not-found-search-btn");
      fireEvent.click(searchBtn);

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      expect(docEvents).toHaveLength(1);
      expect(winEvents).toHaveLength(1);
      const evt = docEvents[0];
      expect(evt.type).toBe("keydown");
      expect(evt.key).toBe("k");
      expect(evt.metaKey).toBe(true);
      expect(evt.bubbles).toBe(true);
    } finally {
      document.removeEventListener("keydown", handleDocKeyDown);
      window.removeEventListener("keydown", handleWinKeyDown);
    }
  });

  it("contains zero nested interactive elements (no button inside a, no a inside button)", () => {
    const { container } = render(<NotFound />);

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);

    // 4 shortcut links + 1 primary Back to Today link = 5 links; 1 Search Desk button
    expect(screen.getAllByRole("link")).toHaveLength(5);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("applies .al-magnetic-card, mobile-safe min-w-0, solid opaque bg-white dark:bg-[#161e2e], and tracks pointer --mx/--my", () => {
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    render(<NotFound />);

    const card = screen.getByTestId("not-found-card");
    expect(card).toHaveClass(
      "al-magnetic-card",
      "w-full",
      "max-w-xl",
      "min-w-0",
      "rounded-[var(--al-radius-card)]",
      "border",
      "border-[var(--al-outline)]",
      "bg-white",
      "shadow-[var(--al-shadow-premium)]",
      "dark:bg-[#161e2e]",
    );

    vi.spyOn(card, "getBoundingClientRect").mockReturnValue({
      left: 40,
      top: 60,
      right: 540,
      bottom: 460,
      width: 500,
      height: 400,
      x: 40,
      y: 60,
      toJSON: () => ({}),
    });

    fireEvent.mouseMove(card, { clientX: 185, clientY: 140 });
    act(() => {
      for (const cb of rafCallbacks) cb(16);
    });

    expect(card.style.getPropertyValue("--mx")).toBe("145px");
    expect(card.style.getPropertyValue("--my")).toBe("80px");
  });

  it("enforces zero .al-glass and zero backdrop-blur across the entire rendered DOM", () => {
    const { container } = render(<NotFound />);

    expect(container.querySelector(".al-glass")).toBeNull();
    const allElements = [container, ...Array.from(container.querySelectorAll("*"))];
    for (const el of allElements) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toMatch(/\bal-glass\b/);
      expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i);
    }
  });

  it("enforces static source hygiene: 'use client', solid opaque tokens, zero .al-glass, and zero backdrop-blur", () => {
    const sourcePath = path.resolve(__dirname, "../app/not-found.tsx");
    const raw = fs.readFileSync(sourcePath, "utf8");
    const codeOnly = stripTsxComments(raw);

    expect(raw.trimStart().startsWith('"use client";')).toBe(true);
    expect(codeOnly).toContain("useMagneticPointerProps");
    expect(codeOnly).toContain("al-magnetic-card");
    expect(codeOnly).toContain("bg-white");
    expect(codeOnly).toContain("dark:bg-[#161e2e]");
    expect(codeOnly).toContain("min-w-0");
    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i);
  });

  it("enforces strict Next.js 16 default-only export compliance on src/app/not-found.tsx", async () => {
    const mod = await import("@/app/not-found");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const sourcePath = path.resolve(__dirname, "../app/not-found.tsx");
    const codeOnly = stripTsxComments(fs.readFileSync(sourcePath, "utf8"));
    expect(codeOnly).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|\{)/m,
    );
  });
});
