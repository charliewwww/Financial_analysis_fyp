/**
 * Track 152C — Institutional `/login` & `/signup` Entry Craft, Dev-Login Parity
 * & Strict Next.js 16 Export / Zero-Glass Guards (103rd Vitest suite, 16 tests):
 * - `LoginPage`: solid editorial `.al-magnetic-card` (`login-auth-card`),
 *   3-pill `auth-proof-strip`, Google configured CTA, devLogin fallback,
 *   unconfigured notice, all 4 OAuth `error` codes (`not_configured`,
 *   `oauth_failed`, `email_unverified`, `suspended`) + unknown error fallback
 *   in `login-error-alert` (`role="alert"`), Next.js `<Link href="/signup">`,
 *   and `auth-plans-link` (`/plans`)
 * - `SignupPage`: matching solid editorial `.al-magnetic-card`
 *   (`signup-auth-card`), 3-pill `auth-proof-strip`, Google configured CTA,
 *   `dev_login_available` parity (`signup-dev-login-link`), unconfigured notice,
 *   Next.js `<Link href="/login">`, and `auth-plans-link` (`/plans`)
 * - Magnetic specular hover (`--mx`/`--my`), strict Next.js 16 default-only
 *   exports, and static + DOM zero `.al-glass` / zero `backdrop-blur` guards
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

import LoginPage from "@/app/login/page";
import SignupPage from "@/app/signup/page";
import type { AuthConfig } from "@/lib/api";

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

function createFreshQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderWithQueryClient(ui: React.ReactElement) {
  const qc = createFreshQueryClient();
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function assertDomZeroGlassOrBlur(container: HTMLElement) {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  }
}

beforeEach(() => {
  mockUseSearchParams.mockReset();
  mockUseSearchParams.mockReturnValue(new URLSearchParams());
  mockFetchAuthConfig.mockReset();
  mockGoogleLoginUrl.mockReset();
  mockGoogleLoginUrl.mockReturnValue("/api/v1/auth/login");
  mockDevLoginUrl.mockReset();
  mockDevLoginUrl.mockReturnValue("/api/v1/auth/dev-login");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

// ── 1. LoginPage (/login) ────────────────────────────────────────────────────

describe("LoginPage (/login)", () => {
  it("renders solid editorial login-auth-card, 3-pill auth-proof-strip, Google CTA, /signup link, and auth-plans-link", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const card = await screen.findByTestId("login-auth-card");
    expect(card).toHaveClass(
      "al-magnetic-card",
      "bg-white",
      "dark:bg-[#161e2e]",
      "min-w-0",
      "max-w-full",
      "border-[var(--al-outline)]",
    );
    expect(card.className).toContain("bg-[var(--al-surface-card)]");

    expect(screen.getByRole("img", { name: "MarketPulse" })).toHaveAttribute(
      "width",
      "40",
    );
    expect(
      screen.getByRole("heading", { name: "Sign in to MarketPulse" }),
    ).toBeInTheDocument();

    const proofStrip = screen.getByTestId("auth-proof-strip");
    expect(within(proofStrip).getByText("US + HKEX")).toBeInTheDocument();
    expect(within(proofStrip).getByText("4-Desk AI Debate")).toBeInTheDocument();
    expect(within(proofStrip).getByText("$0 Local Ollama")).toBeInTheDocument();

    await waitFor(() => {
      expect(mockFetchAuthConfig).toHaveBeenCalledTimes(1);
    });

    const googleCta = screen.getByRole("link", {
      name: /Continue with Google/i,
    });
    expect(googleCta).toHaveAttribute("href", "/api/v1/auth/login");

    const signupLink = screen.getByRole("link", { name: "Create one" });
    expect(signupLink).toHaveAttribute("href", "/signup");

    const plansLink = screen.getByTestId("auth-plans-link");
    expect(plansLink).toHaveAttribute("href", "/plans");
    expect(plansLink).toHaveTextContent("Explore Plans & Verified Proof →");
  });

  it("renders brushed-gold dev-login CTA and local dev helper copy when !google_configured && dev_login_available", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });

    renderWithQueryClient(<LoginPage />);

    const devCta = await screen.findByTestId("login-dev-login-link");
    expect(devCta).toHaveAttribute("href", "/api/v1/auth/dev-login");
    expect(devCta).toHaveTextContent("Continue in development mode");
    expect(devCta).toHaveClass("al-gold-gradient");
    expect(
      screen.getByText(/Google sign-in isn't configured, so this uses the local dev account/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Continue with Google/i }),
    ).not.toBeInTheDocument();
  });

  it("renders unconfigured fallback notice when !google_configured && !dev_login_available", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const notice = await screen.findByTestId("login-unconfigured-notice");
    expect(notice).toHaveTextContent(
      "Sign-in isn't configured yet. Please contact the administrator.",
    );
    expect(
      screen.queryByRole("link", { name: /Continue with Google/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("login-dev-login-link"),
    ).not.toBeInTheDocument();
  });

  it("renders high-contrast solid rose login-error-alert for error=not_configured", async () => {
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams("error=not_configured"),
    );
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const alert = await screen.findByTestId("login-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveClass(
      "bg-rose-50",
      "text-rose-700",
      "dark:bg-[#2a1219]",
      "dark:text-rose-200",
    );
    expect(alert).toHaveTextContent(
      "Sign-in isn't available yet. Please contact the administrator.",
    );
    expect(alert.querySelector("svg")).not.toBeNull();
  });

  it("renders login-error-alert for error=oauth_failed", async () => {
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams("error=oauth_failed"),
    );
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const alert = await screen.findByTestId("login-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(
      "Google sign-in didn't complete. Please try again.",
    );
  });

  it("renders login-error-alert for error=email_unverified", async () => {
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams("error=email_unverified"),
    );
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const alert = await screen.findByTestId("login-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(
      "Your Google email isn't verified. Verify it with Google, then try again.",
    );
  });

  it("renders login-error-alert for error=suspended", async () => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams("error=suspended"));
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const alert = await screen.findByTestId("login-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(
      "Your access has been suspended. Contact the administrator.",
    );
  });

  it("renders fallback error copy inside login-error-alert for an unknown error code", async () => {
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams("error=provider_timeout"),
    );
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const alert = await screen.findByTestId("login-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent("Sign-in failed. Please try again.");
  });

  it("omits login-error-alert when no error param is present and defaults to Google CTA while auth config is pending", () => {
    const deferred = createDeferred<AuthConfig>();
    mockFetchAuthConfig.mockReturnValueOnce(deferred.promise);

    renderWithQueryClient(<LoginPage />);

    expect(screen.queryByTestId("login-error-alert")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Continue with Google/i }),
    ).toHaveAttribute("href", "/api/v1/auth/login");
  });
});

// ── 2. SignupPage (/signup) & Magnetic Polish ────────────────────────────────

describe("SignupPage (/signup)", () => {
  it("renders solid editorial signup-auth-card, 3-pill auth-proof-strip, Google CTA, /login link, and auth-plans-link", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<SignupPage />);

    const card = await screen.findByTestId("signup-auth-card");
    expect(card).toHaveClass(
      "al-magnetic-card",
      "bg-white",
      "dark:bg-[#161e2e]",
      "min-w-0",
      "max-w-full",
      "border-[var(--al-outline)]",
    );
    expect(card.className).toContain("bg-[var(--al-surface-card)]");

    expect(screen.getByRole("img", { name: "MarketPulse" })).toHaveAttribute(
      "width",
      "40",
    );
    expect(
      screen.getByRole("heading", { name: "Create your account" }),
    ).toBeInTheDocument();

    const proofStrip = screen.getByTestId("auth-proof-strip");
    expect(within(proofStrip).getByText("US + HKEX")).toBeInTheDocument();
    expect(within(proofStrip).getByText("4-Desk AI Debate")).toBeInTheDocument();
    expect(within(proofStrip).getByText("$0 Local Ollama")).toBeInTheDocument();

    await waitFor(() => {
      expect(mockFetchAuthConfig).toHaveBeenCalledTimes(1);
    });

    const googleCta = screen.getByRole("link", { name: /Sign up with Google/i });
    expect(googleCta).toHaveAttribute("href", "/api/v1/auth/login");

    const loginLink = screen.getByRole("link", { name: "Sign in" });
    expect(loginLink).toHaveAttribute("href", "/login");

    const plansLink = screen.getByTestId("auth-plans-link");
    expect(plansLink).toHaveAttribute("href", "/plans");
    expect(plansLink).toHaveTextContent("Explore Plans & Verified Proof →");
  });

  it("renders brushed-gold signup-dev-login-link and dev helper copy when !google_configured && dev_login_available", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });

    renderWithQueryClient(<SignupPage />);

    const devCta = await screen.findByTestId("signup-dev-login-link");
    expect(devCta).toHaveAttribute("href", "/api/v1/auth/dev-login");
    expect(devCta).toHaveTextContent("Continue in development mode");
    expect(devCta).toHaveClass("al-gold-gradient");
    expect(
      screen.getByText(/Google sign-in isn't configured, so this uses the local dev account/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Sign up with Google/i }),
    ).not.toBeInTheDocument();
  });

  it("renders unconfigured fallback notice when !google_configured && !dev_login_available", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: false,
    });

    renderWithQueryClient(<SignupPage />);

    const notice = await screen.findByTestId("signup-unconfigured-notice");
    expect(notice).toHaveTextContent(
      "Google sign-in isn't configured yet. Please contact the administrator.",
    );
    expect(
      screen.queryByTestId("signup-dev-login-link"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Sign up with Google/i }),
    ).not.toBeInTheDocument();
  });

  it("defaults to Sign up with Google CTA while auth config fetch is still pending", () => {
    const deferred = createDeferred<AuthConfig>();
    mockFetchAuthConfig.mockReturnValueOnce(deferred.promise);

    renderWithQueryClient(<SignupPage />);

    expect(
      screen.getByRole("link", { name: /Sign up with Google/i }),
    ).toHaveAttribute("href", "/api/v1/auth/login");
    expect(
      screen.queryByTestId("signup-unconfigured-notice"),
    ).not.toBeInTheDocument();
  });

  it("updates --mx and --my magnetic specular pointer variables on both login-auth-card and signup-auth-card", async () => {
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    mockFetchAuthConfig.mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });

    const loginView = renderWithQueryClient(<LoginPage />);
    const loginCard = await screen.findByTestId("login-auth-card");
    vi.spyOn(loginCard, "getBoundingClientRect").mockReturnValue({
      left: 40,
      top: 60,
      right: 440,
      bottom: 460,
      width: 400,
      height: 400,
      x: 40,
      y: 60,
      toJSON: () => ({}),
    });
    fireEvent.mouseMove(loginCard, { clientX: 165, clientY: 145 });
    act(() => {
      rafCallbacks.splice(0).forEach((cb) => cb(16));
    });
    expect(loginCard.style.getPropertyValue("--mx")).toBe("125px");
    expect(loginCard.style.getPropertyValue("--my")).toBe("85px");
    loginView.unmount();

    const signupView = renderWithQueryClient(<SignupPage />);
    const signupCard = await screen.findByTestId("signup-auth-card");
    vi.spyOn(signupCard, "getBoundingClientRect").mockReturnValue({
      left: 20,
      top: 30,
      right: 420,
      bottom: 430,
      width: 400,
      height: 400,
      x: 20,
      y: 30,
      toJSON: () => ({}),
    });
    fireEvent.mouseMove(signupCard, { clientX: 110, clientY: 95 });
    act(() => {
      rafCallbacks.splice(0).forEach((cb) => cb(32));
    });
    expect(signupCard.style.getPropertyValue("--mx")).toBe("90px");
    expect(signupCard.style.getPropertyValue("--my")).toBe("65px");
    signupView.unmount();
  });
});

// ── 3. Strict Next.js 16 Exports & Zero-Glass / Zero-Blur Invariants ─────────

describe("Next.js 16 export & zero-glass / zero-backdrop-blur guards", () => {
  it("enforces strictly default-only exports and Next.js <Link> internal routing on login/page.tsx and signup/page.tsx", async () => {
    const [loginMod, signupMod] = await Promise.all([
      import("@/app/login/page"),
      import("@/app/signup/page"),
    ]);

    expect(Object.keys(loginMod)).toEqual(["default"]);
    expect(typeof loginMod.default).toBe("function");
    expect(Object.keys(signupMod)).toEqual(["default"]);
    expect(typeof signupMod.default).toBe("function");

    const loginSource = fs.readFileSync(
      path.resolve(__dirname, "../app/login/page.tsx"),
      "utf8",
    );
    const signupSource = fs.readFileSync(
      path.resolve(__dirname, "../app/signup/page.tsx"),
      "utf8",
    );

    expect(loginSource).not.toMatch(/<a\s+[^>]*href="\/signup"/);
    expect(loginSource).toMatch(/<Link\s+href="\/signup"/);
    expect(loginSource).toMatch(/<Link\s+href="\/plans"/);
    expect(loginSource).toMatch(/<a\s+href=\{googleLoginUrl\(\)\}/);
    expect(loginSource).toMatch(/<a\s+href=\{devLoginUrl\(\)\}/);

    expect(signupSource).not.toMatch(/<a\s+[^>]*href="\/login"/);
    expect(signupSource).toMatch(/<Link\s+href="\/login"/);
    expect(signupSource).toMatch(/<Link\s+href="\/plans"/);
    expect(signupSource).toMatch(/<a\s+href=\{googleLoginUrl\(\)\}/);
    expect(signupSource).toMatch(/<a\s+href=\{devLoginUrl\(\)\}/);
  });

  it("enforces zero .al-glass and zero backdrop-blur statically and across rendered LoginPage and SignupPage states", async () => {
    const loginSource = fs.readFileSync(
      path.resolve(__dirname, "../app/login/page.tsx"),
      "utf8",
    );
    const signupSource = fs.readFileSync(
      path.resolve(__dirname, "../app/signup/page.tsx"),
      "utf8",
    );

    for (const source of [loginSource, signupSource]) {
      expect(source).not.toMatch(/\bal-glass\b/);
      expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    }

    // LoginPage with OAuth error alert + dev-login fallback
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams("error=oauth_failed"),
    );
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });
    const loginView = renderWithQueryClient(<LoginPage />);
    await screen.findByTestId("login-dev-login-link");
    expect(screen.getByTestId("login-error-alert")).toBeInTheDocument();
    assertDomZeroGlassOrBlur(loginView.container);
    loginView.unmount();

    // SignupPage with dev-login fallback
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });
    const signupView = renderWithQueryClient(<SignupPage />);
    await screen.findByTestId("signup-dev-login-link");
    assertDomZeroGlassOrBlur(signupView.container);
    signupView.unmount();
  });
});
