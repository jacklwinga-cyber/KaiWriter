# KaiProofread changelog

Semantic versioning (see docs/KAIHUB_INTEGRATION.md in KaiWriter). Every result reports
`engine: "kaiproofread@<version>"`.

## 1.3.0
- More precise context rules for payments, quotations, advice, reading vs physical pouring
  and common switch/turn-off phrases; narrow false-positive-prone noun/verb patterns.
- Guard URLs, email addresses and code spans against corrections in the SDK and KaiWriter
  rule pipeline; preserve UTF-16 offsets after Unicode case changes and at chunk boundaries.
- Respect accepted words for regional spelling checks, and zero spelling-finding limits.
- Shared loader-independent WordNet lookup with isolated caches; KaiWriter delegates to it.
- Local-only, authenticated Node HTTP reference API with actual English dictionaries,
  proofing categories, definitions, thesaurus, request validation and usage limits.
  No provider calls or paid hosting. This does not change the existing ProofreadResult shape.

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
