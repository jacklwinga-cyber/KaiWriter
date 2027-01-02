# KaiProofread 2.2.0 — contextual corrections and prediction

**2 January 2027 · candidate based on deployed 2.1.9**

## Release scope

This milestone strengthens the shared offline engine instead of creating another
provider integration. It does not train or deploy a new neural model, expand the
accepted-word count, add a subscription, or change the existing fix-all allowlist.

- Missing-apostrophe repair uses grammatical slots (subject, negative auxiliary,
  base verb, participle or complement). Ambiguous sentence-initial “Ill” and
  “Id” require a compatible predicate. Uppercase labels, code and URL spans
  remain protected. The shared contextual findings are review-only. The web
  editor does not let a generic spelling suggestion displace a specific
  same-span contextual correction.
- Explicit word suggestions in KaiWriter accept one to four preceding words.
  The local catalog combines the longest authored phrase, supported corpus
  continuations and dictionary-backed common-word ranking. Completed words,
  personal words, remembered selections and enabled dictionary packs retain
  their precedence. No suggestion inserts itself into the document.
- Authenticated local `/v1/next` and `/v1/predict` support optional boolean
  `contextualRank: true` with up to four adjacent words (120 characters). The
  original options and modes are retained. For example:
  `{"previous":"please let me","language":"en-GB","contextualRank":true}`.
  Existing static vocabulary files and licensed corpus tables are reused;
  no typed context is sent to a third party.
- An experimental `contextualWordReviewFindings` SDK function and opt-in
  `proofread` option evaluate two-sided word-choice evidence. A close edit,
  strong support on both sides, low support for the typed word, a unique
  candidate and dictionary acceptance are required. This is a research-only
  review aid, not a default checker, UI setting or new HTTP route.

## Measured evaluation

The 38 labelled contraction cases and 70 clean/ambiguity controls were frozen
before changes. On the web language worker, the baseline found 36/38 and ranked
35/38 first. The candidate finds 38/38 and ranks 38/38 first. The only flagged
control in both versions is the pre-existing line-breaking case
`I cant\nattend the meeting.` (two existing findings). The authored cases are
a regression challenge, not an estimate of general English accuracy.

Next-word scoring on identical adjacent word positions in the existing PUD
(15,159 positions) and EWT (16,809 positions) sets, including abstentions:

| Metric | 2.1.9 | 2.2.0 |
|---|---:|---:|
| Offers any next word | 22,739/31,968 (71.13%) | 25,704/31,968 (80.41%) |
| Exact top 1 | 3,284/31,968 (10.27%) | 3,736/31,968 (11.69%) |
| Exact top 3 | 4,930/31,968 (15.42%) | 5,843/31,968 (18.28%) |

The ranking uses a local corpus and authored phrases, not a trained model.
Many alternative predictions could be grammatically valid; the metric measures
the observed next word, not subjective quality. The test demands improvement
on each corpus, including abstentions. PUD and EWT are existing evaluation
data, not new independently collected UK trade writing.

An exploratory gap-filling approach reduced top-three retrieval on 27,544
positions from 5,497 (19.96%) to 4,554 (16.53%); it was rejected and is not
part of this release.

The optional SDK real-word research pass returned 1 suggestion on 1,000 clean
PUD sentences, and 3 suggestions on 1,055 EWT sentences (2 match existing
annotations, 1 remains unlabelled/unmatched). On the held-out slices alone:
0 flags on 700 PUD sentences, and 2 flags with one exact annotated correction
on 755 EWT sentences. The yield is too low to expose this as an end-user
feature or claim an overall accuracy uplift. No new automatic edits.

The broad proofreading scorecard in the initial candidate retained 3.61
genuine false alarms per 1,000 clean words (5.92 including dialect flags),
59.3% all-typo recall, 24.4% all-typo first-choice accuracy, 94.2% nonword
recall and 52.0% nonword first-choice accuracy. The full language gate checks
these metrics again and retains existing thresholds.

## Next evidence gate

Collect independently labelled, permissioned UK business prose and real typing
errors (including KaiKeys submissions only with explicit consent). Measure
real-word error precision/recall separately from spelling, compare prefix
and next-word ranking on untouched data, and track device latency/memory.
Use the shared fixtures to port and validate native behavior in KaiKeys;
a passing Linux SDK gate does not imply a shipped or verified iOS build.
No external API is required for the scope of this milestone.
