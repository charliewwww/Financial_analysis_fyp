/**
 * Cycle 250 — Track 250B (`379th` Vitest Suite, EXACTLY `20` tests):
 * Backend Users Repository Hardening (`backend/app/db/repositories/users.py`)
 * Static Contracts + `<UserMenu />` Safe Avatar URL Guard (`isSafeHttpCitationUrl`),
 * Crisp Solid Editorial Initials Fallback, Malicious URI Scheme Neutralization,
 * Workspace Pulse / Copy Pulse / Desk Audio / Sign Out Coexistence, and Full
 * 14-Layer CI Fortress Static + Rendered DOM Audits.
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

import { isSafeHttpCitationUrl } from "@/components/CitationDrawer";
import { UserMenu } from "@/components/UserMenu";
import * as api from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  seedSampleDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type { UserDetail } from "@/types/api";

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

// ── File Paths & 14-Layer CI Fortress Patterns ───────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const USERS_REPO_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "users.py",
);
const USERS_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_users_repo_hardening.py",
);
const USER_MENU_PATH = path.join(SRC_ROOT, "components", "UserMenu.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "users-repo-hardening-and-user-menu-safe-avatar.test.tsx",
);

const ALL_TRACK_DELIVERABLES = [
  USERS_REPO_PATH,
  USERS_TEST_PATH,
  USER_MENU_PATH,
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
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder:text|placeholder|caret|accent|fill|stroke)-(?:[a-z0-9#-]+|\[[^\]]+\])\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const UNSAFE_SCHEME_PATTERN = "(?:javascript|data|vbscript|file)";
const LAYER_14A_LITERAL_UNSAFE_HREF_RE = new RegExp(
  `\\bhref\\s*=\\s*(?:["']\\s*${UNSAFE_SCHEME_PATTERN}:|\\{\\s*["'\`]\\s*${UNSAFE_SCHEME_PATTERN}:)`,
  "i",
);
const LAYER_14A_DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;
const UNSAFE_DOM_SCHEME_RE = /^\s*(?:javascript|data|vbscript|file|blob):/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

const GOOGLE_AVATAR_URL =
  "https://lh3.googleusercontent.com/a/ACg8ocK-safe-desk-avatar=s96-c";
const SECONDARY_AVATAR_URL =
  "https://avatars.example.com/u/marketpulse-member-2.png";

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function findAlphaTokens(code: string, allowScrim = false): string[] {
  const found: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(code)) !== null) {
    const token = match[1] ?? "";
    if (!token) continue;
    if (allowScrim && ALLOWED_SCRIM_RE.test(token)) continue;
    found.push(token);
  }
  return found;
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const effectRegex = /(?:React\.)?useEffect\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = effectRegex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let body = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx] ?? "";
      if (ch === "(") depth += 1;
      else if (ch === ")") depth -= 1;
      if (depth > 0) body += ch;
      idx += 1;
    }
    bodies.push(body);
  }
  return bodies;
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  const selector = "a, button, input, select, textarea";
  for (const el of Array.from(root.querySelectorAll(selector))) {
    expect(el.querySelector(selector)).toBeNull();
  }
}

function assertDomFourteenLayerClean(root: HTMLElement): void {
  assertZeroNestedInteractives(root);
  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(FORBIDDEN_WIN_PATH);
  expect(text).not.toContain(FORBIDDEN_MAC_PATH);
  expect(text).not.toContain(FORBIDDEN_HOME_PATH);
  expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

  for (const anchor of Array.from(
    root.querySelectorAll<HTMLAnchorElement>("a"),
  )) {
    const href = anchor.getAttribute("href") ?? "";
    expect(UNSAFE_DOM_SCHEME_RE.test(href)).toBe(false);
    if (anchor.getAttribute("target") === "_blank") {
      expect(anchor.getAttribute("rel")).toContain("noopener");
      expect(anchor.getAttribute("rel")).toContain("noreferrer");
    }
  }

  for (const img of Array.from(root.querySelectorAll<HTMLImageElement>("img"))) {
    const src = img.getAttribute("src") ?? "";
    expect(UNSAFE_DOM_SCHEME_RE.test(src)).toBe(false);
    expect(isSafeHttpCitationUrl(src)).toBe(true);
  }

  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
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
    expect(findAlphaTokens(` ${cls} `, false)).toEqual([]);
  }
}

// ── Shared User & Store Fixtures ─────────────────────────────────────────────

function makeUser(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 250,
    email: "alice@desk.io",
    username: "Alice Chen",
    saved_sectors: ["semiconductors"],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-25T10:00:00Z",
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-12-25T10:00:00Z",
    ...overrides,
  };
}

function renderUserMenu(queryClient?: QueryClient) {
  const qc =
    queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
  const view = render(
    <QueryClientProvider client={qc}>
      <UserMenu />
    </QueryClientProvider>,
  );
  return { ...view, qc };
}

function setReviewedToday(tickers: readonly string[]) {
  const key = getCommuteReviewedStorageKey();
  if (tickers.length === 0) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify([...tickers]));
  }
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function resetAllStores() {
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  vi.useRealTimers();
  resetAllStores();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  resetAllStores();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend users.py Repo Hardening Static Contracts & Privacy (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend users.py Repository Hardening Static Contracts & Privacy (5 tests)", () => {
  // 1
  it("1. verifies _safe_http_url import, _normalize_email, _sanitize_picture, _VALID_ROLES, and _VALID_STATUSES in users.py", () => {
    const source = fs.readFileSync(USERS_REPO_PATH, "utf8");

    expect(source).toContain(
      "from app.pipeline.signal_extractor import _safe_http_url",
    );
    expect(source).toContain("def _normalize_email(email: str) -> str:");
    expect(source).toContain('(email or "").strip().lower()');
    expect(source).toContain(
      "def _sanitize_picture(url: str | None) -> str | None:",
    );
    expect(source).toContain("_safe_http_url(url)");
    expect(source).toContain('_VALID_ROLES = frozenset({"user", "admin"})');
    expect(source).toContain(
      '_VALID_STATUSES = frozenset({"active", "suspended"})',
    );
  });

  // 2
  it("2. verifies _normalize_email and case/whitespace-insensitive func.lower(func.trim(...)) lookup across all 6 user repo queries", () => {
    const source = fs.readFileSync(USERS_REPO_PATH, "utf8");

    expect(source).toContain(
      "func.lower(func.trim(user_details.c.email)) == norm_email",
    );
    // Called across get_or_create, update_profile, get_by_email, record_login, set_role, set_status
    expect(
      source.match(/\bnorm_email\s*=\s*_normalize_email\s*\(\s*email\s*\)/g)
        ?.length ?? 0,
    ).toBeGreaterThanOrEqual(6);
    // Zero raw case-sensitive email equality lookups remain
    expect(source).not.toContain("user_details.c.email == email");
  });

  // 3
  it("3. verifies _sanitize_picture on writes & reads, ValueError role/status guards, and fresh-user update_profile fallback", () => {
    const source = fs.readFileSync(USERS_REPO_PATH, "utf8");

    // Read sanitization in _row_to_schema + write sanitization in get_or_create & record_login
    expect(source).toContain('d["picture"] = _sanitize_picture(d.get("picture"))');
    expect(
      source.match(/_sanitize_picture\s*\(/g)?.length ?? 0,
    ).toBeGreaterThanOrEqual(3);

    // Role & status ValueError guards + safe role coercion
    expect(source).toContain("if norm_role not in _VALID_ROLES:");
    expect(source).toContain("if norm_status not in _VALID_STATUSES:");
    expect(source.match(/raise ValueError\(/g)?.length ?? 0).toBeGreaterThanOrEqual(
      2,
    );
    expect(source).toContain('_normalize_optional_role(role) or "user"');

    // update_profile fallback creates and applies supplied saved_sectors/preferences
    expect(source).toContain("get_or_create(db, norm_email, username=username)");
    expect(source).toContain("if saved_sectors is None and preferences is None:");
  });

  // 4
  it("4. verifies backend/tests/test_users_repo_hardening.py defines strictly 5 pytest tests covering all hardening contracts", () => {
    const testSource = fs.readFileSync(USERS_TEST_PATH, "utf8");
    const testDefs =
      testSource.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    expect(testSource).toContain("  Alice@Example.COM ");
    expect(testSource).toContain("alice@example.com");
    expect(testSource).toContain("https://lh3.googleusercontent.com/");
    expect(testSource).toContain("javascript:alert(1)");
    expect(testSource).toContain("superadmin");
    expect(testSource).toContain("deleted");
    expect(testSource).toContain("pytest.raises(ValueError)");
  });

  // 5
  it("5. enforces privacy & copy hygiene (0 host paths, 0 personal handles, 0 duplicate checkmarks) across all 4 Track 250B deliverables", () => {
    expect(`bad ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`bad ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`bad ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of ALL_TRACK_DELIVERABLES) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.relative(REPO_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — UserMenu.tsx Static 14-Layer CI Fortress & Safe Avatar Guard (4)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — UserMenu.tsx Static 14-Layer CI Fortress & Safe Avatar Contracts (4 tests)", () => {
  // 6
  it("6. verifies UserMenu.tsx imports isSafeHttpCitationUrl, guards <img> strictly, handles onError fallback, and avoids setState in useEffect", () => {
    const raw = fs.readFileSync(USER_MENU_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    expect(raw).toContain(
      'import { isSafeHttpCitationUrl } from "@/components/CitationDrawer";',
    );
    expect(raw).toContain("isSafeHttpCitationUrl(rawPicture)");
    expect(raw).toContain("eslint-disable-next-line @next/next/no-img-element");
    expect(raw).toContain('data-testid="user-menu-avatar-img"');
    expect(raw).toContain('data-testid="user-menu-avatar-initials"');
    expect(raw).toContain('referrerPolicy="no-referrer"');
    expect(raw).toContain("onError={() => setFailedAvatarUrl(safePictureUrl)}");

    // Zero setState inside useEffect bodies
    const effectBodies = extractUseEffectBodies(stripped);
    expect(effectBodies.length).toBeGreaterThanOrEqual(2);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  // 7
  it("7. passes Layers 1–12 static scan on UserMenu.tsx with non-vacuous positive & negative proofs", () => {
    expect(findAlphaTokens(" bg-slate-100/80 border-[var(--al-gold)]/40 ")).toEqual([
      "bg-slate-100/80",
      "border-[var(--al-gold)]/40",
    ]);
    expect(findAlphaTokens(" bg-slate-100 border-[var(--al-outline)] ")).toEqual([]);

    const raw = fs.readFileSync(USER_MENU_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(findAlphaTokens(content, false)).toEqual([]);
    }
  });

  // 8
  it("8. passes Layer 13 & Layer 14 static scan on UserMenu.tsx with non-vacuous positive & negative proofs", () => {
    expect(
      LAYER_13A_RGBA_HSLA_RE.test(`${["rg", "ba"].join("")}(15,23,42,0.5)`),
    ).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#1e293b80")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="javascript:alert(1)"')).toBe(
      true,
    );
    expect(LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="/profile"')).toBe(false);

    const raw = fs.readFileSync(USER_MENU_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(content).not.toMatch(LAYER_14A_LITERAL_UNSAFE_HREF_RE);
      expect(content).not.toMatch(LAYER_14A_DANGEROUS_HTML_RE);
    }
  });

  // 9
  it("9. verifies isSafeHttpCitationUrl accepts valid HTTPS/HTTP avatar URLs and rejects all dangerous or malformed schemes", () => {
    expect(isSafeHttpCitationUrl(GOOGLE_AVATAR_URL)).toBe(true);
    expect(isSafeHttpCitationUrl(`  ${GOOGLE_AVATAR_URL}  `)).toBe(true);
    expect(isSafeHttpCitationUrl("http://avatars.example.com/u1.jpg")).toBe(
      true,
    );

    for (const bad of [
      "",
      "   ",
      null,
      undefined,
      "javascript:alert(1)",
      "JAVASCRIPT:void(0)",
      "data:image/svg+xml,<svg onload=alert(1)/>",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "https://lh3.googleusercontent.com/bad path/avatar.png",
      "https://",
      "/relative/avatar.png",
    ]) {
      expect(isSafeHttpCitationUrl(bad)).toBe(false);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <UserMenu /> Safe Avatar, Neutralization & Coexistence (11)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <UserMenu /> Safe Avatar, Attack Neutralization & 14-Layer DOM Audits (11 tests)", () => {
  // 10
  it("10. renders safe trimmed <img> avatar with no-referrer and solid classes when user.picture is a valid HTTPS Google avatar URL", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(
      makeUser({ picture: `  ${GOOGLE_AVATAR_URL}  ` }),
    );

    renderUserMenu();

    const img = await screen.findByTestId("user-menu-avatar-img");
    expect(img.tagName).toBe("IMG");
    expect(img).toHaveAttribute("src", GOOGLE_AVATAR_URL);
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("aria-hidden", "true");
    expect(img).toHaveAttribute("width", "24");
    expect(img).toHaveAttribute("height", "24");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(img.className).toContain("rounded-full");
    expect(img.className).toContain("object-cover");
    expect(img.className).toContain("bg-slate-100");
    expect(img.className).toContain("dark:bg-[#1e293b]");

    expect(screen.queryByTestId("user-menu-avatar-initials")).toBeNull();
    expect(screen.getByTestId("user-menu-trigger")).toHaveAttribute(
      "aria-label",
      "Account menu (alice@desk.io)",
    );
  });

  // 11
  it("11. renders valid http:// avatar <img> and falls back cleanly to solid initials on image load error (and recovers on new URL)", async () => {
    const fetchSpy = vi
      .spyOn(api, "fetchMe")
      .mockResolvedValueOnce(
        makeUser({ picture: "http://avatars.example.com/broken.png" }),
      )
      .mockResolvedValueOnce(makeUser({ picture: SECONDARY_AVATAR_URL }));

    const { qc } = renderUserMenu();

    const brokenImg = await screen.findByTestId("user-menu-avatar-img");
    expect(brokenImg).toHaveAttribute(
      "src",
      "http://avatars.example.com/broken.png",
    );

    // Trigger image load error -> switches to crisp solid initials fallback
    fireEvent.error(brokenImg);
    expect(screen.queryByTestId("user-menu-avatar-img")).toBeNull();
    const initials = screen.getByTestId("user-menu-avatar-initials");
    expect(initials).toHaveTextContent("A");

    // Invalidate query with a different valid URL -> recovers and renders the new <img>
    await act(async () => {
      await qc.invalidateQueries({ queryKey: ["users", "me"] });
    });

    const recoveredImg = await screen.findByTestId("user-menu-avatar-img");
    expect(recoveredImg).toHaveAttribute("src", SECONDARY_AVATAR_URL);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  // 12
  it("12. blocks lowercase and uppercase javascript: user.picture URLs from rendering <img> and shows solid initials fallback", async () => {
    for (const payload of [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(document.domain)",
    ]) {
      vi.spyOn(api, "fetchMe").mockResolvedValueOnce(
        makeUser({ username: "Alice Chen", picture: payload }),
      );
      const { container, unmount } = renderUserMenu();

      await waitFor(() => {
        expect(screen.getByTestId("user-menu-trigger")).toHaveAttribute(
          "title",
          "alice@desk.io",
        );
      });

      expect(container.querySelectorAll("img")).toHaveLength(0);
      expect(screen.queryByTestId("user-menu-avatar-img")).toBeNull();
      const initials = screen.getByTestId("user-menu-avatar-initials");
      expect(initials).toHaveTextContent("A");
      expect(container.innerHTML).not.toContain("javascript:");
      unmount();
    }
  });

  // 13
  it("13. blocks data:image/svg+xml and data:text/html user.picture payloads from rendering <img> and shows solid initials fallback", async () => {
    for (const payload of [
      "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>",
      "data:text/html,<script>alert(1)</script>",
    ]) {
      vi.spyOn(api, "fetchMe").mockResolvedValueOnce(
        makeUser({ username: "Ben Wong", email: "ben@desk.hk", picture: payload }),
      );
      const { container, unmount } = renderUserMenu();

      await waitFor(() => {
        expect(screen.getByTestId("user-menu-trigger")).toHaveAttribute(
          "title",
          "ben@desk.hk",
        );
      });

      expect(container.querySelectorAll("img")).toHaveLength(0);
      expect(screen.queryByTestId("user-menu-avatar-img")).toBeNull();
      expect(screen.getByTestId("user-menu-avatar-initials")).toHaveTextContent(
        "B",
      );
      unmount();
    }
  });

  // 14
  it("14. blocks vbscript: and file:/// user.picture payloads from rendering <img> and shows solid initials fallback", async () => {
    for (const payload of ["vbscript:msgbox(1)", "file:///etc/passwd"]) {
      vi.spyOn(api, "fetchMe").mockResolvedValueOnce(
        makeUser({
          username: "Claire Ho",
          email: "claire@desk.hk",
          picture: payload,
        }),
      );
      const { container, unmount } = renderUserMenu();

      await waitFor(() => {
        expect(screen.getByTestId("user-menu-trigger")).toHaveAttribute(
          "title",
          "claire@desk.hk",
        );
      });

      expect(container.querySelectorAll("img")).toHaveLength(0);
      expect(screen.queryByTestId("user-menu-avatar-img")).toBeNull();
      expect(screen.getByTestId("user-menu-avatar-initials")).toHaveTextContent(
        "C",
      );
      unmount();
    }
  });

  // 15
  it("15. suppresses <img> on malformed/blank/relative/null picture URLs and renders guest ? initials when /users/me rejects", async () => {
    for (const bad of [
      "https://lh3.googleusercontent.com/bad path/avatar.png",
      "   ",
      "/relative/avatar.png",
      null,
    ]) {
      vi.spyOn(api, "fetchMe").mockResolvedValueOnce(
        makeUser({ username: "David Lam", email: "david@desk.hk", picture: bad }),
      );
      const { container, unmount } = renderUserMenu();

      await waitFor(() => {
        expect(screen.getByTestId("user-menu-trigger")).toHaveAttribute(
          "title",
          "david@desk.hk",
        );
      });

      expect(container.querySelectorAll("img")).toHaveLength(0);
      expect(screen.getByTestId("user-menu-avatar-initials")).toHaveTextContent(
        "D",
      );
      unmount();
    }

    // Guest fallback when /users/me fails
    vi.spyOn(api, "fetchMe").mockRejectedValueOnce(new Error("Unauthorized"));
    const { container } = renderUserMenu();
    await waitFor(() => {
      expect(screen.getByTestId("user-menu-trigger")).toHaveAttribute(
        "title",
        "guest",
      );
    });
    expect(container.querySelectorAll("img")).toHaveLength(0);
    expect(screen.getByTestId("user-menu-avatar-initials")).toHaveTextContent(
      "?",
    );
  });

  // 16
  it("16. coexists cleanly with live 2x3 Workspace Pulse grid across US NVDA and HKEX 0700.HK activity while safe avatar <img> is rendered", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(
      makeUser({ picture: GOOGLE_AVATAR_URL }),
    );

    renderUserMenu();
    expect(await screen.findByTestId("user-menu-avatar-img")).toHaveAttribute(
      "src",
      GOOGLE_AVATAR_URL,
    );

    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    act(() => {
      seedSampleDisciplineHistory();
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 20,
        avgCost: 132,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 300,
        avgCost: 390,
        currency: "HKD",
      });
      togglePinnedTicker("NVDA");
      togglePinnedTicker("0700.HK");
      saveTickerNote("0700.HK", "PRIVATE_NOTE_NOT_SHOWN");
      armTickerPlanAlerts({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        entryPrice: 382,
        stopPrice: 350,
        targetPrice: 445,
      });
      setReviewedToday(["NVDA", "0700.HK"]);
    });

    const pulse = screen.getByTestId("user-menu-workspace-pulse");
    expect(within(pulse).getByTestId("user-menu-pulse-streak")).toHaveTextContent(
      "4d Streak",
    );
    expect(within(pulse).getByTestId("user-menu-pulse-book")).toHaveTextContent(
      "2 Held",
    );
    expect(within(pulse).getByTestId("user-menu-pulse-pins")).toHaveTextContent(
      "2 Pinned",
    );
    expect(within(pulse).getByTestId("user-menu-pulse-notes")).toHaveTextContent(
      "1 Notes",
    );
    expect(within(pulse).getByTestId("user-menu-pulse-alerts")).toHaveTextContent(
      "3 Alerts",
    );
    expect(
      within(pulse).getByTestId("user-menu-pulse-reviewed"),
    ).toHaveTextContent("2 Triaged");
    expect(pulse.textContent ?? "").not.toContain("PRIVATE_NOTE_NOT_SHOWN");
    expect(pulse.textContent ?? "").not.toContain("0700.HK");
    expect(pulse.textContent ?? "").not.toContain("NVDA");
  });

  // 17
  it("17. coexists cleanly with 1-click Copy Workspace Pulse (privacy-safe Markdown, solid emerald state, 2s reset) while avatar <img> is active", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(
      makeUser({
        email: "private@desk.hk",
        picture: GOOGLE_AVATAR_URL,
      }),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    setPortfolioIdleCash({ idleCashUsd: 95000, idleCashHkd: 480000 });
    togglePinnedTicker("NVDA");
    saveTickerNote("NVDA", "SECRET_THESIS_250B");

    renderUserMenu();
    expect(await screen.findByTestId("user-menu-avatar-img")).toHaveAttribute(
      "src",
      GOOGLE_AVATAR_URL,
    );

    vi.useFakeTimers();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));
    const copyBtn = screen.getByTestId("user-menu-copy-pulse-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("| Pinned Ideas | 1 |");
    expect(md).toContain("| Private Notes | 1 |");
    expect(md).not.toContain("private@desk.hk");
    expect(md).not.toContain(GOOGLE_AVATAR_URL);
    expect(md).not.toContain("SECRET_THESIS_250B");
    expect(md).not.toContain("95000");

    expect(playSpy).toHaveBeenCalledWith("complete");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied Pulse");
    expect(copyBtn.className).toContain("bg-emerald-600");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Workspace Pulse");
  });

  // 18
  it("18. coexists cleanly with inline Desk Audio toggle and Sign Out cache clear/redirect while safe avatar <img> is active", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(
      makeUser({ picture: GOOGLE_AVATAR_URL }),
    );
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const logoutSpy = vi.spyOn(api, "logout").mockResolvedValue({ ok: true });

    const originalLocation = window.location;
    const mockLocation = { ...originalLocation, href: "http://localhost/" };
    Object.defineProperty(window, "location", {
      value: mockLocation,
      writable: true,
      configurable: true,
    });

    try {
      const { qc } = renderUserMenu();
      const clearSpy = vi.spyOn(qc, "clear");

      expect(await screen.findByTestId("user-menu-avatar-img")).toHaveAttribute(
        "src",
        GOOGLE_AVATAR_URL,
      );

      fireEvent.click(screen.getByTestId("user-menu-trigger"));

      // Toggle Desk Audio ON -> brushed-gold active state, plays tick, keeps dropdown open
      const audioToggle = screen.getByTestId("user-menu-audio-toggle");
      expect(audioToggle).toHaveAttribute("aria-checked", "false");
      fireEvent.click(audioToggle);
      expect(audioToggle).toHaveAttribute("aria-checked", "true");
      expect(audioToggle).toHaveTextContent("On");
      expect(playSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();

      // Sign Out -> invokes logout, clears React Query cache, navigates to /login
      fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
      await waitFor(() => {
        expect(logoutSpy).toHaveBeenCalledTimes(1);
        expect(clearSpy).toHaveBeenCalledTimes(1);
        expect(mockLocation.href).toBe("/login");
      });
      expect(screen.queryByTestId("user-menu-dropdown")).toBeNull();
    } finally {
      Object.defineProperty(window, "location", {
        value: originalLocation,
        writable: true,
        configurable: true,
      });
    }
  });

  // 19
  it("19. preserves admin Operator console navigation, Escape focus restoration, outside-click dismissal, and zero nested interactives", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(
      makeUser({
        email: "ops@desk.io",
        username: "Elena Lau",
        role: "admin",
        picture: GOOGLE_AVATAR_URL,
      }),
    );

    const { container } = renderUserMenu();
    expect(await screen.findByTestId("user-menu-avatar-img")).toHaveAttribute(
      "src",
      GOOGLE_AVATAR_URL,
    );

    const trigger = screen.getByTestId("user-menu-trigger");
    fireEvent.click(trigger);

    const dropdown = screen.getByTestId("user-menu-dropdown");
    expect(
      within(dropdown).getByRole("menuitem", { name: /Operator console/i }),
    ).toHaveAttribute("href", "/admin");
    assertZeroNestedInteractives(container);

    // Escape closes dropdown and restores focus to trigger
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("user-menu-dropdown")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Reopen and dismiss via outside click
    fireEvent.click(trigger);
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId("user-menu-dropdown")).toBeNull();
  });

  // 20
  it("20. passes full 14-Layer CI Fortress live DOM audit across opened <UserMenu /> in both valid HTTPS avatar and sanitized XSS fallback modes", async () => {
    seedSampleDisciplineHistory();
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 120,
      stopPrice: 108,
      targetPrice: 155,
    });
    setReviewedToday(["NVDA"]);
    setDeskSoundEnabled(true);

    // Mode A: Valid HTTPS Google avatar
    vi.spyOn(api, "fetchMe").mockResolvedValueOnce(
      makeUser({ role: "admin", picture: GOOGLE_AVATAR_URL }),
    );
    const validView = renderUserMenu();
    expect(await screen.findByTestId("user-menu-avatar-img")).toHaveAttribute(
      "src",
      GOOGLE_AVATAR_URL,
    );
    fireEvent.click(screen.getByTestId("user-menu-trigger"));
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();
    assertDomFourteenLayerClean(validView.container);
    validView.unmount();

    // Mode B: Malicious javascript: avatar -> neutralized to solid editorial initials
    vi.spyOn(api, "fetchMe").mockResolvedValueOnce(
      makeUser({
        role: "admin",
        picture: "javascript:alert('xss-250b')",
      }),
    );
    const fallbackView = renderUserMenu();
    await waitFor(() => {
      expect(screen.getByTestId("user-menu-trigger")).toHaveAttribute(
        "title",
        "alice@desk.io",
      );
    });
    expect(fallbackView.container.querySelectorAll("img")).toHaveLength(0);
    expect(screen.getByTestId("user-menu-avatar-initials")).toHaveTextContent(
      "A",
    );
    fireEvent.click(screen.getByTestId("user-menu-trigger"));
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();
    assertDomFourteenLayerClean(fallbackView.container);
    fallbackView.unmount();
  });
});
