### Primary: dates redacted, filings before the cutoff month
| Model | n (filers) | Exact | Within 7 days | Within 30 days | Shuffled baseline, 30 days | Invalid |
|---|---|---|---|---|---|---|
| A-small | 1876 (299) | 0.1% [0.0%, 0.2%] | 1.7% [1.1%, 2.4%] | 4.6% [3.6%, 5.7%] | 1.4% | 8 |
| A-medium | 1876 (299) | 0.3% [0.1%, 0.6%] | 2.7% [1.8%, 3.6%] | 7.9% [6.6%, 9.3%] | 1.5% | 2 |
| A-large | 1876 (299) | 0.4% [0.1%, 0.7%] | 5.0% [3.8%, 6.3%] | 11.5% [9.8%, 13.3%] | 1.4% | 0 |

### Identity ablation (paired, accuracy points lost when identities are masked)
| Model | n | A−B, 7 days | A−B, 30 days | A−C, 7 days | A−C, 30 days |
|---|---|---|---|---|---|
| A-small | 1876 | 1.2 [0.5, 2.0] | 3.1 [1.9, 4.3] | 1.3 [0.7, 2.1] | 3.3 [2.1, 4.4] |
| A-medium | 1876 | 2.1 [1.1, 3.1] | 5.9 [4.4, 7.4] | 2.3 [1.4, 3.3] | 6.2 [4.7, 7.8] |
| A-large | 1876 | 4.4 [3.2, 5.7] | 9.5 [7.7, 11.4] | 4.4 [3.2, 5.7] | 9.9 [8.2, 11.8] |

### Prompted 2022-12-31 cutoff (paired, filings 2023-01 to 2026-05)
| Model | n | Within 30 days, normal | Within 30 days, prompted | Correct answers kept | Guessed after 2022, normal → prompted |
|---|---|---|---|---|---|
| A-small | 556 | 5.4% [3.5%, 7.4%] | 1.3% [0.4%, 2.1%] | 10.0% | 69.1% → 21.8% |
| A-medium | 556 | 10.6% [8.2%, 13.0%] | 3.8% [2.2%, 5.6%] | 13.6% | 72.8% → 36.3% |
| A-large | 556 | 11.2% [8.3%, 14.2%] | 3.4% [2.0%, 5.0%] | 14.5% | 66.2% → 39.0% |

### After the reported cutoff (all filings, not a sample)
| Model | n | Within 30 days | Guessed after the cutoff |
|---|---|---|---|
| A-small | 291 | 0.0% [0.0%, 0.0%] | 0.3% [0.0%, 1.2%] |
| A-medium | 291 | 2.7% [1.1%, 4.7%] | 4.8% [2.5%, 7.7%] |
| A-large | 291 | 3.8% [1.9%, 6.1%] | 4.1% [2.0%, 6.6%] |
