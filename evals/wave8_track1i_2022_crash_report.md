# MarketPulse Institutional Backtest Report — gemini-helium-medium

> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.

> Generated: `2027-01-01T08:38:39+00:00` · `git_sha=a881576d4daa` · `execution=next_open` · `frictions=15 bps US / 40 bps HKEX` · `bootstrap B=10000` (`block_L=2`, `seed=42`)

> Universe (10): `0003.HK, 0066.HK, 0386.HK, 2388.HK, 2628.HK, ABBV, CRM, NFLX, SCHW, WMT` · Cutoffs (10): `2022-01-21, 2022-02-25, 2022-03-31, 2022-05-06, 2022-06-10, 2022-07-15, 2022-08-19, 2022-09-23, 2022-10-28, 2022-12-02`

## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability

| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | 100 | 0 | 0 | 28.0% | 72.0% | 43.58 | 55.6% (40/72) | 40.0% | 46.0% | +9.6% | [44.1%, 66.5%] | 0.410 | 0.022 | -0.54% |
| Single-LLM (Track 1B Unblinded) | 100 | 100 | 0 | 0 | 16.0% | 38.0% | 47.88 | 52.6% (20/38) | 39.0% | 46.0% | +6.6% | [37.3%, 67.5%] | 0.871 | 0.521 | -0.31% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 30.0% | 70.0% | 17.19 | 64.3% (18/28) | 45.0% | 42.5% | +21.8% | [45.8%, 79.3%] | 0.185 | 0.086 | +1.33% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 57.5% | 27.5% | 12.8 | 81.8% (9/11) | 27.5% | 42.5% | +39.3% | [52.3%, 94.9%] | 0.065 | 0.003 | +2.28% |
| Always-Bullish Baseline | 100 | 100 | 0 | 0 | 0.0% | 100.0% | 52.63 | 46.0% (46/100) | 46.0% | 46.0% | +0.0% | [36.6%, 55.7%] | 0.484 | 1.000 | -0.30% |
| Prior-1W Momentum Baseline | 100 | 100 | 0 | 0 | 1.0% | 99.0% | 52.37 | 55.6% (55/99) | 55.0% | 46.0% | +9.6% | [45.7%, 65.0%] | 0.315 | 0.086 | -0.21% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 100 | 100 | 0 | 0 | 30.0% | 27.0% | 42.32 | 51.8% (14/27) | 29.0% | 46.0% | +5.9% | [34.0%, 69.3%] | 1.000 | 0.706 | -0.37% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 40 | 40 | 0 | 0 | 72.5% | 22.5% | 9.21 | 66.7% (6/9) | 15.0% | 42.5% | +24.2% | [35.4%, 87.9%] | 0.508 | 0.199 | +2.01% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 100 | 100 | 0 | 0 | 93.0% | 7.0% | 6.32 | 57.1% (4/7) | 4.0% | 46.0% | +11.1% | [25.1%, 84.2%] | 1.000 | 0.108 | -0.14% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 40 | 40 | 0 | 0 | 100.0% | 0.0% | 0.0 | n/a | 0.0% | 42.5% | n/a | n/a | n/a | n/a | n/a |

## 2. Date-Clustered & Moving-Block Bootstrap Significance

| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | +13.9% | [-3.0%, +33.8%] | 0.0703 | 0.1406 | 10 (72) |
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | +13.9% | [-2.5%, +33.3%] | 0.0506 | 0.1012 | 10 (72) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -0.54% | [-1.70%, +0.83%] | 0.7888 | 0.4226 | 10 (72) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -0.54% | [-1.78%, +0.86%] | 0.7739 | 0.4524 | 10 (72) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | +5.3% | [-20.5%, +32.3%] | 0.3659 | 0.7317 | 10 (38) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | +5.3% | [-22.0%, +36.7%] | 0.3333 | 0.6665 | 10 (38) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -0.31% | [-1.88%, +1.64%] | 0.6391 | 0.7219 | 10 (38) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -0.31% | [-2.29%, +1.57%] | 0.6375 | 0.7251 | 10 (38) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | +17.9% | [-6.2%, +50.0%] | 0.0918 | 0.1836 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | +17.9% | [+16.7%, +25.0%] | 0.0001 | 0.0002 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | +1.33% | [-0.48%, +3.75%] | 0.1770 | 0.3540 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | +1.33% | [-0.48%, +3.75%] | 0.3267 | 0.6533 | 4 (28) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | +45.5% | [+0.0%, +100.0%] | 0.0359 | 0.0718 | 3 (11) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | +45.5% | [+18.2%, +66.7%] | 0.0001 | 0.0002 | 3 (11) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | +2.28% | [-1.62%, +5.09%] | 0.1464 | 0.2928 | 3 (11) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | +2.28% | [-0.58%, +2.28%] | 0.2519 | 0.5037 | 3 (11) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (100) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (100) |
| Always-Bullish Baseline | Net Excess Return | Cluster (L=1) | -0.30% | [-1.31%, +0.53%] | 0.7085 | 0.5831 | 10 (100) |
| Always-Bullish Baseline | Net Excess Return | Block (L=2) | -0.30% | [-1.40%, +0.48%] | 0.7836 | 0.4330 | 10 (100) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +9.1% | [-9.1%, +27.0%] | 0.1745 | 0.3490 | 10 (99) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Block (L=2) | +9.1% | [-6.0%, +28.3%] | 0.1000 | 0.2000 | 10 (99) |
| Prior-1W Momentum Baseline | Net Excess Return | Cluster (L=1) | -0.21% | [-1.08%, +0.66%] | 0.6876 | 0.6249 | 10 (99) |
| Prior-1W Momentum Baseline | Net Excess Return | Block (L=2) | -0.21% | [-0.74%, +0.04%] | 0.9527 | 0.0948 | 10 (99) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | +3.7% | [-20.7%, +27.3%] | 0.4558 | 0.9115 | 9 (27) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | +3.7% | [-19.2%, +29.6%] | 0.4639 | 0.9277 | 9 (27) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Cluster (L=1) | -0.37% | [-1.45%, +0.80%] | 0.7457 | 0.5087 | 9 (27) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Block (L=2) | -0.37% | [-1.82%, +0.74%] | 0.8006 | 0.3990 | 9 (27) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | +22.2% | [+0.0%, +50.0%] | 0.2996 | 0.5991 | 3 (9) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | +22.2% | [+0.0%, +40.0%] | 0.2463 | 0.4926 | 3 (9) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Cluster (L=1) | +2.01% | [-0.60%, +5.41%] | 0.0370 | 0.0740 | 3 (9) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Block (L=2) | +2.01% | [+0.08%, +2.01%] | 0.0001 | 0.0002 | 3 (9) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | +28.6% | [-28.6%, +100.0%] | 0.2626 | 0.5251 | 4 (7) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | +28.6% | [+0.0%, +50.0%] | 0.4540 | 0.9079 | 4 (7) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | -0.14% | [-2.87%, +2.08%] | 0.5647 | 0.8707 | 4 (7) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | -0.14% | [-2.76%, +1.46%] | 0.8872 | 0.2258 | 4 (7) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | n/a | n/a | n/a | n/a | 0 (0) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | n/a | n/a | n/a | n/a | 0 (0) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | n/a | n/a | n/a | n/a | 0 (0) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | n/a | n/a | n/a | n/a | 0 (0) |

## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR

| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | +0.0326 | 0.7476 | 10 | +0.0467 | 0.4339 | +0.108 | 60.0% |
| Single-LLM (Track 1B Unblinded) | 100 | +0.0591 | 0.5594 | 10 | +0.0662 | 0.4534 | +0.146 | 60.0% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | +0.2214 | 0.1697 | 4 | +0.3002 | 0.1092 | +2.750 | 100.0% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | +0.3984 | 0.0109 | 4 | +0.4174 | 0.2682 | +1.557 | 100.0% |
| Always-Bullish Baseline | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Prior-1W Momentum Baseline | 100 | -0.0593 | 0.5578 | 10 | -0.0982 | 0.4115 | -0.238 | 40.0% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 70 | -0.0213 | 0.8612 | 9 | +0.2103 | 0.3173 | +0.663 | 66.7% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 11 | +0.1727 | 0.6115 | 2 | +0.6500 | 0.2121 | +3.064 | 100.0% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 7 | +0.2342 | 0.6132 | 1 | +1.0000 | n/a | n/a | 100.0% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |

## 4. Probability Calibration & Brier Skill Score

| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | 0.2487 | 0.2484 | -0.0012 | 0.0078 | 0.39 / 0.29 (7) | 0.47 / 0.47 (93) | n/a (0) |
| Single-LLM (Track 1B Unblinded) | 100 | 0.2501 | 0.2484 | -0.0068 | 0.0129 | 0.38 / 0.30 (10) | 0.47 / 0.48 (90) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 0.2424 | 0.2444 | +0.0081 | 0.0515 | 0.39 / 0.00 (1) | 0.48 / 0.44 (39) | n/a (0) |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 0.2389 | 0.2444 | +0.0224 | 0.0510 | 0.39 / 0.00 (1) | 0.48 / 0.44 (39) | n/a (0) |
| Always-Bullish Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Prior-1W Momentum Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 70 | 0.2516 | 0.2492 | -0.0097 | 0.0248 | 0.39 / 0.29 (7) | 0.48 / 0.49 (63) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 11 | 0.2431 | 0.2314 | -0.0505 | 0.1006 | n/a (0) | 0.46 / 0.36 (11) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 7 | 0.2402 | 0.2041 | -0.1770 | 0.1357 | 0.39 / 0.20 (5) | 0.50 / 0.50 (2) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |

## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)

| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 60.0% / -0.56% (5) | 52.4% / -0.79% (21) | 56.5% / -0.42% (46) | -0.035 | +0.047 | False |
| Single-LLM (Track 1B Unblinded) | 42.9% / +0.97% (56) | 50.0% / -0.99% (24) | 75.0% / +0.61% (4) | +0.115 | -0.051 | True |
| Full-Desk (Track 1A Blinded --anonymize) | n/a (0) | 100.0% / +2.39% (3) | 60.0% / +1.20% (25) | -0.588 | -0.372 | False |
| Single-LLM (Track 1A Blinded --anonymize) | 54.5% / +3.65% (11) | 83.3% / +1.13% (6) | n/a (0) | +0.288 | -0.116 | True |
| Always-Bullish Baseline | n/a (0) | 46.0% / -0.30% (100) | n/a (0) | n/a | n/a | None |
| Prior-1W Momentum Baseline | n/a (0) | 55.6% / -0.21% (99) | n/a (0) | n/a | n/a | None |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 34.9% / n/a (43) | 38.5% / -0.76% (13) | 64.3% / -0.00% (14) | +0.202 | +0.124 | True |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 0.0% / n/a (2) | 62.5% / +1.42% (8) | 100.0% / +6.69% (1) | +0.553 | +0.411 | True |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | n/a (0) | 50.0% / +0.11% (6) | 100.0% / -1.65% (1) | +0.354 | -0.408 | True |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | n/a (0) | n/a (0) | n/a (0) | n/a | n/a | None |

## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)

| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Long-Only (L/O) | 10 | -1.45% | -1.722 | 1.49% | 10 | 32.5 bps | +2.93% | +0.528 |
| Full-Desk (Track 1B Unblinded) | Long/Short (L/S) | 10 | +0.59% | +0.139 | 5.25% | 72 | 25.8 bps | +4.97% | +0.578 |
| Equal-Weighted Benchmark | B&H (2800.HK/SPY) | 10 | -4.38% | -0.779 | 6.98% | 0 | 0.0 bps | +0.00% | n/a |
| Single-LLM (Track 1B Unblinded) | Long-Only (L/O) | 10 | -0.34% | -0.962 | 0.36% | 2 | 27.5 bps | +4.04% | +0.705 |
| Single-LLM (Track 1B Unblinded) | Long/Short (L/S) | 10 | +1.97% | +0.577 | 3.11% | 38 | 22.9 bps | +6.34% | +0.925 |
| Full-Desk (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | +0.20% | +0.660 | 0.16% | 5 | 20.0 bps | +0.41% | +0.062 |
| Full-Desk (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | +3.05% | +1.835 | 0.45% | 28 | 24.8 bps | +3.25% | +0.515 |
| Single-LLM (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | +0.07% | +0.925 | 0.01% | 2 | 27.5 bps | +0.28% | +0.035 |
| Single-LLM (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | +3.40% | +1.751 | 0.00% | 11 | 21.8 bps | +3.60% | +0.771 |
| Always-Bullish Baseline | Long-Only (L/O) | 10 | -7.19% | -1.455 | 7.69% | 100 | 27.5 bps | -2.81% | -0.596 |
| Always-Bullish Baseline | Long/Short (L/S) | 10 | -7.19% | -1.455 | 7.69% | 100 | 27.5 bps | -2.81% | -0.596 |
| Prior-1W Momentum Baseline | Long-Only (L/O) | 10 | -2.75% | -0.772 | 4.39% | 40 | 27.5 bps | +1.63% | +0.229 |
| Prior-1W Momentum Baseline | Long/Short (L/S) | 10 | -1.73% | -0.270 | 4.40% | 99 | 27.4 bps | +2.64% | +0.267 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long-Only (L/O) | 10 | -0.34% | -0.962 | 0.36% | 2 | 27.5 bps | +4.04% | +0.705 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long/Short (L/S) | 10 | +0.29% | +0.136 | 1.46% | 27 | 21.5 bps | +4.67% | +0.646 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long-Only (L/O) | 4 | -0.01% | -1.057 | 0.01% | 1 | 15.0 bps | +0.20% | +0.019 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long/Short (L/S) | 4 | +1.90% | +2.103 | 0.00% | 9 | 20.6 bps | +2.11% | +0.391 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long-Only (L/O) | 10 | -0.36% | -1.022 | 0.36% | 1 | 15.0 bps | +4.02% | +0.701 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long/Short (L/S) | 10 | +0.52% | +0.417 | 0.66% | 7 | 18.6 bps | +4.89% | +0.844 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long-Only (L/O) | 4 | +0.00% | n/a | 0.00% | 0 | n/a | +0.20% | +0.021 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long/Short (L/S) | 4 | +0.00% | n/a | 0.00% | 0 | n/a | +0.20% | +0.021 |

## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Unblinded) vs Single-LLM (Unblinded) | 100 | 62 | 54.8% | 48.4% | +6.5% | 7/3 (p=0.3438) | [+1.6%, +11.9%] | +0.00% [+0.00%, +0.00%] | 44.0% | 0.0% | — |
| Full-Desk (Unblinded) vs Always-Bullish | 100 | 72 | 55.6% | 41.7% | +13.9% | 36/26 (p=0.2529) | [-3.1%, +33.3%] | -0.14% [-2.29%, +2.50%] | 10.0% | 86.1% | — |
| Full-Desk (Unblinded) vs Prior-1W Momentum | 100 | 72 | 55.6% | 52.8% | +2.8% | 11/9 (p=0.8238) | [-9.1%, +17.6%] | +0.07% [-1.27%, +1.52%] | 53.0% | 27.8% | — |
| Single-LLM (Unblinded) vs Always-Bullish | 100 | 84 | 46.4% | 48.8% | -2.4% | 25/27 (p=0.8899) | [-14.3%, +8.9%] | +0.27% [-2.71%, +3.93%] | 2.0% | 94.7% | — |
| Single-LLM (Unblinded) vs Prior-1W Momentum | 100 | 83 | 47.0% | 53.0% | -6.0% | 12/17 (p=0.4583) | [-23.1%, +12.0%] | +0.98% [-0.75%, +3.24%] | 29.0% | 23.7% | — |
| Full-Desk (Blinded) vs Single-LLM (Blinded) | 40 | 16 | 87.5% | 68.8% | +18.8% | 3/0 (p=0.2500) | [+0.0%, +46.2%] | +0.00% [+0.00%, +0.00%] | 55.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Full-Desk Baseline (Unblinded) | 100 | 7 | 57.1% | 57.1% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 35.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Calibrated Quorum (Unblinded) | 100 | 7 | 57.1% | 57.1% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 37.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Single-LLM (Unblinded) | 100 | 7 | 57.1% | 57.1% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 23.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Always-Bullish | 100 | 7 | 57.1% | 28.6% | +28.6% | 4/2 (p=0.6875) | [-28.6%, +100.0%] | +1.60% [-2.20%, +4.62%] | 1.0% | 85.7% | — |
| Alpha-Risk-Overlay (Unblinded) vs Prior-1W Momentum | 100 | 7 | 57.1% | 42.9% | +14.3% | 2/1 (p=1.0000) | [-33.3%, +66.7%] | -0.23% [-2.20%, +0.84%] | 5.0% | 42.9% | — |
| Alpha-Risk-Overlay (Blinded) vs Single-LLM (Blinded) | 40 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | 57.5% | n/a | — |
| Full-Desk (Unblinded) vs Full-Desk (Blinded) | 40 | 26 | 61.5% | 65.4% | -3.9% | 0/1 (p=1.0000) | [-10.0%, +0.0%] | -0.13% [-0.34%, +0.00%] | 80.0% | 3.9% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Single-LLM (Unblinded) vs Single-LLM (Blinded) | 40 | 15 | 73.3% | 66.7% | +6.7% | 1/0 (p=1.0000) | [+0.0%, +30.0%] | +0.00% [+0.00%, +0.00%] | 35.0% | 0.0% | POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT |
| Alpha-Risk-Overlay (Unblinded) vs Alpha-Risk-Overlay (Blinded) | 40 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | 95.0% | n/a | NO_MEMORIZATION_ADVANTAGE_DETECTED |

## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit

| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 72.0% | 18.0% | 37 (19) | 100.0% | 0.0% | none |
| Single-LLM (Track 1B Unblinded) | 97.0% | 0.0% | 3 (0) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize) | 85.0% | 2.5% | 9 (1) | 100.0% | 0.0% | none |
| Single-LLM (Track 1A Blinded --anonymize) | 97.5% | 2.5% | 1 (1) | 100.0% | 0.0% | none |
| Always-Bullish Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Prior-1W Momentum Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 72.0% | 18.0% | 37 (19) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 85.0% | 2.5% | 9 (1) | 100.0% | 0.0% | none |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 72.0% | 18.0% | 37 (19) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 85.0% | 2.5% | 9 (1) | 100.0% | 0.0% | none |

### Specialist Votes — Full-Desk (Track 1B Unblinded)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 20.0% | 35 | 51.4% | -0.69% | 81.0% | 0 |
| Risk Analyst | 100 | 0 | 1.0% | 51 | 58.8% | -0.41% | 90.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 6.0% | 31 | 51.6% | +0.15% | 96.0% | 0 |
| Value Analyst | 100 | 0 | 78.0% | 19 | 68.4% | +0.36% | 98.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 45.0% | 15 | 80.0% | +2.56% | 97.5% | 0 |
| Risk Analyst | 40 | 0 | 35.0% | 20 | 55.0% | +1.30% | 95.0% | 0 |
| Supply Chain Analyst | 40 | 0 | 65.0% | 6 | 66.7% | +0.84% | 92.5% | 0 |
| Value Analyst | 40 | 0 | 80.0% | 4 | 75.0% | -0.24% | 95.0% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 20.0% | 35 | 51.4% | -0.69% | 81.0% | 0 |
| Risk Analyst | 100 | 0 | 1.0% | 51 | 58.8% | -0.41% | 90.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 6.0% | 31 | 51.6% | +0.15% | 96.0% | 0 |
| Value Analyst | 100 | 0 | 78.0% | 19 | 68.4% | +0.36% | 98.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 45.0% | 15 | 80.0% | +2.56% | 97.5% | 0 |
| Risk Analyst | 40 | 0 | 35.0% | 20 | 55.0% | +1.30% | 95.0% | 0 |
| Supply Chain Analyst | 40 | 0 | 65.0% | 6 | 66.7% | +0.84% | 92.5% | 0 |
| Value Analyst | 40 | 0 | 80.0% | 4 | 75.0% | -0.24% | 95.0% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 20.0% | 35 | 51.4% | -0.69% | 81.0% | 0 |
| Risk Analyst | 100 | 0 | 1.0% | 51 | 58.8% | -0.41% | 90.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 6.0% | 31 | 51.6% | +0.15% | 96.0% | 0 |
| Value Analyst | 100 | 0 | 78.0% | 19 | 68.4% | +0.36% | 98.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 45.0% | 15 | 80.0% | +2.56% | 97.5% | 0 |
| Risk Analyst | 40 | 0 | 35.0% | 20 | 55.0% | +1.30% | 95.0% | 0 |
| Supply Chain Analyst | 40 | 0 | 65.0% | 6 | 66.7% | +0.84% | 92.5% | 0 |
| Value Analyst | 40 | 0 | 80.0% | 4 | 75.0% | -0.24% | 95.0% | 0 |

## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)

| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | US | 15 bps | 41 | 58.5% | -0.30% | +3.93% | -0.74% |
| Full-Desk (Track 1B Unblinded) | HK | 40 bps | 31 | 51.6% | -0.85% | -2.98% | -2.16% |
| Single-LLM (Track 1B Unblinded) | US | 15 bps | 26 | 53.8% | +0.05% | +4.55% | -0.71% |
| Single-LLM (Track 1B Unblinded) | HK | 40 bps | 12 | 50.0% | -1.09% | -0.79% | +0.04% |
| Full-Desk (Track 1A Blinded --anonymize) | US | 15 bps | 17 | 76.5% | +1.72% | +8.46% | +0.25% |
| Full-Desk (Track 1A Blinded --anonymize) | HK | 40 bps | 11 | 45.5% | +0.72% | -2.28% | +0.16% |
| Single-LLM (Track 1A Blinded --anonymize) | US | 15 bps | 8 | 87.5% | +3.35% | +6.90% | -0.01% |
| Single-LLM (Track 1A Blinded --anonymize) | HK | 40 bps | 3 | 66.7% | -0.57% | -0.07% | +0.16% |
| Always-Bullish Baseline | US | 15 bps | 50 | 44.0% | +0.24% | -7.62% | -7.62% |
| Always-Bullish Baseline | HK | 40 bps | 50 | 48.0% | -0.84% | -7.20% | -7.20% |
| Prior-1W Momentum Baseline | US | 15 bps | 50 | 52.0% | -0.28% | -2.96% | -4.28% |
| Prior-1W Momentum Baseline | HK | 40 bps | 49 | 59.2% | -0.14% | -0.72% | -1.35% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | US | 15 bps | 20 | 50.0% | -0.75% | -0.27% | -0.71% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | HK | 40 bps | 7 | 57.1% | +0.71% | +0.76% | +0.04% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | US | 15 bps | 7 | 71.4% | +2.46% | +4.05% | -0.01% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | HK | 40 bps | 2 | 50.0% | +0.44% | -0.23% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | US | 15 bps | 6 | 66.7% | -0.23% | +1.38% | -0.71% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | HK | 40 bps | 1 | 0.0% | +0.35% | -0.37% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | US | 15 bps | 0 | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | HK | 40 bps | 0 | n/a | n/a | +0.00% | +0.00% |

## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)

| Cohort | Horizon | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Boot Net Ex 95% CI | Pooled Rank IC | ICIR | Brier / BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 5d Short | 72 | 55.6% | -0.54% | [-1.70%, +0.83%] | +0.0326 | +0.108 | 0.2487 / -0.001 | -1.45% (-1.72) | +0.59% (+0.14) |
| Full-Desk (Track 1B Unblinded) | 20d Medium | 61 | 50.8% | -0.01% | [-2.47%, +2.85%] | -0.0390 | -0.028 | 0.2573 / -0.031 | +1.84% (+0.77) | +0.46% (+0.09) |
| Single-LLM (Track 1B Unblinded) | 5d Short | 38 | 52.6% | -0.31% | [-1.88%, +1.64%] | +0.0591 | +0.146 | 0.2501 / -0.007 | -0.34% (-0.96) | +1.97% (+0.58) |
| Single-LLM (Track 1B Unblinded) | 20d Medium | 49 | 44.9% | -0.25% | [-3.32%, +2.98%] | -0.0345 | -0.017 | 0.2601 / -0.042 | +1.67% (+0.74) | -5.15% (-0.56) |
| Full-Desk (Track 1A Blinded --anonymize) | 5d Short | 28 | 64.3% | +1.33% | [-0.48%, +3.75%] | +0.2214 | +2.750 | 0.2424 / +0.008 | +0.20% (+0.66) | +3.05% (+1.83) |
| Full-Desk (Track 1A Blinded --anonymize) | 20d Medium | 32 | 50.0% | +1.62% | [-0.32%, +3.82%] | -0.0990 | +0.030 | 0.2594 / -0.081 | +2.64% (+1.56) | -2.16% (-0.35) |
| Single-LLM (Track 1A Blinded --anonymize) | 5d Short | 11 | 81.8% | +2.28% | [-1.62%, +5.09%] | +0.3984 | +1.557 | 0.2389 / +0.022 | +0.07% (+0.93) | +3.40% (+1.75) |
| Single-LLM (Track 1A Blinded --anonymize) | 20d Medium | 25 | 52.0% | +1.67% | [+0.05%, +4.40%] | -0.1003 | +0.023 | 0.2597 / -0.082 | +3.09% (+1.83) | -2.01% (-0.50) |
| Always-Bullish Baseline | 5d Short | 100 | 46.0% | -0.30% | [-1.31%, +0.53%] | n/a | n/a | n/a | -7.19% (-1.46) | -7.19% (-1.46) |
| Always-Bullish Baseline | 20d Medium | 100 | 52.0% | +0.16% | [-1.79%, +2.04%] | n/a | n/a | n/a | +2.42% (+0.23) | +2.42% (+0.23) |
| Prior-1W Momentum Baseline | 5d Short | 99 | 55.6% | -0.21% | [-1.08%, +0.66%] | -0.0593 | -0.238 | n/a | -2.75% (-0.77) | -1.73% (-0.27) |
| Prior-1W Momentum Baseline | 20d Medium | 99 | 53.5% | -0.09% | [-1.84%, +2.23%] | -0.0159 | -0.169 | n/a | +6.63% (+1.44) | +5.61% (+0.56) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 5d Short | 27 | 51.8% | -0.37% | [-1.45%, +0.80%] | -0.0213 | +0.663 | 0.2516 / -0.010 | -0.34% (-0.96) | +0.29% (+0.14) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 20d Medium | 37 | 54.0% | +1.13% | [-2.59%, +5.53%] | -0.0236 | -0.095 | 0.2581 / -0.053 | +2.87% (+1.12) | +3.73% (+0.49) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 5d Short | 9 | 66.7% | +2.01% | [-0.60%, +5.41%] | +0.1727 | +3.064 | 0.2431 / -0.051 | -0.01% (-1.06) | +1.90% (+2.10) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 20d Medium | 20 | 45.0% | +2.08% | [-0.22%, +5.77%] | -0.1798 | +0.117 | 0.2678 / -0.129 | +1.51% (+1.64) | -3.35% (-0.91) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 7 | 57.1% | -0.14% | [-2.87%, +2.08%] | +0.2342 | n/a | 0.2402 / -0.177 | -0.36% (-1.02) | +0.52% (+0.42) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 15 | 46.7% | +0.61% | [-6.19%, +8.15%] | +0.0000 | n/a | 0.2808 / -0.128 | +1.11% (+0.48) | +3.57% (+0.79) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 0 | n/a | n/a | n/a | n/a | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 5 | 80.0% | +1.58% | [-4.32%, +6.17%] | -0.6000 | n/a | 0.1957 / n/a | +1.90% (+1.96) | +0.97% (+0.59) |

## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum vs Alpha-Risk-Overlay)

| Track | Policy | NO_EDGE % | Active Cov | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Baseline | 28.0% | 72.0% | 72 | 55.6% | -0.54% | -0.79% | -1.45% (-1.72) | +0.59% (+0.14) | 5.25% |
| Full-Desk (Track 1B Unblinded) | Calibrated Quorum | 30.0% | 27.0% | 27 | 51.8% | -0.37% | -0.58% | -0.34% (-0.96) | +0.29% (+0.14) | 1.46% |
| Full-Desk (Track 1B Unblinded) | Alpha-Risk-Overlay | 93.0% | 7.0% | 7 | 57.1% | -0.14% | -0.33% | -0.36% (-1.02) | +0.52% (+0.42) | 0.66% |
| Full-Desk (Track 1A Blinded) | Baseline | 30.0% | 70.0% | 28 | 64.3% | +1.33% | +1.08% | +0.20% (+0.66) | +3.05% (+1.83) | 0.45% |
| Full-Desk (Track 1A Blinded) | Calibrated Quorum | 72.5% | 22.5% | 9 | 66.7% | +2.01% | +1.80% | -0.01% (-1.06) | +1.90% (+2.10) | 0.00% |
| Full-Desk (Track 1A Blinded) | Alpha-Risk-Overlay | 100.0% | 0.0% | 0 | n/a | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | 0.00% |

## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier

### Volatility (VIX) & Enrichment (SEC XBRL Fundamentals vs Technical-Only) Regimes

| Cohort | Dimension | Regime | N Cells | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp | L/S Comp |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 90 | 67 | 55.2% | -0.62% | -0.88% | -1.49% | -0.44% |
| Full-Desk (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 10 | 5 | 60.0% | +0.59% | +0.34% | +0.04% | +1.03% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 50 | 41 | 58.5% | -0.30% | -0.45% | -0.74% | +3.93% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Technical-Only (No PIT Fundamentals) | 50 | 31 | 51.6% | -0.85% | -1.25% | -2.16% | -2.98% |
| Single-LLM (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 90 | 34 | 52.9% | -0.48% | -0.71% | -0.34% | +0.97% |
| Single-LLM (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 10 | 4 | 50.0% | +1.18% | +0.97% | +0.00% | +0.98% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 50 | 26 | 53.8% | +0.05% | -0.10% | -0.71% | +4.55% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Technical-Only (No PIT Fundamentals) | 50 | 12 | 50.0% | -1.09% | -1.49% | +0.04% | -0.79% |
| Full-Desk (Track 1A Blinded --anonymize) | VIX | High-VIX (VIX >= 20) | 40 | 28 | 64.3% | +1.33% | +1.08% | +0.20% | +3.05% |
| Full-Desk (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 20 | 17 | 76.5% | +1.72% | +1.57% | +0.25% | +8.46% |
| Full-Desk (Track 1A Blinded --anonymize) | Fundamentals | Technical-Only (No PIT Fundamentals) | 20 | 11 | 45.5% | +0.72% | +0.32% | +0.16% | -2.28% |
| Single-LLM (Track 1A Blinded --anonymize) | VIX | High-VIX (VIX >= 20) | 40 | 11 | 81.8% | +2.28% | +2.06% | +0.07% | +3.40% |
| Single-LLM (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 20 | 8 | 87.5% | +3.35% | +3.20% | -0.01% | +6.90% |
| Single-LLM (Track 1A Blinded --anonymize) | Fundamentals | Technical-Only (No PIT Fundamentals) | 20 | 3 | 66.7% | -0.57% | -0.97% | +0.16% | -0.07% |
| Always-Bullish Baseline | VIX | High-VIX (VIX >= 20) | 90 | 90 | 43.3% | -0.31% | -0.58% | -6.86% | -6.86% |
| Always-Bullish Baseline | VIX | Calm-VIX (VIX < 20) | 10 | 10 | 70.0% | -0.22% | -0.49% | -0.35% | -0.35% |
| Always-Bullish Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 50 | 50 | 44.0% | +0.24% | +0.09% | -7.62% | -7.62% |
| Always-Bullish Baseline | Fundamentals | Technical-Only (No PIT Fundamentals) | 50 | 50 | 48.0% | -0.84% | -1.24% | -7.20% | -7.20% |
| Prior-1W Momentum Baseline | VIX | High-VIX (VIX >= 20) | 90 | 89 | 55.1% | -0.33% | -0.60% | -2.84% | -2.06% |
| Prior-1W Momentum Baseline | VIX | Calm-VIX (VIX < 20) | 10 | 10 | 60.0% | +0.85% | +0.57% | +0.09% | +0.34% |
| Prior-1W Momentum Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 50 | 50 | 52.0% | -0.28% | -0.43% | -4.28% | -2.96% |
| Prior-1W Momentum Baseline | Fundamentals | Technical-Only (No PIT Fundamentals) | 50 | 49 | 59.2% | -0.14% | -0.54% | -1.35% | -0.72% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 90 | 24 | 50.0% | -0.73% | -0.94% | -0.34% | -0.72% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 10 | 3 | 66.7% | +2.50% | +2.26% | +0.00% | +1.02% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 50 | 20 | 50.0% | -0.75% | -0.90% | -0.71% | -0.27% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Technical-Only (No PIT Fundamentals) | 50 | 7 | 57.1% | +0.71% | +0.31% | +0.04% | +0.76% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 40 | 9 | 66.7% | +2.01% | +1.80% | -0.01% | +1.90% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 20 | 7 | 71.4% | +2.46% | +2.31% | -0.01% | +4.05% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Fundamentals | Technical-Only (No PIT Fundamentals) | 20 | 2 | 50.0% | +0.44% | +0.04% | +0.00% | -0.23% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | High-VIX (VIX >= 20) | 90 | 4 | 50.0% | -2.13% | -2.28% | -0.36% | -0.50% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | Calm-VIX (VIX < 20) | 10 | 3 | 66.7% | +2.50% | +2.26% | +0.00% | +1.02% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 50 | 6 | 66.7% | -0.23% | -0.38% | -0.71% | +1.38% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Fundamentals | Technical-Only (No PIT Fundamentals) | 50 | 1 | 0.0% | +0.35% | -0.05% | +0.00% | -0.37% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | VIX | High-VIX (VIX >= 20) | 40 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 20 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Fundamentals | Technical-Only (No PIT Fundamentals) | 20 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |

### Conviction Threshold Frontier (`conv >= 2`, `>= 3`, `>= 4`)

| Cohort | Threshold | Active Calls | Coverage % | Active Hit Rate | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Comp (2x bps) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | `conv >= 2` | 72/100 | 72.0% | 55.6% | -0.54% | -1.45% (-1.72) | +0.59% (+0.14) | -1.27% |
| Full-Desk (Track 1B Unblinded) | `conv >= 3` | 67/100 | 67.0% | 55.2% | -0.53% | -1.45% (-1.72) | -0.23% (-0.02) | -1.94% |
| Full-Desk (Track 1B Unblinded) | `conv >= 4` | 46/100 | 46.0% | 56.5% | -0.42% | -0.30% (-0.82) | +0.11% (+0.05) | -1.00% |
| Single-LLM (Track 1B Unblinded) | `conv >= 2` | 38/100 | 38.0% | 52.6% | -0.31% | -0.34% (-0.96) | +1.97% (+0.58) | +1.08% |
| Single-LLM (Track 1B Unblinded) | `conv >= 3` | 28/100 | 28.0% | 53.6% | -0.76% | -0.34% (-0.96) | +0.33% (+0.15) | -0.24% |
| Single-LLM (Track 1B Unblinded) | `conv >= 4` | 4/100 | 4.0% | 75.0% | +0.61% | +0.00% (n/a) | +0.54% (+0.56) | +0.48% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 2` | 28/40 | 70.0% | 64.3% | +1.33% | +0.20% (+0.66) | +3.05% (+1.83) | +2.34% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 3` | 28/40 | 70.0% | 64.3% | +1.33% | +0.20% (+0.66) | +3.05% (+1.83) | +2.34% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 4` | 25/40 | 62.5% | 60.0% | +1.20% | +0.20% (+0.66) | +1.76% (+1.00) | +1.12% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 2` | 11/40 | 27.5% | 81.8% | +2.28% | +0.07% (+0.93) | +3.40% (+1.75) | +3.15% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 3` | 6/40 | 15.0% | 83.3% | +1.13% | -0.01% (-1.06) | +0.96% (+1.19) | +0.86% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 4` | 0/40 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Always-Bullish Baseline | `conv >= 2` | 100/100 | 100.0% | 46.0% | -0.30% | -7.19% (-1.46) | -7.19% (-1.46) | -9.73% |
| Always-Bullish Baseline | `conv >= 3` | 100/100 | 100.0% | 46.0% | -0.30% | -7.19% (-1.46) | -7.19% (-1.46) | -9.73% |
| Always-Bullish Baseline | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Prior-1W Momentum Baseline | `conv >= 2` | 99/100 | 99.0% | 55.6% | -0.21% | -2.75% (-0.77) | -1.73% (-0.27) | -4.37% |
| Prior-1W Momentum Baseline | `conv >= 3` | 99/100 | 99.0% | 55.6% | -0.21% | -2.75% (-0.77) | -1.73% (-0.27) | -4.37% |
| Prior-1W Momentum Baseline | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 2` | 27/100 | 27.0% | 51.8% | -0.37% | -0.34% (-0.96) | +0.29% (+0.14) | -0.29% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 3` | 27/100 | 27.0% | 51.8% | -0.37% | -0.34% (-0.96) | +0.29% (+0.14) | -0.29% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 4` | 14/100 | 14.0% | 64.3% | -0.00% | +0.00% (n/a) | +0.43% (+0.32) | +0.17% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 2` | 9/40 | 22.5% | 66.7% | +2.01% | -0.01% (-1.06) | +1.90% (+2.10) | +1.72% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 3` | 9/40 | 22.5% | 66.7% | +2.01% | -0.01% (-1.06) | +1.90% (+2.10) | +1.72% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 4` | 1/40 | 2.5% | 100.0% | +6.69% | +0.00% (n/a) | +0.68% (+1.06) | +0.67% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 2` | 7/100 | 7.0% | 57.1% | -0.14% | -0.36% (-1.02) | +0.52% (+0.42) | +0.38% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 3` | 7/100 | 7.0% | 57.1% | -0.14% | -0.36% (-1.02) | +0.52% (+0.42) | +0.38% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 4` | 1/100 | 1.0% | 100.0% | -1.65% | +0.00% (n/a) | +0.06% (+1.02) | +0.05% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 2` | 0/40 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 3` | 0/40 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 4` | 0/40 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |

## 13. Transaction-Cost Stress Sensitivity (Gross 0x vs Standard 1x 15/40 bps vs Stressed 2x 30/80 bps)

| Cohort | Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | +0.36% | -0.28% | -1.13% (-1.35) | +2.47% (+0.51) | — |
| Full-Desk (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | +0.10% | -0.54% | -1.45% (-1.72) | +0.59% (+0.14) | — |
| Full-Desk (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.16% | -0.79% | -1.77% (-2.05) | -1.27% (-0.22) | -1.85% |
| Single-LLM (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | +0.76% | -0.08% | -0.28% (-0.82) | +2.85% (+0.82) | — |
| Single-LLM (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | +0.53% | -0.31% | -0.34% (-0.96) | +1.97% (+0.58) | — |
| Single-LLM (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | +0.30% | -0.54% | -0.39% (-1.09) | +1.08% (+0.33) | -0.88% |
| Full-Desk (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | +1.33% | +1.58% | +0.30% (+0.91) | +3.76% (+2.29) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | +1.08% | +1.33% | +0.20% (+0.66) | +3.05% (+1.83) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | +0.83% | +1.08% | +0.10% (+0.36) | +2.34% (+1.39) | -0.71% |
| Single-LLM (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | +3.28% | +2.50% | +0.13% (+1.15) | +3.64% (+1.82) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | +3.06% | +2.28% | +0.07% (+0.93) | +3.40% (+1.75) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | +2.85% | +2.06% | +0.02% (+0.34) | +3.15% (+1.68) | -0.24% |
| Always-Bullish Baseline | Gross (0x: 0/0 bps) | 0 / 0 | -0.46% | -0.02% | -4.58% (-0.91) | -4.58% (-0.91) | — |
| Always-Bullish Baseline | Standard (1x: 15/40 bps) | 15 / 40 | -0.73% | -0.30% | -7.19% (-1.46) | -7.19% (-1.46) | — |
| Always-Bullish Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -1.01% | -0.57% | -9.73% (-2.00) | -9.73% (-2.00) | -2.54% |
| Prior-1W Momentum Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +0.11% | +0.06% | -1.67% (-0.46) | +0.97% (+0.19) | — |
| Prior-1W Momentum Baseline | Standard (1x: 15/40 bps) | 15 / 40 | -0.16% | -0.21% | -2.75% (-0.77) | -1.73% (-0.27) | — |
| Prior-1W Momentum Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -0.43% | -0.48% | -3.82% (-1.09) | -4.37% (-0.73) | -2.64% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | +0.33% | -0.15% | -0.28% (-0.82) | +0.87% (+0.39) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | +0.12% | -0.37% | -0.34% (-0.96) | +0.29% (+0.14) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.10% | -0.58% | -0.39% (-1.09) | -0.29% (-0.12) | -0.58% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | +2.31% | +2.21% | +0.01% (+1.06) | +2.09% (+2.14) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | +2.10% | +2.01% | -0.01% (-1.06) | +1.90% (+2.10) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | +1.90% | +1.80% | -0.02% (-1.06) | +1.72% (+2.06) | -0.19% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | +0.93% | +0.04% | -0.34% (-1.02) | +0.65% (+0.51) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | +0.74% | -0.14% | -0.36% (-1.02) | +0.52% (+0.42) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | +0.56% | -0.33% | -0.37% (-1.02) | +0.38% (+0.32) | -0.13% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |

## 14. Alpha-Desk + Risk-Overlay Gate Diagnostics (5d & 20d)

| Cohort | Horizon | Eval | Passed (%) | Gated (%) | VIX>=20 | high_vix_gate | risk_officer_veto | cost_hurdle_gate | insufficient_alpha_quorum | alpha_opposition | low_alpha_conviction | Other Gates |
|---|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 100 | 7 (7.0%) | 93 (93.0%) | 90 | 9 | 0 | 0 | 32 | 0 | 3 | insufficient_alpha_weighted_share:4, no_alpha_directional_votes:45 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 100 | 15 (15.0%) | 85 (85.0%) | 90 | 16 | 0 | 0 | 33 | 0 | 11 | alpha_tie:2, insufficient_alpha_weighted_share:4, no_alpha_directional_votes:19 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 40 | 0 (0.0%) | 40 (100.0%) | 40 | 3 | 0 | 0 | 14 | 0 | 2 | no_alpha_directional_votes:21 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 40 | 5 (12.5%) | 35 (87.5%) | 40 | 15 | 0 | 0 | 5 | 2 | 4 | insufficient_alpha_weighted_share:1, no_alpha_directional_votes:8 |
