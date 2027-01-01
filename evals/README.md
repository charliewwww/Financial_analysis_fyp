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
| **Statistical Inference** | `evals/backtest_stats.py`, `backend/app/services/horizon.py` | Date-clustered (`L=1`) and moving-block (`L=2`) bootstrap (`B=10,000`, `seed=42`), exact Wilson 95% CIs, paired McNemar tests, effective sample size (`effective_n`), Spearman Rank IC, Brier / Brier Skill Score, Leave-One-Ticker-Out (LOTO) breadth checks, and regime stratification (`US` vs `HKEX`, 3-tier `VIX < 15 / 15-20 / >= 20`). |

### Alpha-Desk + Risk-Overlay Verdict Architecture (Wave 4+)

`backend/app/services/chief_strategist.py` separates directional alpha generation from capital-preservation risk governance via `AlphaRiskOverlayPolicy` (`alpha_risk_overlay_verdict`, `alpha_risk_overlay_horizon_verdict`, and live telemetry helper `evaluate_live_alpha_risk_overlay`):

1. **Alpha Panel** (`Supply Chain`, `Value`, `Momentum`): requires `>= 2` agreeing directional specialists, `0` opposing alpha votes, `>= 66%` weighted directional share, and `>= 3.0/5` bounded mean conviction.
2. **Risk Overlay** (never flips trade direction — only abstains to `NO_EDGE` with `probability_up=None` and `expected_move_pct=None`):
   - **High-VIX Gate:** when `VIX >= 20`, requires unanimous `>= 3` agreeing alpha specialists with `0` opposing.
   - **CRO Risk Officer Veto:** blocks non-unanimous `BUY` calls when `Risk Analyst` is `BEARISH` with `conviction >= 4`, or blocks any directional trade when `veto_directional=True`.
   - **Cost-Hurdle Gate:** requires `|expected_move_pct| >= 2.5x` market round-trip cost (`0.375%` US / `1.00%` HKEX).

---

## 2. Complete 6-Wave Empirical Scorecard (`gemini-helium-medium`, `30` Disjoint Stocks, `1,032` Total Evaluations, `execution=next_open`, `15/40 bps`)

All historical backtests below use deterministic `temperature=0.0`, `use_lessons=False`, and `B=10,000` (`B=5,000` on Wave 0) date-clustered (`L=1`) / moving-block (`L=2`) bootstrap (`seed=42`). Across Waves 0–6 we evaluated **3 completely disjoint 10-ticker universes (`30` liquid US & HKEX stocks, `0` ticker overlap across all 3 universes)** plus controlled ablations and Track 2 live sealing (`112 + 80 + 132 + 132 + 180 + 160 + 60 + 160 + 16 = 1,032` real evaluations).

| Wave / Track | Scope & Sample (`N`) | Horizon | Primary Arm / Policy | Active Cov | Dir. Hit Rate | Net Excess (1x / 2x) | Rank IC | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Reference Report |
|---|---|---|---:|---:|---|---|---|---|---|---|
| **Wave 0** (Price-Only Baseline, 2026) | 8 tickers, 10 cutoffs (`80 U + 32 B = 112`) | `5d` | Full-Desk Baseline (`v1` val) | 96.2% | 40.3% (31/77) | -1.62% / n/a | -0.0973 | -3.76% (-1.08) | -14.03% (-2.57) | [real_backtest_helium_report.md](real_backtest_helium_report.md) |
| **Waves 2–3** (`U1`: 10 Orig Stocks, 2024–2026) | 10 tickers, 30 cutoffs (`280 U + 96 B 5d / 64 B 20d`) | `5d` | Full-Desk Baseline (`v2` val) | 76.1% | 44.1% (94/213) | -0.64% / -0.92% | -0.1000 | -0.07% (-0.01) | -18.24% (-0.54) | [backtest_campaign_report.md](backtest_campaign_report.md) |
| **Waves 2–3** (`U1`: 10 Orig Stocks, 2024–2026) | 10 tickers, 30 cutoffs (`280 U`) | `20d` | Baseline / Quorum / Overlay *(in-sample)* | 83.6% / 41.4% / 34.6% | 50.8% / 48.3% / 51.5% | +0.15% / -0.21% / +0.39% | +0.026 / -0.027 / +0.006 | +9.58% / +11.60% / +13.36% (+0.75) | -5.75% / -1.06% / +5.25% (+0.29) | [backtest_campaign_report.md](backtest_campaign_report.md) |
| **Wave 3** (Chief-Strategist LLM Ablation, 2025–2026) | 10 tickers, 20 cutoffs (`180` matched) | `20d` | Chief-LLM vs Rule-Based | 75.0% | 50.4% (68/135) | +0.26% / -0.02% | +0.0298 | +7.45% (+0.66) | +0.63% (+0.08) | [wave3_chief_llm_ablation_report.md](wave3_chief_llm_ablation_report.md) |
| **Wave 4–5B** (`U2` Track 1F Raw, `0/10` Overlap, v3val) | 10 new tickers, 12 cutoffs (`120 U + 40 B = 160`) | `20d` | Quorum / **Alpha-Risk-Overlay** *(Excerpts ON)* | 51.7% / 37.5% | 54.8% / 51.1% | -0.38% / -0.18% | +0.139 / **+0.255** | +5.66% (+0.48) / +2.12% (+0.22) | +3.87% (+0.34) / +1.94% (+0.21) | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Wave 5C** (Controlled Paired SEC Excerpts Causal Ablation) | 5 US tickers, 12 cutoffs (`60` OFF vs `60` ON pairs) | `20d` | **Excerpts OFF vs ON** (Quorum) | 50.0% vs 63.3% | **56.7% vs 44.7%** | **+0.82% vs -0.99%** (`ITT Δ -1.04%`) | **+0.241 vs +0.093** | **+10.83% (+0.61)** vs -1.14% | **+9.82% (+0.54)** vs -4.21% (`Overlay Δ -0.86%`) | [wave5_sec_excerpts_causal_ablation_report.md](wave5_sec_excerpts_causal_ablation_report.md) |
| **Wave 6 Track 1G** (**Locked-In Final Exam**, `U3`, `0/20` Overlap, ZERO Tuning) | 10 all-new tickers, 12 cutoffs (`120 U + 40 B = 160`) | `5d` | **Alpha-Risk-Overlay** / Baseline | 0.8% / 58.3% | 0.0% (0/1) / 52.9% | -2.68% / -0.08% | n/a / -0.0068 | -0.20% (-0.58) / -0.12% (-0.01) | -0.20% (-0.58) / -2.06% (-0.33) | [wave6_track1g_final_exam_report.md](wave6_track1g_final_exam_report.md) |
| **Wave 6 Track 1G** (**Locked-In Final Exam**, `U3`, `0/20` Overlap, ZERO Tuning) | 10 all-new tickers, 12 cutoffs (`120 U`) | `20d` | **Calibrated Quorum *(strict OOS)*** | 38.3% | **65.2% (30/46)** | **+1.44% / +1.18%** (`LOTO +0.96%`) | +0.0677 | **+14.52% (+1.78)** | **+14.98% (+1.48)** | [wave6_track1g_final_exam_report.md](wave6_track1g_final_exam_report.md) |
| **Wave 6 Track 1G** (**Locked-In Final Exam**, `U3`, `0/20` Overlap, ZERO Tuning) | 10 all-new tickers, 12 cutoffs (`120 U`) | `20d` | **Alpha-Risk-Overlay *(strict OOS)*** | 36.7% | **61.4% (27/44)** | **+1.61% / +1.34%** (`LOTO +0.95%`) | **+0.0735** | **+11.72% (+1.36)** | **+10.63% (+0.99)** | [wave6_track1g_final_exam_report.md](wave6_track1g_final_exam_report.md) |
| **Locked-In Structured-Only v2** (`U3 120` + `U2 Struct 120 = 240`, 20 Unseen Stocks) | 20 unseen tickers (`120 US + 120 HK`), 24 cutoffs | `20d` | **Quorum / Overlay** *(all 4 arms LOTO PASS)* | 41.7% / 35.4% | **64.0% / 58.8%** | **+1.05% / +0.87%** (`2x +0.79% / +0.62%`) | **+0.165 / +0.136** | **+27.81% (+1.93)** / +14.55% (+1.08) | **+27.56% (+1.75)** / +13.27% (+0.91) | [grand_30_ticker_master_report.md](grand_30_ticker_master_report.md) |
| **Grand 30-Ticker Canonical Pool** (`280 + 120 + 120 = 520`, 2024–2026) | 30 disjoint tickers (`260 US + 260 HK`), 51 cutoffs | `5d` | **Alpha-Risk-Overlay** | 4.8% | 44.0% (11/25) | +0.21% / -0.05% | +0.1300 | +0.11% (+0.06) | -0.29% (-0.10) | [grand_30_ticker_master_report.md](grand_30_ticker_master_report.md) |
| **Grand 30-Ticker Canonical Pool** (`280 + 120 + 120 = 520`, 2024–2026) | 30 disjoint tickers (`260 US + 260 HK`), 51 cutoffs | `20d` | **Alpha-Risk-Overlay** *(PASSES 30-Stock LOTO!)* | 35.8% | **53.8% (100/186)** | **+0.54% / +0.28%** (`LOTO +0.17%`) | **+0.0664** | **+29.69% (+1.27)** | **+18.57% (+0.76)** | [grand_30_ticker_master_report.md](grand_30_ticker_master_report.md) |
| **Grand 30-Ticker Baselines** (`N=520`, 51 cutoffs) | Full-Desk Baseline / Quorum / Single-LLM | `20d` | Baseline / Quorum / Single-LLM | 73.7% / 43.1% / 64.4% | 51.7% / 53.6% / 52.5% | +0.03% / +0.08% / +0.22% | +0.038 / +0.037 / +0.038 | +28.04% (+0.87) / +37.06% (+1.45) / +41.22% (+1.31) | +3.08% / +19.33% / +13.94% | [grand_30_ticker_master_report.md](grand_30_ticker_master_report.md) |
| **Grand 30-Ticker Market Benchmarks** (`N=520`, 51 cutoffs) | Equal-Weight B&H / Always-Bull / Prior-1W | `20d` | Passive & Momentum Baselines | 100.0% | n/a / 54.8% / 51.8% | 0.00% / +0.12% / +0.12% | n/a / n/a / +0.0706 | +65.07% (+1.26) / +68.46% (+1.03) / +62.01% (+1.28) | n/a / +68.46% (+1.03) / +37.58% (+0.82) | [grand_30_ticker_master_report.md](grand_30_ticker_master_report.md) |
| **Track 2 Prospective Live Ledger** (Week 1 Sealed) | 8 tickers, `as_of=2026-12-31` (`16` preds: 8 desk + 8 single) | `5d` & `20d` | Live Sealed (`next_open`, `head=52d4a4b7156e...`) | — | **Pending** (`0/16` settled) | Pending maturity | Pending | Pending | Pending | [prospective_ledger/PROSPECTIVE_REPORT.md](prospective_ledger/PROSPECTIVE_REPORT.md) |

### Key Architecture & Specialist Findings Across 3 Disjoint Universes (`U1 -> U2 -> U3`)

- **`Risk Analyst` CRO Reframing:** Permanently eliminated the v1 `0/280` (`0.0%`) short-only bias — `20d` `BUY` share rose to **`63.8%`** on U2 Track 1F and **`60.0%`** on U3 Track 1G (`55.0%` hit, `+1.08%` NetEx1x, **`+10.03%` L/O Sharpe `+1.26`**, **`+7.55%` L/S Sharpe `+0.83`** vs `-18.72%` L/S in v1).
- **`Value Analyst` High-P/E Short Guardrail:** Flipped `20d` `BUY` share from `20.2%` (`-16.79%` L/S in v1) to `88.9%` on U2 (`59.3%`, `+0.61%`) and `71.7%` on U3 Track 1G (`50.0%`, `+3.05%` L/O, `+0.04%` L/S; `83.3%` on `5d`).
- **Chief-Strategist LLM Ablation (Wave 3, `N=180`):** LLM synthesis did **not** beat deterministic synthesis (`5d`: `36.7%` vs `43.5%`, `McN p=0.625`; `20d`: `50.4%` vs `51.6%`, `McN p=0.625`), confirming deterministic governance (`Alpha-Risk-Overlay` / `Calibrated Quorum`) is higher-Sharpe and cheaper.
- **Wave 5 Controlled Paired SEC Excerpts Causal Ablation (`60/60` US Pairs + Validator v3 `47 -> 0` Hard Flags):** Injecting unfiltered management `8-K`/`10-Q` press-release prose **causally hurt `20d` performance across all 4 arms and all 4 specialists** (`Quorum ITT Δ -1.04% [-2.00%, -0.15%]`, `Δ L/S -14.03%`; `Baseline ITT Δ -1.25% [-2.63%, -0.16%]`, `Δ L/S -11.00%`; `Overlay` insulated >90% at `Δ L/S -0.86%`). **Keep `include_filing_excerpts=False` as default.**
- **Wave 6 Track 1G Locked-In Final Exam (`U3`, 10 All-New Stocks, `N=120`, ZERO Tuning):** Validated the locked-in Structured-Only v2 stack strictly out-of-sample on `20d` — **`Calibrated Quorum` `65.2% (30/46)`, `+1.44%` NetEx1x (`+1.18%` 2x), L/O `+14.52%` (Sharpe `+1.78`), L/S `+14.98%` (Sharpe `+1.48`), LOTO `+0.96%`** and **`Alpha-Risk-Overlay` `61.4% (27/44)`, `+1.61%` NetEx1x (`+1.34%` 2x), IC `+0.0735`, L/O `+11.72%` (Sharpe `+1.36`), L/S `+10.63%` (Sharpe `+0.99`), LOTO `+0.95%`** — with airtight blinding across all 4 arms (`Overlay` `69.2%` U vs `69.2%` B, `McN=0/0, p=1.0000`).

---

## 3. Radical Scientific Honesty Box

> [!IMPORTANT]
> **What the 30-Stock, 1,032-Evaluation Campaign Actually Proves — And What It Does NOT Prove:**
>
> 1. **5-Trading-Day (`5d`) Horizon Is Conclusively Noise:** Across `520` unblinded cells (`30` stocks, `2024–2026`), every active LLM arm loses money after frictions on `5d` (`Baseline -24.15%` L/S, `Single-LLM -20.27%` L/S, `Quorum -5.21%` L/S). `Alpha-Risk-Overlay` protects capital (`-0.29%` L/S, `+0.21%` NetEx1x) only by abstaining on **`95.2%`** of `5d` cells (`99.2%` on Track 1G). **Do not trade 5d directional signals.**
> 2. **20-Trading-Day (`20d`) `Alpha-Risk-Overlay` Passes Grand 30-Stock LOTO With Zero Memorization Advantage:** Across all 30 disjoint stocks (`N=520`, `51` cutoffs), `Alpha-Risk-Overlay` ranks **#1 among all LLM arms** on `20d` hit rate (`53.8%`, `100/186`), Net Excess (**`+0.54%` 1x / `+0.28%` 2x**), and Spearman Rank IC (**`+0.0664`**), delivers L/O Sharpe **`+1.27`** (ahead of Benchmark B&H `+1.26` and Always-Bullish `+1.03`), L/S `+18.57%` (Sharpe `+0.76`), **survives Grand 30-Stock LOTO drop-`NVDA`** (`17/29` active tickers positive, LOTO Hit `52.9%`, LOTO NetEx1x **`+0.17%`** — the **only** Full-Desk arm to pass), and exhibits **zero blinding memorization gap** across `144` matched `20d` pairs (`55.6%` U vs `58.3%` B, `Δ=-2.8%`, `McN=0/1, p=1.0000`, `NO_MEMORIZATION_ADVANTAGE_DETECTED`). Under the locked-in Structured-Only v2 config (`N=240`, 20 unseen stocks), **all 4 arms pass LOTO**, with `Calibrated Quorum` achieving `64.0%`, `+1.05%` NetEx1x (`+0.79%` 2x), IC `+0.1653`, L/O `+27.81%` (Sharpe `+1.93`), and L/S `+27.56%` (Sharpe `+1.75`, MaxDD `4.79%`).
> 3. **Honest Statistical & Robustness Limits (Why We Still Do Not Declare "Proven Alpha"):**
>    - **No Primary `20d` `p < 0.05`:** Grand 30-Ticker (`N=520`) `Alpha-Risk-Overlay` Net Excess (`+0.54%`, `Eff N=136.85`) is `L1 p=0.1835 / L2 p=0.1720`; pre-registered Track 1G (`N=120`) is `p=0.1371` (Overlay) / `p=0.1394` (Quorum); combined Structured-v2 (`N=240`) Quorum reaches `L1 p=0.0834 / L2 p=0.0925` (marginal at 10%, not 5%, and pools 120 pre-registered + 120 post-ablation reconstructed cells).
>    - **Negative Brier Skill Scores (`BSS = -0.024` to `-0.147`):** Raw LLM `probability_up` estimates are under-calibrated vs climatology; use equal-weight or volatility-scaled sizing rather than Kelly sizing.
>    - **Grand `2x` LOTO & Pooled HKEX `40 bps` Sensitivity:** While Structured-v2 (`N=240`) and Track 1G (`N=120`) survive LOTO at **both `1x` and `2x`** frictions and turn positive on HKEX (`Quorum +1.08%`, `Overlay +1.52%`), pooled Grand `520` `Alpha-Risk-Overlay` LOTO NetEx slips from `+0.17%` (`1x`) to **`-0.10%` (`2x`)** and pooled HKEX NetEx is `-0.03%` (`1x`) due to U1 v1 drag.
>    - **Crisis Abstention & Bull-Market Cash Drag:** Under `VIX >= 20` (`N=106`), `Alpha-Risk-Overlay` abstains `91.5%` of periods (preventing `Quorum`'s `-1.28%` bleed), causing `64.2%` overall cash drag (`+29.69%` L/O vs `+65.07%` passive `2800.HK/SPY` B&H across 51 periods, despite matching/beating Sharpe `+1.27` vs `+1.26`).
>    - **Track 2 Prospective Live Ledger Still Pending (`0/16`):** True live production sign-off requires accumulating `>= 30` effective settled prospective `20d` weeks in `evals/prospective_ledger/`.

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
