# KaiProofread changelog

Semantic versioning (see docs/KAIHUB_INTEGRATION.md in KaiWriter). Every result reports
`engine: "kaiproofread@<version>"`.

## 2.0.0
- Add 20 constrained contextual English rule families with precise UTF-16 correction
  ranges, context ranges, category and review-only evidence labels.
- Include new rules in existing KaiWriter/SDK grammar checks without changing the
  established Finding response shape; add authenticated /v1/context/analyse.
- Add 51 original longer phrase anchors and dictionary-confirmed, optional-prefix
  /v1/context/complete; preserve legacy /v1/next and /v1/predict contracts.
- Tighten local sense disambiguation: deduplicate inflected evidence, require
  independent discriminating cues against competing senses and abstain on explicit
  negation/contrast. Show qualifying evidence in the KaiWriter Thesaurus.
- Add exact correction/corrected-twin tests, ambiguity and protected-text controls,
  clean-text corpus regression, semantic/prediction and HTTP validation tests.
- Keep professional 1.8 portable data and 1.9 Dictionary Connect unchanged.
  No neural inference, paid providers, live deployment or native 2.0 port implied.

## 1.9.0
- Add a dependency-free local Dictionary Connect SDK, fixed manual official dictionary links,
  and strict validated original/authorised local glossary format.
- Add authenticated /v1/dictionary/sources and /v1/dictionary/lookup with independent
  source statuses, no external lookup, and no automatic spelling acceptance.
- Add local browser glossary import, exact reference display and removal in KaiWriter.
- Allow explicitly configured local glossary files on the Node API; no remote uploads.
- Preserve the 308-term professional export at its 1.8 format and content; no native
  1.9 port or commercial publisher API activation in this release.

## 1.8.0
- Expand seven original professional reference packs to 308 terms (44 each), with regenerated
  audited evidence: 111 exact OEWN lookup keys, 91 catalog keys, 79 in both, 185 in neither.
- Add context-supported prefix references using two distinct phrase signals and a clear score
  margin; abstain on ambiguity, repetition, protected literals or insufficient evidence.
- Add authenticated local /v1/professional/context; no provider calls or automatic replacements.
- Export a versioned portable professional JSON resource and shared context fixtures for native
  consumers. KaiWriter's Thesaurus labels supported reference matches separately from synonyms.
- Existing spelling acceptance, prior rules and catalogue data remain unchanged.

## 1.7.0
- Add seven bundled, offline professional reference packs (238 original curated terms and phrases).
  Construction, plumbing/heating, electrical, engineering, business/finance, software and academia.
- Audit exact lexical-key evidence against the pinned OEWN 2025 data and existing KaiLexicon
  catalog: 107 OEWN matches, 91 catalog matches, 79 in both; 119 match neither. These are
  overlapping reference entries, not new dictionary-approved words or validated domain meanings.
- Add exact lookup, prefix search, pack browsing, optional UK/US filtering and a bounded lexical
  occurrence scanner with original UTF-16 positions and protected code/URL/email spans.
- KaiWriter Thesaurus supports browsing, exact multiword selection and reference-only explanations.
  Existing synonym actions and subject spelling packs remain separate; no automatic acceptance.
- Add authenticated local professional/packs, lookup, search, analyse endpoints. No providers,
  runtime downloads, paid subscriptions, cloud deployment or native port.

## 1.6.0
- Add dependency-free semantic lookup with source attribution, exact phrases, labelled inflection
  fallback, explicitly requested part of speech, related concepts, context evidence and abstention.
- Add an opt-in verified local Open English WordNet 2025 pack (data-only redistribution), with
  131,094 unique lookup keys, 185,129 distinct sense IDs, and 107,519 distinct synsets. These
  counts overlap previous vocabulary; none is automatically accepted by the spellchecker.
- Add authenticated `/v1/lexicon` with the existing WordNet fallback and truthful capability data.
  One-time pack installation is explicit; all runtime lookups are local, bounded and read-only.
- KaiWriter Thesaurus now places a strongly supported context match first for the selected word,
  using its existing local shards; preserve original order if evidence is ambiguous.
- Preserve existing proofreading and autocorrect contracts. No external dictionary APIs,
  purchases, model training, KaiKeys native port or production release.

## 1.5.0
- Add conservative, dictionary-confirmed, lowercase typo correction previews.
  Real-word findings remain review-only; personal words, code, links and identifiers
  are protected. No host text is silently changed.
- Add curated context ranking for prefix completion and dictionary-verified next-word
  suggestions. No neural or corpus-frequency claims; abstain for unknown contexts.
- Add authenticated local /v1/autocorrect and /v1/next routes, optional previous words
  on /v1/predict, and vocabulary quality reporting via capabilities.
- Verify all catalog shards, counts and provenance; 106,468 forms appear in at least two
  source families (corroboration, not independent validation). Catalog remains 270,529.
- Protect unfinished code fences/backticks across chunks using the canonical literal
  scanner; fix "should of course" false positives. Preserve the existing benchmark.
- New API/SDK regression tests; no production deployment or native 1.5 adoption implied.

## 1.4.0
- Add an independently licensed, source-traceable discovery catalog of 270,529 unique
  normalized forms and its deterministic builder, manifest, hashes and source notices.
- Lazy vocabulary lookup and ranked locale-aware prefix completion in the SDK and local API
  (`/v1/vocabulary`, `/v1/predict`); default completion excludes discovery-only words.
- Narrow real-word contextual rules for common confusions, including weather/whether,
  passed/past, breath/breathe, accept/except, sight/site and stationery/stationary.
- Whole-document consistency for explicit spelling variants across chunks, with code and URL
  protection. Prevent legitimate effect-as-verb usage and broad hyphenation changes.
- Add catalog integrity, context precision and API regression coverage.
- No external providers, neural prediction, native deployment or automatic lexicon expansion
  of spellcheck acceptance.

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
