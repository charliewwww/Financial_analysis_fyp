export const PLANNER_INCLUDE_FEES_STORAGE_KEY =
  "marketpulse-planner-include-fees-v1";

export type BrokerFeeProfileId = "futu" | "ibkr" | "hsbc" | "zero";

export interface TradeFeeEstimateInput {
  market: "HKEX" | "US";
  notional: number;
  shares: number;
  broker: BrokerFeeProfileId;
  sideCount?: 1 | 2;
}

export interface TradeFeeEstimate {
  market: "HKEX" | "US";
  broker: BrokerFeeProfileId;
  sideCount: 1 | 2;
  stampDutyOneWay: number;
  leviesOneWay: number;
  brokerFeeOneWay: number;
  oneWayCost: number;
  roundTripCost: number;
  totalCost: number;
  oneWayPct: number;
  roundTripPct: number;
}

export interface FeeAdjustedPlanInput {
  entryPrice: number;
  stopPrice: number;
  targetPrice?: number | null;
  shares: number;
  direction: "LONG" | "SHORT";
  roundTripCost: number;
}

export interface FeeAdjustedPlanMetrics {
  costPerShare: number;
  trueBreakEvenPrice: number;
  grossRisk: number;
  netMaxLoss: number;
  grossReward: number | null;
  netProfitAtTarget: number | null;
  netRr: number | null;
  feeDragPctOfRisk: number;
}

const BROKER_LABELS: Readonly<Record<BrokerFeeProfileId, string>> = {
  futu: "Futu / Moomoo",
  ibkr: "IBKR",
  hsbc: "HK Bank",
  zero: "$0 Comm",
};

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Maps a user's saved `preferredBroker` string (from `risk-profile-store`)
 * case-insensitively to a broker fee schedule profile.
 */
export function resolveBrokerFeeProfile(
  preferredBroker?: string | null,
): BrokerFeeProfileId {
  if (!preferredBroker || typeof preferredBroker !== "string") {
    return "futu";
  }
  const normalized = preferredBroker.trim().toLowerCase();
  if (!normalized) return "futu";

  if (normalized.includes("futu") || normalized.includes("moomoo")) {
    return "futu";
  }
  if (normalized.includes("ibkr") || normalized.includes("interactive")) {
    return "ibkr";
  }
  if (
    normalized.includes("hsbc") ||
    normalized.includes("bank") ||
    normalized.includes("hang seng") ||
    normalized.includes("bochk")
  ) {
    return "hsbc";
  }
  if (
    normalized.includes("zero") ||
    normalized.includes("robinhood") ||
    normalized.includes("webull") ||
    normalized.includes("charles") ||
    normalized.includes("schwab") ||
    normalized.includes("fidelity")
  ) {
    return "zero";
  }

  return "futu";
}

export function getBrokerFeeProfileLabel(id: BrokerFeeProfileId): string {
  return BROKER_LABELS[id];
}

/**
 * Estimates Hong Kong (HKEX) statutory stamp duty, SFC/AFRC/HKEX/CCASS levies,
 * and US / HK broker commissions for 1-way or round-trip execution.
 */
export function computeTradeFeeEstimate({
  market,
  notional,
  shares,
  broker,
  sideCount = 2,
}: TradeFeeEstimateInput): TradeFeeEstimate {
  const effectiveSides: 1 | 2 = sideCount === 1 ? 1 : 2;

  if (
    !Number.isFinite(notional) ||
    notional <= 0 ||
    !Number.isFinite(shares) ||
    shares <= 0
  ) {
    return {
      market,
      broker,
      sideCount: effectiveSides,
      stampDutyOneWay: 0,
      leviesOneWay: 0,
      brokerFeeOneWay: 0,
      oneWayCost: 0,
      roundTripCost: 0,
      totalCost: 0,
      oneWayPct: 0,
      roundTripPct: 0,
    };
  }

  let stampDutyOneWay = 0;
  let leviesOneWay = 0;
  let brokerFeeOneWay = 0;

  if (market === "HKEX") {
    // HKEX statutory stamp duty: 0.10% per side, rounded up to nearest HK$1 (min HK$1)
    stampDutyOneWay = Math.max(
      1,
      Math.ceil(Number((notional * 0.001).toFixed(6))),
    );
    // SFC 0.0027% + AFRC 0.00015% + HKEX 0.00565% = 0.0085% + CCASS 0.002% (min HK$2, max HK$100)
    leviesOneWay = round2(
      notional * 0.000085 + Math.max(2, Math.min(100, notional * 0.00002)),
    );

    if (broker === "futu") {
      brokerFeeOneWay = 15;
    } else if (broker === "ibkr") {
      brokerFeeOneWay = round2(Math.max(18, notional * 0.0008));
    } else if (broker === "hsbc") {
      brokerFeeOneWay = round2(Math.max(100, notional * 0.0025));
    } else {
      brokerFeeOneWay = 0;
    }
  } else {
    stampDutyOneWay = 0;
    leviesOneWay =
      broker === "zero" ? 0 : round2(Math.max(0, shares * 0.000166));

    if (broker === "futu") {
      brokerFeeOneWay = round2(
        Math.min(notional * 0.005, Math.max(1.99, shares * 0.0099)),
      );
    } else if (broker === "ibkr") {
      brokerFeeOneWay = round2(
        Math.min(notional * 0.01, Math.max(1.0, shares * 0.005)),
      );
    } else if (broker === "hsbc") {
      brokerFeeOneWay = round2(Math.max(18.0, notional * 0.0025));
    } else {
      brokerFeeOneWay = 0;
    }
  }

  const oneWayCost = round2(stampDutyOneWay + leviesOneWay + brokerFeeOneWay);
  const roundTripCost = round2(oneWayCost * 2);
  const totalCost = round2(oneWayCost * effectiveSides);
  const oneWayPct = notional > 0 ? round2((oneWayCost / notional) * 100) : 0;
  const roundTripPct =
    notional > 0 ? round2((roundTripCost / notional) * 100) : 0;

  return {
    market,
    broker,
    sideCount: effectiveSides,
    stampDutyOneWay,
    leviesOneWay,
    brokerFeeOneWay,
    oneWayCost,
    roundTripCost,
    totalCost,
    oneWayPct,
    roundTripPct,
  };
}

/**
 * Adjusts planned trade break-even price, max loss, target profit, and net R:R
 * for estimated round-trip execution fees.
 */
export function computeFeeAdjustedPlan({
  entryPrice,
  stopPrice,
  targetPrice,
  shares,
  direction,
  roundTripCost,
}: FeeAdjustedPlanInput): FeeAdjustedPlanMetrics {
  const safeEntry = Number.isFinite(entryPrice) && entryPrice > 0 ? entryPrice : 0;
  const safeStop = Number.isFinite(stopPrice) && stopPrice > 0 ? stopPrice : 0;
  const safeShares = Number.isFinite(shares) && shares > 0 ? shares : 0;
  const safeCost =
    Number.isFinite(roundTripCost) && roundTripCost > 0 ? roundTripCost : 0;

  if (safeEntry <= 0 || safeShares <= 0) {
    return {
      costPerShare: 0,
      trueBreakEvenPrice: round2(safeEntry),
      grossRisk: 0,
      netMaxLoss: 0,
      grossReward: null,
      netProfitAtTarget: null,
      netRr: null,
      feeDragPctOfRisk: 0,
    };
  }

  const costPerShare = safeCost / safeShares;
  const trueBreakEvenPrice =
    direction === "SHORT"
      ? round2(Math.max(0, safeEntry - costPerShare))
      : round2(safeEntry + costPerShare);

  const grossRisk =
    safeStop > 0 ? round2(Math.abs(safeEntry - safeStop) * safeShares) : 0;
  const netMaxLoss = round2(grossRisk + safeCost);

  const hasTarget =
    targetPrice != null && Number.isFinite(targetPrice) && targetPrice > 0;
  const grossReward = hasTarget
    ? round2(
        (direction === "SHORT"
          ? safeEntry - (targetPrice as number)
          : (targetPrice as number) - safeEntry) * safeShares,
      )
    : null;
  const netProfitAtTarget =
    grossReward != null ? round2(grossReward - safeCost) : null;
  const netRr =
    netProfitAtTarget != null && netMaxLoss > 0
      ? round2(Math.max(0, netProfitAtTarget / netMaxLoss))
      : null;
  const feeDragPctOfRisk =
    grossRisk > 0 ? round2((safeCost / grossRisk) * 100) : 0;

  return {
    costPerShare,
    trueBreakEvenPrice,
    grossRisk,
    netMaxLoss,
    grossReward,
    netProfitAtTarget,
    netRr,
    feeDragPctOfRisk,
  };
}
