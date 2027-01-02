# KaiProofread 2.3.0 — independent contextual language assistance

## Scope

This release adds private, deterministic phrase rewriting in the existing
Review → Rewrite tab. KaiProofread is the default engine, not an external
provider. Improve, More professional, Shorten and Simplify use the same
small, explicitly reviewed equivalence library, with style-specific subsets.
The UI accepts a single-paragraph selection without surrounding whitespace,
shows a diff and requires the user to replace, insert or copy. Stale
previews cannot be applied. The existing undo, track changes and external
provider consent/key workflow is retained. This is not a general neural
paraphraser, summariser or grammar auto-fixer; there may be no suggested
change. Friendly, Expand and Summarise remain explicitly external options.
The shared pure TypeScript SDK and authenticated loopback reference API
(`POST /v1/rewrite`) support up to 6,000 characters of English prose.
SDK/API can preserve multiple lines and exact UTF-16 edit offsets.
Quotes cause abstention; code, links and email spans are masked, numeric
facts and names are checked, and nonmatching text remains unchanged in
the generated preview. The existing editor range-replacement mechanism
may reconstruct formatting within the selected range; review and undo
remain available. No text is transmitted, or billed, by local rewrite.
There is no new provider, model download, storage or server deployment.

## Contextual proofreading and prediction

Four bounded, review-only grammar families (abstaining in sentences touching quoted spans, including multi-sentence quotations) cover professional subject +
perfect auxiliary + adverb (e.g. “the care worker has already went”),
responsible for, comparative than, and a copy of a document. These do not
expand Fix All eligibility. Two intentionally ambiguous care word-choice
cases (content/consent) stay unchanged, to avoid making up a meaning.
Ten two-sided documentation spelling frames rank close rejected-word
candidates only if the active dictionary and existing distance gates
accept them. No new automatic substitutions.

22 authored professional phrase continuations expand deliberate next-word
choices through the existing locale-verified catalogue. UK care, support and
healthcare subject pack: 203 → 273 exact forms (+70), 82 → 113 documentation
review candidates, 121 → 160 acceptance/completion-only forms. The additional
clinical forms are never added as specialist correction candidates.
Some forms already exist in the underlying general dictionaries; these
are pack entries, not a claim of 70 previously unknown unique words.
No changes to the original WordNet, SCOWL, ESDB or CMUdict source licences.
The shared manifest records the changed assets for downstream KaiKeys
integration; this milestone does not upload a native keyboard build.

## Measured evidence

| Targeted fixture | 2.2.9 baseline | 2.3.0 |
|---|---:|---:|
| Contextual grammar component, exact intended finding | 0/16 | 14/16 |
| Authored phrase context first suggestion (active locale verified after upgrade) | 1/12 | 12/12 |
| Four professional rejected-word first suggestions (SDK, same UK dictionary) | 3/4 | 4/4 |
| New context-rule false findings on 22 controls | 0 | 0 |

The fixture `packages/kaiproofread/bench/data/language-2.3.0.json` was frozen
before implementation. These are development/targeted regression cases,
not independent measures of general language accuracy. In particular,
the two clinical-context content/consent examples are deliberately
withheld rather than automatically disambiguated.

Pre-existing broad benchmark (1,248 labelled errors; 18,576 clean words)
was run on 2.2.9 and 2.3.0: identical results, including 59.3% overall
error recall, 24.4% first suggestion, 27.3% top four, 94.2% nonword
recall and 52% nonword first suggestion. Genuine false flags were
3.61 per 1,000 clean words (5.92 including dialect). The 58-case
held-out grammar set remained 89.7% recall, 87.9% exact fix, zero
corrected twins flagged. No broad accuracy uplift claimed.

Local language gate: 75 files, 599 passed, one skipped. Additional
rewrite/provider/routing regression: 31 tests passed. Manifest and
vocabulary count checks pass after regenerating the updated assets.
Tests exercise local preview, no network request, explicit provider
switch, stale selection, fact/quote protection, contextual rules and
language pack separation. Full hosted CI/Native Wry checks required
before production. Physical-device and native keyboard acceptance
remain pending.
