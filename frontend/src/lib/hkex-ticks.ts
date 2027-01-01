/**
 * Official HKEX Rule 501 (Part A Spread Table) minimum price tick-size engine.
 *
 * Ensures Hong Kong equity limit, stop, and target prices copied into Futu,
 * Moomoo, IBKR, or local HK brokers sit strictly on valid SEHK price spreads
 * and never suffer "Invalid HKEX Price Tick" order rejections.
 */

export interface HkexSpreadBand {
  readonly minPrice: number;
  readonly maxPrice: number;
  readonly tickSize: number;
}

export type HkexTickRoundMode = "nearest" | "down" | "up";

/**
 * Official HKEX Securities Market Part A Spread Table (Rule 501).
 *
 * Bands cover HK$0.01 through HK$9,995.00. At exact band boundaries (e.g.
 * HK$20.00, HK$100.00, HK$200.00, HK$500.00), the upper band's tick applies
 * (`[minPrice, maxPrice)` for bands 1..10, and `>= 5000` for band 11).
 */
export const HKEX_SPREAD_BANDS: readonly HkexSpreadBand[] = [
  { minPrice: 0.01, maxPrice: 0.25, tickSize: 0.001 },
  { minPrice: 0.25, maxPrice: 0.5, tickSize: 0.005 },
  { minPrice: 0.5, maxPrice: 10, tickSize: 0.01 },
  { minPrice: 10, maxPrice: 20, tickSize: 0.02 },
  { minPrice: 20, maxPrice: 100, tickSize: 0.05 },
  { minPrice: 100, maxPrice: 200, tickSize: 0.1 },
  { minPrice: 200, maxPrice: 500, tickSize: 0.2 },
  { minPrice: 500, maxPrice: 1000, tickSize: 0.5 },
  { minPrice: 1000, maxPrice: 2000, tickSize: 1 },
  { minPrice: 2000, maxPrice: 5000, tickSize: 2 },
  { minPrice: 5000, maxPrice: 9995, tickSize: 5 },
] as const;

const TICK_SCALE = 1000;
const FLOAT_SNAP_EPSILON = 1e-6;
const FALLBACK_TICK_SIZE = 0.01;

/**
 * Returns the official HKEX Part A Spread Table minimum tick size for `price`
 * (`0.001` through `5.00`). Returns `0.01` fallback for invalid or non-positive
 * inputs.
 */
export function getHkexTickSize(price: number): number {
  if (!Number.isFinite(price) || price <= 0) return FALLBACK_TICK_SIZE;
  if (price < 0.25) return 0.001;
  if (price < 0.5) return 0.005;
  if (price < 10) return 0.01;
  if (price < 20) return 0.02;
  if (price < 100) return 0.05;
  if (price < 200) return 0.1;
  if (price < 500) return 0.2;
  if (price < 1000) return 0.5;
  if (price < 2000) return 1;
  if (price < 5000) return 2;
  return 5;
}

/**
 * Snaps `price` onto an exact valid HKEX Rule 501 spread tick using scaled
 * integer arithmetic (`scale = 1000`) to eliminate IEEE-754 float drift.
 *
 * Returns `0` for invalid or non-positive prices.
 */
export function roundToHkexTick(
  price: number,
  mode: HkexTickRoundMode = "nearest",
): number {
  if (!Number.isFinite(price) || price <= 0) return 0;

  const tick = getHkexTickSize(price);
  const tickScaled = Math.round(tick * TICK_SCALE);
  const rawScaled = price * TICK_SCALE;
  const nearestInt = Math.round(rawScaled);
  const priceScaled =
    Math.abs(rawScaled - nearestInt) < FLOAT_SNAP_EPSILON
      ? nearestInt
      : rawScaled;

  let steps: number;
  if (mode === "down") {
    steps = Math.floor(priceScaled / tickScaled);
  } else if (mode === "up") {
    steps = Math.ceil(priceScaled / tickScaled);
  } else {
    steps = Math.round(priceScaled / tickScaled);
  }

  const safeSteps = Math.max(1, steps);
  return (safeSteps * tickScaled) / TICK_SCALE;
}

/**
 * Checks whether `price` sits exactly on a valid HKEX Rule 501 spread tick
 * without IEEE-754 modulo drift.
 */
export function isValidHkexTick(price: number): boolean {
  if (!Number.isFinite(price) || price <= 0) return false;

  const tick = getHkexTickSize(price);
  const tickScaled = Math.round(tick * TICK_SCALE);
  const rawScaled = price * TICK_SCALE;
  const nearestInt = Math.round(rawScaled);

  if (Math.abs(rawScaled - nearestInt) > FLOAT_SNAP_EPSILON) {
    return false;
  }

  return nearestInt % tickScaled === 0;
}

/**
 * Formats an HKEX tick size cleanly as HKD currency (`HK$0.20`, `HK$0.05`,
 * `HK$0.005`, `HK$1.00`).
 */
export function formatHkexTickSize(tick: number): string {
  if (!Number.isFinite(tick) || tick <= 0) return "HK$0.01";
  const scaled = Math.round(tick * TICK_SCALE);
  const decimals = scaled % 10 !== 0 ? 3 : 2;
  return `HK$${tick.toFixed(decimals)}`;
}
