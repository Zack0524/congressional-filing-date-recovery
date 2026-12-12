> **About this file.** This is an independent re-check of the post-hoc B2 result. Its author wrote a separate implementation and recorded its estimates before opening `b2/b2-results.json` or `sensitivity/compare_b2.py`. It is copied below the line from Veridion's private repository (commit `d675b8b`). Links that point to the private repository will not open publicly. The files they reference are in this repository:
> - `pilot_ids.json`
> - `lib/redact.mjs`
> - `sensitivity/compare_b2.py`
> - `b2/`

---

# Does removing asset classes change filing-date accuracy?

**Independent B2 re-check · post-hoc, not preregistered · 2026-12-12**

At 30 days, the model dated **27 of 1,876 reports** correctly without asset classes (B2), compared with **37** when the classes remained visible (B). That is a difference of **−0.533 percentage points**. The 95% interval spans zero [−1.210, +0.111]. Both windows give the same conclusion with or without the pilot reports. The data leave the direction of the asset-class effect uncertain.

A shows the date-redacted filing text. B masks the filer and asset identities but retains asset classes. B2 removes just those class labels from B. The target is the **filing date**. All differences below are in percentage points, with the first condition minus the second.

## Primary set

**1,876 reports from 299 filers.** The source corpus contains 2,182 reports. I selected `cohort == "stratified"` and `filed_date < "2026-06-01"`.

| Window | A hits (%) | B hits (%) | B2 hits (%) | A−B [95% CI] | A−B2 [95% CI] | B2−B [95% CI] |
|:---|---:|---:|---:|---:|---:|---:|
| ±7 days | 94 (5.011%) | 11 (0.586%) | 5 (0.267%) | +4.424 [+3.212, +5.726] | +4.744 [+3.497, +6.039] | −0.320 [−0.702, +0.046] |
| ±30 days | 215 (11.461%) | 37 (1.972%) | 27 (1.439%) | +9.488 [+7.626, +11.358] | +10.021 [+8.147, +11.850] | −0.533 [−1.210, +0.111] |

## Excluding the pilots

All 40 distinct IDs in the union of [the `abc` and `cutoff` pilot lists](https://github.com/Zack0524/veridion-markets/blob/48c174e1aac4c5385acd001b0d101e54cc272da3/research/llm-memory/results/run-48880401087/pilot_ids.json) were present. Removing them leaves **1,836 reports from 297 filers**.

| Window | A hits (%) | B hits (%) | B2 hits (%) | A−B [95% CI] | A−B2 [95% CI] | B2−B [95% CI] |
|:---|---:|---:|---:|---:|---:|---:|
| ±7 days | 92 (5.011%) | 11 (0.599%) | 5 (0.272%) | +4.412 [+3.203, +5.791] | +4.739 [+3.543, +6.104] | −0.327 [−0.705, +0.001] |
| ±30 days | 210 (11.438%) | 37 (2.015%) | 27 (1.471%) | +9.423 [+7.614, +11.342] | +9.967 [+8.116, +11.930] | −0.545 [−1.227, +0.108] |

## Shuffled B2 baseline

I independently permuted all 1,876 valid B2 guesses across the primary reports in corpus order 200 times (seed `20261214`). The mean 30-day hit rate was **1.682%** (6,309 hits over 375,200 comparisons, 31.545 hits per shuffle). The observed B2 rate was **1.439%**. This comparison is descriptive.

## Input and prompt verification

- [Study run 48880401087](https://github.com/Zack0524/veridion-markets/actions/runs/48880401087) supplied `corpus` and `answers-A-large`. The SHA-256 of `corpus.jsonl` matched the requested value and the source hash in the B2 manifest, `dbba32ecdd14669bf7ef05f7ff48d84811f3ca06478cd60831749fd4e0a98360`.
- [B2 run 49020992999](https://github.com/Zack0524/veridion-markets/actions/runs/49020992999) supplied `sensitivity-b2`. Its `b2-manifest.json` records `b2_corpus_sha256` as `9b523110be71e0901563b78a15d8eaea49a51d24011e26518daac7c5090bb20d`. Each of the three downloaded ZIPs matched its GitHub artifact digest.
- **B2 had 0 missing and 0 invalid answers.** Each primary report had exactly one B2 answer, with no extra B2 IDs. A and B also had no missing or invalid answers in the primary set.
- I rebuilt B2 from each original `text_B` by deleting only the space and parenthesized class following a numbered `Asset k` in an asset field. This removed 13,746 suffixes across all 1,876 reports. I passed each rebuilt text to the frozen [`datingPrompt()`](https://github.com/Zack0524/veridion-markets/blob/48c174e1aac4c5385acd001b0d101e54cc272da3/research/llm-memory/lib/redact.mjs#L129) and hashed the UTF-8 prompt. **1,876 of 1,876** hashes matched the recorded B2 `prompt_sha256`. A and B each matched 1,876 of 1,876 as well.

## Scoring and uncertainty

I kept the last answer line per `item_id`. No answer file had duplicate IDs. A hit required no error, a valid calendar date in `YYYY-MM-DD` format and an absolute distance from the filing date of at most 7 or 30 days, inclusive. Missing and invalid answers count as misses. Independent JavaScript and Python counts agreed across both cohorts, both windows and all three conditions.

For each cohort I sorted the distinct `member_id` values, then sampled as many filers as the cohort contained, with replacement, for 2,000 draws. Each selected filer contributed all their reports on every selection. Within a draw I used the same reports for A, B and B2, divided each paired hit difference by that draw's report count, and multiplied by 100. Brackets show the 2.5th and 97.5th percentiles with linear interpolation. I used NumPy 2.0.2 PCG64 with seeds `20261212` for the primary set and `20261213` after pilot exclusion.

I saved the independent estimates at 2026-12-12 20:40:42 UTC before consulting the reference results. The SHA-256 of that calculation output is `3961f92e068aea0d538932042dc30e4aba3a7ba0b61d7ae35afd2ccac13ea5bd`. This re-check used stored answers only, with no model calls or database access.

## Comparison with the archived results

The [independent report](https://github.com/Zack0524/veridion-markets/commit/708e78509ab226561819877d43b412ae56791908) was committed before I opened `b2-results.json` or inspected the [reference code](https://github.com/Zack0524/veridion-markets/blob/48c174e1aac4c5385acd001b0d101e54cc272da3/research/llm-memory/sensitivity/compare_b2.py). Both cohort sizes, both B2 quality counts and **all 12 hit counts matched exactly**. All 12 hit rates and 12 paired differences matched at the reference file’s two-decimal precision.

**Four of 24 confidence interval endpoints differed by more than 0.1 percentage point.** All four were 30-day bounds. I compared the unrounded independent estimates with the values stored in the JSON. The last column is independent minus reference, in percentage points.

| Cohort | 30-day bound | Independent | Reference | Difference |
|:---|:---|---:|---:|---:|
| Primary | A−B upper | 11.358 | 11.52 | −0.162 |
| Primary | A−B2 lower | 8.147 | 8.28 | −0.133 |
| Primary | A−B2 upper | 11.850 | 11.98 | −0.130 |
| Pilots excluded | A−B2 lower | 8.116 | 8.26 | −0.144 |

**Why the bounds differ.** The reference uses Python `random.Random(20261211)`, filers in first-appearance order and sorted draw positions 50 and 1,950 (zero-based). I applied those settings to my independently computed per-filer hit counts. That reproduced **all 24 endpoints** at the published precision. The original independent intervals above remain unchanged. Both calculations put zero inside all four B2−B intervals.

**What “shuffled” means here.** Each independent permutation uses every guess once. The reference draws with replacement, so some guesses can repeat while others drop out. Its primary baseline is 1.66%, compared with 1.682% here, a difference of +0.022 percentage points. A supplemental permutation check after excluding pilots gave 1.688% (same seed, 200 permutations) versus 1.68% in the file. Replaying the reference scheme with seed `7` reproduced both stored baselines. Neither difference exceeds the threshold.

The reference drops missing B2 items before scoring and accepts some non-padded dates. All primary items in this run had valid, error-free, zero-padded guesses in all three conditions, so those differences in the scoring rules affected **zero** reports. Future re-checks should retain the full denominator and strict date validation.
