/**
 * Instant optimistic event bridge between run-launching API calls and
 * RunProgressDock so the floating progress widget appears on frame 1 (0ms)
 * instead of waiting for the dock's idle polling interval.
 */

export const RUN_STARTED_EVENT = "marketpulse:run-started";
export const RUN_FAILED_EVENT = "marketpulse:run-failed";

export interface RunProgressStartDetail {
  token: string;
  tickers: string[];
  analystCount: number;
  startedAt: number;
}

export interface RunProgressFailedDetail {
  token: string;
}

let seq = 0;

function normalizeTickers(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item || "").trim().toUpperCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Notify RunProgressDock immediately that one or more tickers were launched.
 * Returns a launch token that can be passed to `emitRunProgressFailed` if the
 * initiating HTTP request rejects before reaching the backend queue.
 */
export function emitRunProgressStart(params: {
  tickers: string[];
  analystCount?: number;
}): string {
  seq += 1;
  const token = `launch-${Date.now()}-${seq}`;
  if (typeof window === "undefined") return token;

  const tickers = normalizeTickers(params.tickers);
  if (tickers.length === 0) return token;

  const rawCount = params.analystCount;
  const safeCount =
    typeof rawCount === "number" && Number.isFinite(rawCount)
      ? Math.max(1, Math.round(rawCount))
      : 4;

  const detail: RunProgressStartDetail = {
    token,
    tickers,
    analystCount: safeCount,
    startedAt: Date.now(),
  };
  window.dispatchEvent(new CustomEvent<RunProgressStartDetail>(RUN_STARTED_EVENT, { detail }));
  return token;
}

/** Clear an optimistic launch if its POST request fails synchronously/fast. */
export function emitRunProgressFailed(token: string): void {
  if (typeof window === "undefined" || typeof token !== "string" || !token.trim()) return;
  const detail: RunProgressFailedDetail = { token };
  window.dispatchEvent(new CustomEvent<RunProgressFailedDetail>(RUN_FAILED_EVENT, { detail }));
}
