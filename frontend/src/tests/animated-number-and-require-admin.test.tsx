/**
 * Track 151A (98th Vitest Suite) — Unit & component tests for `AnimatedNumber`
 * (`easeOutCubic`, `shouldSnapImmediately`, `AnimatedNumber`) and `RequireAdmin`:
 * - `easeOutCubic`: exact boundary/interior values (`0`, `0.5`, `1`) and safe
 *   clamping for out-of-range/non-finite inputs (`-0.5`, `-Infinity`, `2`, `Infinity`, `NaN`)
 * - `shouldSnapImmediately`: `durationMs <= 0`, `NaN`, `prefers-reduced-motion: reduce`,
 *   normal motion (`false`), missing/throwing `matchMedia` and missing `requestAnimationFrame`
 * - `AnimatedNumber`: immediate initial mount snap with `tabular-nums` & custom `testId`,
 *   reduced-motion snap with zero rAF scheduling, smooth `requestAnimationFrame` cubic-out
 *   tweening, clean rAF cancellation on rapid target changes & unmount, safe non-finite
 *   (`NaN`, `Infinity`) handling and recovery
 * - `RequireAdmin`: accessible `require-admin-skeleton` (`aria-busy="true"`), admin role
 *   pass-through, non-admin calm-luxury 403 gate (`require-admin-forbidden`, `role="alert"`,
 *   brushed-gold `<ShieldAlert />` medallion, `require-admin-identity` pill with fallback
 *   `member` role, `← Back to Today` & `Model Settings` links), and query-error 403 without
 *   identity pill
 * - Static + DOM zero `.al-glass` and zero `backdrop-blur` craft invariants
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AnimatedNumber,
  easeOutCubic,
  shouldSnapImmediately,
} from "@/components/AnimatedNumber";
import { RequireAdmin } from "@/components/RequireAdmin";
import type { UserDetail } from "@/types/api";

const { mockFetchMe } = vi.hoisted(() => ({
  mockFetchMe: vi.fn<() => Promise<UserDetail>>(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchMe: () => mockFetchMe(),
  };
});

const originalMatchMedia = window.matchMedia;
const originalRequestAnimationFrame = window.requestAnimationFrame;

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

function createManualRafController() {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();

  const requestSpy = vi
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation((cb: FrameRequestCallback) => {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    });

  const cancelSpy = vi
    .spyOn(window, "cancelAnimationFrame")
    .mockImplementation((id: number) => {
      callbacks.delete(id);
    });

  const flushFrame = (timestamp: number) => {
    const entries = Array.from(callbacks.entries());
    callbacks.clear();
    for (const [, cb] of entries) {
      cb(timestamp);
    }
  };

  return {
    requestSpy,
    cancelSpy,
    callbacks,
    flushFrame,
  };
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

function makeUser(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 11,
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
    ...overrides,
  };
}

function renderRequireAdmin(
  children: React.ReactNode = <div data-testid="admin-console">Operator Console</div>,
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <RequireAdmin>{children}</RequireAdmin>
    </QueryClientProvider>,
  );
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
  mockFetchMe.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
  Object.defineProperty(window, "requestAnimationFrame", {
    configurable: true,
    writable: true,
    value: originalRequestAnimationFrame,
  });
});

// ── 1. easeOutCubic ──────────────────────────────────────────────────────────

describe("easeOutCubic", () => {
  it("computes exact cubic-out values at boundaries and interior points (0, 0.5, 1)", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(0.5)).toBe(0.875);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.25)).toBeCloseTo(1 - Math.pow(0.75, 3), 10);
  });

  it("clamps out-of-range and non-finite inputs safely (-0.5, -Infinity, 2, Infinity, NaN)", () => {
    expect(easeOutCubic(-0.5)).toBe(0);
    expect(easeOutCubic(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(easeOutCubic(Number.NaN)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
    expect(easeOutCubic(Number.POSITIVE_INFINITY)).toBe(1);
  });
});

// ── 2. shouldSnapImmediately ─────────────────────────────────────────────────

describe("shouldSnapImmediately", () => {
  it("returns true for non-positive or non-finite durationMs (0, -50, NaN, Infinity)", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });

    expect(shouldSnapImmediately(0)).toBe(true);
    expect(shouldSnapImmediately(-50)).toBe(true);
    expect(shouldSnapImmediately(Number.NaN)).toBe(true);
    expect(shouldSnapImmediately(Number.POSITIVE_INFINITY)).toBe(true);
  });

  it("returns true when prefers-reduced-motion: reduce matches and false under normal motion", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": true });
    expect(shouldSnapImmediately(260)).toBe(true);

    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    expect(shouldSnapImmediately(260)).toBe(false);
  });

  it("returns true defensively when matchMedia or requestAnimationFrame is unavailable or throws", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    expect(shouldSnapImmediately(260)).toBe(true);

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => {
        throw new Error("matchMedia unavailable");
      },
    });
    expect(shouldSnapImmediately(260)).toBe(true);

    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    Object.defineProperty(window, "requestAnimationFrame", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    expect(shouldSnapImmediately(260)).toBe(true);
  });
});

// ── 3. AnimatedNumber ────────────────────────────────────────────────────────

describe("AnimatedNumber", () => {
  it("snaps immediately on initial mount with tabular-nums, custom testId, className, and style", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    const raf = createManualRafController();

    render(
      <AnimatedNumber
        value={4280}
        format={(v) => `$${Math.round(v).toLocaleString("en-US")}`}
        className="text-xl font-semibold"
        style={{ letterSpacing: "0.01em" }}
        testId="hero-metric"
      />,
    );

    const node = screen.getByTestId("hero-metric");
    expect(node).toHaveTextContent("$4,280");
    expect(node).toHaveClass("tabular-nums", "text-xl", "font-semibold");
    expect(node.style.letterSpacing).toBe("0.01em");
    expect(raf.requestSpy).not.toHaveBeenCalled();
  });

  it("snaps immediately on target update with zero rAF scheduling under prefers-reduced-motion: reduce", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": true });
    const raf = createManualRafController();
    const format = (v: number) => `${v.toFixed(0)}%`;

    const { rerender } = render(
      <AnimatedNumber value={15} format={format} durationMs={260} testId="kpi-pct" />,
    );
    expect(screen.getByTestId("kpi-pct")).toHaveTextContent("15%");

    rerender(
      <AnimatedNumber value={85} format={format} durationMs={260} testId="kpi-pct" />,
    );
    expect(screen.getByTestId("kpi-pct")).toHaveTextContent("85%");
    expect(raf.requestSpy).not.toHaveBeenCalled();

    // Switching back to normal motion afterward starts cleanly from the snapped 85%
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    rerender(
      <AnimatedNumber value={85} format={format} durationMs={260} testId="kpi-pct" />,
    );
    expect(screen.getByTestId("kpi-pct")).toHaveTextContent("85%");
    expect(raf.requestSpy).not.toHaveBeenCalled();
  });

  it("tweens smoothly via requestAnimationFrame using cubic-out easing and settles on target", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    const raf = createManualRafController();
    const format = (v: number) => v.toFixed(1);

    const { rerender } = render(
      <AnimatedNumber value={100} format={format} durationMs={200} testId="tween-val" />,
    );
    expect(screen.getByTestId("tween-val")).toHaveTextContent("100.0");

    rerender(
      <AnimatedNumber value={200} format={format} durationMs={200} testId="tween-val" />,
    );
    expect(raf.requestSpy).toHaveBeenCalledTimes(1);

    act(() => {
      raf.flushFrame(500);
    });
    expect(screen.getByTestId("tween-val")).toHaveTextContent("100.0");

    act(() => {
      raf.flushFrame(600); // t = 0.5 -> easeOutCubic(0.5) = 0.875 -> 187.5
    });
    expect(screen.getByTestId("tween-val")).toHaveTextContent("187.5");

    act(() => {
      raf.flushFrame(700); // t = 1.0 -> exact target 200.0
    });
    expect(screen.getByTestId("tween-val")).toHaveTextContent("200.0");
    expect(raf.callbacks.size).toBe(0);
  });

  it("cancels pending requestAnimationFrame cleanly on rapid updates and unmount", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    const raf = createManualRafController();
    const format = (v: number) => v.toFixed(0);

    const { rerender, unmount } = render(
      <AnimatedNumber value={0} format={format} durationMs={400} testId="rapid-val" />,
    );

    rerender(
      <AnimatedNumber value={100} format={format} durationMs={400} testId="rapid-val" />,
    );
    expect(raf.callbacks.size).toBe(1);

    // Advance partway, then interrupt with a new target
    act(() => {
      raf.flushFrame(1000);
      raf.flushFrame(1200); // t = 0.5 -> 87.5
    });
    expect(screen.getByTestId("rapid-val")).toHaveTextContent("88");
    expect(raf.callbacks.size).toBe(1);

    rerender(
      <AnimatedNumber value={300} format={format} durationMs={400} testId="rapid-val" />,
    );
    expect(raf.cancelSpy).toHaveBeenCalledTimes(1);
    expect(raf.callbacks.size).toBe(1);

    unmount();
    expect(raf.callbacks.size).toBe(0);
    expect(raf.cancelSpy).toHaveBeenCalledTimes(2);
  });

  it("snaps non-finite NaN values safely with zero rAF calls and recovers cleanly to finite updates", () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": false });
    const raf = createManualRafController();
    const format = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : "—");

    const { rerender } = render(
      <AnimatedNumber value={50} format={format} durationMs={260} testId="safe-val" />,
    );
    expect(screen.getByTestId("safe-val")).toHaveTextContent("50.0");

    rerender(
      <AnimatedNumber
        value={Number.NaN}
        format={format}
        durationMs={260}
        testId="safe-val"
      />,
    );
    expect(screen.getByTestId("safe-val")).toHaveTextContent("—");
    expect(raf.requestSpy).not.toHaveBeenCalled();

    // Recovering from NaN to a finite value snaps directly without attempting NaN interpolation
    rerender(
      <AnimatedNumber value={125} format={format} durationMs={260} testId="safe-val" />,
    );
    expect(screen.getByTestId("safe-val")).toHaveTextContent("125.0");
    expect(raf.requestSpy).not.toHaveBeenCalled();
  });
});

// ── 4. RequireAdmin ──────────────────────────────────────────────────────────

describe("RequireAdmin", () => {
  it("renders accessible loading skeleton (require-admin-skeleton, aria-busy='true') while /users/me is pending", () => {
    const deferred = createDeferred<UserDetail>();
    mockFetchMe.mockReturnValueOnce(deferred.promise);

    renderRequireAdmin();

    const skeleton = screen.getByTestId("require-admin-skeleton");
    expect(skeleton).toHaveAttribute("aria-busy", "true");
    expect(skeleton).toHaveAttribute("aria-label", "Checking operator access…");
    expect(screen.queryByTestId("admin-console")).not.toBeInTheDocument();
    expect(screen.queryByTestId("require-admin-forbidden")).not.toBeInTheDocument();
  });

  it("renders protected children when authenticated user carries the admin role", async () => {
    mockFetchMe.mockResolvedValueOnce(makeUser({ role: "admin", email: "ops@marketpulse.test" }));

    renderRequireAdmin();

    expect(await screen.findByTestId("admin-console")).toHaveTextContent("Operator Console");
    expect(screen.queryByTestId("require-admin-skeleton")).not.toBeInTheDocument();
    expect(screen.queryByTestId("require-admin-forbidden")).not.toBeInTheDocument();
  });

  it("renders calm-luxury 403 operator gate with identity pill, ShieldAlert medallion, Back to Today, and Model Settings links for non-admin users", async () => {
    mockFetchMe.mockResolvedValueOnce(
      makeUser({ email: "member@marketpulse.test", role: "user" }),
    );

    const view = renderRequireAdmin();

    const card = await screen.findByTestId("require-admin-forbidden");
    expect(card).toHaveAttribute("role", "alert");
    expect(card).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-[var(--al-outline)]",
      "min-w-0",
      "max-w-full",
    );

    expect(screen.getByText("403 — Operator only")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Admin access required" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "This surface is reserved for system operators. If you think you should have access, contact the workspace administrator.",
      ),
    ).toBeInTheDocument();

    const identityPill = screen.getByTestId("require-admin-identity");
    expect(identityPill).toHaveTextContent("Signed in as member@marketpulse.test · user");

    const backLink = screen.getByRole("link", { name: "← Back to Today" });
    expect(backLink).toHaveAttribute("href", "/");

    const settingsLink = screen.getByTestId("require-admin-settings-link");
    expect(settingsLink).toHaveTextContent("Model Settings");
    expect(settingsLink).toHaveAttribute("href", "/settings");

    // Brushed-gold medallion with decorative ShieldAlert icon
    expect(card.querySelector("svg")).not.toBeNull();
    view.unmount();

    // Verify blank/missing role falls back cleanly to "member"
    mockFetchMe.mockResolvedValueOnce(
      makeUser({ email: "guest@marketpulse.test", role: "" }),
    );
    renderRequireAdmin();
    expect(await screen.findByTestId("require-admin-identity")).toHaveTextContent(
      "Signed in as guest@marketpulse.test · member",
    );
  });

  it("renders 403 operator gate without identity pill when /users/me query fails", async () => {
    mockFetchMe.mockRejectedValueOnce(new Error("401 Unauthorized"));

    renderRequireAdmin();

    const card = await screen.findByTestId("require-admin-forbidden");
    expect(card).toHaveAttribute("role", "alert");
    expect(screen.getByText("403 — Operator only")).toBeInTheDocument();
    expect(screen.queryByTestId("require-admin-identity")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← Back to Today" })).toHaveAttribute("href", "/");
    expect(screen.getByTestId("require-admin-settings-link")).toHaveAttribute("href", "/settings");
  });
});

// ── 5. Zero .al-glass & Zero backdrop-blur Invariants ────────────────────────

describe("zero .al-glass & zero backdrop-blur craft invariants", () => {
  it("renders zero .al-glass and zero backdrop-blur classes in the DOM across AnimatedNumber and all RequireAdmin states", async () => {
    mockMatchMedia({ "(prefers-reduced-motion: reduce)": true });

    // 1. AnimatedNumber
    const numView = render(
      <AnimatedNumber value={99.5} format={(v) => `${v.toFixed(1)}%`} testId="guard-num" />,
    );
    assertDomZeroGlassOrBlur(numView.container);
    numView.unmount();

    // 2. RequireAdmin loading skeleton
    const deferred = createDeferred<UserDetail>();
    mockFetchMe.mockReturnValueOnce(deferred.promise);
    const loadingView = renderRequireAdmin();
    expect(screen.getByTestId("require-admin-skeleton")).toBeInTheDocument();
    assertDomZeroGlassOrBlur(loadingView.container);
    loadingView.unmount();

    // 3. RequireAdmin non-admin 403 gate
    mockFetchMe.mockResolvedValueOnce(makeUser({ role: "user" }));
    const forbiddenView = renderRequireAdmin();
    await screen.findByTestId("require-admin-forbidden");
    assertDomZeroGlassOrBlur(forbiddenView.container);
    forbiddenView.unmount();

    // 4. RequireAdmin query-error 403 gate
    mockFetchMe.mockRejectedValueOnce(new Error("Network error"));
    const errorView = renderRequireAdmin();
    await screen.findByTestId("require-admin-forbidden");
    assertDomZeroGlassOrBlur(errorView.container);
    errorView.unmount();
  });

  it("enforces zero .al-glass and zero backdrop-blur tokens statically in AnimatedNumber.tsx and RequireAdmin.tsx", () => {
    const animatedNumberSource = fs.readFileSync(
      path.resolve(__dirname, "../components/AnimatedNumber.tsx"),
      "utf8",
    );
    const requireAdminSource = fs.readFileSync(
      path.resolve(__dirname, "../components/RequireAdmin.tsx"),
      "utf8",
    );

    for (const source of [animatedNumberSource, requireAdminSource]) {
      expect(source).not.toMatch(/\bal-glass\b/);
      expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    }
  });
});
