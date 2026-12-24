/**
 * Unit & component tests for Track 145A — `UserMenu`:
 * - Personal Workspace Quick-Snapshot Strip (`user-menu-workspace-pulse`)
 * - Inline opt-in Desk Audio toggle (`user-menu-audio-toggle`)
 * - Workspace Backup shortcut (`user-menu-backup-link`)
 * - Hardened `composedPath()` outside-click guard, Escape focus restoration,
 *   guest/member/admin shapes, privacy-safe zero-dollar invariant, and strict
 *   zero `.al-glass` / zero `backdrop-blur` UI craft guards.
 */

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

import { UserMenu } from "@/components/UserMenu";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  DESK_SOUND_STORAGE_KEY,
  setDeskSoundEnabled,
} from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  getDisciplineHktDateKey,
  recordDailyDisciplineProgress,
  seedSampleDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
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

function makeUser(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 42,
    email: "alice@fund.io",
    username: "Alice Chen",
    saved_sectors: ["Technology"],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-06-09T12:00:00Z",
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-06-09T12:00:00Z",
    ...overrides,
  };
}

function renderUserMenu(queryClient?: QueryClient) {
  const qc =
    queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  const result = render(
    <QueryClientProvider client={qc}>
      <UserMenu />
    </QueryClientProvider>,
  );
  return { ...result, qc };
}

function resetAllWorkspaceStores() {
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearDisciplineHistory();
  setDeskSoundEnabled(false);
  window.localStorage.clear();
}

describe("Track 145A — UserMenu (Personal Workspace Pulse, Inline Desk Audio & Backup Shortcut)", () => {
  beforeEach(() => {
    resetAllWorkspaceStores();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetAllWorkspaceStores();
  });

  it("renders guest fallback shape cleanly when /users/me rejects and hides admin Operator console", async () => {
    vi.spyOn(api, "fetchMe").mockRejectedValue(new Error("Unauthorized"));

    renderUserMenu();

    const trigger = screen.getByTestId("user-menu-trigger");
    await waitFor(() => {
      expect(trigger).toHaveAttribute("title", "guest");
    });
    expect(trigger).toHaveAttribute("aria-label", "Account menu (guest)");
    expect(trigger).toHaveTextContent("?");
    expect(screen.getByTestId("user-menu-email")).toHaveTextContent("guest");

    fireEvent.click(trigger);

    const dropdown = screen.getByTestId("user-menu-dropdown");
    expect(within(dropdown).getByRole("menuitem", { name: "Profile" })).toBeInTheDocument();
    expect(
      within(dropdown).queryByRole("menuitem", { name: /Operator console/i }),
    ).not.toBeInTheDocument();
    expect(within(dropdown).getByRole("menuitem", { name: /Analysts/i })).toBeInTheDocument();
    expect(within(dropdown).getByRole("menuitem", { name: /Model Settings/i })).toBeInTheDocument();
    expect(within(dropdown).getByTestId("user-menu-backup-link")).toBeInTheDocument();
    expect(within(dropdown).getByTestId("user-menu-audio-toggle")).toBeInTheDocument();
    expect(within(dropdown).getByRole("menuitem", { name: "Sign out" })).toBeInTheDocument();
  });

  it("renders authenticated standard member email/initial and omits Operator console", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(
      makeUser({
        email: "ben@familyoffice.hk",
        username: "Ben Wong",
        role: "member",
      }),
    );

    renderUserMenu();

    const trigger = screen.getByTestId("user-menu-trigger");
    await waitFor(() => {
      expect(trigger).toHaveAttribute("title", "ben@familyoffice.hk");
    });
    expect(trigger).toHaveAttribute(
      "aria-label",
      "Account menu (ben@familyoffice.hk)",
    );
    expect(trigger).toHaveTextContent("B");
    expect(screen.getByTestId("user-menu-email")).toHaveTextContent(
      "ben@familyoffice.hk",
    );

    fireEvent.click(trigger);
    expect(
      screen.queryByRole("menuitem", { name: /Operator console/i }),
    ).not.toBeInTheDocument();
  });

  it("renders admin Operator console link for admin users and closes menu on click", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(
      makeUser({
        email: "ops@fund.io",
        username: "Elena Lau",
        role: "admin",
      }),
    );

    renderUserMenu();

    const trigger = screen.getByTestId("user-menu-trigger");
    await waitFor(() => {
      expect(trigger).toHaveAttribute("title", "ops@fund.io");
    });
    expect(trigger).toHaveTextContent("E");

    fireEvent.click(trigger);

    const adminLink = screen.getByRole("menuitem", {
      name: /Operator console/i,
    });
    expect(adminLink).toHaveAttribute("href", "/admin");

    fireEvent.click(adminLink);
    expect(screen.queryByTestId("user-menu-dropdown")).not.toBeInTheDocument();
  });

  it("renders user-menu-workspace-pulse at the top of dropdown above Profile with zero-count defaults and exact routes", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const dropdown = screen.getByTestId("user-menu-dropdown");
    const pulse = within(dropdown).getByTestId("user-menu-workspace-pulse");
    const profileLink = within(dropdown).getByRole("menuitem", {
      name: "Profile",
    });

    // Pulse strip must appear before Profile in DOM order
    expect(
      pulse.compareDocumentPosition(profileLink) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Solid museum-editorial container styling
    expect(pulse.className).toContain("bg-slate-50");
    expect(pulse.className).toContain("dark:bg-[#0f172a]");
    expect(pulse.className).toContain("border-[var(--al-outline)]");
    expect(pulse.className).toContain("rounded-xl");
    expect(pulse.className).toContain("p-2");
    expect(pulse.className).toContain("mb-1.5");

    const streakLink = within(pulse).getByTestId("user-menu-pulse-streak");
    const bookLink = within(pulse).getByTestId("user-menu-pulse-book");
    const pinsLink = within(pulse).getByTestId("user-menu-pulse-pins");
    const notesLink = within(pulse).getByTestId("user-menu-pulse-notes");

    expect(streakLink).toHaveAttribute("href", "/profile");
    expect(streakLink).toHaveTextContent("0d Streak");
    expect(streakLink.className).not.toContain("bg-[#fef9eb]");

    expect(bookLink).toHaveAttribute("href", "/portfolio");
    expect(bookLink).toHaveTextContent("0 Held");

    expect(pinsLink).toHaveAttribute("href", "/");
    expect(pinsLink).toHaveTextContent("0 Pinned");

    expect(notesLink).toHaveAttribute("href", "/profile#private-notebook");
    expect(notesLink).toHaveTextContent("0 Notes");
  });

  it("updates user-menu-workspace-pulse counts live when holdings, pins, notes, and discipline streak change and highlights active streak in brushed gold", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    expect(screen.getByTestId("user-menu-pulse-streak")).toHaveTextContent(
      "0d Streak",
    );
    expect(screen.getByTestId("user-menu-pulse-book")).toHaveTextContent(
      "0 Held",
    );
    expect(screen.getByTestId("user-menu-pulse-pins")).toHaveTextContent(
      "0 Pinned",
    );
    expect(screen.getByTestId("user-menu-pulse-notes")).toHaveTextContent(
      "0 Notes",
    );

    act(() => {
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 355,
        currency: "HKD",
      });
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 135,
        currency: "USD",
      });
      togglePinnedTicker("NVDA");
      togglePinnedTicker("0700.HK");
      togglePinnedTicker("MSFT");
      saveTickerNote("NVDA", "Accumulate near 20-DMA only");
      saveTickerNote("0700.HK", "Core cash-flow compounder");
      seedSampleDisciplineHistory();
    });

    const streakLink = screen.getByTestId("user-menu-pulse-streak");
    expect(streakLink).toHaveTextContent("4d Streak");
    expect(streakLink.className).toContain("border-[var(--al-gold)]");
    expect(streakLink.className).toContain("bg-[#fef9eb]");
    expect(streakLink.className).toContain("text-[#7c5a00]");
    expect(streakLink.className).toContain("dark:bg-[#241d0c]");
    expect(streakLink.className).toContain("dark:text-[#f5d57a]");

    expect(screen.getByTestId("user-menu-pulse-book")).toHaveTextContent(
      "2 Held",
    );
    expect(screen.getByTestId("user-menu-pulse-pins")).toHaveTextContent(
      "3 Pinned",
    );
    expect(screen.getByTestId("user-menu-pulse-notes")).toHaveTextContent(
      "2 Notes",
    );

    // Clearing streak removes brushed-gold emphasis reactively
    act(() => {
      clearDisciplineHistory();
    });
    expect(screen.getByTestId("user-menu-pulse-streak")).toHaveTextContent(
      "0d Streak",
    );
    expect(
      screen.getByTestId("user-menu-pulse-streak").className,
    ).not.toContain("bg-[#fef9eb]");
  });

  it("closes the dropdown when clicking any of the 4 Workspace Pulse quick-snapshot links", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());

    renderUserMenu();

    const tileTestIds = [
      "user-menu-pulse-streak",
      "user-menu-pulse-book",
      "user-menu-pulse-pins",
      "user-menu-pulse-notes",
    ] as const;

    for (const testId of tileTestIds) {
      fireEvent.click(screen.getByTestId("user-menu-trigger"));
      expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId(testId));
      expect(
        screen.queryByTestId("user-menu-dropdown"),
      ).not.toBeInTheDocument();
    }
  });

  it("enforces strict privacy in user-menu-workspace-pulse: zero dollar amounts, zero cash figures, zero tickers, and zero private note text", async () => {
    const fetchMeSpy = vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());

    loadSampleHkUsPortfolio();
    setPortfolioIdleCash({ idleCashUsd: 88450, idleCashHkd: 642000 });
    saveTickerNote(
      "NVDA",
      "SECRET_THESIS_DO_NOT_LEAK buy only below $128.50 stop $119",
    );
    recordDailyDisciplineProgress(getDisciplineHktDateKey(), 3);

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const pulse = screen.getByTestId("user-menu-workspace-pulse");
    const pulseText = pulse.textContent ?? "";

    // Contains strictly counts and streak days
    expect(pulseText).toContain("1d Streak");
    expect(pulseText).toContain("4 Held");
    expect(pulseText).toContain("0 Pinned");
    expect(pulseText).toContain("1 Notes");

    // Zero dollar / HK$ / currency / private thesis leaks
    expect(pulseText).not.toMatch(/\$|HK\$|USD|HKD/i);
    expect(pulseText).not.toContain("88450");
    expect(pulseText).not.toContain("88,450");
    expect(pulseText).not.toContain("642000");
    expect(pulseText).not.toContain("352");
    expect(pulseText).not.toContain("136.5");
    expect(pulseText).not.toContain("SECRET_THESIS_DO_NOT_LEAK");
    expect(pulseText).not.toContain("0700.HK");
    expect(pulseText).not.toContain("NVDA");
    expect(pulseText).not.toContain("MSFT");

    // Zero additional API calls beyond /users/me
    expect(fetchMeSpy).toHaveBeenCalledTimes(1);
  });

  it("toggles Desk Audio inline via user-menu-audio-toggle, persists preference, plays tick only when enabling, and keeps dropdown open", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());
    const playSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const audioToggle = screen.getByTestId("user-menu-audio-toggle");
    expect(audioToggle).toHaveAttribute("role", "menuitemcheckbox");
    expect(audioToggle).toHaveAttribute("aria-checked", "false");
    expect(audioToggle).toHaveTextContent("Desk Audio");
    expect(audioToggle).toHaveTextContent("Muted");
    expect(audioToggle.className).not.toContain("bg-[#fef9eb]");

    // Turn ON: persists true, plays "tick", applies brushed-gold styling, keeps dropdown OPEN
    fireEvent.mouseDown(audioToggle);
    fireEvent.click(audioToggle);

    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();
    expect(audioToggle).toHaveAttribute("aria-checked", "true");
    expect(audioToggle).toHaveTextContent("On");
    expect(audioToggle.className).toContain("border-[var(--al-gold)]");
    expect(audioToggle.className).toContain("bg-[#fef9eb]");
    expect(audioToggle.className).toContain("text-[#7c5a00]");
    expect(audioToggle.className).toContain("dark:bg-[#241d0c]");
    expect(audioToggle.className).toContain("dark:text-[#f5d57a]");
    expect(window.localStorage.getItem(DESK_SOUND_STORAGE_KEY)).toBe("true");
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Turn OFF (mute): persists false, does NOT play sound, keeps dropdown OPEN
    playSpy.mockClear();
    fireEvent.mouseDown(audioToggle);
    fireEvent.click(audioToggle);

    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();
    expect(audioToggle).toHaveAttribute("aria-checked", "false");
    expect(audioToggle).toHaveTextContent("Muted");
    expect(audioToggle.className).not.toContain("bg-[#fef9eb]");
    expect(window.localStorage.getItem(DESK_SOUND_STORAGE_KEY)).toBe("false");
    expect(playSpy).not.toHaveBeenCalled();
  });

  it("stays synchronized reactively when desk audio is toggled externally while dropdown is open", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const audioToggle = screen.getByTestId("user-menu-audio-toggle");
    expect(audioToggle).toHaveAttribute("aria-checked", "false");

    act(() => {
      setDeskSoundEnabled(true);
    });
    expect(audioToggle).toHaveAttribute("aria-checked", "true");
    expect(audioToggle).toHaveTextContent("On");

    act(() => {
      setDeskSoundEnabled(false);
    });
    expect(audioToggle).toHaveAttribute("aria-checked", "false");
    expect(audioToggle).toHaveTextContent("Muted");
  });

  it("renders user-menu-backup-link directly below Model Settings pointing to /profile#workspace-backup and closes menu on click", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const dropdown = screen.getByTestId("user-menu-dropdown");
    const modelSettingsLink = within(dropdown).getByRole("menuitem", {
      name: /Model Settings/i,
    });
    const backupLink = within(dropdown).getByTestId("user-menu-backup-link");

    expect(backupLink).toHaveAttribute("role", "menuitem");
    expect(backupLink).toHaveAttribute("href", "/profile#workspace-backup");
    expect(backupLink).toHaveTextContent("Workspace Backup");
    expect(modelSettingsLink.nextElementSibling).toBe(backupLink);

    fireEvent.click(backupLink);
    expect(screen.queryByTestId("user-menu-dropdown")).not.toBeInTheDocument();
  });

  it("closes dropdown on Escape and restores focus to user-menu-trigger, and closes on outside click", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());

    renderUserMenu();

    const trigger = screen.getByTestId("user-menu-trigger");
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();

    // Escape closes dropdown & returns focus to trigger
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("user-menu-dropdown")).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(trigger);

    // Re-open and close via outside mousedown on document.body
    fireEvent.click(trigger);
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId("user-menu-dropdown")).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("hardens outside-click detection with composedPath() fallback so detached targets inside the menu container never close the dropdown", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());

    renderUserMenu();
    const trigger = screen.getByTestId("user-menu-trigger");
    fireEvent.click(trigger);

    const dropdown = screen.getByTestId("user-menu-dropdown");
    const menuContainer = trigger.parentElement;
    expect(menuContainer).not.toBeNull();

    // Simulate a mousedown whose target node was just swapped/detached (e.g., SVG icon swap)
    // so container.contains(target) is false, while composedPath() still includes menuContainer.
    const detachedNode = document.createElement("span");
    const syntheticMouseDown = new MouseEvent("mousedown", { bubbles: true });
    Object.defineProperty(syntheticMouseDown, "target", {
      value: detachedNode,
      configurable: true,
    });
    Object.defineProperty(syntheticMouseDown, "composedPath", {
      value: () => [detachedNode, dropdown, menuContainer, document.body],
      configurable: true,
    });

    act(() => {
      document.dispatchEvent(syntheticMouseDown);
    });

    // Dropdown MUST stay open thanks to composedPath() fallback
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();
  });

  it("signs out cleanly: closes dropdown, invokes logout(), clears QueryClient cache, and redirects to /login even if logout throws", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());
    const logoutSpy = vi
      .spyOn(api, "logout")
      .mockRejectedValue(new Error("network offline"));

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

      fireEvent.click(screen.getByTestId("user-menu-trigger"));
      const signOutBtn = screen.getByRole("menuitem", { name: "Sign out" });
      fireEvent.click(signOutBtn);

      await waitFor(() => {
        expect(logoutSpy).toHaveBeenCalledTimes(1);
        expect(clearSpy).toHaveBeenCalledTimes(1);
        expect(mockLocation.href).toBe("/login");
      });
      expect(
        screen.queryByTestId("user-menu-dropdown"),
      ).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(window, "location", {
        value: originalLocation,
        writable: true,
        configurable: true,
      });
    }
  });

  it("upholds mobile-safe width and strict zero .al-glass / zero backdrop-blur invariants across active states", async () => {
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser({ role: "admin" }));
    loadSampleHkUsPortfolio();
    togglePinnedTicker("NVDA");
    saveTickerNote("NVDA", "Keep stop disciplined");
    seedSampleDisciplineHistory();
    setDeskSoundEnabled(true);

    const { container } = renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const dropdown = screen.getByTestId("user-menu-dropdown");
    expect(dropdown.className).toContain("w-64");
    expect(dropdown.className).toContain("max-w-[calc(100vw-1.5rem)]");
    expect(dropdown.className).toContain("bg-white");
    expect(dropdown.className).toContain("dark:bg-[#161e2e]");
    expect(dropdown.className).toContain("opacity-100");
    expect(dropdown.style.opacity).toBe("1");
    expect(dropdown.style.isolation).toBe("isolate");

    // Zero .al-glass and zero backdrop-blur anywhere in the entire UserMenu tree
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(dropdown.className).not.toContain("al-glass");
    expect(dropdown.className).not.toContain("backdrop-blur");
  });
});
