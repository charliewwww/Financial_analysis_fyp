/**
 * MarketPulse Cycle 251 — Track 251B (382nd Vitest Suite — EXACTLY 20 tests):
 * - Block 1: Backend `backend/app/db/repositories/auth.py` static hardening
 *   contracts & 5-test `test_auth_repo_hardening.py` suite verification (5 tests)
 * - Block 2: Strict Next.js 16 default-only route export, 14-Layer CI Fortress
 *   static hygiene, solid editorial copy-audit contracts & privacy audit on
 *   `frontend/src/app/admin/access/page.tsx` (4 tests)
 * - Block 3: Rendered `<AdminAccessPage />` 1-click `Copy Audit` Markdown
 *   export, solid emerald 2000ms confirmation & unmount cleanup, clipboard
 *   failure handling, coexistence with Waitlist, Invite, Users, Filters, and
 *   Error banner, and exhaustive live 14-Layer DOM audit (11 tests)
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as AdminAccessPageModule from "@/app/admin/access/page";
import AdminAccessPage from "@/app/admin/access/page";
import * as api from "@/lib/api";
import {
  ApiError,
  type AccessRequest,
  type AllowlistEntry,
} from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type { UserDetail } from "@/types/api";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchAccessRequests: vi.fn(),
    fetchAllowlist: vi.fn(),
    fetchUsers: vi.fn(),
    approveAccessRequest: vi.fn(),
    denyAccessRequest: vi.fn(),
    addAllowlist: vi.fn(),
    removeAllowlist: vi.fn(),
    suspendUser: vi.fn(),
    reactivateUser: vi.fn(),
    setUserRole: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

vi.mock("@/lib/tear-sheet", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tear-sheet")>();
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
  };
});

// ── File Paths & 14-Layer CI Fortress Scanners ───────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");
const AUTH_REPO_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "auth.py",
);
const AUTH_REPO_TEST_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_auth_repo_hardening.py",
);
const ADMIN_ACCESS_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "admin",
  "access",
  "page.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "auth-repo-hardening-and-admin-access-copy-audit.test.tsx",
);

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
const SLASH_ALPHA_RE = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const BRACKET_ALPHA_RE =
  /(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke)-\[[^\]]+\]\/[0-9]{1,3}\b/;
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const UNSAFE_SCHEME_PATTERN = "(?:javascript|data|vbscript|file)";
const LITERAL_UNSAFE_HREF_RE = new RegExp(
  `\\bhref\\s*=\\s*(?:["']\\s*${UNSAFE_SCHEME_PATTERN}:|\\{\\s*["'\`]\\s*${UNSAFE_SCHEME_PATTERN}:)`,
  "i",
);
const UNSAFE_DOM_HREF_RE = /^\s*(?:javascript|data|vbscript|file|blob):/i;
const DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;
const NAMED_EXPORT_RE =
  /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{)/m;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK = [CHECK_GLYPH, CHECK_GLYPH].join("");

const SOLID_EMERALD_COPIED_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-200",
] as const;

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractPythonFunctionBlock(source: string, fnName: string): string {
  const defRe = new RegExp(`(?:async\\s+)?def\\s+${fnName}\\s*\\(`);
  const match = defRe.exec(source);
  if (!match) return "";
  const rest = source.slice(match.index);
  const nextMatch = /\n(?:async\s+)?def\s+/.exec(rest.slice(1));
  return nextMatch ? rest.slice(0, nextMatch.index + 1) : rest;
}

function assertDomFourteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);

  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(FORBIDDEN_WIN_PATH);
  expect(text).not.toContain(FORBIDDEN_MAC_PATH);
  expect(text).not.toContain(FORBIDDEN_HOME_PATH);
  expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

  for (const anchor of Array.from(root.querySelectorAll<HTMLAnchorElement>("a"))) {
    const hrefAttr = anchor.getAttribute("href") ?? "";
    expect(UNSAFE_DOM_HREF_RE.test(hrefAttr)).toBe(false);
    if (anchor.getAttribute("target") === "_blank") {
      expect(anchor.getAttribute("rel")).toContain("noopener");
      expect(anchor.getAttribute("rel")).toContain("noreferrer");
    }
  }

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    for (const value of [cls, styleAttr]) {
      expect(value).not.toMatch(RGBA_HSLA_RE);
      expect(value).not.toMatch(HEX_ALPHA_RE);
      expect(value).not.toMatch(SLASH_ALPHA_RE);
      expect(value).not.toMatch(COLOR_MIX_RE);
      expect(value).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BRACKET_ALPHA_RE);

    ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
    const alphaHits = Array.from(` ${cls} `.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE));
    expect(alphaHits).toEqual([]);
  }
}

// ── Shared Realistic Fixtures ────────────────────────────────────────────────

const SAMPLE_WAITLIST: AccessRequest[] = [
  {
    email: "alice.chan@fund.hk",
    name: "Alice Chan",
    status: "pending",
    requested_at: "2026-12-22T08:00:00Z",
    decided_at: null,
    decided_by: null,
  },
  {
    email: "bob.lee@capital.us",
    name: null,
    status: "pending",
    requested_at: "2026-12-23T09:30:00Z",
    decided_at: null,
    decided_by: null,
  },
];

const SAMPLE_ALLOWLIST: AllowlistEntry[] = [
  {
    email: "invited.analyst@desk.io",
    role: "user",
    note: "Q1 HKEX coverage",
    invited_by: "lead@desk.io",
    created_at: "2026-12-20T12:00:00Z",
  },
  {
    email: "co.admin@desk.io",
    role: "admin",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-19T10:00:00Z",
  },
];

const SAMPLE_USERS: UserDetail[] = [
  {
    id: 1,
    email: "lead@desk.io",
    username: "Desk Lead",
    saved_sectors: ["ai_semiconductors"],
    preferences: {},
    role: "admin",
    status: "active",
    picture: null,
    last_login_at: "2026-12-25T07:00:00Z",
    created_at: "2026-01-10T00:00:00Z",
    updated_at: "2026-12-25T07:00:00Z",
  },
  {
    id: 2,
    email: "researcher@desk.io",
    username: "Equity Researcher",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-24T15:00:00Z",
    created_at: "2026-02-15T00:00:00Z",
    updated_at: "2026-12-24T15:00:00Z",
  },
  {
    id: 3,
    email: "former.intern@desk.io",
    username: null,
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "suspended",
    picture: null,
    last_login_at: "2026-11-01T10:00:00Z",
    created_at: "2026-03-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  },
];

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const activeClients: QueryClient[] = [];

function renderAdminAccess() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return {
    queryClient: qc,
    ...render(
      <QueryClientProvider client={qc}>
        <AdminAccessPage />
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();

  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);

  vi.mocked(api.fetchAccessRequests).mockResolvedValue(SAMPLE_WAITLIST);
  vi.mocked(api.fetchAllowlist).mockResolvedValue(SAMPLE_ALLOWLIST);
  vi.mocked(api.fetchUsers).mockResolvedValue(SAMPLE_USERS);
  vi.mocked(api.approveAccessRequest).mockResolvedValue(SAMPLE_ALLOWLIST[0]);
  vi.mocked(api.denyAccessRequest).mockResolvedValue({ ok: true });
  vi.mocked(api.addAllowlist).mockResolvedValue({
    email: "new.pm@desk.io",
    role: "admin",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-25T10:00:00Z",
  });
  vi.mocked(api.removeAllowlist).mockResolvedValue(undefined);
  vi.mocked(api.setUserRole).mockResolvedValue(SAMPLE_USERS[0]);
  vi.mocked(api.suspendUser).mockResolvedValue({
    ...SAMPLE_USERS[1],
    status: "suspended",
  });
  vi.mocked(api.reactivateUser).mockResolvedValue({
    ...SAMPLE_USERS[2],
    status: "active",
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  while (activeClients.length > 0) {
    activeClients.pop()?.clear();
  }
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend auth.py Hardening & Pytest Suite Static Contracts (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend auth.py Hardening & Pytest Suite Contracts (5 tests)", () => {
  const authRepoSrc = fs.readFileSync(AUTH_REPO_PY_PATH, "utf8");
  const authRepoTestSrc = fs.readFileSync(AUTH_REPO_TEST_PY_PATH, "utf8");

  it("1. imports func from sqlalchemy, defines validation constants, hardens _norm, and adds _email_eq & _clean_user_agent", () => {
    expect(authRepoSrc).toMatch(
      /from sqlalchemy import [^\n]*\bfunc\b/,
    );
    expect(authRepoSrc).toContain(
      '_VALID_ALLOWLIST_ROLES = frozenset({"user", "admin"})',
    );
    expect(authRepoSrc).toContain(
      '_VALID_REQUEST_STATUSES = frozenset({"pending", "approved", "denied"})',
    );
    expect(authRepoSrc).toContain("_MAX_USER_AGENT_LEN = 512");

    const normBlock = extractPythonFunctionBlock(authRepoSrc, "_norm");
    expect(normBlock).toContain("email: str | None");
    expect(normBlock).toContain('(email or "").strip().lower()');

    const emailEqBlock = extractPythonFunctionBlock(authRepoSrc, "_email_eq");
    expect(emailEqBlock).toContain(
      "func.lower(func.trim(column)) == norm_email",
    );

    const uaBlock = extractPythonFunctionBlock(authRepoSrc, "_clean_user_agent");
    expect(uaBlock).toContain("[:_MAX_USER_AGENT_LEN]");
  });

  it("2. hardens session lifecycle (create_session, get_valid_session, touch_session, delete_session, delete_user_sessions)", () => {
    const createBlock = extractPythonFunctionBlock(authRepoSrc, "create_session");
    expect(createBlock).toContain('ValueError("Session token_hash must not be blank.")');
    expect(createBlock).toContain('ValueError("Session user_email must not be blank.")');
    expect(createBlock).toContain("timezone.utc");
    expect(createBlock).toContain("_clean_user_agent(user_agent)");

    for (const fn of ["get_valid_session", "touch_session", "delete_session"]) {
      const block = extractPythonFunctionBlock(authRepoSrc, fn);
      expect(block, fn).toContain('clean_hash = (token_hash or "").strip()');
      expect(block, fn).toContain("if not clean_hash:");
    }

    const delUserBlock = extractPythonFunctionBlock(
      authRepoSrc,
      "delete_user_sessions",
    );
    expect(delUserBlock).toContain("if not norm_email:");
    expect(delUserBlock).toContain("_email_eq(user_sessions.c.user_email, norm_email)");
  });

  it("3. hardens allowlist queries, role validation, legacy mixed-case upgrades, and revocation", () => {
    const getAllowBlock = extractPythonFunctionBlock(authRepoSrc, "get_allow_entry");
    expect(getAllowBlock).toContain("if not norm_email:");
    expect(getAllowBlock).toContain("_email_eq(auth_allowlist.c.email, norm_email)");

    const addAllowBlock = extractPythonFunctionBlock(authRepoSrc, "add_to_allowlist");
    expect(addAllowBlock).toContain('ValueError("Allowlist email must not be blank.")');
    expect(addAllowBlock).toContain("_VALID_ALLOWLIST_ROLES");
    expect(addAllowBlock).toContain("Invalid allowlist role:");
    expect(addAllowBlock).toContain("_email_eq(auth_allowlist.c.email, normalized)");
    expect(addAllowBlock).toContain("email=normalized");

    const remAllowBlock = extractPythonFunctionBlock(
      authRepoSrc,
      "remove_from_allowlist",
    );
    expect(remAllowBlock).toContain("if not norm_email:");
    expect(remAllowBlock).toContain("_email_eq(auth_allowlist.c.email, norm_email)");
  });

  it("4. hardens waitlist upsert, status filter safety, and set_request_status validation & legacy upgrades", () => {
    const upsertBlock = extractPythonFunctionBlock(
      authRepoSrc,
      "upsert_access_request",
    );
    expect(upsertBlock).toContain(
      'ValueError("Access request email must not be blank.")',
    );
    expect(upsertBlock).toContain("_email_eq(access_requests.c.email, normalized)");
    expect(upsertBlock).toContain('status="pending"');

    const listBlock = extractPythonFunctionBlock(
      authRepoSrc,
      "list_access_requests",
    );
    expect(listBlock).toContain("_VALID_REQUEST_STATUSES");
    expect(listBlock).toContain("return []");
    expect(listBlock).toContain("func.lower(func.trim(access_requests.c.status))");

    const setStatusBlock = extractPythonFunctionBlock(
      authRepoSrc,
      "set_request_status",
    );
    expect(setStatusBlock).toContain(
      'ValueError("Access request email must not be blank.")',
    );
    expect(setStatusBlock).toContain("Invalid access request status:");
    expect(setStatusBlock).toContain("_email_eq(access_requests.c.email, normalized)");
    expect(setStatusBlock).toContain("decided_by=clean_decided_by");
  });

  it("5. verifies backend/tests/test_auth_repo_hardening.py defines EXACTLY 5 pytest tests covering all hardening guarantees", () => {
    const testDefs =
      authRepoTestSrc.match(/^\s*(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(authRepoTestSrc).toContain("Dev@Local");
    expect(authRepoTestSrc).toContain("superadmin");
    expect(authRepoTestSrc).toContain("hacked");
    expect(authRepoTestSrc).toContain("purge_expired_sessions");
    expect(authRepoTestSrc).toContain("get_valid_session");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Next.js 16 Exports, 14-Layer CI Fortress & Hygiene (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Next.js 16 Default-Only Export, 14-Layer CI Fortress & Hygiene (4 tests)", () => {
  const accessRaw = fs.readFileSync(ADMIN_ACCESS_PAGE_PATH, "utf8");
  const accessStripped = stripTsxComments(accessRaw);

  it("6. enforces strict Next.js 16 default-only export on admin/access/page.tsx with internal buildAccessAuditMarkdown and zero useEffect", () => {
    expect(Object.keys(AdminAccessPageModule)).toEqual(["default"]);
    expect(typeof AdminAccessPageModule.default).toBe("function");

    expect(accessStripped).not.toMatch(NAMED_EXPORT_RE);
    expect(accessStripped).toMatch(
      /^\s*export\s+default\s+function\s+AdminAccessPage\b/m,
    );
    expect(accessStripped).toContain("function buildAccessAuditMarkdown(");
    expect(accessStripped).not.toMatch(/\buseEffect\s*\(/);
  });

  it("7. passes full 14-Layer CI Fortress static audit on admin/access/page.tsx (zero glass, blur, color-mix, alpha, rgba/hsla, hex-alpha, slash-alpha, unsafe hrefs)", () => {
    for (const source of [accessRaw, accessStripped]) {
      expect(source).not.toMatch(AL_GLASS_RE);
      expect(source).not.toMatch(BACKDROP_BLUR_RE);
      expect(source).not.toMatch(BACKDROP_FILTER_RE);
      expect(source).not.toMatch(COLOR_MIX_RE);
      expect(source).not.toMatch(RGBA_HSLA_RE);
      expect(source).not.toMatch(HEX_ALPHA_RE);
      expect(source).not.toMatch(SLASH_ALPHA_RE);
      expect(source).not.toMatch(BRACKET_ALPHA_RE);
      expect(source).not.toMatch(LITERAL_UNSAFE_HREF_RE);
      expect(source).not.toMatch(DANGEROUS_HTML_RE);

      ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
      expect(Array.from(source.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE))).toEqual(
        [],
      );
    }
  });

  it("8. verifies Copy Audit button styling, mobile-safe header layout, clipboard helper, and audio wiring in admin/access/page.tsx", () => {
    for (const token of [
      "copyTextToClipboard",
      'data-testid="admin-access-copy-audit-btn"',
      "flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3",
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-200",
      "print:hidden",
      'playDeskSound("tick")',
    ]) {
      expect(accessStripped, `Missing token "${token}"`).toContain(token);
    }
  });

  it("9. enforces privacy & copy hygiene (zero local paths, zero personal handles, zero double checkmarks) across all 4 Track 251B files", () => {
    for (const filePath of [
      AUTH_REPO_PY_PATH,
      AUTH_REPO_TEST_PY_PATH,
      ADMIN_ACCESS_PAGE_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.basename(filePath);
      expect(raw, `${label} Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} Handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} Double check`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <AdminAccessPage /> Copy Audit & Coexistence (11 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <AdminAccessPage /> Copy Audit, Coexistence & Live 14-Layer DOM Audit (11 tests)", () => {
  it("10. renders Copy Audit button in the wrapped header row, disables it while loading, and enables it once queries resolve", async () => {
    const reqDef = createDeferred<AccessRequest[]>();
    const allowDef = createDeferred<AllowlistEntry[]>();
    const usersDef = createDeferred<UserDetail[]>();

    vi.mocked(api.fetchAccessRequests).mockReturnValueOnce(reqDef.promise);
    vi.mocked(api.fetchAllowlist).mockReturnValueOnce(allowDef.promise);
    vi.mocked(api.fetchUsers).mockReturnValueOnce(usersDef.promise);

    const { container } = renderAdminAccess();

    const header = container.querySelector("header");
    expect(header).not.toBeNull();
    expect(header).toHaveClass(
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-start",
      "justify-between",
      "gap-3",
    );

    const copyBtn = screen.getByTestId("admin-access-copy-audit-btn");
    expect(copyBtn).toBeDisabled();
    expect(copyBtn).toHaveTextContent("Copy Audit");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn).toHaveAttribute("aria-label", "Copy access audit");

    await act(async () => {
      reqDef.resolve(SAMPLE_WAITLIST);
      allowDef.resolve(SAMPLE_ALLOWLIST);
      usersDef.resolve(SAMPLE_USERS);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(copyBtn).toBeEnabled();
    });
  });

  it("11. clicks Copy Audit and exports crisp Markdown audit snapshot with exact counts and compact section rows", async () => {
    renderAdminAccess();
    await screen.findByText("Alice Chan");

    const copyBtn = screen.getByTestId("admin-access-copy-audit-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    const md = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );

    expect(md).toContain("# MarketPulse Access Audit");
    expect(md).toContain("- **Pending Waitlist:** 2");
    expect(md).toContain("- **Invited Allowlist:** 2");
    expect(md).toContain(
      "- **Registered Users:** 3 (2 active · 1 suspended · 1 admin)",
    );

    expect(md).toContain("## Pending Waitlist");
    expect(md).toContain("- Alice Chan (alice.chan@fund.hk) — pending");
    expect(md).toContain("- bob.lee@capital.us — pending");

    expect(md).toContain("## Invited Allowlist");
    expect(md).toContain(
      "- invited.analyst@desk.io — user (Q1 HKEX coverage)",
    );
    expect(md).toContain("- co.admin@desk.io — admin");

    expect(md).toContain("## Registered Users");
    expect(md).toContain("- Desk Lead (lead@desk.io) — admin · active");
    expect(md).toContain(
      "- Equity Researcher (researcher@desk.io) — user · active",
    );
    expect(md).toContain("- former.intern@desk.io — user · suspended");
  });

  it("12. exports clean empty-workspace Markdown audit snapshot with zero counts and omits empty sections", async () => {
    vi.mocked(api.fetchAccessRequests).mockResolvedValueOnce([]);
    vi.mocked(api.fetchAllowlist).mockResolvedValueOnce([]);
    vi.mocked(api.fetchUsers).mockResolvedValueOnce([]);

    renderAdminAccess();
    await screen.findByText("No pending requests.");

    await act(async () => {
      fireEvent.click(screen.getByTestId("admin-access-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );

    expect(md).toContain("# MarketPulse Access Audit");
    expect(md).toContain("- **Pending Waitlist:** 0");
    expect(md).toContain("- **Invited Allowlist:** 0");
    expect(md).toContain(
      "- **Registered Users:** 0 (0 active · 0 suspended · 0 admins)",
    );
    expect(md).not.toContain("## Pending Waitlist");
    expect(md).not.toContain("## Invited Allowlist");
    expect(md).not.toContain("## Registered Users");
    expect(md).toContain(
      "_Workspace has no pending requests, allowlist invites, or registered users._",
    );
  });

  it("13. sanitizes special characters (newlines, tabs, pipes) in audit fields and handles plural admins count", async () => {
    vi.mocked(api.fetchAccessRequests).mockResolvedValueOnce([
      {
        email: "special@fund.hk",
        name: "Chan\n# Injected\t| Desk",
        status: "pending",
        requested_at: "2026-12-24T00:00:00Z",
        decided_at: null,
        decided_by: null,
      },
    ]);
    vi.mocked(api.fetchAllowlist).mockResolvedValueOnce([
      {
        email: "ops.hk@desk.io",
        role: "admin",
        note: "Tier 1 | HKEX\r\nDesk",
        invited_by: "lead@desk.io",
        created_at: "2026-12-24T00:00:00Z",
      },
    ]);
    vi.mocked(api.fetchUsers).mockResolvedValueOnce([
      SAMPLE_USERS[0],
      {
        ...SAMPLE_USERS[1],
        username: "Ops | Lead\nTwo",
        role: "admin",
        status: "active",
      },
    ]);

    renderAdminAccess();
    await screen.findByText("ops.hk@desk.io");

    await act(async () => {
      fireEvent.click(screen.getByTestId("admin-access-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );

    expect(md).toContain("(2 active · 0 suspended · 2 admins)");
    expect(md).toContain(
      "- Chan # Injected \\| Desk (special@fund.hk) — pending",
    );
    expect(md).toContain("- ops.hk@desk.io — admin (Tier 1 \\| HKEX Desk)");
    expect(md).toContain(
      "- Ops \\| Lead Two (researcher@desk.io) — admin · active",
    );
    // No forged top-level heading injected from user-provided name
    expect(md.match(/^# /gm)).toHaveLength(1);
  });

  it("14. switches to solid emerald Copied state with single Check SVG, plays tick audio, and auto-resets at exactly 2000ms", async () => {
    renderAdminAccess();
    await screen.findByText("Alice Chan");

    const copyBtn = screen.getByTestId("admin-access-copy-audit-btn");
    vi.useFakeTimers();
    vi.mocked(deskAudio.playDeskSound).mockClear();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveAttribute("aria-label", "Copied access audit");
    expect(copyBtn.textContent).not.toContain(CHECK_GLYPH);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    for (const cls of SOLID_EMERALD_COPIED_CLASSES) {
      expect(copyBtn.className).toContain(cls);
    }

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Audit");
    expect(copyBtn).toHaveAttribute("aria-label", "Copy access audit");
  });

  it("15. cleans up 2000ms timer on unmount and ignores late clipboard resolution after unmount", async () => {
    // Part A: unmount while 2000ms timer is active
    const viewA = renderAdminAccess();
    await screen.findByText("Alice Chan");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(screen.getByTestId("admin-access-copy-audit-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("admin-access-copy-audit-btn")).toHaveTextContent(
      "Copied",
    );

    clearTimeoutSpy.mockClear();
    viewA.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();
    clearTimeoutSpy.mockRestore();
    vi.useRealTimers();

    // Part B: unmount while copyTextToClipboard promise is still pending
    const deferredCopy = createDeferred<boolean>();
    vi.mocked(tearSheet.copyTextToClipboard).mockReturnValueOnce(
      deferredCopy.promise,
    );

    const viewB = renderAdminAccess();
    await screen.findByText("Alice Chan");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(screen.getByTestId("admin-access-copy-audit-btn"));
    viewB.unmount();

    await expect(
      act(async () => {
        deferredCopy.resolve(true);
        await Promise.resolve();
      }),
    ).resolves.not.toThrow();
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
  });

  it("16. handles clipboard false return and rejected promise gracefully without flipping to Copied or playing tick", async () => {
    renderAdminAccess();
    await screen.findByText("Alice Chan");

    const copyBtn = screen.getByTestId("admin-access-copy-audit-btn");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValueOnce(false);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Audit");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    vi.mocked(tearSheet.copyTextToClipboard).mockRejectedValueOnce(
      new Error("Clipboard blocked"),
    );
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Audit");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
  });

  it("17. coexists cleanly with Waitlist Approve & Deny mutations", async () => {
    renderAdminAccess();
    await screen.findByText("Alice Chan");

    fireEvent.click(screen.getAllByRole("button", { name: "Approve" })[0]);
    await waitFor(() => {
      expect(api.approveAccessRequest).toHaveBeenCalledWith(
        "alice.chan@fund.hk",
      );
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Deny" })[1]);
    await waitFor(() => {
      expect(api.denyAccessRequest).toHaveBeenCalledWith("bob.lee@capital.us");
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("admin-access-copy-audit-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("admin-access-copy-audit-btn")).toHaveTextContent(
      "Copied",
    );
  });

  it("18. coexists cleanly with Invite form submission and Allowlist removal", async () => {
    renderAdminAccess();
    await screen.findByText("invited.analyst@desk.io");

    const emailInput = screen.getByPlaceholderText(
      "name@example.com",
    ) as HTMLInputElement;
    const roleSelect = screen.getByLabelText(
      "Role for the invited email",
    ) as HTMLSelectElement;

    fireEvent.change(emailInput, { target: { value: "  New.PM@Desk.IO  " } });
    fireEvent.change(roleSelect, { target: { value: "admin" } });
    fireEvent.click(screen.getByRole("button", { name: "Invite" }));

    await waitFor(() => {
      expect(api.addAllowlist).toHaveBeenCalledWith({
        email: "new.pm@desk.io",
        role: "admin",
      });
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    await waitFor(() => {
      expect(api.removeAllowlist).toHaveBeenCalledWith(
        "invited.analyst@desk.io",
      );
    });
  });

  it("19. coexists cleanly with User filters (All/Active/Suspended/Admins), audit snapshot completeness, and dismissible error banner", async () => {
    vi.mocked(api.suspendUser).mockRejectedValueOnce(
      new ApiError(400, "Cannot suspend your own operator account."),
    );

    renderAdminAccess();
    await screen.findByText("Desk Lead");

    // Switch through all 4 user filter tabs
    fireEvent.click(screen.getByTestId("admin-access-filter-suspended"));
    expect(screen.getByText("former.intern@desk.io")).toBeInTheDocument();
    expect(screen.queryByText("Desk Lead")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("admin-access-filter-admins"));
    expect(screen.getByText("Desk Lead")).toBeInTheDocument();
    expect(screen.queryByText("Equity Researcher")).not.toBeInTheDocument();

    // Copy Audit while filtered still exports the complete workspace summary
    await act(async () => {
      fireEvent.click(screen.getByTestId("admin-access-copy-audit-btn"));
      await Promise.resolve();
    });
    const md = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );
    expect(md).toContain("(2 active · 1 suspended · 1 admin)");
    expect(md).toContain("former.intern@desk.io");

    // Trigger ApiError and dismiss cleanly
    fireEvent.click(screen.getByTestId("admin-access-filter-active"));
    fireEvent.click(screen.getAllByRole("button", { name: "Suspend" })[0]);
    const alert = await screen.findByTestId("admin-access-error");
    expect(alert).toHaveTextContent(
      "Cannot suspend your own operator account.",
    );
    fireEvent.click(screen.getByTestId("admin-access-error-dismiss"));
    expect(screen.queryByTestId("admin-access-error")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("admin-access-filter-all"));
    expect(screen.getByText("Desk Lead")).toBeInTheDocument();
  });

  it("20. passes exhaustive live 14-Layer CI Fortress DOM audit across idle, solid emerald Copied, filtered, and active rose error states", async () => {
    vi.mocked(api.approveAccessRequest).mockRejectedValueOnce(
      new ApiError(409, "Invite already exists."),
    );

    const { container } = renderAdminAccess();
    await screen.findByText("Alice Chan");

    // 1. Idle state
    assertDomFourteenLayerClean(container);

    // 2. Solid emerald Copied state
    await act(async () => {
      fireEvent.click(screen.getByTestId("admin-access-copy-audit-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("admin-access-copy-audit-btn")).toHaveTextContent(
      "Copied",
    );
    assertDomFourteenLayerClean(container);

    // 3. Filtered Suspended tab state
    fireEvent.click(screen.getByTestId("admin-access-filter-suspended"));
    assertDomFourteenLayerClean(container);

    // 4. Active rose error banner state
    fireEvent.click(screen.getAllByRole("button", { name: "Approve" })[0]);
    await screen.findByTestId("admin-access-error");
    assertDomFourteenLayerClean(container);
  });
});
