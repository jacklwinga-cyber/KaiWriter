# KaiProofread 2.1.4 — independent spelling ranking and personal vocabulary
1 January 2027 · Incremental draft candidate for PR #158. Base: verified remote 2.1.3 commit `7e6e1de4026fd9701733ba816855a24957fe4bd8` (same tree as locally tested prior candidate). Prior 2.1.3 GitHub CI and native Wry recovery checks passed. Keep the existing branch; do not deploy or merge automatically.

## What changed

1. **Corpus frequency rather than only broad spell-list tiers.** Add 40,000 compact unigram tiers and 50,000 bigram tiers from the pinned, attributed SymSpell data. They influence the order of existing dictionary-proposed/confirmed candidates, not word acceptance. The frequency boost is capped at 0.60 weighted typing-distance units. Known contractions and familiar missing spaces retain the previous preference; capitalized/name ranking is unchanged. Data are lazy-indexed and processed on-device. See [provenance and reproduction](KAIPROOFREAD_FREQUENCY_DATA.md).
2. **Two-sided context for uncertain spellings.** The ranker uses immediate preceding and following words inside a clause, only when a unique, close candidate has substantially stronger observed pair support (10 quantized tiers) and is within two edits and 0.5 weighted cost of the original top candidate. It never crosses sentence punctuation, newlines, masked literals or compounds; missing corpus entries mean lack of evidence, not an invalid construction. Existing curated phrase ranking remains first. For the same slip `fom`, “complete the fom before leaving” ranks `form`, while “delivered fom the warehouse” ranks `from`.
3. **Personal vocabulary.** A user-approved lowercase word of 5–40 letters can be offered for a unique one-edit misspelling sharing its first two letters. It must be in the accepted personal dictionary, not merely an add-on or a frequency table. It cannot displace a close primary dictionary suggestion; those choices remain review-only. No invented inflections or automatic addition from typing. Direct Add to dictionary actions prevent case-insensitive duplicates, notify the user about limit/save failures, and continue using existing workspace backup and ownership controls. Existing explicit correction memory is reused in other local text boxes, without adding retention of text from those boxes.
4. **Compatibility.** Shared SDK, real web spell/document-worker and local API use frequency ranking; API contract unchanged. Personal candidate recovery is exposed via the SDK/worker, not introduced as a new remote API field. Existing Fix All rule eligibility and preview autocorrection's curated list are unchanged.

## Historical benchmark (existing fixed EWT/PUD and grammar data)

Same worker path and scoring as prior version. Data and thresholds were not fitted to these labels. A full gate subsequently passed the strengthened saved baseline.

| Measure | 2.1.3 | 2.1.4 |
| --- | ---: | ---: |
| Non-word spelling detection (556 annotated non-word slips) | 94.2% | 94.2% |
| Non-word top-1 correction | 49.5% | 51.8% |
| All-typo detection (1,248 slips) | 59.3% | 59.3% |
| All-typo top-1 correction | 23.3% | 24.4% |
| All-typo top-4 correction | 26.6% | 27.2% |
| Genuine false alarms per 1,000 correct words | 3.61 | 3.61 |
| Corrections per 1,000 incl. other-dialect spellings | 5.92 | 5.92 |
| Historical grammar held-out recall | 89.7% | 89.7% |
| Historical grammar held-out exact fix | 87.9% | 87.9% |
| Corrected twins/controls with grammar/punctuation flags | 0/88 | 0/88 |

The historical 60% non-word top-1 target is **not met**. The baseline file updates only the three improved spelling ranking values; no accuracy floor was lowered.

## Authored professional vocabulary challenge

Two original UK workplace sets were frozen before implementing 2.1.4 and scored with the same real British dictionary worker before and after. They are development challenges, neither independently labelled nor blind.

- `professional-spelling-2027-01.json` SHA-256 `6d94486dda5a7018a81f3b091b3f337b024ed31ad575bb9168d92e066cd6c289`.
- `spelling-ambiguity-2027-01.json` SHA-256 `95c5b6cf3d754f3e556dba837b74f1c802fdf9a2f4a68482c36a81e739872dd7`.

| Measure | Before | After |
| --- | ---: | ---: |
| Detected | 69/70 | 69/70 |
| Correct first suggestion | 64/70 (91.4%) | 68/70 (97.1%) |
| Correct in first four | 68/70 | 69/70 |
| Correct sentences/protected controls flagged | 0/90 | 0/90 |

Remaining examples: “payed” in a financial context is a real-word error (also legitimate in nautical context) and still abstains; “counsl” meaning “council” is second, behind “counsel”. The 40k/50k counts refer to frequency evidence, **not** new distinct accepted words or proof of the 500,000 vocabulary goal.

## Safety, size and performance
- Both pinned upstream Git blob SHA-1 digests verified; generator reproduced both local TypeScript outputs byte-for-byte (SHA-256).
- Manifest verifies source digests, shared 2.1.4 version and platform budget tests. Corpus sources total approximately 911 KB uncompressed; they are included in the local engine, not a runtime download from an external provider.
- The initial benchmark measured about 753 ms for the 24,896-word warm document, versus 400 ms reported for the previous turn's benchmark; this is a single Linux measurement from different runs, not a device-matched comparison. Ranking has real extra memory/CPU cost; a physical Mac/iPhone performance check is still needed. The final version skips distance calculations when no contextual winner exists.
- New rules/candidates are suggestions only. No new third-party runtime API, network text transfer, neural model, dependency or paid account.
- Local verification: 36 language test files, 493 passed, one skipped; API 17/17; TypeScript, changed-file lint, deterministic data regeneration and manifest integrity passed.

## Next priority
Measure new, independently labelled UK writing; strengthen recovery/ranking for the remaining 8.2-percentage-point top-1 gap, and address contextual real-word slips without raising false alarms. Evaluate performance on Mac and iPhone. Then integrate validated ranking and personal learning into the native KaiKeys package with a real TestFlight review. No native code, TestFlight, production deployment, provider/billing or cloud changes in this milestone.

Additional application checks: writing tools and workspace backup fixtures/coverage passed (3 files, 28 tests). Production Vite build passed; existing oversized-chunk/dynamic-import warnings remain, and the grammar chunk is now approximately 1.02 MB minified (393 KB gzip). Budget verification passed, but this is a measurable payload tradeoff and should be profiled on real devices before promotion.
