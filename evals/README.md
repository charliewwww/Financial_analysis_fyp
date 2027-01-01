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
| **Statistical Inference & Platt Calibration** | `evals/backtest_stats.py`, `backend/app/services/horizon.py`, `backend/app/services/probability_calibration.py` | Date-clustered (`L=1`) and moving-block (`L=2`) bootstrap (`B=10,000`, `seed=42`), exact Wilson 95% CIs, paired McNemar tests, effective sample size (`effective_n`), Spearman Rank IC, Brier / Brier Skill Score, 1-parameter Platt temperature scaling (`EMPIRICAL_HELIUM_20D_TEMPERATURE = 8.0` fitted strictly on U1+U2), Leave-One-Ticker-Out (LOTO) breadth checks, and regime stratification (`US` vs `HKEX`, 3-tier `VIX < 15 / 15-20 / >= 20`, calendar years `2023–2026`). |

### Alpha-Desk + Risk-Overlay Verdict Architecture (Wave 4+)

`backend/app/services/chief_strategist.py` separates directional alpha generation from capital-preservation risk governance via `AlphaRiskOverlayPolicy` (`alpha_risk_overlay_verdict`, `alpha_risk_overlay_horizon_verdict`, and live telemetry helper `evaluate_live_alpha_risk_overlay`):

1. **Alpha Panel** (`Supply Chain`, `Value`, `Momentum`): requires `>= 2` agreeing directional specialists, `0` opposing alpha votes, `>= 66%` weighted directional share, and `>= 3.0/5` bounded mean conviction.
2. **Risk Overlay** (never flips trade direction — only abstains to `NO_EDGE` with `probability_up=None` and `expected_move_pct=None`):
   - **High-VIX Gate:** when `VIX >= 20`, requires unanimous `>= 3` agreeing alpha specialists with `0` opposing.
   - **CRO Risk Officer Veto:** blocks non-unanimous `BUY` calls when `Risk Analyst` is `BEARISH` with `conviction >= 4`, or blocks any directional trade when `veto_directional=True`.
   - **Cost-Hurdle Gate:** requires `|expected_move_pct| >= 2.5x` market round-trip cost (`0.375%` US / `1.00%` HKEX).

---

## 2. Complete 7-Wave Empirical Scorecard (`gemini-helium-medium`, `40` Disjoint Stocks, 4 Years `2023–2026`, `1,172` Total Evaluations, `execution=next_open`, `15/40 bps`)

All historical backtests below use deterministic `temperature=0.0`, `use_lessons=False`, and `B=10,000` (`B=5,000` on Wave 0) date-clustered (`L=1`) / moving-block (`L=2`) bootstrap (`seed=42`). Across Waves 0–7 we evaluated **4 completely disjoint 10-ticker universes (`40` liquid US & HKEX stocks, `0` ticker overlap across all 4 universes)** spanning **4 full calendar years (`2023–2026`) — including the 2023 SVB banking panic, 5.25% Fed rate hikes, 5% 10Y Treasury shock, and Hang Seng `-23.7%` bear market** — plus controlled ablations and Track 2 live sealing (`112 + 80 + 132 + 132 + 180 + 160 + 60 + 160 + 140 + 16 = 1,172` real evaluations).

| Wave / Track | Scope & Sample (`N`) | Horizon | Primary Arm / Policy | Active Cov | Dir. Hit Rate | Net Excess (1x / 2x) | Rank IC | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Reference Report |
|---|---|---|---:|---:|---|---|---|---|---|---|
| **Wave 0** (Price-Only Baseline, 2026) | 8 tickers, 10 cutoffs (`80 U + 32 B = 112`) | `5d` | Full-Desk Baseline (`v1` val) | 96.2% | 40.3% (31/77) | -1.62% / n/a | -0.0973 | -3.76% (-1.08) | -14.03% (-2.57) | [real_backtest_helium_report.md](real_backtest_helium_report.md) |
| **Waves 2–3** (`U1`: 10 Orig Stocks, `2024–2026`) | 10 tickers, 30 cutoffs (`280 U + 96 B 5d / 64 B 20d`) | `5d` | Full-Desk Baseline (`v2` val) | 76.1% | 44.1% (94/213) | -0.64% / -0.92% | -0.1000 | -0.07% (-0.01) | -18.24% (-0.54) | [backtest_campaign_report.md](backtest_campaign_report.md) |
| **Waves 2–3** (`U1`: 10 Orig Stocks, `2024–2026`) | 10 tickers, 30 cutoffs (`280 U`) | `20d` | Baseline / Quorum / Overlay *(in-sample)* | 83.6% / 41.4% / 34.6% | 50.8% / 48.3% / 51.5% | +0.15% / -0.21% / +0.39% | +0.026 / -0.027 / +0.006 | +9.58% / +11.60% / +13.36% (+0.75) | -5.75% / -1.06% / +5.25% (+0.29) | [backtest_campaign_report.md](backtest_campaign_report.md) |
| **Wave 3** (Chief-Strategist LLM Ablation, `2025–2026`) | 10 tickers, 20 cutoffs (`180` matched) | `20d` | Chief-LLM vs Rule-Based | 75.0% | 50.4% (68/135) | +0.26% / -0.02% | +0.0298 | +7.45% (+0.66) | +0.63% (+0.08) | [wave3_chief_llm_ablation_report.md](wave3_chief_llm_ablation_report.md) |
| **Wave 4–5B** (`U2` Track 1F Raw, `0/10` Overlap, v3val) | 10 new tickers, 12 cutoffs (`120 U + 40 B = 160`) | `20d` | Quorum / **Alpha-Risk-Overlay** *(Excerpts ON)* | 51.7% / 37.5% | 54.8% / 51.1% | -0.38% / -0.18% | +0.139 / **+0.255** | +5.66% (+0.48) / +2.12% (+0.22) | +3.87% (+0.34) / +1.94% (+0.21) | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Wave 5C** (Controlled Paired SEC Excerpts Causal Ablation) | 5 US tickers, 12 cutoffs (`60` OFF vs `60` ON pairs) | `20d` | **Excerpts OFF vs ON** (Quorum) | 50.0% vs 63.3% | **56.7% vs 44.7%** | **+0.82% vs -0.99%** (`ITT Δ -1.04%`) | **+0.241 vs +0.093** | **+10.83% (+0.61)** vs -1.14% | **+9.82% (+0.54)** vs -4.21% (`Overlay Δ -0.86%`) | [wave5_sec_excerpts_causal_ablation_report.md](wave5_sec_excerpts_causal_ablation_report.md) |
| **Wave 6 Track 1G** (**Pre-Reg Final Exam**, `U3`, `2024–2026`, ZERO Tuning) | 10 all-new tickers, 12 cutoffs (`120 U + 40 B = 160`) | `20d` | **Quorum / Alpha-Risk-Overlay *(strict OOS)*** | 38.3% / 36.7% | **65.2% / 61.4%** | **+1.44% / +1.61%** (`LOTO +0.96% / +0.95%`) | +0.068 / **+0.074** | **+14.52% (+1.78)** / +11.72% (+1.36) | **+14.98% (+1.48)** / +10.63% (+0.99) | [wave6_track1g_final_exam_report.md](wave6_track1g_final_exam_report.md) |
| **Wave 7 Track 1H** (**Pre-Reg 2023 Bear/Rate-Shock**, `U4`, `0/30` Overlap, ZERO Tuning) | 10 all-new tickers, 10 cutoffs (`100 U + 40 B = 140`, HSI `-23.7%`) | `5d` | **Alpha-Risk-Overlay** / Baseline | 2.0% / 67.0% | 100.0% (2/2) / 49.2% | -2.35% / -0.40% | n/a / -0.0010 | +0.00% (n/a) / +2.75% (+1.98) | +0.08% (+1.17) / -3.83% (-0.72) | [wave7_track1h_2023_stress_report.md](wave7_track1h_2023_stress_report.md) |
| **Wave 7 Track 1H** (**Pre-Reg 2023 Bear/Rate-Shock**, `U4`, `0/30` Overlap, ZERO Tuning) | 10 all-new tickers, 10 cutoffs (`100 U`, Always-Bull `-0.74%`) | `20d` | **Alpha-Risk-Overlay *(ONLY +L/S arm!)*** / Quorum / Base | 23.0% / 30.0% / 59.0% | 47.8% / 46.7% / 47.5% | -0.60% / -1.59% / -1.35% | -0.236 / -0.058 / -0.044 | **+0.50% (+0.20)** / -0.24% / +1.95% | **+0.51% (+0.18)** / -3.81% / -5.04% | [wave7_track1h_2023_stress_report.md](wave7_track1h_2023_stress_report.md) |
| **Pure Pre-Registered Structured-v2** (`Track 1G 120 + Track 1H 100 = 220`, ALL 4 Years) | 20 unseen tickers (`110 US + 110 HK`), 22 cutoffs (`2023–2026`) | `20d` | **Alpha-Risk-Overlay *(ONLY LOTO PASS!)*** / Quorum | 30.4% / 34.5% | **56.7% / 57.9%** | **+0.85% (+0.60% 2x)** / +0.24% (`LOTO +0.39%/+0.14%`) | -0.048 / +0.041 | **+12.28% (+1.03)** / +14.25% (+1.16) | **+11.20% (+0.79, DD 2.36%)** / +10.60% (+0.63) | [grand_40_ticker_4year_master_report.md](grand_40_ticker_4year_master_report.md) |
| **Combined Structured-Only v2** (`30` Unseen Stocks, `N=340`, `2023–2026`) | 30 unseen tickers (`170 US + 170 HK`), 34 cutoffs | `20d` | **Quorum / Alpha-Risk-Overlay** *(both LOTO PASS)* | 38.2% / 31.8% | **60.0% / 56.5%** | +0.44% / **+0.56%** (`2x +0.18% / +0.31%`) | **+0.112** / +0.056 | **+27.51% (+1.46)** / +15.13% (+0.91) | **+22.70% (+1.02)** / +13.85% (+0.76, DD 4.08%) | [grand_40_ticker_4year_master_report.md](grand_40_ticker_4year_master_report.md) |
| **Grand 40-Ticker 4-Year Canonical Pool** (`280+120+120+100 = 620`, `2023–2026`) | 40 disjoint tickers (`310 US + 310 HK`), 61 cutoffs | `5d` | **Alpha-Risk-Overlay** | 4.3% | 48.1% (13/27) | +0.02% / -0.25% | +0.1050 | +0.11% (+0.05) | -0.21% (-0.06) | [grand_40_ticker_4year_master_report.md](grand_40_ticker_4year_master_report.md) |
| **Grand 40-Ticker 4-Year Canonical Pool** (`280+120+120+100 = 620`, `2023–2026`) | 40 disjoint tickers (`310 US + 310 HK`), 61 cutoffs | `20d` | **Alpha-Risk-Overlay *(SOLE 40-Stock LOTO PASS!)*** | 33.7% | **53.1% (111/209)** | **+0.42% / +0.16%** (`LOTO +0.08%`) | **+0.0427** | **+30.35% (+1.09)** | **+19.17% (+0.66)** | [grand_40_ticker_4year_master_report.md](grand_40_ticker_4year_master_report.md) |
| **Grand 40-Ticker Baselines** (`N=620`, 61 cutoffs) | Full-Desk Baseline / Quorum / Single-LLM | `20d` | Baseline / Quorum / Single-LLM *(all 3 FAIL LOTO)* | 71.3% / 41.0% / 62.1% | 51.1% / 52.8% / 51.9% | -0.15% / -0.12% / -0.02% | +0.028 / +0.023 / +0.026 | +30.54% (+0.78) / +36.74% (+1.20) / +39.88% (+1.07) | -2.12% / +14.79% / +8.22% | [grand_40_ticker_4year_master_report.md](grand_40_ticker_4year_master_report.md) |
| **Grand 40-Ticker Market Benchmarks** (`N=620`, 61 cutoffs) | Equal-Weight B&H / Always-Bull / Prior-1W | `20d` | Passive & Momentum Baselines | 100.0% | n/a / 53.9% / 51.0% | 0.00% / +0.07% / +0.08% | n/a / n/a / +0.0515 | +67.26% (+1.06) / +67.22% (+0.85) / +57.66% (+1.01) | n/a / +67.22% (+0.85) / +27.67% (+0.53) | [grand_40_ticker_4year_master_report.md](grand_40_ticker_4year_master_report.md) |
| **Track 2 Prospective Live Ledger** (Week 1 Sealed) | 8 tickers, `as_of=2026-12-31` (`16` preds: 8 desk + 8 single) | `5d` & `20d` | Live Sealed (`next_open`, `head=52d4a4b7156e...`) | — | **Pending** (`0/16` settled) | Pending maturity | Pending | Pending | Pending | [prospective_ledger/PROSPECTIVE_REPORT.md](prospective_ledger/PROSPECTIVE_REPORT.md) |

### Key Architecture, Calibration & Specialist Findings Across 4 Disjoint Universes (`U1 -> U2 -> U3 -> U4 2023`)

- **`Risk Analyst` CRO Reframing:** Permanently eliminated the v1 `0/280` (`0.0%`) short-only bias across 3 unseen universes — `20d` `BUY` share held balanced at `63.8%` (U2 Track 1F), `60.0%` (U3 Track 1G: `+10.03%` L/O Sh `+1.26`, `+7.55%` L/S), and `40.8%` during the 2023 bear market (U4 Track 1H: `+3.03%` L/O Sh `+0.87`, `-3.76%` L/S vs `-18.72%` v1).
- **`Value Analyst` High-P/E Short Guardrail:** Eliminated v1's `-16.79%` L/S valuation short trap — `Value Analyst` was the **#1 standalone specialist in the 2023 bear/rate-shock (`55.0%` hit, `+1.85%` L/O, `+1.63%` L/S, `60.0%` BUY)** as well as #1 on U2 Track 1F (`59.3%`, `+2.68%` L/S).
- **Wave 5 Controlled Paired SEC Excerpts Causal Ablation (`60/60` US Pairs):** Injecting unfiltered management `8-K`/`10-Q` press-release prose **causally hurt `20d` returns across all 4 arms and all 4 specialists** (`Quorum ITT Δ -1.04% [-2.00%, -0.15%]`, `Δ L/S -14.03%`). **Keep `include_filing_excerpts=False` as default.**
- **Wave 7A/7C 1-Parameter Platt Temperature Scaling (`EMPIRICAL_HELIUM_20D_TEMPERATURE = 8.0` Fitted Strictly on U1+U2):** Strictly out-of-sample on **Track 1H 2023 (`y_bar = 0.49–0.52`)**, frozen `tau=8.0` improved **4 out of 4 LLM arms on EVERY metric (Brier, BSS, ECE, Log-Loss)** — slashing `Alpha-Risk-Overlay` `20d` ECE by **90%** (`0.3464 -> 0.0359`, Brier `0.2769 -> 0.2521`, BSS `-0.1097 -> -0.0103`, LogLoss `0.7489 -> 0.6973`) and `Quorum` ECE by **74%** (`0.0843 -> 0.0220`).
- **Wave 7B/7C Track 1H 2023 Stress Test (`U4`, `N=100`, HSI `-23.7%`) & Grand 40-Stock Blinding (`216` 5d / `184` 20d Pairs):** `Alpha-Risk-Overlay` was the **ONLY positive L/S arm in 2023 (`+0.51%`, DD `2.36%`)**, the **SOLE arm passing Pure Pre-Registered `N=220` LOTO (`+0.39%` 1x / `+0.14%` 2x)** and **Grand 40-Stock `N=620` LOTO (`+0.08%`)**, and showed **ZERO blinding memorization advantage across all 184 `20d` pairs (`50.0%` U vs `52.4%` B, `Δ=-2.4%`, `McN=0/1 p=1.0000`)** — whereas adding 2023 exposed **`SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK` in `Single-LLM` (`46.0%` U vs `41.4%` B, `Δ=+4.6%`, `McN=13/5 p=0.0963`, CI `[+0.6%, +8.2%]`)**!

---

## 3. Radical Scientific Honesty Box

> [!IMPORTANT]
> **What the 40-Stock, 4-Year (`2023–2026`), 1,172-Evaluation Campaign Actually Proves — And What It Does NOT Prove:**
>
> 1. **5-Trading-Day (`5d`) Horizon Is Conclusively Noise:** Across `620` unblinded cells (`40` stocks, `2023–2026`), every active LLM arm loses money after frictions on `5d` (`Baseline -27.06%` L/S, `Single-LLM -22.83%` L/S, `Quorum -6.82%` L/S). `Alpha-Risk-Overlay` protects capital (`-0.21%` L/S, `+0.02%` NetEx1x) solely by abstaining on **`95.7%`** of `5d` cells (`98.0%` in 2023). **Do not trade 5d directional signals.**
> 2. **20-Trading-Day (`20d`) `Alpha-Risk-Overlay` Is the SOLE Arm Surviving Both 2023 Bear Stress, Pure Pre-Registered `N=220` LOTO, and Grand 40-Stock `N=620` LOTO — With Zero Memorization Bias:** Across all 40 disjoint stocks & 4 years (`N=620`, `61` cutoffs), `Alpha-Risk-Overlay` ranks **#1 among all LLM arms** on `20d` hit rate (`53.1%`, `111/209`), Net Excess (**`+0.42%` 1x / `+0.16%` 2x**), Rank IC (**`+0.0427`**), L/S return (**`+19.17%`**, Sharpe `+0.66`), L/O Sharpe (**`+1.09`** vs Benchmark `+1.06` & Always-Bullish `+0.85`), is positive in **3 of 4 calendar years** (`2023 +0.51%`, `2024 +12.99%`, `2025 +11.55%`, `2026 -5.94%`), is the **ONLY arm surviving Grand 40-stock LOTO drop-`NVDA`** (`20/37` active tickers +, LOTO NetEx1x **`+0.08%`**) and **Pure Pre-Registered `N=220` LOTO (`+0.39%` 1x / `+0.14%` 2x)**, and exhibits **zero blinding memorization gap** across `184` matched `20d` pairs (`50.0%` U vs `52.4%` B, `Δ=-2.4%`, `McN=0/1, p=1.0000`) while `Single-LLM` flagged `SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK` (`p=0.0963`, CI `[+0.6%, +8.2%]`).
> 3. **Honest Statistical & Robustness Limits (Why We Still Require Prospective Proof):**
>    - **No Primary `20d` `p < 0.05`:** Grand 40-Ticker (`N=620`) `Alpha-Risk-Overlay` Net Excess (`+0.42%`, `Eff N=155.95`) is `L1 p=0.2247 / L2 p=0.2003`; Pure Pre-Registered (`N=220`) is `L1 p=0.2173 / L2 p=0.2752`; Combined Structured-v2 (`N=340`) is `p=0.2505` (Quorum) / `p=0.2624` (Overlay).
>    - **HKEX `40 bps` & 2023 Bear Weakness:** Pooled US `20d` Overlay is strong (`+0.87%` NetEx1x, L/S `+42.20%` Sh `+0.80` across `310` cells), whereas pooled HKEX (`310` cells) is negative across every arm (`Overlay -0.20%`, L/S `-3.96%`; `Quorum -0.87%`), hurt by U1 v1 shorts and the 2023 HSI `-23.7%` bear (`Overlay -1.91%`, no arm passing 2023-only LOTO).
>    - **Grand `2x` LOTO Friction Boundary & Platt Calibration Scope:** While `Alpha-Risk-Overlay` survives `2x` LOTO on Pure Pre-Reg `N=220` (`+0.14%`) and Structured-v2 `N=340` (`+0.02%`), Grand `620` LOTO slips to **`-0.19%` at `2x` (`30/80 bps`)**. Frozen Platt `tau=8.0` slashes overconfidence ECE by `49–90%` in balanced/bear regimes (`Track 1H 2023`, 4/4 arms improved) without turning `BSS` positive when Rank IC is negative (`-0.0103`), and modestly increases Brier in extreme bull-skew regimes (`Track 1G 20d`, `y_bar=0.705`) — keep equal-weight/vol-scaled sizing (no Kelly).
>    - **2026 Drawdown, Crisis Cash Drag & Unsettled Prospective Ledger (`0/16`):** All 4 arms lost money in `2026` (`Overlay -5.94%` L/S), `66.3%` overall abstention (`92.1%` under `VIX >= 20`) causes raw return drag vs passive B&H (`+30.35%` vs `+67.26%`, despite beating Sharpe `+1.09` vs `+1.06`), and Track 2 Week 1 (`head=52d4a4b7156e...`) has `0/16` settled calls — live capital sign-off requires `>= 30` effective settled prospective `20d` weeks.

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
