# Verification record: run 48880401087

Produced 2026-12-12T01:49Z from the saved outputs alone. No API key, database access or new model calls were used.

## Code and inputs

- Code: the study ran from `research/llm-memory` in Veridion's private repository at merge commit `3d64195` (GitHub Actions run 48880401087). The code files in this release are that directory's files; `FROZEN.sha256` lists the study files' hashes as frozen for the main run, updated with each deviation logged in `PREREGISTRATION.md`.
- Corpus: `corpus.jsonl`, SHA-256 `dbba32ecdd14669bf7ef05f7ff48d84811f3ca06478cd60831749fd4e0a98360`. This matches `corpus.manifest.json`.
- Answers: 12 files, 3 models × 4 conditions. Their checksums are in `SHA256SUMS`.
- Environment: Node v22.23.5, Python 3.10.12, Linux. The scorer and verifier use only the standard library.

## Commands

```
node verify.mjs --config models.example.json  # prints the checks; exit 0 = all pass (saved as verify.json)
node score.mjs  --config models.example.json  # regenerates out/results.md and out/results.json
cmp out/results.md published-results.md       # byte-identical
python3 -I sensitivity.py out pilot_ids.json  # sensitivity analyses below
```

## Results

- **Corpus checksum:** matches the manifest.
- **Cohort reconstruction:**
  - 2,182 reports in total: 1,980 stratified and 202 census.
  - 1,876 before June 2026, 15 in June 2026 (excluded) and 291 from July 1, 2026.
  - 556 in the simulated-cutoff condition.
  - The preregistration's 200 and 289 came from a dry run before two Dec 10 House reports (20036867, 20038015) were first observed on Dec 11; the unchanged SQL then gave 202 and 291. The primary set and the cutoff subset are unaffected. README.md has the detail.
- **Input-to-output matching:** for all 21,306 final answers (3 models × (3 × 2,182 + 556)), each of these holds:
  - the prompt hash recomputed from the corpus text matches the stored hash;
  - the served model equals the configured model;
  - the stored guess equals the date parsed from the raw answer.
  - There are 0 failures and 0 transport errors.
- **Tables:** `score.mjs` regenerates `results.md` byte for byte.
- **Independent re-implementation:** a separate script, sharing no code with `score.mjs`, reproduced every headline point estimate. Bootstrap interval endpoints differed by at most 0.1 points because the random draws differ.

## Sensitivity analyses (Large; filer-clustered bootstrap, 2,000 draws, seed 20261211)

Flag rules for residual date information are in `sensitivity.py`:

- slash dates;
- two-digit maturities after a coupon or "DUE";
- digits joined to [DATE];
- URLs.

These rules flag 26 inputs. Pilot reports are the 40 reports used in the two 20-report pilots (`pilot_ids.json`).

### Primary comparison (A − B, within 7 days)

| Subset | n | A | B | A − B |
|---|---|---|---|---|
| All (registered) | 1,876 | 94 (5.01%) | 11 (0.59%) | 4.4 [3.2, 5.7] |
| Excluding flagged | 1,853 | 4.96% | | 4.37 [3.17, 5.67] |
| Excluding pilot | 1,836 | 92 (5.01%) | 11 (0.60%) | 4.41 [3.18, 5.76] |
| Excluding pilot and flagged | 1,814 | 90 (4.96%) | 11 (0.61%) | 4.36 [3.16, 5.72] |

### Simulated cutoff (within 30 days, without → with prompt)

| Subset | n | Without | With | Drop | Prompted shuffled baseline |
|---|---|---|---|---|---|
| All (registered) | 556 | 62 (11.2%) | 19 (3.4%) | 7.7 [5.0, 10.8] | 2.1% |
| Excluding flagged | 540 | 59 (10.9%) | 18 (3.3%) | 7.6 [4.8, 10.6] | 2.0% |
| Filed after Jan 30, 2023 | 542 | 60 (11.1%) | 18 (3.3%) | 7.7 [5.0, 10.7] | 2.0% |
| Flagged and boundary excluded | 526 | 57 (10.8%) | 17 (3.2%) | 7.6 [4.8, 10.6] | 2.0% |
| Pilot, flagged and boundary excluded | 518 | 56 (10.8%) | 17 (3.3%) | 7.5 [4.7, 10.6] | 1.9% |

The full output is in `sensitivity.txt`; the verifier's output is in `verify.json`.

## Post-hoc condition B2 (not preregistered): run 49020992999

Added 2026-12-12 after external review. B2 is condition B with the asset-class label removed from every asset line (`Asset 3 (equity)` becomes `Asset 3`), for the Large model on the 1,876-report primary set of the same frozen corpus, with the same runner and settings. It ran from merge commit `48c174e`.

- **Inputs:** `sensitivity/make-b2-corpus.mjs` checks the study corpus hash, then rewrites `text_B` for the primary set. All 1,876 items changed. B2 corpus SHA-256 `9b523110be71e0901563b78a15d8eaea49a51d24011e26518daac7c5090bb20d` (`b2/b2-manifest.json`).
- **Artifact:** `sensitivity-b2.zip`, SHA-256 `f0e9f540662d3c7561a3611cf9bfceaaff96f306273fd87e4a3ae4ae127834b4`, matching GitHub's artifact digest.
- **Input-to-output matching** (`sensitivity/verify-b2.mjs`, written after the run to apply the three checks above): for all 1,876 B2 answers,
  - the prompt hash recomputed from the rebuilt B2 text matches the stored hash;
  - the served model equals the configured model;
  - the stored guess equals the date parsed from the raw answer.
  - There are 0 missing answers, 0 invalid answers, 0 transport errors and 0 failures (`b2/verify-b2.json`).
- **Total checked:** 21,306 original answers plus 1,876 B2 answers, 23,182 in all.
- **Comparison:** `sensitivity/compare_b2.py`, re-run locally from the saved outputs, reproduces the workflow's `b2/b2-results.json` exactly.
- **Independent re-check** (`b2/RECHECK-independent.md`): a separate implementation recorded its estimates before opening `b2-results.json` or `compare_b2.py`.
  - All 12 hit counts and both quality counts matched.
  - 1,876 of 1,876 B2 prompt hashes matched.
  - Four 30-day interval endpoints differed by 0.13 to 0.16 points because the random draws differ. Using the reference's draws reproduced all 24 endpoints.
  - It noted two scoring-rule differences in `compare_b2.py`, which affected zero reports in this run: missing B2 items are dropped before scoring, and non-padded dates are accepted.

```
node sensitivity/verify-b2.mjs out/corpus.jsonl b2/answers-A-large-B2.jsonl models.example.json
python3 -I sensitivity/compare_b2.py out/corpus.jsonl out/answers-A-large-A.jsonl out/answers-A-large-B.jsonl b2/answers-A-large-B2.jsonl pilot_ids.json
```

| Large, primary set (n = 1,876) | Within 7 days | Within 30 days |
|---|---|---|
| A | 94 (5.01%) | 215 (11.46%) |
| B | 11 (0.59%) | 37 (1.97%) |
| B2 | 5 (0.27%) | 27 (1.44%) |
| A − B | 4.42 [3.17, 5.72] | 9.49 [7.71, 11.52] |
| A − B2 | 4.74 [3.53, 6.04] | 10.02 [8.28, 11.98] |
| B2 − B | −0.32 [−0.71, 0.05] | −0.53 [−1.22, 0.16] |

B2's own 30-day shuffled baseline is 1.66%. Excluding the 40 pilot reports (n = 1,836) moves no figure above by more than 0.1 point.
