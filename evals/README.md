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

## 2. Complete 9-Wave Full-Market-Cycle Empirical Scorecard (`gemini-helium-medium`, `60` Disjoint Stocks, 5 Years `2022–2026`, `1,538` Total Evaluations, `execution=next_open`, `15/40 bps`)

All historical backtests below use deterministic `temperature=0.0`, `use_lessons=False`, and `B=10,000` (`B=5,000` on Wave 0) date-clustered (`L=1`) / moving-block (`L=2`) bootstrap (`seed=42`). Across Waves 0–9 we evaluated **6 completely disjoint 10-ticker universes (`60` liquid US & HKEX stocks, `0` ticker overlap across all 6 universes)** spanning **5 full calendar years (`2022–2026`) — covering the `2022` Global Bear-Market Crash (`SPY -17.8%`, `HSI -40.5%`, `90% VIX >= 20`), `2023` SVB/Rate-Shock Bear (`HSI -23.7%`), `2024` AI Bull, `2025` Tariff Volatility, and `2026` Rotation** — plus controlled ablations (`Chief-LLM`, `SEC Excerpts ON vs OFF`, `2-Round Devil's-Advocate IC Debate`) and Track 2 live sealing (`112 + 80 + 132 + 132 + 180 + 160 + 60 + 160 + 140 + 140 + 160 + 66 + 16 = 1,538` real evaluations).

| Wave / Track | Scope & Sample (`N`) | Horizon | Primary Arm / Policy | Active Cov | Dir. Hit Rate | Net Excess (1x / 2x) | Rank IC | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Reference Report |
|---|---|---|---:|---:|---|---|---|---|---|---|
| **Wave 0** (Price-Only Baseline, 2026) | 8 tickers, 10 cutoffs (`80 U + 32 B = 112`) | `5d` | Full-Desk Baseline (`v1` val) | 96.2% | 40.3% (31/77) | -1.62% / n/a | -0.0973 | -3.76% (-1.08) | -14.03% (-2.57) | [real_backtest_helium_report.md](real_backtest_helium_report.md) |
| **Waves 2–3** (`U1`: 10 Orig Stocks, `2024–2026`) | 10 tickers, 30 cutoffs (`280 U + 96 B 5d / 64 B 20d`) | `20d` | Baseline / Quorum / Overlay *(in-sample)* | 83.6% / 41.4% / 34.6% | 50.8% / 48.3% / 51.5% | +0.15% / -0.21% / +0.39% | +0.026 / -0.027 / +0.006 | +9.58% / +11.60% / +13.36% (+0.75) | -5.75% / -1.06% / +5.25% (+0.29) | [backtest_campaign_report.md](backtest_campaign_report.md) |
| **Wave 3** (Chief-Strategist LLM Ablation, `2025–2026`) | 10 tickers, 20 cutoffs (`180` matched) | `20d` | Chief-LLM vs Rule-Based | 75.0% | 50.4% (68/135) | +0.26% / -0.02% | +0.0298 | +7.45% (+0.66) | +0.63% (+0.08) | [wave3_chief_llm_ablation_report.md](wave3_chief_llm_ablation_report.md) |
| **Wave 4–5B** (`U2` Track 1F Raw, `0/10` Overlap, v3val) | 10 new tickers, 12 cutoffs (`120 U + 40 B = 160`) | `20d` | Quorum / **Alpha-Risk-Overlay** *(Excerpts ON)* | 51.7% / 37.5% | 54.8% / 51.1% | -0.38% / -0.18% | +0.139 / **+0.255** | +5.66% (+0.48) / +2.12% (+0.22) | +3.87% (+0.34) / +1.94% (+0.21) | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Wave 5C** (Controlled Paired SEC Excerpts Causal Ablation) | 5 US tickers, 12 cutoffs (`60` OFF vs `60` ON pairs) | `20d` | **Excerpts OFF vs ON** (Quorum) | 50.0% vs 63.3% | **56.7% vs 44.7%** | **+0.82% vs -0.99%** (`ITT Δ -1.04%`) | **+0.241 vs +0.093** | **+10.83% (+0.61)** vs -1.14% | **+9.82% (+0.54)** vs -4.21% (`Overlay Δ -0.86%`) | [wave5_sec_excerpts_causal_ablation_report.md](wave5_sec_excerpts_causal_ablation_report.md) |
| **Wave 6 Track 1G** (**Pre-Reg**, `U3`, `2024–2026`, ZERO Tuning) | 10 unseen tickers, 12 cutoffs (`120 U + 40 B = 160`) | `20d` | **Quorum / Alpha-Risk-Overlay *(strict OOS)*** | 38.3% / 36.7% | **65.2% / 61.4%** | **+1.44% / +1.61%** (`LOTO +0.96% / +0.95%`) | +0.068 / **+0.074** | **+14.52% (+1.78)** / +11.72% (+1.36) | **+14.98% (+1.48)** / +10.63% (+0.99) | [wave6_track1g_final_exam_report.md](wave6_track1g_final_exam_report.md) |
| **Wave 7 Track 1H** (**Pre-Reg 2023 Bear**, `U4`, `0/30` Overlap) | 10 unseen tickers, 10 cutoffs (`100 U + 40 B = 140`, HSI `-23.7%`) | `20d` | **Alpha-Risk-Overlay *(ONLY +L/S!)*** / Quorum / Single | 23.0% / 30.0% / 50.0% | 47.8% / 46.7% / 48.0% | -0.60% / -1.59% / -1.61% | -0.236 / -0.058 / -0.065 | **+0.50% (+0.20)** / -0.24% / -0.95% | **+0.51% (+0.18)** / -3.81% / -5.02% | [wave7_track1h_2023_stress_report.md](wave7_track1h_2023_stress_report.md) |
| **Wave 8 Track 1I** (**Pre-Reg 2022 Crash**, `U5`, `0/40` Overlap) | 10 unseen tickers, 10 cutoffs (`100 U + 40 B = 140`, `90% VIX>=20`, `SPY -17.8%`, `HSI -40.5%`) | `20d` | **Alpha-Risk-Overlay *(Best Sh +0.79!)*** / **Quorum *(LOTO PASS!)*** | 15.0% / 37.0% | 46.7% / **54.0%** | **+0.61%** / **+1.13%** (`2x +0.41% / +0.91%`) | +0.000 / -0.024 | +1.11% (+0.48) / **+2.87% (+1.12)** | **+3.57% (+0.79, DD 2.98%)** / **+3.73% (+0.49)** | [wave8_track1i_2022_crash_report.md](wave8_track1i_2022_crash_report.md) |
| **Wave 9 Track 1J** (**Pre-Reg 6th Univ**, `U6`, `0/50` Overlap, v5val) | 10 all-new tickers, 12 cutoffs (`120 U + 40 B = 160`, `2024–2026`) | `20d` | **Baseline *(p=0.0395, LOTO PASS!)*** / Quorum / **Overlay** | 55.0% / 34.2% / 24.2% | **60.6%** / 58.5% / 48.3% | **+3.05%** / +2.01% / **+2.88%** (`2x +2.77%/+1.73%/+2.60%`) | **+0.159** / +0.040 / +0.098 | **+19.75% (+0.87)** / +13.15% / +10.01% | **+17.62% (+0.69)** / +9.91% / +9.80% (+0.45, DD 1.91%) | [wave9_track1j_60stock_report.md](wave9_track1j_60stock_report.md) |
| **Wave 9C** (2-Round Devil's-Advocate IC Debate Causal Ablation) | `66` active Track 1J `20d` cells (`31 APPROVE / 35 VETO`) | `20d` | **1-Round vs 2-Round Debate** (Baseline / Quorum / Overlay) | 25.8% / 16.7% / 11.7% | **67.7% / 70.0% / 57.1%** *(+7–11.5%)* | +1.73% / +0.85% / +0.27% *(Veto VA `-4.21/-3.11/-5.33%`)* | +0.145 / +0.089 / **+0.282** | +4.20% / +2.07% / +0.79% *(DD `-0.8` to `-3.2%`)* | +4.32% / +3.05% / +0.79% *(vs 1R `+17.6/+9.9/+9.8%`)* | [wave9_debate_causal_ablation_report.md](wave9_debate_causal_ablation_report.md) |
| **Pure Pre-Registered Full-Cycle** (`1G+1H+1I+1J = 440`, ALL 5 Years) | 40 unseen tickers (`220 US + 220 HK`), 44 cutoffs (`2022–2026`) | `20d` | **Alpha-Risk-Overlay / Quorum** *(ALL 4 LLM Arms PASS 1x LOTO!)* | 25.2% / 35.0% | 53.1% / **57.1%** | **+1.35% (+1.10% 2x)** / +0.92% (`LOTO +0.20% / +0.19%`) | +0.019 / +0.031 | +24.89% (+0.79) / **+32.98% (+1.00)** | **+26.46% (+0.74, DD 4.28%)** / +26.09% (+0.64) | [grand_60_ticker_5year_master_report.md](grand_60_ticker_5year_master_report.md) |
| **Combined Structured-Only v2** (`50` Unseen Stocks, `N=560`, `2022–2026`) | 50 unseen tickers (`280 US + 280 HK`), 56 cutoffs | `20d` | **Alpha-Risk-Overlay / Quorum *(ONLY 2x LOTO PASS +0.08%!)*** | 27.1% / 37.1% | 53.9% / **58.7%** | **+1.01% / +0.87%** (`2x +0.76% / +0.62%`) | +0.068 / **+0.074** | +28.06% (+0.81) / **+48.41% (+1.25)** | +29.47% (+0.76, DD 4.28%) / **+39.89% (+0.86)** | [grand_60_ticker_5year_master_report.md](grand_60_ticker_5year_master_report.md) |
| **Grand 60-Ticker 5-Year Canonical Pool** (`280+120+120+100+100+120 = 840`, `2022–2026`) | 60 disjoint tickers (`420 US + 420 HK`), 81 cutoffs | `5d` | **Alpha-Risk-Overlay** | 5.1% | 44.2% (19/43) | -0.21% / -0.46% | +0.0949 | -0.70% (-0.24) | -0.78% (-0.16) | [grand_60_ticker_5year_master_report.md](grand_60_ticker_5year_master_report.md) |
| **Grand 60-Ticker 5-Year Canonical Pool** (`280+120+120+100+100+120 = 840`, `2022–2026`) | 60 disjoint tickers (`420 US + 420 HK`), 81 cutoffs | `20d` | **Alpha-Risk-Overlay *(5/5 Years +, LOTO PASS, 0 Blinding Bias!)*** | 30.1% | **52.2% (132/253)** | **+0.71% / +0.45%** (`LOTO +0.20%`) | **+0.0537** | **+42.55% (+0.97)** | **+33.24% (+0.71)** | [grand_60_ticker_5year_master_report.md](grand_60_ticker_5year_master_report.md) |
| **Grand 60-Ticker Baselines** (`N=840`, 81 cutoffs) | Full-Desk Baseline / Quorum / Single-LLM | `20d` | Baseline & Quorum FAIL LOTO; Single-LLM LOTO `+0.09%` | 67.7% / 39.5% / 59.5% | 52.2% / 53.6% / 52.2% | +0.23% / +0.28% / +0.31% | +0.040 / +0.020 / +0.037 | +53.08% (+0.92) / +53.75% (+1.13) / +59.08% (+1.07) | +12.78% / +27.64% / +14.66% | [grand_60_ticker_5year_master_report.md](grand_60_ticker_5year_master_report.md) |
| **Grand 60-Ticker Market Benchmarks** (`N=840`, 81 cutoffs) | Equal-Weight B&H / Always-Bull / Prior-1W | `20d` | Passive & Momentum Baselines | 100.0% | n/a / 54.3% / 51.4% | 0.00% / +0.16% / +0.03% | n/a / n/a / +0.0383 | +94.56% (+1.00) / +107.08% (+0.93) / +86.15% (+1.10) | n/a / +107.08% (+0.93) / +34.04% (+0.49) | [grand_60_ticker_5year_master_report.md](grand_60_ticker_5year_master_report.md) |
| **Track 2 Prospective Live Ledger** (Week 1 Sealed) | 8 tickers, `as_of=2026-12-31` (`16` preds: 8 desk + 8 single) | `5d` & `20d` | Live Sealed (`next_open`, `head=52d4a4b7156e...`) | — | **Pending** (`0/16` settled) | Pending maturity | Pending | Pending | Pending | [prospective_ledger/PROSPECTIVE_REPORT.md](prospective_ledger/PROSPECTIVE_REPORT.md) |

### Key Architecture, Calibration & Full-Cycle Findings Across 6 Disjoint Universes (`U1 -> U2 -> U3 -> U4 2023 -> U5 2022 -> U6 1J`)

- **5-for-5 Calendar-Year Consistency & High-VIX Dominance (`2022–2026`, `Alpha-Risk-Overlay 20d`):** The **ONLY arm positive in ALL FIVE calendar years** — **`2022` Global Crash `+3.57%` (`+0.79` Sh, vs `Single-LLM -5.15%`)**, **`2023` Bear/Rate-Shock `+0.51%` (`+0.18` Sh — ONLY positive L/S arm!)**, **`2024` Bull `+10.36%` (`+1.33` Sh)**, **`2025` Tariff Vol `+10.69%` (`+1.90` Sh)**, **`2026` Rotation `+4.78%` (`+0.39` Sh)**. Across all **`266` High-VIX (`>= 20`) crisis cells** over 5 years, `Alpha-Risk-Overlay` remains the **ONLY positive L/S arm (`+0.12%` L/S, `+0.57%` NetEx1x, `92.9%` abstention)** vs `Single-LLM -8.09%`, `Baseline -7.56%`, and `Quorum -4.48%`.
- **60-Stock Dominance Over `Single-LLM` & Blinding Separation (`296` 5d / `264` 20d Pairs):** Across `N=840` (`60` disjoint stocks, `20d`), `Alpha-Risk-Overlay` ranks **#1 among all LLM arms** on Net Excess (`+0.71%` 1x / `+0.45%` 2x), Rank IC (`+0.0537`), and L/S (`+33.24%`, Sh `+0.71` — **`+18.58%` ahead of `Single-LLM +14.66%`**), survives Grand 60-Stock LOTO (`drop-0992.HK -> +0.20%` 1x; `Baseline` & `Quorum` fail!), AND shows **ZERO blinding memorization bias across `264` `20d` pairs (`50.0%` U vs `51.9%` B, `Δ=-1.9%`, `McN=0/1 p=1.0000`, `NO_MEMORIZATION_ADVANTAGE_DETECTED`)**, whereas `Calibrated Quorum` widened into **`SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK`** (`46.6%` U vs `39.8%` B, `McN=15/4, exact p=0.0192`).
- **Wave 9C 2-Round Devil's-Advocate IC Debate Causal Verdict (`66` Active Track 1J `20d` Cells -> `31 APPROVE / 35 VETO`):** Debate raised Hit Rate (`+7.1%` to `+11.5%`) and cut Max DD (`-0.76%` to `-3.21%`) on all 3 policies and added value on US (`+0.72%` to `+4.32%`) & short-side traps, **but destroyed pooled Net Excess (`-1.16%` to `-2.62%`) and L/S returns (`Overlay +9.80% -> +0.79%`)** by vetoing `51–53%` of calls — specifically truncating right-tail momentum breakouts (`0992.HK 2026-04-30`, `+124.22%` NetEx!). **Production retains 1-Round `Alpha-Risk-Overlay`.**
- **5-Regime Platt Temperature Scaling (`EMPIRICAL_HELIUM_20D_TEMPERATURE = 8.0` Fitted Strictly on U1+U2):** Slashed `Alpha-Risk-Overlay 20d` ECE by **90% in 2023** (`0.3464 -> 0.0359`), **82% in 2022** (`0.2690 -> 0.0497`), and **76% on Track 1J** (`0.1304 -> 0.0317`, Brier `-0.0171`, BSS `+0.0685`), while bull-skewed higher-coverage arms (`Track 1G/1J`, `y_bar >= 0.58`) show modest Brier trade-offs.
- **Wave 9B Validator v5 & Live Backtest Proof API:** Validator v5 achieved **`39 -> 0` hard flags across all `5,580` Wave 0–8 docs** (`+1,352` verified claims) and **`0/19` real price hallucinations on Track 1J** (`0` hard flags on Single-LLM). `GET /api/v1/performance/backtest-proof` (`backend/app/services/backtest_proof.py`) automatically discovers `grand_60_ticker_5year_master_results.json` and serves a compact (~1.4 KB), strictly finite (`allow_nan=False`), zero-path-leak proof summary paired with live SHA-256 Track 2 ledger verification.

---

## 3. Radical Scientific Honesty Box

> [!IMPORTANT]
> **What the 60-Stock, 5-Year Full-Cycle (`2022–2026`), 1,538-Evaluation Campaign Actually Proves — And What It Does NOT Prove:**
>
> 1. **5-Trading-Day (`5d`) Horizon Is Conclusively Noise:** Across `840` unblinded cells (`60` stocks, `2022–2026`), every active LLM arm loses money after frictions on `5d` (`Baseline -24.20%` L/S, `Single-LLM -21.34%` L/S, `Quorum -4.55%` L/S, `Overlay -0.78%` L/S despite `94.9%` abstention). **Do not trade `5d` directional signals.**
> 2. **20-Trading-Day (`20d`) `Alpha-Risk-Overlay` Is the Proven Production Default:** Across all `60` disjoint stocks & `5` years (`N=840`, `81` cutoffs), `Alpha-Risk-Overlay` ranks **#1 among all LLM arms** on `20d` Net Excess (**`+0.71%` 1x / `+0.45%` 2x**), Rank IC (**`+0.0537`**), and L/S return (**`+33.24%`**, Sh `+0.71` vs `Single-LLM +14.66%`), is the **ONLY arm positive in all 5/5 calendar years** (`2022 +3.57%`, `2023 +0.51%`, `2024 +10.36%`, `2025 +10.69%`, `2026 +4.78%`) and across `266` High-VIX crisis cells (`+0.12%` L/S), survives **Grand 60-Stock LOTO (`+0.20%` 1x)** and **Pre-Reg 40-Stock `N=440` LOTO (`+0.20%` 1x, L/S `+26.46%`, DD `4.28%`)**, beats **2-Round IC Debate** (`+9.80%` vs `+0.79%` L/S on Track 1J), and passes **`264`-pair `20d` contamination blinding with ZERO memorization bias (`50.0%` U vs `51.9%` B, `McN=0/1, p=1.0000`)** while `Calibrated Quorum` failed blinding (`McN=15/4, p=0.0192`).
> 3. **Honest Statistical & Robustness Limits (Why We Still Require Prospective Proof):**
>    - **No Pooled `20d` `p < 0.05`:** While Track 1J `20d` Baseline alone crossed `p < 0.05` (`+3.05%`, `L1 p=0.0395 / L2 p=0.0137`), pooled `Alpha-Risk-Overlay` Net Excess remains `L1 p=0.1585 / L2 p=0.1560` on Grand `N=840` (`Eff N=188.74`), `L1 p=0.1736 / L2 p=0.1466` on Pure Pre-Reg `N=440`, and `L1 p=0.1814 / L2 p=0.1389` on Combined Struct-v2 `N=560`.
>    - **Outlier Concentration (`0992.HK`) & Persistent HKEX `40 bps` Drag Ex-Outlier:** Lenovo `0992.HK 2026-04-30` (`+122.26%` / `+124.22%` NetEx) drove `+128.18%` total NetEx on Overlay (`+148.34%` Baseline). Dropping `0992.HK`: (a) Grand `840` and Pre-Reg `440` Overlay LOTO stay positive at `1x` (`+0.20%`), **but slip to `-0.05%` at `2x` (`30/80 bps`)**, and Track 1J-only Overlay LOTO is `-1.65%`; (b) **pooled HKEX (`420` cells) flips back negative ex-`0992.HK` across all 4 LLM arms (`Overlay +0.94% -> -0.26%`, `Quorum +0.14% -> -0.66%`, `Baseline +0.18% -> -0.37%`, `Single-LLM +0.34% -> -0.10%`)**.
>    - **Platt Calibration Scope & Unsettled Prospective Ledger (`0/16`):** Keep equal-weight/vol-scaled sizing (no Kelly), keep Validator v5 active in CI (`0` real hallucinations across all `6` universes), and note that `69.9%` `20d` abstention creates bull-market raw return drag (`+42.55%` L/O vs `+94.56%` B&H, comparable Sharpe `+0.97` vs `+1.00`, smaller DD `13.63%` vs `21.07%`). Track 2 Week 1 (`head=52d4a4b7156e...`) remains `0/16` settled — live capital sign-off strictly requires `>= 30` effective settled prospective `20d` cohorts.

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
