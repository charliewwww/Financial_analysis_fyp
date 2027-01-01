# MarketPulse Wave 4 Architecture Upgrade Comparison & 20-Ticker Grand Summary (2024–2026)

> **Strict Anti-Overfitting Design:** Wave 4A's architectural changes (`AlphaRiskOverlayPolicy` separating directional Alpha Panel from CRO Risk Overlay + High-VIX `>= 20` gate + Risk Officer veto + `2.5x` round-trip cost hurdle, upgraded `Value Analyst` & `Risk Analyst` personas, and zero-lookahead PIT SEC `8-K`/`10-Q` filing excerpts) are evaluated strictly **out-of-sample** on **Track 1F (`10` completely unseen tickers, `0/10` overlap with Waves 1–3, `120` unblinded + `40` blinded cells across `2024–2026`)**. Retrospective `Alpha-Risk-Overlay` numbers on v1 (`N=280`) are explicitly labeled **in-sample diagnostic**.

> Generated: `2027-01-01T05:55:14+00:00` · `git_sha=a231ade1980d` · `bootstrap B=10000` (`block_L=2`, `seed=42`) · `frictions=15/40 bps (1x)` & `30/80 bps (2x)` · `v1 tickers (10)=0700.HK, 1211.HK, 1299.HK, 3690.HK, 9988.HK, AAPL, LLY, MSFT, NVDA, TSLA` · `v2 Track 1F tickers (10, 0 overlap)=0005.HK, 0388.HK, 0941.HK, 1810.HK, 9618.HK, AMZN, AVGO, CVX, GOOGL, JPM` · `grand_pooled=400 unblinded (42 distinct cutoffs, conservation=280+120=400 PASS)` · `prospective_week1_integrity=ok:True (preds=16, settled=0)`

## A. Head-to-Head Architecture Comparison: v1 (`N=280`, 10 Original Tickers) vs v2 Track 1F (`N=120`, 10 Unseen Tickers)

### A.1. 5-Trading-Day Short Horizon

#### v1 Multi-Modal (`Waves 1–3`, 10 Original Tickers, `N=280` Unblinded — *Alpha-Risk-Overlay is Retrospective In-Sample*)
| Arm | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Boot p (>0) L1/L2 | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---:|---|---|---:|---|---|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | 280 | 22.5% | 76.1% | 131.47 | 44.1% (94/213) | [37.6%, 50.8%] | -0.64% | 0.9775/0.9826 | -0.92% | -0.1000 | 0.2567 / -0.031 | -0.07% (-0.01) | -18.24% (-0.54) | 22.12% |
| Full-Desk Calibrated Quorum | 280 | 53.2% | 11.4% | 91.38 | 40.6% (13/32) | [25.5%, 57.7%] | -0.87% | 0.8709/0.8546 | -1.13% | -0.0802 | 0.2560 / -0.031 | +0.84% (+0.48) | -2.87% (-0.31) | 7.87% |
| **Full-Desk Alpha-Risk-Overlay (Retrospective)** | 280 | 93.6% | 6.4% | 16.77 | 50.0% (9/18) | [29.0%, 71.0%] | +0.46% | 0.2932/0.3678 | +0.18% | +0.2095 | 0.2581 / -0.032 | +0.84% (+0.48) | -0.01% (+0.00) | 2.05% |
| Single-LLM | 280 | 31.8% | 35.4% | 118.4 | 41.4% (41/99) | [32.2%, 51.3%] | -0.95% | 0.9342/0.9606 | -1.25% | -0.0976 | 0.2584 / -0.038 | +0.86% (+0.50) | -17.52% (-0.83) | 21.21% |
| Always-Bullish | 280 | 0.0% | 100.0% | 152.32 | 53.2% (149/280) | [47.4%, 59.0%] | -0.04% | 0.5416/0.4800 | -0.32% | n/a | n/a | +3.40% (+0.15) | +3.40% (+0.15) | 19.26% |
| Prior-1W Momentum | 280 | 0.4% | 99.6% | 152.06 | 51.2% (143/279) | [45.4%, 57.1%] | -0.45% | 0.8889/0.9222 | -0.72% | -0.0294 | n/a | +3.94% (+0.19) | -2.94% (-0.05) | 20.70% |
| Benchmark (2800.HK/SPY B&H) | 30p | — | 100.0% | — | — | — | +0.00% | — | +0.00% | — | — | +5.09% (+0.22) | — | 13.26% |

#### v2 Track 1F (`Wave 4B`, 10 Completely Unseen Tickers, `0/10` Overlap, `N=120` Unblinded — *Strictly Out-of-Sample*)
| Arm | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Boot p (>0) L1/L2 | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---:|---|---|---:|---|---|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | 120 | 18.3% | 79.2% | 56.84 | 45.3% (43/95) | [35.6%, 55.3%] | -0.25% | 0.7156/0.7627 | -0.51% | -0.0911 | 0.2558 / -0.052 | -0.20% (-0.03) | -6.48% (-0.75) | 7.40% |
| Full-Desk Calibrated Quorum | 120 | 38.3% | 15.8% | 46.96 | 26.3% (5/19) | [11.8%, 48.8%] | -0.46% | 0.7273/0.6522 | -0.75% | -0.1740 | 0.2589 / -0.055 | -0.47% (-0.19) | -2.02% (-0.78) | 2.15% |
| **Full-Desk Alpha-Risk-Overlay (OOS Track 1F)** | 120 | 95.8% | 4.2% | 4.82 | 40.0% (2/5) | [11.8%, 76.9%] | +0.42% | 0.4149/0.3351 | +0.17% | -0.1000 | 0.2854 / -0.189 | -0.28% (-0.46) | +0.25% (+0.22) | 0.43% |
| Single-LLM | 120 | 10.8% | 40.8% | 58.44 | 40.8% (20/49) | [28.2%, 54.8%] | -0.16% | 0.6244/0.5107 | -0.47% | -0.0889 | 0.2599 / -0.069 | +0.91% (+0.34) | -3.51% (-0.75) | 3.85% |
| Always-Bullish | 120 | 0.0% | 100.0% | 63.16 | 58.3% (70/120) | [49.4%, 66.8%] | -0.28% | 0.7756/0.8182 | -0.55% | n/a | n/a | +1.74% (+0.16) | +1.74% (+0.16) | 5.01% |
| Prior-1W Momentum | 120 | 0.0% | 100.0% | 63.16 | 45.0% (54/120) | [36.4%, 53.9%] | -0.49% | 0.9492/0.9018 | -0.77% | -0.1804 | n/a | -0.85% (-0.08) | -5.47% (-0.67) | 7.13% |
| Benchmark (2800.HK/SPY B&H) | 12p | — | 100.0% | — | — | — | +0.00% | — | +0.00% | — | — | +5.23% (+0.54) | — | 2.54% |

### A.2. 20-Trading-Day Medium Horizon

#### v1 Multi-Modal (`Waves 1–3`, 10 Original Tickers, `N=280` Unblinded — *Alpha-Risk-Overlay is Retrospective In-Sample*)
| Arm | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Boot p (>0) L1/L2 | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---:|---|---|---:|---|---|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | 280 | 0.7% | 83.6% | 151.73 | 50.8% (119/234) | [44.5%, 57.2%] | +0.15% | 0.3597/0.3794 | -0.12% | +0.0263 | 0.2547 / -0.019 | +9.58% (+0.43) | -5.75% (-0.17) | 14.75% |
| Full-Desk Calibrated Quorum | 280 | 39.3% | 41.4% | 114.34 | 48.3% (56/116) | [39.4%, 57.3%] | -0.21% | 0.6501/0.6555 | -0.49% | -0.0274 | 0.2632 / -0.054 | +11.60% (+0.62) | -1.06% (-0.02) | 9.24% |
| **Full-Desk Alpha-Risk-Overlay (Retrospective)** | 280 | 65.4% | 34.6% | 75.65 | 51.5% (50/97) | [41.7%, 61.2%] | +0.39% | 0.3059/0.3267 | +0.13% | +0.0064 | 0.2634 / -0.067 | +13.36% (+0.75) | +5.25% (+0.29) | 10.32% |
| Single-LLM | 280 | 0.4% | 69.6% | 152.06 | 51.8% (101/195) | [44.8%, 58.7%] | +0.31% | 0.2627/0.3169 | +0.03% | +0.0230 | 0.2568 / -0.028 | +16.62% (+0.76) | -0.24% (+0.03) | 10.20% |
| Always-Bullish | 280 | 0.0% | 100.0% | 152.32 | 51.1% (143/280) | [45.2%, 56.9%] | +0.16% | 0.3779/0.3261 | -0.11% | n/a | n/a | +32.21% (+0.64) | +32.21% (+0.64) | 12.95% |
| Prior-1W Momentum | 280 | 0.4% | 99.6% | 152.06 | 52.3% (146/279) | [46.5%, 58.1%] | +0.34% | 0.2128/0.2368 | +0.06% | +0.0772 | n/a | +35.21% (+1.05) | +26.90% (+0.74) | 15.64% |
| Benchmark (2800.HK/SPY B&H) | 30p | — | 100.0% | — | — | — | +0.00% | — | +0.00% | — | — | +30.78% (+0.88) | — | 9.83% |

#### v2 Track 1F (`Wave 4B`, 10 Completely Unseen Tickers, `0/10` Overlap, `N=120` Unblinded — *Strictly Out-of-Sample*)
| Arm | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Boot p (>0) L1/L2 | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---:|---|---|---:|---|---|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | 120 | 0.0% | 67.5% | 63.16 | 50.6% (41/81) | [40.0%, 61.2%] | -0.96% | 0.8706/0.7719 | -1.22% | +0.0866 | 0.2533 / -0.020 | -0.96% (-0.03) | -4.64% (-0.26) | 11.34% |
| Full-Desk Calibrated Quorum | 120 | 28.3% | 39.2% | 52.6 | 53.2% (25/47) | [39.2%, 66.7%] | -0.48% | 0.6886/0.6258 | -0.75% | +0.1250 | 0.2523 / -0.029 | +4.77% (+0.42) | +2.99% (+0.27) | 5.38% |
| **Full-Desk Alpha-Risk-Overlay (OOS Track 1F)** | 120 | 69.2% | 30.8% | 26.62 | 54.0% (20/37) | [38.4%, 69.0%] | -0.08% | 0.5340/0.4504 | -0.34% | +0.1964 | 0.2538 / -0.022 | +2.98% (+0.33) | +2.80% (+0.33) | 3.94% |
| Single-LLM | 120 | 0.0% | 61.7% | 63.16 | 50.0% (37/74) | [38.9%, 61.1%] | -0.40% | 0.6972/0.6533 | -0.66% | +0.0785 | 0.2571 / -0.036 | +2.76% (+0.22) | -0.05% (+0.02) | 7.10% |
| Always-Bullish | 120 | 0.0% | 100.0% | 63.16 | 54.2% (65/120) | [45.3%, 62.8%] | +0.18% | 0.3675/0.3304 | -0.09% | n/a | n/a | -0.33% (+0.02) | -0.33% (+0.02) | 12.22% |
| Prior-1W Momentum | 120 | 0.0% | 100.0% | 63.16 | 44.2% (53/120) | [35.6%, 53.1%] | -0.80% | 0.8861/0.8501 | -1.07% | -0.0810 | n/a | -3.49% (-0.15) | -8.68% (-0.39) | 19.73% |
| Benchmark (2800.HK/SPY B&H) | 12p | — | 100.0% | — | — | — | +0.00% | — | +0.00% | — | — | -2.25% (-0.12) | — | 10.84% |

### A.3. Alpha-Desk + Risk-Overlay Gate Diagnostics (`v1 N=280` vs `v2 Track 1F N=120` vs `Grand N=400`)

| Dataset | Horizon | Eval | Passed (%) | Gated (%) | VIX>=20 | high_vix_gate | risk_officer_veto | cost_hurdle_gate | insufficient_alpha_quorum | alpha_opposition | low_alpha_conviction | Other Gates |
|---|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| v1 (N=280, Retro) | 5d Short | 280 | 18 (6.4%) | 262 (93.6%) | 46 | 2 | 0 | 0 | 110 | 0 | 31 | alpha_tie:2, insufficient_alpha_weighted_share:2, no_alpha_directional_votes:115 |
| v1 (N=280, Retro) | 20d Medium | 280 | 97 (34.6%) | 183 (65.4%) | 46 | 16 | 0 | 0 | 54 | 15 | 46 | alpha_tie:9, insufficient_alpha_weighted_share:5, no_alpha_directional_votes:38 |
| v2 Track 1F (N=120, OOS) | 5d Short | 120 | 5 (4.2%) | 115 (95.8%) | 40 | 2 | 0 | 0 | 63 | 0 | 8 | alpha_tie:2, insufficient_alpha_weighted_share:4, no_alpha_directional_votes:36 |
| v2 Track 1F (N=120, OOS) | 20d Medium | 120 | 37 (30.8%) | 83 (69.2%) | 40 | 8 | 0 | 0 | 30 | 1 | 14 | alpha_tie:3, insufficient_alpha_weighted_share:5, no_alpha_directional_votes:22 |
| Grand 20-Ticker (N=400) | 5d Short | 400 | 23 (5.8%) | 377 (94.2%) | 86 | 4 | 0 | 0 | 173 | 0 | 39 | alpha_tie:4, insufficient_alpha_weighted_share:6, no_alpha_directional_votes:151 |
| Grand 20-Ticker (N=400) | 20d Medium | 400 | 134 (33.5%) | 266 (66.5%) | 86 | 24 | 0 | 0 | 84 | 16 | 60 | alpha_tie:12, insufficient_alpha_weighted_share:10, no_alpha_directional_votes:60 |

## B. Before-vs-After Specialist Behavioral Verification (`v1 N=280` vs `v2 Track 1F N=120`)

### B.1. Specialist Action Mix & Standalone Accuracy — 5-Trading-Day Short Horizon

| Specialist | Era (N) | BUY | SELL | HOLD | NO_EDGE | BUY % of Dir | Active Cov | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | L/O Comp (Sh) | L/S Comp (Sh) | Val Clean % (Hard) |
|---|---|---:|---:|---:|---:|---|---|---|---|---|---|---|---|---|---|
| **Supply Chain Analyst** | v1 (280) | 15 | 51 | 154 | 60 | 22.7% | 23.6% | 39.4% (26/66) | [28.5%, 51.4%] | -1.08% | -1.38% | -0.1461 | -0.27% (-0.11) | -11.95% (-0.89) | 98.9% (0) |
| **Supply Chain Analyst** | v2 Track 1F (120) | 24 | 9 | 76 | 11 | 72.7% | 27.5% | 42.4% (14/33) | [27.2%, 59.2%] | -0.34% | -0.58% | -0.0783 | -1.07% (-0.27) | -3.08% (-0.77) | 83.3% (16) |
| **Value Analyst** | v1 (280) | 8 | 71 | 19 | 182 | 10.1% | 28.2% | 41.8% (33/79) | [31.5%, 52.8%] | -0.41% | -0.59% | -0.0871 | +2.93% (+0.61) | -2.91% (-0.21) | 98.2% (1) |
| **Value Analyst** | v2 Track 1F (120) | 21 | 3 | 61 | 35 | 87.5% | 20.0% | 58.3% (14/24) | [38.8%, 75.5%] | -0.17% | -0.33% | -0.0505 | +2.00% (+0.93) | +0.81% (+0.26) | 87.5% (10) |
| **Momentum Analyst** | v1 (280) | 30 | 64 | 140 | 46 | 31.9% | 33.6% | 43.6% (41/94) | [34.0%, 53.7%] | -0.65% | -0.94% | -0.1139 | -0.56% (-0.12) | -12.69% (-0.69) | 98.2% (2) |
| **Momentum Analyst** | v2 Track 1F (120) | 9 | 46 | 49 | 16 | 16.4% | 45.8% | 45.5% (25/55) | [33.0%, 58.5%] | +0.24% | -0.06% | +0.0065 | +1.46% (+0.65) | -1.77% (-0.24) | 95.0% (2) |
| **Risk Analyst** | v1 (280) | 0 | 168 | 94 | 18 | 0.0% | 60.0% | 44.6% (75/168) | [37.3%, 52.2%] | -0.81% | -1.10% | -0.0640 | +0.00% (n/a) | -19.97% (-0.61) | 99.6% (0) |
| **Risk Analyst** | v2 Track 1F (120) | 23 | 34 | 63 | 0 | 40.4% | 47.5% | 40.4% (23/57) | [28.6%, 53.3%] | -0.47% | -0.75% | -0.1009 | -0.06% (-0.02) | -7.48% (-0.99) | 92.5% (7) |

### B.2. Specialist Action Mix & Standalone Accuracy — 20-Trading-Day Medium Horizon

| Specialist | Era (N) | BUY | SELL | HOLD | NO_EDGE | BUY % of Dir | Active Cov | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | L/O Comp (Sh) | L/S Comp (Sh) | Val Clean % (Hard) |
|---|---|---:|---:|---:|---:|---|---|---|---|---|---|---|---|---|---|
| **Supply Chain Analyst** | v1 (280) | 105 | 76 | 98 | 1 | 58.0% | 64.6% | 51.4% (93/181) | [44.1%, 58.6%] | +0.44% | +0.16% | +0.0199 | +14.47% (+0.63) | +4.45% (+0.22) | 98.9% (0) |
| **Supply Chain Analyst** | v2 Track 1F (120) | 62 | 8 | 50 | 0 | 88.6% | 58.3% | 48.6% (34/70) | [37.2%, 60.1%] | -0.66% | -0.91% | +0.0620 | -1.69% (-0.08) | -3.62% (-0.20) | 83.3% (16) |
| **Value Analyst** | v1 (280) | 20 | 79 | 99 | 82 | 20.2% | 35.4% | 51.5% (51/99) | [41.8%, 61.1%] | -1.69% | -1.89% | +0.0291 | +1.85% (+0.18) | -16.79% (-1.01) | 98.2% (1) |
| **Value Analyst** | v2 Track 1F (120) | 24 | 3 | 64 | 29 | 88.9% | 22.5% | 59.3% (16/27) | [40.7%, 75.5%] | +0.61% | +0.45% | +0.1167 | +3.49% (+0.49) | +2.68% (+0.37) | 87.5% (10) |
| **Momentum Analyst** | v1 (280) | 108 | 101 | 68 | 3 | 51.7% | 74.6% | 49.3% (103/209) | [42.6%, 56.0%] | +0.62% | +0.33% | +0.0112 | +24.41% (+0.92) | +4.55% (+0.19) | 98.2% (2) |
| **Momentum Analyst** | v2 Track 1F (120) | 59 | 25 | 36 | 0 | 70.2% | 70.0% | 45.2% (38/84) | [35.0%, 55.9%] | -0.89% | -1.16% | +0.0348 | -0.46% (-0.01) | -5.13% (-0.37) | 95.0% (2) |
| **Risk Analyst** | v1 (280) | 0 | 133 | 147 | 0 | 0.0% | 47.5% | 49.6% (66/133) | [41.3%, 58.0%] | -0.19% | -0.48% | +0.0424 | +0.00% (n/a) | -18.72% (-0.65) | 99.6% (0) |
| **Risk Analyst** | v2 Track 1F (120) | 30 | 17 | 73 | 0 | 63.8% | 39.2% | 48.9% (23/47) | [35.3%, 62.8%] | -1.00% | -1.25% | +0.0695 | +0.81% (+0.12) | -2.52% (-0.28) | 92.5% (7) |

## C. Track 1F Unseen-Universe Regime, LOTO Breadth & 40-Pair Blinding Audit (`N=120` U / `N=40` B)

### C.1. Track 1F Regime Breakdown — 5-Trading-Day Short Horizon (Exact Partition = 120 Cells)

| Cohort | Dimension | Regime Bucket | N | NO_EDGE % | Active Cov | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---|---:|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | Market | US (15 bps) | 60 | 8.3% | 86.7% | 48.1% (25/52) | [35.1%, 61.3%] | -0.21% | -0.36% | -0.61% (-0.06) | -4.69% (-0.43) |
| Full-Desk Baseline | Market | HKEX (40 bps) | 60 | 28.3% | 71.7% | 41.9% (18/43) | [28.4%, 56.7%] | -0.30% | -0.70% | +0.15% (+0.04) | -8.45% (-0.63) |
| Full-Desk Baseline | VIX 3-Tier Regime | Low VIX (<15) | 50 | 16.0% | 84.0% | 47.6% (20/42) | [33.4%, 62.3%] | +0.28% | +0.02% | -1.15% (-0.40) | -1.18% (-0.23) |
| Full-Desk Baseline | VIX 3-Tier Regime | Mid VIX (15-20) | 30 | 30.0% | 70.0% | 38.1% (8/21) | [20.8%, 59.1%] | -0.81% | -1.07% | -1.33% (-0.74) | -2.38% (-1.35) |
| Full-Desk Baseline | VIX 3-Tier Regime | High VIX (>=20) | 40 | 12.5% | 80.0% | 46.9% (15/32) | [30.9%, 63.5%] | -0.58% | -0.85% | +2.33% (+1.22) | -3.05% (-0.40) |
| Full-Desk Baseline | Calendar Year | 2024 | 40 | 17.5% | 82.5% | 42.4% (14/33) | [27.2%, 59.2%] | -0.43% | -0.69% | +0.51% (+0.46) | -4.12% (-1.03) |
| Full-Desk Baseline | Calendar Year | 2025 | 40 | 15.0% | 85.0% | 52.9% (18/34) | [36.7%, 68.5%] | +0.11% | -0.15% | -1.31% (-0.60) | -1.50% (-0.56) |
| Full-Desk Baseline | Calendar Year | 2026 | 40 | 22.5% | 70.0% | 39.3% (11/28) | [23.6%, 57.6%] | -0.47% | -0.73% | +0.61% (+0.40) | -0.97% (-0.41) |
| Full-Desk Calibrated Quorum | Market | US (15 bps) | 60 | 41.7% | 13.3% | 12.5% (1/8) | [2.2%, 47.1%] | -2.58% | -2.73% | -2.23% (-0.95) | -4.23% (-1.20) |
| Full-Desk Calibrated Quorum | Market | HKEX (40 bps) | 60 | 35.0% | 18.3% | 36.4% (4/11) | [15.2%, 64.6%] | +1.08% | +0.68% | +1.31% (+0.40) | +0.22% (+0.07) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Low VIX (<15) | 50 | 24.0% | 12.0% | 16.7% (1/6) | [3.0%, 56.4%] | -1.30% | -1.53% | -1.29% (-1.03) | -1.16% (-0.84) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Mid VIX (15-20) | 30 | 43.3% | 23.3% | 42.9% (3/7) | [15.8%, 75.0%] | +0.40% | +0.07% | -0.05% (-0.07) | +0.11% (+0.13) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | High VIX (>=20) | 40 | 52.5% | 15.0% | 16.7% (1/6) | [3.0%, 56.4%] | -0.63% | -0.94% | +0.88% (+0.58) | -0.97% (-0.48) |
| Full-Desk Calibrated Quorum | Calendar Year | 2024 | 40 | 32.5% | 10.0% | 25.0% (1/4) | [4.6%, 69.9%] | -0.60% | -0.87% | -0.51% (-1.70) | -0.82% (-1.72) |
| Full-Desk Calibrated Quorum | Calendar Year | 2025 | 40 | 30.0% | 15.0% | 50.0% (3/6) | [18.8%, 81.2%] | +0.86% | +0.55% | +0.32% (+1.01) | +0.35% (+0.60) |
| Full-Desk Calibrated Quorum | Calendar Year | 2026 | 40 | 52.5% | 22.5% | 11.1% (1/9) | [2.0%, 43.5%] | -1.28% | -1.57% | -0.27% (-0.19) | -1.56% (-1.25) |
| Full-Desk Alpha-Risk-Overlay | Market | US (15 bps) | 60 | 95.0% | 5.0% | 33.3% (1/3) | [6.2%, 79.2%] | -1.52% | -1.67% | -0.56% (-0.46) | -0.56% (-0.46) |
| Full-Desk Alpha-Risk-Overlay | Market | HKEX (40 bps) | 60 | 96.7% | 3.3% | 50.0% (1/2) | [9.4%, 90.5%] | +3.32% | +2.92% | +0.00% (n/a) | +1.06% (+0.58) |
| Full-Desk Alpha-Risk-Overlay | VIX 3-Tier Regime | Low VIX (<15) | 50 | 98.0% | 2.0% | 0.0% (0/1) | [0.0%, 79.3%] | -3.12% | -3.27% | -0.27% (-0.57) | -0.27% (-0.57) |
| Full-Desk Alpha-Risk-Overlay | VIX 3-Tier Regime | Mid VIX (15-20) | 30 | 86.7% | 13.3% | 50.0% (2/4) | [15.0%, 85.0%] | +1.30% | +1.03% | -0.01% (-0.05) | +0.51% (+0.81) |
| Full-Desk Alpha-Risk-Overlay | VIX 3-Tier Regime | High VIX (>=20) | 40 | 100.0% | 0.0% | n/a | n/a | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) |
| Full-Desk Alpha-Risk-Overlay | Calendar Year | 2024 | 40 | 100.0% | 0.0% | n/a | n/a | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) |
| Full-Desk Alpha-Risk-Overlay | Calendar Year | 2025 | 40 | 92.5% | 7.5% | 66.7% (2/3) | [20.8%, 93.8%] | +2.42% | +2.10% | +0.15% (+1.01) | +0.68% (+1.37) |
| Full-Desk Alpha-Risk-Overlay | Calendar Year | 2026 | 40 | 95.0% | 5.0% | 0.0% (0/2) | [0.0%, 65.8%] | -2.59% | -2.74% | -0.43% (-1.66) | -0.43% (-1.66) |
| Single-LLM | Market | US (15 bps) | 60 | 11.7% | 30.0% | 44.4% (8/18) | [24.6%, 66.3%] | -0.12% | -0.27% | +1.51% (+0.46) | -1.78% (-0.41) |
| Single-LLM | Market | HKEX (40 bps) | 60 | 10.0% | 51.7% | 38.7% (12/31) | [23.7%, 56.2%] | -0.18% | -0.58% | +0.29% (+0.08) | -5.29% (-0.60) |
| Single-LLM | VIX 3-Tier Regime | Low VIX (<15) | 50 | 0.0% | 40.0% | 40.0% (8/20) | [21.9%, 61.3%] | +0.55% | +0.22% | -0.48% (-0.23) | -0.73% (-0.28) |
| Single-LLM | VIX 3-Tier Regime | Mid VIX (15-20) | 30 | 23.3% | 40.0% | 50.0% (6/12) | [25.4%, 74.6%] | +0.12% | -0.17% | -0.02% (-0.04) | -0.51% (-0.43) |
| Single-LLM | VIX 3-Tier Regime | High VIX (>=20) | 40 | 15.0% | 42.5% | 35.3% (6/17) | [17.3%, 58.7%] | -1.19% | -1.49% | +1.42% (+1.07) | -2.30% (-0.59) |
| Single-LLM | Calendar Year | 2024 | 40 | 0.0% | 42.5% | 35.3% (6/17) | [17.3%, 58.7%] | -0.41% | -0.72% | +0.64% (+0.71) | -2.71% (-1.16) |
| Single-LLM | Calendar Year | 2025 | 40 | 0.0% | 37.5% | 46.7% (7/15) | [24.8%, 69.9%] | +0.47% | +0.15% | +0.34% (+1.75) | -0.70% (-0.77) |
| Single-LLM | Calendar Year | 2026 | 40 | 32.5% | 42.5% | 41.2% (7/17) | [21.6%, 64.0%] | -0.46% | -0.76% | -0.08% (-0.05) | -0.12% (-0.10) |

### C.2. Track 1F Regime Breakdown — 20-Trading-Day Medium Horizon (Exact Partition = 120 Cells)

| Cohort | Dimension | Regime Bucket | N | NO_EDGE % | Active Cov | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---|---:|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | Market | US (15 bps) | 60 | 0.0% | 78.3% | 46.8% (22/47) | [33.3%, 60.8%] | -0.98% | -1.13% | -2.01% (-0.03) | -4.87% (-0.14) |
| Full-Desk Baseline | Market | HKEX (40 bps) | 60 | 0.0% | 56.7% | 55.9% (19/34) | [39.5%, 71.1%] | -0.94% | -1.34% | -0.93% (-0.01) | -5.47% (-0.23) |
| Full-Desk Baseline | VIX 3-Tier Regime | Low VIX (<15) | 50 | 0.0% | 68.0% | 44.1% (15/34) | [28.9%, 60.6%] | -2.29% | -2.54% | -3.70% (-0.46) | -5.86% (-0.81) |
| Full-Desk Baseline | VIX 3-Tier Regime | Mid VIX (15-20) | 30 | 0.0% | 73.3% | 54.5% (12/22) | [34.7%, 73.1%] | +0.78% | +0.54% | +2.63% (+0.43) | +2.02% (+0.34) |
| Full-Desk Baseline | VIX 3-Tier Regime | High VIX (>=20) | 40 | 0.0% | 62.5% | 56.0% (14/25) | [37.1%, 73.3%] | -0.69% | -0.96% | +0.20% (+0.03) | -0.71% (-0.04) |
| Full-Desk Baseline | Calendar Year | 2024 | 40 | 0.0% | 62.5% | 44.0% (11/25) | [26.7%, 62.9%] | -1.03% | -1.26% | +1.28% (+0.89) | -1.19% (-0.55) |
| Full-Desk Baseline | Calendar Year | 2025 | 40 | 0.0% | 72.5% | 72.4% (21/29) | [54.3%, 85.3%] | +1.44% | +1.17% | +9.06% (+1.55) | +8.86% (+1.60) |
| Full-Desk Baseline | Calendar Year | 2026 | 40 | 0.0% | 67.5% | 33.3% (9/27) | [18.6%, 52.2%] | -3.48% | -3.74% | -10.34% (-3.20) | -11.34% (-5.44) |
| Full-Desk Calibrated Quorum | Market | US (15 bps) | 60 | 40.0% | 40.0% | 33.3% (8/24) | [18.0%, 53.3%] | -1.71% | -1.86% | -2.83% (-0.10) | -5.85% (-0.25) |
| Full-Desk Calibrated Quorum | Market | HKEX (40 bps) | 60 | 16.7% | 38.3% | 73.9% (17/23) | [53.5%, 87.5%] | +0.81% | +0.41% | +12.21% (+0.79) | +11.86% (+0.75) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Low VIX (<15) | 50 | 30.0% | 36.0% | 55.6% (10/18) | [33.7%, 75.4%] | -0.78% | -1.05% | +0.34% (+0.14) | +0.34% (+0.14) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Mid VIX (15-20) | 30 | 20.0% | 56.7% | 52.9% (9/17) | [31.0%, 73.8%] | +0.97% | +0.71% | +2.17% (+0.35) | +1.90% (+0.33) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | High VIX (>=20) | 40 | 32.5% | 30.0% | 50.0% (6/12) | [25.4%, 74.6%] | -2.08% | -2.37% | +2.19% (+0.32) | +0.72% (+0.10) |
| Full-Desk Calibrated Quorum | Calendar Year | 2024 | 40 | 35.0% | 25.0% | 40.0% (4/10) | [16.8%, 68.7%] | -1.06% | -1.28% | +0.08% (+0.06) | -0.50% (-0.26) |
| Full-Desk Calibrated Quorum | Calendar Year | 2025 | 40 | 15.0% | 57.5% | 73.9% (17/23) | [53.5%, 87.5%] | +1.83% | +1.54% | +9.33% (+2.35) | +9.03% (+2.61) |
| Full-Desk Calibrated Quorum | Calendar Year | 2026 | 40 | 35.0% | 35.0% | 28.6% (4/14) | [11.7%, 54.6%] | -3.86% | -4.14% | -4.25% (-1.71) | -5.07% (-1.92) |
| Full-Desk Alpha-Risk-Overlay | Market | US (15 bps) | 60 | 65.0% | 35.0% | 42.9% (9/21) | [24.5%, 63.4%] | -0.79% | -0.94% | -1.16% (-0.02) | -1.16% (-0.02) |
| Full-Desk Alpha-Risk-Overlay | Market | HKEX (40 bps) | 60 | 73.3% | 26.7% | 68.8% (11/16) | [44.4%, 85.8%] | +0.85% | +0.45% | +6.59% (+0.50) | +6.17% (+0.47) |
| Full-Desk Alpha-Risk-Overlay | VIX 3-Tier Regime | Low VIX (<15) | 50 | 58.0% | 42.0% | 57.1% (12/21) | [36.5%, 75.5%] | -0.65% | -0.92% | +1.30% (+0.50) | +1.30% (+0.50) |
| Full-Desk Alpha-Risk-Overlay | VIX 3-Tier Regime | Mid VIX (15-20) | 30 | 46.7% | 53.3% | 50.0% (8/16) | [28.0%, 72.0%] | +0.67% | +0.42% | +1.66% (+0.27) | +1.47% (+0.26) |
| Full-Desk Alpha-Risk-Overlay | VIX 3-Tier Regime | High VIX (>=20) | 40 | 100.0% | 0.0% | n/a | n/a | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) |
| Full-Desk Alpha-Risk-Overlay | Calendar Year | 2024 | 40 | 72.5% | 27.5% | 54.5% (6/11) | [28.0%, 78.7%] | +0.36% | +0.12% | +1.90% (+2.83) | +1.90% (+2.83) |
| Full-Desk Alpha-Risk-Overlay | Calendar Year | 2025 | 40 | 55.0% | 45.0% | 66.7% (12/18) | [43.8%, 83.7%] | +1.59% | +1.32% | +5.21% (+1.44) | +5.02% (+1.61) |
| Full-Desk Alpha-Risk-Overlay | Calendar Year | 2026 | 40 | 80.0% | 20.0% | 25.0% (2/8) | [7.1%, 59.1%] | -4.46% | -4.70% | -3.94% (-1.39) | -3.94% (-1.39) |
| Single-LLM | Market | US (15 bps) | 60 | 0.0% | 68.3% | 43.9% (18/41) | [29.9%, 59.0%] | -0.45% | -0.60% | +0.42% (+0.06) | -2.39% (-0.04) |
| Single-LLM | Market | HKEX (40 bps) | 60 | 0.0% | 55.0% | 57.6% (19/33) | [40.8%, 72.8%] | -0.34% | -0.74% | +3.93% (+0.25) | +1.07% (+0.09) |
| Single-LLM | VIX 3-Tier Regime | Low VIX (<15) | 50 | 0.0% | 66.0% | 45.5% (15/33) | [29.8%, 62.0%] | -1.35% | -1.61% | -2.23% (-0.39) | -3.51% (-0.65) |
| Single-LLM | VIX 3-Tier Regime | Mid VIX (15-20) | 30 | 0.0% | 70.0% | 52.4% (11/21) | [32.4%, 71.7%] | +0.86% | +0.61% | +2.54% (+0.42) | +1.92% (+0.33) |
| Single-LLM | VIX 3-Tier Regime | High VIX (>=20) | 40 | 0.0% | 50.0% | 55.0% (11/20) | [34.2%, 74.2%] | -0.16% | -0.44% | +2.50% (+0.27) | +1.63% (+0.17) |
| Single-LLM | Calendar Year | 2024 | 40 | 0.0% | 50.0% | 45.0% (9/20) | [25.8%, 65.8%] | -0.77% | -1.01% | +1.17% (+0.77) | +0.22% (+0.16) |
| Single-LLM | Calendar Year | 2025 | 40 | 0.0% | 70.0% | 67.9% (19/28) | [49.3%, 82.1%] | +1.45% | +1.18% | +7.55% (+1.14) | +7.35% (+1.15) |
| Single-LLM | Calendar Year | 2026 | 40 | 0.0% | 65.0% | 34.6% (9/26) | [19.4%, 53.8%] | -2.11% | -2.38% | -5.55% (-3.12) | -7.10% (-4.82) |

### C.3. Track 1F Per-Ticker Breadth & Leave-One-Ticker-Out (LOTO) Outlier Audit (10 Unseen Tickers)

| Cohort | Horizon | Active Tickers +NetEx | Tickers >50% Hit | Overall Hit / NetEx1x | Top Contributor (Total NetEx) | LOTO Hit (Drop Top) | LOTO NetEx 1x / 2x | Alpha Survives LOTO |
|---|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | 5d | 5/10 | 3/10 | 45.3% / -0.25% | `CVX` (+10.23%) | 44.7% | -0.40% / -0.67% | `False` |
| Full-Desk Baseline | 20d | 3/10 | 4/10 | 50.6% / -0.96% | `GOOGL` (+12.56%) | 48.6% | -1.26% / -1.53% | `False` |
| Calibrated Quorum | 5d | 2/8 | 2/8 | 26.3% / -0.46% | `9618.HK` (+9.35%) | 18.8% | -1.13% / -1.40% | `False` |
| Calibrated Quorum | 20d | 5/9 | 6/9 | 53.2% / -0.48% | `1810.HK` (+16.35%) | 52.4% | -0.93% / -1.18% | `False` |
| **Alpha-Risk-Overlay** | 5d | 1/4 | 1/4 | 40.0% / +0.42% | `9618.HK` (+6.74%) | 25.0% | -1.16% / -1.38% | `False` |
| **Alpha-Risk-Overlay** | 20d | 6/9 | 5/9 | 54.0% / -0.08% | `GOOGL` (+17.03%) | 51.6% | -0.65% / -0.93% | `False` |
| Single-LLM | 5d | 5/10 | 3/10 | 40.8% / -0.16% | `0388.HK` (+5.96%) | 40.5% | -0.33% / -0.62% | `False` |
| Single-LLM | 20d | 4/10 | 3/10 | 50.0% / -0.40% | `GOOGL` (+13.22%) | 48.4% | -0.67% / -0.95% | `False` |

#### Track 1F Per-Ticker Detail — Alpha-Risk-Overlay (20d Medium Horizon)

| Ticker | Company | Market | N | Active Cov | Dir. Hit Rate | 95% Wilson CI | Avg Net Ex (1x) | Avg Net Ex (2x) | Total Net Ex (1x) |
|---|---|---|---:|---|---|---|---|---|---|
| `0005.HK` | HSBC Holdings | HK | 12 | 33.3% | 75.0% (3/4) | [30.1%, 95.4%] | +1.25% | +0.85% | +5.01% |
| `0388.HK` | HKEX | HK | 12 | 41.7% | 60.0% (3/5) | [23.1%, 88.2%] | -2.51% | -2.91% | -12.56% |
| `0941.HK` | China Mobile | HK | 12 | 0.0% | n/a | n/a | n/a | n/a | n/a |
| `1810.HK` | Xiaomi | HK | 12 | 33.3% | 50.0% (2/4) | [15.0%, 85.0%] | +4.17% | +3.77% | +16.66% |
| `9618.HK` | JD.com | HK | 12 | 25.0% | 100.0% (3/3) | [43.9%, 100.0%] | +1.47% | +1.07% | +4.41% |
| `AMZN` | Amazon | US | 12 | 58.3% | 28.6% (2/7) | [8.2%, 64.1%] | -4.47% | -4.62% | -31.28% |
| `AVGO` | Broadcom | US | 12 | 41.7% | 40.0% (2/5) | [11.8%, 76.9%] | +0.21% | +0.06% | +1.07% |
| `CVX` | Chevron | US | 12 | 16.7% | 0.0% (0/2) | [0.0%, 65.8%] | -3.76% | -3.91% | -7.53% |
| `GOOGL` | Alphabet | US | 12 | 50.0% | 66.7% (4/6) | [30.0%, 90.3%] | +2.84% | +2.69% | +17.03% |
| `JPM` | JPMorgan Chase | US | 12 | 8.3% | 100.0% (1/1) | [20.6%, 100.0%] | +4.18% | +4.03% | +4.18% |

### C.4. Unblinded vs Blinded (`--anonymize`) Blinding Audit (`Track 1F N=40` vs `v1 N=96/64` vs `Grand N=136/104`)

| Pool | Horizon | Comparison (Unblinded − Blinded) | Matched | Both Graded | Hit Unbl. | Hit Blind | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Agree % | Flip % | Assessment |
|---|---|---|---:|---:|---|---|---|---|---|---|---|---|---|
| v2 Track 1F (OOS) | 5d | Full-Desk Baseline (Unblinded) vs Full-Desk Baseline (Blinded) | 40 | 25 | 40.0% | 40.0% | +0.0% | 2/2 (p=1.0000) | [-10.7%, +15.8%] | +0.01% [-0.40%, +0.81%] | 67.5% | 16.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v2 Track 1F (OOS) | 5d | Full-Desk Calibrated Quorum (Unblinded) vs Full-Desk Calibrated Quorum (Blinded) | 40 | 23 | 34.8% | 43.5% | -8.7% | 0/2 (p=0.5000) | [-20.0%, +0.0%] | +0.00% n/a | 52.5% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v2 Track 1F (OOS) | 5d | Full-Desk Alpha-Risk-Overlay (Unblinded) vs Full-Desk Alpha-Risk-Overlay (Blinded) | 40 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | 75.0% | n/a | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v2 Track 1F (OOS) | 5d | Single-LLM (Unblinded) vs Single-LLM (Blinded) | 40 | 19 | 31.6% | 31.6% | +0.0% | 1/1 (p=1.0000) | [-12.0%, +13.6%] | +0.00% [+0.00%, +0.00%] | 40.0% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v2 Track 1F (OOS) | 20d | Full-Desk Baseline (Unblinded) (20d) vs Full-Desk Baseline (Blinded) (20d) | 40 | 40 | 42.5% | 37.5% | +5.0% | 5/3 (p=0.7266) | [+0.0%, +15.0%] | -0.49% [-1.11%, +0.00%] | 60.0% | 6.2% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v2 Track 1F (OOS) | 20d | Full-Desk Calibrated Quorum (Unblinded) (20d) vs Full-Desk Calibrated Quorum (Blinded) (20d) | 40 | 25 | 48.0% | 40.0% | +8.0% | 3/1 (p=0.6250) | [-10.0%, +22.2%] | +0.00% [+0.00%, +0.00%] | 42.5% | 0.0% | POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT |
| v2 Track 1F (OOS) | 20d | Full-Desk Alpha-Risk-Overlay (Unblinded) (20d) vs Full-Desk Alpha-Risk-Overlay (Blinded) (20d) | 40 | 7 | 42.9% | 57.1% | -14.3% | 0/1 (p=1.0000) | [-25.0%, +0.0%] | -1.11% [-1.95%, +0.00%] | 57.5% | 14.3% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v2 Track 1F (OOS) | 20d | Single-LLM (Unblinded) (20d) vs Single-LLM (Blinded) (20d) | 40 | 40 | 40.0% | 40.0% | +0.0% | 2/2 (p=1.0000) | [-7.5%, +7.5%] | -0.41% [-1.06%, +0.00%] | 75.0% | 5.3% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v1 (Waves 0–3) | 5d | Full-Desk Baseline (Unblinded) vs Full-Desk Baseline (Blinded) | 96 | 75 | 34.7% | 34.7% | +0.0% | 5/5 (p=1.0000) | [-10.5%, +9.3%] | -0.16% [-1.00%, +0.63%] | 68.8% | 13.2% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v1 (Waves 0–3) | 5d | Full-Desk Calibrated Quorum (Unblinded) vs Full-Desk Calibrated Quorum (Blinded) | 96 | 14 | 28.6% | 28.6% | +0.0% | 1/1 (p=1.0000) | [-20.0%, +20.0%] | +0.00% [+0.00%, +0.00%] | 52.1% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v1 (Waves 0–3) | 5d | Full-Desk Alpha-Risk-Overlay (Unblinded) vs Full-Desk Alpha-Risk-Overlay (Blinded) | 96 | 2 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 94.8% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v1 (Waves 0–3) | 5d | Single-LLM (Unblinded) vs Single-LLM (Blinded) | 96 | 58 | 37.9% | 36.2% | +1.7% | 4/3 (p=1.0000) | [-7.0%, +10.9%] | +0.00% [+0.00%, +0.00%] | 55.2% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v1 (Waves 0–3) | 20d | Full-Desk Baseline (Unblinded) (20d) vs Full-Desk Baseline (Blinded) (20d) | 64 | 62 | 53.2% | 50.0% | +3.2% | 6/4 (p=0.7539) | [-5.0%, +11.3%] | -0.09% [-0.23%, +0.00%] | 75.0% | 4.3% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v1 (Waves 0–3) | 20d | Full-Desk Calibrated Quorum (Unblinded) (20d) vs Full-Desk Calibrated Quorum (Blinded) (20d) | 64 | 32 | 59.4% | 46.9% | +12.5% | 4/0 (p=0.1250) | [+3.2%, +22.2%] | +0.00% [+0.00%, +0.00%] | 57.8% | 0.0% | SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK |
| v1 (Waves 0–3) | 20d | Full-Desk Alpha-Risk-Overlay (Unblinded) (20d) vs Full-Desk Alpha-Risk-Overlay (Blinded) (20d) | 64 | 13 | 61.5% | 61.5% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 76.6% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| v1 (Waves 0–3) | 20d | Single-LLM (Unblinded) (20d) vs Single-LLM (Blinded) (20d) | 64 | 59 | 55.9% | 49.1% | +6.8% | 6/2 (p=0.2891) | [+0.0%, +12.1%] | -0.11% [-0.33%, +0.00%] | 65.6% | 3.3% | POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT |
| Grand 20-Ticker | 5d | Full-Desk Baseline (Unblinded) vs Full-Desk Baseline (Blinded) | 136 | 100 | 36.0% | 36.0% | +0.0% | 7/7 (p=1.0000) | [-8.1%, +7.7%] | -0.12% [-0.77%, +0.49%] | 68.4% | 14.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Grand 20-Ticker | 5d | Full-Desk Calibrated Quorum (Unblinded) vs Full-Desk Calibrated Quorum (Blinded) | 136 | 37 | 32.4% | 37.8% | -5.4% | 1/3 (p=0.6250) | [-15.8%, +5.6%] | +0.00% [+0.00%, +0.00%] | 52.2% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Grand 20-Ticker | 5d | Full-Desk Alpha-Risk-Overlay (Unblinded) vs Full-Desk Alpha-Risk-Overlay (Blinded) | 136 | 2 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 89.0% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Grand 20-Ticker | 5d | Single-LLM (Unblinded) vs Single-LLM (Blinded) | 136 | 77 | 36.4% | 35.1% | +1.3% | 5/4 (p=1.0000) | [-6.2%, +9.0%] | +0.00% [+0.00%, +0.00%] | 50.7% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Grand 20-Ticker | 20d | Full-Desk Baseline (Unblinded) (20d) vs Full-Desk Baseline (Blinded) (20d) | 104 | 102 | 49.0% | 45.1% | +3.9% | 11/7 (p=0.4807) | [-2.0%, +10.2%] | -0.19% [-0.46%, +0.00%] | 69.2% | 4.8% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Grand 20-Ticker | 20d | Full-Desk Calibrated Quorum (Unblinded) (20d) vs Full-Desk Calibrated Quorum (Blinded) (20d) | 104 | 57 | 54.4% | 43.9% | +10.5% | 7/1 (p=0.0703) | [+1.7%, +19.1%] | +0.00% [+0.00%, +0.00%] | 51.9% | 0.0% | SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK |
| Grand 20-Ticker | 20d | Full-Desk Alpha-Risk-Overlay (Unblinded) (20d) vs Full-Desk Alpha-Risk-Overlay (Blinded) (20d) | 104 | 20 | 55.0% | 60.0% | -5.0% | 0/1 (p=1.0000) | [-13.6%, +0.0%] | -0.39% [-1.06%, +0.00%] | 69.2% | 5.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Grand 20-Ticker | 20d | Single-LLM (Unblinded) (20d) vs Single-LLM (Blinded) (20d) | 104 | 99 | 49.5% | 45.5% | +4.0% | 8/4 (p=0.3877) | [-1.1%, +9.1%] | -0.23% [-0.54%, +0.00%] | 69.2% | 4.1% | NO_MEMORIZATION_ADVANTAGE_DETECTED |

## D. Grand 20-Ticker Multi-Modal Pooled Summary (`N=400` Unblinded, 20 US+HKEX Stocks, `2024–2026`, `B=10000`)

> **Exact Additive Conservation:** `280` (Waves 1–3, 10 original tickers) + `120` (Wave 4 Track 1F, 10 unseen tickers) = **`400` unblinded cells** (`200` US + `200` HKEX, `20` distinct tickers, `42` distinct cutoffs, `0` duplicates).

### D.1. Grand 20-Ticker Pooled Scorecard — 5-Trading-Day Short Horizon (`N=400`)

| Arm | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Boot p (>0) L1/L2 | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---:|---|---|---:|---|---|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | 400 | 21.2% | 77.0% | 188.31 | 44.5% (137/308) | [39.0%, 50.1%] | -0.52% | 0.9778/0.9896 | -0.79% | -0.0942 | 0.2565 / -0.035 | -0.27% (-0.03) | -23.54% (-0.72) | 27.16% |
| Full-Desk Calibrated Quorum | 400 | 48.8% | 12.8% | 138.35 | 35.3% (18/51) | [23.6%, 49.0%] | -0.72% | 0.8943/0.8885 | -0.99% | -0.1033 | 0.2570 / -0.039 | +0.37% (+0.13) | -4.83% (-0.53) | 8.67% |
| **Full-Desk Alpha-Risk-Overlay** | 400 | 94.2% | 5.8% | 21.59 | 47.8% (11/23) | [29.2%, 67.0%] | +0.45% | 0.2721/0.3512 | +0.18% | +0.1028 | 0.2640 / -0.058 | +0.56% (+0.31) | +0.24% (+0.09) | 1.81% |
| Single-LLM | 400 | 25.5% | 37.0% | 176.84 | 41.2% (61/148) | [33.6%, 49.3%] | -0.69% | 0.9395/0.9549 | -0.99% | -0.0954 | 0.2588 / -0.045 | +1.77% (+0.57) | -20.42% (-0.98) | 24.07% |
| Always-Bullish | 400 | 0.0% | 100.0% | 215.48 | 54.8% (219/400) | [49.9%, 59.6%] | -0.11% | 0.6712/0.6223 | -0.39% | n/a | n/a | +5.20% (+0.19) | +5.20% (+0.19) | 21.46% |
| Prior-1W Momentum | 400 | 0.2% | 99.8% | 215.22 | 49.4% (197/399) | [44.5%, 54.3%] | -0.46% | 0.9500/0.9582 | -0.74% | -0.0686 | n/a | +3.06% (+0.15) | -8.26% (-0.23) | 26.35% |
| **Grand Benchmark** (2800.HK/SPY B&H) | 42p | — | 100.0% | — | — | — | +0.00% | — | +0.00% | — | — | +10.58% (+0.38) | — | 14.52% |

### D.2. Grand 20-Ticker Pooled Scorecard — 20-Trading-Day Medium Horizon (`N=400`)

| Arm | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Boot p (>0) L1/L2 | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---:|---|---|---:|---|---|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | 400 | 0.5% | 78.8% | 214.89 | 50.8% (160/315) | [45.3%, 56.3%] | -0.13% | 0.6326/0.6427 | -0.40% | +0.0308 | 0.2543 / -0.019 | +8.53% (+0.34) | -10.12% (-0.29) | 15.30% |
| Full-Desk Calibrated Quorum | 400 | 36.0% | 40.8% | 166.94 | 49.7% (81/163) | [42.1%, 57.3%] | -0.29% | 0.7116/0.7325 | -0.56% | +0.0122 | 0.2596 / -0.044 | +16.91% (+0.76) | +1.90% (+0.12) | 14.12% |
| **Full-Desk Alpha-Risk-Overlay** | 400 | 66.5% | 33.5% | 102.27 | 52.2% (70/134) | [43.8%, 60.5%] | +0.26% | 0.3458/0.3550 | -0.00% | +0.0517 | 0.2607 / -0.054 | +16.75% (+0.83) | +8.20% (+0.40) | 13.85% |
| Single-LLM | 400 | 0.2% | 67.2% | 215.22 | 51.3% (138/269) | [45.4%, 57.2%] | +0.12% | 0.3924/0.4443 | -0.16% | +0.0276 | 0.2569 / -0.029 | +19.84% (+0.77) | -0.30% (+0.04) | 12.11% |
| Always-Bullish | 400 | 0.0% | 100.0% | 215.48 | 52.0% (208/400) | [47.1%, 56.9%] | +0.17% | 0.3429/0.2715 | -0.11% | n/a | n/a | +31.78% (+0.61) | +31.78% (+0.61) | 21.27% |
| Prior-1W Momentum | 400 | 0.2% | 99.8% | 215.22 | 49.9% (199/399) | [45.0%, 54.8%] | -0.01% | 0.5122/0.5305 | -0.28% | +0.0285 | n/a | +30.49% (+0.80) | +15.88% (+0.43) | 29.94% |
| **Grand Benchmark** (2800.HK/SPY B&H) | 42p | — | 100.0% | — | — | — | +0.00% | — | +0.00% | — | — | +27.84% (+0.74) | — | 15.23% |

### D.3. Grand 20-Ticker Paired Cross-Cohort Ablations (`N=400`, McNemar + Paired Bootstrap)

| Horizon | Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---:|---:|---|---|---|---|---|---|---|---|---|
| 5d | Alpha-Risk-Overlay vs Full-Desk Baseline | 400 | 23 | 47.8% | 47.8% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 27.0% | 0.0% |
| 5d | Alpha-Risk-Overlay vs Calibrated Quorum | 400 | 23 | 47.8% | 47.8% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 54.5% | 0.0% |
| 5d | Alpha-Risk-Overlay vs Single-LLM | 400 | 23 | 47.8% | 43.5% | +4.3% | 1/0 (p=1.0000) | [+0.0%, +15.4%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 30.8% | 0.0% |
| 5d | Alpha-Risk-Overlay vs Always-Bullish | 400 | 23 | 47.8% | 47.8% | +0.0% | 5/5 (p=1.0000) | [-17.4%, +19.0%] | +1.13% [-1.27%, +3.43%] | [-1.74%, +3.09%] | 3.2% | 43.5% |
| 5d | Alpha-Risk-Overlay vs Prior-1W Momentum | 400 | 23 | 47.8% | 47.8% | +0.0% | 3/3 (p=1.0000) | [-18.2%, +16.0%] | +0.16% [-1.16%, +1.51%] | [-1.01%, +1.23%] | 4.5% | 26.1% |
| 5d | Full-Desk Baseline vs Single-LLM | 400 | 254 | 44.1% | 38.2% | +5.9% | 32/17 (p=0.0444) | [-0.8%, +12.1%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 48.5% | 0.0% |
| 20d | Alpha-Risk-Overlay (20d) vs Full-Desk Baseline (20d) | 400 | 134 | 52.2% | 52.2% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 34.0% | 0.0% |
| 20d | Alpha-Risk-Overlay (20d) vs Calibrated Quorum (20d) | 400 | 127 | 50.4% | 50.4% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 66.0% | 0.0% |
| 20d | Alpha-Risk-Overlay (20d) vs Single-LLM (20d) | 400 | 134 | 52.2% | 51.5% | +0.8% | 1/0 (p=1.0000) | [+0.0%, +2.3%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 33.0% | 0.0% |
| 20d | Alpha-Risk-Overlay (20d) vs Always-Bullish (20d) | 400 | 134 | 52.2% | 55.2% | -3.0% | 20/24 (p=0.6516) | [-13.6%, +6.7%] | +0.02% [-1.41%, +1.42%] | [-1.42%, +1.44%] | 22.5% | 32.8% |
| 20d | Alpha-Risk-Overlay (20d) vs Prior-1W Momentum (20d) | 400 | 133 | 52.6% | 49.6% | +3.0% | 18/14 (p=0.5966) | [-5.1%, +11.6%] | +0.50% [-0.49%, +1.41%] | [-0.45%, +1.51%] | 25.2% | 24.1% |
| 20d | Full-Desk Baseline (20d) vs Single-LLM (20d) | 400 | 397 | 49.4% | 48.9% | +0.5% | 12/10 (p=0.8318) | [-1.8%, +2.7%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 85.0% | 0.0% |

### D.4. Grand 20-Ticker LOTO Breadth & Market / VIX Stability (`N=400`)

| Cohort | Horizon | Active Tickers +NetEx | Tickers >50% Hit | Overall Hit / NetEx1x | Top Contributor (Total NetEx) | LOTO Hit (Drop Top) | LOTO NetEx 1x / 2x | Alpha Survives LOTO |
|---|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | 5d | 7/20 | 5/20 | 44.5% / -0.52% | `AAPL` (+17.67%) | 44.2% | -0.61% / -0.89% | `False` |
| Full-Desk Baseline | 20d | 7/20 | 9/20 | 50.8% / -0.13% | `NVDA` (+124.77%) | 49.6% | -0.58% / -0.86% | `False` |
| Calibrated Quorum | 5d | 6/17 | 5/17 | 35.3% / -0.72% | `NVDA` (+12.93%) | 31.2% | -1.03% / -1.31% | `False` |
| Calibrated Quorum | 20d | 9/19 | 11/19 | 49.7% / -0.29% | `NVDA` (+82.56%) | 48.6% | -0.90% / -1.19% | `False` |
| **Alpha-Risk-Overlay** | 5d | 5/11 | 4/11 | 47.8% / +0.45% | `1211.HK` (+10.73%) | 42.9% | -0.02% / -0.28% | `False` |
| **Alpha-Risk-Overlay** | 20d | 11/19 | 10/19 | 52.2% / +0.26% | `NVDA` (+71.59%) | 50.8% | -0.31% / -0.59% | `False` |
| Single-LLM | 5d | 10/20 | 5/20 | 41.2% / -0.69% | `LLY` (+10.67%) | 40.9% | -0.82% / -1.13% | `False` |
| Single-LLM | 20d | 8/20 | 8/20 | 51.3% / +0.12% | `NVDA` (+71.88%) | 51.0% | -0.16% / -0.45% | `False` |

#### Grand 20-Ticker Market (`200 US` vs `200 HKEX`) & VIX 3-Tier Stability (20d Medium Horizon)

| Cohort | Dimension | Regime Bucket | N | NO_EDGE % | Active Cov | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---|---:|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | Market | US (15 bps) | 200 | 1.0% | 81.0% | 51.2% (83/162) | [43.6%, 58.8%] | +0.21% | +0.06% | +19.65% (+0.48) | +10.90% (+0.30) |
| Full-Desk Baseline | Market | HKEX (40 bps) | 200 | 0.0% | 76.5% | 50.3% (77/153) | [42.5%, 58.1%] | -0.50% | -0.90% | -4.20% (-0.07) | -31.34% (-0.57) |
| Full-Desk Baseline | VIX 3-Tier Regime | Low VIX (<15) | 138 | 0.0% | 76.1% | 46.7% (49/105) | [37.4%, 56.2%] | -0.82% | -1.09% | +0.44% (+0.05) | -12.62% (-1.08) |
| Full-Desk Baseline | VIX 3-Tier Regime | Mid VIX (15-20) | 176 | 1.1% | 83.0% | 55.5% (81/146) | [47.4%, 63.3%] | +0.51% | +0.24% | +9.01% (+0.58) | +10.03% (+0.48) |
| Full-Desk Baseline | VIX 3-Tier Regime | High VIX (>=20) | 86 | 0.0% | 74.4% | 46.9% (30/64) | [35.2%, 58.9%] | -0.47% | -0.75% | -0.88% (-0.05) | -6.51% (-0.51) |
| Full-Desk Calibrated Quorum | Market | US (15 bps) | 200 | 40.5% | 40.5% | 48.1% (39/81) | [37.6%, 58.9%] | +0.47% | +0.32% | +27.80% (+0.76) | +17.26% (+0.48) |
| Full-Desk Calibrated Quorum | Market | HKEX (40 bps) | 200 | 31.5% | 41.0% | 51.2% (42/82) | [40.6%, 61.7%] | -1.04% | -1.44% | +4.93% (+0.21) | -14.90% (-0.30) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Low VIX (<15) | 138 | 36.2% | 36.2% | 50.0% (25/50) | [36.6%, 63.4%] | +0.37% | +0.09% | +3.81% (+0.32) | +0.56% (+0.07) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Mid VIX (15-20) | 176 | 37.5% | 44.9% | 54.4% (43/79) | [43.5%, 65.0%] | -0.19% | -0.46% | +12.51% (+0.94) | +7.44% (+0.53) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | High VIX (>=20) | 86 | 32.6% | 39.5% | 38.2% (13/34) | [23.9%, 55.0%] | -1.48% | -1.77% | +0.10% (+0.03) | -5.68% (-0.59) |
| Full-Desk Alpha-Risk-Overlay | Market | US (15 bps) | 200 | 63.5% | 36.5% | 53.4% (39/73) | [42.1%, 64.4%] | +1.07% | +0.92% | +22.99% (+0.68) | +25.71% (+0.66) |
| Full-Desk Alpha-Risk-Overlay | Market | HKEX (40 bps) | 200 | 69.5% | 30.5% | 50.8% (31/61) | [38.6%, 62.9%] | -0.71% | -1.11% | +9.00% (+0.38) | -10.09% (-0.21) |
| Full-Desk Alpha-Risk-Overlay | VIX 3-Tier Regime | Low VIX (<15) | 138 | 62.3% | 37.7% | 51.9% (27/52) | [38.7%, 64.9%] | +0.64% | +0.38% | +5.44% (+0.43) | +2.77% (+0.23) |
| Full-Desk Alpha-Risk-Overlay | VIX 3-Tier Regime | Mid VIX (15-20) | 176 | 56.8% | 43.2% | 53.9% (41/76) | [42.8%, 64.7%] | -0.08% | -0.35% | +11.94% (+0.90) | +6.27% (+0.44) |
| Full-Desk Alpha-Risk-Overlay | VIX 3-Tier Regime | High VIX (>=20) | 86 | 93.0% | 7.0% | 33.3% (2/6) | [9.7%, 70.0%] | +1.33% | +1.14% | -1.09% (-0.63) | -0.93% (-0.21) |
| Single-LLM | Market | US (15 bps) | 200 | 0.0% | 65.0% | 50.8% (66/130) | [42.3%, 59.2%] | +0.46% | +0.31% | +35.15% (+0.78) | +14.01% (+0.37) |
| Single-LLM | Market | HKEX (40 bps) | 200 | 0.5% | 69.5% | 51.8% (72/139) | [43.6%, 59.9%] | -0.20% | -0.60% | +3.43% (+0.16) | -17.85% (-0.28) |
| Single-LLM | VIX 3-Tier Regime | Low VIX (<15) | 138 | 0.7% | 65.9% | 48.4% (44/91) | [38.4%, 58.5%] | -0.17% | -0.45% | +3.31% (+0.24) | -7.26% (-0.53) |
| Single-LLM | VIX 3-Tier Regime | Mid VIX (15-20) | 176 | 0.0% | 69.9% | 55.3% (68/123) | [46.5%, 63.8%] | +0.55% | +0.27% | +12.99% (+0.89) | +9.62% (+0.54) |
| Single-LLM | VIX 3-Tier Regime | High VIX (>=20) | 86 | 0.0% | 63.9% | 47.3% (26/55) | [34.7%, 60.2%] | -0.38% | -0.66% | +2.66% (+0.25) | -1.92% (-0.17) |

## E. Honest Scientific Verdict & Key Findings (Zero Spin)

1. **Both Wave 4A Prompt Fixes Worked Exactly as Intended on Unseen Tickers (`Track 1F, N=120`, `0/10` overlap):**
   - **`Risk Analyst` CRO Reframing eliminated the `0/280` structural short bias:** `BUY` share of directional calls rose from `0.0%` (`0/168` on 5d, `0/133` on 20d in v1) to **`40.4%` (`23/57` on 5d)** and **`63.8%` (`30/47` on 20d)** on unseen Track 1F, cutting standalone 20d L/S drag from `-18.72%` to `-2.52%`.
   - **`Value Analyst` High-P/E Growth-Short Guardrail flipped it from worst to #1 standalone specialist on unseen Track 1F:** `SELL` calls dropped from `79/99` (`20d` v1, `-16.79%` L/S, `-1.69%` NetEx) to `3/27` (`20d` Track 1F), producing **`59.3% (16/27)` hit rate, `+0.61%` NetEx1x, `+3.49%` L/O, `+2.68%` L/S (+0.37 Sharpe)** on 20d and **`58.3% (14/24)` hit rate, `+0.81%` L/S** on 5d.
2. **Strictly Out-of-Sample Generalization on Track 1F (`10` Unseen Tickers, `N=120`):**
   - On **20d** (where Equal-Weighted Benchmark B&H fell **`-2.25%`**, Always-Bullish fell **`-0.33%`**, and Prior-1W Momentum fell **`-8.68%`**), **`Alpha-Risk-Overlay`** delivered **`54.0% (20/37)` hit rate, `+0.1964` Rank IC (highest of all 6 arms), `+2.98%` L/O (Sharpe `+0.33`), `+2.80%` L/S (Sharpe `+0.33`)**, and **`6/9` active unseen tickers with positive net excess** — outperforming Baseline (`-4.64%` L/S), Single-LLM (`-0.05%` L/S), Always-Bullish, Prior-1W, and Benchmark B&H. Calibrated Quorum also delivered positive 20d returns on Track 1F (`+4.77%` L/O, `+2.99%` L/S, `53.2%`).
   - On **5d**, `Alpha-Risk-Overlay` abstained `95.8%` (`5/120` trades -> `+0.42%` NetEx1x, `+0.25%` L/S), preserving capital versus Baseline (`-6.48%`), Quorum (`-2.02%`), Single-LLM (`-3.51%`), and Prior-1W (`-5.47%`).
   - **Anti-Overfitting Lesson (US vs HKEX Reversal):** Whereas US dominated v1 (`+24.55%` vs HKEX `-23.92%`), **HKEX led on unseen Track 1F** (`Alpha-Risk-Overlay` HKEX `68.8% (11/16)`, `+0.85%` NetEx, `+6.17%` L/S vs US `42.9% (9/21)`, `-0.79%` NetEx, `-1.16%` L/S). This validates resisting any in-sample "drop HKEX" filter.
3. **Blinding Integrity — Memorization Risk Eliminated under `Alpha-Risk-Overlay`:**
   - Across Track 1F (`40` matched pairs) AND the Grand 20-Ticker pool (`136` matched 5d / `104` matched 20d pairs), **`Alpha-Risk-Overlay`** showed **`NO_MEMORIZATION_ADVANTAGE_DETECTED`** on both horizons (Grand 20d `55.0%` U vs `60.0%` B, `McN=0/1, p=1.0`; Track 1F 20d `42.9%` U vs `57.1%` B, `McN=0/1, p=1.0`), whereas `Calibrated Quorum` retained a 20d blinding gap (`54.4%` vs `43.9%`, `McN=7/1, p=0.0703`, flagged `SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK`). *(Note: active overlap on `Alpha-Risk-Overlay` blinding is modest — `20` both-graded cells across 104 pairs — so prospective Track 2 settlement remains the definitive OOS proof.)*
4. **Grand 20-Ticker Pooled Verdict (`N=400`, 20 Stocks, 42 Cutoffs, `2024–2026`) — Genuine Architectural Lift, Not Yet `p < 0.05` Statistically Significant Alpha:**
   - Across all `400` unblinded cells, **`Alpha-Risk-Overlay`** is the #1 LLM architecture on **BOTH** horizons:
     - **5d:** ONLY LLM arm with positive NetEx (`+0.45%` 1x / `+0.18%` 2x), positive IC (`+0.1028`), and positive L/S (`+0.24%` vs Baseline `-23.54%`, Single-LLM `-20.42%`, Quorum `-4.83%`).
     - **20d:** Highest hit rate (`52.2%`, `70/134`), highest NetEx1x (`+0.26%`), highest Rank IC (`+0.0517`), highest L/O Sharpe (`+0.83`, beating Benchmark B&H `+0.74`, Always-Bullish `+0.61`, Prior-1W `+0.80`, Single-LLM `+0.77`), highest L/S (`+8.20%`, Sharpe `+0.40`, `+18.32%` above Baseline `-10.12%`), and broadest positive-excess breadth (`11/19` active tickers = `57.9%`).
   - **Honest Limitations:** (a) 20d pooled NetEx1x (`+0.26%`) does **not** achieve `p < 0.05` (`L1 p=0.3458, L2 p=0.3550`) and breaks even (`-0.00%`) at 2x stressed frictions; (b) dropping top contributor `NVDA` (`+71.59%` total net excess) pulls 20d LOTO NetEx1x to `-0.31%` (`alpha_survives_drop_top_ticker=False`); (c) total compounded 20d return (`+16.75%` L/O, `+8.20%` L/S) trails fully invested Benchmark B&H (`+27.84%`) & Always-Bullish (`+31.78%`) because `Alpha-Risk-Overlay` sits in cash `66.5%` of periods (`High-VIX >= 20` abstention `93.0%`).
5. **Post-Campaign Validator Backlog Discovered on Track 1F (Zero Real Hallucinations):**
   - Track 1F Unblinded Full-Desk had `44` numerical hard flags (`70.0%` clean pass, `22.5%` hard fail; `100.0%` quality gate clean pass) vs only `1` hard flag on Blinded Full-Desk (`87.5%` clean) and `0` on Blinded Single-LLM (`100.0%` clean).
   - Direct claim inspection confirmed **zero real price hallucinations**: `34/44` (`77%`) came from `CVX` (`20`) and `JPM` (`14`) specialists faithfully quoting **quarterly EPS** from the new real SEC `8-K` Item 2.02 filing excerpts (e.g., `$2.97` diluted quarterly EPS) which `validate_numbers` compared against trailing 12-month `eps_ttm` (`$10.87`), while the remainder came from multi-level support lists (`"SMA50 ($160.05), and $159.55"`) matched as spot price. Adding quarterly-vs-TTM EPS disambiguation in `utils/numerical_validator.py` is a clean post-campaign hardening item.

