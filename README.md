# Recovering congressional filing dates from redacted reports

Zack Alabadi, Veridion Markets · December 12, 2026

A reproducible extension of the date-recovery experiment in [Nathan Ng's December 8, 2026 post](https://www.citadel.com/careers/career-perspectives/what-do-llms-remember-about-the-markets/) to congressional transaction reports. This repository holds the note, every input, every raw model output, the code, and a verification record. Nothing here needs an API key or a database to check.

**Summary.** We adapted the date-recovery experiment in Nathan Ng's Dec 8, 2026 post to congressional transaction reports filed under the STOCK Act.

- **Primary result.** The primary set is 1,876 reports filed before the models' reported June 2026 training cutoff. The largest model tested placed 5.0% of them within seven days of the filing date (94 of 1,876; 95% CI 3.8 to 6.3).
- **Primary comparison (preregistered).** Removing identifying and descriptive content (member, party, state, asset names and free text) reduced that to 0.6%. The paired difference is 4.4 percentage points [3.2, 5.7]. It stays at 4.4 points in two checks: excluding the 23 primary-set reports flagged for residual date fragments ([3.2, 5.7]), and excluding the 40 pilot reports ([3.2, 5.8]). A post-hoc condition that also removes the asset-class labels gives 4.7 points [3.5, 6.0]. This contrast measures how much the predictions depend on the removed information. It does not separate memorization from ordinary temporal inference.
- **Simulated cutoff.** On a separate paired subset of 556 reports filed between 2023 and May 2026, a simulated-cutoff prompt reduced within-30-day accuracy from 11.2% to 3.4%. With flagged, pilot and near-boundary reports excluded (518 reports), it went from 10.8% to 3.3%.

The documents, prompt and models differ from the post's, so the figures are not comparable with its results.

**What the model saw.** Each report was rendered as text from the fields Veridion extracted from the official House Clerk or Senate eFD record:

- filer, chamber, party, state and district;
- for each transaction line, the ticker, asset name, description, type, amount range and owner.

Party and district come from Veridion's member records rather than from the report itself. Dates were replaced with [DATE] by the published redaction rules. No system message, tools or retrieval were used. Each model, report and condition got one response in a fresh context, ending in a line of the form DATE: YYYY-MM-DD.

**Sample.** The released corpus has 2,182 reports from Veridion's first-party House Clerk and Senate eFD records, limited to reports with a single filing date. It has two parts:

- **Sampled by year:** 1,980 reports, 130 House and 35 Senate per filing year from 2015 to 2026, chosen by a seeded hash.
- **Added after the cutoff:** 202 more, every other such report filed July 1 to Dec 10, 2026 that Veridion held when the corpus was built on Dec 11.

By filing date:

- 1,876 sampled reports were filed before June 2026. These are the primary set.
- 15 were filed in June 2026. They stay in the corpus but are excluded from the analyses.
- 291 were filed from July 1 to Dec 10, 2026: 89 from the sample plus the 202 added.

**Counts versus the preregistration.** `PREREGISTRATION.md` says 200 reports were added after the cutoff and 289 were filed after the cutoff month. Those figures came from a read-only dry run on the morning of Dec 11. The corpus was built that evening with the same, unchanged SQL. By then Veridion had first observed two more House reports filed on Dec 10 (documents 20036867 and 20038015, first observed Dec 11 at 14:11 UTC). One entered the 2026 year sample and moved a later-2026 report into the post-cutoff group; the other joined that group directly. The result is 202 added reports, 291 filed after the cutoff month and 2,182 in total. All three reports involved were filed after June 2026, so neither the primary set (1,876) nor the simulated-cutoff subset (556) changed.

**Conditions.**

- **A (primary):** dates redacted; everything else kept.
- **B:** A with member name, party, state, asset names and free text removed. Each asset becomes "Asset k (asset class)".
- **C:** form fields only (chamber, line count, transaction type, amount range, owner).
- **Simulated cutoff:**
  - **What it is:** A, prefixed with an instruction that the model's training data stops on 2022-12-31, and that it is scored on matching that model rather than on being correct.
  - **Where it ran:** the 556 sampled reports filed January 2023 to May 2026, paired with A.
  - **Caveat:** this prompt changes both the knowledge instruction and the scoring description, so we report the effect of the whole prompt.

**Statistics.**

- **Intervals:** 95% intervals come from a bootstrap that resamples filers with all their reports (2,000 draws). Paired items stay together.
- **Baselines:** each accuracy has a shuffled baseline. It takes the same condition's guesses, draws them at random with replacement, matches them to reports, and averages over 200 rounds. A strict permutation has the same expected value; the independent B2 re-check got 1.68% where we report 1.66%.
- **Invalid answers** count as wrong.
- **What the intervals cover:** there is one response per item, so the intervals reflect the sampling of reports, not variation between generations.

**Preregistration.** The question, sample, primary outcome, primary comparison and the claims we would not make were written and hashed before the first model call, in timestamped commits in Veridion's repository. Two 20-report pilots then informed prompt amendments, all logged before the main run:

1. A database timeout fix.
1. A sentence requiring a specific guess, added after the smallest model declined most pilot prompts. It also told the model that answers are scored by days from the true date.
1. Removal of that scoring clause from the simulated-cutoff condition, where it contradicted the cutoff instruction.

Pilot outputs were discarded. The pilot reports remain in the sample and were asked again in the main run.

**How this differs from the post.**

- **Prompt:** ours required a specific guess and, outside the cutoff condition, said answers are scored by days from the true date. The post's prompt asked for a best guess.
- **Answer format and reasoning:** models wrote a short rationale (about 200 tokens) before the final DATE line. Extended thinking was off for the two smaller models. The largest cannot turn it off and used it on about two-thirds of calls. Size comparisons therefore mix size and settings.
- **Target date:** we predict the government-recorded filing date, not a trade date or a publication date. Periodic transaction reports are generally due within 45 days of a trade, and some are filed late. A model could recognize a trade and still miss the filing date.
- **Unit:** a report sampled evenly by year from 2015, not a news article from 2020 on.
- **Models:** Small, Medium and Large are three sizes of one closed-weight family. The released configuration lists exact model IDs and request settings; each answer records its request time.

**Results.** Condition A, 1,876 reports filed before the cutoff, 299 filers. Counts in parentheses are correct answers out of 1,876.

| Model | Exact | Within 7 days | Within 30 days | Shuffled baseline, 7 / 30 days | Condition B, 7 / 30 days | B's own shuffled baseline, 30 days |
|---|---|---|---|---|---|---|
| Small | 0.1% (1) | 1.7% (32) [1.1, 2.4] | 4.6% (86) [3.6, 5.7] | 0.4% / 1.4% | 0.5% / 1.5% | 1.6% |
| Medium | 0.3% (6) | 2.7% (50) [1.8, 3.6] | 7.9% (148) [6.6, 9.3] | 0.4% / 1.5% | 0.6% / 2.0% | 1.7% |
| Large | 0.4% (7) | 5.0% (94) [3.8, 6.3] | 11.5% (215) [9.8, 13.3] | 0.4% / 1.4% | 0.6% / 2.0% | 1.6% |

Invalid answers on these reports: Small gave 7 in A and 53 in B, Medium gave 2 in A and none in B, and Large gave none.

**Findings.**

- **Primary comparison.**
  - For Large, removing identifying and descriptive content cut 7-day accuracy from 5.0% to 0.6%, a paired difference of 4.4 points [3.2, 5.7].
  - At 30 days, the difference is 9.5 points [7.7, 11.4].
  - Condition C (form fields only) gave 1.6% at 30 days, the same as its own shuffled baseline.
  - Condition B removes several kinds of information at once. It measures their combined effect, not identity or memorization alone.
- **Accuracy across configurations.** Within-30-day accuracy was 4.6%, 7.9% and 11.5% for Small, Medium and Large. Reasoning settings differed, so this does not isolate an effect of size.
- **Simulated cutoff.** On the 556 paired reports:
  - The prompt cut Large's within-30-day accuracy from 11.2% (62 of 556) to 3.4% (19 of 556), a paired drop of 7.7 points [5.0, 10.8], computed from unrounded rates. The prompted condition's own shuffled baseline is 2.1%.
  - Boundary sensitivity: 542 of these reports were filed more than 30 days after the simulated cutoff, that is, after Jan 30, 2023. On them, within-30-day accuracy was 60 of 542 (11.1%) without the prompt and 18 of 542 (3.3%) with it. Correct predictions therefore persist beyond the cutoff boundary.
  - The share of guesses after 2022 fell from 66% to 39% (Small 22%, Medium 36%).
  - These figures describe accuracy and how the guesses are spread. They do not identify where the remaining correct answers come from.
- **Reports filed after the cutoff month.** The 291 reports were filed July 1 to Dec 10, 2026.
  - Large was within 30 days on 3.8% of them, against 1.7% for its own guesses shuffled within that window.
  - It guessed a date after June 2026 on 4.1% of them.
  - For reports filed before the cutoff, no model guessed a date after June 2026.
  - This cohort is defined by the provider's reported cutoff, which we cannot independently verify.
- **Fallback dates.** On the primary set, 67% of Large's guesses and 83% of Small's fall on the 15th of a month. Small put about a fifth of its guesses on 2023-06-15.
- **By year (exploratory).** Large's within-30-day rate peaks for 2021 filings (20.0%). The lowest full year before the cutoff is 2016 (7.9%).

**Checks and limits.**

- **Independent re-check.** A separate re-implementation, run on the saved outputs, reproduced every point estimate. Interval endpoints differ by at most 0.1 points because the bootstrap draws differ. The released scorer reproduces the workflow's tables byte for byte. The post-hoc B2 comparison was also re-implemented independently, with its estimates recorded before our results were opened. All 12 hit counts matched, and the interval endpoints matched when the same random draws were used (`b2/RECHECK-independent.md`).
- **Residual date information.**
  - **What the audit found:** 17 condition-A inputs with date fragments the redaction missed. Examples: "bought on 5/1", two-digit bond maturities, and one URL containing a sequential document ID.
  - **Broader screen:** it flags 26 inputs, 23 in the primary set and 16 in the cutoff subset.
  - **Effect:** excluding those 26 from both A and B leaves the primary difference at 4.4 points [3.2, 5.7]. In the simulated-cutoff subset, excluding the 16 flagged reports from both conditions leaves 540 paired reports. On those, 59 (10.9%) were correct without the prompt and 18 (3.3%) with it, a paired decline of 7.6 points [4.8, 10.6], against a prompted shuffled baseline of 2.0%. Limiting that subset to reports filed more than 30 days after the simulated cutoff leaves 526 reports, at 10.8% and 3.2%. These are sensitivity analyses; the registered results above stand.
  - **What happens next:** the redaction will be tightened before any rerun, and a rerun will be versioned separately.
- **Period cue in condition B.** Veridion's asset-class field is unclassified ("other") for every House row before 2018 and every Senate row through 2019, so B's asset labels could hint at the period. A post-hoc condition, B2, removed those labels for every year (Large only, primary set, not preregistered, GitHub run 49020992999). B2 scored 0.3% within 7 days (5 of 1,876) and 1.4% within 30 days (27), against 0.6% (11) and 2.0% (37) for B. The B2 minus B differences are −0.32 points [−0.71, 0.05] at 7 days and −0.53 [−1.22, 0.16] at 30 days. A minus B2 is 4.7 points [3.5, 6.0] at 7 days and 10.0 [8.3, 12.0] at 30 days. B2's own 30-day shuffled baseline is 1.7%. Both intervals for B2 minus B include zero. Excluding the pilot reports moves none of these figures by more than 0.1 point.
- **Rendering slip in condition A.** The state was repeated in district labels ("CA-CA-31") for 1,546 reports.
- **Scope.** One model family, one response per item, and a corpus built from Veridion's records at one point in time.
- **Pilot overlap.** The 40 reports used in the two pilots stay in the sample.
  - Excluding them leaves the primary difference at 4.4 points [3.2, 5.8] on 1,836 reports.
  - Excluding both pilot and flagged reports gives 4.4 [3.2, 5.7] on 1,814 reports.
  - On the cutoff subset, excluding pilot, flagged and near-boundary reports leaves 518 paired reports, at 10.8% without the prompt and 3.3% with it, a drop of 7.5 points [4.7, 10.6].
- **Verification record.** The original study has 21,306 final answers. Internal verification of those answers found no discrepancies in prompt-hash matching, reported model identifiers or parsing of the saved responses. The post-hoc B2 run adds 1,876 answers, none missing or invalid. The same three checks on them also found no discrepancies (verify-b2.mjs), so 23,182 answers were checked in total. The scorer regenerated the published results byte for byte. This does not validate every extracted field against the government documents. VERIFY.md in the release records:
  - the corpus checksum check;
  - input-to-output matching for the original study's 21,306 answers (recomputed prompt hash, served model, parsed guess), with 0 failures;
  - cohort reconstruction;
  - byte-identical reproduction of the tables;
  - the code version, commands and environment;
  - every sensitivity analysis above.
  The verifier (`verify.mjs`) and sensitivity script (`sensitivity.py`) need no API key or database.

**What it means.** Filing-date recovery was low in absolute terms under the tested configurations. Removing identifying and descriptive content took most of it away. With the asset-class labels also removed in the post-hoc B2 condition, within-30-day accuracy was 1.4%, compared with a 1.7% shuffled baseline. That removal strips both possible recognition cues and the information ordinary temporal inference would use, so it does not separate memorization from inference. Sampled explanations cited members' tenure, asset characteristics and events. We treat these as observations about the outputs, not evidence of mechanism. The simulated-cutoff prompt reduced accuracy and shifted guesses earlier without removing all correct answers. None of this measures inflation in a financial backtest.

## Reproduce it

Requirements: Node 22 and Python 3.10 or later. Standard library only.

```
node test/selftest.mjs                              # redaction self-test
node verify.mjs --config models.example.json        # input-to-output checks on all 21,306 answers; exit 0 = pass
node score.mjs  --config models.example.json        # rebuilds out/results.md and out/results.json
cmp out/results.md published-results.md             # byte-identical
python3 -I sensitivity.py out pilot_ids.json        # sensitivity analyses (matches sensitivity.txt)
node sensitivity/verify-b2.mjs out/corpus.jsonl b2/answers-A-large-B2.jsonl models.example.json
python3 -I sensitivity/compare_b2.py out/corpus.jsonl out/answers-A-large-A.jsonl out/answers-A-large-B.jsonl b2/answers-A-large-B2.jsonl pilot_ids.json
sha256sum -c SHA256SUMS                             # every file in this release
sha256sum -c FROZEN.sha256                          # study files as frozen for the main run
```

## What is here

| Path | Contents |
|---|---|
| `PREREGISTRATION.md`, `FROZEN.sha256` | The question, sample, conditions, primary outcome, claims we would not make, and the three logged deviations; hashes of the study files as frozen for the main run, updated with each logged deviation. |
| `sample.sql`, `build-corpus.mjs` | How the 2,182 reports were drawn from Veridion's first-party House Clerk and Senate eFD records, and how each was rendered as text. |
| `lib/redact.mjs` | Date redaction, condition rendering, prompts and the answer parser. |
| `run-models.mjs`, `models.example.json` | The model runner and the exact model IDs and request settings. |
| `out/corpus.jsonl` | 2,182 reports (SHA-256 `dbba32ecdd14669bf7ef05f7ff48d84811f3ca06478cd60831749fd4e0a98360`), each with its filing date, cohort and government receipt URL. |
| `out/answers-*.jsonl` | All 21,306 raw responses: 3 models × conditions A, B, C and the simulated cutoff, each with its prompt hash and served model ID. |
| `b2/` | The post-hoc B2 condition: 1,876 raw responses, inputs manifest, results and integrity checks. |
| `score.mjs`, `published-results.*` | The offline scorer and the tables it produced in the original run. |
| `verify.mjs`, `verify.json`, `VERIFY.md` | Integrity checks and the full verification record. |
| `sensitivity.py`, `sensitivity.txt`, `sensitivity/` | Sensitivity analyses, including the B2 builder, comparison and checks. |

Model runs used GitHub Actions in Veridion's private repository: run 48880401087 for the study, run 49020992999 for B2. The answers were written by those runs and are unchanged here.

## Use of the data

The reports are public records filed under the Ethics in Government Act and the STOCK Act; each row links to its House Clerk or Senate eFD source. Federal law limits how these reports may be obtained and used, including for most commercial purposes (5 U.S.C. § 13107). This release is for research on model behavior. Model outputs are provided as generated.

## Contact

Corrections and replication results are welcome. Open an issue on this repository.
