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
| **US PIT Fundamentals (SEC XBRL)** | `data_sources/pit_fundamentals.py` | Filters SEC EDGAR `companyfacts` strictly by `filed <= cutoff` (never `period_end`), computes split-consistent TTM EPS & PIT P/E across forward splits (e.g., 10:1 NVDA split), and attaches PIT `8-K`/`10-Q`/`10-K` filing excerpts strictly `<= cutoff`. |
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

## 2. Complete 5-Wave Empirical Scorecard (`gemini-helium-medium`, `872` Total Evaluations, `execution=next_open`, `15/40 bps`)

All historical backtests below use deterministic `temperature=0.0`, `use_lessons=False`, and `B=10,000` (`B=5,000` on Wave 0) date-clustered (`L=1`) / moving-block (`L=2`) bootstrap (`seed=42`).

| Wave / Track | Scope & Sample (`N`) | Horizon | Primary Arm / Policy | Active Cov | Dir. Hit Rate | Net Excess (1x / 2x) | Rank IC | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Reference Report |
|---|---|---|---:|---:|---|---|---|---|---|---|
| **Wave 0** (Price-Only Baseline, 2026) | 8 tickers, 10 cutoffs (`80 U + 32 B = 112`) | `5d` | Full-Desk Baseline (`v1` val) | 96.2% | 40.3% (31/77) | -1.62% / n/a | -0.0973 | -3.76% (-1.08) | -14.03% (-2.57) | [real_backtest_helium_report.md](real_backtest_helium_report.md) |
| **Waves 2–3** (Multi-Modal 3-Yr Original 10 Tickers, 2024–2026) | 10 tickers, 30 cutoffs (`280 U + 96 B 5d / 64 B 20d`) | `5d` | Full-Desk Baseline (`v2` val) | 76.1% | 44.1% (94/213) | -0.64% / -0.92% | -0.1000 | -0.07% (-0.01) | -18.24% (-0.54) | [backtest_campaign_report.md](backtest_campaign_report.md) |
| **Waves 2–3** (Multi-Modal 3-Yr Original 10 Tickers, 2024–2026) | 10 tickers, 30 cutoffs (`280 U`) | `20d` | Full-Desk Baseline | 83.6% | 50.8% (119/234) | +0.15% / -0.12% | +0.0263 | +9.58% (+0.43) | -5.75% (-0.17) | [backtest_campaign_report.md](backtest_campaign_report.md) |
| **Waves 2–3** (Multi-Modal 3-Yr Original 10 Tickers, 2024–2026) | 10 tickers, 30 cutoffs (`280 U`) | `20d` | Calibrated Quorum | 41.4% | 48.3% (56/116) | -0.21% / -0.49% | -0.0274 | +11.60% (+0.62) | -1.06% (-0.02) | [backtest_campaign_report.md](backtest_campaign_report.md) |
| **Waves 2–3** (Retrospective In-Sample Diagnostic) | 10 tickers, 30 cutoffs (`280 U`) | `20d` | Alpha-Risk-Overlay *(in-sample)* | 34.6% | 51.5% (50/97) | +0.39% / +0.13% | +0.0064 | +13.36% (+0.75) | +5.25% (+0.29) | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Wave 3** (Chief-Strategist LLM Ablation, 2025–2026) | 10 tickers, 20 cutoffs (`180` matched) | `5d` | Chief-LLM vs Rule-Based | 27.2% | 36.7% (18/49) | -1.21% / -1.50% | -0.1233 | -0.99% (-1.61) | -6.24% (-0.55) | [wave3_chief_llm_ablation_report.md](wave3_chief_llm_ablation_report.md) |
| **Wave 3** (Chief-Strategist LLM Ablation, 2025–2026) | 10 tickers, 20 cutoffs (`180` matched) | `20d` | Chief-LLM vs Rule-Based | 75.0% | 50.4% (68/135) | +0.26% / -0.02% | +0.0298 | +7.45% (+0.66) | +0.63% (+0.08) | [wave3_chief_llm_ablation_report.md](wave3_chief_llm_ablation_report.md) |
| **Wave 4 Track 1F** (Completely Unseen 10 Tickers, `0/10` Overlap) | 10 new tickers, 12 cutoffs (`120 U + 40 B = 160`) | `5d` | **Alpha-Risk-Overlay *(strict OOS)*** | 4.2% | 40.0% (2/5) | +0.42% / +0.17% | -0.1000 | -0.28% (-0.46) | +0.25% (+0.22) | [wave4_track1f_unseen_universe_report.md](wave4_track1f_unseen_universe_report.md) |
| **Wave 4 Track 1F** (Completely Unseen 10 Tickers, `0/10` Overlap) | 10 new tickers, 12 cutoffs (`120 U`) | `20d` | **Alpha-Risk-Overlay *(strict OOS)*** | 30.8% | **54.0% (20/37)** | -0.08% / -0.34% | **+0.1964** | **+2.98% (+0.33)** | **+2.80% (+0.33)** | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Grand 20-Ticker Pool** (`280 + 120 = 400`, 2024–2026) | 20 tickers (`200 US + 200 HK`), 42 cutoffs | `5d` | **Alpha-Risk-Overlay** | 5.8% | 47.8% (11/23) | **+0.45% / +0.18%** | **+0.1028** | +0.56% (+0.31) | +0.24% (+0.09) | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Grand 20-Ticker Pool** (`280 + 120 = 400`, 2024–2026) | 20 tickers (`200 US + 200 HK`), 42 cutoffs | `20d` | **Alpha-Risk-Overlay** | 33.5% | **52.2% (70/134)** | **+0.26% / -0.00%** | **+0.0517** | **+16.75% (+0.83)** | **+8.20% (+0.40)** | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Grand 20-Ticker Baselines** (`N=400`, 42 cutoffs) | Full-Desk Baseline / Quorum / Single-LLM | `20d` | Baseline / Quorum / Single-LLM | 78.8% / 40.8% / 67.2% | 50.8% / 49.7% / 51.3% | -0.13% / -0.29% / +0.12% | +0.031 / +0.012 / +0.028 | +8.53% (+0.34) / +16.91% (+0.76) / +19.84% (+0.77) | -10.12% / +1.90% / -0.30% | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Grand 20-Ticker Market Benchmarks** (`N=400`, 42 cutoffs) | Equal-Weight B&H / Always-Bull / Prior-1W | `20d` | Passive & Momentum Baselines | 100.0% | n/a / 52.0% / 49.9% | 0.00% / +0.17% / -0.01% | n/a / n/a / +0.0285 | +27.84% (+0.74) / +31.78% (+0.61) / +30.49% (+0.80) | n/a / +31.78% (+0.61) / +15.88% (+0.43) | [wave4_architecture_upgrade_comparison.md](wave4_architecture_upgrade_comparison.md) |
| **Wave 5B–5C** (Controlled Paired SEC Excerpts Causal Ablation + Validator v3 `47 -> 0` Hard Flags) | 5 US tickers, 12 cutoffs (`60` ON vs `60` OFF matched pairs; `872` total evals across 5 waves) | `20d` | **Excerpts OFF vs ON** (Quorum / Base / Overlay) | 50.0% vs 63.3% (Quorum) | **56.7% vs 44.7%** (Quorum) | **+0.82% vs -0.99%** (ITT Δ -1.04% `[-2.00%, -0.15%]`) | **+0.241 vs +0.093** | **+10.83% (+0.61)** vs -1.14% | **+9.82% (+0.54)** vs -4.21% (`Overlay Δ -0.86%`) | [wave5_sec_excerpts_causal_ablation_report.md](wave5_sec_excerpts_causal_ablation_report.md) |
| **Track 2 Prospective Live Ledger** (Week 1 Sealed) | 8 tickers, `as_of=2026-12-31` (`16` preds: 8 desk + 8 single) | `5d` & `20d` | Live Sealed (`next_open`, `head=52d4a4b7156e...`) | — | **Pending** (`0/16` settled) | Pending maturity | Pending | Pending | Pending | [prospective_ledger/PROSPECTIVE_REPORT.md](prospective_ledger/PROSPECTIVE_REPORT.md) |

### Wave 4A Specialist Upgrade Verification (`v1 N=280` vs Unseen Track 1F `N=120`)

- **`Risk Analyst` CRO Reframing:** Eliminated the structural `0/280` (`0.0%`) short-only bias — `BUY` share of directional calls rose to **`40.4%` (`23/57`) on `5d`** and **`63.8%` (`30/47`) on `20d`**, reducing standalone `20d` L/S drag from `-18.72%` to `-2.52%`.
- **`Value Analyst` High-P/E Short Guardrail:** Reduced `20d` `SELL` calls from `79/99` (`-16.79%` L/S, `-1.69%` NetEx) to `3/27` (`88.9%` BUY), making `Value Analyst` the **#1 standalone specialist on unseen Track 1F** (`59.3% (16/27)`, `+0.61%` NetEx1x, `+3.49%` L/O, `+2.68%` L/S).
- **Chief-Strategist LLM Ablation (Wave 3, `N=180`):** LLM synthesis did **not** beat deterministic synthesis on either `5d` (`36.7%` vs `43.5%`, `McN p=0.625`) or `20d` (`50.4%` vs `51.6%`, `McN p=0.625`), confirming that deterministic role separation (`Alpha-Risk-Overlay`) is both higher-Sharpe and cheaper than an extra LLM verdict pass.
- **Wave 5 Controlled Paired SEC Excerpts Causal Ablation (`60/60` US Post-Earnings Pairs + Validator v3 `47 -> 0` Hard Flags):** Injecting unfiltered management `8-K`/`10-Q` press-release prose **causally hurt `20d` performance across all 4 arms and all 4 specialists** (significant negative ITT Δ Net Excess on Quorum `-1.04% [-2.00%, -0.15%]`, `Δ L/S -14.03%`, and Baseline `-1.25% [-2.63%, -0.16%]`, `Δ L/S -11.00%`; `Alpha-Risk-Overlay` insulated >90% of the damage at `Δ L/S -0.86%`). Pure structured XBRL + technicals + macro (`Excerpts OFF`) outperformed `SPY` (`+3.69%`) across Quorum (`+9.82%` L/S, `56.7%`, IC `+0.2414`), Baseline (`+6.13%`), and Single-LLM (`+4.93%`). **Keep `include_filing_excerpts=False` as default for directional pipelines**; Validator v3 eliminated `47 -> 0` Track 1F hard flags (`89.2%` clean pass, `41` quarterly EPS verified).

---

## 3. Radical Scientific Honesty Box

> [!IMPORTANT]
> **What the Data Actually Proves — And What It Does NOT Prove:**
>
> 1. **5-Trading-Day (`5d`) Horizon Is Noise:** Across 400 unblinded multi-modal cells (`2024–2026`), every active LLM arm loses money after frictions on `5d` (`Baseline -23.54%` L/S, `Single-LLM -20.42%` L/S, `Quorum -4.83%` L/S). `Alpha-Risk-Overlay` preserves capital on `5d` (`+0.24%` L/S, `+0.45%` NetEx1x) primarily by abstaining on **`94.2%`** of setups (`23/400` active calls). Do **not** deploy MarketPulse as a 5-day directional signal engine.
> 2. **20-Trading-Day (`20d`) `Alpha-Risk-Overlay` Leads Every Evaluated Arm — With Clean Blinding:** Across the Grand 20-Ticker pool (`N=400`, `20` liquid US+HKEX stocks, `42` cutoffs), `Alpha-Risk-Overlay` ranks **#1 among all LLM arms** on `20d` hit rate (`52.2%`, `70/134`), Net Excess (`+0.26%`), Spearman Rank IC (**`+0.0517`**), L/S return (**`+8.20%`**, Sharpe `+0.40`, `+18.32%` above Baseline `-10.12%`), and L/O Sharpe (**`+0.83`**, ahead of Benchmark B&H `+0.74`, Always-Bullish `+0.61`, Prior-1W `+0.80`, and Single-LLM `+0.77`), while **eliminating the 20d blinding memorization gap** (`55.0%` unblinded vs `60.0%` blinded across `N=104` matched pairs, `McN=0/1, p=1.0000`, `NO_MEMORIZATION_ADVANTAGE_DETECTED`, versus `Calibrated Quorum`'s `54.4%` vs `43.9%` gap). On strictly unseen Track 1F (`N=120`, where Benchmark B&H fell `-2.25%`), `Alpha-Risk-Overlay` generalized cleanly (`54.0%`, IC `+0.1964`, `+2.98%` L/O, `+2.80%` L/S).
> 3. **Honest Statistical & Robustness Limits (Why We Do Not Claim Proven Alpha Yet):**
>    - **Statistical Power Limit (`p ≈ 0.35`):** Grand 20-Ticker `20d` Net Excess (`+0.26%`, `Eff N = 102.27`) does **not** achieve `p < 0.05` (`L1 p=0.3458`, `L2 p=0.3550`). True out-of-sample proof requires accumulating settled Track 2 prospective weeks (`effective_n >= 30`).
>    - **`2x` Stressed Friction Breakeven:** Doubling round-trip costs (`30 bps` US / `80 bps` HKEX) reduces Grand `20d` `Alpha-Risk-Overlay` Net Excess from `+0.26%` to **`-0.00%`** (breakeven).
>    - **Leave-One-Ticker-Out (`NVDA`) Sensitivity:** Although `11/19` active tickers (`57.9%`) had positive `20d` Net Excess, dropping the top single contributor `NVDA` (`+71.59%` total net excess) pulls Grand `20d` LOTO Net Excess from `+0.26%` to **`-0.31%`** (`alpha_survives_drop_top_ticker=False`).
>    - **Cash Drag in Bull Markets:** Because `Alpha-Risk-Overlay` sits in cash `66.5%` of periods (`93.0%` abstention under `VIX >= 20`), raw compounded `20d` return (`+16.75%` L/O) trails fully invested passive `2800.HK/SPY` B&H (`+27.84%`) despite higher risk-adjusted Sharpe (`+0.83` vs `+0.74`).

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
