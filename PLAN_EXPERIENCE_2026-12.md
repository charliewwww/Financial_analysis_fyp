# MarketPulse experience plan (December 2026)

Scope: Charlie's five asks. Signal by horizon, a parallel "Scan all", white-box statistics, pipeline and retrieval (RAG) accuracy, and the scan experience.
Evidence comes from the local database `backend/dev.db` (366 runs, 339 cards, 343 predictions), the Chroma store, and the code as of 2026-12-05.
This is a plan only. Nothing here is implemented yet.

---

## 0. What the data says (read this first)

| Finding | Evidence | Effect |
|---|---|---|
| "Scan all" runs one stock at a time from the browser | `OvernightContext.tsx` triggers a run, waits for all 4 analysts (polls every 4 s, 15 min cap), then moves on | 92 favourites take hours, even though the API can run 48 workers |
| The model queue lets only 3 calls in at once | `LLM_MAX_CONCURRENCY=3` (default). The four analysts of one stock all call the model together, and a high-thinking call can take minutes | 9 runs failed with "The model queue was full", **all in the analyst step**. This came with the high-thinking change and needs fixing first |
| Almost every run fetches twice and analyses twice | 266 of 327 recent runs fetched twice; 319 of 327 ran the analyst twice | Roughly double the time and cost of every card |
| Reflect calls the data "insufficient" 233 times and "marginal" 93 times | 286 of 326 cards had 0 to 4 articles. The rule is 2 articles per ticker per fetch (`MIN_PER_TICKER = 2`) | That triggers the refetch, but the refetch rarely finds more |
| The number check fails on nearly every card | All 339 cards end "PASSED WITH WARNINGS". Example: PANW margin claimed 27.2 vs actual 3.65 (different margin types); revenue "$19M" vs 12.45B (parse error) | Forces the second analyst pass and makes the warning meaningless |
| Retrieval pulls other companies' news | 279 of 339 cards sit in sector "general". Retrieval filters by `sector_id`, so a CRWD query returned RXRX and Cameco stories; one article came back 4 times; similarity 0.25 to 0.43 | The analysts get off-topic context |
| No filings in retrieval | Filings collection = 0 (no `SEC_EDGAR_EMAIL`) | Long-term calls have no filing evidence |
| Signals are mostly NEUTRAL with low conviction | NEUTRAL 241, BEARISH 84, BULLISH 14. Conviction 2: 222, conviction 3: 115 | Not a usable "buy or not" answer |
| The NEUTRAL band is too wide | NVDA NEUTRAL scored **correct** against an 8.08% drop. The band is half of `realized_vol_5d`, which stored 18.94, so the band was ±9.47% | Track record flatters NEUTRAL calls |
| Per-stage timing is thrown away | `pipeline_runs.node_executions` stores node names only; the card's `raw_pipeline_state` drops `node_executions` | The bottleneck can't be measured afterwards |

Run health: 340 completed, 26 failed (14 server restarts, 9 queue full, 3 stopped as stale). Run time: p50 154 s, p90 320 s, max 434 s.

---

## 1. Signal by horizon (short / medium / long)

**Problem.** One 5-day direction plus a conviction of 1 to 5. Nothing says "good buy for the next year but not this week".

**Proposal.**
1. Extend the analysts' structured JSON contract with a `horizons` block:
   ```json
   "horizons": {
     "short":  {"window": "5 trading days", "stance": "BUY|HOLD|AVOID|NO_EDGE", "conviction": 1-5, "why": "...", "invalidated_if": "..."},
     "medium": {"window": "1-3 months", ...},
     "long":   {"window": "6-12 months", ...}
   }
   ```
2. Give each horizon its own evidence, so the three calls are not one call copied three times:
   - Short: price action, momentum, RSI, catalysts this week, news tone.
   - Medium: earnings date, estimate revisions, relative strength vs the benchmark, 50-day vs 200-day trend.
   - Long: valuation (forward P/E and growth), margins, free cash flow, balance sheet, sector position. Filings would help once `SEC_EDGAR_EMAIL` is set.
   The Value analyst weighs most on long, Momentum on short, and Risk and Supply Chain on medium. The house verdict combines them per horizon using each analyst's track record **for that horizon**.
3. UI: a three-row "Buy / Hold / Avoid by horizon" card at the top of the ticker page and as three small badges on the list board (S / M / L). NO_EDGE shows as grey "No clear call", not as Hold.
4. Scoring: store one prediction per horizon (`horizon_days` = 5, 63, 252) and resolve each on its own close. The `/performance` page gets a horizon filter. Medium and long results take months to arrive, so the page should label them "pending" clearly.
5. Fix the NEUTRAL band before trusting any of this: cap the band (for example at most 3% for 5 days, scaled by √days for longer windows) and check the volatility input. 18.9 for NVDA is about 8.5% daily volatility, roughly twice what is plausible. Rescore the 13 resolved rows.

**Done means:** every new card has three horizon calls with reasons; the board shows S/M/L badges; `/performance` scores each horizon separately.

---

## 2. Parallel "Scan all"

**Problem.** The browser loop scans one stock, waits for all four analysts, then starts the next. A stock takes about 2.5 to 5 minutes, so the whole list takes hours, and it stops if the tab closes.

**Proposal, in order.**
1. **Fix the model queue (urgent).** Raise `LLM_MAX_CONCURRENCY` for DeepSeek (for example 24; DeepSeek allows far more) and make waiting for a slot a visible "waiting" state with no hard 90-second failure. Keep the 20-minute stale-run guard as the backstop.
2. **Run the scan on the server.** Add `POST /api/v1/pipeline/batches` taking the ticker list. The server queues `stocks × 4` runs with a concurrency limit (for example 8 stocks at a time, which is 32 runs). It returns a `batch_id`. The page polls `GET /batches/{id}` for counts, ETA, spend and failures. The existing `/runs/sector-fanout` code is the starting point.
3. **Fetch once per stock, not four times.** All four analysts of a stock currently fetch the same news and prices separately. Fetch once, cache for the batch (for example 30 minutes), and let the analysts reuse it.
4. **Stop the double passes** (see section 4): no refetch when the shortfall can't be fixed, and no second analyst pass on unreliable number-check warnings.
5. **Limits:** a batch of 92 stocks is 368 runs, so the daily quota (25) and the active-run cap (60) need a batch exemption or a per-batch allowance. The admin account is exempt from the quota today.

**Expected time.** 92 stocks × 4 analysts with about 24 calls at once and the double passes removed: about 15 to 25 minutes, down from hours. Cost per stock also drops by about 40% to 50%.

**Done means:** "Scan all" on 92 favourites finishes in under 30 minutes, survives closing the tab, and loses no runs to the model queue.

---

## 3. White box: statistics for every run

**Problem.** Cards show a result, but not where time, tokens and evidence went. The node timing exists while a run is going and is then thrown away.

**Proposal.**
1. **New table `run_stage_metrics`**, one row per stage per run: `run_id, ticker, agent, stage, attempt, started_at, ended_at, duration_ms, slot_wait_ms, prompt_tokens, completion_tokens, reasoning_tokens, model, thinking_effort, finish_reason, retries, outcome (ok|fallback|error), error_class`.
2. **New table `run_stats`**, one row per run:
   - news: articles fetched by source (Google News, general RSS, Finnhub), kept after dedup, kept after the age filter, relevance tag mix (ticker / keyword), share with a body vs headline only;
   - retrieval: hits by collection, top and mean similarity, how many hits are for the same ticker, how many duplicates were dropped;
   - loops: data sufficiency verdict, refetch count, re-analyse count, validation status, number-check pass / fail / unchecked counts;
   - outcome: signal, conviction per horizon, house verdict, total time, total cost.
3. Keep `node_executions` (with timing) in the card's `raw_pipeline_state` too, so old cards can be inspected.
4. **A `/observability` page** (operators), with charts:
   - time per stage (p50 and p90 box plot) and slot wait over time;
   - cost per stage and per analyst;
   - failure causes by day;
   - refetch and re-analyse rate;
   - articles per card and the share that are on-ticker;
   - retrieval hit quality (same-ticker share, similarity distribution);
   - accuracy by analyst, horizon, sector, conviction and news coverage; calibration (stated conviction vs actual hit rate).
5. **CSV export** of both tables for your own analysis in pandas or Excel.

**Done means:** for any run you can see each stage's time, tokens, retries and evidence counts; the page answers "which stage is slowest" and "does more news mean better calls".

---

## 4. Pipeline and retrieval (RAG) accuracy

**Is retrieval working as intended? No.** It runs and returns hits, but they are mostly not about the stock.

**Fixes.**
1. **Filter by ticker, not sector.** Store `tickers` metadata on every news and analysis chunk (the fetcher already tags `relevance: ticker:XYZ`) and query `where ticker == XYZ`, falling back to the sector only for named sectors, never for "general".
2. **Drop weak and duplicate hits.** Dedup by article link and title hash (not only document id), require similarity of at least about 0.45, and cap past analyses at 2 hits so the model's own old opinions don't anchor the new call.
3. **Re-tag the 844 "general" news chunks** with tickers in a one-off migration.
4. **Filings:** set `SEC_EDGAR_EMAIL` (your choice; I won't invent one) so the filings collection fills. Long-term calls need it.
5. **Small retrieval test set:** 20 tickers × 5 questions, scoring the share of hits for the right ticker and the share of duplicates. It runs in CI so retrieval can't quietly get worse.

**Other accuracy fixes found.**
6. **Number check:** compare like with like. Only flag a margin when the type matches (gross / operating / net), and fix revenue parsing ("$19M" was compared with 12.45B). Mark anything it can't match as "unchecked", not failed. Only a confident mismatch on price or recent change should trigger a second analyst pass.
7. **Reflect:** judge sufficiency on the data the analyst actually needs (price, technicals, fundamentals) as well as the article count. Allow at most one refetch, and only if it widens the search (company name, longer window). Raise `MIN_PER_TICKER` to 5 with a company-name Google News query.
8. **NEUTRAL scoring:** fix the band (section 1, step 5).

**Done means:** a CRWD query returns CRWD material; re-analyse rate falls under 20%; the test set reports same-ticker precision above 0.8.

---

## 5. Scan experience ("Scan all" on My list)

**What's wrong today.**
- The page says "one stock at a time", and that's literally how it works.
- Closing the tab pauses the scan. It only resumes when the page opens again.
- A failed run just shows up as a failure. There is no list of what failed or why, and no "retry failed".
- It rescans stocks that were scanned an hour ago, and pays for them again.
- There's no ETA, and no digest when the scan finishes.

**Proposal.**
1. A **batch panel**: "37 of 92 done · 4 failed · about 9 min left · $0.83 so far", a live grid of stocks (queued / running / done / failed with the reason), and **Retry failed** and **Cancel** buttons.
2. A **"Skip stocks scanned in the last N hours"** toggle (default 12 h) with the saving shown before you start.
3. A **pre-flight line**: number of stocks and runs, estimated time and cost, and a warning if a quota or cap would stop it partway.
4. A **finish digest**: a sortable table of the new S / M / L calls, what changed since the last scan (upgrades and downgrades first), and the top movers by conviction. Optionally a Slack DM when it finishes.
5. The scan state lives on the server (section 2), so any tab or device shows the same progress.

**Done means:** you start "Scan all", close the laptop lid, come back and see a finished digest with what changed.

---

## Suggested order

| Step | Work | Why first | Size |
|---|---|---|---|
| 1 | Raise the model-queue limit and remove the 90 s failure | It's failing runs today | Small |
| 2 | Number-check and reflect fixes (stop double passes) | Halves time and cost of every later step | Medium |
| 3 | Retrieval by ticker, dedup, similarity floor | Better evidence for every call | Medium |
| 4 | Stage metrics and run stats tables | Lets us measure steps 5 to 7 | Medium |
| 5 | Server-side batch scan, shared fetch, batch panel | The 2-hour wait | Large |
| 6 | Horizon calls plus NEUTRAL band fix | The "good buy for long / medium / short" answer | Large |
| 7 | `/observability` charts, CSV, finish digest | Reporting on top of step 4 | Medium |

Not financial advice: the horizon calls are model output scored on history, and the page should say so.
