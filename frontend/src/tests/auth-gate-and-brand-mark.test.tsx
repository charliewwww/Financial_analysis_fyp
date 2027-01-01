/**
 * Track 150B — Unit & component tests for `BrandMark` and `AuthGate`:
 * - `BrandMark`: accessible SVG (`role="img"`, `aria-label`, `viewBox="0 0 32 32"`),
 *   default 24x24 & custom `size`/`title`/`className`, gold gradient stops, and
 *   collision-free `useId()` gradient IDs + matching `fill="url(#...)"` across
 *   concurrently mounted instances
 * - `isPublicAuthPath`: `/login`, `/login/`, `/login/callback`, `/signup`,
 *   `/signup/verify`, `null`, `""`, `/`, `/login-help`, `/portfolio`
 * - `AuthGate`: public pass-through without calling `fetchMe`, pending skeleton,
 *   authenticated children rendering, 401 & 403 `router.replace("/login")` with
 *   solid editorial `auth-gate-redirect` pill, non-401/403 recovery card
 *   (`auth-gate-error-card`) with `Retry Session` (`playDeskSound("tick")`,
 *   disabled `"Retrying…"` state, clean recovery into children on retry success)
 * - Strict zero `.al-glass` and zero `backdrop-blur` DOM + static source guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthGate, isPublicAuthPath } from "@/components/AuthGate";
import { BrandMark, type BrandMarkProps } from "@/components/BrandMark";
import { ApiError } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import type { UserDetail } from "@/types/api";

const { mockFetchMe, mockUsePathname, mockRouterReplace, mockRouter } =
  vi.hoisted(() => {
    const replace = vi.fn();
    return {
      mockFetchMe: vi.fn<() => Promise<UserDetail>>(),
      mockUsePathname: vi.fn<() => string | null>(() => "/portfolio"),
      mockRouterReplace: replace,
      mockRouter: { replace },
    };
  });

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => mockRouter,
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchMe: () => mockFetchMe(),
  };
});

const SAMPLE_USER: UserDetail = {
  id: 7,
  email: "analyst@marketpulse.test",
  username: "Desk Analyst",
  saved_sectors: ["ai_infra"],
  preferences: {},
  role: "user",
  status: "active",
  picture: null,
  last_login_at: "2026-12-24T04:00:00Z",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-12-24T04:00:00Z",
};

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderAuthGate(
  children: React.ReactNode = <div data-testid="protected-content">Desk Workspace</div>,
) {
  const queryClient = createTestQueryClient();
  const rendered = render(
    <QueryClientProvider client={queryClient}>
      <AuthGate>{children}</AuthGate>
    </QueryClientProvider>,
  );
  return { ...rendered, queryClient };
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
  mockUsePathname.mockReturnValue("/portfolio");
  mockFetchMe.mockReset();
  mockRouterReplace.mockReset();
  window.localStorage.clear();
  setDeskSoundEnabled(false);
});

afterEach(() => {
  cleanup();
  setDeskSoundEnabled(false);
  window.localStorage.clear();
  vi.restoreAllMocks();
});

// ── 1. BrandMark SVG & collision-free gradient craft ─────────────────────────

describe("<BrandMark />", () => {
  it("renders an accessible 24x24 SVG with viewBox, gold gradient stops, and waveform path by default", () => {
    const { container } = render(<BrandMark />);
    const svg = screen.getByRole("img", { name: "MarketPulse" });

    expect(svg.tagName.toLowerCase()).toBe("svg");
    expect(svg).toHaveAttribute("width", "24");
    expect(svg).toHaveAttribute("height", "24");
    expect(svg).toHaveAttribute("viewBox", "0 0 32 32");

    const gradient = container.querySelector("linearGradient");
    expect(gradient).not.toBeNull();
    const gradId = gradient?.getAttribute("id") ?? "";
    expect(gradId).toMatch(/^mp-brand-grad-[a-zA-Z0-9_-]+$/);

    const stops = Array.from(container.querySelectorAll("stop"));
    expect(stops).toHaveLength(2);
    expect(stops[0]).toHaveAttribute("stop-color", "var(--al-gold)");
    expect(stops[1]).toHaveAttribute("stop-color", "var(--al-gold-light)");

    const rect = container.querySelector("rect");
    expect(rect).toHaveAttribute("fill", `url(#${gradId})`);

    const pulsePath = container.querySelector("path");
    expect(pulsePath).toHaveAttribute(
      "d",
      "M5 18 L11 18 L14 9 L18 23 L21 14 L24 18 L27 18",
    );
  });

  it("applies custom size, title, and className via exported BrandMarkProps", () => {
    const props: BrandMarkProps = {
      size: 40,
      title: "MarketPulse Crest",
      className: "shrink-0 custom-brand-mark",
    };
    render(<BrandMark {...props} />);
    const svg = screen.getByRole("img", { name: "MarketPulse Crest" });

    expect(svg).toHaveAttribute("width", "40");
    expect(svg).toHaveAttribute("height", "40");
    expect(svg).toHaveAttribute("class", "shrink-0 custom-brand-mark");
  });

  it("generates distinct non-colliding gradient IDs and matching rect fill urls when two instances mount together", () => {
    const { container } = render(
      <div>
        <BrandMark size={24} title="Header Mark" />
        <BrandMark size={32} title="Gate Mark" />
      </div>,
    );

    const svgs = Array.from(container.querySelectorAll("svg"));
    expect(svgs).toHaveLength(2);

    const gradientIds = svgs.map((svg) => {
      const gradient = svg.querySelector("linearGradient");
      const rect = svg.querySelector("rect");
      const id = gradient?.getAttribute("id") ?? "";
      expect(id).toMatch(/^mp-brand-grad-[a-zA-Z0-9_-]+$/);
      expect(id).not.toContain(":");
      expect(rect?.getAttribute("fill")).toBe(`url(#${id})`);
      return id;
    });

    expect(new Set(gradientIds).size).toBe(2);
    expect(gradientIds[0]).not.toBe(gradientIds[1]);
  });
});

// ── 2. Pure helper: isPublicAuthPath ─────────────────────────────────────────

describe("isPublicAuthPath", () => {
  it("returns true for /login, /login/, and /login/callback", () => {
    expect(isPublicAuthPath("/login")).toBe(true);
    expect(isPublicAuthPath("/login/")).toBe(true);
    expect(isPublicAuthPath("/login/callback")).toBe(true);
    expect(isPublicAuthPath("/login/callback/")).toBe(true);
  });

  it("returns true for /signup, /signup/, and nested signup sub-paths", () => {
    expect(isPublicAuthPath("/signup")).toBe(true);
    expect(isPublicAuthPath("/signup/")).toBe(true);
    expect(isPublicAuthPath("/signup/step-2")).toBe(true);
    expect(isPublicAuthPath("/signup/verify")).toBe(true);
  });

  it("returns false for null, empty string, whitespace, and root /", () => {
    expect(isPublicAuthPath(null)).toBe(false);
    expect(isPublicAuthPath("")).toBe(false);
    expect(isPublicAuthPath("   ")).toBe(false);
    expect(isPublicAuthPath("/")).toBe(false);
  });

  it("returns false for look-alike prefixes and protected application routes", () => {
    expect(isPublicAuthPath("/login-help")).toBe(false);
    expect(isPublicAuthPath("/signup2")).toBe(false);
    expect(isPublicAuthPath("/tickers")).toBe(false);
    expect(isPublicAuthPath("/portfolio")).toBe(false);
  });
});

// ── 3. AuthGate behavior & recovery UX ───────────────────────────────────────

describe("<AuthGate />", () => {
  it("renders children immediately on /login without calling fetchMe or redirecting", () => {
    mockUsePathname.mockReturnValue("/login");
    renderAuthGate(<div data-testid="login-screen">Sign In</div>);

    expect(screen.getByTestId("login-screen")).toBeInTheDocument();
    expect(mockFetchMe).not.toHaveBeenCalled();
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it("renders children immediately on /signup and nested sub-paths without calling fetchMe", () => {
    mockUsePathname.mockReturnValue("/signup/verify");
    renderAuthGate(<div data-testid="signup-screen">Create Account</div>);

    expect(screen.getByTestId("signup-screen")).toBeInTheDocument();
    expect(mockFetchMe).not.toHaveBeenCalled();
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it("shows AppSkeleton (aria-busy='true', Loading…) while fetchMe is pending", () => {
    const deferred = createDeferred<UserDetail>();
    mockFetchMe.mockReturnValueOnce(deferred.promise);

    renderAuthGate();

    const skeleton = screen.getByLabelText("Loading…");
    expect(skeleton).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByTestId("protected-content")).not.toBeInTheDocument();
  });

  it("renders protected children cleanly once fetchMe resolves with an authenticated user", async () => {
    mockFetchMe.mockResolvedValueOnce(SAMPLE_USER);

    renderAuthGate();

    expect(await screen.findByTestId("protected-content")).toBeInTheDocument();
    expect(mockFetchMe).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace).not.toHaveBeenCalled();
    expect(screen.queryByTestId("auth-gate-redirect")).not.toBeInTheDocument();
    expect(screen.queryByTestId("auth-gate-error-card")).not.toBeInTheDocument();
  });

  it("redirects to /login and renders the solid editorial auth-gate-redirect pill on ApiError 401", async () => {
    mockFetchMe.mockRejectedValueOnce(
      new ApiError(401, "You're not signed in, or this action isn't permitted."),
    );

    renderAuthGate();

    const pill = await screen.findByTestId("auth-gate-redirect");
    expect(pill).toHaveTextContent("Redirecting to sign in…");
    expect(pill.className).toContain("bg-white");
    expect(pill.className).toContain("dark:bg-[#161e2e]");

    const mark = pill.querySelector("svg[role='img']");
    expect(mark).not.toBeNull();
    expect(mark).toHaveAttribute("width", "20");
    expect(mark).toHaveAttribute("height", "20");

    await waitFor(() => {
      expect(mockRouterReplace).toHaveBeenCalledTimes(1);
      expect(mockRouterReplace).toHaveBeenCalledWith("/login");
    });
    expect(screen.queryByTestId("protected-content")).not.toBeInTheDocument();
  });

  it("redirects to /login and renders auth-gate-redirect on ApiError 403", async () => {
    mockFetchMe.mockRejectedValueOnce(new ApiError(403, "Access denied."));

    renderAuthGate();

    const pill = await screen.findByTestId("auth-gate-redirect");
    expect(pill).toHaveTextContent("Redirecting to sign in…");

    await waitFor(() => {
      expect(mockRouterReplace).toHaveBeenCalledTimes(1);
      expect(mockRouterReplace).toHaveBeenCalledWith("/login");
    });
    expect(screen.queryByTestId("protected-content")).not.toBeInTheDocument();
  });

  it("renders solid editorial auth-gate-error-card with error message on non-401/403 network failure", async () => {
    mockFetchMe.mockRejectedValueOnce(
      new ApiError(0, "Couldn't reach the analysis server."),
    );

    renderAuthGate();

    const card = await screen.findByTestId("auth-gate-error-card");
    expect(card).toHaveAttribute("role", "alert");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("border-[var(--al-outline)]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");

    const mark = card.querySelector("svg[role='img']");
    expect(mark).not.toBeNull();
    expect(mark).toHaveAttribute("width", "32");
    expect(mark).toHaveAttribute("height", "32");

    expect(card).toHaveTextContent("Session check interrupted");
    expect(card).toHaveTextContent(
      "Couldn't verify your session. Retry below or refresh the page to try again.",
    );
    expect(screen.getByTestId("auth-gate-error-detail")).toHaveTextContent(
      "Couldn't reach the analysis server.",
    );

    const retryBtn = screen.getByTestId("auth-gate-retry-btn");
    expect(retryBtn).toHaveTextContent("Retry Session");
    expect(retryBtn).not.toBeDisabled();
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it("clicking Retry Session plays tick cue, shows disabled Retrying… state, and recovers cleanly into children", async () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");
    const retryDeferred = createDeferred<UserDetail>();

    mockFetchMe
      .mockRejectedValueOnce(new Error("Backend restarting — upstream 503"))
      .mockReturnValueOnce(retryDeferred.promise);

    renderAuthGate();

    const retryBtn = await screen.findByTestId("auth-gate-retry-btn");
    expect(screen.getByTestId("auth-gate-error-detail")).toHaveTextContent(
      "Backend restarting — upstream 503",
    );

    fireEvent.click(retryBtn);

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(mockFetchMe).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("auth-gate-retry-btn")).toBeDisabled();
      expect(screen.getByTestId("auth-gate-retry-btn")).toHaveTextContent(
        "Retrying…",
      );
    });

    await act(async () => {
      retryDeferred.resolve(SAMPLE_USER);
      await retryDeferred.promise;
    });

    expect(await screen.findByTestId("protected-content")).toBeInTheDocument();
    expect(screen.queryByTestId("auth-gate-error-card")).not.toBeInTheDocument();
  });

  it("omits the error detail box when a non-Error or empty-message failure occurs", async () => {
    mockFetchMe.mockRejectedValueOnce(new Error(""));

    renderAuthGate();

    const card = await screen.findByTestId("auth-gate-error-card");
    expect(card).toHaveTextContent("Session check interrupted");
    expect(
      screen.queryByTestId("auth-gate-error-detail"),
    ).not.toBeInTheDocument();
  });
});

// ── 4. Solid editorial zero .al-glass & zero backdrop-blur invariants ────────

describe("zero .al-glass & zero backdrop-blur craft invariants", () => {
  it("renders zero .al-glass and zero backdrop-blur across BrandMark and all AuthGate states", async () => {
    // 1. BrandMark standalone
    const brandView = render(<BrandMark size={32} />);
    assertDomZeroGlassOrBlur(brandView.container);
    brandView.unmount();

    // 2. Pending AppSkeleton state
    const pendingDeferred = createDeferred<UserDetail>();
    mockFetchMe.mockReturnValueOnce(pendingDeferred.promise);
    const pendingView = renderAuthGate();
    expect(screen.getByLabelText("Loading…")).toBeInTheDocument();
    assertDomZeroGlassOrBlur(pendingView.container);
    pendingView.unmount();

    // 3. Unauthenticated redirect pill state
    mockFetchMe.mockRejectedValueOnce(new ApiError(401, "Unauthorized"));
    const redirectView = renderAuthGate();
    await screen.findByTestId("auth-gate-redirect");
    assertDomZeroGlassOrBlur(redirectView.container);
    redirectView.unmount();

    // 4. Non-401/403 recovery card state
    mockFetchMe.mockRejectedValueOnce(new ApiError(502, "Bad Gateway"));
    const errorView = renderAuthGate();
    await screen.findByTestId("auth-gate-error-card");
    assertDomZeroGlassOrBlur(errorView.container);
    errorView.unmount();
  });

  it("enforces zero .al-glass and zero backdrop-blur tokens statically in AuthGate.tsx and BrandMark.tsx", () => {
    const authGateSource = fs.readFileSync(
      path.resolve(__dirname, "../components/AuthGate.tsx"),
      "utf8",
    );
    const brandMarkSource = fs.readFileSync(
      path.resolve(__dirname, "../components/BrandMark.tsx"),
      "utf8",
    );

    for (const source of [authGateSource, brandMarkSource]) {
      expect(source).not.toMatch(/\bal-glass\b/);
      expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    }
  });
});
