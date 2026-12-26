/**
 * Unit tests for `src/lib/price-levels.ts` (`extractPriceLevels`,
 * `hasRenderablePriceLevels`): snapshot extraction, HKEX currency detection,
 * legacy field aliases, multi-ticker row selection, numerical-claim fallbacks,
 * market-cap/revenue suffix exclusion, inline citation stripping, directional
 * invalidation validation, SMA-aware support/resistance fallbacks, and
 * renderability guards.
 */

import { describe, expect, it } from "vitest";
import {
  extractPriceLevels,
  hasRenderablePriceLevels,
  type ExtractedPriceLevels,
} from "@/lib/price-levels";
import type { SignalCard } from "@/types/api";

type LegacyAliasCard = SignalCard & {
  prices_snapshot?: Array<Record<string, unknown>>;
  technicals_snapshot?: Array<Record<string, unknown>>;
};

function makeCard(overrides: Partial<LegacyAliasCard> = {}): LegacyAliasCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: null,
    key_catalyst: null,
    key_risk: null,
    confidence: 0.82,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASS",
    supply_chain_impact: null,
    sources: null,
    numerical_claims: null,
    sector_context: null,
    created_at: "2026-04-01T00:00:00Z",
    status: "completed",
    ...overrides,
  };
}

// ── 1. Null/empty card defaults & direct snapshot extraction ─────────────────

describe("extractPriceLevels — defaults & snapshot extraction", () => {
  it("returns safe USD empty defaults for null and undefined cards", () => {
    const empty: ExtractedPriceLevels = {
      currency: "USD",
      spotPrice: null,
      sma20: null,
      sma50: null,
      supportPrice: null,
      resistancePrice: null,
      invalidationPrice: null,
      week52Low: null,
      week52High: null,
    };

    expect(extractPriceLevels(null)).toEqual(empty);
    expect(extractPriceLevels(undefined)).toEqual(empty);
    expect(extractPriceLevels(makeCard())).toEqual(empty);
  });

  it("extracts full US price_snapshot and technical_snapshot fields including formatted numeric strings", () => {
    const card = makeCard({
      ticker: "NVDA",
      price_snapshot: [{ ticker: "NVDA", price: "$1,196.40", currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: "1,192.10",
          sma_50: 1186.34,
          support_level: "1,150.00",
          resistance_level: 1245.5,
          "52w_low": 756.0,
          "52w_high": 1299.9,
        },
      ],
    });

    expect(extractPriceLevels(card)).toEqual({
      currency: "USD",
      spotPrice: 1196.4,
      sma20: 1192.1,
      sma50: 1186.34,
      supportPrice: 1150,
      resistancePrice: 1245.5,
      invalidationPrice: null,
      week52Low: 756,
      week52High: 1299.9,
    });
  });

  it("detects HKD currency via priceRow.currency === 'HKD', techRow.currency, and .HK ticker suffix", () => {
    const byPriceCurrency = extractPriceLevels(
      makeCard({
        ticker: "TENCENT",
        price_snapshot: [{ ticker: "TENCENT", price: 388.4, currency: "hkd" }],
        technical_snapshot: [
          {
            ticker: "TENCENT",
            sma_20: 376.5,
            support_level: 368.0,
            resistance_level: 439.4,
          },
        ],
      }),
    );
    expect(byPriceCurrency.currency).toBe("HKD");
    expect(byPriceCurrency.spotPrice).toBe(388.4);
    expect(byPriceCurrency.supportPrice).toBe(368);

    const bySuffix = extractPriceLevels(
      makeCard({
        ticker: " 0700.hk ",
        price_snapshot: [{ ticker: "0700.HK", price: "HK$341.00" }],
      }),
    );
    expect(bySuffix.currency).toBe("HKD");
    expect(bySuffix.spotPrice).toBe(341);

    const byTechCurrency = extractPriceLevels(
      makeCard({
        ticker: "AIA",
        technical_snapshot: [
          { ticker: "AIA", current_price: 58.2, currency: "HKD", sma_20: 56.1 },
        ],
      }),
    );
    expect(byTechCurrency.currency).toBe("HKD");
    expect(byTechCurrency.spotPrice).toBe(58.2);
    expect(byTechCurrency.sma20).toBe(56.1);
  });

  it("supports legacy snapshot and field aliases (prices_snapshot, technicals_snapshot, current_price, sma20/50, support/resistance, week_52_low/high)", () => {
    const card = makeCard({
      ticker: "AVGO",
      prices_snapshot: [
        {
          symbol: "AVGO",
          current_price: 174.25,
          week_52_low: 118.4,
          week_52_high: 186.9,
        },
      ],
      technicals_snapshot: [
        {
          symbol: "AVGO",
          sma20: 170.5,
          sma50: 162.8,
          support: 160.0,
          resistance: 185.0,
        },
      ],
    });

    expect(extractPriceLevels(card)).toEqual({
      currency: "USD",
      spotPrice: 174.25,
      sma20: 170.5,
      sma50: 162.8,
      supportPrice: 160,
      resistancePrice: 185,
      invalidationPrice: null,
      week52Low: 118.4,
      week52High: 186.9,
    });
  });

  it("prefers technical_snapshot 52w_low/52w_high over price_snapshot week_52_low/week_52_high and ignores non-positive values", () => {
    const card = makeCard({
      ticker: "MSFT",
      price_snapshot: [
        {
          ticker: "MSFT",
          price: 0,
          current_price: 420.5,
          week_52_low: 350,
          week_52_high: 460,
        },
      ],
      technical_snapshot: [
        {
          ticker: "MSFT",
          sma_20: -10,
          sma20: Number.NaN,
          "52w_low": 366.5,
          "52w_high": 468.35,
        },
      ],
    });

    const levels = extractPriceLevels(card);
    expect(levels.spotPrice).toBe(420.5);
    expect(levels.sma20).toBeNull();
    expect(levels.week52Low).toBe(366.5);
    expect(levels.week52High).toBe(468.35);
  });
});

// ── 2. Multi-ticker snapshot row matching ────────────────────────────────────

describe("extractPriceLevels — multi-ticker snapshot row selection", () => {
  it("matches the card ticker case-insensitively inside a multi-row snapshot array", () => {
    const card = makeCard({
      ticker: "nvda",
      price_snapshot: [
        { ticker: "AMD", price: 142.0 },
        { symbol: "NVDA", price: 196.4 },
        { ticker: "MSFT", price: 420.0 },
      ],
      technical_snapshot: [
        { ticker: "AMD", sma_20: 138.0, sma_50: 135.0 },
        { ticker: "NvDa", sma_20: 192.1, sma_50: 186.34 },
      ],
    });

    const levels = extractPriceLevels(card);
    expect(levels.spotPrice).toBe(196.4);
    expect(levels.sma20).toBe(192.1);
    expect(levels.sma50).toBe(186.34);
  });

  it("returns null levels instead of grabbing an unrelated ticker when no row matches", () => {
    const multiUnmatched = extractPriceLevels(
      makeCard({
        ticker: "NVDA",
        price_snapshot: [
          { ticker: "AMD", price: 142.0 },
          { ticker: "MSFT", price: 420.0 },
        ],
        technical_snapshot: [{ ticker: "AMD", sma_20: 138.0 }],
      }),
    );
    expect(multiUnmatched.spotPrice).toBeNull();
    expect(multiUnmatched.sma20).toBeNull();

    // Even a single row must be rejected when tagged with a different ticker.
    const singleWrongTicker = extractPriceLevels(
      makeCard({
        ticker: "NVDA",
        price_snapshot: [{ ticker: "TSM", price: 188.0 }],
      }),
    );
    expect(singleWrongTicker.spotPrice).toBeNull();
  });

  it("accepts a single anonymous untagged snapshot row while rejecting multiple untagged rows", () => {
    const singleAnonymous = extractPriceLevels(
      makeCard({
        ticker: "NVDA",
        price_snapshot: [{ price: 196.4 }],
        technical_snapshot: [{ sma_20: 192.1, sma_50: 186.34 }],
      }),
    );
    expect(singleAnonymous.spotPrice).toBe(196.4);
    expect(singleAnonymous.sma20).toBe(192.1);
    expect(singleAnonymous.sma50).toBe(186.34);

    const multiAnonymous = extractPriceLevels(
      makeCard({
        ticker: "NVDA",
        price_snapshot: [{ price: 196.4 }, { price: 420.0 }],
      }),
    );
    expect(multiAnonymous.spotPrice).toBeNull();
  });
});

// ── 3. Numerical claims fallback & market-cap/revenue filtering ──────────────

describe("extractPriceLevels — numerical claims, SMA phrasings, and market-cap exclusion", () => {
  it("prioritizes numerical_claims naming the card ticker with boundary-safe matching", () => {
    const card = makeCard({
      ticker: "MU",
      numerical_claims: [
        {
          claim: "Multi-year peer AMD current price is $145.00 with 20-day SMA at $140.00",
          verified: true,
          source: "peer",
        },
        {
          claim: "MU spot price is $98.50 while MU 20-day SMA is $94.20 and SMA-50 at $89.75",
          verified: true,
          source: "market",
        },
      ],
    });

    const levels = extractPriceLevels(card);
    expect(levels.spotPrice).toBe(98.5);
    expect(levels.sma20).toBe(94.2);
    expect(levels.sma50).toBe(89.75);
  });

  it("ignores market-cap and revenue scale figures ($2.4 trillion, $3.2T, $450B, $50B, $120M, HK$3.5T) without regex backtracking", () => {
    const card = makeCard({
      ticker: "0700.HK",
      signal: "BULLISH",
      numerical_claims: [
        {
          claim:
            "Market cap is HK$3.5T ($450B) with $2.4 trillion addressable cloud spend, $120M buyback tranche, and $50B annual revenue.",
          verified: true,
          source: "filing",
        },
        {
          claim: "0700.HK current price $450B is invalid; current price is HK$388.40",
          verified: true,
          source: "market",
        },
        {
          claim: "20-day SMA at $3.2T is noise; 50-day SMA at $120M is noise.",
          verified: true,
          source: "noise",
        },
      ],
      key_risk:
        "HK$3.5T valuation multiple ($450B cap, $120M daily flow) compresses if shares close below HK$368.00",
    });

    const levels = extractPriceLevels(card);
    expect(levels.currency).toBe("HKD");
    expect(levels.spotPrice).toBe(388.4);
    expect(levels.sma20).toBeNull();
    expect(levels.sma50).toBeNull();
    expect(levels.invalidationPrice).toBe(368);
    expect(levels.supportPrice).toBe(368);
  });

  it("parses both before-label and after-label SMA-20 and SMA-50 phrasings across US and HKD text", () => {
    const beforeLabels = extractPriceLevels(
      makeCard({
        ticker: "NVDA",
        price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
        numerical_claims: [
          {
            claim: "NVDA sits above its $192.10 20-day SMA and $186.34 50-day SMA.",
            verified: true,
            source: "technicals",
          },
        ],
      }),
    );
    expect(beforeLabels.sma20).toBe(192.1);
    expect(beforeLabels.sma50).toBe(186.34);

    const afterLabels = extractPriceLevels(
      makeCard({
        ticker: "0700.HK",
        price_snapshot: [{ ticker: "0700.HK", price: 388.4 }],
        numerical_claims: [
          {
            claim:
              "0700.HK 20-day moving average (HK$376.20) and 50 day SMA at HK$362.80 hold firm.",
            verified: true,
            source: "technicals",
          },
        ],
      }),
    );
    expect(afterLabels.sma20).toBe(376.2);
    expect(afterLabels.sma50).toBe(362.8);
  });

  it("ignores non-20/50 SMA periods (120-day, 250-day, SMA-200) and rejects SMA outliers >50% away from spot", () => {
    const card = makeCard({
      ticker: "NVDA",
      price_snapshot: [{ ticker: "NVDA", price: 200.0 }],
      numerical_claims: [
        {
          claim: "120-day SMA at $185.00, 250-day SMA at $170.00, and SMA-200 at $165.00.",
          verified: true,
          source: "technicals",
        },
        {
          claim: "Stale pre-split 20-day SMA at $80.00 and 50-day SMA at $350.00.",
          verified: true,
          source: "stale",
        },
      ],
    });

    const levels = extractPriceLevels(card);
    expect(levels.sma20).toBeNull();
    expect(levels.sma50).toBeNull();
  });

  it("falls back to analysis_text for sma20 and key_risk for sma50 when claims omit them", () => {
    const card = makeCard({
      ticker: "TSM",
      price_snapshot: [{ ticker: "TSM", price: 190.0 }],
      analysis_text: "Momentum stays constructive above the 20d MA at $184.50.",
      key_risk: "Break below 50-day moving average near $175.20 weakens trend.",
    });

    const levels = extractPriceLevels(card);
    expect(levels.sma20).toBe(184.5);
    expect(levels.sma50).toBe(175.2);
  });
});

// ── 4. Inline citation stripping ─────────────────────────────────────────────

describe("extractPriceLevels — inline citation stripping", () => {
  it("strips [SOURCE: ...] and numeric [1]/[2] citations before parsing spot, SMA, invalidation, support, and resistance", () => {
    const card = makeCard({
      ticker: "NVDA",
      signal: "BULLISH",
      numerical_claims: [
        {
          claim: "NVDA current price [SOURCE: Yahoo Finance $3.2T] is $196.40 [1]",
          verified: true,
          source: "market",
        },
        {
          claim: "20-day SMA [1] at $192.10 [SOURCE: Technicals] and SMA-50 [2] at $186.34",
          verified: true,
          source: "technicals",
        },
      ],
      key_risk:
        "Thesis fails on a close below [SOURCE: SEC 10-Q ($150.00 prior year)] $180.00 [1][2]",
      horizons: {
        short: {
          stance: "BUY",
          invalidated_if: "Resistance near $212.50 [SOURCE: Chart Desk] caps rallies [2]",
        },
      },
    });

    const levels = extractPriceLevels(card);
    expect(levels.spotPrice).toBe(196.4);
    expect(levels.sma20).toBe(192.1);
    expect(levels.sma50).toBe(186.34);
    expect(levels.invalidationPrice).toBe(180);
    expect(levels.supportPrice).toBe(180);
    expect(levels.resistancePrice).toBe(212.5);
  });
});

// ── 5. Directional invalidationPrice extraction ──────────────────────────────

describe("extractPriceLevels — directional invalidationPrice extraction", () => {
  it("extracts BULLISH invalidation strictly below spot and falls back to horizons.short.invalidated_if", () => {
    const fromRisk = extractPriceLevels(
      makeCard({
        ticker: "NVDA",
        signal: "BULLISH",
        price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
        key_risk: "Thesis invalidated on a close below $182.50.",
      }),
    );
    expect(fromRisk.invalidationPrice).toBe(182.5);

    const fromHorizon = extractPriceLevels(
      makeCard({
        ticker: "NVDA",
        signal: "BULLISH",
        price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
        key_risk: "Macro valuation compression risk without explicit trigger.",
        horizons: {
          short: {
            stance: "BUY",
            invalidated_if: "Losing support near $179.00 breaks the setup.",
          },
        },
      }),
    );
    expect(fromHorizon.invalidationPrice).toBe(179);
  });

  it("extracts BEARISH invalidation strictly above spot (including comma-formatted prices)", () => {
    const card = makeCard({
      ticker: "ASML",
      signal: "BEARISH",
      price_snapshot: [{ ticker: "ASML", price: 1180.0 }],
      key_risk: "Short thesis invalidated if bulls reclaim above $1,260.00.",
    });

    const levels = extractPriceLevels(card);
    expect(levels.invalidationPrice).toBe(1260);
    expect(levels.resistancePrice).toBe(1260);
  });

  it("accepts either direction for NEUTRAL cards when a single trigger is within ±35% of spot", () => {
    const neutralBelow = extractPriceLevels(
      makeCard({
        ticker: "MSFT",
        signal: "NEUTRAL",
        price_snapshot: [{ ticker: "MSFT", price: 400.0 }],
        key_risk: "Turns bearish on a breakdown below $375.00.",
      }),
    );
    expect(neutralBelow.invalidationPrice).toBe(375);

    const neutralAbove = extractPriceLevels(
      makeCard({
        ticker: "MSFT",
        signal: "NEUTRAL",
        price_snapshot: [{ ticker: "MSFT", price: 400.0 }],
        key_risk: "Turns bullish on a breakout above $430.00.",
      }),
    );
    expect(neutralAbove.invalidationPrice).toBe(430);
  });

  it("rejects opposite-direction triggers and wrong-side-of-spot prices", () => {
    // BULLISH with upside trigger -> rejected
    expect(
      extractPriceLevels(
        makeCard({
          ticker: "NVDA",
          signal: "BULLISH",
          price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
          key_risk: "Breakout above $210.00 triggers chasing risk.",
        }),
      ).invalidationPrice,
    ).toBeNull();

    // BEARISH with downside trigger -> rejected
    expect(
      extractPriceLevels(
        makeCard({
          ticker: "NVDA",
          signal: "BEARISH",
          price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
          key_risk: "Drop below $180.00 accelerates selling.",
        }),
      ).invalidationPrice,
    ).toBeNull();

    // BULLISH with "below" phrasing pointing ABOVE spot -> rejected
    expect(
      extractPriceLevels(
        makeCard({
          ticker: "NVDA",
          signal: "BULLISH",
          price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
          key_risk: "Remains below $205.00 overhead supply.",
        }),
      ).invalidationPrice,
    ).toBeNull();

    // BEARISH with "above" phrasing pointing BELOW spot -> rejected
    expect(
      extractPriceLevels(
        makeCard({
          ticker: "NVDA",
          signal: "BEARISH",
          price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
          key_risk: "Holding above $185.00 keeps bears cautious.",
        }),
      ).invalidationPrice,
    ).toBeNull();
  });

  it("rejects dual-sided price ranges, contradictory directions, and >35% outliers while allowing exact ±35% boundary", () => {
    // Dual-sided range (two distinct prices)
    expect(
      extractPriceLevels(
        makeCard({
          ticker: "NVDA",
          signal: "NEUTRAL",
          price_snapshot: [{ ticker: "NVDA", price: 200.0 }],
          key_risk: "Range-bound; invalidated below $180.00 or above $220.00.",
        }),
      ).invalidationPrice,
    ).toBeNull();

    // Contradictory directions around the same price
    expect(
      extractPriceLevels(
        makeCard({
          ticker: "NVDA",
          signal: "NEUTRAL",
          price_snapshot: [{ ticker: "NVDA", price: 200.0 }],
          key_risk: "Watch closes below $180.00 versus reclaim above $180.00.",
        }),
      ).invalidationPrice,
    ).toBeNull();

    // >35% away from spot (200 -> 129 is 35.5% away)
    expect(
      extractPriceLevels(
        makeCard({
          ticker: "NVDA",
          signal: "BULLISH",
          price_snapshot: [{ ticker: "NVDA", price: 200.0 }],
          key_risk: "Thesis invalidated below $129.00.",
        }),
      ).invalidationPrice,
    ).toBeNull();

    // Exact 35% boundary (200 -> 130 is 35.0% away) is accepted
    expect(
      extractPriceLevels(
        makeCard({
          ticker: "NVDA",
          signal: "BULLISH",
          price_snapshot: [{ ticker: "NVDA", price: 200.0 }],
          key_risk: "Thesis invalidated below $130.00.",
        }),
      ).invalidationPrice,
    ).toBe(130);
  });
});

// ── 6. Support & resistance text fallback ────────────────────────────────────

describe("extractPriceLevels — supportPrice & resistancePrice text fallback", () => {
  it("skips SMA phrases ('below 50-day SMA $186') and picks the next genuine non-SMA support/resistance level", () => {
    const card = makeCard({
      ticker: "NVDA",
      signal: "NEUTRAL",
      price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
      key_risk:
        "Break below 50-day SMA $186.00 opens a test of $175.50 support, while a rally above 20-day SMA $201.00 faces $214.00 resistance.",
    });

    const levels = extractPriceLevels(card);
    expect(levels.sma50).toBe(186);
    expect(levels.supportPrice).toBe(175.5);
    expect(levels.resistancePrice).toBe(214);
  });

  it("leaves supportPrice null when the only downside phrasing is an SMA reference", () => {
    const card = makeCard({
      ticker: "NVDA",
      signal: "BULLISH",
      price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
      key_risk: "Close below 50-day SMA $186.00 invalidates near-term momentum.",
    });

    const levels = extractPriceLevels(card);
    expect(levels.sma50).toBe(186);
    expect(levels.invalidationPrice).toBe(186);
    expect(levels.supportPrice).toBeNull();
  });

  it("ignores scaled revenue/capex figures in support/resistance prose (e.g., 'below $350B' near a $40 stock)", () => {
    const card = makeCard({
      ticker: "INTC",
      signal: "BULLISH",
      price_snapshot: [{ ticker: "INTC", price: 40.0 }],
      key_risk:
        "Industry capex below $350B or foundry backlog above $450B; chart support at $36.50 and resistance near $44.80.",
    });

    const levels = extractPriceLevels(card);
    expect(levels.supportPrice).toBe(36.5);
    expect(levels.resistancePrice).toBe(44.8);
  });

  it("keeps explicit technical_snapshot support/resistance over text fallback", () => {
    const card = makeCard({
      ticker: "NVDA",
      signal: "BULLISH",
      price_snapshot: [{ ticker: "NVDA", price: 196.4 }],
      technical_snapshot: [
        { ticker: "NVDA", support_level: 184.0, resistance_level: 210.0 },
      ],
      key_risk: "Support at $175.00 and resistance at $220.00.",
    });

    const levels = extractPriceLevels(card);
    expect(levels.supportPrice).toBe(184);
    expect(levels.resistancePrice).toBe(210);
  });
});

// ── 7. hasRenderablePriceLevels ──────────────────────────────────────────────

describe("hasRenderablePriceLevels", () => {
  const baseEmpty: ExtractedPriceLevels = {
    currency: "USD",
    spotPrice: 196.4,
    sma20: null,
    sma50: null,
    supportPrice: null,
    resistancePrice: null,
    invalidationPrice: null,
    week52Low: null,
    week52High: null,
  };

  it("returns false for null/undefined levels or missing/zero/negative/NaN/Infinity spotPrice", () => {
    expect(hasRenderablePriceLevels(null)).toBe(false);
    expect(hasRenderablePriceLevels(undefined)).toBe(false);

    const invalidSpots: Array<number | null> = [
      null,
      0,
      -12.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];
    for (const spotPrice of invalidSpots) {
      expect(
        hasRenderablePriceLevels({
          ...baseEmpty,
          spotPrice,
          sma20: 190,
          supportPrice: 180,
        }),
      ).toBe(false);
    }
  });

  it("returns false when spotPrice is valid but all reference levels are null or non-positive/non-finite", () => {
    expect(hasRenderablePriceLevels(baseEmpty)).toBe(false);
    expect(
      hasRenderablePriceLevels({
        ...baseEmpty,
        sma20: 0,
        sma50: -5,
        supportPrice: Number.NaN,
        resistancePrice: Number.POSITIVE_INFINITY,
        invalidationPrice: 0,
      }),
    ).toBe(false);
  });

  it("returns true when spotPrice is valid and any single reference level (SMA, invalidation, support, or resistance) is positive", () => {
    expect(hasRenderablePriceLevels({ ...baseEmpty, sma20: 192.1 })).toBe(true);
    expect(hasRenderablePriceLevels({ ...baseEmpty, sma50: 186.34 })).toBe(true);
    expect(
      hasRenderablePriceLevels({ ...baseEmpty, invalidationPrice: 180.0 }),
    ).toBe(true);
    expect(
      hasRenderablePriceLevels({ ...baseEmpty, supportPrice: 182.0 }),
    ).toBe(true);
    expect(
      hasRenderablePriceLevels({ ...baseEmpty, resistancePrice: 212.0 }),
    ).toBe(true);
  });

  it("validates 52-week range strictly (true only when both bounds are positive finite and week52High > week52Low)", () => {
    expect(
      hasRenderablePriceLevels({
        ...baseEmpty,
        week52Low: 115.0,
        week52High: 212.5,
      }),
    ).toBe(true);

    // Equal bounds
    expect(
      hasRenderablePriceLevels({
        ...baseEmpty,
        week52Low: 200.0,
        week52High: 200.0,
      }),
    ).toBe(false);

    // Inverted bounds (week52High < week52Low)
    expect(
      hasRenderablePriceLevels({
        ...baseEmpty,
        week52Low: 220.0,
        week52High: 180.0,
      }),
    ).toBe(false);

    // Single-sided or non-positive bounds
    expect(
      hasRenderablePriceLevels({
        ...baseEmpty,
        week52Low: 115.0,
        week52High: null,
      }),
    ).toBe(false);
    expect(
      hasRenderablePriceLevels({
        ...baseEmpty,
        week52Low: 0,
        week52High: 212.5,
      }),
    ).toBe(false);
  });
});
