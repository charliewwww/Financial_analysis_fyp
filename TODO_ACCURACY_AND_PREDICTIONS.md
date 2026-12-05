# MarketPulse — accuracy and prediction-evaluation TODO

Reviewed 2026-11-27 against the local checkout. File paths are relative to the repo root.

## How the pipeline works today

1. **Fetch** (`workflows/nodes.py` `fetch_node`): RSS news from 8 US feeds plus Google News per ticker (last 7 days), Yahoo prices, technicals (SMA 20/50, RSI, MACD, Bollinger, volume z-score), SEC filings, FRED macro. Articles and filings go into ChromaDB.
2. **Summarize** and **Reflect**: the fast model summarizes up to 25 articles, then judges whether the data is sufficient (it can loop back to Fetch once).
3. **Analyze**: one LLM call per analyst (Value, Momentum, Risk, Supply Chain), using a free-text prompt with RAG context.
4. **Validate**: numbers in the text are checked against prices and technicals, then an LLM grades the reasoning. A failed check triggers one re-analysis, then publishes "with warnings".
5. **Score**: the 0–10 confidence score measures how much data came in, not whether the call is likely to be right.
6. **Extract**: regexes pull signal, conviction, catalyst and risk out of the text into a signal card. Prediction rows are saved with the price at the time.
7. **House verdict** (`backend/app/services/chief_strategist.py`): the fast model reads each analyst's one-liner, catalyst and risk, and returns BUY / SELL / HOLD.
8. **Track record** (`backend/app/services/*_resolver.py`): a scheduler compares stored prices with the price "now" once the call is 7 days old.

What the live database shows today: 13 prediction rows, **0 with a direction**, 0 resolved; 3 house verdicts, 0 resolved.

## Status after the 2026-11-27 implementation

Checked items below are in the local checkout. The API was restarted so the new columns exist on `backend/dev.db`. Five of the 13 stored predictions now have a direction copied from a matching signal card (NVDA). The other eight sit on a TECHNOLOGY sector card, so they were not stamped with that card's signal. None are scored yet: they are still inside the 5-trading-day window (the calls are dated 2026-11-24).

Left open on purpose:

- FRED and SEC keys are still unset. Do not invent them.
- Analysis sampling stays at 1 unless `ANALYSIS_SAMPLES` is 2 or 3.
- The analyst step uses DeepSeek thinking effort high. Summarize and reflect stay off so those stages stay fast.
- The numerical validator still checks prices and technicals, not earnings dates or EPS figures quoted from news.
- There is no learned probability model yet. `probability_up` is whatever the analyst wrote.
- Positioning beyond a best-effort short-interest percent is not wired.
- The backtest CLI accepts tickers and dates. It does not yet score those runs with the Performance page metrics.
- House lessons still include a model summary. A measured hit-rate sentence is written in front of it, including when that model call fails.

---

## 1. Fix first: bugs that stop the track record from working

- [x] **Predictions never get a direction.** `_parse_predictions` (`workflows/nodes.py`) only reads a `## PRICE PREDICTIONS` section with lines like `**NVDA**: BULLISH`. The analysts don't reliably write that, so every row has `ai_direction = NULL` and can never be scored. Fall back to the card's own signal (`extract_signal`) when the section is missing, and move to structured output (see 3.1).
- [x] **Hong Kong tickers can't be parsed.** The ticker regex is `[A-Z]{1,5}`, so `0700.HK` never matches. Accept `\d{4}\.HK` and dotted symbols such as `BRK.B`.
- [x] **The "1-week" outcome isn't one week.** Both resolvers score against the price on whatever day they run, once a call is ≥7 days old. A call checked on day 20 is scored on a 20-day move. Use the historical close at the exact horizon instead (`evals/point_in_time.forward_return` already does this).
- [x] **The resolver may never run.** `IntervalTrigger(hours=24)` first fires 24 hours after the API starts. The API now restarts at every Windows sign-in, so it can go days without running. Run once at startup (`next_run_time=now`) and then daily at a fixed time.
- [x] **The detailed-accuracy view reads the wrong database.** `evals/prediction_stats.py` (behind `/evaluations/accuracy-detailed`) and the Reports page read the legacy `reports.db`, not `backend/dev.db`. Point them at the FastAPI tables.
- [x] **Self-learning lessons ignore the user.** `accuracy_resolver.run_resolution` calls `refresh_chief_lessons(db)` without `user_email`, so lessons are global and the per-user lookup in `generate_verdict` may find nothing.
- [x] **The house verdict's entry price can be stale.** `price_at_verdict` is copied from the newest analyst card's snapshot, which can be hours or days old. Fetch a live price when the verdict is created and store the timestamp.

## 2. Sources: what's missing

- [x] **Hong Kong news.** All 8 RSS feeds are US outlets, and Google News is queried with `hl=en-US&gl=US`. Add `gl=HK` / `zh-HK` Google News queries, HKEXnews announcements, and the company's Chinese name as a keyword. Google News now queries zh-HK and en-HK for .HK tickers. An HKEX announcement feed and a Chinese company-name list are still open.
- [x] **Earnings calendar and surprises.** Next earnings date, last EPS/revenue surprise, guidance changes (`yfinance` `calendar`, `earnings_dates`). A call made 2 days before earnings needs to know that.
- [x] **Analyst estimates and revisions.** Consensus target, rating changes, EPS revisions over the last 30 days (`yfinance` `recommendations`, `upgrades_downgrades`, `eps_trend`). Revisions are among the best-documented short-horizon signals.
- [x] **Benchmark and relative strength.** The stock's return versus SPY / ^HSI and its sector ETF over 1 week, 1 month and 3 months. The analysts currently see absolute moves only.
- [x] **Volatility context.** ATR(14) and 20-day realized volatility, so a "+3% expected move" can be judged against the stock's normal weekly range.
- [ ] **Positioning.** Short interest / days to cover, options put-call ratio and implied volatility, insider transactions (SEC Form 4). Partial only: Yahoo short interest percent when it is present. Put-call, implied vol, and Form 4 are not wired.
- [ ] **Turn on the missing keys.** FRED and SEC are unset, so macro scores 0 and filings are empty; the confidence score is capped by missing data. Add `FRED_API_KEY` and an `SEC_USER_AGENT` in `.env`.
- [x] **Better news handling.** Deduplication is by title only, so the same story from 5 outlets counts as 5. Cluster near-duplicates, weight by source quality, and record each article's publish time relative to the price at fetch.
- [x] **Full article text.** Most RSS entries only carry a headline and a short summary. Fetch the body (with `beautifulsoup4`, already installed) for the top 5–10 articles.

## 3. Analysis: making each analyst more reliable

- [x] **3.1 Structured output instead of regex.** Ask each analyst for a JSON block: `signal`, `conviction`, `probability_up` (0–1), `expected_move_pct`, `horizon_days`, `catalyst`, `risk`, `invalidation_price`. Validate it with the existing Pydantic `SignalCardDraft`. This fixes the empty-direction bug for good and enables the calibration metrics in section 6.
- [x] **One horizon everywhere.** Prompts, predictions and scoring should all say the same thing (for example 5 trading days, plus an optional 20-day call). Today the prompts don't fix a horizon, while scoring assumes one week. The live horizon is 5 trading days. A second 20-day call was not added.
- [x] **A base rate in every prompt.** Give the analyst the stock's historical frequency of up weeks and its typical weekly move. LLMs are badly calibrated without an anchor.
- [ ] **Lower temperature and repeated sampling for the final call.** Run the decision step 3 times at temperature 0.2–0.3 and take the majority. Use the spread as a confidence signal and log disagreement. Off unless ANALYSIS_SAMPLES is 2 or 3. Each extra sample is a paid call.
- [x] **Turn thinking mode on for the analyze step only.** DeepSeek Flash's reasoning mode improves multi-step arguments; keep it off for summarize and reflect to control cost. The analyst call sends `reasoning_effort=high` with thinking enabled, and raises the output budget so the chain of thought does not come back as an empty answer.
- [x] **Analysts work independently.** Don't share RAG hits from earlier analyses of the same ticker across analysts within one board. That anchors them to a previous opinion and reduces the diversity the House verdict relies on.
- [x] **Record the model, prompt version and data snapshot on every card.** Without that you can't tell whether accuracy changed because of a prompt edit or the market.

## 4. Validation and scoring

- [ ] **Separate "evidence quality" from "likely to be right".** The 0–10 score rewards data volume (news count, filings present, macro present). Keep it as data quality, and add a separate **calibrated probability** learned from the track record (see 6).
- [x] **Treat retries as a signal.** A card that only passed after a retry, or was downgraded to "with warnings", should carry a lower weight in the House verdict.
- [ ] **Check claims beyond prices.** `utils/numerical_validator.py` checks prices and technicals. Extend it to earnings dates, EPS figures and percentages quoted from news.
- [x] **Flag thin news.** If more than 80% of articles are generic market news with no ticker mention, cap conviction.

## 5. House verdict

- [x] **Give the Chief Strategist the evidence it is told to weigh.** The prompt says to weight analysts by evidence, but it only receives the one-liner, catalyst and risk. Also pass each card's evidence score, validation status, data sufficiency, card age and expected move.
- [x] **Weight analysts by their own track record.** Once outcomes exist, include each analyst's hit rate and calibration over the last N calls, or compute the verdict as a weighted ensemble and let the LLM explain it.
- [x] **Ignore stale cards.** `generate_verdict` takes the newest card per analyst with no age limit, so a 3-week-old Value card can mix with today's Momentum card. Drop cards older than the horizon.
- [x] **Use the reasoning model, not the fast one.** The final gate runs `call_llm_fast` at temperature 0.2. Use the reasoning model with structured output.
- [x] **Make the verdict testable.** Store `horizon_days`, `probability_up`, an entry price with timestamp, a target and an invalidation (stop) level, so every House call can be scored objectively.
- [x] **An explicit "no edge" outcome.** HOLD currently means both "balanced" and "insufficient data". Split them so the track record doesn't reward abstaining.

## 6. New feature: prediction analysis (performance evaluation)

Goal: a **Performance** page that answers "would following MarketPulse have helped, and when should I trust it?"

### 6.1 Data model

- [x] New table `prediction_outcomes` (or extend `predictions` and `chief_verdicts`) with: Extended the existing predictions and chief_verdicts tables instead of a new outcomes table.
  - `source` (analyst card or house verdict), `agent_id`, `model`, `prompt_version`, `market`
  - `created_at`, `entry_price`, `entry_price_at` (timestamp of the price used)
  - `direction`, `conviction`, `probability_up`, `expected_move_pct`, `horizon_days`
  - `target_price`, `stop_price` (optional)
  - Outcomes per horizon: `close_1d`, `close_5d`, `close_20d`, `return_5d`, `return_20d`
  - `benchmark_ticker` (SPY / ^HSI / sector ETF), `benchmark_return_5d`, `excess_return_5d`
  - `max_favourable_excursion`, `max_adverse_excursion`, `hit_target`, `hit_stop`
  - `resolved_at`, `resolution_status` (pending / resolved / no_data)

### 6.2 Resolution job

- [x] Resolve from historical daily closes at **exact trading-day horizons** (1, 5, 20). Reuse `evals/point_in_time.py`. Never use today's price for an old call. The scored horizon is 5 trading days. 1-day and 20-day windows are not scored.
- [x] Record the benchmark move over the same window, and store excess return.
- [x] Resolve HK names against ^HSI with HK trading days.
- [x] Run at API startup and daily; add a "Resolve now" button for the owner.
- [x] Backfill: re-score the existing rows once directions are fixed (section 1).

### 6.3 Metrics

- [x] **Hit rate** by direction, with a **volatility-adjusted neutral band** instead of the fixed ±2% (for example, NEUTRAL is correct if |move| < 0.5 × the stock's 5-day realized volatility).
- [x] **Average and median excess return** of following each call: long on BULLISH/BUY, short on BEARISH/SELL, flat on NEUTRAL/HOLD.
- [x] **Calibration**: Brier score and a reliability chart (predicted `probability_up` buckets against the actual up-rate). Show whether "conviction 5" really wins more often than "conviction 2".
- [x] **Information coefficient**: rank correlation between `expected_move_pct` and the realized return.
- [x] **Baselines, shown on every chart**: always-bullish, last-week momentum, coin flip, and buy-and-hold the benchmark. A model that can't beat "always bullish" in a rising market has no edge.
- [x] **Statistical significance**: binomial test and Wilson confidence interval on hit rate (the logic in `evals/prediction_stats.py` can be reused), plus a minimum sample size before any number is shown as meaningful (for example, n ≥ 30).
- [x] **Breakdowns**: by analyst, House verdict vs individual analysts, market (US/HK), sector, conviction, signal type, validation status, and evidence score bucket.
- [x] **Paper portfolio**: an equity curve of following House calls with equal weights, plus max drawdown, Sharpe and turnover, net of a simple cost assumption (for example 10 bps per trade).
- [x] **Cost per correct call**: join with the Spend page (tokens → dollars).

### 6.4 UI

- [x] `/performance` page with: headline hit rate against baselines; calibration chart; equity curve against the benchmark; analyst leaderboard; a table of every resolved call that links to its signal card. Calibration is a bucket table and the equity curve is a compact bar, not a chart library.
- [x] On each signal card and in the stock list: a pending/hit/miss badge with the realized return once resolved.
- [x] Filters: date range, market, analyst, horizon.

### 6.5 Backtest harness (to evaluate changes before waiting weeks)

- [x] Generalize `evals/run_backtest.py` (today hard-coded to 3 tickers and 3 dates) into a CLI: `python -m evals.run_backtest --tickers <list> --from <date> --to <date> --every 7d`.
- [ ] Results feed the same metrics as section 6.3, so a prompt or model change can be compared on the same historical windows.
- [x] Keep point-in-time guards (no RAG, no current fundamentals, news only before the cutoff). Note that historical news is limited to what is already in ChromaDB.

### 6.6 Close the loop

- [x] Feed per-analyst calibration back into the House verdict weights (section 5).
- [ ] Generate the Chief Strategist's "lessons" from the metrics above, not from a free-text summary of the last 20 calls.
- [x] Alert when an analyst's rolling hit rate drops below its baseline for N weeks.

---

## Suggested order

1. Section 1 (bugs). Without these, nothing can be measured.
2. 3.1 structured output, plus one fixed horizon.
3. 6.1–6.3 outcome table, resolver and metrics; backfill.
4. 6.4 Performance page.
5. Section 5 House verdict improvements, using the new metrics.
6. Section 2 sources (earnings calendar, estimate revisions and relative strength first).
7. 6.5 backtest harness, to test each later change on history before shipping it.
