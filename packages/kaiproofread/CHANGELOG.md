# KaiProofread changelog

Semantic versioning (see docs/KAIHUB_INTEGRATION.md in KaiWriter). Every result reports
`engine: "kaiproofread@<version>"`.

## 1.3.0 (development candidate)
- Local contextual agreement, auxiliary/participle, confused-word and narrow noun-number findings.
- Existing editor/offline document pipeline now uses these rules; exact UTF-16 offsets, legacy findings take precedence.
- Literal spans are protected across full-document chunk boundaries. No external API calls for these rules.
- New optional shared API checks.semantic=false disables contextual confused-word and noun-number rules.
- Native rule-list JSON format and rule tables are unchanged apart from the engine version. Swift/Kotlin must port contextual code separately; this release does not imply native parity.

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
