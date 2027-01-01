# MarketPulse Institutional Backtest Report — gemini-helium-medium

> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.

> Generated: `2027-01-01T08:01:43+00:00` · `git_sha=1e0890675206` · `execution=next_open` · `frictions=15 bps US / 40 bps HKEX` · `bootstrap B=10000` (`block_L=2`, `seed=42`)

> Universe (10): `0001.HK, 0002.HK, 0027.HK, 1109.HK, 2020.HK, BAC, COST, HD, MRK, ORCL` · Cutoffs (10): `2023-01-20, 2023-02-24, 2023-03-31, 2023-05-08, 2023-06-09, 2023-07-14, 2023-08-18, 2023-09-22, 2023-10-27, 2023-12-01`

## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability

| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | 100 | 0 | 0 | 32.0% | 67.0% | 42.78 | 49.2% (33/67) | 33.0% | 58.0% | -8.8% | [37.6%, 60.9%] | 1.000 | 0.059 | -0.40% |
| Single-LLM (Track 1B Unblinded) | 100 | 100 | 0 | 0 | 1.0% | 38.0% | 52.37 | 50.0% (19/38) | 47.0% | 58.0% | -8.0% | [34.8%, 65.1%] | 1.000 | 0.519 | -0.19% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 30.0% | 70.0% | 17.08 | 25.0% (7/28) | 17.5% | 60.0% | -35.0% | [12.7%, 43.4%] | 0.013 | 0.001 | -0.23% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 50.0% | 27.5% | 14.07 | 36.4% (4/11) | 17.5% | 60.0% | -23.6% | [15.2%, 64.6%] | 0.549 | 1.000 | -0.40% |
| Always-Bullish Baseline | 100 | 100 | 0 | 0 | 0.0% | 100.0% | 52.63 | 58.0% (58/100) | 58.0% | 58.0% | +0.0% | [48.2%, 67.2%] | 0.133 | 1.000 | -0.21% |
| Prior-1W Momentum Baseline | 100 | 100 | 0 | 0 | 0.0% | 100.0% | 52.63 | 60.0% (60/100) | 60.0% | 58.0% | +2.0% | [50.2%, 69.1%] | 0.057 | 0.761 | +0.01% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 100 | 100 | 0 | 0 | 22.0% | 13.0% | 45.5 | 53.8% (7/13) | 36.0% | 58.0% | -4.2% | [29.1%, 76.8%] | 1.000 | 1.000 | -0.87% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 40 | 40 | 0 | 0 | 65.0% | 27.5% | 10.82 | 27.3% (3/11) | 7.5% | 60.0% | -32.7% | [9.8%, 56.6%] | 0.227 | 0.365 | +0.36% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 100 | 100 | 0 | 0 | 98.0% | 2.0% | 2.0 | 100.0% (2/2) | 2.0% | 58.0% | +42.0% | [34.2%, 100.0%] | 0.500 | n/a | -2.35% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 40 | 40 | 0 | 0 | 92.5% | 7.5% | 2.82 | 33.3% (1/3) | 2.5% | 60.0% | -26.7% | [6.2%, 79.2%] | 1.000 | 1.000 | +0.34% |

## 2. Date-Clustered & Moving-Block Bootstrap Significance

| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -11.9% | [-37.7%, +15.4%] | 0.8236 | 0.4102 | 10 (67) |
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -11.9% | [-30.8%, -1.5%] | 0.9936 | 0.0284 | 10 (67) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -0.40% | [-1.16%, +0.25%] | 0.8555 | 0.2892 | 10 (67) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -0.40% | [-1.05%, +0.19%] | 0.8903 | 0.2196 | 10 (67) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -5.3% | [-45.7%, +35.9%] | 0.6304 | 0.8455 | 10 (38) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -5.3% | [-33.3%, +1.9%] | 0.9739 | 0.1330 | 10 (38) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -0.19% | [-1.17%, +0.92%] | 0.6363 | 0.7275 | 10 (38) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -0.19% | [-1.04%, +1.08%] | 0.6427 | 0.7147 | 10 (38) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -32.1% | [-66.7%, +16.7%] | 0.9367 | 0.2236 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -32.1% | [-66.7%, +7.7%] | 0.8912 | 0.6513 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | -0.23% | [-0.61%, +0.04%] | 0.9264 | 0.1474 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | -0.23% | [-0.40%, -0.11%] | 1.0000 | 0.0002 | 4 (28) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [-71.4%, +80.0%] | 0.5594 | 1.0000 | 4 (11) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [-66.7%, +80.0%] | 0.5582 | 1.0000 | 4 (11) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | -0.40% | [-1.74%, +1.76%] | 0.6892 | 0.6217 | 4 (11) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | -0.40% | [-1.74%, +1.21%] | 0.6624 | 0.6753 | 4 (11) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (100) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (100) |
| Always-Bullish Baseline | Net Excess Return | Cluster (L=1) | -0.21% | [-0.90%, +0.50%] | 0.7198 | 0.5605 | 10 (100) |
| Always-Bullish Baseline | Net Excess Return | Block (L=2) | -0.21% | [-0.85%, +0.36%] | 0.7756 | 0.4490 | 10 (100) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +2.0% | [-20.0%, +25.0%] | 0.4600 | 0.9199 | 10 (100) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Block (L=2) | +2.0% | [-12.0%, +17.0%] | 0.4149 | 0.8297 | 10 (100) |
| Prior-1W Momentum Baseline | Net Excess Return | Cluster (L=1) | +0.01% | [-0.63%, +0.60%] | 0.4846 | 0.9691 | 10 (100) |
| Prior-1W Momentum Baseline | Net Excess Return | Block (L=2) | +0.01% | [-0.57%, +0.56%] | 0.4517 | 0.9033 | 10 (100) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [-58.8%, +75.0%] | 0.5238 | 1.0000 | 5 (13) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [-45.0%, +42.9%] | 0.8132 | 0.6223 | 5 (13) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Cluster (L=1) | -0.87% | [-2.28%, +1.70%] | 0.7465 | 0.5071 | 5 (13) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Block (L=2) | -0.87% | [-2.20%, +1.93%] | 0.8134 | 0.3734 | 5 (13) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | -18.2% | [-72.7%, +75.0%] | 0.7025 | 0.6765 | 4 (11) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | -18.2% | [-71.4%, +75.0%] | 0.6569 | 0.6863 | 4 (11) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Cluster (L=1) | +0.36% | [-0.52%, +2.06%] | 0.2800 | 0.5599 | 4 (11) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Block (L=2) | +0.36% | [-0.52%, +1.12%] | 0.4453 | 0.8905 | 4 (11) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | +100.0% | [+100.0%, +100.0%] | 0.0001 | 0.0002 | 2 (2) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | +100.0% | [+100.0%, +100.0%] | 0.0001 | 0.0002 | 2 (2) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | -2.35% | [-4.75%, +0.06%] | 0.7520 | 0.4962 | 2 (2) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | -2.35% | [-2.35%, -2.35%] | 1.0000 | 0.0002 | 2 (2) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [-50.0%, +100.0%] | 0.7564 | 1.0000 | 2 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 2 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | +0.34% | [+0.11%, +0.81%] | 0.0001 | 0.0002 | 2 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | +0.34% | [+0.34%, +0.34%] | 0.0001 | 0.0002 | 2 (3) |

## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR

| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | -0.0010 | 0.9923 | 10 | +0.0051 | 0.4576 | +0.011 | 60.0% |
| Single-LLM (Track 1B Unblinded) | 100 | -0.0243 | 0.8103 | 10 | -0.0742 | 0.3748 | -0.198 | 40.0% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | -0.3017 | 0.0585 | 4 | -0.0994 | 0.2172 | -0.457 | 25.0% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | -0.1898 | 0.2408 | 4 | -0.1052 | 0.2920 | -0.360 | 50.0% |
| Always-Bullish Baseline | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Prior-1W Momentum Baseline | 100 | +0.0679 | 0.5018 | 10 | -0.1389 | 0.4280 | -0.325 | 30.0% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 78 | -0.0554 | 0.6300 | 10 | -0.0099 | 0.4301 | -0.023 | 40.0% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 14 | -0.2930 | 0.3094 | 3 | -0.4048 | 0.3665 | -1.104 | 0.0% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 2 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 3 | +0.5000 | 0.6667 | 0 | n/a | n/a | n/a | n/a |

## 4. Probability Calibration & Brier Skill Score

| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | 0.2519 | 0.2436 | -0.0341 | 0.1011 | 0.40 / 0.00 (1) | 0.49 / 0.59 (99) | n/a (0) |
| Single-LLM (Track 1B Unblinded) | 100 | 0.2522 | 0.2436 | -0.0353 | 0.0976 | 0.38 / 0.33 (3) | 0.49 / 0.59 (97) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 0.2652 | 0.2400 | -0.1050 | 0.1200 | 0.40 / 0.50 (2) | 0.48 / 0.61 (38) | n/a (0) |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 0.2609 | 0.2400 | -0.0871 | 0.1235 | 0.38 / 0.33 (3) | 0.49 / 0.62 (37) | n/a (0) |
| Always-Bullish Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Prior-1W Momentum Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 78 | 0.2510 | 0.2395 | -0.0481 | 0.1211 | 0.40 / 0.00 (1) | 0.49 / 0.61 (77) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 14 | 0.2794 | 0.2449 | -0.1409 | 0.0696 | 0.40 / 0.50 (2) | 0.48 / 0.42 (12) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 2 | 0.1407 | 0.0000 | n/a | 0.3750 | 0.38 / 0.00 (2) | n/a (0) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 3 | 0.2862 | 0.2222 | -0.2879 | 0.2717 | 0.39 / 0.50 (2) | 0.59 / 0.00 (1) | n/a (0) |

## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)

| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 33.3% / -1.33% (6) | 48.5% / -0.42% (33) | 51.7% / -0.21% (29) | +0.062 | +0.082 | True |
| Single-LLM (Track 1B Unblinded) | 46.3% / +0.18% (82) | 53.3% / +0.11% (15) | 50.0% / -6.20% (2) | +0.049 | -0.180 | False |
| Full-Desk (Track 1A Blinded --anonymize) | n/a (0) | 20.0% / -2.57% (5) | 26.1% / +0.28% (23) | +0.084 | +0.271 | True |
| Single-LLM (Track 1A Blinded --anonymize) | 40.0% / +1.57% (10) | 22.2% / -0.84% (9) | 100.0% / +1.60% (1) | -0.031 | +0.067 | False |
| Always-Bullish Baseline | n/a (0) | 58.0% / -0.21% (100) | n/a (0) | n/a | n/a | None |
| Prior-1W Momentum Baseline | n/a (0) | 60.0% / +0.01% (100) | n/a (0) | n/a | n/a | None |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 44.6% / n/a (65) | 50.0% / -1.00% (6) | 57.1% / -0.76% (7) | +0.071 | +0.000 | True |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 0.0% / n/a (3) | 33.3% / +0.30% (9) | 0.0% / +0.67% (2) | +0.076 | +0.149 | False |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | n/a (0) | n/a (0) | 100.0% / -2.35% (2) | n/a | n/a | None |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | n/a (0) | 0.0% / +0.11% (2) | 100.0% / +0.81% (1) | +1.000 | +0.000 | True |

## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)

| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Long-Only (L/O) | 10 | +2.75% | +1.976 | 0.35% | 21 | 19.8 bps | -5.93% | -0.925 |
| Full-Desk (Track 1B Unblinded) | Long/Short (L/S) | 10 | -3.83% | -0.720 | 6.23% | 67 | 27.3 bps | -12.50% | -1.106 |
| Equal-Weighted Benchmark | B&H (2800.HK/SPY) | 10 | +8.68% | +1.366 | 1.98% | 0 | 0.0 bps | +0.00% | n/a |
| Single-LLM (Track 1B Unblinded) | Long-Only (L/O) | 10 | +1.80% | +1.473 | 0.35% | 10 | 20.0 bps | -6.88% | -1.075 |
| Single-LLM (Track 1B Unblinded) | Long/Short (L/S) | 10 | -3.21% | -0.762 | 4.94% | 38 | 28.8 bps | -11.89% | -1.171 |
| Full-Desk (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | -0.84% | -2.513 | 0.84% | 7 | 18.6 bps | -10.19% | -2.790 |
| Full-Desk (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -6.39% | -1.862 | 6.39% | 28 | 25.7 bps | -15.74% | -2.218 |
| Single-LLM (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | -0.39% | -1.817 | 0.39% | 3 | 15.0 bps | -9.75% | -2.722 |
| Single-LLM (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -2.28% | -0.931 | 2.66% | 11 | 21.8 bps | -11.64% | -1.969 |
| Always-Bullish Baseline | Long-Only (L/O) | 10 | +6.43% | +1.008 | 2.79% | 100 | 27.5 bps | -2.24% | -0.557 |
| Always-Bullish Baseline | Long/Short (L/S) | 10 | +6.43% | +1.008 | 2.79% | 100 | 27.5 bps | -2.24% | -0.557 |
| Prior-1W Momentum Baseline | Long-Only (L/O) | 10 | +4.88% | +1.680 | 0.61% | 56 | 27.9 bps | -3.79% | -0.581 |
| Prior-1W Momentum Baseline | Long/Short (L/S) | 10 | +0.65% | +0.135 | 4.72% | 100 | 27.5 bps | -8.03% | -0.679 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long-Only (L/O) | 10 | -0.07% | -0.486 | 0.14% | 3 | 15.0 bps | -8.75% | -1.402 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long/Short (L/S) | 10 | -1.71% | -0.572 | 2.75% | 13 | 26.5 bps | -10.38% | -1.175 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long-Only (L/O) | 4 | -0.39% | -1.817 | 0.39% | 3 | 15.0 bps | -9.75% | -2.722 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long/Short (L/S) | 4 | -1.68% | -1.314 | 2.02% | 11 | 26.4 bps | -11.03% | -2.327 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long-Only (L/O) | 10 | +0.00% | n/a | 0.00% | 0 | n/a | -8.68% | -1.366 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long/Short (L/S) | 10 | +0.08% | +1.173 | 0.00% | 2 | 40.0 bps | -8.60% | -1.352 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long-Only (L/O) | 4 | -0.06% | -1.057 | 0.06% | 1 | 15.0 bps | -9.41% | -2.514 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long/Short (L/S) | 4 | -0.15% | -0.478 | 0.27% | 3 | 31.7 bps | -9.50% | -2.456 |

## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Unblinded) vs Single-LLM (Unblinded) | 100 | 68 | 48.5% | 51.5% | -2.9% | 7/9 (p=0.8036) | [-11.9%, +4.4%] | +0.00% [+0.00%, +0.00%] | 40.0% | 0.0% | — |
| Full-Desk (Unblinded) vs Always-Bullish | 100 | 68 | 48.5% | 60.3% | -11.8% | 19/27 (p=0.3020) | [-36.8%, +15.9%] | -0.42% [-1.30%, +0.47%] | 21.0% | 68.7% | — |
| Full-Desk (Unblinded) vs Prior-1W Momentum | 100 | 68 | 48.5% | 57.4% | -8.8% | 8/14 (p=0.2863) | [-19.0%, +0.0%] | -0.13% [-0.56%, +0.30%] | 46.0% | 31.3% | — |
| Single-LLM (Unblinded) vs Always-Bullish | 100 | 99 | 47.5% | 57.6% | -10.1% | 24/34 (p=0.2370) | [-30.0%, +9.0%] | -0.36% [-1.55%, +1.02%] | 10.0% | 73.7% | — |
| Single-LLM (Unblinded) vs Prior-1W Momentum | 100 | 99 | 47.5% | 59.6% | -12.1% | 15/27 (p=0.0884) | [-23.2%, +0.0%] | +0.03% [-0.60%, +0.80%] | 28.0% | 26.3% | — |
| Full-Desk (Blinded) vs Single-LLM (Blinded) | 40 | 18 | 27.8% | 33.3% | -5.6% | 1/2 (p=1.0000) | [-22.2%, +13.3%] | +0.00% [+0.00%, +0.00%] | 52.5% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Full-Desk Baseline (Unblinded) | 100 | 2 | 100.0% | 100.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 34.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Calibrated Quorum (Unblinded) | 100 | 2 | 100.0% | 100.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 24.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Single-LLM (Unblinded) | 100 | 2 | 100.0% | 100.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 3.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Always-Bullish | 100 | 2 | 100.0% | 0.0% | +100.0% | 2/0 (p=0.5000) | [+100.0%, +100.0%] | -3.89% [-8.70%, +0.92%] | 0.0% | 100.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Prior-1W Momentum | 100 | 2 | 100.0% | 50.0% | +50.0% | 1/0 (p=1.0000) | [+0.0%, +100.0%] | +0.46% [+0.00%, +0.92%] | 1.0% | 50.0% | — |
| Alpha-Risk-Overlay (Blinded) vs Single-LLM (Blinded) | 40 | 3 | 33.3% | 66.7% | -33.3% | 0/1 (p=1.0000) | [-50.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 55.0% | 0.0% | — |
| Full-Desk (Unblinded) vs Full-Desk (Blinded) | 40 | 21 | 38.1% | 23.8% | +14.3% | 4/1 (p=0.3750) | [+5.9%, +22.2%] | -0.35% [-1.94%, +1.41%] | 55.0% | 23.8% | SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK |
| Single-LLM (Unblinded) vs Single-LLM (Blinded) | 40 | 20 | 30.0% | 35.0% | -5.0% | 1/2 (p=1.0000) | [-20.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 27.5% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Alpha-Risk-Overlay (Unblinded) vs Alpha-Risk-Overlay (Blinded) | 40 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | 92.5% | n/a | NO_MEMORIZATION_ADVANTAGE_DETECTED |

## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit

| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 91.0% | 4.0% | 10 (4) | 100.0% | 0.0% | none |
| Single-LLM (Track 1B Unblinded) | 99.0% | 0.0% | 1 (0) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize) | 95.0% | 2.5% | 2 (1) | 100.0% | 0.0% | none |
| Single-LLM (Track 1A Blinded --anonymize) | 100.0% | 0.0% | 0 (0) | 100.0% | 0.0% | none |
| Always-Bullish Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Prior-1W Momentum Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 91.0% | 4.0% | 10 (4) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 95.0% | 2.5% | 2 (1) | 100.0% | 0.0% | none |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 91.0% | 4.0% | 10 (4) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 95.0% | 2.5% | 2 (1) | 100.0% | 0.0% | none |

### Specialist Votes — Full-Desk (Track 1B Unblinded)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 0.0% | 42 | 52.4% | -0.15% | 98.0% | 0 |
| Risk Analyst | 100 | 0 | 0.0% | 42 | 47.6% | -0.45% | 97.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 0.0% | 24 | 45.8% | -0.14% | 97.0% | 0 |
| Value Analyst | 100 | 0 | 85.0% | 11 | 45.5% | -0.35% | 99.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 75.0% | 6 | 33.3% | -0.82% | 100.0% | 0 |
| Risk Analyst | 40 | 0 | 12.5% | 22 | 27.3% | +0.20% | 97.5% | 0 |
| Supply Chain Analyst | 40 | 0 | 47.5% | 11 | 36.4% | +0.04% | 97.5% | 0 |
| Value Analyst | 40 | 0 | 80.0% | 7 | 28.6% | +0.79% | 100.0% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 0.0% | 42 | 52.4% | -0.15% | 98.0% | 0 |
| Risk Analyst | 100 | 0 | 0.0% | 42 | 47.6% | -0.45% | 97.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 0.0% | 24 | 45.8% | -0.14% | 97.0% | 0 |
| Value Analyst | 100 | 0 | 85.0% | 11 | 45.5% | -0.35% | 99.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 75.0% | 6 | 33.3% | -0.82% | 100.0% | 0 |
| Risk Analyst | 40 | 0 | 12.5% | 22 | 27.3% | +0.20% | 97.5% | 0 |
| Supply Chain Analyst | 40 | 0 | 47.5% | 11 | 36.4% | +0.04% | 97.5% | 0 |
| Value Analyst | 40 | 0 | 80.0% | 7 | 28.6% | +0.79% | 100.0% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 0.0% | 42 | 52.4% | -0.15% | 98.0% | 0 |
| Risk Analyst | 100 | 0 | 0.0% | 42 | 47.6% | -0.45% | 97.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 0.0% | 24 | 45.8% | -0.14% | 97.0% | 0 |
| Value Analyst | 100 | 0 | 85.0% | 11 | 45.5% | -0.35% | 99.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 75.0% | 6 | 33.3% | -0.82% | 100.0% | 0 |
| Risk Analyst | 40 | 0 | 12.5% | 22 | 27.3% | +0.20% | 97.5% | 0 |
| Supply Chain Analyst | 40 | 0 | 47.5% | 11 | 36.4% | +0.04% | 97.5% | 0 |
| Value Analyst | 40 | 0 | 80.0% | 7 | 28.6% | +0.79% | 100.0% | 0 |

## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)

| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | US | 15 bps | 34 | 67.7% | +0.52% | +2.32% | +6.35% |
| Full-Desk (Track 1B Unblinded) | HK | 40 bps | 33 | 30.3% | -1.35% | -9.84% | -0.77% |
| Single-LLM (Track 1B Unblinded) | US | 15 bps | 17 | 76.5% | +0.84% | +2.35% | +4.71% |
| Single-LLM (Track 1B Unblinded) | HK | 40 bps | 21 | 28.6% | -1.02% | -8.61% | -1.06% |
| Full-Desk (Track 1A Blinded --anonymize) | US | 15 bps | 16 | 25.0% | -0.50% | -6.91% | -1.47% |
| Full-Desk (Track 1A Blinded --anonymize) | HK | 40 bps | 12 | 25.0% | +0.13% | -5.92% | -0.21% |
| Single-LLM (Track 1A Blinded --anonymize) | US | 15 bps | 8 | 37.5% | -0.51% | -3.04% | -0.79% |
| Single-LLM (Track 1A Blinded --anonymize) | HK | 40 bps | 3 | 33.3% | -0.10% | -1.53% | +0.00% |
| Always-Bullish Baseline | US | 15 bps | 50 | 58.0% | -0.27% | +10.37% | +10.37% |
| Always-Bullish Baseline | HK | 40 bps | 50 | 58.0% | -0.14% | +2.35% | +2.35% |
| Prior-1W Momentum Baseline | US | 15 bps | 50 | 60.0% | +0.31% | +1.02% | +6.53% |
| Prior-1W Momentum Baseline | HK | 40 bps | 50 | 60.0% | -0.30% | +0.04% | +3.24% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | US | 15 bps | 7 | 57.1% | -1.80% | -3.56% | -0.15% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | HK | 40 bps | 6 | 50.0% | +0.21% | +0.15% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | US | 15 bps | 6 | 33.3% | +0.33% | -0.72% | -0.79% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | HK | 40 bps | 5 | 20.0% | +0.41% | -2.64% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | US | 15 bps | 0 | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | HK | 40 bps | 2 | 100.0% | -2.35% | +0.16% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | US | 15 bps | 1 | 0.0% | -1.68% | -0.12% | -0.12% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | HK | 40 bps | 2 | 50.0% | +1.35% | -0.18% | +0.00% |

## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)

| Cohort | Horizon | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Boot Net Ex 95% CI | Pooled Rank IC | ICIR | Brier / BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 5d Short | 67 | 49.2% | -0.40% | [-1.16%, +0.25%] | -0.0010 | +0.011 | 0.2519 / -0.034 | +2.75% (+1.98) | -3.83% (-0.72) |
| Full-Desk (Track 1B Unblinded) | 20d Medium | 59 | 47.5% | -1.35% | [-3.11%, +0.32%] | -0.0442 | +0.064 | 0.2586 / -0.035 | +1.95% (+0.48) | -5.04% (-0.56) |
| Single-LLM (Track 1B Unblinded) | 5d Short | 38 | 50.0% | -0.19% | [-1.17%, +0.92%] | -0.0243 | -0.198 | 0.2522 / -0.035 | +1.80% (+1.47) | -3.21% (-0.76) |
| Single-LLM (Track 1B Unblinded) | 20d Medium | 50 | 48.0% | -1.61% | [-3.49%, -0.04%] | -0.0650 | +0.024 | 0.2615 / -0.046 | -0.95% (-0.25) | -5.02% (-0.70) |
| Full-Desk (Track 1A Blinded --anonymize) | 5d Short | 28 | 25.0% | -0.23% | [-0.61%, +0.04%] | -0.3017 | -0.457 | 0.2652 / -0.105 | -0.84% (-2.51) | -6.39% (-1.86) |
| Full-Desk (Track 1A Blinded --anonymize) | 20d Medium | 31 | 25.8% | -2.20% | [-3.94%, -0.35%] | -0.3172 | -1.522 | 0.2876 / -0.153 | -3.07% (-1.69) | -11.90% (-2.26) |
| Single-LLM (Track 1A Blinded --anonymize) | 5d Short | 11 | 36.4% | -0.40% | [-1.74%, +1.76%] | -0.1898 | -0.360 | 0.2609 / -0.087 | -0.39% (-1.82) | -2.28% (-0.93) |
| Single-LLM (Track 1A Blinded --anonymize) | 20d Medium | 29 | 31.0% | -1.93% | [-4.23%, +0.21%] | -0.3145 | -1.047 | 0.2979 / -0.195 | -2.33% (-1.07) | -9.47% (-1.90) |
| Always-Bullish Baseline | 5d Short | 100 | 58.0% | -0.21% | [-0.90%, +0.50%] | n/a | n/a | n/a | +6.43% (+1.01) | +6.43% (+1.01) |
| Always-Bullish Baseline | 20d Medium | 100 | 49.0% | -0.20% | [-1.08%, +0.74%] | n/a | n/a | n/a | -0.74% (-0.04) | -0.74% (-0.04) |
| Prior-1W Momentum Baseline | 5d Short | 100 | 60.0% | +0.01% | [-0.63%, +0.60%] | +0.0679 | -0.325 | n/a | +4.88% (+1.68) | +0.65% (+0.14) |
| Prior-1W Momentum Baseline | 20d Medium | 100 | 47.0% | -0.14% | [-0.91%, +0.58%] | -0.0954 | -0.464 | n/a | -2.69% (-0.49) | -7.21% (-0.96) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 5d Short | 13 | 53.8% | -0.87% | [-2.28%, +1.70%] | -0.0554 | -0.023 | 0.2510 / -0.048 | -0.07% (-0.49) | -1.71% (-0.57) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 20d Medium | 30 | 46.7% | -1.59% | [-3.31%, +0.15%] | -0.0581 | -0.169 | 0.2612 / -0.045 | -0.24% (-0.07) | -3.81% (-0.74) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 5d Short | 11 | 27.3% | +0.36% | [-0.52%, +2.06%] | -0.2930 | -1.104 | 0.2794 / -0.141 | -0.39% (-1.82) | -1.68% (-1.31) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 20d Medium | 21 | 28.6% | -2.61% | [-5.89%, +0.38%] | -0.3612 | -1.778 | 0.2917 / -0.168 | -3.07% (-1.69) | -8.69% (-2.38) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 2 | 100.0% | -2.35% | [-4.75%, +0.06%] | n/a | n/a | 0.1407 / n/a | +0.00% (n/a) | +0.08% (+1.17) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 23 | 47.8% | -0.60% | [-3.02%, +1.38%] | -0.2360 | -1.917 | 0.2769 / -0.110 | +0.50% (+0.20) | +0.51% (+0.18) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 3 | 33.3% | +0.34% | [+0.11%, +0.81%] | +0.5000 | n/a | 0.2862 / -0.288 | -0.06% (-1.06) | -0.15% (-0.48) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 13 | 30.8% | -1.04% | [-3.09%, +0.66%] | -0.1538 | -0.759 | 0.3129 / -0.322 | -1.23% (-2.35) | -1.73% (-1.09) |

## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum vs Alpha-Risk-Overlay)

| Track | Policy | NO_EDGE % | Active Cov | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Baseline | 32.0% | 67.0% | 67 | 49.2% | -0.40% | -0.67% | +2.75% (+1.98) | -3.83% (-0.72) | 6.23% |
| Full-Desk (Track 1B Unblinded) | Calibrated Quorum | 22.0% | 13.0% | 13 | 53.8% | -0.87% | -1.14% | -0.07% (-0.49) | -1.71% (-0.57) | 2.75% |
| Full-Desk (Track 1B Unblinded) | Alpha-Risk-Overlay | 98.0% | 2.0% | 2 | 100.0% | -2.35% | -2.75% | +0.00% (n/a) | +0.08% (+1.17) | 0.00% |
| Full-Desk (Track 1A Blinded) | Baseline | 30.0% | 70.0% | 28 | 25.0% | -0.23% | -0.49% | -0.84% (-2.51) | -6.39% (-1.86) | 6.39% |
| Full-Desk (Track 1A Blinded) | Calibrated Quorum | 65.0% | 27.5% | 11 | 27.3% | +0.36% | +0.10% | -0.39% (-1.82) | -1.68% (-1.31) | 2.02% |
| Full-Desk (Track 1A Blinded) | Alpha-Risk-Overlay | 92.5% | 7.5% | 3 | 33.3% | +0.34% | +0.03% | -0.06% (-1.06) | -0.15% (-0.48) | 0.27% |

## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier

### Volatility (VIX) & Enrichment (SEC XBRL Fundamentals vs Technical-Only) Regimes

| Cohort | Dimension | Regime | N Cells | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp | L/S Comp |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 20 | 14 | 28.6% | -1.45% | -1.72% | +0.21% | -4.31% |
| Full-Desk (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 80 | 53 | 54.7% | -0.12% | -0.39% | +2.53% | +0.51% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 90 | 61 | 50.8% | -0.36% | -0.62% | +3.17% | -2.35% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Technical-Only (No PIT Fundamentals) | 10 | 6 | 33.3% | -0.78% | -1.18% | +0.00% | -2.31% |
| Single-LLM (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 20 | 9 | 22.2% | -1.86% | -2.15% | +0.06% | -3.94% |
| Single-LLM (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 80 | 29 | 58.6% | +0.33% | +0.04% | +1.73% | +0.76% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 90 | 33 | 51.5% | -0.17% | -0.44% | +1.80% | -2.31% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Technical-Only (No PIT Fundamentals) | 10 | 5 | 40.0% | -0.28% | -0.68% | +0.00% | -1.79% |
| Full-Desk (Track 1A Blinded --anonymize) | VIX | High-VIX (VIX >= 20) | 20 | 18 | 22.2% | -0.13% | -0.41% | -0.34% | -5.51% |
| Full-Desk (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 20 | 10 | 30.0% | -0.40% | -0.63% | -0.51% | -0.93% |
| Full-Desk (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 35 | 23 | 26.1% | -0.06% | -0.28% | -0.96% | -5.04% |
| Full-Desk (Track 1A Blinded --anonymize) | Fundamentals | Technical-Only (No PIT Fundamentals) | 5 | 5 | 20.0% | -1.02% | -1.42% | -0.21% | -2.76% |
| Single-LLM (Track 1A Blinded --anonymize) | VIX | High-VIX (VIX >= 20) | 20 | 6 | 33.3% | -0.08% | -0.32% | +0.00% | -2.15% |
| Single-LLM (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 20 | 5 | 40.0% | -0.78% | -0.98% | -0.39% | -0.14% |
| Single-LLM (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 35 | 11 | 36.4% | -0.40% | -0.62% | -0.39% | -1.95% |
| Single-LLM (Track 1A Blinded --anonymize) | Fundamentals | Technical-Only (No PIT Fundamentals) | 5 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Always-Bullish Baseline | VIX | High-VIX (VIX >= 20) | 20 | 20 | 70.0% | -1.15% | -1.42% | +4.39% | +4.39% |
| Always-Bullish Baseline | VIX | Calm-VIX (VIX < 20) | 80 | 80 | 55.0% | +0.03% | -0.25% | +1.96% | +1.96% |
| Always-Bullish Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 90 | 90 | 58.9% | -0.16% | -0.42% | +5.88% | +5.88% |
| Always-Bullish Baseline | Fundamentals | Technical-Only (No PIT Fundamentals) | 10 | 10 | 50.0% | -0.64% | -1.04% | +0.99% | +0.99% |
| Prior-1W Momentum Baseline | VIX | High-VIX (VIX >= 20) | 20 | 20 | 35.0% | -1.42% | -1.70% | +0.51% | -3.86% |
| Prior-1W Momentum Baseline | VIX | Calm-VIX (VIX < 20) | 80 | 80 | 66.2% | +0.36% | +0.09% | +4.35% | +4.69% |
| Prior-1W Momentum Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 90 | 90 | 63.3% | +0.14% | -0.13% | +4.96% | +1.22% |
| Prior-1W Momentum Baseline | Fundamentals | Technical-Only (No PIT Fundamentals) | 10 | 10 | 30.0% | -1.15% | -1.55% | -0.52% | -2.34% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 20 | 7 | 28.6% | -1.56% | -1.82% | +0.06% | -2.81% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 80 | 6 | 83.3% | -0.07% | -0.34% | -0.14% | +1.14% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 90 | 11 | 54.5% | -1.22% | -1.46% | -0.07% | -1.65% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Technical-Only (No PIT Fundamentals) | 10 | 2 | 50.0% | +1.02% | +0.62% | +0.00% | -0.05% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 20 | 5 | 40.0% | +1.43% | +1.18% | +0.00% | -0.85% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 20 | 6 | 16.7% | -0.52% | -0.80% | -0.39% | -0.84% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 35 | 11 | 27.3% | +0.36% | +0.10% | -0.39% | -1.35% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Fundamentals | Technical-Only (No PIT Fundamentals) | 5 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | High-VIX (VIX >= 20) | 20 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | Calm-VIX (VIX < 20) | 80 | 2 | 100.0% | -2.35% | -2.75% | +0.00% | +0.08% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 90 | 1 | 100.0% | -4.75% | -5.15% | +0.00% | +0.01% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Fundamentals | Technical-Only (No PIT Fundamentals) | 10 | 1 | 100.0% | +0.06% | -0.34% | +0.00% | +0.14% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | VIX | High-VIX (VIX >= 20) | 20 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | VIX | Calm-VIX (VIX < 20) | 20 | 3 | 33.3% | +0.34% | +0.03% | -0.06% | -0.15% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 35 | 3 | 33.3% | +0.34% | +0.03% | -0.06% | -0.15% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Fundamentals | Technical-Only (No PIT Fundamentals) | 5 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |

### Conviction Threshold Frontier (`conv >= 2`, `>= 3`, `>= 4`)

| Cohort | Threshold | Active Calls | Coverage % | Active Hit Rate | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Comp (2x bps) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | `conv >= 2` | 67/100 | 67.0% | 49.2% | -0.40% | +2.75% (+1.98) | -3.83% (-0.72) | -5.58% |
| Full-Desk (Track 1B Unblinded) | `conv >= 3` | 62/100 | 62.0% | 50.0% | -0.32% | +2.48% (+1.98) | -3.72% (-0.70) | -5.31% |
| Full-Desk (Track 1B Unblinded) | `conv >= 4` | 29/100 | 29.0% | 51.7% | -0.21% | +1.52% (+1.59) | -2.62% (-0.62) | -3.46% |
| Single-LLM (Track 1B Unblinded) | `conv >= 2` | 38/100 | 38.0% | 50.0% | -0.19% | +1.80% (+1.47) | -3.21% (-0.76) | -4.27% |
| Single-LLM (Track 1B Unblinded) | `conv >= 3` | 17/100 | 17.0% | 52.9% | -0.64% | +0.41% (+1.21) | -2.09% (-0.61) | -2.56% |
| Single-LLM (Track 1B Unblinded) | `conv >= 4` | 2/100 | 2.0% | 50.0% | -6.20% | +0.00% (n/a) | -1.29% (-1.01) | -1.34% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 2` | 28/40 | 70.0% | 25.0% | -0.23% | -0.84% (-2.51) | -6.39% (-1.86) | -7.07% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 3` | 28/40 | 70.0% | 25.0% | -0.23% | -0.84% (-2.51) | -6.39% (-1.86) | -7.07% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 4` | 23/40 | 57.5% | 26.1% | +0.28% | -0.41% (-2.90) | -4.73% (-2.04) | -5.35% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 2` | 11/40 | 27.5% | 36.4% | -0.40% | -0.39% (-1.82) | -2.28% (-0.93) | -2.52% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 3` | 10/40 | 25.0% | 30.0% | -0.60% | -0.39% (-1.82) | -2.42% (-1.00) | -2.64% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 4` | 1/40 | 2.5% | 100.0% | +1.60% | +0.00% (n/a) | +0.03% (+1.06) | +0.02% |
| Always-Bullish Baseline | `conv >= 2` | 100/100 | 100.0% | 58.0% | -0.21% | +6.43% (+1.01) | +6.43% (+1.01) | +3.56% |
| Always-Bullish Baseline | `conv >= 3` | 100/100 | 100.0% | 58.0% | -0.21% | +6.43% (+1.01) | +6.43% (+1.01) | +3.56% |
| Always-Bullish Baseline | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Prior-1W Momentum Baseline | `conv >= 2` | 100/100 | 100.0% | 60.0% | +0.01% | +4.88% (+1.68) | +0.65% (+0.14) | -2.09% |
| Prior-1W Momentum Baseline | `conv >= 3` | 100/100 | 100.0% | 60.0% | +0.01% | +4.88% (+1.68) | +0.65% (+0.14) | -2.09% |
| Prior-1W Momentum Baseline | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 2` | 13/100 | 13.0% | 53.8% | -0.87% | -0.07% (-0.49) | -1.71% (-0.57) | -2.05% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 3` | 13/100 | 13.0% | 53.8% | -0.87% | -0.07% (-0.49) | -1.71% (-0.57) | -2.05% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 4` | 7/100 | 7.0% | 57.1% | -0.76% | +0.00% (n/a) | -1.20% (-0.44) | -1.38% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 2` | 11/40 | 27.5% | 27.3% | +0.36% | -0.39% (-1.82) | -1.68% (-1.31) | -1.97% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 3` | 11/40 | 27.5% | 27.3% | +0.36% | -0.39% (-1.82) | -1.68% (-1.31) | -1.97% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 4` | 2/40 | 5.0% | 0.0% | +0.67% | +0.00% (n/a) | -0.78% (-1.06) | -0.84% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 2` | 2/100 | 2.0% | 100.0% | -2.35% | +0.00% (n/a) | +0.08% (+1.17) | -0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 3` | 2/100 | 2.0% | 100.0% | -2.35% | +0.00% (n/a) | +0.08% (+1.17) | -0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 4` | 2/100 | 2.0% | 100.0% | -2.35% | +0.00% (n/a) | +0.08% (+1.17) | -0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 2` | 3/40 | 7.5% | 33.3% | +0.34% | -0.06% (-1.06) | -0.15% (-0.48) | -0.24% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 3` | 3/40 | 7.5% | 33.3% | +0.34% | -0.06% (-1.06) | -0.15% (-0.48) | -0.24% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 4` | 1/40 | 2.5% | 100.0% | +0.81% | +0.00% (n/a) | +0.12% (+1.06) | +0.08% |

## 13. Transaction-Cost Stress Sensitivity (Gross 0x vs Standard 1x 15/40 bps vs Stressed 2x 30/80 bps)

| Cohort | Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -0.29% | -0.13% | +3.17% (+2.20) | -2.05% (-0.37) | — |
| Full-Desk (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -0.56% | -0.40% | +2.75% (+1.98) | -3.83% (-0.72) | — |
| Full-Desk (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.84% | -0.67% | +2.32% (+1.72) | -5.58% (-1.07) | -1.75% |
| Single-LLM (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -0.55% | +0.10% | +2.00% (+1.61) | -2.14% (-0.51) | — |
| Single-LLM (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -0.84% | -0.19% | +1.80% (+1.47) | -3.21% (-0.76) | — |
| Single-LLM (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.12% | -0.48% | +1.59% (+1.33) | -4.27% (-1.01) | -1.06% |
| Full-Desk (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -2.06% | +0.03% | -0.71% (-2.43) | -5.70% (-1.71) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -2.32% | -0.23% | -0.84% (-2.51) | -6.39% (-1.86) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.58% | -0.49% | -0.97% (-2.57) | -7.07% (-2.01) | -0.69% |
| Single-LLM (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -1.85% | -0.18% | -0.35% (-1.79) | -2.05% (-0.85) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -2.07% | -0.40% | -0.39% (-1.82) | -2.28% (-0.93) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.29% | -0.62% | -0.44% (-1.83) | -2.52% (-1.00) | -0.24% |
| Always-Bullish Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +0.92% | +0.07% | +9.38% (+1.44) | +9.38% (+1.44) | — |
| Always-Bullish Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +0.64% | -0.21% | +6.43% (+1.01) | +6.43% (+1.01) | — |
| Always-Bullish Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | +0.37% | -0.48% | +3.56% (+0.58) | +3.56% (+0.58) | -2.87% |
| Prior-1W Momentum Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +0.36% | +0.28% | +6.52% (+2.09) | +3.45% (+0.59) | — |
| Prior-1W Momentum Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +0.08% | +0.01% | +4.88% (+1.68) | +0.65% (+0.14) | — |
| Prior-1W Momentum Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -0.19% | -0.27% | +3.27% (+1.21) | -2.09% (-0.32) | -2.73% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | -1.03% | -0.61% | -0.03% (-0.22) | -1.37% (-0.47) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | -1.29% | -0.87% | -0.07% (-0.49) | -1.71% (-0.57) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.56% | -1.14% | -0.12% (-0.68) | -2.05% (-0.67) | -0.34% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | -1.27% | +0.63% | -0.35% (-1.79) | -1.39% (-1.14) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | -1.53% | +0.36% | -0.39% (-1.82) | -1.68% (-1.31) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.80% | +0.10% | -0.44% (-1.83) | -1.97% (-1.47) | -0.29% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | +0.79% | -1.95% | +0.00% (n/a) | +0.16% (+1.42) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | +0.39% | -2.35% | +0.00% (n/a) | +0.08% (+1.17) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.01% | -2.75% | +0.00% (n/a) | -0.00% (-0.05) | -0.08% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | -0.18% | +0.66% | -0.05% (-1.06) | -0.05% (-0.18) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | -0.50% | +0.34% | -0.06% (-1.06) | -0.15% (-0.48) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.81% | +0.03% | -0.08% (-1.06) | -0.24% (-0.72) | -0.09% |

## 14. Alpha-Desk + Risk-Overlay Gate Diagnostics (5d & 20d)

| Cohort | Horizon | Eval | Passed (%) | Gated (%) | VIX>=20 | high_vix_gate | risk_officer_veto | cost_hurdle_gate | insufficient_alpha_quorum | alpha_opposition | low_alpha_conviction | Other Gates |
|---|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 100 | 2 (2.0%) | 98 (98.0%) | 20 | 3 | 0 | 0 | 39 | 0 | 11 | insufficient_alpha_weighted_share:2, no_alpha_directional_votes:43 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 100 | 23 (23.0%) | 77 (77.0%) | 20 | 6 | 0 | 0 | 30 | 0 | 10 | alpha_tie:2, insufficient_alpha_weighted_share:4, no_alpha_directional_votes:25 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 40 | 3 (7.5%) | 37 (92.5%) | 20 | 2 | 0 | 0 | 10 | 0 | 1 | alpha_tie:1, no_alpha_directional_votes:23 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 40 | 13 (32.5%) | 27 (67.5%) | 20 | 3 | 0 | 0 | 10 | 1 | 5 | alpha_tie:3, no_alpha_directional_votes:5 |
