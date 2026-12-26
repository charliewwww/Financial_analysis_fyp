"use client";

import { useSyncExternalStore } from "react";

export const RISK_PROFILE_STORAGE_KEY = "marketpulse-risk-profile-v1";
export const RISK_PROFILE_CHANGE_EVENT = "mp-risk-profile-change";

export type PreferredBroker =
  | "Futu / Moomoo"
  | "IBKR"
  | "SoFi / Saxo"
  | "Generic";

export const PREFERRED_BROKERS: readonly PreferredBroker[] = [
  "Futu / Moomoo",
  "IBKR",
  "SoFi / Saxo",
  "Generic",
] as const;

export const RISK_PROFILE_BOUNDS = {
  usAccountUsd: { min: 1_000, max: 10_000_000 },
  hkAccountHkd: { min: 10_000, max: 100_000_000 },
  defaultRiskPct: { min: 0.25, max: 5.0 },
  maxSingleNameCapPct: { min: 10, max: 60 },
} as const;

export interface PersonalRiskProfile {
  usAccountUsd: number;
  hkAccountHkd: number;
  defaultRiskPct: number;
  maxSingleNameCapPct: number;
  preferredBroker: PreferredBroker;
  customized: boolean;
}

export const DEFAULT_RISK_PROFILE: Readonly<PersonalRiskProfile> = Object.freeze({
  usAccountUsd: 25_000,
  hkAccountHkd: 250_000,
  defaultRiskPct: 1.0,
  maxSingleNameCapPct: 30,
  preferredBroker: "Futu / Moomoo",
  customized: false,
});

let cachedRaw: string | null | undefined = undefined;
let cachedProfile: PersonalRiskProfile = DEFAULT_RISK_PROFILE;
let memoryFallbackProfile: PersonalRiskProfile = DEFAULT_RISK_PROFILE;

function clampInt(value: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, value)));
}

function clampRiskPct(value: number): number {
  const clamped = Math.min(
    RISK_PROFILE_BOUNDS.defaultRiskPct.max,
    Math.max(RISK_PROFILE_BOUNDS.defaultRiskPct.min, value),
  );
  return Math.round((clamped + Number.EPSILON) * 100) / 100;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPreferredBroker(value: unknown): value is PreferredBroker {
  return (
    value === "Futu / Moomoo" ||
    value === "IBKR" ||
    value === "SoFi / Saxo" ||
    value === "Generic"
  );
}

function profilesEqual(a: PersonalRiskProfile, b: PersonalRiskProfile): boolean {
  return (
    a.usAccountUsd === b.usAccountUsd &&
    a.hkAccountHkd === b.hkAccountHkd &&
    a.defaultRiskPct === b.defaultRiskPct &&
    a.maxSingleNameCapPct === b.maxSingleNameCapPct &&
    a.preferredBroker === b.preferredBroker &&
    a.customized === b.customized
  );
}

function normalizeRiskProfile(
  raw: Partial<PersonalRiskProfile>,
  base: PersonalRiskProfile,
  defaultCustomized: boolean,
): PersonalRiskProfile {
  const usAccountUsd = isFiniteNumber(raw.usAccountUsd)
    ? clampInt(
        raw.usAccountUsd,
        RISK_PROFILE_BOUNDS.usAccountUsd.min,
        RISK_PROFILE_BOUNDS.usAccountUsd.max,
      )
    : base.usAccountUsd;

  const hkAccountHkd = isFiniteNumber(raw.hkAccountHkd)
    ? clampInt(
        raw.hkAccountHkd,
        RISK_PROFILE_BOUNDS.hkAccountHkd.min,
        RISK_PROFILE_BOUNDS.hkAccountHkd.max,
      )
    : base.hkAccountHkd;

  const defaultRiskPct = isFiniteNumber(raw.defaultRiskPct)
    ? clampRiskPct(raw.defaultRiskPct)
    : base.defaultRiskPct;

  const maxSingleNameCapPct = isFiniteNumber(raw.maxSingleNameCapPct)
    ? clampInt(
        raw.maxSingleNameCapPct,
        RISK_PROFILE_BOUNDS.maxSingleNameCapPct.min,
        RISK_PROFILE_BOUNDS.maxSingleNameCapPct.max,
      )
    : base.maxSingleNameCapPct;

  const preferredBroker = isPreferredBroker(raw.preferredBroker)
    ? raw.preferredBroker
    : base.preferredBroker;

  const customized =
    typeof raw.customized === "boolean" ? raw.customized : defaultCustomized;

  const candidate: PersonalRiskProfile = Object.freeze({
    usAccountUsd,
    hkAccountHkd,
    defaultRiskPct,
    maxSingleNameCapPct,
    preferredBroker,
    customized,
  });

  if (profilesEqual(candidate, DEFAULT_RISK_PROFILE)) {
    return DEFAULT_RISK_PROFILE;
  }
  return candidate;
}

function parseRiskProfile(raw: string): PersonalRiskProfile {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return DEFAULT_RISK_PROFILE;
    }
    return normalizeRiskProfile(
      parsed as Partial<PersonalRiskProfile>,
      DEFAULT_RISK_PROFILE,
      true,
    );
  } catch {
    return DEFAULT_RISK_PROFILE;
  }
}

/**
 * Reads the persisted Personal Risk Profile with stable memoized object identity
 * so React's `useSyncExternalStore` never observes spurious snapshot churn.
 */
export function readPersonalRiskProfile(): PersonalRiskProfile {
  if (typeof window === "undefined") return DEFAULT_RISK_PROFILE;
  try {
    const raw = window.localStorage.getItem(RISK_PROFILE_STORAGE_KEY);
    if (raw === cachedRaw) return cachedProfile;
    cachedRaw = raw;
    const next = raw ? parseRiskProfile(raw) : DEFAULT_RISK_PROFILE;
    if (!profilesEqual(next, cachedProfile)) {
      cachedProfile = next;
    }
    return cachedProfile;
  } catch {
    return memoryFallbackProfile;
  }
}

/**
 * Merges and clamps a partial Personal Risk Profile patch, persists it to
 * `localStorage`, marks `customized: true` (unless explicitly overridden),
 * and notifies all subscribers in the current tab.
 */
export function savePersonalRiskProfile(
  patch: Partial<PersonalRiskProfile>,
): PersonalRiskProfile {
  const current = readPersonalRiskProfile();
  const next = normalizeRiskProfile(patch, current, true);
  memoryFallbackProfile = next;

  if (typeof window === "undefined") {
    return next;
  }

  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(RISK_PROFILE_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedProfile = next;
  } catch {
    /* ignore storage quota / private browsing errors; keep memory fallback */
    cachedProfile = next;
  }

  try {
    window.dispatchEvent(new Event(RISK_PROFILE_CHANGE_EVENT));
  } catch {
    /* ignore dispatch failures in restricted environments */
  }

  return next;
}

/**
 * Resets the Personal Risk Profile back to `DEFAULT_RISK_PROFILE` (`customized: false`),
 * clears `localStorage`, and notifies all subscribers.
 */
export function resetPersonalRiskProfile(): PersonalRiskProfile {
  memoryFallbackProfile = DEFAULT_RISK_PROFILE;

  if (typeof window === "undefined") {
    return DEFAULT_RISK_PROFILE;
  }

  try {
    window.localStorage.removeItem(RISK_PROFILE_STORAGE_KEY);
  } catch {
    /* ignore storage errors in restricted environments */
  }
  cachedRaw = null;
  cachedProfile = DEFAULT_RISK_PROFILE;

  try {
    window.dispatchEvent(new Event(RISK_PROFILE_CHANGE_EVENT));
  } catch {
    /* ignore dispatch failures */
  }

  return DEFAULT_RISK_PROFILE;
}

function subscribePersonalRiskProfile(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === RISK_PROFILE_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(RISK_PROFILE_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(RISK_PROFILE_CHANGE_EVENT, handleCustom);
  };
}

function getServerPersonalRiskProfileSnapshot(): PersonalRiskProfile {
  return DEFAULT_RISK_PROFILE;
}

/**
 * SSR-safe, cross-tab reactive hook for the user's Personal Risk & Broker Profile.
 */
export function usePersonalRiskProfile(): PersonalRiskProfile {
  return useSyncExternalStore(
    subscribePersonalRiskProfile,
    readPersonalRiskProfile,
    getServerPersonalRiskProfileSnapshot,
  );
}
