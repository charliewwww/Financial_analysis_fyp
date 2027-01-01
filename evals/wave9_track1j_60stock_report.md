# MarketPulse Institutional Backtest Report — gemini-helium-medium

> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.

> Generated: `2027-01-01T09:46:27+00:00` · `git_sha=ea903a1eb232` · `execution=next_open` · `frictions=15 bps US / 40 bps HKEX` · `bootstrap B=10000` (`block_L=2`, `seed=42`)

> Universe (10): `0669.HK, 0857.HK, 0992.HK, 1093.HK, 1398.HK, ADBE, BKNG, PEP, RTX, TMO` · Cutoffs (12): `2024-02-02, 2024-05-03, 2024-08-02, 2024-11-01, 2025-02-07, 2025-05-02, 2025-08-01, 2025-10-31, 2026-02-06, 2026-04-30, 2026-07-31, 2026-10-30`

## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability

| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 120 | 120 | 0 | 0 | 35.8% | 62.5% | 49.56 | 54.7% (41/75) | 35.0% | 54.2% | +0.5% | [43.5%, 65.4%] | 0.489 | 0.167 | +1.14% |
| Single-LLM (Track 1B Unblinded) | 120 | 120 | 0 | 0 | 10.8% | 32.5% | 58.52 | 51.3% (20/39) | 38.3% | 54.2% | -2.9% | [36.2%, 66.1%] | 1.000 | 0.338 | +0.33% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 37.5% | 60.0% | 15.91 | 54.2% (13/24) | 32.5% | 62.5% | -8.3% | [35.1%, 72.1%] | 0.839 | 0.684 | +0.33% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 0.0% | 37.5% | 21.05 | 33.3% (5/15) | 30.0% | 62.5% | -29.2% | [15.2%, 58.3%] | 0.302 | 0.001 | -0.75% |
| Always-Bullish Baseline | 120 | 120 | 0 | 0 | 0.0% | 100.0% | 63.16 | 54.2% (65/120) | 54.2% | 54.2% | +0.0% | [45.3%, 62.8%] | 0.411 | 1.000 | -0.92% |
| Prior-1W Momentum Baseline | 120 | 120 | 0 | 0 | 2.5% | 97.5% | 62.34 | 53.8% (63/117) | 52.5% | 54.2% | -0.3% | [44.8%, 62.6%] | 0.460 | 0.711 | -0.28% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 120 | 120 | 0 | 0 | 15.0% | 18.3% | 57.95 | 54.5% (12/22) | 34.2% | 54.2% | +0.4% | [34.7%, 73.1%] | 0.832 | 0.118 | +0.79% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 40 | 40 | 0 | 0 | 50.0% | 5.0% | 13.94 | 100.0% (2/2) | 15.0% | 62.5% | +37.5% | [34.2%, 100.0%] | 0.500 | n/a | +3.93% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 120 | 120 | 0 | 0 | 92.5% | 7.5% | 7.58 | 22.2% (2/9) | 1.7% | 54.2% | -31.9% | [6.3%, 54.7%] | 0.180 | 0.315 | -0.94% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 40 | 40 | 0 | 0 | 97.5% | 2.5% | 1.0 | 100.0% (1/1) | 2.5% | 62.5% | +37.5% | [20.6%, 100.0%] | 1.000 | n/a | +3.17% |

## 2. Date-Clustered & Moving-Block Bootstrap Significance

| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | +8.0% | [-17.1%, +33.8%] | 0.2831 | 0.5661 | 12 (75) |
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | +8.0% | [-22.8%, +42.9%] | 0.2760 | 0.5519 | 12 (75) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | +1.14% | [+0.16%, +2.17%] | 0.0122 | 0.0244 | 12 (75) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Block (L=2) | +1.14% | [-0.03%, +2.41%] | 0.0281 | 0.0562 | 12 (75) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | +7.7% | [-13.3%, +31.6%] | 0.2700 | 0.5399 | 12 (39) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | +7.7% | [-19.5%, +39.4%] | 0.3331 | 0.6661 | 12 (39) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | +0.33% | [-0.59%, +1.37%] | 0.2563 | 0.5125 | 12 (39) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Block (L=2) | +0.33% | [-0.51%, +1.26%] | 0.2949 | 0.5897 | 12 (39) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -4.2% | [-50.0%, +30.8%] | 0.5932 | 0.8955 | 4 (24) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -4.2% | [-45.5%, +30.8%] | 0.5466 | 0.9069 | 4 (24) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | +0.33% | [-1.42%, +2.47%] | 0.3791 | 0.7581 | 4 (24) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | +0.33% | [+0.01%, +1.25%] | 0.0001 | 0.0002 | 4 (24) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -40.0% | [-70.6%, +0.0%] | 1.0000 | 0.1226 | 4 (15) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -40.0% | [-66.7%, +0.0%] | 1.0000 | 0.2254 | 4 (15) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | -0.75% | [-2.67%, +1.97%] | 0.7572 | 0.4858 | 4 (15) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | -0.75% | [-1.84%, +0.93%] | 0.6558 | 0.6885 | 4 (15) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 12 (120) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 12 (120) |
| Always-Bullish Baseline | Net Excess Return | Cluster (L=1) | -0.92% | [-1.82%, +0.08%] | 0.9623 | 0.0756 | 12 (120) |
| Always-Bullish Baseline | Net Excess Return | Block (L=2) | -0.92% | [-1.89%, +0.02%] | 0.9717 | 0.0568 | 12 (120) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | -1.7% | [-15.8%, +12.6%] | 0.6136 | 0.8633 | 12 (117) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Block (L=2) | -1.7% | [-17.2%, +15.0%] | 0.5201 | 1.0000 | 12 (117) |
| Prior-1W Momentum Baseline | Net Excess Return | Cluster (L=1) | -0.28% | [-0.92%, +0.38%] | 0.7947 | 0.4108 | 12 (117) |
| Prior-1W Momentum Baseline | Net Excess Return | Block (L=2) | -0.28% | [-0.80%, +0.44%] | 0.7418 | 0.5165 | 12 (117) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | +18.2% | [-16.0%, +60.0%] | 0.1917 | 0.3834 | 10 (22) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | +18.2% | [-21.1%, +72.2%] | 0.2477 | 0.4954 | 10 (22) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Cluster (L=1) | +0.79% | [-0.88%, +3.07%] | 0.1999 | 0.3998 | 10 (22) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Block (L=2) | +0.79% | [-1.11%, +3.22%] | 0.2525 | 0.5049 | 10 (22) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 2 (2) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 2 (2) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Cluster (L=1) | +3.93% | [+3.17%, +4.69%] | 0.0001 | 0.0002 | 2 (2) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Block (L=2) | +3.93% | [+3.93%, +3.93%] | 0.0001 | 0.0002 | 2 (2) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | -22.2% | [-60.0%, +0.0%] | 1.0000 | 0.6337 | 4 (9) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | -22.2% | [-50.0%, +0.0%] | 1.0000 | 0.2118 | 4 (9) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | -0.94% | [-2.58%, +0.48%] | 0.9253 | 0.1496 | 4 (9) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | -0.94% | [-1.31%, -0.89%] | 1.0000 | 0.0002 | 4 (9) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | n/a | n/a | n/a | 1 (1) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | n/a | n/a | n/a | 1 (1) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | +3.17% | n/a | n/a | n/a | 1 (1) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | +3.17% | n/a | n/a | n/a | 1 (1) |

## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR

| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 120 | +0.1068 | 0.2458 | 12 | -0.0013 | 0.3916 | -0.003 | 33.3% |
| Single-LLM (Track 1B Unblinded) | 120 | +0.0745 | 0.4185 | 12 | +0.0245 | 0.3752 | +0.065 | 50.0% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | +0.1120 | 0.4916 | 4 | -0.1391 | 0.1868 | -0.745 | 0.0% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | -0.0122 | 0.9405 | 4 | -0.2450 | 0.3015 | -0.812 | 25.0% |
| Always-Bullish Baseline | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Prior-1W Momentum Baseline | 120 | +0.1693 | 0.0646 | 12 | +0.0738 | 0.4061 | +0.182 | 58.3% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 102 | +0.1292 | 0.1956 | 12 | +0.0466 | 0.4712 | +0.099 | 58.3% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 20 | -0.2295 | 0.3303 | 4 | -0.4147 | 0.5496 | -0.755 | 25.0% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 9 | -0.1339 | 0.7313 | 2 | -0.1500 | 0.9192 | -0.163 | 50.0% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 1 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |

## 4. Probability Calibration & Brier Skill Score

| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 120 | 0.2491 | 0.2483 | -0.0034 | 0.0563 | n/a (0) | 0.48 / 0.54 (119) | 0.61 / 1.00 (1) |
| Single-LLM (Track 1B Unblinded) | 120 | 0.2506 | 0.2483 | -0.0094 | 0.0591 | 0.39 / 0.40 (5) | 0.48 / 0.54 (113) | 0.61 / 1.00 (2) |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 0.2493 | 0.2344 | -0.0637 | 0.1417 | 0.40 / 1.00 (1) | 0.48 / 0.59 (37) | 0.61 / 1.00 (2) |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 0.2589 | 0.2344 | -0.1046 | 0.1465 | 0.39 / 1.00 (1) | 0.47 / 0.59 (37) | 0.62 / 1.00 (2) |
| Always-Bullish Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Prior-1W Momentum Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 102 | 0.2496 | 0.2485 | -0.0046 | 0.0515 | n/a (0) | 0.49 / 0.53 (101) | 0.61 / 1.00 (1) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 20 | 0.2550 | 0.2275 | -0.1209 | 0.1629 | n/a (0) | 0.48 / 0.63 (19) | 0.60 / 1.00 (1) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 9 | 0.3106 | 0.2469 | -0.2579 | 0.2017 | 0.39 / 1.00 (1) | 0.50 / 0.33 (6) | 0.61 / 0.50 (2) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 1 | 0.1521 | 0.0000 | n/a | 0.3900 | n/a (0) | n/a (0) | 0.61 / 1.00 (1) |

## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)

| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 62.5% / +6.30% (8) | 54.0% / +0.83% (37) | 53.1% / +0.54% (32) | -0.045 | -0.210 | False |
| Single-LLM (Track 1B Unblinded) | 42.2% / +1.75% (83) | 43.5% / -0.73% (23) | 100.0% / +3.17% (1) | +0.036 | -0.309 | True |
| Full-Desk (Track 1A Blinded --anonymize) | 66.7% / +1.72% (3) | 37.5% / -0.73% (16) | 83.3% / +2.70% (6) | +0.194 | +0.256 | False |
| Single-LLM (Track 1A Blinded --anonymize) | 27.0% / -1.54% (37) | 50.0% / +2.00% (2) | 100.0% / +3.17% (1) | +0.250 | +0.432 | True |
| Always-Bullish Baseline | n/a (0) | 54.2% / -0.92% (120) | n/a (0) | n/a | n/a | None |
| Prior-1W Momentum Baseline | n/a (0) | 53.8% / -0.28% (117) | n/a (0) | n/a | n/a | None |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 36.2% / n/a (80) | 50.0% / +0.09% (18) | 75.0% / +3.97% (4) | +0.161 | +0.446 | True |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 22.2% / n/a (18) | 100.0% / +3.93% (2) | n/a (0) | +0.509 | n/a | True |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | n/a (0) | 16.7% / -1.66% (6) | 33.3% / +0.51% (3) | +0.189 | +0.365 | True |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | n/a (0) | 100.0% / +3.17% (1) | n/a (0) | n/a | n/a | None |

## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)

| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Long-Only (L/O) | 12 | +2.01% | +0.821 | 0.54% | 20 | 22.5 bps | -21.69% | -2.077 |
| Full-Desk (Track 1B Unblinded) | Long/Short (L/S) | 12 | -0.82% | -0.075 | 5.24% | 75 | 26.7 bps | -24.52% | -1.358 |
| Equal-Weighted Benchmark | B&H (2800.HK/SPY) | 12 | +23.70% | +2.373 | 1.23% | 0 | 0.0 bps | +0.00% | n/a |
| Single-LLM (Track 1B Unblinded) | Long-Only (L/O) | 12 | -0.04% | -0.033 | 0.36% | 11 | 21.8 bps | -23.74% | -2.312 |
| Single-LLM (Track 1B Unblinded) | Long/Short (L/S) | 12 | -2.59% | -0.563 | 3.89% | 39 | 29.1 bps | -26.29% | -1.908 |
| Full-Desk (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | +1.44% | +1.000 | 0.00% | 5 | 15.0 bps | -6.18% | -0.979 |
| Full-Desk (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -1.91% | -0.426 | 3.09% | 24 | 29.6 bps | -9.54% | -1.096 |
| Single-LLM (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | +0.46% | +0.539 | 0.03% | 3 | 15.0 bps | -7.17% | -1.209 |
| Single-LLM (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -3.50% | -1.162 | 3.50% | 15 | 30.0 bps | -11.13% | -1.452 |
| Always-Bullish Baseline | Long-Only (L/O) | 12 | +10.84% | +0.975 | 2.28% | 120 | 27.5 bps | -12.86% | -1.042 |
| Always-Bullish Baseline | Long/Short (L/S) | 12 | +10.84% | +0.975 | 2.28% | 120 | 27.5 bps | -12.86% | -1.042 |
| Prior-1W Momentum Baseline | Long-Only (L/O) | 12 | +9.05% | +1.593 | 0.33% | 61 | 27.7 bps | -14.65% | -1.355 |
| Prior-1W Momentum Baseline | Long/Short (L/S) | 12 | +3.64% | +0.533 | 2.11% | 117 | 27.2 bps | -20.06% | -1.408 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long-Only (L/O) | 12 | -0.02% | -0.020 | 0.36% | 8 | 21.2 bps | -23.72% | -2.376 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long/Short (L/S) | 12 | +0.77% | +0.208 | 1.73% | 22 | 27.5 bps | -22.93% | -1.722 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long-Only (L/O) | 4 | +1.27% | +0.953 | 0.00% | 2 | 15.0 bps | -6.36% | -1.004 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long/Short (L/S) | 4 | +1.27% | +0.953 | 0.00% | 2 | 15.0 bps | -6.36% | -1.004 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long-Only (L/O) | 12 | -0.21% | -0.172 | 0.36% | 5 | 20.0 bps | -23.91% | -2.335 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long/Short (L/S) | 12 | -1.29% | -1.104 | 1.29% | 9 | 26.1 bps | -24.99% | -2.430 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long-Only (L/O) | 4 | +0.49% | +0.578 | 0.00% | 1 | 15.0 bps | -7.14% | -1.203 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long/Short (L/S) | 4 | +0.49% | +0.578 | 0.00% | 1 | 15.0 bps | -7.14% | -1.203 |

## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Unblinded) vs Single-LLM (Unblinded) | 120 | 73 | 56.2% | 46.6% | +9.6% | 12/5 (p=0.1435) | [+0.0%, +18.6%] | +0.00% [+0.00%, +0.00%] | 41.7% | 0.0% | — |
| Full-Desk (Unblinded) vs Always-Bullish | 120 | 77 | 54.5% | 48.0% | +6.5% | 30/25 (p=0.5901) | [-18.7%, +32.0%] | +2.80% [+0.89%, +4.65%] | 16.7% | 73.3% | — |
| Full-Desk (Unblinded) vs Prior-1W Momentum | 120 | 75 | 54.7% | 53.3% | +1.3% | 18/17 (p=1.0000) | [-13.7%, +17.1%] | +1.33% [-0.13%, +2.62%] | 34.2% | 45.2% | — |
| Single-LLM (Unblinded) vs Always-Bullish | 120 | 107 | 43.0% | 52.3% | -9.3% | 31/41 (p=0.2888) | [-26.5%, +6.3%] | +1.98% [+0.30%, +3.64%] | 9.2% | 71.8% | — |
| Single-LLM (Unblinded) vs Prior-1W Momentum | 120 | 104 | 41.3% | 52.9% | -11.5% | 20/32 (p=0.1263) | [-21.0%, -1.0%] | +0.12% [-1.13%, +1.57%] | 17.5% | 44.7% | — |
| Full-Desk (Blinded) vs Single-LLM (Blinded) | 40 | 25 | 52.0% | 40.0% | +12.0% | 3/0 (p=0.2500) | [+0.0%, +35.3%] | +0.00% [+0.00%, +0.00%] | 40.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Full-Desk Baseline (Unblinded) | 120 | 9 | 22.2% | 22.2% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 43.3% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Calibrated Quorum (Unblinded) | 120 | 8 | 25.0% | 25.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 20.8% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Single-LLM (Unblinded) | 120 | 9 | 22.2% | 22.2% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 18.3% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Always-Bullish | 120 | 9 | 22.2% | 44.4% | -22.2% | 1/3 (p=0.6250) | [-60.0%, +0.0%] | -0.30% [-1.99%, +0.91%] | 4.2% | 44.4% | — |
| Alpha-Risk-Overlay (Unblinded) vs Prior-1W Momentum | 120 | 9 | 22.2% | 44.4% | -22.2% | 1/3 (p=0.6250) | [-75.0%, +20.0%] | -1.13% [-5.23%, +0.93%] | 6.7% | 44.4% | — |
| Alpha-Risk-Overlay (Blinded) vs Single-LLM (Blinded) | 40 | 1 | 100.0% | 100.0% | +0.0% | 0/0 (p=1.0000) | n/a | +0.00% n/a | 2.5% | 0.0% | — |
| Full-Desk (Unblinded) vs Full-Desk (Blinded) | 40 | 16 | 62.5% | 56.2% | +6.2% | 1/0 (p=1.0000) | [+0.0%, +15.8%] | +0.00% [+0.00%, +0.00%] | 60.0% | 0.0% | POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT |
| Single-LLM (Unblinded) vs Single-LLM (Blinded) | 40 | 34 | 38.2% | 32.4% | +5.9% | 3/1 (p=0.6250) | [-5.9%, +21.4%] | +0.00% [+0.00%, +0.00%] | 55.0% | 0.0% | POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT |
| Alpha-Risk-Overlay (Unblinded) vs Alpha-Risk-Overlay (Blinded) | 40 | 1 | 100.0% | 100.0% | +0.0% | 0/0 (p=1.0000) | n/a | +0.00% n/a | 92.5% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |

## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit

| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 79.2% | 13.3% | 28 (19) | 98.3% | 0.0% | INVALIDATION_CONTRADICTION:2 |
| Single-LLM (Track 1B Unblinded) | 100.0% | 0.0% | 0 (0) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize) | 85.0% | 12.5% | 7 (5) | 100.0% | 0.0% | none |
| Single-LLM (Track 1A Blinded --anonymize) | 100.0% | 0.0% | 0 (0) | 100.0% | 0.0% | none |
| Always-Bullish Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Prior-1W Momentum Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 79.2% | 13.3% | 28 (19) | 98.3% | 0.0% | INVALIDATION_CONTRADICTION:2 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 85.0% | 12.5% | 7 (5) | 100.0% | 0.0% | none |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 79.2% | 13.3% | 28 (19) | 98.3% | 0.0% | INVALIDATION_CONTRADICTION:2 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 85.0% | 12.5% | 7 (5) | 100.0% | 0.0% | none |

### Specialist Votes — Full-Desk (Track 1B Unblinded)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 120 | 0 | 0.0% | 49 | 46.9% | +0.35% | 95.8% | 0 |
| Risk Analyst | 120 | 0 | 0.0% | 37 | 54.0% | +1.23% | 87.5% | 0 |
| Supply Chain Analyst | 120 | 0 | 0.0% | 31 | 61.3% | +0.96% | 97.5% | 0 |
| Value Analyst | 120 | 0 | 72.5% | 17 | 70.6% | +2.11% | 98.3% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 20.0% | 21 | 52.4% | +0.36% | 90.0% | 0 |
| Risk Analyst | 40 | 0 | 0.0% | 12 | 83.3% | +1.90% | 92.5% | 0 |
| Supply Chain Analyst | 40 | 0 | 12.5% | 6 | 66.7% | +1.52% | 100.0% | 0 |
| Value Analyst | 40 | 0 | 87.5% | 5 | 40.0% | -0.09% | 100.0% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 120 | 0 | 0.0% | 49 | 46.9% | +0.35% | 95.8% | 0 |
| Risk Analyst | 120 | 0 | 0.0% | 37 | 54.0% | +1.23% | 87.5% | 0 |
| Supply Chain Analyst | 120 | 0 | 0.0% | 31 | 61.3% | +0.96% | 97.5% | 0 |
| Value Analyst | 120 | 0 | 72.5% | 17 | 70.6% | +2.11% | 98.3% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 20.0% | 21 | 52.4% | +0.36% | 90.0% | 0 |
| Risk Analyst | 40 | 0 | 0.0% | 12 | 83.3% | +1.90% | 92.5% | 0 |
| Supply Chain Analyst | 40 | 0 | 12.5% | 6 | 66.7% | +1.52% | 100.0% | 0 |
| Value Analyst | 40 | 0 | 87.5% | 5 | 40.0% | -0.09% | 100.0% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 120 | 0 | 0.0% | 49 | 46.9% | +0.35% | 95.8% | 0 |
| Risk Analyst | 120 | 0 | 0.0% | 37 | 54.0% | +1.23% | 87.5% | 0 |
| Supply Chain Analyst | 120 | 0 | 0.0% | 31 | 61.3% | +0.96% | 97.5% | 0 |
| Value Analyst | 120 | 0 | 72.5% | 17 | 70.6% | +2.11% | 98.3% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 20.0% | 21 | 52.4% | +0.36% | 90.0% | 0 |
| Risk Analyst | 40 | 0 | 0.0% | 12 | 83.3% | +1.90% | 92.5% | 0 |
| Supply Chain Analyst | 40 | 0 | 12.5% | 6 | 66.7% | +1.52% | 100.0% | 0 |
| Value Analyst | 40 | 0 | 87.5% | 5 | 40.0% | -0.09% | 100.0% | 0 |

## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)

| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | US | 15 bps | 40 | 60.0% | +1.03% | +2.65% | +2.97% |
| Full-Desk (Track 1B Unblinded) | HK | 40 bps | 35 | 48.6% | +1.28% | -4.41% | +1.03% |
| Single-LLM (Track 1B Unblinded) | US | 15 bps | 17 | 47.1% | -0.63% | -3.56% | -0.26% |
| Single-LLM (Track 1B Unblinded) | HK | 40 bps | 22 | 54.5% | +1.07% | -1.75% | +0.16% |
| Full-Desk (Track 1A Blinded --anonymize) | US | 15 bps | 10 | 80.0% | +0.20% | +3.73% | +2.90% |
| Full-Desk (Track 1A Blinded --anonymize) | HK | 40 bps | 14 | 35.7% | +0.43% | -7.37% | +0.00% |
| Single-LLM (Track 1A Blinded --anonymize) | US | 15 bps | 6 | 66.7% | -0.55% | +1.19% | +0.93% |
| Single-LLM (Track 1A Blinded --anonymize) | HK | 40 bps | 9 | 11.1% | -0.89% | -8.08% | +0.00% |
| Always-Bullish Baseline | US | 15 bps | 60 | 46.7% | -1.42% | +1.93% | +1.93% |
| Always-Bullish Baseline | HK | 40 bps | 60 | 61.7% | -0.42% | +20.18% | +20.18% |
| Prior-1W Momentum Baseline | US | 15 bps | 60 | 53.3% | -0.37% | +1.61% | +2.81% |
| Prior-1W Momentum Baseline | HK | 40 bps | 57 | 54.4% | -0.17% | +5.51% | +15.58% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | US | 15 bps | 11 | 54.5% | +0.23% | +1.69% | +0.33% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | HK | 40 bps | 11 | 54.5% | +1.36% | -0.22% | -0.38% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | US | 15 bps | 2 | 100.0% | +3.93% | +2.55% | +2.55% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | HK | 40 bps | 0 | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | US | 15 bps | 5 | 40.0% | +0.07% | +0.18% | +0.04% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | HK | 40 bps | 4 | 0.0% | -2.20% | -2.75% | -0.47% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | US | 15 bps | 1 | 100.0% | +3.17% | +0.98% | +0.98% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | HK | 40 bps | 0 | n/a | n/a | +0.00% | +0.00% |

## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)

| Cohort | Horizon | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Boot Net Ex 95% CI | Pooled Rank IC | ICIR | Brier / BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 5d Short | 75 | 54.7% | +1.14% | [+0.16%, +2.17%] | +0.1068 | -0.003 | 0.2491 / -0.003 | +2.01% (+0.82) | -0.82% (-0.07) |
| Full-Desk (Track 1B Unblinded) | 20d Medium | 66 | 60.6% | +3.05% | [-0.22%, +7.58%] | +0.1592 | +0.371 | 0.2432 / -0.001 | +19.75% (+0.87) | +17.62% (+0.69) |
| Single-LLM (Track 1B Unblinded) | 5d Short | 39 | 51.3% | +0.33% | [-0.59%, +1.37%] | +0.0745 | +0.065 | 0.2506 / -0.009 | -0.04% (-0.03) | -2.59% (-0.56) |
| Single-LLM (Track 1B Unblinded) | 20d Medium | 66 | 59.1% | +2.62% | [-0.49%, +6.85%] | +0.1438 | +0.360 | 0.2432 / -0.001 | +16.32% (+0.74) | +14.74% (+0.60) |
| Full-Desk (Track 1A Blinded --anonymize) | 5d Short | 24 | 54.2% | +0.33% | [-1.42%, +2.47%] | +0.1120 | -0.745 | 0.2493 / -0.064 | +1.44% (+1.00) | -1.91% (-0.43) |
| Full-Desk (Track 1A Blinded --anonymize) | 20d Medium | 21 | 38.1% | +1.36% | [-2.92%, +4.42%] | +0.0379 | -0.446 | 0.2530 / -0.054 | -0.12% (-0.03) | -1.94% (-0.33) |
| Single-LLM (Track 1A Blinded --anonymize) | 5d Short | 15 | 33.3% | -0.75% | [-2.67%, +1.97%] | -0.0122 | -0.812 | 0.2589 / -0.105 | +0.46% (+0.54) | -3.50% (-1.16) |
| Single-LLM (Track 1A Blinded --anonymize) | 20d Medium | 19 | 42.1% | +0.98% | [-2.88%, +3.69%] | -0.0140 | -3.024 | 0.2603 / -0.085 | +1.37% (+0.48) | -0.82% (-0.19) |
| Always-Bullish Baseline | 5d Short | 120 | 54.2% | -0.92% | [-1.82%, +0.08%] | n/a | n/a | n/a | +10.84% (+0.97) | +10.84% (+0.97) |
| Always-Bullish Baseline | 20d Medium | 120 | 58.3% | +0.61% | [-1.37%, +2.81%] | n/a | n/a | n/a | +31.18% (+1.27) | +31.18% (+1.27) |
| Prior-1W Momentum Baseline | 5d Short | 117 | 53.8% | -0.28% | [-0.92%, +0.38%] | +0.1693 | +0.182 | n/a | +9.05% (+1.59) | +3.64% (+0.53) |
| Prior-1W Momentum Baseline | 20d Medium | 117 | 51.3% | -0.16% | [-2.55%, +2.83%] | +0.0384 | -0.263 | n/a | +20.30% (+0.87) | +7.90% (+0.32) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 5d Short | 22 | 54.5% | +0.79% | [-0.88%, +3.07%] | +0.1292 | +0.099 | 0.2496 / -0.005 | -0.02% (-0.02) | +0.77% (+0.21) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 20d Medium | 41 | 58.5% | +2.01% | [-2.86%, +9.86%] | +0.0403 | +0.218 | 0.2450 / -0.026 | +13.15% (+0.63) | +9.91% (+0.43) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 5d Short | 2 | 100.0% | +3.93% | [+3.17%, +4.69%] | -0.2295 | -0.755 | 0.2550 / -0.121 | +1.27% (+0.95) | +1.27% (+0.95) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 20d Medium | 11 | 54.5% | +1.73% | [-2.21%, +7.42%] | +0.3303 | +1.054 | 0.2327 / +0.058 | +1.04% (+0.36) | +1.00% (+0.35) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 9 | 22.2% | -0.94% | [-2.58%, +0.48%] | -0.1339 | -0.163 | 0.3106 / -0.258 | -0.21% (-0.17) | -1.29% (-1.10) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 29 | 48.3% | +2.88% | [-3.19%, +14.51%] | +0.0984 | +0.060 | 0.2679 / -0.073 | +10.01% (+0.49) | +9.80% (+0.45) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 1 | 100.0% | +3.17% | n/a | n/a | n/a | 0.1521 / n/a | +0.49% (+0.58) | +0.49% (+0.58) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 11 | 54.5% | -0.72% | [-3.45%, +0.63%] | +0.3909 | n/a | 0.2415 / +0.026 | +1.59% (+0.67) | +0.73% (+0.23) |

## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum vs Alpha-Risk-Overlay)

| Track | Policy | NO_EDGE % | Active Cov | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Baseline | 35.8% | 62.5% | 75 | 54.7% | +1.14% | +0.88% | +2.01% (+0.82) | -0.82% (-0.07) | 5.24% |
| Full-Desk (Track 1B Unblinded) | Calibrated Quorum | 15.0% | 18.3% | 22 | 54.5% | +0.79% | +0.52% | -0.02% (-0.02) | +0.77% (+0.21) | 1.73% |
| Full-Desk (Track 1B Unblinded) | Alpha-Risk-Overlay | 92.5% | 7.5% | 9 | 22.2% | -0.94% | -1.20% | -0.21% (-0.17) | -1.29% (-1.10) | 1.29% |
| Full-Desk (Track 1A Blinded) | Baseline | 37.5% | 60.0% | 24 | 54.2% | +0.33% | +0.04% | +1.44% (+1.00) | -1.91% (-0.43) | 3.09% |
| Full-Desk (Track 1A Blinded) | Calibrated Quorum | 50.0% | 5.0% | 2 | 100.0% | +3.93% | +3.78% | +1.27% (+0.95) | +1.27% (+0.95) | 0.00% |
| Full-Desk (Track 1A Blinded) | Alpha-Risk-Overlay | 97.5% | 2.5% | 1 | 100.0% | +3.17% | +3.02% | +0.49% (+0.58) | +0.49% (+0.58) | 0.00% |

## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier

### Volatility (VIX) & Enrichment (SEC XBRL Fundamentals vs Technical-Only) Regimes

| Cohort | Dimension | Regime | N Cells | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp | L/S Comp |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 50 | 34 | 55.9% | +0.93% | +0.66% | -0.09% | -1.48% |
| Full-Desk (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 70 | 41 | 53.7% | +1.32% | +1.06% | +2.10% | +0.66% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 75 | 54.7% | +1.14% | +0.88% | +2.01% | -0.82% |
| Single-LLM (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 50 | 19 | 52.6% | -0.19% | -0.49% | +0.15% | -1.79% |
| Single-LLM (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 70 | 20 | 50.0% | +0.82% | +0.53% | -0.19% | -0.82% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 39 | 51.3% | +0.33% | +0.04% | -0.04% | -2.59% |
| Full-Desk (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 40 | 24 | 54.2% | +0.33% | +0.04% | +1.44% | -1.91% |
| Full-Desk (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 24 | 54.2% | +0.33% | +0.04% | +1.44% | -1.91% |
| Single-LLM (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 40 | 15 | 33.3% | -0.75% | -1.05% | +0.46% | -3.50% |
| Single-LLM (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 15 | 33.3% | -0.75% | -1.05% | +0.46% | -3.50% |
| Always-Bullish Baseline | VIX | High-VIX (VIX >= 20) | 50 | 50 | 52.0% | -1.37% | -1.64% | +2.86% | +2.86% |
| Always-Bullish Baseline | VIX | Calm-VIX (VIX < 20) | 70 | 70 | 55.7% | -0.61% | -0.88% | +7.76% | +7.76% |
| Always-Bullish Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 120 | 54.2% | -0.92% | -1.20% | +10.84% | +10.84% |
| Prior-1W Momentum Baseline | VIX | High-VIX (VIX >= 20) | 50 | 47 | 51.1% | -0.02% | -0.29% | +3.14% | +1.72% |
| Prior-1W Momentum Baseline | VIX | Calm-VIX (VIX < 20) | 70 | 70 | 55.7% | -0.45% | -0.72% | +5.72% | +1.89% |
| Prior-1W Momentum Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 117 | 53.8% | -0.28% | -0.55% | +9.05% | +3.64% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 50 | 11 | 63.6% | +0.27% | +0.02% | -0.13% | +0.62% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 70 | 11 | 45.5% | +1.32% | +1.01% | +0.10% | +0.15% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 22 | 54.5% | +0.79% | +0.52% | -0.02% | +0.77% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 40 | 2 | 100.0% | +3.93% | +3.78% | +1.27% | +1.27% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 2 | 100.0% | +3.93% | +3.78% | +1.27% | +1.27% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | High-VIX (VIX >= 20) | 50 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | Calm-VIX (VIX < 20) | 70 | 9 | 22.2% | -0.94% | -1.20% | -0.21% | -1.29% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 9 | 22.2% | -0.94% | -1.20% | -0.21% | -1.29% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | VIX | Calm-VIX (VIX < 20) | 40 | 1 | 100.0% | +3.17% | +3.02% | +0.49% | +0.49% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 1 | 100.0% | +3.17% | +3.02% | +0.49% | +0.49% |

### Conviction Threshold Frontier (`conv >= 2`, `>= 3`, `>= 4`)

| Cohort | Threshold | Active Calls | Coverage % | Active Hit Rate | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Comp (2x bps) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | `conv >= 2` | 75/120 | 62.5% | 54.7% | +1.14% | +2.01% (+0.82) | -0.82% (-0.07) | -2.79% |
| Full-Desk (Track 1B Unblinded) | `conv >= 3` | 69/120 | 57.5% | 53.6% | +0.70% | +2.01% (+0.82) | -2.59% (-0.25) | -4.39% |
| Full-Desk (Track 1B Unblinded) | `conv >= 4` | 32/120 | 26.7% | 53.1% | +0.54% | -0.07% (-0.05) | -0.39% (-0.08) | -1.31% |
| Single-LLM (Track 1B Unblinded) | `conv >= 2` | 39/120 | 32.5% | 51.3% | +0.33% | -0.04% (-0.03) | -2.59% (-0.56) | -3.70% |
| Single-LLM (Track 1B Unblinded) | `conv >= 3` | 24/120 | 20.0% | 45.8% | -0.56% | -0.04% (-0.03) | -2.16% (-0.61) | -2.83% |
| Single-LLM (Track 1B Unblinded) | `conv >= 4` | 1/120 | 0.8% | 100.0% | +3.17% | +0.49% (+0.58) | +0.49% (+0.58) | +0.47% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 2` | 24/40 | 60.0% | 54.2% | +0.33% | +1.44% (+1.00) | -1.91% (-0.43) | -2.61% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 3` | 22/40 | 55.0% | 50.0% | +0.21% | +1.44% (+1.00) | -2.25% (-0.50) | -2.89% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 4` | 6/40 | 15.0% | 83.3% | +2.70% | +1.44% (+0.91) | +1.49% (+0.95) | +1.35% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 2` | 15/40 | 37.5% | 33.3% | -0.75% | +0.46% (+0.54) | -3.50% (-1.16) | -3.94% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 3` | 3/40 | 7.5% | 66.7% | +2.39% | +0.66% (+0.83) | +0.51% (+0.53) | +0.44% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 4` | 1/40 | 2.5% | 100.0% | +3.17% | +0.49% (+0.58) | +0.49% (+0.58) | +0.47% |
| Always-Bullish Baseline | `conv >= 2` | 120/120 | 100.0% | 54.2% | -0.92% | +10.84% (+0.97) | +10.84% (+0.97) | +7.27% |
| Always-Bullish Baseline | `conv >= 3` | 120/120 | 100.0% | 54.2% | -0.92% | +10.84% (+0.97) | +10.84% (+0.97) | +7.27% |
| Always-Bullish Baseline | `conv >= 4` | 0/120 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Prior-1W Momentum Baseline | `conv >= 2` | 117/120 | 97.5% | 53.8% | -0.28% | +9.05% (+1.59) | +3.64% (+0.53) | +0.40% |
| Prior-1W Momentum Baseline | `conv >= 3` | 117/120 | 97.5% | 53.8% | -0.28% | +9.05% (+1.59) | +3.64% (+0.53) | +0.40% |
| Prior-1W Momentum Baseline | `conv >= 4` | 0/120 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 2` | 22/120 | 18.3% | 54.5% | +0.79% | -0.02% (-0.02) | +0.77% (+0.21) | +0.16% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 3` | 22/120 | 18.3% | 54.5% | +0.79% | -0.02% (-0.02) | +0.77% (+0.21) | +0.16% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 4` | 4/120 | 3.3% | 75.0% | +3.97% | +0.46% (+0.55) | +1.80% (+0.75) | +1.74% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 2` | 2/40 | 5.0% | 100.0% | +3.93% | +1.27% (+0.95) | +1.27% (+0.95) | +1.24% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 3` | 2/40 | 5.0% | 100.0% | +3.93% | +1.27% (+0.95) | +1.27% (+0.95) | +1.24% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 4` | 0/40 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 2` | 9/120 | 7.5% | 22.2% | -0.94% | -0.21% (-0.17) | -1.29% (-1.10) | -1.52% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 3` | 9/120 | 7.5% | 22.2% | -0.94% | -0.21% (-0.17) | -1.29% (-1.10) | -1.52% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 4` | 3/120 | 2.5% | 33.3% | +0.51% | +0.46% (+0.55) | -0.16% (-0.68) | -0.23% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 2` | 1/40 | 2.5% | 100.0% | +3.17% | +0.49% (+0.58) | +0.49% (+0.58) | +0.47% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 3` | 1/40 | 2.5% | 100.0% | +3.17% | +0.49% (+0.58) | +0.49% (+0.58) | +0.47% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 4` | 0/40 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |

## 13. Transaction-Cost Stress Sensitivity (Gross 0x vs Standard 1x 15/40 bps vs Stressed 2x 30/80 bps)

| Cohort | Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | +0.17% | +1.41% | +2.47% (+0.99) | +1.18% (+0.14) | — |
| Full-Desk (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -0.09% | +1.14% | +2.01% (+0.82) | -0.82% (-0.07) | — |
| Full-Desk (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.36% | +0.88% | +1.55% (+0.64) | -2.79% (-0.29) | -1.97% |
| Single-LLM (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -0.37% | +0.62% | +0.20% (+0.15) | -1.48% (-0.32) | — |
| Single-LLM (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -0.66% | +0.33% | -0.04% (-0.03) | -2.59% (-0.56) | — |
| Single-LLM (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.96% | +0.04% | -0.28% (-0.22) | -3.70% (-0.80) | -1.10% |
| Full-Desk (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -0.50% | +0.63% | +1.52% (+1.00) | -1.21% (-0.28) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -0.79% | +0.33% | +1.44% (+1.00) | -1.91% (-0.43) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.09% | +0.04% | +1.37% (+1.00) | -2.61% (-0.57) | -0.70% |
| Single-LLM (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -2.06% | -0.45% | +0.51% (+0.59) | -3.06% (-1.08) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -2.36% | -0.75% | +0.46% (+0.54) | -3.50% (-1.16) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.66% | -1.05% | +0.42% (+0.49) | -3.94% (-1.23) | -0.44% |
| Always-Bullish Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +1.15% | -0.65% | +14.52% (+1.28) | +14.52% (+1.28) | — |
| Always-Bullish Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +0.88% | -0.92% | +10.84% (+0.97) | +10.84% (+0.97) | — |
| Always-Bullish Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | +0.60% | -1.20% | +7.27% (+0.67) | +7.27% (+0.67) | -3.57% |
| Prior-1W Momentum Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +0.58% | -0.00% | +10.89% (+1.84) | +6.97% (+1.00) | — |
| Prior-1W Momentum Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +0.31% | -0.28% | +9.05% (+1.59) | +3.64% (+0.53) | — |
| Prior-1W Momentum Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | +0.04% | -0.55% | +7.23% (+1.32) | +0.40% (+0.07) | -3.24% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | +0.63% | +1.07% | +0.15% (+0.14) | +1.38% (+0.37) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | +0.36% | +0.79% | -0.02% (-0.02) | +0.77% (+0.21) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | +0.08% | +0.52% | -0.19% (-0.16) | +0.16% (+0.05) | -0.61% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | +6.48% | +4.08% | +1.30% (+0.95) | +1.30% (+0.95) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | +6.33% | +3.93% | +1.27% (+0.95) | +1.27% (+0.95) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | +6.18% | +3.78% | +1.24% (+0.95) | +1.24% (+0.95) | -0.03% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | -1.18% | -0.67% | -0.11% (-0.09) | -1.06% (-1.10) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | -1.44% | -0.94% | -0.21% (-0.17) | -1.29% (-1.10) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.70% | -1.20% | -0.31% (-0.24) | -1.52% (-1.10) | -0.23% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | +5.03% | +3.32% | +0.50% (+0.58) | +0.50% (+0.58) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | +4.88% | +3.17% | +0.49% (+0.58) | +0.49% (+0.58) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | +4.73% | +3.02% | +0.47% (+0.58) | +0.47% (+0.58) | -0.01% |

## 14. Alpha-Desk + Risk-Overlay Gate Diagnostics (5d & 20d)

| Cohort | Horizon | Eval | Passed (%) | Gated (%) | VIX>=20 | high_vix_gate | risk_officer_veto | cost_hurdle_gate | insufficient_alpha_quorum | alpha_opposition | low_alpha_conviction | Other Gates |
|---|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 120 | 9 (7.5%) | 111 (92.5%) | 50 | 7 | 0 | 0 | 41 | 0 | 6 | alpha_tie:2, insufficient_alpha_weighted_share:2, no_alpha_directional_votes:53 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 120 | 29 (24.2%) | 91 (75.8%) | 50 | 13 | 0 | 0 | 35 | 1 | 14 | insufficient_alpha_weighted_share:4, no_alpha_directional_votes:24 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 40 | 1 (2.5%) | 39 (97.5%) | 0 | 0 | 0 | 0 | 17 | 0 | 4 | alpha_tie:1, no_alpha_directional_votes:17 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 40 | 11 (27.5%) | 29 (72.5%) | 0 | 0 | 0 | 0 | 12 | 1 | 6 | alpha_tie:3, no_alpha_directional_votes:7 |
