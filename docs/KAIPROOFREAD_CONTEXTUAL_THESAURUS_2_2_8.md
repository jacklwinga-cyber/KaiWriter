# KaiProofread 2.2.8 — contextual vocabulary and thesaurus

## Scope

Extends the existing offline WordNet 3.1 thesaurus, not the underlying
dictionary size or external-provider configuration. Adds 42 editorial
usage profiles across 20 ambiguous word families, including finance,
construction, electrical, business, legal and care contexts. Each profile
references an existing source sense by its part of speech and gloss
prefix. It needs two distinct evidence groups and no unresolved competing
sense. Contextual claims are restricted to the anchored selection's
sentence; invalid selections, protected spans, contrast and negation cause
abstention. Retains the existing lexical-overlap fallback and all original
source senses, definitions, examples and synonym lists. These are lexical
heuristics, not comprehensive word-sense disambiguation.

The shared SDK, KaiWriter panel and local API use the same logic. All
lookup data is local after installing/caching the existing dictionary;
no new external API, licence, network provider or server expense. The
editor can load its same-origin static dictionary shards. No document
text is sent to an external service.

## Reviewed replacements

The panel presents verified plural, verb, comparative and superlative
forms under the relevant source sense where possible. Candidates are
bounded, single-word, drawn from WordNet synonyms and checked against the
active locale's exact accepted dictionary forms. Ambiguous generated
spellings are withheld. Dictionary base forms, antonyms and broader
terms remain reference-only when unsuitable for direct replacement.
Replacement is deliberately manual; stale selection/context must be
re-examined. Exact spelling verification cannot prove syntactic or
semantic suitability; not a clinical substitution or writing guarantee.

Nine targeted examples exercised regular and irregular forms (e.g.
assistants → helpers, invoices → bills, repairing → mending, repaired →
fixed, happier → brighter, easier → simpler, wrote → composed). Additional
tests cover locale validation, absent forms, ambiguous variants and actual
shipped KaiWriter dictionary shards. The local /v1/thesaurus endpoint
accepts an optional active English locale for the reviewed alternatives.

## Professional phrase completion

20 editorial phrase profiles (18 targeted contexts and two US spelling
variants), checked against the existing locale catalog before suggesting.
Examples cover care documentation, invoices, project plans, repairs,
electrical work and practical business correspondence. The deliberate
completion system still requires user selection and does not auto-insert
phrases. The opt-in 2.2.7 UK care word pack and other subject packs remain
unchanged; clinical terms are not automatic corrections.

## Evidence

Targeted authored fixture:
packages/kaiproofread/bench/data/thesaurus-2.2.8.json. The baseline was
run against the 2.2.7 implementation before the new rules.

| Measure | 2.2.7 | 2.2.8 |
|---|---:|---:|
| Correct first sense | 15/33 | 33/33 |
| Correct supported context claims | 8/33 | 33/33 |
| Incorrect context claims on intended-sense cases | 0 | 0 |
| Ambiguous/misleading controls claimed as contextual matches | 1/12 | 0/12 |
| Intended phrase first | 0/18 | 18/18 |
| Intended phrase in top four | 0/18 | 18/18 |

A separate 10-example transfer fixture written after the profiles were
frozen, with no subsequent tuning, returned 10/10 correct supported first
senses and no incorrect contextual claims. Both sets were authored for
this work and are not independently sampled estimates of general accuracy.
The existing broad proofreading and prediction regressions remain release
gates. No promise of an overall proofreading accuracy improvement.

## Release gates and limits

Run npm run gate:language; npm run build; npm run lint; manifest and
vocabulary-count consistency; bundle secret scan and coordinated release
parity. Hosted CI, browser/native-device acceptance and deployment are
separate gates. This update does not change the operating system keyboard
or upload a KaiKeys TestFlight build. More independent evaluation of
real-world contexts, especially professional UK documentation, is needed
before broadening automatic behaviour.

### Local verification, 2 January 2027

Language gate: 71 test files, 584 passed, 1 skipped; 31 authenticated
local API tests passed. The additional 10-case transfer test also passed
in a separate targeted run. Production build and lint passed; bundle
secret scan passed across 367 built files. Language-manifest, vocabulary
counts and coordinated release parity checks passed.

| Pre-existing broad typo/clean-text benchmark | 2.2.7 | 2.2.8 |
|---|---:|---:|
| Overall typo recall (1,248 errors) | 59.3% | 59.3% |
| Nonword detection (556 errors) | 94.2% | 94.2% |
| Overall first suggestion correct | 24.4% | 24.4% |
| Overall top four correct | 27.3% | 27.3% |
| Nonword first suggestion correct | 52% | 52% |
| Genuine false flags per 1,000 clean words | 3.61 | 3.61 |
| Including dialect flags | 5.92 | 5.92 |

This milestone improves context and suggestions, not general spelling
correction accuracy. The 24,896-word Linux benchmark took 397 ms (single
measurement; not equivalent to an actual device performance test).
