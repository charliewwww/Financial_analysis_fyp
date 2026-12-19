# MarketPulse Overnight Accuracy & Quality Upgrade Report

> Generated offline (zero DeepSeek tokens, `DISABLE_DEEPSEEK=1`) on `2026-12-19`  
> Replay dataset: `evals/backtest_results/backtest_raw_20260709_143045.json` (27 point-in-time runs: 3 models × 3 tickers × 3 cutoffs)

---

## 1. Before vs. After Validation Replay (27 Historical Traces)

| Metric | Saved July 9 Log | `main` Branch Replay (Before) | Upgraded Pipeline (After) |
| --- | :---: | :---: | :---: |
| Non-error runs evaluated | 26 / 27 | 26 / 27 | **26 / 27** |
| Total numeric discrepancies | 138 | 81 | **0** |
| False hard-failure triggers (spot price / 1W / 1M) | n/a | 43 | **0** |
| Clean `PASSED` (Layer 1 numerical check) | 0 / 26 (0.0%) | 3 / 26 (11.5%) | **26 / 26 (100.0%)** |
| Clean `PASSED` (Layer 1 Numeric + Quality Gate) | 0 / 26 | 3 / 26 | **25 / 26 (96.2%)** |
| Token repetition loops caught as `FAILED` | 0 / 1 (missed) | 0 / 1 (missed) | **1 / 1 (caught)** |
| Substantive reports missing `[SOURCE:]` | 0 / 25 | 0 / 25 | **0 / 25** *(1 degenerate trace caught above)* |
| Synthetic hallucination recall & precision suite | — | — | **12 / 12 (100%)** |

### Root Causes Eliminated in `utils/numerical_validator.py`

Replaying `main`'s validator across the 26 completed traces produced **81 false discrepancies** (`{'market_cap': 9, 'price': 43, 'revenue': 16, 'margin': 7, 'rsi': 2, 'pe_ratio': 4}`) and triggered **20/26 false `FAILED` retries**:

1. **Regex backtracking on `$B`/`$T` figures (15 false hard failures):** `\$(\d{1,5}\.\d{1,2})(?!\s*[BTMbtm])` backtracked `$4.94T` → `$4.9`, `$1.48T` → `$1.4`, `$1.08T` → `$1.0`, `$22.39B` → `$22.3`, and `$65.18B` → `$65.1`, comparing them against spot price. Fixed with non-overlapping span tracking and `(?!\d|\.\d)` lookahead.
2. **Non-spot technical levels compared to spot price (28 false hard failures):** `50-day SMA ($209.52)`, `52-week high ($235.74)`, `52-week low ($162.85)`, `support at $192.53`, `resistance at $425.30`, EPS figures (`$8.26 vs $3.06`), product pricing (`$1,000+/month`), and hypothetical targets (`implying ~$170/share`) are now classified into their true claim types and verified against `ta_data` instead of spot `price`.
3. **Missing word boundary on `P/E` (4 false discrepancies):** `type 1 diabetes` and `type 2 diabetes` matched `pe 1` / `pe 2` as `pe_ratio=1.0` / `2.0`. Fixed with strict `\bP/E\b` / labeled `PE` anchors.
4. **Greedy `RSI` period group eating leading digits (2 false discrepancies):** `RSI (47.1)` parsed as `7.1` and `RSI 66.4` parsed as `6.4`. Fixed with balanced parenthesized period matching.
5. **Line-wide context bleed on deltas & quarterly SEC filings (32 false discrepancies):** `$1 trillion market cap decline`, `~$217B in market value`, `Q1 2026 revenue of $19.8B`, and `2025 revenue of $65.18B` were compared against total market cap or TTM revenue. Fixed with clause-bounded local context windows.

### Quality Gate Catches on Saved Traces (`utils/output_quality.py`)

- **Hard-failed repetition loop(s) caught:** `google/gemma-4-31b-it` `NVDA` @ `2026-06-25`
- **Uncited substantive report(s) flagged:** none

---

## 2. Unified Statistical Rigor Summary (`evals/run_backtest.py` + `horizon.py`)

Using the unified statistical engine (`MIN_MEANINGFUL_SAMPLES = 30`):

- **Graded runs:** `n = 24` (**low-N — directional only, below `n >= 30` threshold**)
- **Overall directional hit rate:** `7/24 = 29.2%` (95% Wilson CI `[14.9%, 49.2%]`, two-sided `p = 0.066` vs 50% coin flip)
- **Always-up naive baseline (on directional calls):** `5/8 = 62.5%`
- **Average followed strategy return:** `+0.18%`

---

## 3. Additional Core Accuracy & Production-Readiness Upgrades

- **FRED Macro Bug Fixed (`data_sources/fred_macro.py`):** Expanded lookback window to 500 days, skipped `yoy` calculation when `< 13` monthly observations exist (eliminating raw `334% YoY` CPI index leaks), prevented `previous_value` index-vs-percent subtraction when `len == 13`, and stamped `[FRED: {series_id}]` tags for exact inline citations.
- **Retrieval & HKEX CJK Precision (`vectordb/chroma_store.py`, `data_sources/rss_fetcher.py`):** Added canonical URL (`utm_*`/`fbclid`/`oc`) and publisher-suffix title deduplication, CJK bigram tokenization, and bilingual EN/繁中/简中 aliases across major HKEX names (`0700.HK`, `9988.HK`, `1299.HK`, `0005.HK`, `3690.HK`, `1810.HK`, `0388.HK`, `1211.HK`, `0941.HK`, `0981.HK`, `9618.HK`, `9888.HK`). Verified across 20 US+HKEX ticker fixtures with 0% cross-ticker contamination.
- **Multi-Horizon House Synthesis (`backend/app/services/horizon.py`):** `combine_horizon_stances()` now synthesizes `why` and `invalidated_if` directly from the highest-weighted aligned specialist analysts rather than emitting generic placeholder strings.
- **Metrics-Driven Chief Strategist Lessons (`backend/app/services/accuracy_resolver.py`):** Added deterministic `build_metrics_lessons()` anchoring calibration rules to Wilson CIs, naive baselines, analyst hit rates (`n >= 5`), conviction overconfidence checks, Brier calibration (`> 0.25`), and US/HK accuracy splits.
- **Provider Flexibility & Spend Safety (`config/settings.py`, `agents/llm_client.py`, `evals/run_backtest.py`):** Added `LLM_PROVIDER=gemini`, `--provider ollama|gemini|deepseek`, `--judge-provider none|ollama|gemini|deepseek`, and a `DISABLE_DEEPSEEK=1` kill-switch verified in unit tests.
- **Repo Polish, CI, Docker & Zero-Cost Demo:** Added `.github/workflows/ci.yml` (root pytest, backend pytest + demo seeder verification, frontend Vitest), `Dockerfile.backend`, `Dockerfile.frontend`, `docker-compose.yml`, `scripts/seed_demo.py`, MIT `LICENSE`, removed stale `scripts/page-original.tsx`, and scrubbed work email from `.env.example`.
