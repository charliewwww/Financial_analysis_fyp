/**
 * Cycle 248 — Track 248B (`373rd` Vitest Suite, EXACTLY `20` tests):
 * Backend OAuth Configuration Hardening (`backend/app/core/oauth.py`) Static
 * Contracts + `<LoginPage />` Sign-In Mode Indicator Pill (`Google OIDC Active`,
 * `Local Dev Mode`, `Sign-In Setup Pending`), Strict Next.js 16 Default-Only
 * Export, and Full 13-Layer CI Fortress Static + Rendered DOM Audits.
 *
 * - Block 1 — Backend `oauth.py` Static Hardening, Pytest Contract & Privacy Audit (5 tests):
 *   1. Verifies `_is_real_secret(value: str | None) -> bool` and `_PLACEHOLDER_SECRETS`
 *      rejecting all 11 placeholder stubs, non-strings, and blank/whitespace values.
 *   2. Verifies `google_configured()` checks `_is_real_secret(...)` on all 3 secrets
 *      and requires `>= 16`-char stripped `session_secret_key` in production.
 *   3. Verifies idempotent `ensure_google_registered() -> bool` checks existing
 *      registration, strips `client_id`/`client_secret`, and runs at import time.
 *   4. Verifies `backend/tests/test_oauth_config_hardening.py` defines strictly 5
 *      pytest tests covering placeholder rejection, production length floor, dev
 *      credentials, idempotent registration, and `_is_real_secret()` edge cases.
 *   5. Enforces repo privacy & hygiene (`0` host paths, `0` personal handles, `0`
 *      duplicate checkmarks) across all 4 Track 248B deliverables.
 *
 * - Block 2 — `app/login/page.tsx` Next.js 16 Export & 13-Layer Static Audits (5 tests):
 *   6. Enforces strict Next.js 16 default-only export (static + runtime) and
 *      Next.js `<Link>` internal routing on `app/login/page.tsx`.
 *   7. Passes Layers 1–12 static scan on `app/login/page.tsx` (`0` glass/blur/
 *      color blending/non-scrim `/NN` or bracketed alpha) with non-vacuous proofs.
 *   8. Passes Layer 13 static scan on `app/login/page.tsx` (`0` functional alpha,
 *      `0` hex-alpha, `0` CSS Color Level 4 slash-alpha) in raw & stripped source.
 *   9. Enforces mobile `390x844` wrap classes (`min-w-0`, `max-w-full`, `flex-wrap`,
 *      `break-words`) and `0` `setState` in `useEffect` in `app/login/page.tsx`.
 *  10. Verifies all preserved `data-testid` anchors including `login-auth-mode-pill`.
 *
 * - Block 3 — Rendered `<LoginPage />` Mode Pill, Graceful States & 13-Layer DOM Audits (10 tests):
 *  11. Renders solid emerald `Google OIDC Active` pill (`data-auth-mode="google"`)
 *      with exact Light/Dark emerald tokens when `google_configured: true`.
 *  12. Renders solid brushed-gold `Local Dev Mode` pill (`data-auth-mode="dev"`)
 *      with exact Light/Dark brushed-gold tokens when dev fallback is active.
 *  13. Renders solid neutral slate `Sign-In Setup Pending` pill (`data-auth-mode="unconfigured"`)
 *      with solid Light/Dark slate tokens when neither Google nor dev login is available.
 *  14. Prioritizes `Google OIDC Active` when both `google_configured` and
 *      `dev_login_available` are true simultaneously.
 *  15. Omits `login-auth-mode-pill` while `/api/v1/auth/config` is pending and
 *      reveals it cleanly once config resolves without flashing error states.
 *  16. Handles `/api/v1/auth/config` fetch rejection gracefully without rendering
 *      a misleading mode pill or breaking the login card.
 *  17. Keeps `auth-proof-strip` strictly as a 3-pill strip cleanly separated from
 *      `login-auth-mode-pill` inside `login-auth-card`.
 *  18. Coexists cleanly with all OAuth `error` query params (`not_configured`,
 *      `oauth_failed`, `email_unverified`, `suspended`, unknown) alongside the mode pill.
 *  19. Enforces mobile `390x844` wrap safety and strictly `0` nested interactive
 *      controls across all 3 resolved auth config states.
 *  20. Runs exhaustive rendered 13-Layer CI Fortress DOM audit across Google OIDC,
 *      Local Dev Mode, Sign-In Setup Pending, and Error Alert rendered states.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import LoginPage from "@/app/login/page";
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

// ── File Paths & Permanent 13-Layer CI Fortress Scanners ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const BACKEND_OAUTH_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "core",
  "oauth.py",
);
const BACKEND_OAUTH_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_oauth_config_hardening.py",
);
const LOGIN_PAGE_PATH = path.join(SRC_ROOT, "app", "login", "page.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "oauth-config-hardening-and-login-mode-pill.test.tsx",
);

const ALL_TRACK_DELIVERABLES = [
  BACKEND_OAUTH_PATH,
  BACKEND_OAUTH_TEST_PATH,
  LOGIN_PAGE_PATH,
  SELF_SUITE_PATH,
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
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder|caret|accent|fill|stroke)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d{1,3}\b/g;
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

const EMERALD_MODE_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-700",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const GOLD_MODE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SLATE_MODE_CLASSES = [
  "border-[var(--al-outline)]",
  "bg-slate-100",
  "text-slate-700",
  "dark:border-slate-700",
  "dark:bg-[#0f172a]",
  "dark:text-slate-300",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanAlphaTokens(code: string): string[] {
  return code.match(ANY_ALPHA_UTILITY_GLOBAL_RE) ?? [];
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

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  const interactiveSelector = "a, button, input, select, textarea";
  for (const node of Array.from(root.querySelectorAll(interactiveSelector))) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

function assertDomThirteenLayerClean(root: HTMLElement): void {
  assertZeroNestedInteractives(root);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const html = root.innerHTML;
  expect(html).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
  expect(html).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  expect(html).not.toMatch(COLOR_MIX_RE);
  expect(html).not.toMatch(AL_GLASS_RE);
  expect(html).not.toMatch(BACKDROP_BLUR_RE);
  expect(html).not.toMatch(BACKDROP_FILTER_RE);

  const nodes = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const style = el.getAttribute("style") ?? "";
    const fill = el.getAttribute("fill") ?? "";
    const stroke = el.getAttribute("stroke") ?? "";

    for (const val of [cls, style, fill, stroke]) {
      expect(val).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(val).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(val).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(val).not.toMatch(COLOR_MIX_RE);
      expect(val).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(scanAlphaTokens(cls)).toEqual([]);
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
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend `oauth.py` Static Hardening, Pytest Contract & Privacy (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1: Backend oauth.py static hardening, pytest contract & privacy audit", () => {
  it("1. verifies oauth.py defines _is_real_secret() and rejects all 11 placeholder stubs, non-strings, and blank values", () => {
    const src = fs.readFileSync(BACKEND_OAUTH_PATH, "utf8");

    expect(src).toMatch(/def\s+_is_real_secret\(\s*value:\s*str\s*\|\s*None\s*\)\s*->\s*bool/);
    expect(src).toContain("isinstance(value, str)");
    expect(src).toContain("value.strip()");
    expect(src).toContain("_PLACEHOLDER_SECRETS");

    const requiredStubs = [
      "changeme",
      "change-me",
      "replace-me",
      "replace_me",
      "placeholder",
      "your-client-id",
      "your-client-secret",
      "your-secret",
      "todo",
      "xxx",
      "...",
    ];
    for (const stub of requiredStubs) {
      expect(src, `missing placeholder stub ${stub}`).toContain(`"${stub}"`);
    }
  });

  it("2. verifies google_configured() validates all 3 credentials with _is_real_secret() and enforces >= 16-char session secret in production", () => {
    const src = fs.readFileSync(BACKEND_OAUTH_PATH, "utf8");

    expect(src).toContain("MIN_PRODUCTION_SESSION_SECRET_LEN = 16");
    expect(src).toContain("_is_real_secret(settings.google_client_id)");
    expect(src).toContain("_is_real_secret(settings.google_client_secret)");
    expect(src).toContain("_is_real_secret(settings.session_secret_key)");
    expect(src).toContain('settings.app_env == "production"');
    expect(src).toMatch(
      /len\(settings\.session_secret_key\.strip\(\)\)\s*<\s*MIN_PRODUCTION_SESSION_SECRET_LEN/,
    );
  });

  it("3. verifies idempotent ensure_google_registered() checks existing registration, strips credentials, and runs at import time", () => {
    const src = fs.readFileSync(BACKEND_OAUTH_PATH, "utf8");

    expect(src).toMatch(/def\s+ensure_google_registered\(\)\s*->\s*bool/);
    expect(src).toContain("if not google_configured():");
    expect(src).toContain('getattr(oauth, "_clients", None)');
    expect(src).toContain('oauth.create_client("google")');
    expect(src).toContain("client_id=settings.google_client_id.strip()");
    expect(src).toContain("client_secret=settings.google_client_secret.strip()");
    expect(src).toMatch(/^ensure_google_registered\(\)\s*$/m);
  });

  it("4. verifies backend/tests/test_oauth_config_hardening.py defines EXACTLY 5 pytest contract tests", () => {
    const src = fs.readFileSync(BACKEND_OAUTH_TEST_PATH, "utf8");
    const testDefs = src.match(/^\s*(?:async\s+)?def\s+test_[a-zA-Z0-9_]+\s*\(/gm) ?? [];

    expect(testDefs).toHaveLength(5);
    expect(src).toContain("google_configured");
    expect(src).toContain("ensure_google_registered");
    expect(src).toContain("_is_real_secret");
    expect(src).toContain("MIN_PRODUCTION_SESSION_SECRET_LEN");
  });

  it("5. enforces zero private host paths, zero personal handles, and zero double checkmarks across all 4 Track 248B deliverables", () => {
    for (const filePath of ALL_TRACK_DELIVERABLES) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, filePath).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, filePath).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, filePath).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), filePath).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, filePath).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — `app/login/page.tsx` Next.js 16 Export & 13-Layer Static Audits (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2: app/login/page.tsx Next.js 16 export & 13-Layer CI Fortress static audits", () => {
  it("6. enforces strict Next.js 16 default-only export (static + runtime) and Next.js <Link> internal routing on app/login/page.tsx", async () => {
    const mod = await import("@/app/login/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const code = stripCommentsPreserveLines(fs.readFileSync(LOGIN_PAGE_PATH, "utf8"));
    expect(code).not.toMatch(
      /^\s*export\s+(?!default\b)(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{|\*)/m,
    );
    expect(code).toMatch(/\bexport\s+default\s+function\s+LoginPage\b/);
    expect(code).toMatch(/<Link\s+href="\/signup"/);
    expect(code).toMatch(/<Link\s+href="\/plans"/);
  });

  it("7. passes Layers 1–12 static scan on app/login/page.tsx with non-vacuous positive & negative scanner proofs", () => {
    // Non-vacuous scanner self-checks
    const positiveProbe = [
      "bg-emerald-50/80",
      "border-[var(--al-gold)]/50",
      "dark:bg-emerald-950/40",
      "ring-[var(--al-gold)]/60",
    ].join(" ");
    expect(scanAlphaTokens(positiveProbe)).toHaveLength(4);
    expect(
      scanAlphaTokens(
        "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b]",
      ),
    ).toEqual([]);

    const raw = fs.readFileSync(LOGIN_PAGE_PATH, "utf8");
    const code = stripCommentsPreserveLines(raw);

    for (const content of [raw, code]) {
      expect(scanAlphaTokens(content)).toEqual([]);
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
    }
  });

  it("8. passes Layer 13 static scan on app/login/page.tsx (0 functional alpha, 0 hex-alpha, 0 slash-alpha) with non-vacuous proofs", () => {
    const sampleRgba = `${["rg", "ba"].join("")}(15, 23, 42, 0.5)`;
    const sampleHsla = `${["hs", "la"].join("")}(210, 40%, 96%, 0.4)`;
    const sampleHex8 = ["#0d241b", "80"].join("");
    const sampleHex4 = ["#fff", "8"].join("");
    const sampleSlash = `${"oklch"}(1 0 0 / 10%)`;

    expect(sampleRgba).toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(sampleHsla).toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(sampleHex8).toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(sampleHex4).toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(sampleSlash).toMatch(LAYER_13C_SLASH_ALPHA_RE);

    expect("#0d241b #241d0c #0f172a #fff").not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect("rgb(15, 23, 42)").not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect("rgb(15, 23, 42)").not.toMatch(LAYER_13C_SLASH_ALPHA_RE);

    const raw = fs.readFileSync(LOGIN_PAGE_PATH, "utf8");
    const code = stripCommentsPreserveLines(raw);

    for (const content of [raw, code]) {
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }
  });

  it("9. verifies mobile 390x844 wrap safety tokens and zero setState inside useEffect in app/login/page.tsx", () => {
    const code = stripCommentsPreserveLines(fs.readFileSync(LOGIN_PAGE_PATH, "utf8"));

    expect(code).toContain("min-w-0");
    expect(code).toContain("max-w-full");
    expect(code).toContain("flex-wrap");
    expect(code).toContain("break-words");

    const effectBlocks =
      code.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("10. verifies all preserved login/page.tsx data-testid anchors including login-auth-mode-pill", () => {
    const src = fs.readFileSync(LOGIN_PAGE_PATH, "utf8");

    const requiredTestIds = [
      "login-auth-card",
      "auth-proof-strip",
      "login-auth-mode-pill",
      "login-error-alert",
      "login-google-link",
      "login-dev-login-link",
      "login-dev-helper",
      "login-unconfigured-notice",
      "login-disclaimer",
      "auth-plans-link",
    ];
    for (const testId of requiredTestIds) {
      expect(src, `missing data-testid=${testId}`).toContain(
        `data-testid="${testId}"`,
      );
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered `<LoginPage />` Mode Pill, Graceful States & DOM Audit (10)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3: Rendered LoginPage sign-in mode indicator pill & 13-Layer DOM audits", () => {
  it("11. renders solid emerald login-auth-mode-pill ('Google OIDC Active') when google_configured is true", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const pill = await screen.findByTestId("login-auth-mode-pill");
    expect(pill).toHaveAttribute("data-auth-mode", "google");
    expect(pill).toHaveTextContent("Google OIDC Active");
    expect(pill).toHaveClass("rounded-full", "border", ...EMERALD_MODE_CLASSES);
    expect(screen.getByTestId("login-google-link")).toHaveAttribute(
      "href",
      "/api/v1/auth/login",
    );
  });

  it("12. renders solid brushed-gold login-auth-mode-pill ('Local Dev Mode') when !google_configured && dev_login_available", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });

    renderWithQueryClient(<LoginPage />);

    const pill = await screen.findByTestId("login-auth-mode-pill");
    expect(pill).toHaveAttribute("data-auth-mode", "dev");
    expect(pill).toHaveTextContent("Local Dev Mode");
    expect(pill).toHaveClass("rounded-full", "border", ...GOLD_MODE_CLASSES);
    expect(screen.getByTestId("login-dev-login-link")).toHaveAttribute(
      "href",
      "/api/v1/auth/dev-login",
    );
    expect(screen.getByTestId("login-dev-helper")).toBeInTheDocument();
  });

  it("13. renders solid neutral slate login-auth-mode-pill ('Sign-In Setup Pending') when neither Google nor dev login is available", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const pill = await screen.findByTestId("login-auth-mode-pill");
    expect(pill).toHaveAttribute("data-auth-mode", "unconfigured");
    expect(pill).toHaveTextContent("Sign-In Setup Pending");
    expect(pill).toHaveClass("rounded-full", "border", ...SLATE_MODE_CLASSES);
    expect(screen.getByTestId("login-unconfigured-notice")).toBeInTheDocument();
  });

  it("14. prioritizes 'Google OIDC Active' over 'Local Dev Mode' when both flags are true", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: true,
    });

    renderWithQueryClient(<LoginPage />);

    const pill = await screen.findByTestId("login-auth-mode-pill");
    expect(pill).toHaveAttribute("data-auth-mode", "google");
    expect(pill).toHaveTextContent("Google OIDC Active");
    expect(pill).toHaveClass(...EMERALD_MODE_CLASSES);
    expect(screen.getByTestId("login-google-link")).toBeInTheDocument();
    expect(screen.queryByTestId("login-dev-login-link")).not.toBeInTheDocument();
  });

  it("15. omits login-auth-mode-pill while /api/v1/auth/config is loading and reveals it smoothly once resolved", async () => {
    const deferred = createDeferred<AuthConfig>();
    mockFetchAuthConfig.mockReturnValueOnce(deferred.promise);

    renderWithQueryClient(<LoginPage />);

    expect(screen.queryByTestId("login-auth-mode-pill")).not.toBeInTheDocument();
    expect(screen.getByTestId("login-google-link")).toBeInTheDocument();

    deferred.resolve({
      google_configured: false,
      dev_login_available: true,
    });

    const pill = await screen.findByTestId("login-auth-mode-pill");
    expect(pill).toHaveTextContent("Local Dev Mode");
    expect(screen.getByTestId("login-dev-login-link")).toBeInTheDocument();
  });

  it("16. handles /api/v1/auth/config error gracefully without rendering a misleading mode pill or breaking the login card", async () => {
    mockFetchAuthConfig.mockRejectedValueOnce(new Error("Network offline"));

    const { container } = renderWithQueryClient(<LoginPage />);

    await waitFor(() => {
      expect(mockFetchAuthConfig).toHaveBeenCalledTimes(1);
    });

    expect(screen.getByTestId("login-auth-card")).toBeInTheDocument();
    expect(screen.queryByTestId("login-auth-mode-pill")).not.toBeInTheDocument();
    expect(screen.getByTestId("login-google-link")).toHaveAttribute(
      "href",
      "/api/v1/auth/login",
    );
    expect(screen.getByRole("link", { name: "Create one" })).toHaveAttribute(
      "href",
      "/signup",
    );
    expect(screen.getByTestId("auth-plans-link")).toHaveAttribute(
      "href",
      "/plans",
    );
    assertDomThirteenLayerClean(container);
  });

  it("17. preserves auth-proof-strip strictly as a 3-pill strip cleanly separated from login-auth-mode-pill", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    renderWithQueryClient(<LoginPage />);

    const card = await screen.findByTestId("login-auth-card");
    const proofStrip = within(card).getByTestId("auth-proof-strip");
    const modePill = await within(card).findByTestId("login-auth-mode-pill");

    expect(proofStrip.querySelectorAll("span")).toHaveLength(3);
    expect(within(proofStrip).getByText("US + HKEX")).toBeInTheDocument();
    expect(within(proofStrip).getByText("4-Desk AI Debate")).toBeInTheDocument();
    expect(within(proofStrip).getByText("$0 Local Ollama")).toBeInTheDocument();
    expect(proofStrip.contains(modePill)).toBe(false);
    expect(card.contains(modePill)).toBe(true);
  });

  it("18. coexists cleanly with OAuth error query codes alongside the resolved sign-in mode pill", async () => {
    const cases: Array<[string, AuthConfig, string, RegExp]> = [
      [
        "not_configured",
        { google_configured: false, dev_login_available: false },
        "Sign-In Setup Pending",
        /Sign-in isn't available yet/i,
      ],
      [
        "oauth_failed",
        { google_configured: true, dev_login_available: false },
        "Google OIDC Active",
        /Google sign-in didn't complete/i,
      ],
      [
        "email_unverified",
        { google_configured: true, dev_login_available: false },
        "Google OIDC Active",
        /Google email isn't verified/i,
      ],
      [
        "suspended",
        { google_configured: true, dev_login_available: false },
        "Google OIDC Active",
        /access has been suspended/i,
      ],
      [
        "unknown_err",
        { google_configured: false, dev_login_available: true },
        "Local Dev Mode",
        /Sign-in failed\. Please try again\./i,
      ],
    ];

    for (const [errCode, cfg, expectedPill, expectedAlert] of cases) {
      mockUseSearchParams.mockReturnValue(new URLSearchParams(`error=${errCode}`));
      mockFetchAuthConfig.mockResolvedValueOnce(cfg);

      const view = renderWithQueryClient(<LoginPage />);
      const pill = await screen.findByTestId("login-auth-mode-pill");
      expect(pill).toHaveTextContent(expectedPill);
      expect(pill).not.toHaveAttribute("role", "alert");

      const alert = screen.getByTestId("login-error-alert");
      expect(alert).toHaveAttribute("role", "alert");
      expect(alert).toHaveTextContent(expectedAlert);
      view.unmount();
    }
  });

  it("19. enforces mobile 390x844 wrap safety and strictly zero nested interactive controls across all 3 auth modes", async () => {
    const configs: AuthConfig[] = [
      { google_configured: true, dev_login_available: false },
      { google_configured: false, dev_login_available: true },
      { google_configured: false, dev_login_available: false },
    ];

    for (const cfg of configs) {
      mockFetchAuthConfig.mockResolvedValueOnce(cfg);
      const view = renderWithQueryClient(<LoginPage />);

      const card = await screen.findByTestId("login-auth-card");
      const pill = await screen.findByTestId("login-auth-mode-pill");
      const proofStrip = screen.getByTestId("auth-proof-strip");

      expect(card).toHaveClass("w-full", "min-w-0", "max-w-full");
      expect(pill).toHaveClass("max-w-full", "flex-wrap");
      expect(proofStrip).toHaveClass("max-w-full", "flex-wrap");
      assertZeroNestedInteractives(view.container);
      view.unmount();
    }
  });

  it("20. passes full rendered 13-Layer CI Fortress DOM audit across Google OIDC, Local Dev, Setup Pending, and Error Alert states", async () => {
    const scenarios: Array<{ query: string; cfg: AuthConfig }> = [
      {
        query: "",
        cfg: { google_configured: true, dev_login_available: false },
      },
      {
        query: "",
        cfg: { google_configured: false, dev_login_available: true },
      },
      {
        query: "",
        cfg: { google_configured: false, dev_login_available: false },
      },
      {
        query: "error=oauth_failed",
        cfg: { google_configured: true, dev_login_available: false },
      },
    ];

    for (const { query, cfg } of scenarios) {
      mockUseSearchParams.mockReturnValue(new URLSearchParams(query));
      mockFetchAuthConfig.mockResolvedValueOnce(cfg);

      const view = renderWithQueryClient(<LoginPage />);
      await screen.findByTestId("login-auth-mode-pill");
      assertDomThirteenLayerClean(view.container);
      view.unmount();
    }
  });
});
