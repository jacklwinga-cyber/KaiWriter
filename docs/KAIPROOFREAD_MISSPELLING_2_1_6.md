# KaiProofread 2.1.6 — independent misspelling detection

Date: 1 January 2027. Base: verified production 2.1.5, main commit
`ede4db39761a97eab5e25aef423ec870ad39ca4d`.

## Changes

- A distinct contextual, review-only word-choice family recognises 11 narrowly
  bounded constructions: source from/form, document form/from, degree quiet/quite,
  quiet places, loose physical fittings, waste disposal, waist circumference,
  office stationery, stationary objects, brake components and rest breaks.
  These use sentence context rather than rejecting valid dictionary words.
  They appear in full proofreading/grammar, not in dictionary-only spelling.
- Recover a three-part missing-space token where no credible two-part split or
  single-edit alternative exists and both adjacent pairs have strong local
  corpus evidence. All parts must be accepted by the selected dictionary.
- Recover a unique two-part split supported by an exact existing authored
  four-word phrase continuation, with dictionary confirmation; no network.
- Recognise sentence-initial joined words only when the following text is
  ordinary lowercase prose, there is no repeated/name evidence, the split
  is uniquely supported and a conflicting one-edit candidate does not exist.
- Compound recognition is per occurrence, not stored as acceptance of an
  isolated token in a shared spelling cache. Valid hyphenated compounds no
  longer hide an invalid standalone component, including across chunks.

No new external API, dependency, lexicon licence, model, data collection,
automatic correction eligibility, or change to the default prediction API.
The feature uses the local dictionary and existing local statistical data.

## Recorded before/after results

The original 36-case challenge was recorded and run on 2.1.5 before
implementation. The five capitalised joined-word cases were measured
before the capitalised split enhancement. These are mechanism-focused
authored examples, **not an independent estimate of general accuracy**.

| Measure | Before | 2.1.6 |
| --- | ---: | ---: |
| Real-word contextual misspellings (first choice) | 0/16 | 16/16 |
| Nonword cases detected | 20/20 | 20/20 |
| Nonword first choice | 19/20 | 20/20 |
| Sentence-initial missing-space first choice | 0/5 | 5/5 |
| False flags on corrected and clean UK controls | 0/66 | 0/67 |
| Prior professional challenge first choice | 68/70 | 68/70 |
| Prior professional challenge top four | 69/70 | 69/70 |
| Prior professional controls falsely flagged | 0/90 | 0/90 |

The broader frozen PUD/EWT and grammar benchmark showed **no regression
and no demonstrated overall accuracy gain**:

| Measure | 2.1.5 | 2.1.6 |
| --- | ---: | ---: |
| Nonword detection (556 errors) | 94.2% | 94.2% |
| Nonword first-choice accuracy | 51.8% | 51.8% |
| All typo detection (1,248 labels) | 59.3% | 59.3% |
| All typo first choice | 24.4% | 24.4% |
| All typo top four | 27.2% | 27.2% |
| Genuine false alarms per 1,000 clean words | 3.61 | 3.61 |
| Total flags per 1,000 including dialect | 5.92 | 5.92 |
| Held-out grammar recall | 89.7% | 89.7% |
| Held-out grammar exact first-three fix | 87.9% | 87.9% |
| Held-out corrected twins flagged | 0 | 0 |

The saved benchmark baseline has not been weakened. On the Linux
benchmark machine, the 24,896-word document took 540 ms, versus 438 ms
in the previous recorded run; concurrency/machine load was not controlled,
so do not claim a speed improvement. A 360-word passage took 17.9 ms.
There is still substantial room to improve broad first-choice and
real-word detection. A newly labelled, independent UK professional corpus
and a controlled latency retest are priority follow-ups.

## Verification and release limits

- Language gate: 42 test files, 511 passed, one pre-existing skip.
- All 19 local HTTP API tests passed, including the new contextual, split-recovery and no-auto-edit test.
- Production web build passed; the built-bundle secret scan found no secrets in 362 files.
- New contextual findings are not eligible for Fix All; split recovery is
  review-only; explicit personal dictionary words, protected literals and names
  remain protected. Compound-cache tests cover both occurrence orders and
  shared caches across chunks.
- Manifest and public rules data report 2.1.6. The rules JSON exports existing
  lists only, not the new TypeScript pattern implementation. KaiKeys native
  code must explicitly port the mechanism, verify the new JSON fixture
  (`packages/kaiproofread/bench/data/misspelling-2.1.6.json`), and test the iPhone
  before claiming parity. No native release or live typing rollout in this
  milestone. Preserve the current automatic correction safeguards.
- Production remains on 2.1.5 until the candidate passes release review.
