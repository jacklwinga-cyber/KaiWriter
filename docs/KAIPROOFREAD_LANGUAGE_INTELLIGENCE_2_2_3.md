# KaiProofread 2.2.3 — contextual spelling and grammatical word slots

**2 January 2027 · candidate based on verified production 2.2.2**

## Scope

Ordinary dictionary spelling cannot detect many mistakes where the typed word
is itself valid English. This milestone adds bounded grammatical slots for
these real-word confusions, using the existing offline engine rather than a
provider, LLM, or additional data service.

- Recover the preposition *from* after a subject, movement/acquisition verb,
  object where appropriate, and a clearly bounded source complement.
  Also tighten the earlier source rule to preserve constructions such as
  “We received the invoice form the supplier sent yesterday.”
- Separate infinitive *to* from additive/degree *too*. Require an
  infinitive-taking verb and its verbal complement, or a linking verb,
  degree adjective, and infinitive. Exclude adjective/base-verb homographs
  such as *fast*, *light* and *slow*. A transfer verb, direct object and
  recipient complement support *to*.
- Distinguish existential *there* from possessive *their* by subject/verb
  structure or a possessive noun slot.
- Distinguish sequence *then* from *them* and *than* only in an explicit
  first-action / conjunction / second-subject / modal / verb / object frame.
- Preserve literal, punctuation, line and mixed-case boundaries. A
  sentence-initial “Their” is supported only in its narrow existential
  construction. Retain one exact UTF-16 edit and detailed review evidence.
- The standard web grammar checker, existing SDK and local HTTP routes
  use the same implementation. No additions to the automatic-fix allowlist
  or changes to the personal learning model, billing, accepted dictionary,
  prediction ranking, thesaurus ranking, or third-party API contract.

The optional statistical real-word research pass remains opt-in SDK-only.
These grammatical slot rules are independent of it and are visible in the
normal Grammar checks path. No new UI toggle is required.

## Authored challenge (frozen before implementation)

The fixed data in `bench/data/contextual-2.2.3.json` covers 48 annotated
single-word errors, 48 corrected twins and 52 additional clean/ambiguity
and boundary controls.

| Group | 2.2.2 exact first | 2.2.3 exact first |
| --- | ---: | ---: |
| Source form/from | 0/8 | 8/8 |
| Infinitive to/too | 0/8 | 8/8 |
| Degree to/too | 0/6 | 6/6 |
| Recipient to/too | 0/6 | 6/6 |
| There/their | 3/8 | 8/8 |
| Action sequence them/than/then | 0/6 | 6/6 |
| Of/off (existing supported family) | 6/6 | 6/6 |
| Total detected and exact first | 9/48 | 48/48 |
| Control passages flagged | 6/100 | 6/100 |

All six flags are pre-existing: five capitalisation flags at deliberately
broken lines, and one existing uppercase confused-word rule for “OF”.
No new flags were introduced. Separate controls preserve valid relative
clauses, possessive phrases and adjective/verb ambiguity such as “The
plan was to fast to prepare for the test.”

These are authored development cases and do not estimate overall English
accuracy. The high targeted pass count is not a claim of perfect grammar.

## Existing external benchmark

The independent existing PUD/EWT scorecard passed in 82.87 seconds; all
recorded accuracy fields were identical to the 2.2.2 frozen baseline:
3.61 genuine false alarms per 1,000 words, 5.92 including dialect; 59.3%
all-typo recall, 24.4% all-typo top-one, 27.3% all-typo top-four;
94.2% nonword recall, 52.0% nonword top-one. Held-out grammar recall,
corrected-twin false flags and meaning-guard results were unchanged.
The Linux 24,896-word timing was 578 ms on that test runner; this is not
a controlled performance comparison.

A separate direct comparison of the 2.2.2 and 2.2.3
`context-spell-*` findings on the existing 300/700 PUD and 300/755 EWT
development/held-out partitions returned zero findings for both engines
in all four partitions. This is evidence of no added errors on these texts,
not evidence of increased independent real-word coverage. Keep broader
statistical review opt-in until a permissioned, independently labelled
business-writing and keyboard corpus shows useful recall at high precision.

## Release verification and follow-up

The existing local service accepts the improvements through its unchanged
context and proofread routes, with review-only evidence and unchanged
automatic preview. The ordinary web Grammar settings control these findings.
No new endpoint, network requirement, telemetry, model download or paid
provider is introduced. Final language test/build results are recorded in
the pull request.

Next, focus separately on independent real-word and severe-typo coverage,
sentence-aware predictive ranking, and contextual synonyms. Use the
same regression fixtures when porting to KaiKeys; no native iPhone
or TestFlight update is implied by Linux/web SDK verification.
