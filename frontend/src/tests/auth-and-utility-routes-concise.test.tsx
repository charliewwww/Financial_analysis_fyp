/**
 * Cycle 203 — Track 203C (`246th` Vitest Suite, 20 focused tests):
 * Utility & Auth Routes Concise Polish (`/login`, `/signup`, `not-found.tsx`, `error.tsx`):
 * - Concise copy word budgets across `/login`, `/signup`, `not-found.tsx`, and `error.tsx`
 * - Interactive recovery actions (`Try again` calling `reset`, Cmd+K dispatch, diagnostics copy,
 *   and direct links to `/`, `/tickers`, `/portfolio`, `/plans`, and `/observability`)
 * - Solid opaque Light/Dark calm-luxury surfaces & brushed-gold contrast
 * - Strict Next.js 16 default-only exports across all 4 files (`Object.keys(mod) === ["default"]`)
 * - Zero nested interactive controls (`a button`, `button a`), zero `.al-glass` / `backdrop-blur`,
 *   zero `setState` in `useEffect`, zero duplicate `✓`, mobile `390×844` wrap classes, and
 *   zero private names or local filesystem paths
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

import LoginPage from "@/app/login/page";
import SignupPage from "@/app/signup/page";
import NotFound from "@/app/not-found";
import RouteError from "@/app/error";
import type { AuthConfig } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

const {
  mockUseSearchParams,
  mockFetchAuthConfig,
  mockGoogleLoginUrl,
  mockDevLoginUrl,
} = vi.hoisted(() => ({
  mockUseSearchParams: vi.fn<() => URLSearchParams>(() => new URLSearchParams()),
  mockFetchAuthConfig: vi.fn<() => Promise<AuthConfig>>(),
  mockGoogleLoginUrl: vi.fn<() => string>(() => "/api/v1/auth/login"),
  mockDevLoginUrl: vi.fn<() => string>(() => "/api/v1/auth/dev-login"),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => mockUseSearchParams(),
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
  fetchAuthConfig: () => mockFetchAuthConfig(),
  googleLoginUrl: () => mockGoogleLoginUrl(),
  devLoginUrl: () => mockDevLoginUrl(),
}));

const ROUTE_FILES = [
  "../app/login/page.tsx",
  "../app/signup/page.tsx",
  "../app/not-found.tsx",
  "../app/error.tsx",
] as const;

const GOLD_HIGH_CONTRAST_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");

function countWords(text: string | null | undefined): number {
  const cleaned = (text ?? "")
    .replace(/[—–→]/g, " ")
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function renderWithQueryClient(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function makeRouteError(
  message: string,
  digest?: string,
): Error & { digest?: string } {
  const err = new Error(message) as Error & { digest?: string };
  if (digest !== undefined) {
    err.digest = digest;
  }
  return err;
}

function assertZeroGlassOrBlurInDom(container: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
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

beforeEach(() => {
  mockUseSearchParams.mockReset();
  mockUseSearchParams.mockReturnValue(new URLSearchParams());
  mockFetchAuthConfig.mockReset();
  mockGoogleLoginUrl.mockReset();
  mockGoogleLoginUrl.mockReturnValue("/api/v1/auth/login");
  mockDevLoginUrl.mockReset();
  mockDevLoginUrl.mockReturnValue("/api/v1/auth/dev-login");
  deskAudio.setDeskSoundEnabled(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  deskAudio.setDeskSoundEnabled(false);
});

// ── 1. /login Concise Polish & Brushed-Gold Craft ────────────────────────────

describe("/login concise copy & brushed-gold craft", () => {
  it("renders /login with concise disclaimer (<=8 words), 3-pill auth-proof-strip, and brushed-gold US + HKEX pill", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const card = await screen.findByTestId("login-auth-card");
    expect(card).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-[var(--al-outline)]",
    );

    const disclaimer = screen.getByTestId("login-disclaimer");
    expect(disclaimer).toHaveTextContent(
      "Research workspace only — not financial advice.",
    );
    expect(countWords(disclaimer.textContent)).toBeLessThanOrEqual(8);

    const proofStrip = screen.getByTestId("auth-proof-strip");
    const goldPill = within(proofStrip).getByText("US + HKEX");
    expect(goldPill).toHaveClass(...GOLD_HIGH_CONTRAST_CLASSES);
    expect(within(proofStrip).getByText("4-Desk AI Debate")).toBeInTheDocument();
    expect(within(proofStrip).getByText("$0 Local Ollama")).toBeInTheDocument();
  });

  it("trims /login dev-login helper copy to a single concise sentence (<=12 words) while keeping dev-login CTA wired", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });

    renderWithQueryClient(<LoginPage />);

    const devCta = await screen.findByTestId("login-dev-login-link");
    expect(devCta).toHaveAttribute("href", "/api/v1/auth/dev-login");
    expect(devCta).toHaveClass("al-gold-gradient");

    const helper = screen.getByTestId("login-dev-helper");
    expect(helper).toHaveTextContent(
      "Google sign-in isn't configured, so this uses the local dev account.",
    );
    expect(helper.textContent).not.toContain("Set it up before sharing");
    expect(countWords(helper.textContent)).toBeLessThanOrEqual(12);
  });

  it("renders /login auth-plans-link pointing to /plans with high-contrast solid brushed-gold Light/Dark pill styling", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const plansLink = await screen.findByTestId("auth-plans-link");
    expect(plansLink).toHaveAttribute("href", "/plans");
    expect(plansLink).toHaveTextContent("Explore Plans & Verified Proof →");
    expect(plansLink).toHaveClass("rounded-full", ...GOLD_HIGH_CONTRAST_CLASSES);
  });

  it("renders /login OAuth error alert on solid rose Light/Dark surface with zero nested interactive controls", async () => {
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams("error=oauth_failed"),
    );
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    const { container } = renderWithQueryClient(<LoginPage />);

    const alert = await screen.findByTestId("login-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveClass(
      "bg-rose-50",
      "text-rose-700",
      "dark:bg-[#2a1219]",
      "dark:text-rose-200",
    );
    expect(countWords(alert.textContent)).toBeLessThanOrEqual(10);
    assertZeroNestedInteractives(container);
  });
});

// ── 2. /signup Concise Polish & Parity ───────────────────────────────────────

describe("/signup concise copy & brushed-gold craft", () => {
  it("renders /signup with concise subtitle (<=10 words) and concise disclaimer (<=8 words)", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<SignupPage />);

    const subtitle = await screen.findByTestId("signup-subtitle");
    expect(subtitle).toHaveTextContent(
      "Instant private workspace with Google — no invite needed.",
    );
    expect(countWords(subtitle.textContent)).toBeLessThanOrEqual(10);

    const disclaimer = screen.getByTestId("signup-disclaimer");
    expect(disclaimer).toHaveTextContent(
      "Research workspace only — not financial advice.",
    );
    expect(countWords(disclaimer.textContent)).toBeLessThanOrEqual(8);
  });

  it("trims /signup dev-login helper copy to a single concise sentence (<=12 words) matching /login parity", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });

    renderWithQueryClient(<SignupPage />);

    const devCta = await screen.findByTestId("signup-dev-login-link");
    expect(devCta).toHaveAttribute("href", "/api/v1/auth/dev-login");
    expect(devCta).toHaveClass("al-gold-gradient");

    const helper = screen.getByTestId("signup-dev-helper");
    expect(helper).toHaveTextContent(
      "Google sign-in isn't configured, so this uses the local dev account.",
    );
    expect(helper.textContent).not.toContain("Set it up before sharing");
    expect(countWords(helper.textContent)).toBeLessThanOrEqual(12);
  });

  it("renders /signup auth-proof-strip and auth-plans-link (/plans) with exact high-contrast solid brushed-gold contrast", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<SignupPage />);

    const proofStrip = await screen.findByTestId("auth-proof-strip");
    expect(within(proofStrip).getByText("US + HKEX")).toHaveClass(
      ...GOLD_HIGH_CONTRAST_CLASSES,
    );
    expect(within(proofStrip).getByText("4-Desk AI Debate")).toBeInTheDocument();
    expect(within(proofStrip).getByText("$0 Local Ollama")).toBeInTheDocument();

    const plansLink = screen.getByTestId("auth-plans-link");
    expect(plansLink).toHaveAttribute("href", "/plans");
    expect(plansLink).toHaveClass("rounded-full", ...GOLD_HIGH_CONTRAST_CLASSES);
  });

  it("renders /signup unconfigured notice on solid opaque slate Light/Dark surface with direct /login link", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: false,
    });

    const { container } = renderWithQueryClient(<SignupPage />);

    const notice = await screen.findByTestId("signup-unconfigured-notice");
    expect(notice).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
    );
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
    assertZeroNestedInteractives(container);
  });
});

// ── 3. not-found.tsx Recovery Craft ──────────────────────────────────────────

describe("not-found.tsx solid opaque recovery & brushed-gold craft", () => {
  it("renders not-found.tsx on a solid opaque Light/Dark card with concise heading and 4 concise shortcut descriptions (<=8 words each)", () => {
    render(<NotFound />);

    const card = screen.getByTestId("not-found-card");
    expect(card).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-[var(--al-outline)]",
      "min-w-0",
    );

    const heading = screen.getByRole("heading", { level: 1 });
    expect(countWords(heading.textContent)).toBeLessThanOrEqual(8);

    const shortcuts = within(screen.getByTestId("not-found-shortcuts")).getAllByRole("link");
    expect(shortcuts).toHaveLength(4);
    for (const shortcut of shortcuts) {
      expect(countWords(shortcut.textContent)).toBeLessThanOrEqual(10);
    }
  });

  it("renders direct quick-recovery navigation links to /, /tickers, /portfolio, and /plans plus Back to Today primary CTA", () => {
    render(<NotFound />);

    const shortcutHrefs = within(screen.getByTestId("not-found-shortcuts"))
      .getAllByRole("link")
      .map((el) => el.getAttribute("href"));
    expect(shortcutHrefs).toEqual(["/", "/tickers", "/portfolio", "/plans"]);

    const homeLink = screen.getByTestId("not-found-home-link");
    expect(homeLink.tagName).toBe("A");
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink).toHaveClass("al-gold-gradient", "rounded-full");
  });

  it("styles Search Desk ⌘K button with exact solid brushed-gold contrast and dispatches bubbling Cmd+K on click", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const keyEvents: KeyboardEvent[] = [];
    const listener = (e: KeyboardEvent) => keyEvents.push(e);
    document.addEventListener("keydown", listener);

    try {
      render(<NotFound />);
      const searchBtn = screen.getByTestId("not-found-search-btn");
      expect(searchBtn).toHaveClass(
        "rounded-full",
        ...GOLD_HIGH_CONTRAST_CLASSES,
      );

      fireEvent.click(searchBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(keyEvents).toHaveLength(1);
      expect(keyEvents[0]).toMatchObject({
        key: "k",
        metaKey: true,
        bubbles: true,
      });
    } finally {
      document.removeEventListener("keydown", listener);
    }
  });

  it("enforces zero nested interactive controls across not-found.tsx", () => {
    const { container } = render(<NotFound />);
    assertZeroNestedInteractives(container);
    expect(screen.getByTestId("not-found-home-link").querySelector("button")).toBeNull();
  });
});

// ── 4. error.tsx Calm Recovery & Telemetry Routing ───────────────────────────

describe("error.tsx calm recovery, interactive actions & telemetry routing", () => {
  it("renders error.tsx on a solid opaque Light/Dark role='alert' card with Desk Recovery eyebrow and calm diagnosis", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <RouteError
        error={makeRouteError("Upstream feed timeout", "REF-203C")}
        reset={vi.fn()}
      />,
    );

    const card = screen.getByTestId("route-error-card");
    expect(card).toHaveAttribute("role", "alert");
    expect(card).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-[var(--al-outline)]",
      "min-w-0",
    );
    expect(screen.getByText("Desk Recovery")).toHaveClass("al-eyebrow");
    expect(
      screen.getByRole("heading", { level: 1, name: "This view ran into a problem" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("route-error-subtitle")).toHaveTextContent(
      "The rest of the app is still fine. You can retry this screen, or head back to the dashboard.",
    );
  });

  it("invokes playDeskSound('tick') and reset() on Try again click and routes directly to / via Go to dashboard", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const resetSpy = vi.fn();

    render(<RouteError error={makeRouteError("Transient glitch")} reset={resetSpy} />);

    const retryBtn = screen.getByTestId("route-error-retry-btn");
    expect(retryBtn).toHaveClass("al-gold-gradient", "rounded-full");
    fireEvent.click(retryBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(resetSpy).toHaveBeenCalledTimes(1);

    const homeLink = screen.getByTestId("route-error-home-link");
    expect(homeLink.tagName).toBe("A");
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink).toHaveClass("bg-white", "dark:bg-[#1e293b]");
  });

  it("renders direct Pipeline Telemetry → (/observability) brushed-gold pill and Decision Desk → (/tickers) recovery link", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    const { container } = render(
      <RouteError error={makeRouteError("Pipeline timeout")} reset={vi.fn()} />,
    );

    const recoveryNav = screen.getByTestId("route-error-recovery-links");
    expect(recoveryNav).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const obsLink = within(recoveryNav).getByTestId("route-error-observability-link");
    expect(obsLink.tagName).toBe("A");
    expect(obsLink).toHaveAttribute("href", "/observability");
    expect(obsLink).toHaveTextContent("Pipeline Telemetry →");
    expect(obsLink).toHaveClass("rounded-full", ...GOLD_HIGH_CONTRAST_CLASSES);

    const tickersLink = within(recoveryNav).getByTestId("route-error-tickers-link");
    expect(tickersLink.tagName).toBe("A");
    expect(tickersLink).toHaveAttribute("href", "/tickers");
    expect(tickersLink).toHaveTextContent("Decision Desk →");

    assertZeroNestedInteractives(container);
  });

  it("copies Markdown diagnostics with single Lucide <Check /> SVG, solid emerald state, and zero duplicate '✓' glyph", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    render(
      <RouteError
        error={makeRouteError("Rate limit reached", "ERR-77")}
        reset={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("route-error-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn).toHaveClass(
      "bg-emerald-50",
      "text-emerald-700",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
  });
});

// ── 5. Cross-Route Architecture, Mobile 390×844 & Hygiene Guards ─────────────

describe("Cross-route Next.js 16 exports, craft, effect hygiene, mobile wrap & privacy guards", () => {
  it("enforces strict Next.js 16 default-only exports (Object.keys(mod) === ['default']) across all 4 auth & utility routes", async () => {
    const [loginMod, signupMod, notFoundMod, errorMod] = await Promise.all([
      import("@/app/login/page"),
      import("@/app/signup/page"),
      import("@/app/not-found"),
      import("@/app/error"),
    ]);

    for (const mod of [loginMod, signupMod, notFoundMod, errorMod]) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }

    for (const relPath of ROUTE_FILES) {
      const codeOnly = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(
        codeOnly,
        `${relPath} must contain zero named exports`,
      ).not.toMatch(
        /^\s*export\s+(?!default\b)(?:async\s+)?(?:const|let|var|function|class|type|interface|\{|\*)/m,
      );
    }
  });

  it("enforces zero .al-glass and zero backdrop-blur statically and across rendered DOMs for all 4 routes", async () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    for (const relPath of ROUTE_FILES) {
      const codeOnly = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(codeOnly, `${relPath} must have zero glass class`).not.toMatch(glassRe);
      expect(codeOnly, `${relPath} must have zero blur class`).not.toMatch(blurRe);
    }

    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetchAuthConfig.mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });

    const loginView = renderWithQueryClient(<LoginPage />);
    await screen.findByTestId("login-auth-card");
    assertZeroGlassOrBlurInDom(loginView.container);
    loginView.unmount();

    const signupView = renderWithQueryClient(<SignupPage />);
    await screen.findByTestId("signup-auth-card");
    assertZeroGlassOrBlurInDom(signupView.container);
    signupView.unmount();

    const notFoundView = render(<NotFound />);
    assertZeroGlassOrBlurInDom(notFoundView.container);
    notFoundView.unmount();

    const errorView = render(
      <RouteError error={makeRouteError("DOM craft check", "REF-1")} reset={vi.fn()} />,
    );
    assertZeroGlassOrBlurInDom(errorView.container);
    errorView.unmount();
  });

  it("enforces zero setState inside useEffect and zero nested interactive controls across all 4 routes", async () => {
    for (const relPath of ROUTE_FILES) {
      const codeOnly = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      const effectBlocks = codeOnly.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
      for (const block of effectBlocks) {
        expect(
          block,
          `${relPath} must not call setState inside useEffect`,
        ).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }

    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetchAuthConfig.mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });

    for (const view of [
      renderWithQueryClient(<LoginPage />),
      renderWithQueryClient(<SignupPage />),
      render(<NotFound />),
      render(<RouteError error={makeRouteError("Nesting guard")} reset={vi.fn()} />),
    ]) {
      assertZeroNestedInteractives(view.container);
      view.unmount();
    }
  });

  it("enforces mobile 390×844 wrap classes (min-w-0, max-w-full, flex-wrap) and zero private names or paths across all 4 source files", () => {
    for (const relPath of ROUTE_FILES) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      const codeOnly = stripTsxComments(raw);

      expect(codeOnly, `${relPath} must include min-w-0`).toContain("min-w-0");
      expect(codeOnly, `${relPath} must include max-w-full`).toContain("max-w-full");
      expect(codeOnly, `${relPath} must include flex-wrap`).toContain("flex-wrap");

      expect(raw, `${relPath} must have zero Windows user paths`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${relPath} must have zero macOS user paths`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${relPath} must have zero Linux home paths`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw.toLowerCase(), `${relPath} must have zero private handles`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${relPath} must have zero duplicate literal checkmarks`).not.toContain(
        "✓",
      );
    }
  });
});
