# KaiProofread changelog

Semantic versioning (see docs/KAIHUB_INTEGRATION.md in KaiWriter). Every result reports
`engine: "kaiproofread@<version>"`.

## 1.3.1 (23 December 2026, review candidate)
- Builds on KaiProofread 1.3.0 without replacing its contextual grammar rules.
- Adds conservative auxiliary, agreement and context-specific noun/word-choice checks; keeps existing findings first.
- Protects URLs, email addresses and Markdown code spans (including fences spanning document chunks) across the shared proofread and editor routes.
- Adds offline editor regression coverage and an optional semantic checks switch. Findings remain suggestions, not auto-applied rewrites.

## 1.3.0 (23 December 2026)
- Contextual grammar (`src/context.ts`, export `contextGrammarFindings`): agreement after
  “of …” phrases and compound subjects, plurals after numbers (“three chair”), “a/an” with jobs
  and uncountable nouns (“a advice”), past tense after past times (“Yesterday I go”), passives
  (“was froze”), modals (“should to”), pronouns (“Him and his wife”), prepositions that go with a
  word (“depends of”, “married with”), run-on sentences, comma splices, plural apostrophes
  (“apple’s”), possessives without an apostrophe (“my fathers car”), sentence and language
  capitals, missing question marks, word order (“I always am”, “where is the station” inside a
  sentence), “is work” → “is working”, confused words and homophones (“to here”, “please right”,
  “we past”, “it’s paw”), double negatives, conditionals (“if he will call”, “if I was you”), and
  non-words with a known fix (“buyed”, “baddest”, “dont”, “childs”).
  Rules only fire where the surrounding words settle the meaning; new rule ids may appear.
- Fragments starting “Because/Although …” now offer the sentence without that word.
- New misheard phrase: “another thing coming” → “another think coming”; “repeat that again”.
- Benchmarks: a new coverage set for every grammar area (93% found, up from 45%; 0 of 143
  correct sentences flagged); held-out set 89.7% (was 87.9%); typos in web writing 60.0% (was
  55.6%); corrections on published news text unchanged (27.99 per 1,000 words).

## 1.2.0 (16 December 2026)
- Sentence-level grammar: a tokenizer with part-of-speech tags for closed-class words and verb
  forms, and context rules (“I seen”, “has wrote”, “did went”, “might of”, “can sings”,
  “she walk”, “there is three”, “their going to”, “better then”, comma splices and more).
  New rule ids may appear; show unknown ids with their `kind` and `message`.
- New exports: `sentenceGrammarFindings`, `tokenize`, `sentences`.
- More wordy, redundant and noun-heavy phrases in clarity findings.
- Benchmarks: 88% of held-out mistakes found, 0 of 30 correct twins flagged; corrections on
  published news text unchanged (`bench/baseline.json`).

## 1.1.0
- `spellingFindings` with frequency-ranked suggestions (`rank` option), `chunks` for checking
  long documents a piece at a time with whole-document offsets.

## 1.0.0
- First shared release: grammar, confused words, misheard phrases, UK/US spelling, clarity,
  tone and readability. No dependencies and no network calls.
