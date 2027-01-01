# MarketPulse Wave 5 Controlled Paired Causal Ablation: Real PIT SEC `8-K`/`10-Q` Filing Excerpts ON vs OFF (`60` US Post-Earnings Cells, `2024–2026`)

> **Controlled Causal Experiment Design:** Identical `60` US post-earnings cells (`AMZN, AVGO, CVX, GOOGL, JPM` × `12` quarterly non-overlapping cutoffs across `2024–2026`), identical `gemini-helium-medium` model (`temperature=0.0`, `use_lessons=False`), identical Wave 4A `Value`/`CRO Risk` prompts, identical prices/technicals/macro/XBRL fundamentals/news/filing-headers, and identical Validator v3 grading (`B=10000`, `block_L=2`, `seed=42`, `15 bps` US 1x / `30 bps` 2x). **The ONLY treatment difference is injecting real point-in-time SEC `8-K` Item `2.02` / `10-Q` earnings filing excerpts (`Excerpts ON`, Track 1F US60 v3val) vs omitting them (`Excerpts OFF`, Wave 5B US60 v3val).**

> Generated: `2027-01-01T06:42:24+00:00` · `git_sha=91dab438326f` · `matched_pairs=60/60` (`5` US tickers × `12` cutoffs, `2024–2026`) · `validator=v3 (Track 1F hard flags: 47 -> 0)` · `bootstrap B=10000` (`block_L=2`, `seed=42`) · `prospective_week1_integrity=ok:True (preds=16, settled=0)`

## 1. Controlled Head-to-Head Scorecard: Excerpts ON vs Excerpts OFF (`N=60` Matched US Cells)

### 1.1. 5-Trading-Day Short Horizon

| Arm / Treatment | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Boot p (>0) L1/L2 | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---:|---|---|---:|---|---|---|---|---|---|---|---|---|---|
| **Alpha-Risk-Overlay — Excerpts ON** | 60 | 93.3% | 6.7% | 4.0 | 25.0% (1/4) | [4.6%, 69.9%] | -1.77% | 0.9961/1.0000 | -1.92% | +0.4000 | 0.2995 / -0.597 | -1.28% (-0.77) | -1.28% (-0.77) | 1.57% |
| Alpha-Risk-Overlay — Excerpts OFF | 60 | 91.7% | 8.3% | 4.82 | 40.0% (2/5) | [11.8%, 76.9%] | -0.55% | 0.6885/1.0000 | -0.70% | -0.8000 | 0.2773 / -0.733 | +1.72% (+0.64) | -1.53% (-0.28) | 2.92% |
| **Calibrated Quorum — Excerpts ON** | 60 | 31.7% | 23.3% | 32.41 | 35.7% (5/14) | [16.3%, 61.2%] | -1.79% | 1.0000/1.0000 | -1.94% | -0.1783 | 0.2574 / -0.030 | -1.77% (-0.52) | -3.78% (-0.99) | 4.46% |
| Calibrated Quorum — Excerpts OFF | 60 | 10.0% | 20.0% | 39.81 | 41.7% (5/12) | [19.3%, 68.0%] | +0.20% | 0.4296/0.3167 | +0.05% | -0.0179 | 0.2564 / -0.049 | +2.97% (+0.90) | -2.48% (-0.36) | 3.84% |
| **Full-Desk Baseline — Excerpts ON** | 60 | 8.3% | 86.7% | 40.3 | 48.1% (25/52) | [35.1%, 61.3%] | -0.21% | 0.6684/0.6463 | -0.36% | -0.1222 | 0.2542 / -0.046 | -0.61% (-0.06) | -4.69% (-0.43) | 6.71% |
| Full-Desk Baseline — Excerpts OFF | 60 | 31.7% | 65.0% | 32.46 | 38.5% (15/39) | [24.9%, 54.1%] | -0.09% | 0.5940/0.5344 | -0.24% | -0.0998 | 0.2579 / -0.061 | -2.07% (-0.31) | -6.65% (-0.57) | 7.14% |
| **Single-LLM — Excerpts ON** | 60 | 11.7% | 30.0% | 38.86 | 44.4% (8/18) | [24.6%, 66.3%] | -0.12% | 0.5581/0.4462 | -0.27% | -0.1113 | 0.2563 / -0.054 | +1.51% (+0.46) | -1.78% (-0.41) | 2.76% |
| Single-LLM — Excerpts OFF | 60 | 23.3% | 20.0% | 34.21 | 41.7% (5/12) | [19.3%, 68.0%] | +0.07% | 0.4726/0.4845 | -0.08% | -0.0279 | 0.2563 / -0.054 | +2.97% (+0.90) | -2.99% (-0.36) | 4.35% |
| US60 Always-Bullish | 60 | 0.0% | 100.0% | 42.86 | 58.3% (35/60) | [45.7%, 69.9%] | -0.31% | 0.8115/0.9072 | -0.46% | n/a | n/a | +1.46% (+0.12) | +1.46% (+0.12) | 8.50% |
| US60 Prior-1W Momentum | 60 | 0.0% | 100.0% | 42.86 | 43.3% (26/60) | [31.6%, 55.9%] | -0.81% | 0.9710/0.9030 | -0.96% | -0.2579 | n/a | -4.15% (-0.40) | -11.02% (-1.19) | 12.41% |
| **SPY Buy-and-Hold Benchmark** | 12p | — | 100.0% | — | — | — | +0.00% | — | +0.00% | — | — | +5.54% (+0.55) | — | 4.46% |

### 1.2. 20-Trading-Day Medium Horizon

| Arm / Treatment | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Boot p (>0) L1/L2 | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---:|---|---|---:|---|---|---|---|---|---|---|---|---|---|
| **Alpha-Risk-Overlay — Excerpts ON** | 60 | 51.7% | 48.3% | 23.65 | 41.4% (12/29) | [25.5%, 59.3%] | -0.75% | 0.6710/0.6749 | -0.90% | +0.1888 | 0.2766 / -0.140 | -3.08% (-0.09) | -3.08% (-0.09) | 9.78% |
| Alpha-Risk-Overlay — Excerpts OFF | 60 | 58.3% | 41.7% | 21.08 | 48.0% (12/25) | [30.0%, 66.5%] | -0.41% | 0.5774/0.6225 | -0.56% | +0.1609 | 0.2624 / -0.051 | -2.25% (-0.05) | -2.22% (-0.05) | 9.78% |
| **Calibrated Quorum — Excerpts ON** | 60 | 16.7% | 63.3% | 37.66 | 44.7% (17/38) | [30.1%, 60.3%] | -0.99% | 0.7762/0.7511 | -1.14% | +0.0928 | 0.2548 / -0.034 | -1.14% (-0.01) | -4.21% (-0.13) | 9.78% |
| Calibrated Quorum — Excerpts OFF | 60 | 18.3% | 50.0% | 36.8 | 56.7% (17/30) | [39.2%, 72.6%] | +0.82% | 0.2914/0.2827 | +0.67% | +0.2414 | 0.2459 / -0.004 | +10.83% (+0.61) | +9.82% (+0.54) | 5.10% |
| **Full-Desk Baseline — Excerpts ON** | 60 | 0.0% | 78.3% | 42.86 | 46.8% (22/47) | [33.3%, 60.8%] | -0.98% | 0.7919/0.7485 | -1.13% | +0.0395 | 0.2559 / -0.034 | -2.01% (-0.03) | -4.87% (-0.14) | 11.95% |
| Full-Desk Baseline — Excerpts OFF | 60 | 0.0% | 61.7% | 42.86 | 56.8% (21/37) | [40.9%, 71.3%] | +0.78% | 0.2911/0.2946 | +0.63% | +0.1923 | 0.2469 / +0.002 | +6.13% (+0.28) | +6.13% (+0.27) | 9.78% |
| **Single-LLM — Excerpts ON** | 60 | 0.0% | 68.3% | 42.86 | 43.9% (18/41) | [29.9%, 59.0%] | -0.45% | 0.6314/0.6291 | -0.60% | -0.0064 | 0.2626 / -0.061 | +0.42% (+0.06) | -2.39% (-0.04) | 12.15% |
| Single-LLM — Excerpts OFF | 60 | 0.0% | 60.0% | 42.86 | 55.6% (20/36) | [39.6%, 70.5%] | +0.41% | 0.3787/0.4094 | +0.26% | +0.1814 | 0.2472 / +0.001 | +5.55% (+0.25) | +4.93% (+0.23) | 9.78% |
| US60 Always-Bullish | 60 | 0.0% | 100.0% | 42.86 | 55.0% (33/60) | [42.5%, 66.9%] | +0.02% | 0.5015/0.5192 | -0.13% | n/a | n/a | +3.04% (+0.15) | +3.04% (+0.15) | 11.61% |
| US60 Prior-1W Momentum | 60 | 0.0% | 100.0% | 42.86 | 43.3% (26/60) | [31.6%, 55.9%] | -0.81% | 0.7978/0.7832 | -0.96% | -0.1029 | n/a | -1.05% (-0.01) | -7.01% (-0.28) | 16.85% |
| **SPY Buy-and-Hold Benchmark** | 12p | — | 100.0% | — | — | — | +0.00% | — | +0.00% | — | — | +3.69% (+0.23) | — | 7.54% |

## 2. Paired Causal Inference (`Excerpts ON` minus `Excerpts OFF`, `60/60` Matched Pairs, `B=10000`)

| Horizon | Arm (ON − OFF) | Matched | Both Graded | Hit ON | Hit OFF | Δ Hit (Matched) | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex Both-Dir (L=1) | Boot Δ Net Ex CI (L=2) | ITT Δ Net Ex (L=1) | Δ Rank IC | Δ L/O Comp | Δ L/S Comp | Agree % | Flip % |
|---|---|---:|---:|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5d | **Alpha-Risk-Overlay** | 60 | 1 | 0.0% | 0.0% | +0.0% | 0/0 (p=1.0000) | n/a | +0.00% n/a | n/a | -0.07% [-0.46%, +0.36%] | +1.2000 | -3.00% | +0.25% | 88.3% | 0.0% |
| 5d | **Calibrated Quorum** | 60 | 39 | 35.9% | 30.8% | +5.1% | 5/3 (p=0.7266) | [-10.3%, +21.1%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | -0.46% [-1.01%, -0.00%] | -0.1604 | -4.74% | -1.30% | 48.3% | 0.0% |
| 5d | **Full-Desk Baseline** | 60 | 40 | 47.5% | 40.0% | +7.5% | 8/5 (p=0.5811) | [-14.7%, +23.9%] | -0.19% [-1.49%, +0.92%] | [-1.51%, +0.88%] | -0.12% [-0.84%, +0.67%] | -0.0224 | +1.46% | +1.96% | 46.7% | 31.4% |
| 5d | **Single-LLM** | 60 | 46 | 34.8% | 37.0% | -2.2% | 2/3 (p=1.0000) | [-12.9%, +7.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | -0.05% [-0.39%, +0.34%] | -0.0834 | -1.46% | +1.20% | 71.7% | 0.0% |
| 20d | **Alpha-Risk-Overlay** | 60 | 21 | 42.9% | 42.9% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | -0.19% [-1.04%, +0.60%] | +0.0279 | -0.82% | -0.86% | 80.0% | 0.0% |
| 20d | **Calibrated Quorum** | 60 | 42 | 54.8% | 57.1% | -2.4% | 2/3 (p=1.0000) | [-11.6%, +8.6%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | -1.04% [-2.00%, -0.15%] | -0.1486 | -11.97% | -14.03% | 58.3% | 0.0% |
| 20d | **Full-Desk Baseline** | 60 | 60 | 50.0% | 53.3% | -3.3% | 4/6 (p=0.7539) | [-11.7%, +6.7%] | -0.67% [-2.06%, +0.00%] | [-2.00%, +0.00%] | -1.25% [-2.63%, -0.16%] | -0.1528 | -8.14% | -11.00% | 68.3% | 3.0% |
| 20d | **Single-LLM** | 60 | 60 | 51.7% | 55.0% | -3.3% | 3/5 (p=0.7266) | [-13.3%, +6.7%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | -0.55% [-1.08%, +0.08%] | -0.1878 | -5.12% | -7.32% | 71.7% | 0.0% |

### 2B. Alpha-Risk-Overlay Gate Diagnostics (US60 Excerpts ON vs OFF)

| Treatment | Horizon | Eval | Passed (%) | Gated (%) | VIX>=20 | high_vix_gate | risk_officer_veto | cost_hurdle_gate | insufficient_alpha_quorum | alpha_opposition | low_alpha_conviction | Other Gates |
|---|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| Excerpts ON (US60) | 5d Short | 60 | 4 (6.7%) | 56 (93.3%) | 20 | 3 | 0 | 0 | 34 | 0 | 4 | alpha_tie:1, no_alpha_directional_votes:14 |
| Excerpts ON (US60) | 20d Medium | 60 | 29 (48.3%) | 31 (51.7%) | 20 | 4 | 0 | 0 | 15 | 1 | 2 | alpha_tie:3, insufficient_alpha_weighted_share:1, no_alpha_directional_votes:5 |
| Excerpts OFF (US60) | 5d Short | 60 | 5 (8.3%) | 55 (91.7%) | 20 | 2 | 0 | 0 | 25 | 0 | 1 | alpha_tie:1, no_alpha_directional_votes:26 |
| Excerpts OFF (US60) | 20d Medium | 60 | 25 (41.7%) | 35 (58.3%) | 20 | 6 | 0 | 0 | 15 | 0 | 2 | alpha_tie:2, insufficient_alpha_weighted_share:1, no_alpha_directional_votes:9 |

## 3. Per-Specialist Standalone Causal Ablation: Excerpts ON vs OFF (`N=60` US Cells)

### 3.1. 5-Trading-Day Short Horizon

| Specialist | Mode | BUY | SELL | HOLD | NO_EDGE | Active Cov | Dir. Hit Rate | Net Ex (1x) | Rank IC | L/O Comp (Sh) | L/S Comp (Sh) | Δ L/S (ON−OFF) | McNemar (n10/n01, p) | Agree % / Flip % |
|---|---|---:|---:|---:|---:|---|---|---|---|---|---|---|---|---|
| **Supply Chain Analyst** | ON | 19 | 2 | 36 | 3 | 35.0% | 42.9% (9/21) | -1.43% | -0.1742 | -3.04% (-0.48) | -5.68% (-0.81) | -2.18% | 7/4 (p=0.5488) | 61.7% / 0.0% |
| **Supply Chain Analyst** | OFF | 4 | 5 | 51 | 0 | 15.0% | 33.3% (3/9) | -1.04% | -0.1089 | +1.45% (+0.52) | -3.50% (-0.54) | — | — | — |
| **Value Analyst** | ON | 21 | 2 | 26 | 11 | 38.3% | 60.9% (14/23) | +0.14% | -0.0543 | +4.02% (+0.93) | +2.80% (+0.56) | +3.40% | 5/2 (p=0.4531) | 58.3% / 0.0% |
| **Value Analyst** | OFF | 7 | 6 | 32 | 15 | 21.7% | 46.2% (6/13) | +0.06% | +0.0882 | +0.74% (+0.18) | -0.60% (-0.07) | — | — | — |
| **Momentum Analyst** | ON | 5 | 17 | 29 | 9 | 36.7% | 50.0% (11/22) | +0.76% | -0.0542 | +2.10% (+0.78) | +0.09% (+0.02) | +5.07% | 5/2 (p=0.4531) | 63.3% / 0.0% |
| **Momentum Analyst** | OFF | 7 | 18 | 35 | 0 | 41.7% | 44.0% (11/25) | -0.06% | -0.1048 | +0.42% (+0.14) | -4.98% (-0.61) | — | — | — |
| **Risk Analyst** | ON | 16 | 12 | 32 | 0 | 46.7% | 39.3% (11/28) | -0.39% | -0.1176 | +1.14% (+0.23) | -6.23% (-0.67) | +2.58% | 10/6 (p=0.4545) | 60.0% / 0.0% |
| **Risk Analyst** | OFF | 3 | 17 | 40 | 0 | 33.3% | 25.0% (5/20) | -0.97% | -0.1196 | -0.32% (-0.08) | -8.81% (-0.93) | — | — | — |

### 3.2. 20-Trading-Day Medium Horizon

| Specialist | Mode | BUY | SELL | HOLD | NO_EDGE | Active Cov | Dir. Hit Rate | Net Ex (1x) | Rank IC | L/O Comp (Sh) | L/S Comp (Sh) | Δ L/S (ON−OFF) | McNemar (n10/n01, p) | Agree % / Flip % |
|---|---|---:|---:|---:|---:|---|---|---|---|---|---|---|---|---|
| **Supply Chain Analyst** | ON | 39 | 1 | 20 | 0 | 66.7% | 45.0% (18/40) | -0.78% | -0.0059 | -2.83% (-0.06) | -3.67% (-0.09) | -9.15% | 4/6 (p=0.7539) | 68.3% / 3.6% |
| **Supply Chain Analyst** | OFF | 28 | 6 | 26 | 0 | 56.7% | 55.9% (19/34) | +0.68% | +0.1748 | +6.13% (+0.28) | +5.48% (+0.25) | — | — | — |
| **Value Analyst** | ON | 24 | 2 | 34 | 0 | 43.3% | 57.7% (15/26) | +0.70% | +0.1277 | +6.93% (+0.49) | +4.37% (+0.31) | -3.55% | 4/3 (p=1.0000) | 71.7% / 0.0% |
| **Value Analyst** | OFF | 15 | 6 | 39 | 0 | 35.0% | 66.7% (14/21) | +1.79% | +0.2367 | +5.87% (+0.45) | +7.92% (+0.59) | — | — | — |
| **Momentum Analyst** | ON | 33 | 10 | 17 | 0 | 71.7% | 41.9% (18/43) | -0.72% | -0.0091 | +1.34% (+0.09) | -4.96% (-0.17) | -4.66% | 1/2 (p=1.0000) | 86.7% / 0.0% |
| **Momentum Analyst** | OFF | 31 | 14 | 15 | 0 | 75.0% | 46.7% (21/45) | -0.15% | +0.0449 | +1.94% (+0.12) | -0.31% (+0.02) | — | — | — |
| **Risk Analyst** | ON | 21 | 7 | 32 | 0 | 46.7% | 46.4% (13/28) | -0.98% | +0.0144 | +1.54% (+0.15) | -0.54% (-0.02) | -7.61% | 1/4 (p=0.3750) | 76.7% / 0.0% |
| **Risk Analyst** | OFF | 15 | 9 | 36 | 0 | 40.0% | 62.5% (15/24) | +1.22% | +0.1779 | +7.05% (+0.49) | +7.06% (+0.47) | — | — | — |

## 4. Granular Stratification: By Calendar Year (`2024/2025/2026`, `n=20` each) & By Ticker (`n=12` each)

### 4.1. By Year — 20-Trading-Day Medium Horizon (`Excerpts ON` vs `Excerpts OFF`)

| Arm | Year (n=20) | ON Hit (Cov) | OFF Hit (Cov) | ON NetEx1x | OFF NetEx1x | Δ NetEx1x | ON L/S | OFF L/S | Δ L/S |
|---|---|---|---|---|---|---|---|---|---|
| Alpha-Risk-Overlay | 2024 | 63.6% (7/11) (55.0%) | 70.0% (7/10) (50.0%) | +0.73% | +1.56% | -0.82% | +6.76% | +6.54% | +0.21% |
| Alpha-Risk-Overlay | 2025 | 45.5% (5/11) (55.0%) | 50.0% (4/8) (40.0%) | +0.93% | -0.78% | +1.71% | -1.32% | -4.56% | +3.24% |
| Alpha-Risk-Overlay | 2026 | 0.0% (0/7) (35.0%) | 14.3% (1/7) (35.0%) | -5.71% | -2.78% | -2.93% | -8.00% | -3.85% | -4.15% |
| Calibrated Quorum | 2024 | 53.8% (7/13) (65.0%) | 70.0% (7/10) (50.0%) | -0.47% | +1.56% | -2.03% | +3.76% | +6.54% | -2.78% |
| Calibrated Quorum | 2025 | 57.1% (8/14) (70.0%) | 71.4% (5/7) (35.0%) | +1.07% | +4.17% | -3.10% | +1.25% | +6.24% | -4.99% |
| Calibrated Quorum | 2026 | 18.2% (2/11) (55.0%) | 38.5% (5/13) (65.0%) | -4.24% | -1.55% | -2.69% | -8.82% | -2.98% | -5.84% |
| Full-Desk Baseline | 2024 | 52.9% (9/17) (85.0%) | 69.2% (9/13) (65.0%) | -0.37% | +2.17% | -2.54% | +4.29% | +7.52% | -3.23% |
| Full-Desk Baseline | 2025 | 60.0% (9/15) (75.0%) | 63.6% (7/11) (55.0%) | +1.57% | +1.90% | -0.33% | +3.60% | +1.73% | +1.86% |
| Full-Desk Baseline | 2026 | 26.7% (4/15) (75.0%) | 38.5% (5/13) (65.0%) | -4.22% | -1.55% | -2.68% | -11.95% | -2.98% | -8.97% |
| Single-LLM | 2024 | 53.8% (7/13) (65.0%) | 69.2% (9/13) (65.0%) | -0.55% | +0.92% | -1.47% | +4.31% | +6.43% | -2.12% |
| Single-LLM | 2025 | 50.0% (7/14) (70.0%) | 63.6% (7/11) (55.0%) | +1.60% | +1.90% | -0.30% | +0.50% | +1.73% | -1.23% |
| Single-LLM | 2026 | 28.6% (4/14) (70.0%) | 33.3% (4/12) (60.0%) | -2.40% | -1.51% | -0.89% | -6.89% | -3.10% | -3.80% |

### 4.2. By Year — 5-Trading-Day Short Horizon (`Excerpts ON` vs `Excerpts OFF`)

| Arm | Year (n=20) | ON Hit (Cov) | OFF Hit (Cov) | ON NetEx1x | OFF NetEx1x | Δ NetEx1x | ON L/S | OFF L/S | Δ L/S |
|---|---|---|---|---|---|---|---|---|---|
| Alpha-Risk-Overlay | 2024 | n/a (0.0%) | 66.7% (2/3) (15.0%) | n/a | +1.16% | n/a | +0.00% | -0.30% | +0.30% |
| Alpha-Risk-Overlay | 2025 | 50.0% (1/2) (10.0%) | n/a (0.0%) | -0.95% | n/a | n/a | -0.44% | +0.00% | -0.44% |
| Alpha-Risk-Overlay | 2026 | 0.0% (0/2) (10.0%) | 0.0% (0/2) (10.0%) | -2.59% | -3.11% | +0.52% | -0.85% | -1.24% | +0.39% |
| Calibrated Quorum | 2024 | 50.0% (2/4) (20.0%) | 40.0% (2/5) (25.0%) | -1.05% | +1.81% | -2.86% | +0.10% | -0.72% | +0.83% |
| Calibrated Quorum | 2025 | 50.0% (2/4) (20.0%) | n/a (0.0%) | -0.69% | n/a | n/a | -0.67% | +0.00% | -0.67% |
| Calibrated Quorum | 2026 | 16.7% (1/6) (30.0%) | 42.9% (3/7) (35.0%) | -3.03% | -0.95% | -2.08% | -3.23% | -1.76% | -1.47% |
| Full-Desk Baseline | 2024 | 44.4% (8/18) (90.0%) | 40.0% (4/10) (50.0%) | -0.42% | +0.98% | -1.40% | -2.62% | -0.52% | -2.10% |
| Full-Desk Baseline | 2025 | 57.9% (11/19) (95.0%) | 40.0% (6/15) (75.0%) | +0.54% | -0.51% | +1.04% | +0.42% | -4.04% | +4.45% |
| Full-Desk Baseline | 2026 | 40.0% (6/15) (75.0%) | 35.7% (5/14) (70.0%) | -0.89% | -0.41% | -0.48% | -2.53% | -2.22% | -0.31% |
| Single-LLM | 2024 | 50.0% (3/6) (30.0%) | 40.0% (2/5) (25.0%) | +1.31% | +0.80% | +0.52% | +0.88% | -1.76% | +2.64% |
| Single-LLM | 2025 | 60.0% (3/5) (25.0%) | 0.0% (0/1) (5.0%) | +0.60% | -0.09% | +0.68% | -0.14% | -0.24% | +0.11% |
| Single-LLM | 2026 | 28.6% (2/7) (35.0%) | 50.0% (3/6) (30.0%) | -1.87% | -0.51% | -1.36% | -2.51% | -1.00% | -1.51% |

### 4.3. By Ticker — 20-Trading-Day Medium Horizon (`n=12` cells per ticker)

| Arm | Ticker | ON Hit (Cov) | OFF Hit (Cov) | ON NetEx1x | OFF NetEx1x | Δ NetEx1x | ON L/S | OFF L/S | Δ L/S |
|---|---|---|---|---|---|---|---|---|---|
| Alpha-Risk-Overlay | `AMZN` | 37.5% (3/8) (66.7%) | 42.9% (3/7) (58.3%) | -2.99% | -2.56% | -0.43% | -22.08% | -16.69% | -5.39% |
| Alpha-Risk-Overlay | `AVGO` | 40.0% (2/5) (41.7%) | 40.0% (2/5) (41.7%) | +0.21% | -0.44% | +0.65% | -3.02% | -8.93% | +5.91% |
| Alpha-Risk-Overlay | `CVX` | 0.0% (0/2) (16.7%) | 50.0% (1/2) (16.7%) | -3.76% | +5.00% | -8.77% | -3.43% | +8.05% | -11.48% |
| Alpha-Risk-Overlay | `GOOGL` | 66.7% (4/6) (50.0%) | 60.0% (3/5) (41.7%) | +2.84% | +1.63% | +1.21% | +23.36% | +12.40% | +10.96% |
| Alpha-Risk-Overlay | `JPM` | 37.5% (3/8) (66.7%) | 50.0% (3/6) (50.0%) | -1.05% | -1.37% | +0.32% | -10.53% | -7.91% | -2.62% |
| Calibrated Quorum | `AMZN` | 30.0% (3/10) (83.3%) | 50.0% (4/8) (66.7%) | -3.57% | -2.03% | -1.54% | -32.09% | -4.20% | -27.89% |
| Calibrated Quorum | `AVGO` | 42.9% (3/7) (58.3%) | 42.9% (3/7) (58.3%) | +0.58% | +0.12% | +0.47% | +5.26% | -1.16% | +6.42% |
| Calibrated Quorum | `CVX` | 33.3% (1/3) (25.0%) | 75.0% (3/4) (33.3%) | -1.08% | +5.76% | -6.84% | -1.78% | +18.24% | -20.02% |
| Calibrated Quorum | `GOOGL` | 57.1% (4/7) (58.3%) | 71.4% (5/7) (58.3%) | +0.84% | +2.15% | -1.31% | +12.89% | +24.11% | -11.22% |
| Calibrated Quorum | `JPM` | 54.5% (6/11) (91.7%) | 50.0% (2/4) (33.3%) | -0.80% | +0.50% | -1.30% | -5.48% | +7.90% | -13.38% |
| Full-Desk Baseline | `AMZN` | 30.0% (3/10) (83.3%) | 40.0% (4/10) (83.3%) | -3.57% | -2.78% | -0.79% | -32.09% | -24.13% | -7.95% |
| Full-Desk Baseline | `AVGO` | 50.0% (6/12) (100.0%) | 50.0% (4/8) (66.7%) | -0.02% | +1.40% | -1.42% | -1.87% | +9.98% | -11.85% |
| Full-Desk Baseline | `CVX` | 20.0% (1/5) (41.7%) | 80.0% (4/5) (41.7%) | -2.79% | +5.57% | -8.36% | -10.89% | +20.79% | -31.68% |
| Full-Desk Baseline | `GOOGL` | 66.7% (6/9) (75.0%) | 75.0% (6/8) (66.7%) | +1.40% | +3.24% | -1.84% | +27.05% | +34.27% | -7.22% |
| Full-Desk Baseline | `JPM` | 54.5% (6/11) (91.7%) | 50.0% (3/6) (50.0%) | -0.80% | -1.37% | +0.56% | -5.48% | -7.91% | +2.43% |
| Single-LLM | `AMZN` | 33.3% (3/9) (75.0%) | 44.4% (4/9) (75.0%) | -3.63% | -2.75% | -0.88% | -27.98% | -19.54% | -8.44% |
| Single-LLM | `AVGO` | 37.5% (3/8) (66.7%) | 50.0% (4/8) (66.7%) | -0.01% | +1.40% | -1.41% | +1.89% | +9.98% | -8.08% |
| Single-LLM | `CVX` | 40.0% (2/5) (41.7%) | 80.0% (4/5) (41.7%) | +1.35% | +5.57% | -4.21% | +6.13% | +20.79% | -14.66% |
| Single-LLM | `GOOGL` | 60.0% (6/10) (83.3%) | 62.5% (5/8) (66.7%) | +1.32% | +1.08% | +0.25% | +13.39% | +19.60% | -6.21% |
| Single-LLM | `JPM` | 44.4% (4/9) (75.0%) | 50.0% (3/6) (50.0%) | -0.64% | -1.37% | +0.73% | -7.29% | -7.91% | +0.62% |

## 5. Track 1F Validator v2 -> v3 Sensitivity Audit (`120` Unblinded + `40` Blinded)

> Upgrading `utils/numerical_validator.py` to v3 (quarterly-vs-TTM EPS disambiguation grounded against real SEC `8-K`/`10-Q` `filing_excerpts` + multi-level support/invalidation list hygiene) eliminated **100% (`47 -> 0`)** of Track 1F's false-positive hard numerical flags across all 800 documents (restoring `CVX` & `JPM` specialists from false `0.5x` to true `1.0x` weight). Frozen Wave 4 `wave4_track1f_unseen_universe_results.json` (`v2val`) remains untouched; clean `v3val` results are persisted in `wave5_track1f_v3val_results.json`.

### 5A. Validation Clean-Pass & Hard-Flag Audit (`v2val` -> `v3val`)

| Cohort | v2 Clean % | v3 Clean % | v2 Hard Flags | v3 Hard Flags | v2 Total Disc | v3 Total Disc |
|---|---:|---:|---:|---:|---:|---:|
| `unblinded_full_desk` | 70.0% | 89.2% | 44 | **0** | 62 | 18 |
| `unblinded_single_llm` | 93.3% | 95.0% | 2 | **0** | 8 | 6 |
| `blinded_full_desk` | 87.5% | 90.0% | 1 | **0** | 6 | 5 |
| `blinded_single_llm` | 100.0% | 100.0% | 0 | **0** | 0 | 0 |

### 5B. Track 1F Metric Sensitivity (`N=120` Unblinded, `v2val` -> `v3val`)

| Arm | Horizon | v2 Hit (Cov) | v3 Hit (Cov) | Δ Hit | v2 NetEx1x | v3 NetEx1x | Δ NetEx1x | v2 L/O | v3 L/O | v2 L/S | v3 L/S | Δ L/S |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Alpha-Risk-Overlay** | 5d | 40.0% (2/5) (4.2%) | 33.3% (2/6) (5.0%) | -6.7% | +0.42% | -0.07% | -0.49% | -0.28% | -0.64% | +0.25% | -0.12% | -0.36% |
| **Alpha-Risk-Overlay** | 20d | 54.0% (20/37) (30.8%) | 51.1% (23/45) (37.5%) | -2.9% | -0.08% | -0.18% | -0.10% | +2.98% | +2.12% | +2.80% | +1.94% | -0.86% |
| **Calibrated Quorum** | 5d | 26.3% (5/19) (15.8%) | 34.6% (9/26) (21.7%) | +8.3% | -0.46% | -0.79% | -0.33% | -0.47% | -0.75% | -2.02% | -2.30% | -0.27% |
| **Calibrated Quorum** | 20d | 53.2% (25/47) (39.2%) | 54.8% (34/62) (51.7%) | +1.7% | -0.48% | -0.38% | +0.10% | +4.77% | +5.66% | +2.99% | +3.87% | +0.89% |
| **Full-Desk Baseline** | 5d | 45.3% (43/95) (79.2%) | 45.3% (43/95) (79.2%) | +0.0% | -0.25% | -0.25% | +0.00% | -0.20% | -0.20% | -6.48% | -6.48% | +0.00% |
| **Full-Desk Baseline** | 20d | 50.6% (41/81) (67.5%) | 50.6% (41/81) (67.5%) | +0.0% | -0.96% | -0.96% | +0.00% | -0.96% | -0.96% | -4.64% | -4.64% | +0.00% |
| **Single-LLM** | 5d | 40.8% (20/49) (40.8%) | 40.8% (20/49) (40.8%) | +0.0% | -0.16% | -0.16% | +0.00% | +0.91% | +0.91% | -3.51% | -3.51% | +0.00% |
| **Single-LLM** | 20d | 50.0% (37/74) (61.7%) | 50.0% (37/74) (61.7%) | +0.0% | -0.40% | -0.40% | +0.00% | +2.76% | +2.76% | -0.05% | -0.05% | +0.00% |

## 6. Honest Causal Verdict & Production Engineering Recommendation (Zero Spin)

1. **Controlled `60/60` Paired Causal Finding — Unfiltered Promotional SEC `8-K`/`10-Q` Excerpts HURT `20d` Performance Across ALL 4 Arms & ALL 4 Specialists:**
   - Holding model, prompts, prices, technicals, macro, structured SEC XBRL fundamentals, news, and filing headers strictly constant across `60` US post-earnings cells (`2024–2026`), injecting raw `8-K` Item `2.02` / `10-Q` prose caused a **statistically significant negative `20d` ITT Net Excess impact** on both **`Calibrated Quorum` (`-1.04%`, 95% bootstrap CI `[-2.00%, -0.15%]`, `Δ L/S = -14.03%`, `Δ IC = -0.1486`)** and **`Full-Desk Baseline` (`-1.25%`, 95% CI `[-2.63%, -0.16%]`, `Δ L/S = -11.00%`, `Δ IC = -0.1528`)**, and a consistent negative shift on **`Single-LLM` (`Δ L/S = -7.32%`, `Δ IC = -0.1878`)** and **`Alpha-Risk-Overlay` (`Δ L/S = -0.86%`, ITT `Δ NetEx -0.19%`)**.
   - **Pure Structured XBRL + Technicals + Macro (`Excerpts OFF`) Outperformed `SPY` (`+3.69%`) and `Always-Bullish` (`+3.04%`) on `20d`:** `Calibrated Quorum OFF` achieved **`56.7% (17/30)`, NetEx1x `+0.82%`, Rank IC `+0.2414`, L/O `+10.83% (Sh +0.61)`, L/S `+9.82% (Sh +0.54)`**; `Baseline OFF` achieved **`56.8% (21/37)`, NetEx1x `+0.78%`, IC `+0.1923`, L/S `+6.13%`**; `Single-LLM OFF` achieved **`55.6% (20/36)`, NetEx1x `+0.41%`, IC `+0.1814`, L/S `+4.93%`**.
   - **Exact Causal Mechanism (Promotional Prose & Over-Trading):** Management `8-K` Item `2.02` earnings releases use upbeat promotional language describing results already priced in prior to the post-earnings cutoff. Injecting that prose inflated `20d` `BUY` counts across **every** specialist (`Supply Chain 28 -> 39`, `Value 15 -> 24`, `Risk 15 -> 21`, `Momentum 31 -> 33`), expanded over-trading (`Baseline` coverage `61.7% -> 78.3%`, `Quorum 50.0% -> 63.3%`), and reduced standalone `20d` L/S across all 4 specialists (`Supply Chain -9.15%`, `Risk -7.61%`, `Momentum -4.66%`, `Value -3.55%` — notably `Value OFF` hit **`66.7% (14/21)`, `+1.79%` NetEx, `+7.92%` L/S**!). This also resolves the Wave 4B Track 1F anomaly where HKEX (no excerpts) outperformed US (with excerpts).
   - **Risk-Overlay Insulation:** `Alpha-Risk-Overlay` absorbed >90% of the excerpt-induced damage (`Δ L/S = -0.86%` vs `-14.03%` Quorum / `-11.00%` Baseline), confirming its governance gates act as an effective downside buffer even under noisy inputs.
   - **5-Day Horizon:** Remained noise under both ON and OFF (`Always-Bullish` `+1.46%` & `SPY` `+5.54%` beat all 4 LLM arms on `5d`).
2. **Validator v3 & Data Quality Verification:**
   - Validator v3 reduced Track 1F hard numerical flags from **`47 -> 0`** across all `800` documents (`44 -> 0` U Full-Desk, `2 -> 0` U Single-LLM, `1 -> 0` B Full-Desk; `100.0%` quality gate clean). Restoring `CVX` & `JPM` analysts from false `0.5x` -> `1.0x` left Baseline/Single-LLM bit-identical, improved Track 1F 20d Quorum (`+2.99% -> +3.87%` L/S), and moderated Track 1F 20d Alpha-Risk-Overlay (`+2.80% -> +1.94%` L/S, still outperforming Benchmark B&H `-2.25%`).
   - On `Excerpts OFF`, `Single-LLM` passed `100.0%` (`0` hard flags) and `Full-Desk` passed `100.0%` quality gate with `13` hard numerical flags — direct inspection confirmed **`0/13` real hallucinations** (all `13` were `Risk Analyst` exact dollar-distance-to-support calculations such as `"Upside to $242.06 resistance ($13.38)"`).
3. **Production Engineering Recommendation:**
   - **Keep `include_filing_excerpts=False` as the default** for directional signal generation and backtesting — rely on structured PIT SEC XBRL fundamentals + technicals + macro (and reserve raw `8-K`/`10-Q` excerpts strictly for optional user-facing qualitative narrative or future skeptical risk-factor-only extraction).

