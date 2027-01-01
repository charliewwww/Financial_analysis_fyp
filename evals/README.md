# MarketPulse Institutional Backtest & Evaluation Guide

This directory houses MarketPulse's point-in-time (PIT) historical backtesting harness, multi-horizon statistical grading engine, cross-wave meta-analysis reports, and tamper-evident Track 2 prospective weekly walk-forward ledger.

All historical backtests and prospective runs are evaluated under a **zero-spin, zero-lookahead, intent-to-treat** standard: every attempted cell is accounted for (zero silent error censoring), all transaction frictions are charged explicitly, and historical findings are checked against anonymized blinding controls and strictly unseen tickers.

---

## 1. Architecture & Anti-Leakage Guarantees

| Control Layer | Implementation | Guarantee |
|---|---|---|
| **Execution Timing (`next_open`)** | `data_sources/price_horizon.py:close_at_horizon(..., execution="next_open")` | Enters at `T+1` session Open and exits at `T+6` Open (`5d`) or `T+21` Open (`20d`). Eliminates same-close lookahead bias. |
| **Benchmarks (`SPY` & `2800.HK -> ^HSI`)** | `backend/app/services/horizon.py` + `data_sources/price_horizon.py` | US equities benchmarked vs `SPY`; HKEX `.HK` equities benchmarked vs Tracker Fund `2800.HK` (total-return proxy) with automatic `^HSI` fallback. |
| **Explicit Round-Trip Frictions** | `horizon.round_trip_cost_bps(horizon.market_of(ticker))` | **`15 bps`** US (spread + slippage/commission) and **`40 bps`** HKEX (20 bps statutory stamp duty + levies + spread). Reports always show `0x` gross, `1x` standard (`15/40 bps`), and `2x` stressed (`30/80 bps`). |
| **US PIT Fundamentals (SEC XBRL)** | `data_sources/pit_fundamentals.py` | Filters SEC EDGAR `companyfacts` strictly by `filed <= cutoff` (never `period_end`), computes split-consistent TTM EPS & PIT P/E across forward splits (e.g., 10:1 NVDA split), and defaults to **`include_filing_excerpts=False`** (Structured-Only v2) after the Wave 5C controlled causal ablation proved raw `8-K`/`10-Q` management prose causally degrades `20d` returns. |
| **HKEX Statutory Publication Lags** | `data_sources/pit_fundamentals.py` | Enforces conservative **`90d` annual / `60d` interim** publication lags after fiscal period end, blocks `yfinance.Ticker.info` completely (tripwire-tested), and isolates `HKEX_REPORTED` financial statement currency from `HKD` spot prices. |
| **PIT Cross-Asset Macro & News** | `data_sources/pit_macro.py`, `evals/point_in_time.py` | Hard-asserts `max(bar_date) <= cutoff` on `^VIX`, `^TNX`, `DX-Y.NYB`, `SPY`, `^HSI`, `2800.HK`, and sector ETFs; news strictly filtered `published <= cutoff`; `use_lessons=False` across all backtests and prospective snapshots. |
| **Contamination Blinding (`--anonymize`)** | `evals/run_backtest.py:anonymize_pit_snapshot` | Deterministic scrubbing of ticker, company name, dates, currencies, benchmark names, news identifiers, and SEC filing excerpts + deterministic price rescaling (`ASSET_01`, `BENCH_01`, `SECTOR_ETF`) to audit LLM parametric memorization via paired McNemar & bootstrap tests. |
| **Tamper-Evident Prospective Ledger** | `evals/prospective_ledger.py` | Append-only SHA-256 hash-chained `ledger.jsonl` and `settlements.jsonl` cryptographically bound to immutable `snapshots/week_<YYYY-MM-DD>_inputs.json` (`inputs_sha256` & `snapshot_sha256`), anti-backdating UTC checks, strict unfinished-horizon pending guard, and multi-policy support (`baseline`, `quorum`, `alpha_risk_overlay`). |
| **Statistical Inference, Platt Calibration & Live API** | `evals/backtest_stats.py`, `backend/app/services/horizon.py`, `backend/app/services/probability_calibration.py`, `backend/app/services/backtest_proof.py` | Date-clustered (`L=1`) and moving-block (`L=2`) bootstrap (`B=10,000`, `seed=42`), exact Wilson 95% CIs, paired McNemar tests, effective sample size (`effective_n`), Spearman Rank IC, Brier / Brier Skill Score, 1-parameter Platt temperature scaling (`EMPIRICAL_HELIUM_20D_TEMPERATURE = 8.0` fitted strictly on U1+U2), Leave-One-Ticker-Out (LOTO) breadth checks, regime stratification (`US` vs `HKEX`, 3-tier `VIX < 15 / 15-20 / >= 20`, calendar years `2022–2026`), and live cached `GET /api/v1/performance/backtest-proof` proof endpoint. |

### Alpha-Desk + Risk-Overlay Verdict Architecture (Wave 4+)

`backend/app/services/chief_strategist.py` separates directional alpha generation from capital-preservation risk governance via `AlphaRiskOverlayPolicy` (`alpha_risk_overlay_verdict`, `alpha_risk_overlay_horizon_verdict`, and live telemetry helper `evaluate_live_alpha_risk_overlay`):

1. **Alpha Panel** (`Supply Chain`, `Value`, `Momentum`): requires `>= 2` agreeing directional specialists, `0` opposing alpha votes, `>= 66%` weighted directional share, and `>= 3.0/5` bounded mean conviction.
2. **Risk Overlay** (never flips trade direction — only abstains to `NO_EDGE` with `probability_up=None` and `expected_move_pct=None`):
   - **High-VIX Gate:** when `VIX >= 20`, requires unanimous `>= 3` agreeing alpha specialists with `0` opposing.
   - **CRO Risk Officer Veto:** blocks non-unanimous `BUY` calls when `Risk Analyst` is `BEARISH` with `conviction >= 4`, or blocks any directional trade when `veto_directional=True`.
   - **Cost-Hurdle Gate:** requires `|expected_move_pct| >= 2.5x` market round-trip cost (`0.375%` US / `1.00%` HKEX).

---

## 2. Complete 8-Wave Full-Market-Cycle Empirical Scorecard (`gemini-helium-medium`, `50` Disjoint Stocks, 5 Years `2022–2026`, `1,312` Total Evaluations, `execution=next_open`, `15/40 bps`)

All historical backtests below use deterministic `temperature=0.0`, `use_lessons=False`, and `B=10,000` (`B=5,000` on Wave 0) date-clustered (`L=1`) / moving-block (`L=2`) bootstrap (`seed=42`). Across Waves 0–8 we evaluated **5 completely disjoint 10-ticker universes (`50` liquid US & HKEX stocks, `0` ticker overlap across all 5 universes)** spanning **5 full calendar years (`2022–2026`) — covering the `2022` Global Bear-Market Crash (`SPY -17.8%`, `HSI -40.5%`, `90% VIX >= 20`), `2023` SVB/Rate-Shock Bear (`HSI -23.7%`), `2024` AI Bull, `2025` Tariff Volatility, and `2026` Rotation** — plus controlled ablations and Track 2 live sealing (`112 + 80 + 132 + 132 + 180 + 160 + 60 + 160 + 140 + 140 + 16 = 1,312` real evaluations).

| Wave / Track | Scope & Sample (`N`) | Horizon | Primary Arm / Policy | Active Cov | Dir. Hit Rate | Net Excess (1x / 2x) | Rank IC | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Reference Report |
|---|---|---|---:|---:|---|---|---|---|---|---|
| **Wave 0** (Price-Only Baseline, 2026) | 8 tickers, 10 cutoffs (`80 U + 32 B = 112`) | `5d` | Full-Desk Baseline (`v1` val) | 96.2% | 40.3% (31/77) | -1.62% / n/a | -0.0973 | -3.76% (-1.08) | -14.03% (-2.57) | [real_backtest_helium_report.md](real_backtest_helium_report.md) |
| **Waves 2–3** (`U1`: 10 Orig Stocks, `2024–2026`) | 10 tickers, 30 cutoffs (`280 U + 96 B 5d / 64 B 20d`) | `20d` | Baseline / Quorum / Overlay *(in-sample)* | 83.6% / 41.4% / 34.6% | 50.8% / 48.3% / 51.5% | +0.15% / -0.21% / +0.39% | +0.026 / -0.027 / +0.006 | +9.58% / +11.60% / +13.36% (+0.75) | -5.75% / -1.06% / +5.25% (+0.29) | [backtest_campaign_report.md](backtest_campaign_report.md) |
| **Wave 3** (Chief-Strategist LLM Ablation, `2025–2026`) | 10 tickers, 20 cutoffs (`180` matched) | `20d` | Chief-LLM vs Rule-Based | 75.0% | 50.4% (68/135) | +0.26% / -0.02% | +0.0298 | +7.45% (+0.66) | +0.63% (+0.08) | [wave3_chief_llm_ablation_report.md](wave3_chief_llm_ablation_report.md) |
| **Wave 4–5B** (`U2` Track 1F Raw, `0/10` Overlap, v3val) | 10 new tickers, 12 cutoffs (`120 U + 40 B = 160`) | `20d` | Quorum / **Alpha-Risk-Overlay** *(Excerpts ON)* | 51.7% / 37.5% | 54.8% / 51.1% | -0.38% / -0.18% | +0.139 / **+0.255** | +5.66% (+0.48) / +2.12% (+0.22) | +3.87% (+0.34) / +1.94% (+0.21) | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Wave 5C** (Controlled Paired SEC Excerpts Causal Ablation) | 5 US tickers, 12 cutoffs (`60` OFF vs `60` ON pairs) | `20d` | **Excerpts OFF vs ON** (Quorum) | 50.0% vs 63.3% | **56.7% vs 44.7%** | **+0.82% vs -0.99%** (`ITT Δ -1.04%`) | **+0.241 vs +0.093** | **+10.83% (+0.61)** vs -1.14% | **+9.82% (+0.54)** vs -4.21% (`Overlay Δ -0.86%`) | [wave5_sec_excerpts_causal_ablation_report.md](wave5_sec_excerpts_causal_ablation_report.md) |
| **Wave 6 Track 1G** (**Pre-Reg**, `U3`, `2024–2026`, ZERO Tuning) | 10 unseen tickers, 12 cutoffs (`120 U + 40 B = 160`) | `20d` | **Quorum / Alpha-Risk-Overlay *(strict OOS)*** | 38.3% / 36.7% | **65.2% / 61.4%** | **+1.44% / +1.61%** (`LOTO +0.96% / +0.95%`) | +0.068 / **+0.074** | **+14.52% (+1.78)** / +11.72% (+1.36) | **+14.98% (+1.48)** / +10.63% (+0.99) | [wave6_track1g_final_exam_report.md](wave6_track1g_final_exam_report.md) |
| **Wave 7 Track 1H** (**Pre-Reg 2023 Bear**, `U4`, `0/30` Overlap) | 10 unseen tickers, 10 cutoffs (`100 U + 40 B = 140`, HSI `-23.7%`) | `20d` | **Alpha-Risk-Overlay *(ONLY +L/S!)*** / Quorum / Single | 23.0% / 30.0% / 50.0% | 47.8% / 46.7% / 48.0% | -0.60% / -1.59% / -1.61% | -0.236 / -0.058 / -0.065 | **+0.50% (+0.20)** / -0.24% / -0.95% | **+0.51% (+0.18)** / -3.81% / -5.02% | [wave7_track1h_2023_stress_report.md](wave7_track1h_2023_stress_report.md) |
| **Wave 8 Track 1I** (**Pre-Reg 2022 Crash**, `U5`, `0/40` Overlap) | 10 all-new tickers, 10 cutoffs (`100 U + 40 B = 140`, `90% VIX>=20`, `SPY -17.8%`, `HSI -40.5%`) | `5d` | **Alpha-Risk-Overlay** / Baseline / Always-Bull | 7.0% / 72.0% / 100.0% | 57.1% / 55.6% / 46.0% | -0.14% / -0.54% / -0.30% | +0.234 / +0.033 / n/a | -0.36% / -1.45% / -7.19% | **+0.52% (+0.42)** / +0.59% / -7.19% | [wave8_track1i_2022_crash_report.md](wave8_track1i_2022_crash_report.md) |
| **Wave 8 Track 1I** (**Pre-Reg 2022 Crash**, `U5`, `0/40` Overlap) | 10 all-new tickers, 10 cutoffs (`100 U`, `Single-LLM -5.15%`) | `20d` | **Alpha-Risk-Overlay *(Best Sh +0.79!)*** / **Quorum *(LOTO PASS!)*** | 15.0% / 37.0% | 46.7% / **54.0%** | **+0.61%** / **+1.13%** (`2x +0.41% / +0.91%`) | +0.000 / -0.024 | +1.11% (+0.48) / **+2.87% (+1.12)** | **+3.57% (+0.79, DD 2.98%)** / **+3.73% (+0.49)** | [wave8_track1i_2022_crash_report.md](wave8_track1i_2022_crash_report.md) |
| **Pure Pre-Registered Full-Cycle** (`1G+1H+1I = 320`, ALL 5 Years) | 30 unseen tickers (`160 US + 160 HK`), 32 cutoffs (`2022–2026`) | `20d` | **Alpha-Risk-Overlay / Quorum** *(BOTH PASS 1x & 2x LOTO!)* | 25.6% / 35.3% | **54.9% / 56.6%** | **+0.81% (+0.56% 2x)** / +0.53% (`LOTO +0.37% / +0.32%`) | +0.002 / +0.023 | +13.53% (+0.93) / **+17.53% (+1.15)** | **+15.17% (+0.80, DD 4.28%)** / +14.72% (+0.56) | [grand_50_ticker_5year_master_report.md](grand_50_ticker_5year_master_report.md) |
| **Combined Structured-Only v2** (`40` Unseen Stocks, `N=440`, `2022–2026`) | 40 unseen tickers (`220 US + 220 HK`), 44 cutoffs | `20d` | **Quorum / Alpha-Risk-Overlay** *(BOTH PASS 1x & 2x LOTO!)* | 38.0% / 28.0% | **58.7% / 55.3%** | **+0.59% / +0.57%** (`2x +0.35% / +0.32%`) | **+0.078** / +0.062 | **+31.17% (+1.39)** / +16.41% (+0.83) | **+27.28% (+0.86)** / +17.91% (+0.78, DD 4.28%) | [grand_50_ticker_5year_master_report.md](grand_50_ticker_5year_master_report.md) |
| **Grand 50-Ticker 5-Year Canonical Pool** (`280+120+120+100+100 = 720`, `2022–2026`) | 50 disjoint tickers (`360 US + 360 HK`), 71 cutoffs | `5d` | **Alpha-Risk-Overlay** | 4.7% | 50.0% (17/34) | -0.02% / -0.27% | +0.1143 | -0.24% (-0.09) | +0.30% (+0.07) | [grand_50_ticker_5year_master_report.md](grand_50_ticker_5year_master_report.md) |
| **Grand 50-Ticker 5-Year Canonical Pool** (`280+120+120+100+100 = 720`, `2022–2026`) | 50 disjoint tickers (`360 US + 360 HK`), 71 cutoffs | `20d` | **Alpha-Risk-Overlay *(SOLE 50-Stock LOTO PASS!)*** | 31.1% | **52.7% (118/224)** | **+0.43% / +0.18%** (`LOTO +0.12%`) | **+0.0468** | **+31.80% (+0.99)** | **+23.43% (+0.67)** | [grand_50_ticker_5year_master_report.md](grand_50_ticker_5year_master_report.md) |
| **Grand 50-Ticker Baselines** (`N=720`, 71 cutoffs) | Full-Desk Baseline / Quorum / Single-LLM | `20d` | Baseline / Quorum / Single-LLM *(all 3 FAIL LOTO)* | 69.9% / 40.4% / 60.3% | 51.1% / 52.9% / 51.1% | -0.14% / +0.04% / -0.04% | +0.021 / +0.015 / +0.019 | +32.93% (+0.74) / +40.67% (+1.15) / +42.21% (+0.99) | -1.67% / +19.07% / +2.64% | [grand_50_ticker_5year_master_report.md](grand_50_ticker_5year_master_report.md) |
| **Grand 50-Ticker Market Benchmarks** (`N=720`, 71 cutoffs) | Equal-Weight B&H / Always-Bull / Prior-1W | `20d` | Passive & Momentum Baselines | 100.0% | n/a / 53.6% / 51.4% | 0.00% / +0.08% / +0.06% | n/a / n/a / +0.0410 | +68.18% (+0.83) / +71.26% (+0.74) / +68.10% (+1.01) | n/a / +71.26% (+0.74) / +34.82% (+0.54) | [grand_50_ticker_5year_master_report.md](grand_50_ticker_5year_master_report.md) |
| **Track 2 Prospective Live Ledger** (Week 1 Sealed) | 8 tickers, `as_of=2026-12-31` (`16` preds: 8 desk + 8 single) | `5d` & `20d` | Live Sealed (`next_open`, `head=52d4a4b7156e...`) | — | **Pending** (`0/16` settled) | Pending maturity | Pending | Pending | Pending | [prospective_ledger/PROSPECTIVE_REPORT.md](prospective_ledger/PROSPECTIVE_REPORT.md) |

### Key Architecture, Calibration & Full-Cycle Findings Across 5 Disjoint Universes (`U1 -> U2 -> U3 -> U4 2023 -> U5 2022`)

- **Full-Cycle Regime Resilience (`2022–2026`, `Alpha-Risk-Overlay 20d`):** Positive Long/Short return in **4 of 5 calendar years** — **`2022` Global Crash `+3.57%` (`+0.79` Sh, DD `2.98%`, vs `Single-LLM -5.15%`)**, **`2023` Bear/Rate-Shock `+0.51%` (`+0.18` Sh — ONLY positive L/S arm!)**, **`2024` Bull `+12.99%` (`+1.57` Sh)**, **`2025` Tariff Vol `+11.55%` (`+2.10` Sh)**, `2026` Rotation `-5.94%`. Across all **`216` High-VIX (`>= 20`) crisis cells** over 5 years, `Alpha-Risk-Overlay` is the **ONLY positive arm (`+0.12%` L/S, `+0.57%` NetEx1x, `91.2%` crisis abstention)** vs `Single-LLM -12.58%`, `Baseline -12.24%`, and `Quorum -6.59%`.
- **50-Stock LOTO Dominance & `+20.79%` L/S Edge Over Monolithic `Single-LLM`:** Across all 50 stocks (`N=720`, `20d`), `Alpha-Risk-Overlay` is the **SOLE arm surviving Grand 50-Stock LOTO (`drop-NVDA -> +0.12%` 1x)** and outperforms `Single-LLM` by **`+20.79%` L/S (`+23.43%` Sh `+0.67` vs `+2.64%` Sh `+0.10`)**.
- **2022 Value Specialist Hero:** Wave 4A's `Value Analyst` guardrail selectively shorted overvalued 2022 crash names without indiscriminate bull-market shorting, making `Value Analyst` the **#1 standalone specialist in BOTH 2022 (`57.1%`, `+2.71%` NetEx1x, `+8.78%` L/S Sh `+1.97`) AND 2023 (`55.0%`, `+1.63%` L/S)**!
- **Wave 7–8 Platt Temperature Scaling (`EMPIRICAL_HELIUM_20D_TEMPERATURE = 8.0` Fitted Strictly on U1+U2):** Validated **4/4 arms improved on EVERY `20d` calibration metric in BOTH 2023 Bear AND 2022 Crash** — cutting `Alpha-Risk-Overlay` `20d` ECE by **90% in 2023** (`0.3464 -> 0.0359`, BSS `-0.1097 -> -0.0103`) and **82% in 2022** (`0.2690 -> 0.0497`, BSS `-0.1282 -> -0.0129`).
- **Grand 50-Stock Blinding (`256` 5d / `224` 20d Pairs) Separates `Alpha-Risk-Overlay` From `Calibrated Quorum`:** Across `224` matched `20d` pairs over 5 years, **`Alpha-Risk-Overlay` shows ZERO memorization bias (`50.0%` U vs `52.3%` B, `Δ=-2.3%`, `McN=0/1 p=1.0000`, `NO_MEMORIZATION_ADVANTAGE_DETECTED`)**, whereas `Calibrated Quorum` crossed into **`SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK`** (`45.6%` U vs `39.1%` B, `McN=12/3, exact p=0.0352`) — confirming **`Alpha-Risk-Overlay`** as the mandatory institutional default.
- **Wave 8A Live Backtest Proof API:** `GET /api/v1/performance/backtest-proof` (`backend/app/services/backtest_proof.py`) automatically discovers `grand_50_ticker_5year_master_results.json` and serves a compact (~1.4 KB), strictly finite (`allow_nan=False`), zero-path-leak proof summary paired with real-time SHA-256 Track 2 prospective ledger verification.

---

## 3. Radical Scientific Honesty Box

> [!IMPORTANT]
> **What the 50-Stock, 5-Year Full-Cycle (`2022–2026`), 1,312-Evaluation Campaign Actually Proves — And What It Does NOT Prove:**
>
> 1. **5-Trading-Day (`5d`) Horizon Is Conclusively Noise:** Across `720` unblinded cells (`50` stocks, `2022–2026`), every active LLM arm loses money after frictions on `5d` (`Baseline -26.63%` L/S, `Single-LLM -21.32%` L/S, `Quorum -6.56%` L/S). `Alpha-Risk-Overlay` protects capital (`+0.30%` L/S, `-0.02%` NetEx1x) solely by abstaining on **`95.3%`** of `5d` setups (`93.0%` in 2022, `98.0%` in 2023). **Do not trade 5d directional signals.**
> 2. **20-Trading-Day (`20d`) `Alpha-Risk-Overlay` Is the SOLE Arm Surviving Grand 50-Stock LOTO, Both Global Bear Markets (`2022` & `2023`), High-VIX Crises (`n=216`), AND 224-Pair Contamination Blinding:** Across all 50 disjoint stocks & 5 years (`N=720`, `71` cutoffs), `Alpha-Risk-Overlay` ranks **#1 among all LLM arms** on `20d` Net Excess (**`+0.43%` 1x / `+0.18%` 2x**), Spearman Rank IC (**`+0.0468`**), and L/S return (**`+23.43%`**, Sharpe `+0.67` vs `Single-LLM +2.64%`), beats Benchmark B&H & Always-Bullish on L/O Sharpe (**`+0.99`** vs `+0.83` / `+0.74`), is positive in **4 of 5 calendar years** (`2022 +3.57%`, `2023 +0.51%`, `2024 +12.99%`, `2025 +11.55%`, `2026 -5.94%`), is the **ONLY arm surviving Grand 50-stock LOTO drop-`NVDA`** (`22/44` active tickers +, LOTO NetEx1x **`+0.12%`**), survives **Pure Pre-Registered `N=320` LOTO at both `1x` & `2x`** (`+0.37%` / `+0.12%`), and shows **zero blinding memorization gap** across `224` `20d` pairs (`50.0%` U vs `52.3%` B, `McN=0/1, p=1.0000`) while `Calibrated Quorum` triggered `McN p=0.0352`.
> 3. **Honest Statistical & Robustness Limits (Why We Still Require Prospective Proof):**
>    - **No Primary `20d` `p < 0.05`:** Grand 50-Ticker (`N=720`) `Alpha-Risk-Overlay` Net Excess (`+0.43%`, `Eff N=168.59`) is `L1 p=0.2215 / L2 p=0.2164`; Pure Pre-Registered (`N=320`) is `L1 p=0.2236 / L2 p=0.2945`; Combined Structured-v2 (`N=440`) is `p=0.1969` (Quorum) / `p=0.2513` (Overlay).
>    - **HKEX `40 bps` Structural Drag:** Pooled US `20d` Overlay is strong (`+0.86%` NetEx1x, L/S `+49.30%` Sh `+0.76` across `360` cells), whereas pooled HKEX (`360` cells) is negative across every arm (`Overlay -0.20%`, L/S `-2.07%`; `Quorum -0.76%`; `Baseline -0.57%`).
>    - **Grand `2x` LOTO Friction Boundary & Small-N Single-Year Concentration:** While `Alpha-Risk-Overlay` passes `2x` LOTO on Pure Pre-Reg `N=320` (`+0.12%`) and Struct-v2 `N=440` (`+0.02%`), Grand `720` LOTO slips to **`-0.14%` at `2x` (`30/80 bps`)**, and on 2022 alone (`15` active trades) Overlay's `+0.61%` NetEx depended on `NFLX` (`+37.18%` total NetEx; 2022-only LOTO `-2.33%`).
>    - **Platt Calibration Scope & Validator v4 Monitoring:** Frozen Platt `tau=8.0` slashes ECE by `52–90%` across balanced/bear regimes (`2022` & `2023`, 4/4 arms improved on `20d`), yet `cal_bss` remains near-zero slightly negative (`-0.013` / `-0.010`) and bull-skew regimes (`Track 1G 20d`, `y_bar=0.705`) see modest Brier rise — keep equal-weight/vol-scaled sizing (no Kelly). Track 1I saw `19` unblinded Full-Desk Validator v4 hard flags (`15` in `Momentum Analyst`, Jan–Feb 2022; `0` in unblinded Single-LLM; `100%` qualitative clean) — keep numeric validation active in CI.
>    - **2026 Drawdown, Cash Drag & Unsettled Prospective Ledger (`0/16`):** All 4 arms lost money in `2026` (`Overlay -5.94%` L/S), `68.9%` overall abstention (`91.2%` when `VIX >= 20`) causes raw return drag vs passive B&H (`+31.80%` vs `+68.18%`, despite higher Sharpe `+0.99` vs `+0.83`), and Track 2 Week 1 (`head=52d4a4b7156e...`) has `0/16` settled calls — live capital sign-off requires `>= 30` effective settled prospective `20d` weeks.

---

## 4. Exact CLI Commands

Set `DISABLE_DEEPSEEK=1` for all offline evaluation, grading, and CI runs so zero paid LLM calls can occur.

### 4.1. Fast Offline CI Regression Smoke Suite (`< 3s`, 0 live network)

```powershell
$env:DISABLE_DEEPSEEK='1'
pytest -q -p no:cacheprovider tests/test_backtest_ci_smoke.py
```

Full evaluation + backend overlay test suites:

```powershell
$env:DISABLE_DEEPSEEK='1'
pytest -q -p no:cacheprovider tests/test_prospective_ledger.py tests/test_backtest_ci_smoke.py
cd backend; pytest -q -p no:cacheprovider tests/test_alpha_risk_overlay.py tests/test_chief_strategist.py tests/test_verdict_calibration.py
```

### 4.2. Full Offline Backtest Grading (`evals/backtest_stats.py`)

Grade raw LLM shard outputs against a segregated ground-truth file under all House verdict policies (`baseline`, `quorum`, `alpha_risk_overlay`) with deterministic bootstrap (`B=10000`, `block_L=2`, `seed=42`):

```powershell
$env:DISABLE_DEEPSEEK='1'
python -m evals.backtest_stats `
  --shards path/to/shard_outputs `
  --ground-truth path/to/GROUND_TRUTH_DO_NOT_READ_BY_MODEL.json `
  --verdict-policy all `
  --model-label gemini-helium-medium `
  --bootstrap-b 10000 `
  --block-length 2 `
  --seed 42 `
  --report-md evals/custom_backtest_report.md `
  --output-json evals/backtest_results/custom_backtest_results.json
```

Compare multiple saved backtest JSON sidecars across waves:

```powershell
$env:DISABLE_DEEPSEEK='1'
python -m evals.backtest_stats `
  --compare-runs evals/backtest_results/run_baseline.json evals/backtest_results/run_enriched.json evals/backtest_results/run_holdout.json `
  --compare-labels "Wave 0 Baseline" "Wave 2 Enriched" "Wave 4 Unseen Holdout" `
  --report-md evals/custom_comparison.md
```

### 4.3. Track 2 Prospective Ledger — Verification, Week 1 Settlement & Week 2+ Policy Runs

**Verify SHA-256 hash-chain integrity** (returns exit code `0` iff `ok=true`):

```powershell
$env:DISABLE_DEEPSEEK='1'
python -m evals.prospective_ledger verify-integrity --json
```

**Settle Week 1 (`as_of=2026-12-31`, `execution=next_open`) once trading horizons mature** (never mutates `ledger.jsonl`; unfinished horizons stay strictly `pending`):

```powershell
# Settle 5-trading-day horizon (available after 2027-01-08 market close)
$env:DISABLE_DEEPSEEK='1'
python -m evals.prospective_ledger settle --horizon-days 5 --json

# Settle 20-trading-day medium horizon (available after 2027-01-29 market close)
$env:DISABLE_DEEPSEEK='1'
python -m evals.prospective_ledger settle --horizon-days 20 --json

# Regenerate PROSPECTIVE_REPORT.md after settlement (optional --verdict-policy alpha_risk_overlay view)
python -m evals.prospective_ledger report
python -m evals.prospective_ledger report --verdict-policy alpha_risk_overlay --output evals/prospective_ledger/PROSPECTIVE_REPORT_OVERLAY.md
```

**Freeze & record Week 2+ prospective runs with `Alpha-Risk-Overlay` alongside `baseline`:**

```powershell
$env:DISABLE_DEEPSEEK='1'
python -m evals.prospective_ledger freeze-week --packet-out path/to/week2_packet.json
python -m evals.prospective_ledger record-predictions --input path/to/week2_preds.json --verdict-policy baseline
python -m evals.prospective_ledger record-predictions --input path/to/week2_full_desk_only.json --verdict-policy alpha_risk_overlay
python -m evals.prospective_ledger verify-integrity --json
```
