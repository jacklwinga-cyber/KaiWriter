# KaiProofread changelog

Semantic versioning (see docs/KAIHUB_INTEGRATION.md in KaiWriter). Every result reports
`engine: "kaiproofread@<version>"`.

## 1.2.1 (24 December 2026)
- Company and business abbreviations (plc, Ltd, LLP, Inc, GmbH, VAT, CEO, KPI, ASAP and others)
  are accepted as correctly spelled, in any case. This change shipped with KaiWriter 1.0.0 on
  17 December without a version number; copies made from 1.2.0 do not have it.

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
