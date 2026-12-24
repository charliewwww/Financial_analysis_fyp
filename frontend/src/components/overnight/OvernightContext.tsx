"use client";

/**
 * OvernightContext — a browser-driven "run all night" controller.
 *
 * Two modes:
 *   • "loop"  — cycle through the chosen tickers on repeat until the user
 *               presses Stop. Ideal for leaving a watchlist analysing overnight.
 *   • "once"  — run the chosen ticker(s) a single time, then stop.
 *
 * The loop lives entirely in the browser so the user's own API key (sent per
 * request from localStorage) is never held server-side. Each ticker is launched
 * via the normal board fanout endpoint and we wait for those runs to finish
 * before moving to the next, so we never stampede the LLM provider.
 *
 * State + config are persisted to localStorage so a page reload resumes an
 * in-flight overnight session.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { fetchRun, triggerBoardRun } from "@/lib/api";

export type OvernightMode = "loop" | "once";

export interface OvernightConfig {
  mode: OvernightMode;
  tickers: string[];
  agentIds?: number[];
  model?: string;
  /** Pause between cycles in loop mode (ms). */
  cycleDelayMs: number;
  /** Shown in the dock instead of the default overnight heading. */
  label?: string;
}

export interface OvernightStatus {
  running: boolean;
  mode: OvernightMode | null;
  label: string | null;
  tickers: string[];
  currentTicker: string | null;
  currentIndex: number;
  cycle: number;
  completedRuns: number;
  failedRuns: number;
  startedAt: number | null;
  lastError: string | null;
}

interface OvernightContextValue {
  status: OvernightStatus;
  start: (config: OvernightConfig) => void;
  stop: () => void;
}

const STORAGE_KEY = "marketpulse-overnight";
const DEFAULT_CYCLE_DELAY_MS = 30_000;
// Don't wait on a single ticker's runs forever — move on after this long.
const PER_TICKER_TIMEOUT_MS = 15 * 60_000;
const POLL_INTERVAL_MS = 4_000;

const IDLE_STATUS: OvernightStatus = {
  running: false,
  mode: null,
  label: null,
  tickers: [],
  currentTicker: null,
  currentIndex: 0,
  cycle: 0,
  completedRuns: 0,
  failedRuns: 0,
  startedAt: null,
  lastError: null,
};

const OvernightContext = createContext<OvernightContextValue | null>(null);

/**
 * Normalizes raw overnight tickers: trims whitespace, uppercases, drops blank
 * entries, and deduplicates while preserving first-seen order.
 */
export function normalizeOvernightTickers(raw: readonly string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const ticker = item.trim().toUpperCase();
    if (!ticker || seen.has(ticker)) continue;
    seen.add(ticker);
    normalized.push(ticker);
  }
  return normalized;
}

/**
 * Returns true when a pipeline run status is terminal ("completed" or "failed",
 * case-insensitive and trimmed).
 */
export function isTerminalRunStatus(status: string): boolean {
  const normalized = status.trim().toLowerCase();
  return normalized === "completed" || normalized === "failed";
}

function normalizeCycleDelayMs(delayMs: unknown): number {
  return typeof delayMs === "number" && Number.isFinite(delayMs) && delayMs >= 0
    ? delayMs
    : DEFAULT_CYCLE_DELAY_MS;
}

export function OvernightProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<OvernightStatus>(IDLE_STATUS);

  // Refs let the long-lived async loop read the latest control flags without
  // being recreated (which would restart the loop) on every render.
  const mountedRef = useRef(true);
  const stopRef = useRef(false);
  const loopActiveRef = useRef(false);
  const hasResumedRef = useRef(false);
  const completedRef = useRef(0);
  const failedRef = useRef(0);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepResolveRef = useRef<(() => void) | null>(null);

  const cancelPendingSleep = useCallback(() => {
    if (sleepTimerRef.current !== null) {
      clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
    if (sleepResolveRef.current) {
      const resolve = sleepResolveRef.current;
      sleepResolveRef.current = null;
      resolve();
    }
  }, []);

  const interruptibleSleep = useCallback(
    (ms: number): Promise<void> => {
      if (stopRef.current || !mountedRef.current || ms <= 0) {
        return Promise.resolve();
      }
      cancelPendingSleep();
      return new Promise((resolve) => {
        sleepResolveRef.current = resolve;
        sleepTimerRef.current = setTimeout(() => {
          sleepTimerRef.current = null;
          sleepResolveRef.current = null;
          resolve();
        }, ms);
      });
    },
    [cancelPendingSleep]
  );

  const persist = useCallback((next: OvernightStatus, config: OvernightConfig | null) => {
    try {
      if (next.running && config) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ config, startedAt: next.startedAt })
        );
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      /* ignore storage failures */
    }
  }, []);

  /** Poll the given run ids until all are terminal, stopped, or timed out. */
  const waitForRuns = useCallback(
    async (runIds: string[]) => {
      if (!runIds.length) return;
      const deadline = Date.now() + PER_TICKER_TIMEOUT_MS;
      const pending = new Set(runIds);
      while (pending.size && !stopRef.current && mountedRef.current && Date.now() < deadline) {
        await interruptibleSleep(POLL_INTERVAL_MS);
        if (stopRef.current || !mountedRef.current) return;
        for (const runId of [...pending]) {
          if (stopRef.current || !mountedRef.current) return;
          try {
            const run = await fetchRun(runId);
            if (stopRef.current || !mountedRef.current) return;
            if (isTerminalRunStatus(run.status)) {
              pending.delete(runId);
              if (run.status.trim().toLowerCase() === "completed") {
                completedRef.current += 1;
              } else {
                failedRef.current += 1;
              }
              setStatus((prev) => ({
                ...prev,
                completedRuns: completedRef.current,
                failedRuns: failedRef.current,
              }));
            }
          } catch {
            // Transient fetch error — keep polling until the deadline.
          }
        }
      }
    },
    [interruptibleSleep]
  );

  const runLoop = useCallback(
    async (config: OvernightConfig) => {
      if (loopActiveRef.current) return;
      loopActiveRef.current = true;
      stopRef.current = false;

      let cycle = 0;
      try {
        while (!stopRef.current && mountedRef.current) {
          cycle += 1;
          for (let i = 0; i < config.tickers.length; i += 1) {
            if (stopRef.current || !mountedRef.current) break;
            const ticker = config.tickers[i];
            setStatus((prev) => ({
              ...prev,
              cycle,
              currentIndex: i,
              currentTicker: ticker,
            }));
            try {
              const resp = await triggerBoardRun({
                ticker,
                agent_ids: config.agentIds?.length ? config.agentIds : undefined,
                model: config.model || undefined,
              });
              if (stopRef.current || !mountedRef.current) break;
              void queryClient.invalidateQueries({ queryKey: ["runs"] });
              await waitForRuns(resp.runs.map((run) => run.run_id));
              if (stopRef.current || !mountedRef.current) break;
              void queryClient.invalidateQueries({ queryKey: ["runs"] });
              void queryClient.invalidateQueries({ queryKey: ["signals"] });
            } catch (err) {
              if (stopRef.current || !mountedRef.current) break;
              setStatus((prev) => ({
                ...prev,
                lastError:
                  err instanceof Error ? err.message : `Failed to launch ${ticker}.`,
              }));
            }
          }

          if (config.mode === "once" || stopRef.current || !mountedRef.current) break;

          // Brief pause between cycles, interruptible by Stop or unmount.
          const wakeAt = Date.now() + config.cycleDelayMs;
          while (Date.now() < wakeAt && !stopRef.current && mountedRef.current) {
            await interruptibleSleep(Math.min(1000, wakeAt - Date.now()));
          }
        }
      } finally {
        loopActiveRef.current = false;
        if (mountedRef.current) {
          persist(IDLE_STATUS, null);
          setStatus((prev) => ({ ...prev, running: false, currentTicker: null }));
        }
      }
    },
    [interruptibleSleep, persist, queryClient, waitForRuns]
  );

  const start = useCallback(
    (config: OvernightConfig) => {
      const tickers = normalizeOvernightTickers(config.tickers);
      if (!tickers.length || loopActiveRef.current) return;
      const cycleDelayMs = normalizeCycleDelayMs(config.cycleDelayMs);
      completedRef.current = 0;
      failedRef.current = 0;
      const startedAt = Date.now();
      const next: OvernightStatus = {
        running: true,
        mode: config.mode,
        label: config.label ?? null,
        tickers,
        currentTicker: null,
        currentIndex: 0,
        cycle: 0,
        completedRuns: 0,
        failedRuns: 0,
        startedAt,
        lastError: null,
      };
      setStatus(next);
      const normalized: OvernightConfig = {
        ...config,
        tickers,
        cycleDelayMs,
      };
      persist(next, normalized);
      void runLoop(normalized);
    },
    [persist, runLoop]
  );

  const stop = useCallback(() => {
    stopRef.current = true;
    cancelPendingSleep();
    persist(IDLE_STATUS, null);
    setStatus((prev) => ({ ...prev, running: false, currentTicker: null }));
  }, [cancelPendingSleep, persist]);

  // Clean unmount cancellation: halt any active polling loop immediately
  // without calling setState on an unmounted component.
  useEffect(() => {
    mountedRef.current = true;
    stopRef.current = false;
    return () => {
      mountedRef.current = false;
      stopRef.current = true;
      cancelPendingSleep();
    };
  }, [cancelPendingSleep]);

  // Resume an in-flight overnight session after a reload without calling
  // setState synchronously inside the effect body.
  useEffect(() => {
    if (hasResumedRef.current) return;
    let cancelled = false;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      return;
    }
    if (!raw) return;

    let parsed: { config?: Partial<OvernightConfig>; startedAt?: unknown } | null = null;
    try {
      parsed = JSON.parse(raw) as {
        config?: Partial<OvernightConfig>;
        startedAt?: unknown;
      } | null;
    } catch {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore storage removal failures */
      }
      return;
    }

    const config = parsed?.config;
    const tickers = Array.isArray(config?.tickers)
      ? normalizeOvernightTickers(config.tickers)
      : [];
    if (!config || !tickers.length) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore storage removal failures */
      }
      return;
    }

    const mode: OvernightMode = config.mode === "loop" ? "loop" : "once";
    const normalizedConfig: OvernightConfig = {
      ...config,
      mode,
      tickers,
      cycleDelayMs: normalizeCycleDelayMs(config.cycleDelayMs),
    };
    const startedAt =
      typeof parsed?.startedAt === "number" && Number.isFinite(parsed.startedAt)
        ? parsed.startedAt
        : Date.now();

    queueMicrotask(() => {
      if (cancelled || !mountedRef.current || loopActiveRef.current) return;
      hasResumedRef.current = true;
      completedRef.current = 0;
      failedRef.current = 0;
      const resumedStatus: OvernightStatus = {
        running: true,
        mode: normalizedConfig.mode,
        label: normalizedConfig.label ?? null,
        tickers: normalizedConfig.tickers,
        currentTicker: null,
        currentIndex: 0,
        cycle: 0,
        completedRuns: 0,
        failedRuns: 0,
        startedAt,
        lastError: null,
      };
      setStatus(resumedStatus);
      persist(resumedStatus, normalizedConfig);
      void runLoop(normalizedConfig);
    });

    return () => {
      cancelled = true;
    };
  }, [persist, runLoop]);

  const value = useMemo<OvernightContextValue>(
    () => ({ status, start, stop }),
    [status, start, stop]
  );

  return <OvernightContext.Provider value={value}>{children}</OvernightContext.Provider>;
}

export function useOvernight(): OvernightContextValue {
  const ctx = useContext(OvernightContext);
  if (!ctx) {
    throw new Error("useOvernight must be used within an OvernightProvider");
  }
  return ctx;
}

export const OVERNIGHT_DEFAULT_CYCLE_DELAY_MS = DEFAULT_CYCLE_DELAY_MS;
