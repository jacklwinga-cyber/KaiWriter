# KaiProofread changelog

Semantic versioning (see docs/KAIHUB_INTEGRATION.md in KaiWriter). Every result reports
`engine: "kaiproofread@<version>"`.

## 2.1.9 (2 January 2027): shared language intelligence
- Add bounded two-sided corpus recovery and general edit candidate fallback for rejected words, with particular benefit to standalone SDK dictionaries.
- Add within-sense context ranking in the local thesaurus; optional validated local API context and user dictionary alternatives in KaiWriter.
- Preserve review-only safeguards and benchmark the web worker and standalone SDK on a frozen seeded 300-case typing challenge. See [the measured release report](../../docs/KAIPROOFREAD_LANGUAGE_INTELLIGENCE_2_1_9.md).

## 2.1.8 (2 January 2027): contextual misspelling intelligence
- Add twelve review-only, bounded real-word confusion families for common professional writing.
- Rank or recover a unique locale-confirmed sound-spelling candidate using two adjacent professional context cues; keep protected spans and automatic-correction eligibility unchanged.
- Add a fixed UK contextual spelling challenge and API review-only/accepted-word controls. See [the measured release report](../../docs/KAIPROOFREAD_CONTEXTUAL_INTELLIGENCE_2_1_8.md).

## 2.1.7 (1 January 2027): correction intelligence and learned vocabulary
- Recover review-only English sound-spelling candidates from the existing licensed frequency
  corpus, validated against the current dictionary; preserve established one-edit and contextual fixes.
- Add opt-in frequency-ranked prefix suggestions, while retaining the previous API defaults.
- Remember explicitly used word completions locally; current dictionary/pack approval is always
  required, and memory can be disabled, forgotten or restored from backup.
- Expand lookup of irregular English word forms; show the base word without silently inflecting
  its synonyms. See [the measured release report](../../docs/KAIPROOFREAD_CORRECTION_INTELLIGENCE_2_1_7.md).

## 2.1.6 (1 January 2027): contextual misspelling detection
- Add review-only real-word contextual checks in bounded professional and everyday phrases.
- Recover dictionary-confirmed, strongly supported missing spaces, including three-word joins and sentence-initial joins.
- Keep hyphenated-compound recognition occurrence-specific; do not cache acceptance for a bare token.
- Preserve names, personal vocabulary, protected text and automatic correction safeguards. See the
  [before/after and release report](../../docs/KAIPROOFREAD_MISSPELLING_2_1_6.md).

## 2.1.5 (1 January 2027): local prediction and spelling recovery
- Add opt-in dictionary-backed corpus next-word and prefix ranking using existing
  frequency data. Preserve default curated API behaviour and exact completed
  words when requested, including singular forms.
- Recover exact initial-letter slips and strongly supported missing spaces in
  rejected words. No widening of automatic correction eligibility.
- Add Review ▸ Thesaurus ▸ Word suggestions, including explicit personal
  vocabulary. Review-only, active UK/US locale, no external API or new dependency.
- Benchmark actual dictionary-filtered next-word and two-letter prefix results.
  Automatic suggestions while typing remain disabled pending device/quality review.

## 2.1.4 (1 January 2027): independent local spelling ranking
- Add pinned, compact unigram and bigram frequency evidence (40,000 words, 50,000 pairs) to rank existing dictionary candidates. No external service or automatic-fix expansion.
- Use adjacent words on both sides with bounded edit distance and strong, unique phrase support; preserve contractions, known missing spaces, names and literal boundaries.
- Explicit personal lowercase words may be suggested for one-edit misspellings; approved words are never flagged. Duplicate additions are prevented and save/limit failures surfaced.
- Retain personal choice reordering in document review and reuse it in other text boxes without retaining additional text.

## 2.1.3 (1 January 2027): professional contextual grammar
- Add review-only, bounded rules for gerunds after prepositional phrases, modal perfect
  verb forms, ability infinitives, whether/ weather, lose access, accept apologies and
  duration expressions using for/since. Preserve literal spans and ambiguous noun readings.
- Pass the selected English dialect through SDK, web document worker and local API;
  cancel becomes cancelling in British English, canceling in American English.
- Add a frozen, project-authored 44-error professional writing challenge with 89 clean
  sentences and 9 protected contexts, plus adversarial and local API integration tests.
- No external service, model, new dependency, or expansion of automatic correction eligibility.

## 2.1.2 (29 December 2026): offline spelling ranking follow-up
- Reorder close, already-generated spelling alternatives when a unique candidate fits an
  authored phrase context. Names, contractions, punctuation boundaries and automatic fixes
  retain their previous safeguards.
- Review & Proofread now learns from successful explicit spelling choices and shares the
  same local correction memory used by live spelling cards. Learning remains optional.
- Add regression gates for non-word first-choice accuracy, detection and top-four coverage.

## 2.1.1
- Reduce false alarms on capitalised names. See docs/KAIPROOFREAD_SCORECARD.md.

## 2.1.0 (29 December 2026): one engine
- Brings the separate 1.3–2.0 releases (local API, KaiLexicon catalogue, semantic and
  professional lexicons, Dictionary Connect, autocorrect previews, contextual prediction and
  the 2.0 contextual rules) into the engine on `main`, which already had the 1.3.0 contextual
  grammar, spelling-suggestion ranking and web/e-mail address checks.
- One version number again: `ENGINE_VERSION`, the package and the rules file all say 2.1.0.
- Non-prose masking keeps both: code and literal spans from 1.3, and mistyped links and
  e-mail addresses from `main`. Address checks run after the prose filter, so they still work.
- Both contextual rule sets run (the 3.0 set first); a finding is only added where nothing
  earlier has already spoken.
- Address checks see the real text, and the rest of a sentence holding a link is still
  checked (before, a blanked-out link hid mistakes next to it).
- "will effect the market" is flagged again; "will effect the changes" is still left alone.
- Measured against `main`: see docs/KAIPROOFREAD_CONSOLIDATION.md.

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

## 1.3.0 on main (23 December 2026): contextual grammar
(Released on `main` under the number 1.3.0 while the 1.3–2.0 releases below were built on a separate branch.)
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

## 1.2.1 (recorded 24 December 2026)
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
