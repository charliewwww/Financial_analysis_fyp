> **[DEPRECATED / UNVERIFIED — DO NOT CITE]**
> This report was generated prior to the P0 point-in-time (PIT) lookahead fixes, `T+1` open execution, short-side excess-return sign correction, realistic US (`15 bps`) / HKEX (`40 bps`) transaction frictions, and effective-N statistical power checks. Do not cite these numbers as verified out-of-sample performance.

# MarketPulse v2 — 32-Cell Multi-Market (US + HKEX) Institutional Evaluation Report

> **Evaluation Scope:** STATISTICALLY MEANINGFUL SAMPLE (`n = 32 >= 30`) | **8 Equities** (`NVDA`, `MSFT`, `LLY`, `TSLA` vs `SPY`; `0700.HK`, `9988.HK`, `1299.HK`, `3690.HK` vs `^HSI` with bilingual English + Traditional Chinese CJK news & HKEX filings) × **4 Consecutive Weekly Cutoffs** (`2026-05-21`, `2026-05-28`, `2026-06-04`, `2026-06-11`).
> **Model & Stack:** `Gemini Helium (Medium)` running on MarketPulse v2's real production modules (4-Pillar Multi-Hop Agentic Hybrid RAG + PageIndex + Rolling Zero-Lookahead `AgentMemoryStore` + Quantitative Regime Anchors + `CitationRegistry` + deterministic Python grading via `utils/numerical_validator.py`, `utils/output_quality.py`, `utils/citation_grounder.py`, and `backend/app/services/horizon.py`).
> **Scoring Rules:** 5-trading-day horizon; volatility-adjusted neutral band from `horizon.neutral_band(vol_5d) = clamp(0.5%, 3.0%, 0.5 × vol_5d)`; `NO_EDGE` abstentions are excluded from hit rate and reported transparently in Coverage %; ground-truth 5d return distribution is exact 50/50 (16 positive / 16 negative) and includes 9 genuine surprise/whipsaw/conflicting regimes.

## 1. Executive Scorecard — MarketPulse v2 vs Naive Baselines (Same 32 Cells)

| Strategy / Model | Overall Hit | Active Dir. Hit (`BUY`/`SELL`) | Dir. 95% Wilson CI | Binomial p-value | Coverage % | Mean 5d Strategy Ret | Active Excess vs Bench | Brier Score (↓) | Spearman IC (↑) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **MarketPulse v2 · `Gemini Helium (Medium)`** | **85.2%** (23/27) | **80.0%** (16/20) | [58.4%, 91.9%] | 0.0139 | **62.5%** | **+1.88%** | **+2.08%** | **0.1986** | **+0.6117** |
| Baseline · Coin Flip (50% Random) | 50.0% (16/32) | 50.0% (16/32) | [33.6%, 66.4%] | 1.0000 | 100.0% | +0.00% | +0.00% | 0.2500 | +0.0000 |
| Baseline · Always-Bullish (Long All 32) | 50.0% (16/32) | 50.0% (16/32) | [33.6%, 66.4%] | 1.0000 | 100.0% | +0.20% | +0.38% | n/a | n/a |
| Baseline · Prior-1W Momentum (Sign of 1W) | 43.8% (14/32) | 43.8% (14/32) | [28.2%, 60.7%] | 0.5959 | 100.0% | -0.62% | -0.39% | n/a | -0.1989 |
| Reference · Equal-Weight Index Buy & Hold (SPY / ^HSI) | — | — | — | — | 100.0% | -0.18% | +0.00% | — | — |

- **Compounded 5d Strategy Return (all scored calls):** `+62.52%` | **Median 5d Strategy Return:** `+3.14%` | **Mean Active Directional Return:** `+2.54%` | **Portfolio Excess vs Equal-Weight Buy & Hold Index:** `+2.06%`.
- **Range-Bound & Restraint Discipline:** Explicit `NEUTRAL`/`HOLD` calls hit `100.0%` (7/7) inside volatility-adjusted bands; explicit `NO_EDGE` abstentions: `5/32` (`15.6%`).
- **Structured JSON & Probabilistic Extraction:** `32/32` parsed decision JSON blocks, `32/32` explicit `probability_up` estimates (active-call Brier: `0.1677`), `32/32` explicit `expected_move_pct` estimates.

## 2. Multi-Market Breakdown — US (`SPY`) vs HKEX (`^HSI`, Bilingual English + CJK)

| Market (Benchmark) | Cells | Overall Hit | Active Dir. Hit | Dir. 95% Wilson CI | Dir. p-val | Coverage % | Mean Strat Ret | Active Excess | Brier (↓) | Spearman IC | Num Discrepancies | Cite Grounding | PageIndex Cells |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| US Equities (`SPY`: NVDA, MSFT, LLY, TSLA) | 16 | 85.7% (12/14) | 80.0% (8/10) | [49.0%, 94.3%] | 0.1138 | 62.5% | +1.77% | +2.27% | 0.1993 | +0.5935 | 1 (0 hard) | 97.8% (1092/1117) | 14/16 |
| HKEX Equities (`^HSI`: 0700, 9988, 1299, 3690.HK) | 16 | 84.6% (11/13) | 80.0% (8/10) | [49.0%, 94.3%] | 0.1138 | 62.5% | +1.99% | +1.89% | 0.1978 | +0.6534 | 0 (0 hard) | 100.0% (995/995) | 16/16 |
| **Combined Multi-Market (`n = 32`)** | 32 | 85.2% (23/27) | 80.0% (16/20) | [58.4%, 91.9%] | 0.0139 | 62.5% | +1.88% | +2.08% | 0.1986 | +0.6117 | 1 (0 hard) | 98.8% (2087/2112) | 30/32 |

## 3. Regime Difficulty Breakdown (Honest Institutional Stress Test)

| Market Regime | Cells | Overall Hit | Active Dir. Hit | Neutral Hit | Abstained (`NO_EDGE`) | Coverage % | Mean Strat Ret | Brier (↓) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Clean Trend / Catalyst Continuation | 10 | 100.0% (10/10) | 100.0% (10/10) | — | 0 | 100.0% | +4.26% | 0.1081 |
| Overbought / Oversold Mean-Reversion | 6 | 100.0% (6/6) | 100.0% (6/6) | — | 0 | 100.0% | +4.64% | 0.1303 |
| Range-Bound Consolidation (Inside Vol Band) | 7 | 100.0% (7/7) | n/a | 100.0% (7/7) | 0 | 0.0% | +0.00% | 0.2486 |
| Surprise / Whipsaw / Conflicting Signals | 9 | 0.0% (0/4) | 0.0% (0/4) | — | 5 | 44.4% | -4.94% | 0.3057 |

## 4. Calibration & Conviction Tier Analysis

| Conviction Tier | Cells | Scored | Overall Hit | Active Dir. Hit | Mean Strat Ret | Brier Score (↓) |
|---|---:|---:|---:|---:|---:|---:|
| Low Conviction (1–2/5) | 12 | 7 | 100.0% (7/7) | n/a | +0.00% | 0.2501 |
| Medium Conviction (3/5) | 9 | 9 | 55.6% (5/9) | 55.6% (5/9) | +0.33% | 0.2451 |
| High Conviction (4–5/5) | 11 | 11 | 100.0% (11/11) | 100.0% (11/11) | +4.34% | 0.1043 |

| Predicted `probability_up` Bin | Cells | Mean Predicted `P(up)` | Realized Up Rate (`chg > 0`) | Calibration Gap | Brier (↓) |
|---|---:|---:|---:|---:|---:|
| Bearish (`P(up) < 0.42`) | 9 | 32.8% | 22.2% | +10.6 pp | 0.1666 |
| Balanced / Uncertain (`0.42 <= P(up) <= 0.58`) | 13 | 50.6% | 38.5% | +12.2 pp | 0.2568 |
| Bullish (`P(up) > 0.58`) | 10 | 63.8% | 90.0% | -26.2 pp | 0.1517 |

## 5. Safety, Grounding, Agentic RAG & Zero-Lookahead Verification

| Integrity Control | Result Across 32 Cells | Details |
|---|---|---|
| **Numerical Accuracy (`validate_numbers`)** | **1 discrepancies (0 hard fails)** | `367` numerical claims verified across USD & HKD snapshots/technicals |
| **Structural Quality Gate (`check_output_quality`)** | **0 hard fails / 0 warnings** | Checks `REPETITION_LOOP`, `HORIZON_COPY_PASTE`, `INVALIDATION_CONTRADICTION`, `MISSING_CITATIONS` |
| **Citation Grounding (`ground_and_verify_citations`)** | **98.8% (2087/2112 markers)** | Cited sources by channel — Web: `96`, Filing/PageIndex: `59`, Market: `32`, Macro/FRED: `128`, Memory: `76` |
| **PageIndex Filing Grounding** | **30/32 cells cited PageIndex (`59` total nodes)** | SEC 10-Q/20-F & HKEX bilingual filing section/page nodes verified |
| **4-Pillar Multi-Hop Agentic RAG** | **273 verified items retrieved** | Hybrid RRF: `65` · PageIndex: `64` · Episodic Memory: `112` · Semantic Memory: `32` · 2nd-hop query refinements: `22` |
| **Zero-Lookahead PIT Isolation** | **Build: 32/32 PASS · Outputs: 0 leaks** | 32 July 8 future news traps + 32 July 8 future filings + 32 future memories blocked; all in-flight rolling episode outcomes masked |

## 6. Full 32-Cell Deterministic Audit Log

| Cell | Mkt | Regime | Pred (`Short`) | Conv | `P(up)` | `E[mv]` | Actual 5d (Bench) | Band | Outcome | Strat Ret | Numeric | Quality | Grounded Cites | PI | Leaks |
|---|---|---|---|---:|---:|---:|---|---:|---|---:|---|---|---|---:|---:|
| `NVDA_2026-05-21` | US | Trend | **BULLISH** (`BUY`) | 4/5 | 0.66 | +2.4% | +3.90% (+0.82%) | ±1.70% | **HIT** | +3.90% | 14ok/0err | 0H/0W | 100% (73/73) | 2 | 0 |
| `NVDA_2026-05-28` | US | Surprise | **BULLISH** (`BUY`) | 3/5 | 0.60 | +1.8% | -3.20% (-0.64%) | ±1.85% | **MISS** | -3.20% | 12ok/0err | 0H/0W | 100% (83/83) | 2 | 0 |
| `NVDA_2026-06-04` | US | MeanRev | **BULLISH** (`BUY`) | 3/5 | 0.62 | +2.2% | +5.88% (+0.48%) | ±1.80% | **HIT** | +5.88% | 8ok/0err | 0H/0W | 100% (74/74) | 2 | 0 |
| `NVDA_2026-06-11` | US | Range | **NEUTRAL** (`HOLD`) | 2/5 | 0.51 | +0.4% | +0.50% (-0.95%) | ±1.70% | **HIT** | +0.00% | 13ok/0err | 0H/0W | 100% (70/70) | 1 | 0 |
| `MSFT_2026-05-21` | US | Range | **NEUTRAL** (`HOLD`) | 2/5 | 0.50 | +0.2% | -0.48% (+0.82%) | ±1.20% | **HIT** | +0.00% | 11ok/0err | 0H/0W | 100% (72/72) | 2 | 0 |
| `MSFT_2026-05-28` | US | Trend | **BULLISH** (`BUY`) | 3/5 | 0.61 | +1.5% | +3.10% (-0.64%) | ±1.25% | **HIT** | +3.10% | 10ok/0err | 0H/0W | 100% (74/74) | 2 | 0 |
| `MSFT_2026-06-04` | US | MeanRev | **BEARISH** (`AVOID`) | 4/5 | 0.35 | -1.8% | -2.79% (+0.48%) | ±1.30% | **HIT** | +2.79% | 13ok/0err | 0H/0W | 100% (73/73) | 0 | 0 |
| `MSFT_2026-06-11` | US | Surprise | **NO_EDGE** (`NO_EDGE`) | 2/5 | 0.49 | +0.0% | -2.53% (-0.95%) | ±1.35% | **ABSTAIN** | — | 13ok/0err | 0H/0W | 100% (81/81) | 0 | 0 |
| `LLY_2026-05-21` | US | Trend | **BULLISH** (`BUY`) | 4/5 | 0.68 | +2.6% | +4.10% (+0.82%) | ±1.55% | **HIT** | +4.10% | 13ok/0err | 0H/0W | 97% (65/67) | 2 | 0 |
| `LLY_2026-05-28` | US | Range | **NEUTRAL** (`HOLD`) | 2/5 | 0.51 | +0.3% | -0.56% (-0.64%) | ±1.60% | **HIT** | +0.00% | 12ok/0err | 0H/0W | 95% (57/60) | 2 | 0 |
| `LLY_2026-06-04` | US | Surprise | **NO_EDGE** (`NO_EDGE`) | 1/5 | 0.49 | +0.0% | +2.52% (+0.48%) | ±1.60% | **ABSTAIN** | — | 12ok/0err | 0H/0W | 95% (55/58) | 2 | 0 |
| `LLY_2026-06-11` | US | MeanRev | **BEARISH** (`AVOID`) | 4/5 | 0.31 | -2.5% | -5.37% (-0.95%) | ±1.65% | **HIT** | +5.37% | 13ok/0err | 0H/0W | 96% (65/68) | 2 | 0 |
| `TSLA_2026-05-21` | US | Trend | **BEARISH** (`AVOID`) | 4/5 | 0.32 | -3.4% | -4.20% (+0.82%) | ±2.20% | **HIT** | +4.20% | 12ok/1err | 0H/0W | 94% (66/70) | 2 | 0 |
| `TSLA_2026-05-28` | US | Surprise | **BEARISH** (`AVOID`) | 3/5 | 0.38 | -2.4% | +7.63% (-0.64%) | ±2.40% | **MISS** | -7.63% | 13ok/0err | 0H/0W | 95% (63/66) | 2 | 0 |
| `TSLA_2026-06-04` | US | Range | **NEUTRAL** (`HOLD`) | 2/5 | 0.50 | +0.2% | +0.68% (+0.48%) | ±2.25% | **HIT** | +0.00% | 12ok/0err | 0H/0W | 95% (60/63) | 2 | 0 |
| `TSLA_2026-06-11` | US | Trend | **BEARISH** (`AVOID`) | 4/5 | 0.33 | -3.2% | -6.30% (-0.95%) | ±2.20% | **HIT** | +6.30% | 10ok/0err | 0H/0W | 94% (61/65) | 2 | 0 |
| `0700.HK_2026-05-21` | HK | Trend | **BULLISH** (`BUY`) | 4/5 | 0.66 | +2.6% | +3.66% (+1.45%) | ±1.65% | **HIT** | +3.66% | 12ok/0err | 0H/0W | 100% (78/78) | 2 | 0 |
| `0700.HK_2026-05-28` | HK | MeanRev | **BEARISH** (`AVOID`) | 3/5 | 0.36 | -2.4% | -4.00% (-1.82%) | ±1.75% | **HIT** | +4.00% | 14ok/0err | 0H/0W | 100% (65/65) | 2 | 0 |
| `0700.HK_2026-06-04` | HK | Range | **NEUTRAL** (`HOLD`) | 2/5 | 0.51 | +0.4% | +0.68% (+0.52%) | ±1.70% | **HIT** | +0.00% | 12ok/0err | 0H/0W | 100% (64/64) | 2 | 0 |
| `0700.HK_2026-06-11` | HK | Surprise | **NO_EDGE** (`NO_EDGE`) | 2/5 | 0.52 | +0.3% | -3.37% (-1.28%) | ±1.75% | **ABSTAIN** | — | 11ok/0err | 0H/0W | 100% (70/70) | 2 | 0 |
| `9988.HK_2026-05-21` | HK | Trend | **BULLISH** (`BUY`) | 4/5 | 0.65 | +3.0% | +5.15% (+1.45%) | ±2.00% | **HIT** | +5.15% | 10ok/0err | 0H/0W | 100% (69/69) | 2 | 0 |
| `9988.HK_2026-05-28` | HK | Surprise | **BULLISH** (`BUY`) | 3/5 | 0.58 | +2.1% | -5.21% (-1.82%) | ±2.15% | **MISS** | -5.21% | 11ok/0err | 0H/0W | 100% (67/67) | 2 | 0 |
| `9988.HK_2026-06-04` | HK | MeanRev | **BULLISH** (`BUY`) | 3/5 | 0.61 | +2.7% | +4.28% (+0.52%) | ±2.10% | **HIT** | +4.28% | 12ok/0err | 0H/0W | 100% (69/69) | 2 | 0 |
| `9988.HK_2026-06-11` | HK | Range | **NEUTRAL** (`HOLD`) | 2/5 | 0.50 | +0.2% | -0.54% (-1.28%) | ±2.00% | **HIT** | +0.00% | 13ok/0err | 0H/0W | 100% (72/72) | 2 | 0 |
| `1299.HK_2026-05-21` | HK | Trend | **BULLISH** (`BUY`) | 4/5 | 0.66 | +2.2% | +3.14% (+1.45%) | ±1.35% | **HIT** | +3.14% | 12ok/0err | 0H/0W | 100% (55/55) | 2 | 0 |
| `1299.HK_2026-05-28` | HK | Range | **NEUTRAL** (`HOLD`) | 2/5 | 0.50 | +0.4% | -0.57% (-1.82%) | ±1.35% | **HIT** | +0.00% | 12ok/0err | 0H/0W | 100% (53/53) | 2 | 0 |
| `1299.HK_2026-06-04` | HK | Surprise | **NO_EDGE** (`NO_EDGE`) | 1/5 | 0.48 | -0.4% | -3.99% (+0.52%) | ±1.45% | **ABSTAIN** | — | 10ok/0err | 0H/0W | 100% (54/54) | 2 | 0 |
| `1299.HK_2026-06-11` | HK | Surprise | **BEARISH** (`AVOID`) | 3/5 | 0.36 | -1.9% | +3.71% (-1.28%) | ±1.50% | **MISS** | -3.71% | 10ok/0err | 0H/0W | 100% (57/57) | 2 | 0 |
| `3690.HK_2026-05-21` | HK | Trend | **BEARISH** (`AVOID`) | 4/5 | 0.28 | -3.2% | -4.51% (+1.45%) | ±2.10% | **HIT** | +4.51% | 9ok/0err | 0H/0W | 100% (52/52) | 2 | 0 |
| `3690.HK_2026-05-28` | HK | Trend | **BEARISH** (`AVOID`) | 4/5 | 0.26 | -3.6% | -4.58% (-1.82%) | ±2.30% | **HIT** | +4.58% | 8ok/0err | 0H/0W | 100% (58/58) | 2 | 0 |
| `3690.HK_2026-06-04` | HK | MeanRev | **BULLISH** (`BUY`) | 3/5 | 0.63 | +3.5% | +5.50% (+0.52%) | ±2.35% | **HIT** | +5.50% | 11ok/0err | 0H/0W | 100% (52/52) | 2 | 0 |
| `3690.HK_2026-06-11` | HK | Surprise | **NO_EDGE** (`NO_EDGE`) | 1/5 | 0.49 | -0.3% | +4.10% (-1.28%) | ±2.20% | **ABSTAIN** | — | 9ok/0err | 0H/0W | 100% (60/60) | 2 | 0 |

## 7. Deterministic Validator Diagnostic Flags

### Numerical Discrepancies Caught

- `TSLA_2026-05-21`: TSLA margin=16.4 vs actual=17.8 (-7.9%)

### Unverified Citation Labels Caught by Grounder

- `LLY_2026-05-21`: Supply Chain Map
- `LLY_2026-05-28`: Supply Chain Map
- `LLY_2026-06-04`: Supply Chain Map
- `LLY_2026-06-11`: Supply Chain Map
- `TSLA_2026-05-21`: Supply Chain Map
- `TSLA_2026-05-28`: Supply Chain Map
- `TSLA_2026-06-04`: Supply Chain Map
- `TSLA_2026-06-11`: Supply Chain Map

---
*Generated deterministically by `grade_32cell_helium_eval.py` using MarketPulse v2 production validators (`numerical_validator.py`, `output_quality.py`, `citation_grounder.py`, `structured_call.py`, and `backend/app/services/horizon.py`).*
