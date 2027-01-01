# MarketPulse Wave 9C Controlled Paired Causal Ablation: 2-Round Devil's-Advocate Investment-Committee (IC) Debate (`66` Active Track 1J `20d` Cells, `2024–2026`)

> **Controlled Causal Experiment Design:** Evaluates adding a **Round-2 Adversarial Devil's-Advocate IC Chair** (`APPROVE` vs `VETO_TO_NO_EDGE`, never flipping direction, strictly zero ground-truth access, policy-gate blind) on top of ALL 3 deterministic Round-1 Desk Policies (`Full-Desk Baseline`, `Calibrated Quorum`, `Alpha-Risk-Overlay`) across the **`120` unblinded Track 1J cells** (`10` unseen stocks `PEP, ADBE, BKNG, TMO, RTX, 1398.HK, 0857.HK, 1093.HK, 0669.HK, 0992.HK` × `12` non-overlapping cutoffs `2024–2026`, `66/120` active `20d` directional cells -> **`31 APPROVE / 35 VETO_TO_NO_EDGE`**; `0` direction flips, `0` hard-invariant violations, Validator v5 active union `66/66` matched). `gemini-helium-medium`, `temperature=0.0`, `use_lessons=False`, `execution=next_open`, `15/40 bps` (`1x`) & `30/80 bps` (`2x`), `B=10000`, `block_L=2`, `seed=42`.

> Generated: `2027-01-01T09:52:51+00:00` · `git_sha=ea903a1eb232` · `source=Track 1J (N=120 U, 66 active 20d)` · `debate_decisions=31 APPROVE / 35 VETO_TO_NO_EDGE` · `bootstrap B=10000` (`block_L=2`, `seed=42`) · `prospective_week1_integrity=ok:True (preds=16, settled=0)`

## 1. Head-to-Head Scorecard: 1-Round Desk Policy vs 2-Round Devil's-Advocate IC Debate (`20d` Horizon, `N=120`)

| Arm / Policy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Boot p (>0) L1/L2 | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---:|---|---|---:|---|---|---|---|---|---|---|---|---|---|
| Full-Desk Baseline (1-Round) | 120 | 0.0% | 55.0% | 63.16 | 60.6% (40/66) | [48.5%, 71.5%] | +3.05% | 0.0390/0.0148 | +2.77% | +0.1592 | 0.2432 / -0.001 | +19.75% (+0.87) | +17.62% (+0.69) | 3.26% |
| **Full-Desk Baseline + IC Debate (2-Round)** | 120 | 29.2% | 25.8% | 52.28 | 67.7% (21/31) | [50.1%, 81.4%] | +1.73% | 0.0359/0.0102 | +1.47% | +0.1451 | 0.2388 / -0.005 | +4.20% (+0.91) | +4.32% (+0.65) | 1.49% |
| Calibrated Quorum (1-Round) | 120 | 21.7% | 34.2% | 55.27 | 58.5% (24/41) | [43.4%, 72.2%] | +2.01% | 0.3268/0.2630 | +1.73% | +0.0403 | 0.2450 / -0.026 | +13.15% (+0.63) | +9.91% (+0.43) | 4.15% |
| **Calibrated Quorum + IC Debate (2-Round)** | 120 | 39.2% | 16.7% | 47.59 | 70.0% (14/20) | [48.1%, 85.5%] | +0.85% | 0.2400/0.1260 | +0.62% | +0.0893 | 0.2398 / -0.029 | +2.07% (+0.59) | +3.05% (+0.63) | 0.94% |
| Alpha-Risk-Overlay (1-Round) | 120 | 75.8% | 24.2% | 21.05 | 48.3% (14/29) | [31.4%, 65.6%] | +2.88% | 0.3358/0.2512 | +2.60% | +0.0984 | 0.2679 / -0.073 | +10.01% (+0.49) | +9.80% (+0.45) | 1.91% |
| **Alpha-Risk-Overlay + IC Debate (2-Round)** | 120 | 88.3% | 11.7% | 12.03 | 57.1% (8/14) | [32.6%, 78.6%] | +0.27% | 0.4402/0.2779 | +0.04% | +0.2816 | 0.2484 / -0.082 | +0.79% (+0.24) | +0.79% (+0.18) | 1.15% |
| Single-LLM (1-Round Ref) | 120 | 0.0% | 55.0% | 63.16 | 59.1% (39/66) | [47.0%, 70.1%] | +2.62% | 0.0617/0.0271 | +2.34% | +0.1438 | 0.2432 / -0.001 | +16.32% (+0.74) | +14.74% (+0.60) | 3.26% |
| Always-Bullish Baseline | 120 | 0.0% | 100.0% | 63.16 | 58.3% (70/120) | [49.4%, 66.8%] | +0.61% | 0.2899/0.2909 | +0.34% | n/a | n/a | +31.18% (+1.27) | +31.18% (+1.27) | 3.00% |
| Prior-1W Momentum Baseline | 120 | 2.5% | 97.5% | 62.34 | 51.3% (60/117) | [42.3%, 60.2%] | -0.16% | 0.5761/0.5590 | -0.43% | +0.0384 | n/a | +20.30% (+0.87) | +7.90% (+0.32) | 6.74% |
| **Benchmark (2800.HK/SPY B&H)** | 12p | — | 100.0% | — | — | — | +0.00% | — | +0.00% | — | — | +22.27% (+1.06) | — | 4.52% |

## 2. Veto Precision & Value Added: `APPROVE` (Kept) vs `VETO_TO_NO_EDGE` (Counterfactual Blocked Trades)

> **Interpretation:** `Veto Precision` is the percentage of vetoed Round-1 directional calls that **would have lost directionally** (`1 - Counterfactual Hit Rate`). `Veto Value Added (1x)` is **`-Counterfactual Avg Net Excess (1x)`** — positive means the Devil's-Advocate veto successfully dodged negative-alpha losers; **negative means the veto killed profitable Round-1 winners!**

| Policy | R1 Active | APPROVE n (%) | APPROVE Hit (95% CI) | APPROVE NetEx 1x / 2x | VETO n (%) | VETO Counterfactual Hit (95% CI) | Veto Precision (% Losers) | VETO Counterfactual NetEx 1x / 2x | **Veto Value Added (1x / 2x)** | Δ(APP − VETO) Hit / NetEx1x | Veto Losers/Winners (Binom p) |
|---|---:|---|---|---|---|---|---|---|---|---|---|
| **Full-Desk Baseline** | 66 | 31 (47.0%) | 67.7% (21/31) [50.1%, 81.4%] | +1.73% / +1.47% | 35 (53.0%) | 54.3% (19/35) [38.2%, 69.5%] | 45.7% | +4.21% / +3.92% | **-4.21% / -3.92%** | +13.5% / -2.49% | 16/19 (p=0.7359) |
| **Calibrated Quorum** | 41 | 20 (48.8%) | 70.0% (14/20) [48.1%, 85.5%] | +0.85% / +0.62% | 21 (51.2%) | 47.6% (10/21) [28.3%, 67.6%] | 52.4% | +3.11% / +2.79% | **-3.11% / -2.79%** | +22.4% / -2.26% | 11/10 (p=1.0) |
| **Alpha-Risk-Overlay** | 29 | 14 (48.3%) | 57.1% (8/14) [32.6%, 78.6%] | +0.27% / +0.04% | 15 (51.7%) | 40.0% (6/15) [19.8%, 64.2%] | 60.0% | +5.33% / +4.99% | **-5.33% / -4.99%** | +17.1% / -5.06% | 9/6 (p=0.6072) |

## 3. Paired Causal Inference (`2-Round IC Debate` minus `1-Round Policy`, `N=120`, `B=10000`, `L=1` & `L=2`)

| Policy (2R − 1R) | Δ Cov | Δ Hit | Δ NetEx 1x / 2x | ITT Δ NetEx 1x L1 (95% CI, p>0) | ITT Δ NetEx 1x L2 (95% CI, p>0) | Active Mean Δ NetEx 1x L1 (CI) | Active Mean Δ NetEx 1x L2 (CI) | Paired McNemar Both-Graded (n10/n01, p) | Δ L/O Comp (Δ Sh) | Δ L/S Comp (Δ Sh) | Δ L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Full-Desk Baseline** | -29.2% | +7.1% | -1.32% / -1.30% | -1.23% [-3.40%, +0.17%] (p=0.9299) | -1.23% [-3.58%, +0.06%] (p=0.9651) | -1.32% [-4.81%, +0.85%] | -1.32% [-4.79%, +0.65%] | 0/0 (p=1.0000) | -15.55% (+0.04) | -13.30% (-0.04) | -1.77% |
| **Calibrated Quorum** | -17.5% | +11.5% | -1.16% / -1.11% | -0.54% [-2.71%, +0.77%] (p=0.6532) | -0.54% [-2.94%, +0.71%] (p=0.7067) | -1.16% [-7.11%, +2.27%] | -1.16% [-7.56%, +2.60%] | 0/0 (p=1.0000) | -11.08% (-0.04) | -6.87% (+0.20) | -3.21% |
| **Alpha-Risk-Overlay** | -12.5% | +8.9% | -2.62% / -2.56% | -0.67% [-2.77%, +0.51%] (p=0.6508) | -0.67% [-2.74%, +0.48%] (p=0.6969) | -2.62% [-11.77%, +2.64%] | -2.62% [-12.45%, +2.51%] | 0/0 (p=1.0000) | -9.22% (-0.25) | -9.01% (-0.27) | -0.76% |

## 4. Breakdown by `fatal_flaw_score` (`1–3 = APPROVE`, `4–5 = VETO_TO_NO_EDGE`)

| Policy | Flaw Score | IC Verdict | N | R1 Dir. Hit Rate | 95% Wilson CI | R1 Avg NetEx 1x | R1 Avg NetEx 2x | R1 Total NetEx 1x | % Neg NetEx 1x |
|---|---:|---|---:|---|---|---|---|---|---|
| Full-Desk Baseline | 2 | `APPROVE` | 8 | 75.0% (6/8) | [40.9%, 92.8%] | +2.62% | +2.41% | +20.95% | 25.0% |
| Full-Desk Baseline | 3 | `APPROVE` | 23 | 65.2% (15/23) | [44.9%, 81.2%] | +1.42% | +1.15% | +32.58% | 26.1% |
| Full-Desk Baseline | 4 | `VETO_TO_NO_EDGE` | 32 | 53.1% (17/32) | [36.4%, 69.1%] | +4.62% | +4.32% | +147.94% | 50.0% |
| Full-Desk Baseline | 5 | `VETO_TO_NO_EDGE` | 3 | 66.7% (2/3) | [20.8%, 93.8%] | -0.15% | -0.38% | -0.44% | 33.3% |
| Calibrated Quorum | 2 | `APPROVE` | 4 | 50.0% (2/4) | [15.0%, 85.0%] | +1.38% | +1.23% | +5.52% | 25.0% |
| Calibrated Quorum | 3 | `APPROVE` | 16 | 75.0% (12/16) | [50.5%, 89.8%] | +0.71% | +0.47% | +11.44% | 25.0% |
| Calibrated Quorum | 4 | `VETO_TO_NO_EDGE` | 19 | 47.4% (9/19) | [27.3%, 68.3%] | +3.83% | +3.51% | +72.86% | 68.4% |
| Calibrated Quorum | 5 | `VETO_TO_NO_EDGE` | 2 | 50.0% (1/2) | [9.4%, 90.5%] | -3.79% | -4.07% | -7.59% | 50.0% |
| Alpha-Risk-Overlay | 2 | `APPROVE` | 5 | 60.0% (3/5) | [23.1%, 88.2%] | +2.87% | +2.72% | +14.36% | 20.0% |
| Alpha-Risk-Overlay | 3 | `APPROVE` | 9 | 55.6% (5/9) | [26.7%, 81.1%] | -1.18% | -1.44% | -10.64% | 33.3% |
| Alpha-Risk-Overlay | 4 | `VETO_TO_NO_EDGE` | 14 | 35.7% (5/14) | [16.3%, 61.2%] | +5.42% | +5.10% | +75.93% | 78.6% |
| Alpha-Risk-Overlay | 5 | `VETO_TO_NO_EDGE` | 1 | 100.0% (1/1) | [20.6%, 100.0%] | +3.95% | +3.55% | +3.95% | 0.0% |

## 5. Stratification by Calendar Year (`2024/2025/2026`), Market (`US 15 bps` vs `HKEX 40 bps`) & Direction (`BUY` vs `SELL`)

### 5.1. By Calendar Year (`n=40` Cells per Year)

| Policy | Year | R1 Active -> R2 APP / VETO | R1 Hit / NetEx1x | R2 Hit / NetEx1x | VETO Counterfactual Hit / NetEx1x | R1 L/O (Sh) -> R2 L/O (Sh) | R1 L/S (Sh) -> R2 L/S (Sh) |
|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | 2024 | 18 -> 8 / 10 | 55.6% (10/18) / +0.63% | 50.0% (4/8) / +0.81% | 60.0% (6/10) / +0.49% | +1.09% (+0.82) -> -0.17% (-0.21) | +0.13% (+0.04) -> +0.76% (+0.48) |
| Full-Desk Baseline | 2025 | 22 -> 13 / 9 | 72.7% (16/22) / +1.61% | 76.9% (10/13) / +1.62% | 66.7% (6/9) / +1.60% | +4.03% (+2.31) -> +2.33% (+1.57) | +2.14% (+0.81) -> +0.61% (+0.25) |
| Full-Desk Baseline | 2026 | 26 -> 10 / 16 | 53.8% (14/26) / +5.93% | 70.0% (7/10) / +2.60% | 43.8% (7/16) / +8.01% | +13.86% (+1.11) -> +2.01% (+0.97) | +15.00% (+1.14) -> +2.90% (+1.07) |
| Calibrated Quorum | 2024 | 10 -> 6 / 4 | 40.0% (4/10) / -4.33% | 50.0% (3/6) / -1.74% | 25.0% (1/4) / -8.22% | +0.16% (+0.16) -> -0.17% (-0.21) | -3.46% (-1.09) -> +0.38% (+0.30) |
| Calibrated Quorum | 2025 | 12 -> 7 / 5 | 75.0% (9/12) / -0.51% | 85.7% (6/7) / +0.85% | 60.0% (3/5) / -2.42% | +3.27% (+2.88) -> +2.06% (+1.67) | +2.06% (+1.00) -> +1.38% (+0.74) |
| Calibrated Quorum | 2026 | 19 -> 7 / 12 | 57.9% (11/19) / +6.93% | 71.4% (5/7) / +3.06% | 50.0% (6/12) / +9.19% | +9.39% (+0.78) -> +0.18% (+0.14) | +11.56% (+0.90) -> +1.26% (+0.64) |
| Alpha-Risk-Overlay | 2024 | 6 -> 5 / 1 | 33.3% (2/6) / -3.05% | 40.0% (2/5) / -2.50% | 0.0% (0/1) / -5.76% | -0.50% (-0.82) -> -0.17% (-0.21) | -0.66% (-0.86) -> -0.34% (-0.35) |
| Alpha-Risk-Overlay | 2025 | 6 -> 2 / 4 | 50.0% (3/6) / -3.53% | 50.0% (1/2) / -4.09% | 50.0% (2/4) / -3.25% | +0.65% (+1.58) -> +0.08% (+1.01) | -0.77% (-1.69) -> -0.82% (-1.01) |
| Alpha-Risk-Overlay | 2026 | 17 -> 7 / 10 | 52.9% (9/17) / +7.24% | 71.4% (5/7) / +3.49% | 40.0% (4/10) / +9.87% | +9.85% (+0.82) -> +0.88% (+0.47) | +11.39% (+0.89) -> +1.97% (+0.85) |

### 5.2. By Market (`US 15 bps` n=60 vs `HKEX 40 bps` n=60)

| Policy | Market | R1 Active -> R2 APP / VETO | R1 Hit / NetEx1x | R2 Hit / NetEx1x | VETO Counterfactual Hit / NetEx1x | R1 L/O (Sh) -> R2 L/O (Sh) | R1 L/S (Sh) -> R2 L/S (Sh) |
|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | US (15 bps) | 33 -> 18 / 15 | 60.6% (20/33) / +0.40% | 72.2% (13/18) / +1.33% | 46.7% (7/15) / -0.72% | +5.85% (+0.54) -> +3.94% (+0.45) | +2.22% (+0.16) -> +4.78% (+0.46) |
| Full-Desk Baseline | HKEX (40 bps) | 33 -> 13 / 20 | 60.6% (20/33) / +5.70% | 61.5% (8/13) / +2.28% | 60.0% (12/20) / +7.92% | +34.03% (+0.80) -> +4.36% (+1.05) | +33.37% (+0.71) -> +3.72% (+0.45) |
| Calibrated Quorum | US (15 bps) | 21 -> 14 / 7 | 57.1% (12/21) / -1.57% | 64.3% (9/14) / -0.65% | 42.9% (3/7) / -3.40% | -0.69% (-0.07) -> +0.27% (+0.05) | -4.87% (-0.39) -> -1.07% (-0.12) |
| Calibrated Quorum | HKEX (40 bps) | 20 -> 6 / 14 | 60.0% (12/20) / +5.75% | 83.3% (5/6) / +4.34% | 50.0% (7/14) / +6.36% | +27.41% (+0.66) -> +3.83% (+1.07) | +25.22% (+0.57) -> +7.23% (+1.21) |
| Alpha-Risk-Overlay | US (15 bps) | 14 -> 10 / 4 | 42.9% (6/14) / -2.52% | 50.0% (5/10) / -1.79% | 25.0% (1/4) / -4.32% | -3.11% (-0.42) -> -0.98% (-0.11) | -4.64% (-0.62) -> -2.76% (-0.32) |
| Alpha-Risk-Overlay | HKEX (40 bps) | 15 -> 4 / 11 | 53.3% (8/15) / +7.92% | 75.0% (3/4) / +5.42% | 45.5% (5/11) / +8.84% | +23.44% (+0.58) -> +2.51% (+0.81) | +24.73% (+0.56) -> +4.37% (+0.79) |

### 5.3. By Proposed Direction (`BUY` vs `SELL`)

| Policy | Side | R1 Active -> APP / VETO | R1 Hit / NetEx1x | APPROVE Hit / NetEx1x | VETO Counterfactual Hit / NetEx1x | Veto Value Added (1x) |
|---|---|---|---|---|---|---|
| Full-Desk Baseline | `BUY` | 36 -> 18 / 18 | 66.7% (24/36) / +4.21% | 77.8% (14/18) / +1.13% | 55.6% (10/18) / +7.29% | -7.29% |
| Full-Desk Baseline | `SELL` | 30 -> 13 / 17 | 53.3% (16/30) / +1.65% | 53.8% (7/13) / +2.55% | 52.9% (9/17) / +0.96% | -0.96% |
| Calibrated Quorum | `BUY` | 29 -> 15 / 14 | 62.1% (18/29) / +3.68% | 73.3% (11/15) / +0.72% | 50.0% (7/14) / +6.84% | -6.84% |
| Calibrated Quorum | `SELL` | 12 -> 5 / 7 | 50.0% (6/12) / -2.04% | 60.0% (3/5) / +1.23% | 42.9% (3/7) / -4.37% | +4.37% |
| Alpha-Risk-Overlay | `BUY` | 22 -> 11 / 11 | 50.0% (11/22) / +4.34% | 63.6% (7/11) / +0.67% | 36.4% (4/11) / +8.02% | -8.02% |
| Alpha-Risk-Overlay | `SELL` | 7 -> 3 / 4 | 42.9% (3/7) / -1.70% | 33.3% (1/3) / -1.21% | 50.0% (2/4) / -2.08% | +2.08% |

## 6. Convexity Sensitivity & Honest Production Architectural Recommendation

> [!IMPORTANT]
> **Production Verdict — DO NOT Enable 2-Round Devil's-Advocate IC Debate as a Hard Production Veto Gate; Stick With 1-Round `Alpha-Risk-Overlay`:**
>
> 1. **Hit Rate & Drawdown Improved on 3/3 Policies, Yet Pooled Net Excess & Compounded L/S Return Fell on 3/3 Policies:**
>    - Adding Round-2 IC Debate (`31 APPROVE / 35 VETO_TO_NO_EDGE`, `51.2%–53.0%` veto rate) boosted directional hit rate across every policy (**Baseline `60.6% -> 67.7%` [`+7.1%`]**, **Quorum `58.5% -> 70.0%` [`+11.5%`]**, **Alpha-Risk-Overlay `48.3% -> 57.1%` [`+8.9%`]**) and cut L/S Max Drawdown across every policy (**Baseline `3.26% -> 1.49%`**, **Quorum `4.15% -> 0.94%`**, **Overlay `1.91% -> 1.15%`**).
>    - **However, pooled over all `120` Track 1J cells, 2-Round Debate reduced per-trade Net Excess (`1x`) and compounded L/S return on ALL 3 policies:**
>      - **Baseline:** NetEx1x **`+3.05% -> +1.73%` (`-1.32%`)**, L/S **`+17.62% (+0.69 Sh) -> +4.32% (+0.65 Sh)`**, ITT `Δ = -1.23%` (`L1 95% CI [-3.40%, +0.17%], p=0.9299`; `L2 [-3.58%, +0.06%], p=0.9651`), `Veto Value Added = -4.21%` (the `35` vetoed trades averaged `+4.21%` NetEx1x!).
>      - **Calibrated Quorum:** NetEx1x **`+2.01% -> +0.85%` (`-1.16%`)**, L/S **`+9.91% (+0.43 Sh) -> +3.05% (+0.63 Sh)`**, ITT `Δ = -0.54%` (`L1 p=0.6532 / L2 p=0.7067`), `Veto Value Added = -3.11%` (though L/S Sharpe rose `+0.20` and Max DD dropped `-3.21%`).
>      - **Alpha-Risk-Overlay:** NetEx1x **`+2.88% -> +0.27%` (`-2.62%`; `2x +0.04%`)**, L/S **`+9.80% (+0.45 Sh) -> +0.79% (+0.18 Sh)`**, coverage halved **`24.2% (29) -> 11.7% (14)`**, ITT `Δ = -0.67%` (`L1 p=0.6508 / L2 p=0.6969`), `Veto Value Added = -5.33%`.
> 2. **Exact Causal Mechanism — Truncating Positive Right-Tail Momentum Convexity (`fatal_flaw_score == 4` Overbought Vetoes):**
>    - Across **all 3 policies**, `BUY` vetoes destroyed massive convexity (**Veto Value Added: Baseline `-7.29%`, Quorum `-6.84%`, Overlay `-8.02%`**), whereas `SELL` vetoes **added genuine positive value** on Quorum (**`+4.37%`**) and Overlay (**`+2.08%`**) by dodging oversold short-squeeze traps (`BKNG 2024-08-02 -11.54%`, `0992.HK 2024-02-02 -14.82%`).
>    - **US vs HKEX Split:** On **US equities (`15 bps`)**, Debate added positive `Veto Value Added` across **3/3 policies** (**Baseline `+0.72%`, Quorum `+3.40%`, Overlay `+4.32%`**) and improved US L/S across all 3 (`Baseline +2.22% -> +4.78%`, `Quorum -4.87% -> -1.07%`, `Overlay -4.64% -> -2.76%`). On **HKEX (`40 bps`)**, Debate vetoed `11/15` Overlay calls (`14/20` Quorum, `20/33` Baseline) — including **`t1j__0992.HK__2026-04-30` (`BUY`, `fatal_flaw_score=4`, RSI `74.6`)**, which rallied **`+122.26%` (`+124.22%` 1x NetEx)** over the next 20 trading days!
>    - **Single-Outlier Convexity Check (`ex-0992.HK 2026-04-30`):** Excluding that single `+124.22%` breakout reverses `Veto Value Added` on **Quorum (`+2.95%`, `20` vetoed trades avg `-2.95%`)** and **Overlay (`+3.17%`, `14` vetoed trades avg `-3.17%`)**, while **Baseline remains negative (`-0.68%`, `34` vetoed trades avg `+0.68%`)** because Debate also vetoed `0992.HK 2026-07-31` (`+24.78%`), `1093.HK 2024-08-02` (`+22.00%`), and `0857.HK 2025-02-07` (`+17.57%`). In real markets, right-tail breakout convexity is a primary return engine — a hard `score >= 4` veto that systematically kills `RSI > 70` breakouts forfeits that convexity.
> 3. **Final Engineering Decision:** **Retain 1-Round `Alpha-Risk-Overlay` as the production default (`0` extra LLM latency/cost, full right-tail convexity preserved, proven across `60` stocks & `5` years).** Do **not** deploy 2-Round IC Debate as a binary `score >= 4` veto gate on top of `Alpha-Risk-Overlay`. Any future R&D iteration should restrict Devil's-Advocate critique to **non-blocking advisory warnings / half-size risk flags**, or test hard vetoes strictly on **`fatal_flaw_score == 5` extreme traps** (or short-side oversold squeezes) where `Veto Value Added` was positive without truncating long-side momentum leaders.

