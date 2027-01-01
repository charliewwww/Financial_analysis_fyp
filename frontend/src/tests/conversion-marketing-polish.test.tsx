/**
 * Conversion Copy & Public-Route Polish Verification Suite:
 * - `AppChrome` & `isBareRoute`: guest-accessible `/showcase` public route
 *   (renders cleanly with zero workspace chrome, zero `AuthGate`, zero `fetchMe`,
 *   and zero redirect to `/login` even when unauthenticated) + subtle `Showcase`
 *   link in `footer-quick-links` alongside preserved `Plans & Proof` & `Settings`
 * - `/login` & `/signup`: audited 60-stock, 5-year (`2022–2026`) track-record
 *   microcopy (`auth-audited-proof`), `Explore 60-stock showcase →` link
 *   (`auth-showcase-link` -> `/showcase`), preserved 3-pill `auth-proof-strip`,
 *   concise SFC-safe research-only disclaimer, and Next.js 16 default-only exports
 * - `GuidedDemoLauncher`: crisp 1-line verified trust subtitle
 *   (`guided-demo-trust-subtitle`) + print-hidden `/showcase` link
 *   (`guided-demo-showcase-link`) without auto-seeding or breaking active jump links
 * - Static + rendered DOM solid editorial hygiene (0 `.al-glass`, 0 `backdrop-blur`,
 *   0 `/NN` alpha tokens, 0 `rgba`/`hsla`/hex-alpha, 0 nested interactives)
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import LoginPage from "@/app/login/page";
import SignupPage from "@/app/signup/page";
import { AppChrome, isBareRoute } from "@/components/AppChrome";
import { GuidedDemoLauncher } from "@/components/GuidedDemoLauncher";
import { MarketSessionPulseBar } from "@/components/MarketSessionPulseBar";
import { ApiError, type AuthConfig } from "@/lib/api";
import {
  isGuidedDemoActive,
  resetGuidedDemoWorkspace,
} from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { UserDetail } from "@/types/api";

const {
  mockUsePathname,
  mockUseSearchParams,
  mockRouterReplace,
  mockRouter,
  mockFetchAuthConfig,
  mockFetchMe,
  mockGoogleLoginUrl,
  mockDevLoginUrl,
} = vi.hoisted(() => {
  const replace = vi.fn();
  return {
    mockUsePathname: vi.fn<() => string | null>(() => "/"),
    mockUseSearchParams: vi.fn<() => URLSearchParams>(
      () => new URLSearchParams(),
    ),
    mockRouterReplace: replace,
    mockRouter: { replace, push: vi.fn(), prefetch: vi.fn() },
    mockFetchAuthConfig: vi.fn<() => Promise<AuthConfig>>(),
    mockFetchMe: vi.fn<() => Promise<UserDetail>>(),
    mockGoogleLoginUrl: vi.fn<() => string>(() => "/api/v1/auth/login"),
    mockDevLoginUrl: vi.fn<() => string>(() => "/api/v1/auth/dev-login"),
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useSearchParams: () => mockUseSearchParams(),
  useRouter: () => mockRouter,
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchAuthConfig: () => mockFetchAuthConfig(),
    fetchMe: () => mockFetchMe(),
    googleLoginUrl: () => mockGoogleLoginUrl(),
    devLoginUrl: () => mockDevLoginUrl(),
  };
});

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
vi.mock("@/components/KeyboardShortcuts", () => ({
  KeyboardShortcuts: () => (
    <div data-testid="mock-keyboard-shortcuts">KeyboardShortcuts</div>
  ),
  triggerKeyboardShortcutsModal: vi.fn(),
}));

const SRC_ROOT = path.resolve(__dirname, "..");
const OWNED_SOURCE_FILES = [
  path.join(SRC_ROOT, "app", "login", "page.tsx"),
  path.join(SRC_ROOT, "app", "signup", "page.tsx"),
  path.join(SRC_ROOT, "components", "GuidedDemoLauncher.tsx"),
  path.join(SRC_ROOT, "components", "AppChrome.tsx"),
  path.join(SRC_ROOT, "components", "MarketSessionPulseBar.tsx"),
] as const;

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const ANY_ALPHA_UTILITY_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder|caret|accent|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/\d{1,3}\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");

const EXPECTED_AUTH_PROOF_COPY =
  "60 US & HKEX stocks · 5Y (2022–2026) · 1,538 evals · 5/5 yrs positive · 0 hallucinations · 0 memorization";

const EXPECTED_DEMO_TRUST_COPY =
  "Audited across 60 US & HKEX stocks · 5 years (2022–2026) · 0 hallucinated claims";

const SAMPLE_USER: UserDetail = {
  id: 42,
  email: "researcher@marketpulse.test",
  username: "Desk Researcher",
  saved_sectors: ["ai_semiconductors"],
  preferences: {},
  role: "user",
  status: "active",
  picture: null,
  last_login_at: "2027-01-01T10:00:00Z",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2027-01-01T10:00:00Z",
};

function stripComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function renderWithQueryClient(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function assertDomEditorialCraftClean(root: HTMLElement): void {
  expect(root.querySelector(`.${["al", "glass"].join("-")}`)).toBeNull();
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const style = el.getAttribute("style") ?? "";
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(RGBA_HSLA_RE);
    expect(cls).not.toMatch(HEX_ALPHA_RE);
    expect(` ${cls} `).not.toMatch(ANY_ALPHA_UTILITY_RE);
    expect(style).not.toMatch(COLOR_MIX_RE);
    expect(style).not.toMatch(RGBA_HSLA_RE);
  }
}

beforeEach(() => {
  mockUsePathname.mockReset();
  mockUsePathname.mockReturnValue("/");
  mockUseSearchParams.mockReset();
  mockUseSearchParams.mockReturnValue(new URLSearchParams());
  mockRouterReplace.mockReset();
  mockFetchAuthConfig.mockReset();
  mockFetchAuthConfig.mockResolvedValue({
    google_configured: true,
    dev_login_available: false,
  });
  mockFetchMe.mockReset();
  mockFetchMe.mockResolvedValue(SAMPLE_USER);
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetGuidedDemoWorkspace();
  deskAudio.setDeskSoundEnabled(false);
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearDisciplineHistory();
  resetPersonalRiskProfile();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

// ── 1. AppChrome Public /showcase Route & Subtle Footer Link ─────────────────

describe("AppChrome guest-accessible /showcase route & footer utility link", () => {
  it("classifies /showcase, trailing slashes, and nested sub-paths as bare routes while rejecting look-alikes", () => {
    expect(isBareRoute("/showcase")).toBe(true);
    expect(isBareRoute("/showcase/")).toBe(true);
    expect(isBareRoute("/showcase///")).toBe(true);
    expect(isBareRoute("/showcase/track-record")).toBe(true);
    expect(isBareRoute("/showcase-help")).toBe(false);
    expect(isBareRoute("/login")).toBe(true);
    expect(isBareRoute("/signup")).toBe(true);
    expect(isBareRoute("/")).toBe(false);
    expect(isBareRoute("/tickers")).toBe(false);
  });

  it("renders /showcase cleanly for unauthenticated guests without workspace chrome, AuthGate, fetchMe, or /login redirect", () => {
    mockFetchMe.mockRejectedValue(new ApiError(401, "Not signed in"));

    for (const route of ["/showcase", "/showcase/"]) {
      mockUsePathname.mockReturnValue(route);

      const { container, unmount } = renderWithQueryClient(
        <AppChrome>
          <section data-testid="public-showcase-body">
            60-Stock Audited Showcase {route}
          </section>
        </AppChrome>,
      );

      expect(screen.getByTestId("public-showcase-body")).toHaveTextContent(
        route,
      );
      expect(mockFetchMe).not.toHaveBeenCalled();
      expect(mockRouterReplace).not.toHaveBeenCalled();
      expect(screen.queryByRole("banner")).not.toBeInTheDocument();
      expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
      expect(screen.queryByTestId("auth-gate-redirect")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-user-menu")).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("mock-floating-evidence-chat"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("mock-run-progress-dock"),
      ).not.toBeInTheDocument();
      assertDomEditorialCraftClean(container);

      unmount();
    }
  });

  it("still enforces AuthGate /login redirect for unauthenticated visitors on private workspace routes", async () => {
    mockUsePathname.mockReturnValue("/tickers");
    mockFetchMe.mockRejectedValueOnce(new ApiError(401, "Unauthorized"));

    renderWithQueryClient(
      <AppChrome>
        <div data-testid="private-desk">Private Desk</div>
      </AppChrome>,
    );

    expect(await screen.findByTestId("auth-gate-redirect")).toHaveTextContent(
      "Redirecting to sign in…",
    );
    await waitFor(() => {
      expect(mockRouterReplace).toHaveBeenCalledWith("/login");
    });
    expect(screen.queryByTestId("private-desk")).not.toBeInTheDocument();
  });

  it("renders subtle Showcase link in footer-quick-links alongside Plans & Proof and Settings on workspace routes", async () => {
    mockUsePathname.mockReturnValue("/tickers");

    const { container } = renderWithQueryClient(
      <AppChrome>
        <div data-testid="workspace-content">Decision Desk</div>
      </AppChrome>,
    );

    await screen.findByTestId("workspace-content");

    const footer = screen.getByRole("contentinfo");
    const quickLinks = within(footer).getByTestId("footer-quick-links");

    const showcaseLink = within(quickLinks).getByTestId("footer-showcase-link");
    expect(showcaseLink).toHaveAttribute("href", "/showcase");
    expect(showcaseLink).toHaveTextContent("Showcase");
    expect(showcaseLink).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    expect(
      within(quickLinks).getByRole("link", { name: "Plans & Proof" }),
    ).toHaveAttribute("href", "/plans");
    expect(
      within(quickLinks).getByRole("link", { name: "Settings" }),
    ).toHaveAttribute("href", "/settings");

    // Primary navbar allocates xl:max-w-[90rem] width budget with flex-1 xl:shrink-0 nav slot
    // so the market countdown pill never clips or collides with right-hand controls at 1440×900
    const primaryNav = screen.getByRole("navigation", {
      name: "Primary navigation",
    });
    expect(primaryNav).toHaveClass("max-w-7xl", "xl:max-w-[90rem]");
    const appNavSlot = screen.getByTestId("mock-app-nav").parentElement;
    expect(appNavSlot).toHaveClass("min-w-0", "flex-1", "xl:shrink-0");
    expect(appNavSlot?.className).not.toContain("overflow-hidden");

    assertDomEditorialCraftClean(container);
  });

  it("renders compact MarketSessionPulseBar unclipped at xl+ for US Open and HKEX Open countdown labels", () => {
    // 2026-06-15 11:50 UTC = 19:50 HKT -> "US Open in 1h 40m"
    // 2026-06-14 23:31 UTC = 07:31 HKT -> "HKEX Open in 1h 59m"
    for (const [iso, expectedLabel] of [
      ["2026-06-15T11:50:00Z", "US Open in 1h 40m"],
      ["2026-06-14T23:31:00Z", "HKEX Open in 1h 59m"],
    ] as const) {
      cleanup();
      const { container } = render(
        <MarketSessionPulseBar
          compact
          now={new Date(iso)}
          className="hidden xl:inline-flex"
        />,
      );

      const pill = screen.getByTestId("live-session-pulse");
      expect(pill).toHaveTextContent(expectedLabel);
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("xl:min-w-max");
      expect(pill.className).toContain("xl:max-w-none");
      expect(pill.className).toContain("2xl:max-w-[215px]");
      const labelSpan = pill.lastElementChild;
      expect(labelSpan?.tagName).toBe("SPAN");
      expect(labelSpan).toHaveTextContent(expectedLabel);
      expect(labelSpan?.className).toContain("xl:shrink-0");
      expect(labelSpan?.className).toContain("xl:overflow-visible");
      expect(labelSpan?.className).toContain("xl:text-clip");
      assertDomEditorialCraftClean(container);
    }
  });
});

// ── 2. /login & /signup Audited Credentials & /showcase Link ─────────────────

describe("/login and /signup audited proof copy & /showcase navigation", () => {
  it("renders exact audited 60-stock 5Y credentials and Explore 60-stock showcase → link on /login", async () => {
    const { container } = renderWithQueryClient(<LoginPage />);

    const card = await screen.findByTestId("login-auth-card");
    const proof = within(card).getByTestId("auth-audited-proof");
    expect(proof).toHaveTextContent(EXPECTED_AUTH_PROOF_COPY);
    expect(proof).toHaveClass("tabular-nums", "break-words");

    // Existing 3-pill auth-proof-strip remains strictly untouched
    const proofStrip = within(card).getByTestId("auth-proof-strip");
    expect(proofStrip.querySelectorAll("span")).toHaveLength(3);
    expect(proofStrip.contains(proof)).toBe(false);

    const showcaseLink = within(card).getByTestId("auth-showcase-link");
    expect(showcaseLink).toHaveAttribute("href", "/showcase");
    expect(showcaseLink).toHaveTextContent("Explore 60-stock showcase →");
    expect(showcaseLink).toHaveClass(
      "rounded-full",
      "focus-visible:ring-[var(--al-gold)]",
    );

    const plansLink = within(card).getByTestId("auth-plans-link");
    expect(plansLink).toHaveAttribute("href", "/plans");

    // Honest SFC-safe research-only framing preserved
    expect(within(card).getByTestId("login-disclaimer")).toHaveTextContent(
      "Research workspace only — not financial advice.",
    );
    expect(card.textContent?.toLowerCase()).not.toContain("guaranteed");

    assertDomEditorialCraftClean(container);
  });

  it("renders exact audited 60-stock 5Y credentials and Explore 60-stock showcase → link on /signup", async () => {
    const { container } = renderWithQueryClient(<SignupPage />);

    const card = await screen.findByTestId("signup-auth-card");
    const proof = within(card).getByTestId("auth-audited-proof");
    expect(proof).toHaveTextContent(EXPECTED_AUTH_PROOF_COPY);
    expect(proof).toHaveClass("tabular-nums", "break-words");

    const proofStrip = within(card).getByTestId("auth-proof-strip");
    expect(proofStrip.querySelectorAll("span")).toHaveLength(3);
    expect(proofStrip.contains(proof)).toBe(false);

    const showcaseLink = within(card).getByTestId("auth-showcase-link");
    expect(showcaseLink).toHaveAttribute("href", "/showcase");
    expect(showcaseLink).toHaveTextContent("Explore 60-stock showcase →");
    expect(showcaseLink).toHaveClass(
      "rounded-full",
      "focus-visible:ring-[var(--al-gold)]",
    );

    expect(within(card).getByTestId("auth-plans-link")).toHaveAttribute(
      "href",
      "/plans",
    );
    expect(within(card).getByTestId("signup-disclaimer")).toHaveTextContent(
      "Research workspace only — not financial advice.",
    );
    expect(card.textContent?.toLowerCase()).not.toContain("guaranteed");

    assertDomEditorialCraftClean(container);
  });

  it("preserves strict Next.js 16 default-only exports on login/page.tsx and signup/page.tsx", async () => {
    const [loginMod, signupMod] = await Promise.all([
      import("@/app/login/page"),
      import("@/app/signup/page"),
    ]);

    expect(Object.keys(loginMod)).toEqual(["default"]);
    expect(Object.keys(signupMod)).toEqual(["default"]);
  });
});

// ── 3. GuidedDemoLauncher Verified Trust Subtitle & /showcase Link ───────────

describe("GuidedDemoLauncher verified trust anchor", () => {
  it("renders crisp 1-line verified trust subtitle and print-hidden /showcase link in inline and banner variants without auto-seeding", () => {
    for (const variant of ["inline", "banner"] as const) {
      cleanup();
      resetGuidedDemoWorkspace();

      const { container } = render(<GuidedDemoLauncher variant={variant} />);

      const subtitle = screen.getByTestId("guided-demo-trust-subtitle");
      expect(subtitle).toHaveTextContent(EXPECTED_DEMO_TRUST_COPY);
      expect(subtitle).toHaveClass(
        "min-w-0",
        "max-w-full",
        "flex-wrap",
        "tabular-nums",
      );

      // Keep trust subtitle concise (under 20 words total)
      const wordCount = (subtitle.textContent ?? "")
        .replace(/[·→]/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
      expect(wordCount).toBeLessThanOrEqual(20);

      const showcaseLink = within(subtitle).getByTestId(
        "guided-demo-showcase-link",
      );
      expect(showcaseLink).toHaveAttribute("href", "/showcase");
      expect(showcaseLink).toHaveTextContent("Explore showcase →");
      expect(showcaseLink).toHaveClass(
        "al-print-hide",
        "print:hidden",
        "focus-visible:ring-[var(--al-gold)]",
      );

      expect(isGuidedDemoActive()).toBe(false);
      assertDomEditorialCraftClean(container);
    }
  });

  it("keeps active demo state strictly at 4 workspace jump/compare links and restores trust anchor on Reset Demo", () => {
    const { container } = render(<GuidedDemoLauncher variant="inline" />);

    expect(
      screen.getByTestId("guided-demo-trust-subtitle"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    expect(isGuidedDemoActive()).toBe(true);
    expect(
      screen.queryByTestId("guided-demo-trust-subtitle"),
    ).not.toBeInTheDocument();

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(within(launcher).getAllByRole("link")).toHaveLength(4);
    assertDomEditorialCraftClean(container);

    fireEvent.click(screen.getByTestId("reset-guided-demo-btn"));
    expect(isGuidedDemoActive()).toBe(false);
    expect(
      screen.getByTestId("guided-demo-trust-subtitle"),
    ).toHaveTextContent(EXPECTED_DEMO_TRUST_COPY);
    expect(
      screen.getByTestId("guided-demo-showcase-link"),
    ).toHaveAttribute("href", "/showcase");
  });
});

// ── 4. Static Source Craft & Hygiene Guard Across All 5 Owned Files ──────────

describe("Static solid-editorial & privacy hygiene across owned conversion files", () => {
  it("enforces zero .al-glass, zero backdrop-blur, zero /NN alpha, zero rgba/hsla, and zero host paths across all 5 owned files", () => {
    for (const filePath of OWNED_SOURCE_FILES) {
      const raw = fs.readFileSync(filePath, "utf8");
      const codeOnly = stripComments(raw);
      const label = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      expect(raw, `${label} zero .al-glass`).not.toMatch(AL_GLASS_RE);
      expect(codeOnly, `${label} zero backdrop-blur`).not.toMatch(
        BACKDROP_BLUR_RE,
      );
      expect(codeOnly, `${label} zero backdrop-filter`).not.toMatch(
        BACKDROP_FILTER_RE,
      );
      expect(raw, `${label} zero color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(raw, `${label} zero rgba/hsla`).not.toMatch(RGBA_HSLA_RE);
      expect(raw, `${label} zero hex-alpha`).not.toMatch(HEX_ALPHA_RE);
      expect(codeOnly, `${label} zero /NN alpha`).not.toMatch(
        ANY_ALPHA_UTILITY_RE,
      );
      expect(raw, `${label} zero Windows host path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${label} zero macOS host path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${label} zero Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
    }
  });
});
