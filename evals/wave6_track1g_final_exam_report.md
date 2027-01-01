# MarketPulse Institutional Backtest Report — gemini-helium-medium

> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.

> Generated: `2027-01-01T07:15:12+00:00` · `git_sha=5f99a8b1f1c1` · `execution=next_open` · `frictions=15 bps US / 40 bps HKEX` · `bootstrap B=10000` (`block_L=2`, `seed=42`)

> Universe (10): `0016.HK, 0883.HK, 0939.HK, 2318.HK, 9999.HK, AXP, JNJ, LMT, META, PG` · Cutoffs (12): `2024-01-26, 2024-04-26, 2024-07-26, 2024-10-25, 2025-01-24, 2025-04-25, 2025-07-25, 2025-10-24, 2026-01-23, 2026-04-24, 2026-07-24, 2026-10-23`

## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability

| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 120 | 120 | 0 | 0 | 40.8% | 58.3% | 46.9 | 52.9% (37/70) | 30.8% | 50.8% | +2.0% | [41.3%, 64.1%] | 0.720 | 0.341 | -0.08% |
| Single-LLM (Track 1B Unblinded) | 120 | 120 | 0 | 0 | 14.2% | 17.5% | 57.62 | 57.1% (12/21) | 36.7% | 50.8% | +6.3% | [36.5%, 75.5%] | 0.664 | 0.393 | -1.13% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 42.5% | 55.0% | 15.35 | 36.4% (8/22) | 20.0% | 55.0% | -18.6% | [19.7%, 57.0%] | 0.286 | 0.286 | +0.00% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 5.0% | 25.0% | 20.5 | 30.0% (3/10) | 35.0% | 55.0% | -25.0% | [10.8%, 60.3%] | 0.344 | 0.749 | +0.20% |
| Always-Bullish Baseline | 120 | 120 | 0 | 0 | 0.0% | 100.0% | 63.16 | 50.8% (61/120) | 50.8% | 50.8% | +0.0% | [42.0%, 59.6%] | 0.927 | 1.000 | +0.10% |
| Prior-1W Momentum Baseline | 120 | 120 | 0 | 0 | 0.0% | 100.0% | 63.16 | 52.5% (63/120) | 52.5% | 50.8% | +1.7% | [43.6%, 61.2%] | 0.648 | 0.784 | +0.11% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 120 | 120 | 0 | 0 | 28.3% | 2.5% | 51.14 | 33.3% (1/3) | 29.2% | 50.8% | -17.5% | [6.2%, 79.2%] | 1.000 | 1.000 | -3.06% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 40 | 40 | 0 | 0 | 22.5% | 7.5% | 18.21 | 0.0% (0/3) | 30.0% | 55.0% | -55.0% | [0.0%, 56.1%] | 0.250 | n/a | -1.81% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 120 | 120 | 0 | 0 | 99.2% | 0.8% | 1.0 | 0.0% (0/1) | 0.0% | 50.8% | -50.8% | [0.0%, 79.3%] | 1.000 | n/a | -2.68% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 40 | 40 | 0 | 0 | 92.5% | 7.5% | 3.0 | 0.0% (0/3) | 0.0% | 55.0% | -55.0% | [0.0%, 56.1%] | 0.250 | n/a | -1.81% |

## 2. Date-Clustered & Moving-Block Bootstrap Significance

| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | +5.7% | [-16.9%, +27.9%] | 0.3262 | 0.6523 | 12 (70) |
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | +5.7% | [-13.8%, +24.2%] | 0.3482 | 0.6963 | 12 (70) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -0.08% | [-0.72%, +0.61%] | 0.5859 | 0.8283 | 12 (70) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -0.08% | [-0.83%, +0.61%] | 0.6257 | 0.7487 | 12 (70) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | +9.5% | [-15.8%, +42.9%] | 0.2896 | 0.5791 | 10 (21) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | +9.5% | [-11.6%, +53.8%] | 0.2725 | 0.5449 | 10 (21) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -1.13% | [-2.83%, -0.06%] | 0.9842 | 0.0318 | 10 (21) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -1.13% | [-2.82%, -0.03%] | 0.9804 | 0.0394 | 10 (21) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -13.6% | [-30.8%, +11.1%] | 0.9088 | 0.3804 | 4 (22) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -13.6% | [-18.2%, +11.1%] | 0.8901 | 0.6535 | 4 (22) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | +0.00% | [-0.62%, +0.63%] | 0.4461 | 0.8921 | 4 (22) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | +0.00% | [-0.62%, +0.63%] | 0.3405 | 0.6809 | 4 (22) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -10.0% | [-60.0%, +40.0%] | 0.6935 | 0.7987 | 4 (10) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -10.0% | [-20.0%, +40.0%] | 0.4492 | 0.8983 | 4 (10) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | +0.20% | [-1.62%, +2.64%] | 0.4249 | 0.8497 | 4 (10) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | +0.20% | [-1.54%, +1.94%] | 0.1048 | 0.2096 | 4 (10) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 12 (120) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 12 (120) |
| Always-Bullish Baseline | Net Excess Return | Cluster (L=1) | +0.10% | [-0.64%, +0.87%] | 0.4124 | 0.8247 | 12 (120) |
| Always-Bullish Baseline | Net Excess Return | Block (L=2) | +0.10% | [-0.67%, +0.71%] | 0.4706 | 0.9411 | 12 (120) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +1.7% | [-10.8%, +14.2%] | 0.4300 | 0.8599 | 12 (120) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Block (L=2) | +1.7% | [-7.5%, +13.3%] | 0.3844 | 0.7687 | 12 (120) |
| Prior-1W Momentum Baseline | Net Excess Return | Cluster (L=1) | +0.11% | [-0.55%, +0.83%] | 0.3840 | 0.7679 | 12 (120) |
| Prior-1W Momentum Baseline | Net Excess Return | Block (L=2) | +0.11% | [-0.51%, +0.51%] | 0.4750 | 0.9499 | 12 (120) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [-100.0%, +100.0%] | 0.6277 | 1.0000 | 3 (3) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +66.7%] | 0.2472 | 0.4944 | 3 (3) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Cluster (L=1) | -3.06% | [-5.89%, -0.62%] | 1.0000 | 0.0002 | 3 (3) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Block (L=2) | -3.06% | [-3.06%, -1.31%] | 1.0000 | 0.0002 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Cluster (L=1) | -1.81% | [-2.68%, -1.10%] | 1.0000 | 0.0002 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Block (L=2) | -1.81% | [-2.34%, -1.47%] | 1.0000 | 0.0002 | 3 (3) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | n/a | n/a | n/a | 1 (1) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | n/a | n/a | n/a | 1 (1) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | -2.68% | n/a | n/a | n/a | 1 (1) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | -2.68% | n/a | n/a | n/a | 1 (1) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | -1.81% | [-2.68%, -1.10%] | 1.0000 | 0.0002 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | -1.81% | [-2.34%, -1.47%] | 1.0000 | 0.0002 | 3 (3) |

## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR

| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 120 | -0.0068 | 0.9409 | 12 | -0.0098 | 0.3468 | -0.028 | 58.3% |
| Single-LLM (Track 1B Unblinded) | 120 | +0.0110 | 0.9048 | 12 | -0.0323 | 0.3523 | -0.092 | 58.3% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | -0.3176 | 0.0458 | 4 | -0.2897 | 0.2823 | -1.026 | 0.0% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | -0.3824 | 0.0149 | 4 | -0.3290 | 0.3190 | -1.031 | 25.0% |
| Always-Bullish Baseline | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Prior-1W Momentum Baseline | 120 | +0.1433 | 0.1185 | 12 | +0.1062 | 0.2670 | +0.398 | 66.7% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 86 | +0.0105 | 0.9234 | 10 | -0.0103 | 0.3839 | -0.027 | 50.0% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 31 | -0.4892 | 0.0052 | 4 | -0.4097 | 0.2035 | -2.013 | 0.0% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 1 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 3 | -1.0000 | 0.0000 | 0 | n/a | n/a | n/a | n/a |

## 4. Probability Calibration & Brier Skill Score

| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 120 | 0.2518 | 0.2499 | -0.0075 | 0.0175 | n/a (0) | 0.49 / 0.51 (120) | n/a (0) |
| Single-LLM (Track 1B Unblinded) | 120 | 0.2508 | 0.2499 | -0.0035 | 0.0175 | 0.38 / 0.50 (4) | 0.49 / 0.51 (116) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 0.2604 | 0.2475 | -0.0521 | 0.0473 | n/a (0) | 0.50 / 0.55 (40) | n/a (0) |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 0.2634 | 0.2475 | -0.0642 | 0.0460 | n/a (0) | 0.50 / 0.55 (40) | n/a (0) |
| Always-Bullish Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Prior-1W Momentum Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 86 | 0.2498 | 0.2488 | -0.0041 | 0.0325 | n/a (0) | 0.50 / 0.47 (86) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 31 | 0.2648 | 0.2497 | -0.0603 | 0.0168 | n/a (0) | 0.50 / 0.48 (31) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 1 | 0.3306 | 0.0000 | n/a | 0.5750 | n/a (0) | 0.57 / 0.00 (1) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 3 | 0.3523 | 0.0000 | n/a | 0.5933 | n/a (0) | 0.58 / 0.00 (2) | 0.61 / 0.00 (1) |

## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)

| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 61.1% / +1.47% (18) | 51.3% / -0.19% (37) | 43.8% / -1.47% (16) | -0.121 | -0.234 | False |
| Single-LLM (Track 1B Unblinded) | 42.3% / -0.81% (97) | 50.0% / -1.94% (6) | n/a (0) | +0.037 | -0.174 | True |
| Full-Desk (Track 1A Blinded --anonymize) | 42.9% / +0.27% (7) | 33.3% / -0.35% (12) | 25.0% / +0.66% (4) | -0.136 | -0.087 | False |
| Single-LLM (Track 1A Blinded --anonymize) | 39.4% / +0.60% (33) | 25.0% / +0.02% (4) | 0.0% / -1.10% (1) | -0.140 | -0.348 | False |
| Always-Bullish Baseline | n/a (0) | 50.8% / +0.10% (120) | n/a (0) | n/a | n/a | None |
| Prior-1W Momentum Baseline | n/a (0) | 52.5% / +0.11% (120) | n/a (0) | n/a | n/a | None |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 41.0% / n/a (83) | 33.3% / -3.06% (3) | n/a (0) | -0.029 | n/a | False |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 42.9% / n/a (28) | 0.0% / -2.17% (2) | 0.0% / -1.10% (1) | -0.260 | +0.866 | False |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | n/a (0) | 0.0% / -2.68% (1) | n/a (0) | n/a | n/a | None |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | n/a (0) | 0.0% / -2.68% (1) | 0.0% / -1.38% (2) | n/a | +0.866 | False |

## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)

| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Long-Only (L/O) | 12 | -0.12% | -0.015 | 2.27% | 23 | 24.8 bps | +0.05% | -0.020 |
| Full-Desk (Track 1B Unblinded) | Long/Short (L/S) | 12 | -2.06% | -0.327 | 4.45% | 70 | 25.0 bps | -1.89% | -0.160 |
| Equal-Weighted Benchmark | B&H (2800.HK/SPY) | 12 | -0.17% | +0.010 | 5.75% | 0 | 0.0 bps | +0.00% | n/a |
| Single-LLM (Track 1B Unblinded) | Long-Only (L/O) | 12 | +0.85% | +0.463 | 0.31% | 5 | 25.0 bps | +1.02% | +0.049 |
| Single-LLM (Track 1B Unblinded) | Long/Short (L/S) | 12 | -0.77% | -0.330 | 1.57% | 21 | 25.7 bps | -0.60% | -0.062 |
| Full-Desk (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | -0.28% | -0.248 | 0.68% | 10 | 15.0 bps | -6.31% | -1.427 |
| Full-Desk (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -2.73% | -1.061 | 2.73% | 22 | 25.2 bps | -8.76% | -1.369 |
| Single-LLM (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | +0.00% | +0.002 | 0.37% | 5 | 15.0 bps | -6.03% | -1.112 |
| Single-LLM (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -1.11% | -0.398 | 1.28% | 10 | 27.5 bps | -7.14% | -1.075 |
| Always-Bullish Baseline | Long-Only (L/O) | 12 | +1.14% | +0.118 | 5.74% | 120 | 27.5 bps | +1.31% | +0.141 |
| Always-Bullish Baseline | Long/Short (L/S) | 12 | +1.14% | +0.118 | 5.74% | 120 | 27.5 bps | +1.31% | +0.141 |
| Prior-1W Momentum Baseline | Long-Only (L/O) | 12 | +2.82% | +0.350 | 3.25% | 71 | 28.0 bps | +2.99% | +0.256 |
| Prior-1W Momentum Baseline | Long/Short (L/S) | 12 | +1.78% | +0.269 | 2.33% | 120 | 27.5 bps | +1.95% | +0.123 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long-Only (L/O) | 12 | -0.20% | -0.578 | 0.20% | 1 | 15.0 bps | -0.03% | -0.024 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long/Short (L/S) | 12 | -0.77% | -0.609 | 0.77% | 3 | 23.3 bps | -0.61% | -0.063 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long-Only (L/O) | 4 | -0.46% | -1.353 | 0.46% | 3 | 15.0 bps | -6.49% | -1.312 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long/Short (L/S) | 4 | -0.46% | -1.353 | 0.46% | 3 | 15.0 bps | -6.49% | -1.312 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long-Only (L/O) | 12 | -0.20% | -0.578 | 0.20% | 1 | 15.0 bps | -0.03% | -0.024 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long/Short (L/S) | 12 | -0.20% | -0.578 | 0.20% | 1 | 15.0 bps | -0.03% | -0.024 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long-Only (L/O) | 4 | -0.46% | -1.353 | 0.46% | 3 | 15.0 bps | -6.49% | -1.312 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long/Short (L/S) | 4 | -0.46% | -1.353 | 0.46% | 3 | 15.0 bps | -6.49% | -1.312 |

## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Unblinded) vs Single-LLM (Unblinded) | 120 | 63 | 47.6% | 44.4% | +3.2% | 9/7 (p=0.8036) | [-7.7%, +13.1%] | +0.00% [+0.00%, +0.00%] | 25.8% | 0.0% | — |
| Full-Desk (Unblinded) vs Always-Bullish | 120 | 71 | 52.1% | 47.9% | +4.2% | 25/22 (p=0.7709) | [-18.8%, +27.4%] | -0.29% [-1.95%, +1.34%] | 19.2% | 67.1% | — |
| Full-Desk (Unblinded) vs Prior-1W Momentum | 120 | 71 | 52.1% | 54.9% | -2.8% | 17/19 (p=0.8679) | [-16.1%, +12.3%] | -0.43% [-1.55%, +0.70%] | 29.2% | 50.0% | — |
| Single-LLM (Unblinded) vs Always-Bullish | 120 | 103 | 42.7% | 50.5% | -7.8% | 28/36 (p=0.3817) | [-25.5%, +8.4%] | -2.49% [-5.39%, +0.13%] | 4.2% | 76.2% | — |
| Single-LLM (Unblinded) vs Prior-1W Momentum | 120 | 103 | 42.7% | 54.4% | -11.7% | 23/35 (p=0.1480) | [-26.3%, +3.4%] | -1.94% [-4.72%, +0.30%] | 9.2% | 47.6% | — |
| Full-Desk (Blinded) vs Single-LLM (Blinded) | 40 | 22 | 36.4% | 31.8% | +4.5% | 3/2 (p=1.0000) | [-22.2%, +23.1%] | +0.00% [+0.00%, +0.00%] | 30.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Full-Desk Baseline (Unblinded) | 120 | 1 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | n/a | +0.00% n/a | 41.7% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Calibrated Quorum (Unblinded) | 120 | 1 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | n/a | +0.00% n/a | 29.2% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Single-LLM (Unblinded) | 120 | 1 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | n/a | +0.00% n/a | 15.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Always-Bullish | 120 | 1 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | n/a | +0.00% n/a | 0.8% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Prior-1W Momentum | 120 | 1 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | n/a | +0.00% n/a | 0.8% | 0.0% | — |
| Alpha-Risk-Overlay (Blinded) vs Single-LLM (Blinded) | 40 | 3 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 12.5% | 0.0% | — |
| Full-Desk (Unblinded) vs Full-Desk (Blinded) | 40 | 14 | 57.1% | 42.9% | +14.3% | 2/0 (p=0.5000) | [+0.0%, +25.0%] | +0.20% [+0.00%, +0.39%] | 55.0% | 15.4% | POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT |
| Single-LLM (Unblinded) vs Single-LLM (Blinded) | 40 | 32 | 37.5% | 40.6% | -3.1% | 1/2 (p=1.0000) | [-8.1%, +0.0%] | +0.00% [+0.00%, +0.00%] | 65.0% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Alpha-Risk-Overlay (Unblinded) vs Alpha-Risk-Overlay (Blinded) | 40 | 1 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | n/a | +0.00% n/a | 95.0% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |

## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit

| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 83.3% | 6.7% | 23 (9) | 100.0% | 0.0% | none |
| Single-LLM (Track 1B Unblinded) | 99.2% | 0.0% | 1 (0) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize) | 87.5% | 2.5% | 6 (1) | 100.0% | 0.0% | none |
| Single-LLM (Track 1A Blinded --anonymize) | 100.0% | 0.0% | 0 (0) | 100.0% | 0.0% | none |
| Always-Bullish Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Prior-1W Momentum Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 83.3% | 6.7% | 23 (9) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 87.5% | 2.5% | 6 (1) | 100.0% | 0.0% | none |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 83.3% | 6.7% | 23 (9) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 87.5% | 2.5% | 6 (1) | 100.0% | 0.0% | none |

### Specialist Votes — Full-Desk (Track 1B Unblinded)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 120 | 0 | 1.7% | 39 | 46.2% | -0.98% | 93.3% | 0 |
| Risk Analyst | 120 | 0 | 12.5% | 34 | 41.2% | -0.81% | 93.3% | 0 |
| Supply Chain Analyst | 120 | 0 | 3.3% | 13 | 38.5% | -1.46% | 95.8% | 0 |
| Value Analyst | 120 | 0 | 65.0% | 18 | 83.3% | +1.09% | 98.3% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 0.0% | 17 | 29.4% | +0.16% | 95.0% | 0 |
| Risk Analyst | 40 | 0 | 0.0% | 5 | 40.0% | +0.21% | 95.0% | 0 |
| Supply Chain Analyst | 40 | 0 | 7.5% | 4 | 25.0% | +0.66% | 97.5% | 0 |
| Value Analyst | 40 | 0 | 57.5% | 10 | 40.0% | -1.61% | 97.5% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 120 | 0 | 1.7% | 39 | 46.2% | -0.98% | 93.3% | 0 |
| Risk Analyst | 120 | 0 | 12.5% | 34 | 41.2% | -0.81% | 93.3% | 0 |
| Supply Chain Analyst | 120 | 0 | 3.3% | 13 | 38.5% | -1.46% | 95.8% | 0 |
| Value Analyst | 120 | 0 | 65.0% | 18 | 83.3% | +1.09% | 98.3% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 0.0% | 17 | 29.4% | +0.16% | 95.0% | 0 |
| Risk Analyst | 40 | 0 | 0.0% | 5 | 40.0% | +0.21% | 95.0% | 0 |
| Supply Chain Analyst | 40 | 0 | 7.5% | 4 | 25.0% | +0.66% | 97.5% | 0 |
| Value Analyst | 40 | 0 | 57.5% | 10 | 40.0% | -1.61% | 97.5% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 120 | 0 | 1.7% | 39 | 46.2% | -0.98% | 93.3% | 0 |
| Risk Analyst | 120 | 0 | 12.5% | 34 | 41.2% | -0.81% | 93.3% | 0 |
| Supply Chain Analyst | 120 | 0 | 3.3% | 13 | 38.5% | -1.46% | 95.8% | 0 |
| Value Analyst | 120 | 0 | 65.0% | 18 | 83.3% | +1.09% | 98.3% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 0.0% | 17 | 29.4% | +0.16% | 95.0% | 0 |
| Risk Analyst | 40 | 0 | 0.0% | 5 | 40.0% | +0.21% | 95.0% | 0 |
| Supply Chain Analyst | 40 | 0 | 7.5% | 4 | 25.0% | +0.66% | 97.5% | 0 |
| Value Analyst | 40 | 0 | 57.5% | 10 | 40.0% | -1.61% | 97.5% | 0 |

## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)

| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | US | 15 bps | 42 | 57.1% | +0.46% | +1.08% | +1.42% |
| Full-Desk (Track 1B Unblinded) | HK | 40 bps | 28 | 46.4% | -0.89% | -5.18% | -1.66% |
| Single-LLM (Track 1B Unblinded) | US | 15 bps | 12 | 50.0% | -1.06% | -1.06% | +0.83% |
| Single-LLM (Track 1B Unblinded) | HK | 40 bps | 9 | 66.7% | -1.23% | -0.50% | +0.87% |
| Full-Desk (Track 1A Blinded --anonymize) | US | 15 bps | 13 | 46.2% | +0.19% | +0.81% | -0.57% |
| Full-Desk (Track 1A Blinded --anonymize) | HK | 40 bps | 9 | 22.2% | -0.26% | -6.24% | +0.00% |
| Single-LLM (Track 1A Blinded --anonymize) | US | 15 bps | 5 | 20.0% | -0.20% | -0.00% | -0.00% |
| Single-LLM (Track 1A Blinded --anonymize) | HK | 40 bps | 5 | 40.0% | +0.60% | -2.21% | +0.00% |
| Always-Bullish Baseline | US | 15 bps | 60 | 48.3% | +0.42% | -0.23% | -0.23% |
| Always-Bullish Baseline | HK | 40 bps | 60 | 53.3% | -0.22% | +2.13% | +2.13% |
| Prior-1W Momentum Baseline | US | 15 bps | 60 | 58.3% | +0.95% | +8.00% | +4.66% |
| Prior-1W Momentum Baseline | HK | 40 bps | 60 | 46.7% | -0.73% | -4.46% | +0.72% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | US | 15 bps | 2 | 50.0% | -1.65% | -0.15% | -0.39% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | HK | 40 bps | 1 | 0.0% | -5.89% | -1.40% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | US | 15 bps | 3 | 0.0% | -1.81% | -0.93% | -0.93% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | HK | 40 bps | 0 | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | US | 15 bps | 1 | 0.0% | -2.68% | -0.39% | -0.39% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | HK | 40 bps | 0 | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | US | 15 bps | 3 | 0.0% | -1.81% | -0.93% | -0.93% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | HK | 40 bps | 0 | n/a | n/a | +0.00% | +0.00% |

## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)

| Cohort | Horizon | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Boot Net Ex 95% CI | Pooled Rank IC | ICIR | Brier / BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 5d Short | 70 | 52.9% | -0.08% | [-0.72%, +0.61%] | -0.0068 | -0.028 | 0.2518 / -0.007 | -0.12% (-0.01) | -2.06% (-0.33) |
| Full-Desk (Track 1B Unblinded) | 20d Medium | 68 | 55.9% | +0.78% | [-1.43%, +3.23%] | +0.0251 | -0.024 | 0.2512 / -0.092 | +15.62% (+1.26) | +12.35% (+0.88) |
| Single-LLM (Track 1B Unblinded) | 5d Short | 21 | 57.1% | -1.13% | [-2.83%, -0.06%] | +0.0110 | -0.092 | 0.2508 / -0.004 | +0.85% (+0.46) | -0.77% (-0.33) |
| Single-LLM (Track 1B Unblinded) | 20d Medium | 66 | 57.6% | +0.64% | [-1.61%, +3.25%] | +0.0615 | +0.090 | 0.2496 / -0.086 | +15.61% (+1.17) | +12.26% (+0.83) |
| Full-Desk (Track 1A Blinded --anonymize) | 5d Short | 22 | 36.4% | +0.00% | [-0.62%, +0.63%] | -0.3176 | -1.026 | 0.2604 / -0.052 | -0.28% (-0.25) | -2.73% (-1.06) |
| Full-Desk (Track 1A Blinded --anonymize) | 20d Medium | 21 | 57.1% | -2.45% | [-4.91%, -0.21%] | -0.1959 | -0.780 | 0.2473 / -0.087 | -0.38% (-0.09) | -2.12% (-0.54) |
| Single-LLM (Track 1A Blinded --anonymize) | 5d Short | 10 | 30.0% | +0.20% | [-1.62%, +2.64%] | -0.3824 | -1.031 | 0.2634 / -0.064 | +0.00% (+0.00) | -1.11% (-0.40) |
| Single-LLM (Track 1A Blinded --anonymize) | 20d Medium | 20 | 60.0% | -2.30% | [-5.01%, -0.09%] | -0.2361 | -0.641 | 0.2459 / -0.081 | -0.24% (-0.06) | -1.27% (-0.39) |
| Always-Bullish Baseline | 5d Short | 120 | 50.8% | +0.10% | [-0.64%, +0.87%] | n/a | n/a | n/a | +1.14% (+0.12) | +1.14% (+0.12) |
| Always-Bullish Baseline | 20d Medium | 120 | 64.2% | -0.06% | [-1.86%, +1.45%] | n/a | n/a | n/a | +27.11% (+1.28) | +27.11% (+1.28) |
| Prior-1W Momentum Baseline | 5d Short | 120 | 52.5% | +0.11% | [-0.55%, +0.83%] | +0.1433 | +0.398 | n/a | +2.82% (+0.35) | +1.78% (+0.27) |
| Prior-1W Momentum Baseline | 20d Medium | 120 | 58.3% | +0.54% | [-0.84%, +1.96%] | +0.2209 | +0.303 | n/a | +24.85% (+1.28) | +19.28% (+0.93) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 5d Short | 3 | 33.3% | -3.06% | [-5.89%, -0.62%] | +0.0105 | -0.027 | 0.2498 / -0.004 | -0.20% (-0.58) | -0.77% (-0.61) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 20d Medium | 46 | 65.2% | +1.44% | [-0.97%, +4.13%] | +0.0677 | -0.141 | 0.2434 / -0.072 | +14.52% (+1.78) | +14.98% (+1.48) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 5d Short | 3 | 0.0% | -1.81% | [-2.68%, -1.10%] | -0.4892 | -2.013 | 0.2648 / -0.060 | -0.46% (-1.35) | -0.46% (-1.35) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 20d Medium | 14 | 57.1% | -3.56% | [-8.72%, -0.69%] | -0.1133 | -0.583 | 0.2482 / -0.029 | -0.45% (-0.11) | -0.83% (-0.23) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 1 | 0.0% | -2.68% | n/a | n/a | n/a | 0.3306 / n/a | -0.20% (-0.58) | -0.20% (-0.58) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 44 | 61.4% | +1.61% | [-0.98%, +4.64%] | +0.0735 | +0.012 | 0.2388 / -0.147 | +11.72% (+1.36) | +10.63% (+0.99) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 3 | 0.0% | -1.81% | [-2.68%, -1.10%] | -1.0000 | n/a | 0.3523 / n/a | -0.46% (-1.35) | -0.46% (-1.35) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 16 | 62.5% | -3.30% | [-7.31%, -0.91%] | -0.0354 | +0.344 | 0.2302 / -0.071 | -0.09% (-0.02) | -0.46% (-0.12) |

## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum vs Alpha-Risk-Overlay)

| Track | Policy | NO_EDGE % | Active Cov | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Baseline | 40.8% | 58.3% | 70 | 52.9% | -0.08% | -0.33% | -0.12% (-0.01) | -2.06% (-0.33) | 4.45% |
| Full-Desk (Track 1B Unblinded) | Calibrated Quorum | 28.3% | 2.5% | 3 | 33.3% | -3.06% | -3.30% | -0.20% (-0.58) | -0.77% (-0.61) | 0.77% |
| Full-Desk (Track 1B Unblinded) | Alpha-Risk-Overlay | 99.2% | 0.8% | 1 | 0.0% | -2.68% | -2.83% | -0.20% (-0.58) | -0.20% (-0.58) | 0.20% |
| Full-Desk (Track 1A Blinded) | Baseline | 42.5% | 55.0% | 22 | 36.4% | +0.00% | -0.25% | -0.28% (-0.25) | -2.73% (-1.06) | 2.73% |
| Full-Desk (Track 1A Blinded) | Calibrated Quorum | 22.5% | 7.5% | 3 | 0.0% | -1.81% | -1.96% | -0.46% (-1.35) | -0.46% (-1.35) | 0.46% |
| Full-Desk (Track 1A Blinded) | Alpha-Risk-Overlay | 92.5% | 7.5% | 3 | 0.0% | -1.81% | -1.96% | -0.46% (-1.35) | -0.46% (-1.35) | 0.46% |

## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier

### Volatility (VIX) & Enrichment (SEC XBRL Fundamentals vs Technical-Only) Regimes

| Cohort | Dimension | Regime | N Cells | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp | L/S Comp |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 20 | 12 | 66.7% | +0.14% | -0.12% | +0.47% | -0.11% |
| Full-Desk (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 100 | 58 | 50.0% | -0.13% | -0.38% | -0.59% | -1.95% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 70 | 52.9% | -0.08% | -0.33% | -0.12% | -2.06% |
| Single-LLM (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 20 | 2 | 100.0% | +0.98% | +0.83% | +0.00% | +0.19% |
| Single-LLM (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 100 | 19 | 52.6% | -1.36% | -1.63% | +0.85% | -0.95% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 21 | 57.1% | -1.13% | -1.39% | +0.85% | -0.77% |
| Full-Desk (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 40 | 22 | 36.4% | +0.00% | -0.25% | -0.28% | -2.73% |
| Full-Desk (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 22 | 36.4% | +0.00% | -0.25% | -0.28% | -2.73% |
| Single-LLM (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 40 | 10 | 30.0% | +0.20% | -0.07% | +0.00% | -1.11% |
| Single-LLM (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 10 | 30.0% | +0.20% | -0.07% | +0.00% | -1.11% |
| Always-Bullish Baseline | VIX | High-VIX (VIX >= 20) | 20 | 20 | 55.0% | -0.59% | -0.87% | +1.20% | +1.20% |
| Always-Bullish Baseline | VIX | Calm-VIX (VIX < 20) | 100 | 100 | 50.0% | +0.24% | -0.04% | -0.06% | -0.06% |
| Always-Bullish Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 120 | 50.8% | +0.10% | -0.18% | +1.14% | +1.14% |
| Prior-1W Momentum Baseline | VIX | High-VIX (VIX >= 20) | 20 | 20 | 65.0% | -0.65% | -0.92% | +2.15% | +2.47% |
| Prior-1W Momentum Baseline | VIX | Calm-VIX (VIX < 20) | 100 | 100 | 50.0% | +0.26% | -0.01% | +0.66% | -0.68% |
| Prior-1W Momentum Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 120 | 52.5% | +0.11% | -0.16% | +2.82% | +1.78% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 20 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 100 | 3 | 33.3% | -3.06% | -3.30% | -0.20% | -0.77% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 3 | 33.3% | -3.06% | -3.30% | -0.20% | -0.77% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 40 | 3 | 0.0% | -1.81% | -1.96% | -0.46% | -0.46% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 3 | 0.0% | -1.81% | -1.96% | -0.46% | -0.46% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | High-VIX (VIX >= 20) | 20 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | Calm-VIX (VIX < 20) | 100 | 1 | 0.0% | -2.68% | -2.83% | -0.20% | -0.20% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 1 | 0.0% | -2.68% | -2.83% | -0.20% | -0.20% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | VIX | Calm-VIX (VIX < 20) | 40 | 3 | 0.0% | -1.81% | -1.96% | -0.46% | -0.46% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 3 | 0.0% | -1.81% | -1.96% | -0.46% | -0.46% |

### Conviction Threshold Frontier (`conv >= 2`, `>= 3`, `>= 4`)

| Cohort | Threshold | Active Calls | Coverage % | Active Hit Rate | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Comp (2x bps) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | `conv >= 2` | 70/120 | 58.3% | 52.9% | -0.08% | -0.12% (-0.01) | -2.06% (-0.33) | -3.76% |
| Full-Desk (Track 1B Unblinded) | `conv >= 3` | 53/120 | 44.2% | 49.1% | -0.58% | -0.26% (-0.05) | -2.40% (-0.43) | -3.73% |
| Full-Desk (Track 1B Unblinded) | `conv >= 4` | 16/120 | 13.3% | 43.8% | -1.47% | -0.74% (-0.76) | -2.10% (-0.77) | -2.48% |
| Single-LLM (Track 1B Unblinded) | `conv >= 2` | 21/120 | 17.5% | 57.1% | -1.13% | +0.85% (+0.46) | -0.77% (-0.33) | -1.30% |
| Single-LLM (Track 1B Unblinded) | `conv >= 3` | 6/120 | 5.0% | 50.0% | -1.94% | -0.20% (-0.58) | -1.30% (-0.61) | -1.42% |
| Single-LLM (Track 1B Unblinded) | `conv >= 4` | 0/120 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 2` | 22/40 | 55.0% | 36.4% | +0.00% | -0.28% (-0.25) | -2.73% (-1.06) | -3.27% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 3` | 16/40 | 40.0% | 31.2% | -0.10% | +0.01% (+0.01) | -2.63% (-0.68) | -3.07% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 4` | 4/40 | 10.0% | 25.0% | +0.66% | +0.31% (+0.26) | +0.31% (+0.26) | +0.25% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 2` | 10/40 | 25.0% | 30.0% | +0.20% | +0.00% (+0.00) | -1.11% (-0.40) | -1.38% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 3` | 5/40 | 12.5% | 20.0% | -0.20% | +0.00% (+0.00) | +0.00% (+0.00) | -0.07% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 4` | 1/40 | 2.5% | 0.0% | -1.10% | -0.07% (-0.58) | -0.07% (-0.58) | -0.08% |
| Always-Bullish Baseline | `conv >= 2` | 120/120 | 100.0% | 50.8% | +0.10% | +1.14% (+0.12) | +1.14% (+0.12) | -2.14% |
| Always-Bullish Baseline | `conv >= 3` | 120/120 | 100.0% | 50.8% | +0.10% | +1.14% (+0.12) | +1.14% (+0.12) | -2.14% |
| Always-Bullish Baseline | `conv >= 4` | 0/120 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Prior-1W Momentum Baseline | `conv >= 2` | 120/120 | 100.0% | 52.5% | +0.11% | +2.82% (+0.35) | +1.78% (+0.27) | -1.52% |
| Prior-1W Momentum Baseline | `conv >= 3` | 120/120 | 100.0% | 52.5% | +0.11% | +2.82% (+0.35) | +1.78% (+0.27) | -1.52% |
| Prior-1W Momentum Baseline | `conv >= 4` | 0/120 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 2` | 3/120 | 2.5% | 33.3% | -3.06% | -0.20% (-0.58) | -0.77% (-0.61) | -0.84% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 3` | 3/120 | 2.5% | 33.3% | -3.06% | -0.20% (-0.58) | -0.77% (-0.61) | -0.84% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 4` | 0/120 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 2` | 3/40 | 7.5% | 0.0% | -1.81% | -0.46% (-1.35) | -0.46% (-1.35) | -0.51% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 3` | 3/40 | 7.5% | 0.0% | -1.81% | -0.46% (-1.35) | -0.46% (-1.35) | -0.51% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 4` | 1/40 | 2.5% | 0.0% | -1.10% | -0.07% (-0.58) | -0.07% (-0.58) | -0.08% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 2` | 1/120 | 0.8% | 0.0% | -2.68% | -0.20% (-0.58) | -0.20% (-0.58) | -0.21% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 3` | 1/120 | 0.8% | 0.0% | -2.68% | -0.20% (-0.58) | -0.20% (-0.58) | -0.21% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 4` | 0/120 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 2` | 3/40 | 7.5% | 0.0% | -1.81% | -0.46% (-1.35) | -0.46% (-1.35) | -0.51% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 3` | 3/40 | 7.5% | 0.0% | -1.81% | -0.46% (-1.35) | -0.46% (-1.35) | -0.51% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 4` | 2/40 | 5.0% | 0.0% | -1.38% | -0.27% (-0.82) | -0.27% (-0.82) | -0.30% |

## 13. Transaction-Cost Stress Sensitivity (Gross 0x vs Standard 1x 15/40 bps vs Stressed 2x 30/80 bps)

| Cohort | Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -0.04% | +0.17% | +0.45% (+0.10) | -0.32% (-0.04) | — |
| Full-Desk (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -0.29% | -0.08% | -0.12% (-0.01) | -2.06% (-0.33) | — |
| Full-Desk (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.54% | -0.33% | -0.69% (-0.12) | -3.76% (-0.60) | -1.71% |
| Single-LLM (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -0.11% | -0.88% | +0.98% (+0.51) | -0.23% (-0.10) | — |
| Single-LLM (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -0.36% | -1.13% | +0.85% (+0.46) | -0.77% (-0.33) | — |
| Single-LLM (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.62% | -1.39% | +0.73% (+0.41) | -1.30% (-0.56) | -0.53% |
| Full-Desk (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -1.00% | +0.26% | -0.13% (-0.11) | -2.18% (-0.90) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -1.25% | +0.00% | -0.28% (-0.25) | -2.73% (-1.06) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.50% | -0.25% | -0.43% (-0.40) | -3.27% (-1.20) | -0.54% |
| Single-LLM (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -0.83% | +0.48% | +0.08% (+0.06) | -0.83% (-0.30) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -1.10% | +0.20% | +0.00% (+0.00) | -1.11% (-0.40) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.38% | -0.07% | -0.07% (-0.05) | -1.38% (-0.49) | -0.27% |
| Always-Bullish Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +0.39% | +0.37% | +4.53% (+0.41) | +4.53% (+0.41) | — |
| Always-Bullish Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +0.11% | +0.10% | +1.14% (+0.12) | +1.14% (+0.12) | — |
| Always-Bullish Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -0.16% | -0.18% | -2.14% (-0.17) | -2.14% (-0.17) | -3.29% |
| Prior-1W Momentum Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +0.43% | +0.39% | +4.88% (+0.59) | +5.18% (+0.75) | — |
| Prior-1W Momentum Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +0.15% | +0.11% | +2.82% (+0.35) | +1.78% (+0.27) | — |
| Prior-1W Momentum Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -0.12% | -0.16% | +0.80% (+0.11) | -1.52% (-0.21) | -3.30% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | -2.34% | -2.83% | -0.18% (-0.58) | -0.70% (-0.58) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | -2.58% | -3.06% | -0.20% (-0.58) | -0.77% (-0.61) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.81% | -3.30% | -0.21% (-0.58) | -0.84% (-0.63) | -0.07% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | -1.40% | -1.66% | -0.42% (-1.30) | -0.42% (-1.30) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | -1.55% | -1.81% | -0.46% (-1.35) | -0.46% (-1.35) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.70% | -1.96% | -0.51% (-1.40) | -0.51% (-1.40) | -0.04% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | -1.81% | -2.53% | -0.18% (-0.58) | -0.18% (-0.58) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | -1.96% | -2.68% | -0.20% (-0.58) | -0.20% (-0.58) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.11% | -2.83% | -0.21% (-0.58) | -0.21% (-0.58) | -0.01% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | -1.40% | -1.66% | -0.42% (-1.30) | -0.42% (-1.30) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | -1.55% | -1.81% | -0.46% (-1.35) | -0.46% (-1.35) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.70% | -1.96% | -0.51% (-1.40) | -0.51% (-1.40) | -0.04% |

## 14. Alpha-Desk + Risk-Overlay Gate Diagnostics (5d & 20d)

| Cohort | Horizon | Eval | Passed (%) | Gated (%) | VIX>=20 | high_vix_gate | risk_officer_veto | cost_hurdle_gate | insufficient_alpha_quorum | alpha_opposition | low_alpha_conviction | Other Gates |
|---|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 120 | 1 (0.8%) | 119 (99.2%) | 20 | 0 | 0 | 0 | 40 | 0 | 10 | insufficient_alpha_weighted_share:2, no_alpha_directional_votes:67 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 120 | 44 (36.7%) | 76 (63.3%) | 20 | 4 | 0 | 0 | 31 | 0 | 11 | alpha_tie:5, insufficient_alpha_weighted_share:4, no_alpha_directional_votes:21 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 40 | 3 (7.5%) | 37 (92.5%) | 0 | 0 | 0 | 0 | 18 | 0 | 1 | alpha_tie:1, no_alpha_directional_votes:17 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 40 | 16 (40.0%) | 24 (60.0%) | 0 | 0 | 0 | 0 | 10 | 1 | 3 | no_alpha_directional_votes:10 |
