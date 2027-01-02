# KaiProofread 2.2.9 — adaptive vocabulary and correction intelligence

## User-facing behaviour

This milestone builds on 2.2.8's offline thesaurus and vocabulary work.
The core local catalogue now supports quantifier-aware completion for 68
originally curated, ordinary count-noun families. An exact supported form
is still first in neutral context; a clearly bounded number cue ("a",
"each", "two", "several") can favour the appropriate singular or plural.
Candidates must exist in the active locale dictionary and match the typed
prefix. Multiple competing count families, invalid context and following
words cause the number heuristic to abstain. No spelling is accepted
by the table itself. Supported word forms outrank contradictory
completion memory; explicit same-prefix personal dictionary words are
preserved. The local SDK and authenticated prediction endpoint use the
same locale-verified catalogue path.

Examples: a sweeten → sweetener; two sweeten → sweeteners; an invo →
invoice; several invo → invoices. The panel still shows alternatives for
review, and never inserts a prediction automatically.

Four additional two-sided collocation frames cover advice/advise and
affect/effect. Three narrow, explicit review-only word-choice patterns
catch suitable real-word mistakes. A unique dictionary-verified spelling
frame retains its leading suggestion even if a previous correction choice
would rank another word first. No new autocorrect eligibility is added.
Other established spelling, context and name-protection rules remain
unchanged.

## Personal learning

In Writing Tools → Personal dictionary → What KaiWriter remembers, there
is an optional checkbox: **Also remember accepted words as I type
(optional)**. It is off by default; the existing explicit-learning
setting must also be on. The thesaurus Word suggestions panel also
offers **Remember** for a verified displayed word without replacing text.

An editor update must be a single space insertion at a collapsed caret
following a complete plain lowercase English word of 6–30 letters.
The exact word must be accepted in the active local dictionary.
Programmatic bulk changes, paste, undo/redo, collaboration, tracked-delete,
code/link nodes and composing input are excluded by the editor's
update/selection guards. No surrounding sentence or context is persisted
or transmitted. Only static same-origin vocabulary shards are loaded,
as before; they can be saved for offline use. If a shard is unavailable,
the word is not learned. The app never adds typed words to the personal
spelling-acceptance list. It stores at most 100 passive entries within
the existing 200-completion limit, with explicit choices taking
precedence and provenance marked "Typed". Repeated typed words are
rate-limited. Disable learning, forget individual entries, or clear the
memory in the existing dictionary panel. In-flight verification cannot
resave a word after forgetting, clearing or changing workspace/consent.
Existing backup memory schema is backward compatible; restore does not
enable passive learning. User words remain private to the workspace/device,
except when the user explicitly exports a backup.

## Targeted regression evidence

Frozen authored fixture: packages/kaiproofread/bench/data/adaptive-2.2.9.json.
The baseline was recorded on 2.2.8 before the new rules.

| Targeted measure | 2.2.8 baseline | 2.2.9 |
|---|---:|---:|
| First spelling suggestion correct | 11/12 | 12/12 |
| Intended spelling in top four | 12/12 | 12/12 |
| Correct singular/plural first despite conflicting remembered form | 0/12 | 12/12 |
| Intended completion in top four | 10/12 | 12/12 |
| Correctly detected real-word choice | 3/6 | 6/6 |
| False findings on 13 clean control examples for tested pairs | 0 | 0 |

A separate actual worker regression demonstrates "advce" as
"advise" or "advice" depending on context despite contradictory explicit
correction memory. Editor-level Lexical tests exercise committed typing,
unknown words, paste, learning-off, workspace change and memory caps.
These are targeted developer-authored cases, not an independent estimate
of general error correction or semantic accuracy.

## Limitations

No expansion of the raw vocabulary catalogue or new external service.
This is limited rule-based contextual support, not a general language
model. Number preference is not a general syntactic parser. Predictions
remain deliberate suggestions. No new automatic correction. Optional
typed learning works in KaiWriter's supported English document editor,
not a native phone keyboard, and has not been tested on physical
iPhone/Mac devices. KaiKeys integration and independent professional
corpus evaluation remain separate tasks. The 2.2.7 care subject pack
and clinical-name guardrails remain intact.

## Local release checks (2 January 2027)

73 language test files: 592 tests passed, 1 existing skip; 32 local
authenticated API tests passed. Production build and bundle secret scan
passed (369 files). The pre-existing broad 1,248-error benchmark still
reports 59.3% overall recall, 24.4% correct first suggestion, 27.3%
correct in the top four, 94.2% nonword detection (52% first), and
3.61 genuine false flags per 1,000 clean words (5.92 including dialect).
No broad spelling-accuracy uplift or native-device performance claim.
Hosted CI and Native Wry check must pass before the 2.2.9 production
release; the real-device UI workflows still require hands-on acceptance.
