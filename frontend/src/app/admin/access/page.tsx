"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Copy, X } from "lucide-react";

import {
  ApiError,
  type AccessRequest,
  type AllowlistEntry,
  addAllowlist,
  approveAccessRequest,
  denyAccessRequest,
  fetchAccessRequests,
  fetchAllowlist,
  fetchUsers,
  reactivateUser,
  removeAllowlist,
  setUserRole,
  suspendUser,
} from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import type { UserDetail } from "@/types/api";

const mutedStyle = { color: "var(--al-on-surface-muted)" } as const;
const sectionClass =
  "min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-5 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]";
const summaryTileClass =
  "min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-4 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]";
const btnPrimary =
  "al-gold-gradient rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-50";
const btnGhost =
  "rounded-full border border-[var(--al-outline)] bg-slate-50 px-3 py-1.5 text-xs font-medium text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-slate-100 disabled:opacity-50 dark:bg-[#0f172a] dark:hover:bg-[#1e293b]";
const btnDanger =
  "rounded-full border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300 dark:hover:bg-[#3a1822]";
const tabActive =
  "inline-flex items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]";
const tabInactive =
  "inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-3 py-1 text-xs font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:bg-slate-100 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:hover:bg-[#1e293b]";
const btnCopyAuditIdle =
  "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:opacity-50 dark:bg-[#1e293b] dark:text-slate-100 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a] print:hidden";
const btnCopyAuditCopied =
  "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:opacity-50 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-200 print:hidden";

type UserStatusFilter = "all" | "active" | "suspended" | "admins";

function sanitizeAuditField(value: string | null | undefined): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .replaceAll("|", "\\|")
    .trim();
}

function buildAccessAuditMarkdown({
  pending,
  invited,
  people,
}: {
  pending: AccessRequest[];
  invited: AllowlistEntry[];
  people: UserDetail[];
}): string {
  const suspendedCount = people.filter((u) => u.status === "suspended").length;
  const activeCount = people.length - suspendedCount;
  const adminCount = people.filter((u) => u.role === "admin").length;

  const lines: string[] = [
    "# MarketPulse Access Audit",
    "",
    `- **Pending Waitlist:** ${pending.length}`,
    `- **Invited Allowlist:** ${invited.length}`,
    `- **Registered Users:** ${people.length} (${activeCount} active · ${suspendedCount} suspended · ${adminCount} ${adminCount === 1 ? "admin" : "admins"})`,
  ];

  if (pending.length > 0) {
    lines.push("", "## Pending Waitlist", "");
    for (const req of pending) {
      const cleanEmail = sanitizeAuditField(req.email);
      const cleanName = sanitizeAuditField(req.name);
      const identity =
        cleanName && cleanName.toLowerCase() !== cleanEmail.toLowerCase()
          ? `${cleanName} (${cleanEmail})`
          : cleanEmail;
      lines.push(`- ${identity} — pending`);
    }
  }

  if (invited.length > 0) {
    lines.push("", "## Invited Allowlist", "");
    for (const entry of invited) {
      const cleanEmail = sanitizeAuditField(entry.email);
      const roleLabel =
        sanitizeAuditField(entry.role).toLowerCase() === "admin"
          ? "admin"
          : "user";
      const cleanNote = sanitizeAuditField(entry.note);
      lines.push(
        cleanNote
          ? `- ${cleanEmail} — ${roleLabel} (${cleanNote})`
          : `- ${cleanEmail} — ${roleLabel}`,
      );
    }
  }

  if (people.length > 0) {
    lines.push("", "## Registered Users", "");
    for (const user of people) {
      const cleanEmail = sanitizeAuditField(user.email);
      const cleanUsername = sanitizeAuditField(user.username);
      const cleanRole = sanitizeAuditField(user.role) || "user";
      const cleanStatus = sanitizeAuditField(user.status) || "active";
      const identity =
        cleanUsername &&
        cleanUsername.toLowerCase() !== cleanEmail.toLowerCase()
          ? `${cleanUsername} (${cleanEmail})`
          : cleanEmail;
      lines.push(`- ${identity} — ${cleanRole} · ${cleanStatus}`);
    }
  }

  if (pending.length === 0 && invited.length === 0 && people.length === 0) {
    lines.push(
      "",
      "_Workspace has no pending requests, allowlist invites, or registered users._",
    );
  }

  return lines.join("\n");
}

export default function AdminAccessPage() {
  const qc = useQueryClient();
  const refresh = React.useCallback(() => {
    qc.invalidateQueries({ queryKey: ["admin"] });
  }, [qc]);

  const requests = useQuery({
    queryKey: ["admin", "access-requests", "pending"],
    queryFn: () => fetchAccessRequests("pending"),
  });
  const allowlist = useQuery({
    queryKey: ["admin", "allowlist"],
    queryFn: () => fetchAllowlist(),
  });
  const users = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => fetchUsers(),
  });

  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<"user" | "admin">("user");
  const [userFilter, setUserFilter] = React.useState<UserStatusFilter>("all");
  const [error, setError] = React.useState<string | null>(null);
  const [copiedAudit, setCopiedAudit] = React.useState(false);

  const mountedRef = React.useRef(false);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const attachRootRef = React.useCallback((node: HTMLDivElement | null) => {
    mountedRef.current = node !== null;
    if (node === null) {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      return;
    }
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const onError = (e: unknown) =>
    setError(
      e instanceof ApiError
        ? e.detail
        : "Something went wrong. Please try again.",
    );

  const approve = useMutation({
    mutationFn: (targetEmail: string) => approveAccessRequest(targetEmail),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError,
  });
  const deny = useMutation({
    mutationFn: (targetEmail: string) => denyAccessRequest(targetEmail),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError,
  });
  const invite = useMutation({
    mutationFn: (vars: { email: string; role: "user" | "admin" }) =>
      addAllowlist(vars),
    onSuccess: () => {
      setEmail("");
      setRole("user");
      setError(null);
      refresh();
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: (targetEmail: string) => removeAllowlist(targetEmail),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError,
  });
  const suspend = useMutation({
    mutationFn: (targetEmail: string) => suspendUser(targetEmail),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError,
  });
  const reactivate = useMutation({
    mutationFn: (targetEmail: string) => reactivateUser(targetEmail),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError,
  });
  const changeRole = useMutation({
    mutationFn: (v: { email: string; role: "user" | "admin" }) =>
      setUserRole(v.email, v.role),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError,
  });

  const pending = requests.data ?? [];
  const invited = allowlist.data ?? [];
  const people = users.data ?? [];
  const isAnyLoading =
    requests.isLoading || allowlist.isLoading || users.isLoading;
  const suspendedCount = people.filter((u) => u.status === "suspended").length;
  const activeCount = people.length - suspendedCount;
  const adminCount = people.filter((u) => u.role === "admin").length;
  const filteredPeople =
    userFilter === "active"
      ? people.filter((u) => u.status !== "suspended")
      : userFilter === "suspended"
        ? people.filter((u) => u.status === "suspended")
        : userFilter === "admins"
          ? people.filter((u) => u.role === "admin")
          : people;

  const handleCopyAudit = async () => {
    let ok = false;
    try {
      ok = await copyTextToClipboard(
        buildAccessAuditMarkdown({ pending, invited, people }),
      );
    } catch {
      ok = false;
    }

    if (!ok || !mountedRef.current) return;

    playDeskSound("tick");
    setCopiedAudit(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      if (mountedRef.current) {
        setCopiedAudit(false);
      }
    }, 2000);
  };

  return (
    <div ref={attachRootRef} className="min-w-0 max-w-full space-y-8">
      <header className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-full">
          <div className="al-eyebrow">Operator console</div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
            Access management
          </h1>
          <p className="mt-1 text-sm" style={mutedStyle}>
            Manage waitlists, invites, and account access.
          </p>
        </div>

        <button
          type="button"
          data-testid="admin-access-copy-audit-btn"
          aria-label={copiedAudit ? "Copied access audit" : "Copy access audit"}
          disabled={isAnyLoading}
          onClick={() => {
            void handleCopyAudit();
          }}
          className={copiedAudit ? btnCopyAuditCopied : btnCopyAuditIdle}
        >
          {copiedAudit ? (
            <Check className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{copiedAudit ? "Copied" : "Copy Audit"}</span>
        </button>
      </header>

      <div
        data-testid="admin-access-summary"
        className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-3"
      >
        <div className={summaryTileClass}>
          <div className="al-eyebrow">Pending Waitlist</div>
          <div className="mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {pending.length}
          </div>
          <div className="mt-1 text-xs" style={mutedStyle}>
            {pending.length === 0 ? "Queue clear" : "Awaiting review"}
          </div>
        </div>

        <div className={summaryTileClass}>
          <div className="al-eyebrow">Invited Allowlist</div>
          <div className="mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {invited.length}
          </div>
          <div className="mt-1 text-xs" style={mutedStyle}>
            Pre-approved invite entries
          </div>
        </div>

        <div className={summaryTileClass}>
          <div className="al-eyebrow">Registered Users</div>
          <div className="mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {people.length}
          </div>
          {people.length > 0 && (
            <div className="mt-1 text-xs tabular-nums" style={mutedStyle}>
              {activeCount} active · {suspendedCount} suspended
            </div>
          )}
        </div>
      </div>

      {error && (
        <div
          data-testid="admin-access-error"
          role="alert"
          className="flex min-w-0 max-w-full items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{error}</span>
          </div>
          <button
            type="button"
            data-testid="admin-access-error-dismiss"
            aria-label="Dismiss error"
            onClick={() => {
              playDeskSound("tick");
              setError(null);
            }}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-rose-300 bg-white text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:bg-[#3a1822]"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── Waitlist ──────────────────────────────────────────── */}
      <section className={sectionClass}>
        <div className="al-section-title text-base">
          Waitlist {pending.length > 0 ? `(${pending.length})` : ""}
        </div>
        {requests.isLoading ? (
          <p className="text-sm" style={mutedStyle}>
            Loading…
          </p>
        ) : pending.length === 0 ? (
          <p className="text-sm" style={mutedStyle}>
            No pending requests.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--al-outline)]">
            {pending.map((r) => (
              <li
                key={r.email}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {r.name ?? r.email}
                  </div>
                  <div className="truncate text-xs" style={mutedStyle}>
                    {r.email}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={btnPrimary}
                    onClick={() => {
                      playDeskSound("tick");
                      approve.mutate(r.email);
                    }}
                    disabled={approve.isPending}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => {
                      playDeskSound("tick");
                      deny.mutate(r.email);
                    }}
                    disabled={deny.isPending}
                  >
                    Deny
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Invite + allow-list ───────────────────────────────── */}
      <section className={sectionClass}>
        <div className="al-section-title text-base">Invited emails</div>
        <form
          className="flex min-w-0 max-w-full flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            const normalized = email.trim().toLowerCase();
            if (!normalized) return;
            playDeskSound("tick");
            invite.mutate({ email: normalized, role });
          }}
        >
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="min-w-0 flex-1 rounded-lg border border-[var(--al-outline)] bg-slate-50 px-3 py-2 text-sm text-[var(--al-on-surface)] outline-none transition-colors focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)] dark:bg-[#0f172a]"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "user" | "admin")}
            className="rounded-lg border border-[var(--al-outline)] bg-slate-50 px-3 py-2 text-sm text-[var(--al-on-surface)] outline-none transition-colors focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)] dark:bg-[#0f172a]"
            aria-label="Role for the invited email"
          >
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
          <button
            type="submit"
            className="al-gold-gradient rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-50"
            disabled={invite.isPending}
          >
            {invite.isPending ? "Inviting…" : "Invite"}
          </button>
        </form>

        {allowlist.isLoading ? (
          <p className="text-sm" style={mutedStyle}>
            Loading…
          </p>
        ) : invited.length === 0 ? (
          <p className="text-sm" style={mutedStyle}>
            No invited emails yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--al-outline)]">
            {invited.map((a) => (
              <li
                key={a.email}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{a.email}</div>
                  <div className="text-xs" style={mutedStyle}>
                    {a.role === "admin" ? "Admin" : "User"}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => {
                      playDeskSound("tick");
                      remove.mutate(a.email);
                    }}
                    disabled={remove.isPending}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Users ─────────────────────────────────────────────── */}
      <section className={sectionClass}>
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
          <div className="al-section-title text-base">Users</div>
          <div
            role="tablist"
            aria-label="Filter users by status"
            data-testid="admin-access-user-filters"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            {(
              [
                { id: "all", label: "All", count: people.length },
                { id: "active", label: "Active", count: activeCount },
                { id: "suspended", label: "Suspended", count: suspendedCount },
                { id: "admins", label: "Admins", count: adminCount },
              ] as const
            ).map((tab) => {
              const isActive = userFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`admin-access-filter-${tab.id}`}
                  onClick={() => {
                    playDeskSound("tick");
                    setUserFilter(tab.id);
                  }}
                  className={isActive ? tabActive : tabInactive}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-80">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        {users.isLoading ? (
          <p className="text-sm" style={mutedStyle}>
            Loading…
          </p>
        ) : people.length === 0 ? (
          <p className="text-sm" style={mutedStyle}>
            No users have signed in yet.
          </p>
        ) : filteredPeople.length === 0 ? (
          <p className="text-sm" style={mutedStyle}>
            No users match this filter.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--al-outline)]">
            {filteredPeople.map((u) => (
              <li
                key={u.email}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {u.username ?? u.email}
                  </div>
                  <div className="truncate text-xs" style={mutedStyle}>
                    {u.email} · {u.role} · {u.status}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {u.role === "admin" ? (
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => {
                        playDeskSound("tick");
                        changeRole.mutate({ email: u.email, role: "user" });
                      }}
                      disabled={changeRole.isPending}
                    >
                      Make user
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => {
                        playDeskSound("tick");
                        changeRole.mutate({ email: u.email, role: "admin" });
                      }}
                      disabled={changeRole.isPending}
                    >
                      Make admin
                    </button>
                  )}
                  {u.status === "suspended" ? (
                    <button
                      type="button"
                      className={btnPrimary}
                      onClick={() => {
                        playDeskSound("tick");
                        reactivate.mutate(u.email);
                      }}
                      disabled={reactivate.isPending}
                    >
                      Reactivate
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={btnDanger}
                      onClick={() => {
                        playDeskSound("tick");
                        suspend.mutate(u.email);
                      }}
                      disabled={suspend.isPending}
                    >
                      Suspend
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
