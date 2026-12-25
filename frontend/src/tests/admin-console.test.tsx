/**
 * Track 153C — Calm-Luxury Operator Console (`/admin` & `/admin/access`),
 * Live Access Summary Strip, Interactive Mutations, Audio Micro-Cues,
 * Strict Next.js 16 Export & Zero-Glass / Zero-Blur Guards (106th Vitest suite, 16 tests)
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

import AdminHome from "@/app/admin/page";
import AdminAccessPage from "@/app/admin/access/page";
import type { AccessRequest, AllowlistEntry } from "@/lib/api";
import { ApiError } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type { UserDetail } from "@/types/api";

const {
  mockFetchAccessRequests,
  mockFetchAllowlist,
  mockFetchUsers,
  mockApproveAccessRequest,
  mockDenyAccessRequest,
  mockAddAllowlist,
  mockRemoveAllowlist,
  mockSetUserRole,
  mockSuspendUser,
  mockReactivateUser,
} = vi.hoisted(() => ({
  mockFetchAccessRequests: vi.fn<(status?: string) => Promise<AccessRequest[]>>(),
  mockFetchAllowlist: vi.fn<() => Promise<AllowlistEntry[]>>(),
  mockFetchUsers: vi.fn<() => Promise<UserDetail[]>>(),
  mockApproveAccessRequest: vi.fn<(email: string) => Promise<AllowlistEntry>>(),
  mockDenyAccessRequest: vi.fn<(email: string) => Promise<{ ok: boolean }>>(),
  mockAddAllowlist: vi.fn<
    (body: { email: string; role?: "user" | "admin"; note?: string | null }) => Promise<AllowlistEntry>
  >(),
  mockRemoveAllowlist: vi.fn<(email: string) => Promise<void>>(),
  mockSetUserRole: vi.fn<(email: string, role: "user" | "admin") => Promise<UserDetail>>(),
  mockSuspendUser: vi.fn<(email: string) => Promise<UserDetail>>(),
  mockReactivateUser: vi.fn<(email: string) => Promise<UserDetail>>(),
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
    fetchAccessRequests: (status?: string) => mockFetchAccessRequests(status),
    fetchAllowlist: () => mockFetchAllowlist(),
    fetchUsers: () => mockFetchUsers(),
    approveAccessRequest: (email: string) => mockApproveAccessRequest(email),
    denyAccessRequest: (email: string) => mockDenyAccessRequest(email),
    addAllowlist: (body: {
      email: string;
      role?: "user" | "admin";
      note?: string | null;
    }) => mockAddAllowlist(body),
    removeAllowlist: (email: string) => mockRemoveAllowlist(email),
    setUserRole: (email: string, role: "user" | "admin") =>
      mockSetUserRole(email, role),
    suspendUser: (email: string) => mockSuspendUser(email),
    reactivateUser: (email: string) => mockReactivateUser(email),
  };
});

const SAMPLE_WAITLIST: AccessRequest[] = [
  {
    email: "alice.chan@fund.hk",
    name: "Alice Chan",
    status: "pending",
    requested_at: "2026-12-20T08:00:00Z",
    decided_at: null,
    decided_by: null,
  },
  {
    email: "bob.lee@capital.us",
    name: null,
    status: "pending",
    requested_at: "2026-12-21T09:30:00Z",
    decided_at: null,
    decided_by: null,
  },
];

const SAMPLE_ALLOWLIST: AllowlistEntry[] = [
  {
    email: "invited.analyst@desk.io",
    role: "user",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-19T12:00:00Z",
  },
  {
    email: "co.admin@desk.io",
    role: "admin",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-18T10:00:00Z",
  },
  {
    email: "pm.hk@desk.io",
    role: "user",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-17T10:00:00Z",
  },
];

const SAMPLE_USERS: UserDetail[] = [
  {
    id: 1,
    email: "lead@desk.io",
    username: "Desk Lead",
    saved_sectors: ["ai"],
    preferences: {},
    role: "admin",
    status: "active",
    picture: null,
    last_login_at: "2026-12-23T07:00:00Z",
    created_at: "2026-01-10T00:00:00Z",
    updated_at: "2026-12-23T07:00:00Z",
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
    last_login_at: "2026-12-22T15:00:00Z",
    created_at: "2026-02-15T00:00:00Z",
    updated_at: "2026-12-22T15:00:00Z",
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
    updated_at: "2026-12-01T10:00:00Z",
  },
];

function createFreshQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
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

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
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
  mockFetchAccessRequests.mockReset();
  mockFetchAllowlist.mockReset();
  mockFetchUsers.mockReset();
  mockApproveAccessRequest.mockReset();
  mockDenyAccessRequest.mockReset();
  mockAddAllowlist.mockReset();
  mockRemoveAllowlist.mockReset();
  mockSetUserRole.mockReset();
  mockSuspendUser.mockReset();
  mockReactivateUser.mockReset();

  mockFetchAccessRequests.mockResolvedValue(SAMPLE_WAITLIST);
  mockFetchAllowlist.mockResolvedValue(SAMPLE_ALLOWLIST);
  mockFetchUsers.mockResolvedValue(SAMPLE_USERS);
  mockApproveAccessRequest.mockResolvedValue(SAMPLE_ALLOWLIST[0]);
  mockDenyAccessRequest.mockResolvedValue({ ok: true });
  mockAddAllowlist.mockResolvedValue({
    email: "new.pm@desk.io",
    role: "admin",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-24T00:00:00Z",
  });
  mockRemoveAllowlist.mockResolvedValue(undefined);
  mockSetUserRole.mockResolvedValue(SAMPLE_USERS[0]);
  mockSuspendUser.mockResolvedValue({
    ...SAMPLE_USERS[1],
    status: "suspended",
  });
  mockReactivateUser.mockResolvedValue({
    ...SAMPLE_USERS[2],
    status: "active",
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. AdminHome (/admin) ────────────────────────────────────────────────────

describe("AdminHome (/admin)", () => {
  it("renders all 3 operator section links (/admin/access, /admin/pipeline, /admin/system) with brushed-gold medallions and ArrowRight affordances", () => {
    render(<AdminHome />);

    expect(screen.getByText("Operator console")).toHaveClass("al-eyebrow");
    expect(
      screen.getByRole("heading", { level: 1, name: "Admin" }),
    ).toBeInTheDocument();

    const accessLink = screen.getByRole("link", {
      name: /Access management/i,
    });
    const pipelineLink = screen.getByRole("link", { name: /Pipeline/i });
    const systemLink = screen.getByRole("link", { name: /System health/i });

    expect(accessLink).toHaveAttribute("href", "/admin/access");
    expect(pipelineLink).toHaveAttribute("href", "/admin/pipeline");
    expect(systemLink).toHaveAttribute("href", "/admin/system");

    for (const card of [accessLink, pipelineLink, systemLink]) {
      // Each card renders a brushed-gold medallion icon + ArrowRight affordance (2 SVGs)
      const svgs = card.querySelectorAll("svg");
      expect(svgs.length).toBeGreaterThanOrEqual(2);
      const medallion = card.querySelector("span.rounded-full");
      expect(medallion).not.toBeNull();
      expect(medallion).toHaveClass(
        "border-[var(--al-gold)]/40",
        "bg-[#fef9eb]",
        "dark:bg-[#241d0c]",
      );
    }
  });

  it("renders admin-related-links strip with Telemetry (/observability) and Model Settings (/settings) solid editorial pills", () => {
    render(<AdminHome />);

    expect(screen.getByText("Related operator tools")).toBeInTheDocument();

    const relatedStrip = screen.getByTestId("admin-related-links");
    expect(relatedStrip).toHaveClass("flex", "flex-wrap", "items-center", "gap-2");

    const telemetryLink = within(relatedStrip).getByRole("link", {
      name: /Telemetry/i,
    });
    const settingsLink = within(relatedStrip).getByRole("link", {
      name: /Model Settings/i,
    });

    expect(telemetryLink).toHaveAttribute("href", "/observability");
    expect(telemetryLink).toHaveClass(
      "rounded-full",
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveClass(
      "rounded-full",
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
    );
  });

  it("applies solid Light/Dark museum-editorial surfaces with mobile-safe min-w-0 max-w-full across section cards", () => {
    render(<AdminHome />);

    for (const label of [/Access management/i, /Pipeline/i, /System health/i]) {
      const card = screen.getByRole("link", { name: label });
      expect(card).toHaveClass(
        "bg-white",
        "dark:bg-[#161e2e]",
        "border-[var(--al-outline)]",
        "min-w-0",
        "max-w-full",
      );
      expect(card.className).toContain("shadow-[var(--al-shadow-premium)]");
    }

    const relatedSection = screen.getByRole("region", {
      name: "Related operator tools",
    });
    expect(relatedSection).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-[var(--al-outline)]",
      "min-w-0",
      "max-w-full",
    );
  });

  it("enforces strict Next.js 16 default-only export on src/app/admin/page.tsx", async () => {
    const adminMod = await import("@/app/admin/page");
    expect(Object.keys(adminMod)).toEqual(["default"]);
    expect(typeof adminMod.default).toBe("function");

    const source = stripTsxComments(
      fs.readFileSync(path.resolve(__dirname, "../app/admin/page.tsx"), "utf8"),
    );
    expect(source).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|\{)/m,
    );
  });
});

// ── 2. AdminAccessPage (/admin/access) ───────────────────────────────────────

describe("AdminAccessPage (/admin/access)", () => {
  it("renders admin-access-summary with exact tabular-nums counts and active/suspended user subtitle", async () => {
    renderWithQueryClient(<AdminAccessPage />);

    await screen.findByText("Alice Chan");

    const summary = screen.getByTestId("admin-access-summary");
    expect(summary).toHaveClass(
      "grid",
      "grid-cols-1",
      "gap-3",
      "sm:grid-cols-3",
    );

    const tiles = Array.from(summary.children) as HTMLElement[];
    expect(tiles).toHaveLength(3);

    // Tile 1: Pending Waitlist = 2
    expect(within(tiles[0]).getByText("Pending Waitlist")).toBeInTheDocument();
    const pendingVal = within(tiles[0]).getByText("2");
    expect(pendingVal).toHaveClass("tabular-nums");

    // Tile 2: Invited Allowlist = 3
    expect(within(tiles[1]).getByText("Invited Allowlist")).toBeInTheDocument();
    const invitedVal = within(tiles[1]).getByText("3");
    expect(invitedVal).toHaveClass("tabular-nums");

    // Tile 3: Registered Users = 3 (2 active · 1 suspended)
    expect(within(tiles[2]).getByText("Registered Users")).toBeInTheDocument();
    const usersVal = within(tiles[2]).getByText("3");
    expect(usersVal).toHaveClass("tabular-nums");
    expect(
      within(tiles[2]).getByText("2 active · 1 suspended"),
    ).toBeInTheDocument();
  });

  it("renders empty states and omits active/suspended subtitle when no users are registered", async () => {
    mockFetchAccessRequests.mockResolvedValueOnce([]);
    mockFetchAllowlist.mockResolvedValueOnce([]);
    mockFetchUsers.mockResolvedValueOnce([]);

    renderWithQueryClient(<AdminAccessPage />);

    expect(await screen.findByText("No pending requests.")).toBeInTheDocument();
    expect(screen.getByText("No invited emails yet.")).toBeInTheDocument();
    expect(
      screen.getByText("No users have signed in yet."),
    ).toBeInTheDocument();

    const summary = screen.getByTestId("admin-access-summary");
    expect(summary).not.toHaveTextContent(/suspended/i);
    expect(within(summary).getAllByText("0")).toHaveLength(3);
  });

  it("renders Loading… placeholders across all 3 sections while queries are in flight", () => {
    mockFetchAccessRequests.mockReturnValueOnce(createDeferred<AccessRequest[]>().promise);
    mockFetchAllowlist.mockReturnValueOnce(createDeferred<AllowlistEntry[]>().promise);
    mockFetchUsers.mockReturnValueOnce(createDeferred<UserDetail[]>().promise);

    renderWithQueryClient(<AdminAccessPage />);

    expect(screen.getAllByText("Loading…")).toHaveLength(3);
  });

  it("approving a waitlist request invokes approveAccessRequest and plays 'tick'", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithQueryClient(<AdminAccessPage />);

    await screen.findByText("Alice Chan");
    const approveButtons = screen.getAllByRole("button", { name: "Approve" });
    fireEvent.click(approveButtons[0]);

    await waitFor(() => {
      expect(mockApproveAccessRequest).toHaveBeenCalledTimes(1);
    });
    expect(mockApproveAccessRequest).toHaveBeenCalledWith("alice.chan@fund.hk");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("denying a waitlist request invokes denyAccessRequest and plays 'tick'", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithQueryClient(<AdminAccessPage />);

    await screen.findByText("Alice Chan");
    const denyButtons = screen.getAllByRole("button", { name: "Deny" });
    fireEvent.click(denyButtons[1]);

    await waitFor(() => {
      expect(mockDenyAccessRequest).toHaveBeenCalledTimes(1);
    });
    expect(mockDenyAccessRequest).toHaveBeenCalledWith("bob.lee@capital.us");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("submitting invite form calls addAllowlist with trimmed lowercased email + chosen role, plays 'tick', and clears input", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithQueryClient(<AdminAccessPage />);

    await screen.findByText("invited.analyst@desk.io");

    const emailInput = screen.getByPlaceholderText(
      "name@example.com",
    ) as HTMLInputElement;
    const roleSelect = screen.getByLabelText(
      "Role for the invited email",
    ) as HTMLSelectElement;
    const inviteBtn = screen.getByRole("button", { name: "Invite" });

    fireEvent.change(emailInput, { target: { value: "  New.PM@Desk.IO  " } });
    fireEvent.change(roleSelect, { target: { value: "admin" } });
    fireEvent.click(inviteBtn);

    await waitFor(() => {
      expect(mockAddAllowlist).toHaveBeenCalledTimes(1);
    });
    expect(mockAddAllowlist).toHaveBeenCalledWith({
      email: "new.pm@desk.io",
      role: "admin",
    });
    expect(soundSpy).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(emailInput.value).toBe("");
      expect(roleSelect.value).toBe("user");
    });
  });

  it("removing an allowlist entry calls removeAllowlist and plays 'tick'", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithQueryClient(<AdminAccessPage />);

    await screen.findByText("invited.analyst@desk.io");
    const removeButtons = screen.getAllByRole("button", { name: "Remove" });
    fireEvent.click(removeButtons[0]);

    await waitFor(() => {
      expect(mockRemoveAllowlist).toHaveBeenCalledTimes(1);
    });
    expect(mockRemoveAllowlist).toHaveBeenCalledWith("invited.analyst@desk.io");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("changing user role invokes setUserRole for both Make user and Make admin with 'tick' audio", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithQueryClient(<AdminAccessPage />);

    await screen.findByText("Desk Lead");

    fireEvent.click(screen.getByRole("button", { name: "Make user" }));
    await waitFor(() => {
      expect(mockSetUserRole).toHaveBeenCalledWith("lead@desk.io", "user");
    });

    const makeAdminBtns = screen.getAllByRole("button", { name: "Make admin" });
    fireEvent.click(makeAdminBtns[0]);
    await waitFor(() => {
      expect(mockSetUserRole).toHaveBeenCalledWith(
        "researcher@desk.io",
        "admin",
      );
    });

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("suspending calls suspendUser (with solid rose btnDanger) and reactivating calls reactivateUser with 'tick' audio", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithQueryClient(<AdminAccessPage />);

    await screen.findByText("Equity Researcher");

    const suspendButtons = screen.getAllByRole("button", { name: "Suspend" });
    expect(suspendButtons[1]).toHaveClass(
      "border-rose-300",
      "dark:border-rose-800",
      "bg-rose-50",
      "text-rose-700",
      "hover:bg-rose-100",
      "dark:bg-[#2a1219]",
      "dark:text-rose-300",
    );

    fireEvent.click(suspendButtons[1]);
    await waitFor(() => {
      expect(mockSuspendUser).toHaveBeenCalledWith("researcher@desk.io");
    });

    const reactivateBtn = screen.getByRole("button", { name: "Reactivate" });
    fireEvent.click(reactivateBtn);
    await waitFor(() => {
      expect(mockReactivateUser).toHaveBeenCalledWith("former.intern@desk.io");
    });

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("displays solid rose admin-access-error (role='alert') on ApiError and dismisses cleanly via admin-access-error-dismiss", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    mockApproveAccessRequest.mockRejectedValueOnce(
      new ApiError(409, "Email is already on the allowlist."),
    );

    renderWithQueryClient(<AdminAccessPage />);

    await screen.findByText("Alice Chan");
    fireEvent.click(screen.getAllByRole("button", { name: "Approve" })[0]);

    const alert = await screen.findByTestId("admin-access-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveClass(
      "flex",
      "items-center",
      "justify-between",
      "gap-3",
      "rounded-xl",
      "border-rose-300",
      "dark:border-rose-800",
      "bg-rose-50",
      "text-rose-700",
      "dark:bg-[#2a1219]",
      "dark:text-rose-200",
    );
    expect(alert).toHaveTextContent("Email is already on the allowlist.");

    const dismissBtn = screen.getByTestId("admin-access-error-dismiss");
    expect(dismissBtn).toHaveAttribute("aria-label", "Dismiss error");
    fireEvent.click(dismissBtn);

    expect(screen.queryByTestId("admin-access-error")).not.toBeInTheDocument();
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("renders all 3 section containers with solid bg-white dark:bg-[#161e2e], min-w-0 max-w-full, and mobile-safe flex-wrap row action bars", async () => {
    const { container } = renderWithQueryClient(<AdminAccessPage />);

    await screen.findByText("Alice Chan");

    const sections = Array.from(container.querySelectorAll("section"));
    expect(sections).toHaveLength(3);
    for (const sec of sections) {
      expect(sec).toHaveClass(
        "bg-white",
        "dark:bg-[#161e2e]",
        "border-[var(--al-outline)]",
        "min-w-0",
        "max-w-full",
      );
    }

    const listItems = Array.from(container.querySelectorAll("ul > li"));
    expect(listItems.length).toBeGreaterThanOrEqual(8);
    for (const li of listItems) {
      expect(li).toHaveClass("flex-wrap");
      const actionBar = li.querySelector("div.flex.flex-wrap");
      expect(actionBar).not.toBeNull();
    }
  });
});

// ── 3. Strict Next.js 16 Exports & Zero-Glass / Zero-Backdrop-Blur Guards ────

describe("Admin console Next.js 16 export & zero-glass / zero-backdrop-blur guards", () => {
  it("enforces strict Next.js 16 default-only export on admin/access/page.tsx and zero .al-glass / zero backdrop-blur statically and in DOM across both admin pages", async () => {
    const accessMod = await import("@/app/admin/access/page");
    expect(Object.keys(accessMod)).toEqual(["default"]);
    expect(typeof accessMod.default).toBe("function");

    const adminSource = stripTsxComments(
      fs.readFileSync(path.resolve(__dirname, "../app/admin/page.tsx"), "utf8"),
    );
    const accessSource = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../app/admin/access/page.tsx"),
        "utf8",
      ),
    );

    expect(accessSource).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|\{)/m,
    );

    for (const src of [adminSource, accessSource]) {
      expect(src).not.toMatch(/\bal-glass\b/);
      expect(src).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    }

    // Rendered DOM zero-glass / zero-blur on AdminHome
    const homeView = render(<AdminHome />);
    assertDomZeroGlassOrBlur(homeView.container);
    homeView.unmount();

    // Rendered DOM zero-glass / zero-blur on AdminAccessPage (including active error alert)
    mockDenyAccessRequest.mockRejectedValueOnce(new Error("Network down"));
    const accessView = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Alice Chan");
    fireEvent.click(screen.getAllByRole("button", { name: "Deny" })[0]);
    const alert = await screen.findByTestId("admin-access-error");
    expect(alert).toHaveTextContent("Something went wrong. Please try again.");
    assertDomZeroGlassOrBlur(accessView.container);
    accessView.unmount();
  });
});
