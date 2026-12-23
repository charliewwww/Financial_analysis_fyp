"use client";

import { useEffect, useRef, useState } from "react";
import {
  Building2,
  Check,
  PieChart,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  PREFERRED_BROKERS,
  RISK_PROFILE_BOUNDS,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
  usePersonalRiskProfile,
  type PreferredBroker,
} from "@/lib/risk-profile-store";
import { cn } from "@/lib/utils";

const US_ACCOUNT_CHIPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "$10k", value: 10_000 },
  { label: "$25k", value: 25_000 },
  { label: "$50k", value: 50_000 },
  { label: "$100k", value: 100_000 },
];

const HK_ACCOUNT_CHIPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "HK$100k", value: 100_000 },
  { label: "HK$250k", value: 250_000 },
  { label: "HK$500k", value: 500_000 },
  { label: "HK$1M", value: 1_000_000 },
];

const RISK_PILL_OPTIONS: ReadonlyArray<{
  value: number;
  label: string;
  tag: string;
}> = [
  { value: 0.5, label: "0.5%", tag: "Conservative" },
  { value: 1, label: "1.0%", tag: "Standard" },
  { value: 1.5, label: "1.5%", tag: "Moderate" },
  { value: 2, label: "2.0%", tag: "Active" },
];

const SINGLE_NAME_CAP_OPTIONS: ReadonlyArray<{
  value: number;
  label: string;
  tag: string;
}> = [
  { value: 20, label: "20%", tag: "Strict" },
  { value: 25, label: "25%", tag: "Disciplined" },
  { value: 30, label: "30%", tag: "Standard" },
  { value: 35, label: "35%", tag: "Concentrated" },
];

function fmtCash(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const abs = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  return `${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function PersonalRiskDefaultsCard() {
  const profile = usePersonalRiskProfile();
  const magneticProps = useMagneticPointerProps<HTMLElement>();

  const [usDraft, setUsDraft] = useState<string | null>(null);
  const [hkDraft, setHkDraft] = useState<string | null>(null);
  const [syncedFlash, setSyncedFlash] = useState(false);

  const mountedRef = useRef(true);
  const syncedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (syncedTimerRef.current !== null) {
        clearTimeout(syncedTimerRef.current);
        syncedTimerRef.current = null;
      }
    };
  }, []);

  function triggerSyncedFeedback() {
    playDeskSound("tick");
    setSyncedFlash(true);
    if (syncedTimerRef.current !== null) {
      clearTimeout(syncedTimerRef.current);
    }
    syncedTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSyncedFlash(false);
      }
      syncedTimerRef.current = null;
    }, 2500);
  }

  function handleUsInputChange(raw: string) {
    setUsDraft(raw);
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (
      Number.isFinite(parsed) &&
      parsed >= RISK_PROFILE_BOUNDS.usAccountUsd.min
    ) {
      savePersonalRiskProfile({ usAccountUsd: parsed });
      triggerSyncedFeedback();
    }
  }

  function handleUsInputBlur() {
    if (usDraft !== null) {
      const cleaned = usDraft.replaceAll(",", "").trim();
      const parsed = Number(cleaned);
      if (cleaned && Number.isFinite(parsed)) {
        savePersonalRiskProfile({ usAccountUsd: parsed });
        triggerSyncedFeedback();
      }
    }
    setUsDraft(null);
  }

  function handleUsChipSelect(amount: number) {
    setUsDraft(null);
    savePersonalRiskProfile({ usAccountUsd: amount });
    triggerSyncedFeedback();
  }

  function handleHkInputChange(raw: string) {
    setHkDraft(raw);
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (
      Number.isFinite(parsed) &&
      parsed >= RISK_PROFILE_BOUNDS.hkAccountHkd.min
    ) {
      savePersonalRiskProfile({ hkAccountHkd: parsed });
      triggerSyncedFeedback();
    }
  }

  function handleHkInputBlur() {
    if (hkDraft !== null) {
      const cleaned = hkDraft.replaceAll(",", "").trim();
      const parsed = Number(cleaned);
      if (cleaned && Number.isFinite(parsed)) {
        savePersonalRiskProfile({ hkAccountHkd: parsed });
        triggerSyncedFeedback();
      }
    }
    setHkDraft(null);
  }

  function handleHkChipSelect(amount: number) {
    setHkDraft(null);
    savePersonalRiskProfile({ hkAccountHkd: amount });
    triggerSyncedFeedback();
  }

  function handleRiskSelect(riskPct: number) {
    savePersonalRiskProfile({ defaultRiskPct: riskPct });
    triggerSyncedFeedback();
  }

  function handleMaxCapSelect(capPct: number) {
    savePersonalRiskProfile({ maxSingleNameCapPct: capPct });
    triggerSyncedFeedback();
  }

  function handleBrokerSelect(broker: PreferredBroker) {
    savePersonalRiskProfile({ preferredBroker: broker });
    triggerSyncedFeedback();
  }

  function handleResetDefaults() {
    setUsDraft(null);
    setHkDraft(null);
    resetPersonalRiskProfile();
    triggerSyncedFeedback();
  }

  const usMaxLoss = profile.usAccountUsd * (profile.defaultRiskPct / 100);
  const hkMaxLoss = profile.hkAccountHkd * (profile.defaultRiskPct / 100);
  const usDisplayValue = usDraft ?? String(profile.usAccountUsd);
  const hkDisplayValue = hkDraft ?? String(profile.hkAccountHkd);

  return (
    <section
      id="risk-defaults"
      data-testid="personal-risk-defaults-card"
      aria-label="Personal risk and broker defaults"
      {...magneticProps}
      className="al-magnetic-card scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
    >
      {/* Brushed-gold institutional accent hairline */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      <div className="min-w-0 max-w-full space-y-5 p-4 sm:p-6">
        {/* Header Row */}
        <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="al-eyebrow flex min-w-0 flex-wrap items-center gap-1.5">
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">
                PERSONAL EXECUTION DEFAULTS · SYNCED TO TRADE PLANNER
              </span>
            </div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)] sm:text-lg">
              Personal Risk &amp; Broker Defaults
            </h2>
            <p
              className="text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Pre-fills account equity, stop-loss risk cap, and broker venue
              automatically whenever you open the Sleep-Well Trade Planner.
            </p>
          </div>

          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2">
            {syncedFlash ? (
              <span
                role="status"
                aria-live="polite"
                data-testid="risk-profile-synced-indicator"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>✓ Synced</span>
              </span>
            ) : profile.customized ? (
              <span
                data-testid="risk-profile-custom-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: "var(--al-gold)" }}
                />
                <span>Custom Profile</span>
              </span>
            ) : null}

            <button
              type="button"
              data-testid="risk-profile-reset-btn"
              onClick={handleResetDefaults}
              className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
              <span>Reset Defaults</span>
            </button>
          </div>
        </div>

        {/* Account Size Controls: US ($) & HKEX (HK$) */}
        <div className="grid min-w-0 max-w-full grid-cols-1 gap-4 sm:grid-cols-2">
          {/* US Account Size ($) */}
          <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="risk-profile-us-account-input"
                className="al-eyebrow"
              >
                US Account Size ($)
              </label>
              <span
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {fmtCash(profile.usAccountUsd, "$")}
              </span>
            </div>

            <div className="relative min-w-0 max-w-full">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-[var(--al-on-surface-muted)]"
              >
                $
              </span>
              <input
                id="risk-profile-us-account-input"
                data-testid="risk-profile-us-account"
                type="number"
                inputMode="decimal"
                min={RISK_PROFILE_BOUNDS.usAccountUsd.min}
                max={RISK_PROFILE_BOUNDS.usAccountUsd.max}
                step={1000}
                aria-label="US Account Size ($)"
                value={usDisplayValue}
                onChange={(e) => handleUsInputChange(e.target.value)}
                onBlur={handleUsInputBlur}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.currentTarget.blur();
                  }
                }}
                className={cn(
                  "h-9 w-full min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white pr-3 pl-7 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                )}
              />
            </div>

            <div
              role="group"
              aria-label="US account size quick presets"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {US_ACCOUNT_CHIPS.map((chip) => {
                const active = profile.usAccountUsd === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    data-testid={`risk-profile-us-preset-${chip.value}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => handleUsChipSelect(chip.value)}
                    className="al-chip-btn px-2.5 py-1 font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* HKEX Account Size (HK$) */}
          <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="risk-profile-hk-account-input"
                className="al-eyebrow"
              >
                HKEX Account Size (HK$)
              </label>
              <span
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {fmtCash(profile.hkAccountHkd, "HK$")}
              </span>
            </div>

            <div className="relative min-w-0 max-w-full">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-[var(--al-on-surface-muted)]"
              >
                HK$
              </span>
              <input
                id="risk-profile-hk-account-input"
                data-testid="risk-profile-hk-account"
                type="number"
                inputMode="decimal"
                min={RISK_PROFILE_BOUNDS.hkAccountHkd.min}
                max={RISK_PROFILE_BOUNDS.hkAccountHkd.max}
                step={10000}
                aria-label="HKEX Account Size (HK$)"
                value={hkDisplayValue}
                onChange={(e) => handleHkInputChange(e.target.value)}
                onBlur={handleHkInputBlur}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.currentTarget.blur();
                  }
                }}
                className={cn(
                  "h-9 w-full min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white pr-3 pl-11 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                )}
              />
            </div>

            <div
              role="group"
              aria-label="HKEX account size quick presets"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {HK_ACCOUNT_CHIPS.map((chip) => {
                const active = profile.hkAccountHkd === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    data-testid={`risk-profile-hk-preset-${chip.value}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => handleHkChipSelect(chip.value)}
                    className="al-chip-btn px-2.5 py-1 font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Default Risk per Trade */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow">Default Risk per Trade</span>
            <span
              className="font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {profile.defaultRiskPct.toFixed(
                Math.abs(
                  profile.defaultRiskPct * 10 -
                    Math.round(profile.defaultRiskPct * 10),
                ) >= 0.01
                  ? 2
                  : 1,
              )}
              % per stop-loss
            </span>
          </div>
          <div
            role="group"
            aria-label="Personal default risk per trade"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {RISK_PILL_OPTIONS.map((opt) => {
              const active =
                Math.abs(profile.defaultRiskPct - opt.value) < 0.001;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`risk-profile-risk-${opt.value}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleRiskSelect(opt.value)}
                  className="al-chip-btn max-w-full px-3 py-1.5 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  <span className="font-mono font-bold">{opt.label}</span>
                  <span className="font-medium opacity-85">{opt.tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Max Single-Name Cap */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow flex items-center gap-1.5">
              <PieChart
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Max Single-Name Cap</span>
            </span>
            <span
              className="font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Flags holdings &gt; {profile.maxSingleNameCapPct}% on Portfolio
            </span>
          </div>
          <div
            role="group"
            aria-label="Max single-name concentration cap"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {SINGLE_NAME_CAP_OPTIONS.map((opt) => {
              const active = profile.maxSingleNameCapPct === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`risk-profile-cap-${opt.value}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleMaxCapSelect(opt.value)}
                  className="al-chip-btn max-w-full px-3 py-1.5 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  <span className="font-mono font-bold">{opt.label}</span>
                  <span className="font-medium opacity-85">{opt.tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Broker */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow flex items-center gap-1.5">
              <Building2
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Preferred Broker</span>
            </span>
            <span
              className="text-[11px] font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Displayed on synced Trade Planner tickets
            </span>
          </div>
          <div
            role="group"
            aria-label="Preferred broker"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {PREFERRED_BROKERS.map((broker) => {
              const active = profile.preferredBroker === broker;
              return (
                <button
                  key={broker}
                  type="button"
                  data-testid={`risk-profile-broker-${broker}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleBrokerSelect(broker)}
                  className="al-chip-btn max-w-full px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  {broker}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Max Dollar Risk Summary Strip */}
        <div
          data-testid="risk-profile-summary-strip"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 text-xs leading-5 tabular-nums dark:bg-[#0f172a]"
        >
          <span className="min-w-0 break-words text-[var(--al-on-surface-muted)]">
            US Max Loss:{" "}
            <strong className="font-mono font-bold text-[var(--al-on-surface)]">
              {fmtCash(usMaxLoss, "$")}/trade
            </strong>{" "}
            · HKEX Max Loss:{" "}
            <strong className="font-mono font-bold text-[var(--al-on-surface)]">
              {fmtCash(hkMaxLoss, "HK$")}/trade
            </strong>
          </span>
          <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            {`${profile.maxSingleNameCapPct}% cap · ${profile.preferredBroker}`}
          </span>
        </div>
      </div>
    </section>
  );
}
