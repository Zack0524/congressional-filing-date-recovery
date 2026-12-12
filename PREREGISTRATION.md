# Preregistration: dating redacted congressional trading filings

Written 2026-12-11, before any model was called. Everything below is fixed. Any later change is listed under "Deviations" with its reason, and the original text stays.

## Question

How accurately can frozen language models recover the government filing date of a congressional periodic transaction report when every date is removed? How much of that accuracy depends on recognizable identities (the member, the assets)? How does an instruction to act as if knowledge ended on 2022-12-31 change it?

This extends the dating protocol in N. Ng, "What Do LLMs Remember About the Markets?" (Citadel GQS, 2026-12-08) from news articles to primary government filings. It is not an exact replication: the corpus, the models and the date being predicted all differ.

## Population and sample

**Population.** STOCK Act periodic transaction reports that Veridion serves from the House Clerk and the Senate eFD system (`public.disclosure_api_v1_rows`). Reports from commercial feeds are excluded. This is the accessible archive. The Senate keeps reports online for six years after a senator leaves, so older Senate filings over-represent longer-serving and recently departed senators.

**Stratified cohort.** 130 House and 35 Senate reports per filing year, 2015 through 2026-12-10, 1,980 in total. Within each year the draw is ordered by `md5(source:document_id:vtib-20261211)`, as set in `sample.sql`.

**Census cohort.** Every remaining report filed 2026-07-01 through 2026-12-10 (200 reports). Together with the stratified reports from the same period, that is all 289 reports after the reported cutoff.

**Label.** The government filing date recorded on the served rows. Only reports with a single filing date are used. Amendments are not flagged separately in the served rows; this is a stated limitation.

## Conditions (the same filing is shown to the same model in each)

| Arm | What the model sees | Items |
|---|---|---|
| A (primary) | Filer, chamber, party, state; up to 40 transaction lines (type, asset, ticker, description, amount range, owner), with every date redacted by `lib/redact.mjs` | all |
| B | As A, with identities masked: no name, party or state; each distinct asset becomes "Asset k" with only its asset class; free text removed | all |
| C | Form fields only: chamber, line count, and transaction type, amount range and owner per line | all |
| cutoff | Text A, plus an instruction to answer as a model whose training data stops on 2022-12-31 | stratified reports filed 2023-01-01 to 2026-05-31 (556) |

**Settings.**

- Each item is one fresh request: no tools, search, retrieval or system prompt.
- Thinking is off, or at the lowest level the model allows:
  - A-small: thinking disabled.
  - A-medium: no up-front thinking.
  - A-large: low effort; its thinking cannot be disabled.
- No temperature is set.
- Only rate limits, timeouts and server errors are retried, at most 6 times.
- Unparseable answers count as wrong and are reported.

**Models.** Three sizes of one model family, each with a published reliable knowledge cutoff of June 2026. They are labelled A-small, A-medium and A-large. The served model identifier returned by each response is recorded.

## Outcomes

**Primary outcome.**

- *Metric:* A-large, arm A, share of stratified reports filed before 2026-06-01 whose guessed date is within 7 days of the filing date.
- *Interval:* 95% percentile interval from a bootstrap that resamples filers with all their filings (2,000 draws, seed 20261211).
- *Baseline:* reported next to a shuffled-guess baseline built from the model's own guess distribution.

**Primary comparison.**

- *Metric:* A-large, paired difference in within-7-day accuracy between arm A and arm B on the same reports.
- *Interval:* same filer-clustered interval as the primary outcome.

**Secondary analyses** are reported in full, whatever they show:

1. Exact and within-30-day accuracy for every model and arm.
2. The A minus C difference.
3. The prompted cutoff, paired with arm A on the same 556 reports:
   - within-30-day accuracy;
   - the share of A-correct answers that stay correct;
   - the share of guesses after 2022-12-31.
4. Reports after the reported cutoff (all 289): within-30-day accuracy, and the share guessed on or after 2026-07-01.
5. Within-30-day accuracy by filing year.
6. Invalid outputs, and the five most frequent guessed dates.

**Exclusions.** Reports filed in June 2026 are left out of both the before-cutoff and after-cutoff groups, because the reported cutoff is a month, not a day.

## What will not be claimed

- That a correct date shows a filing was in the training data, or that a wrong date shows it was not.
- Any "contamination rate", or any estimate of how much a trading backtest is overstated.
- Any ranking against the 58% / 85% / 91% news results, since corpus, target and period all differ.
- That masking, prompting, receipts or point-in-time retrieval make historical LLM backtests safe.
- Any interest in, use of, or endorsement by Citadel.

## Frozen inputs

- The SHA-256 of every study file at preregistration is listed in `FROZEN.sha256`, in this folder.
- The corpus build records the SHA-256 of `sample.sql`, of `lib/redact.mjs` and of the corpus itself in `out/corpus.manifest.json`.

## Release

The release contains:

- the redacted inputs exactly as sent;
- labels and government receipt URLs;
- raw model outputs;
- scoring code that reproduces every number offline, with no API key.

The code license and the use terms for the filing content are stated separately. Before anything is published, counsel checks the release against the commercial-use restriction on congressional disclosure reports.

## Deviations

1. **2026-12-11, before any model was called.**
   - *What happened:* the first corpus build (run 48717541163) stopped at the database's 2-minute statement limit. It had read the served view twice.
   - *What changed:*
     - `sample.sql` now reads the view once, through a materialized step. The filter, ordering, seed and selected reports are unchanged. A read-only check on 2026-12-11 returned the same 1,980 stratified reports (25,022 lines) and 200 census reports (2,713 lines).
     - `build-corpus.mjs` now sets read-only and a 10-minute limit inside the transaction (`BEGIN READ ONLY; SET LOCAL statement_timeout`). A pooled connection ignores the settings the session was opened with, so they could not be relied on there.
   - *Effect:* no change to the question, sample, conditions, outcomes or analysis. `FROZEN.sha256` was regenerated in the same commit.
2. **2026-12-11, after a 20-filing pilot and before the study run.**
   - *What happened:* the pilot was run 48720769726, the first 20 items per arm, all 2015 House reports. Its outputs are not study data and are not reported as results. A-small declined to give a date in 13 of 20 arm-A prompts and in all 20 arm-B and arm-C prompts, typically saying a date would be "a fabrication". A-medium and A-large answered every prompt.
   - *What changed:* the source protocol forces a year, month and day answer. The prompt in `lib/redact.mjs` now adds one sentence: a specific guess is required even when unsure, and answers are scored only by distance in days.
   - *Effect:* the wording applies identically to every model and arm. Nothing else changed. `FROZEN.sha256` was regenerated in the same commit. Answers that still decline are counted as invalid, as preregistered, and reported per model and arm.
3. **2026-12-11, after a second 20-filing pilot and before the study run.**
   - *What happened:* the second pilot (run 48874833632, not study data) confirmed the fix. Out of 20 prompts per arm, A-small gave no invalid answers in arms A, C and cutoff, and one in arm B; the other models gave none. Reviewing the prompts against the source protocol turned up a contradiction. The cutoff arm wraps the dating prompt, so Deviation 2's clause ("scored only by how many days they are from the true filing date") also reached the cutoff arm. That arm is told it is scored on matching the simulated model, "not on whether it is correct". The extra clause pushes the model toward the true date and would weaken the prompted-cutoff test.
   - *What changed:* the cutoff arm keeps the required-guess sentence but drops the true-date scoring clause. Arms A, B and C are unchanged from Deviation 2. `test/selftest.mjs` now checks both prompts, including that the cutoff prompt never mentions the true filing date.
   - *Effect:* the cutoff arm's instruction is internally consistent, as in the source protocol. `FROZEN.sha256` was regenerated in the same commit.
