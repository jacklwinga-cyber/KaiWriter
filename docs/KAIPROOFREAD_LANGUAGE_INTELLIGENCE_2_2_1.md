# KaiProofread 2.2.1 — contextual clause repair and prefix efficiency

**2 January 2027 · release candidate based on KaiProofread 2.2.0**

## Scope

Strengthen independent, offline English grammar assistance. This is a targeted
release, not a new general-purpose language model. The same engine provides
the web editor and authenticated local SDK service with exact UTF-16 ranges,
one proposed correction and review-only context evidence.

- Correct function-word slips only in constrained professional constructions:
  "Thank you for you patience", "Please provide you details", and question
  openings "Were can I..." / "Where you able to...". The latter might have
  intended a location question; it explicitly asks the writer to review.
- Restore a missing form of *be* when a sentence begins with a subject pronoun
  and a distinctive progressive/adjectival complement ("We waiting for the
  delivery", "I interested in the proposal").
- Restore missing *to* in constrained infinitive and gerund constructions
  ("We would like confirm the appointment", "I look forward hearing from you").
- Expand the bounded "bear in mind" / "bear with me/us" construction.
- Narrow an existing ambiguous "affect of" confusion rule: *affect* is a valid
  noun describing emotional expression. Require an explicit impact phrase or
  a clearly non-clinical cause. Preserve legitimate psychiatric/literary terms.
- Avoid building/sorting the next-word candidate pool during contextual prefix
  lookup. Prefix queries already enumerate the matching dictionary range; the
  unused pool added work but did not determine their rank. Preserve the exact
  word, personal/remembered words, accepted locale and all existing ranking.

No additions to the automatic fix allowlist, vocabulary files, dependency list,
network calls or public API surface. Two attempted ranking changes were
rejected: a balanced-bigram spelling rerank made no changes in the 118
dictionary-rejected development typos evaluated; suppressing weak bigram
evidence reduced prefix retrieval in all four corpus slices. Neither change
is shipped. Do not claim a general spelling accuracy or vocabulary-size uplift.

## Frozen contextual regression challenge

The original 50-case fixture and 39 additional controls were created before
implementation. All 50 corrected twins were checked as well. The two ambiguous
possessive cases stay in the denominator deliberately: "I appreciate you
understanding" can be legitimate, and "Please send you contact details" may
have intended a different object construction. Abstention is safer.

| Measure | 2.2.0 | 2.2.1 |
|---|---:|---:|
| Detection / exact first suggestion | 4/50 | 48/50 |
| Possessive function words | 0/10 | 8/10 |
| Where/were questions | 0/8 | 8/8 |
| Missing auxiliary | 0/12 | 12/12 |
| Missing linking word | 0/12 | 12/12 |
| Word choice | 4/8 | 8/8 |
| Flagged clean/control sentences | 5/89 | 2/89 |

The two remaining flagged controls have intentionally broken line boundaries
and the existing capitalisation check flags them. No new control flags were
introduced; three pre-existing false flags on legitimate uses of *affect*
were removed. This is an authored challenge: not independent overall
precision or recall. The broad external scorecard remains the release gate.

## Repeatable predictive completion evaluation

A new fixed PUD/EWT test scores the observed next word after two or three typed
letters, on distinct positions with up to four preceding words. The position
parity selects two versus three letters; all scored positions, including
unavailable catalog entries and exact shorter words, remain in the denominator.
The test records development (first 300 sentences) and held-out slices and
requires top-one and top-three results at least as high as the measured 2.2.0
baseline in each of the eight strata. Exact typed words are intentionally
retained first; this measure is not the same as either spelling or next-word
accuracy. No ranking parameters were altered after the weaker experimental
approach was rejected.

## Native handoff

A shared local API regression covers the new corrections, protected literals,
the noun *affect*, correct offsets and non-automatic application. KaiKeys must
use these same semantics and fixture if ported to its native engine. Linux
SDK and web pass results are not evidence of a new iOS build or on-device
latency; native implementation, real iPhone testing and TestFlight remain
separate work.

## Final local measurements

The optimized prefix path reproduced the complete baseline counts, not merely
the aggregate accuracy: 9,734 two-letter positions (1,170 top-one, 3,651
top-three), and 9,193 three-letter positions (2,775 top-one, 5,586 top-three).
Availability and all per-corpus/per-partition results were identical.

The combined language run passed 542 tests, skipped one and hit the existing
120-second external-benchmark timeout. The benchmark then passed in isolation
in 81.51 seconds. Every non-timing field of that scorecard was identical to
2.2.0: 3.61 genuine false alarms per 1,000 correct words, 5.92 corrections
including dialect flags; 59.3% all-typo recall, 24.4% all-typo first choice,
94.2% nonword recall, and 52.0% nonword first choice. The approximately
24,896-word document was checked in 833 ms on the Linux test runner (536 ms
in the previous run, which is not a controlled device-latency comparison).
No overall accuracy or speed uplift is claimed from these measurements.
