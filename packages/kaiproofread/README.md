# KaiProofread

The offline writing engine designed for sharing across KaiWriter, KaiNotes and KaiKeys.
Pure TypeScript, no dependencies, and no network: text never leaves the
device or server it runs on.

It checks English for:

- grammar: articles (a/an), subject–verb agreement, "could of", than/then, its/it's, your/you're,
  and sentence-level verb forms ("has wrote", "did went", "I seen", "she walk") and comma splices
- confused words in clear contexts: lose/loose, fewer/less, affect/effect, whose/who's, their/there, off/of, every day/everyday
- 43 misheard phrases ("for all intensive purposes", "free reign", "baited breath")
- repeated words, spacing and punctuation, capitals, comma splices and fragments
- UK or US spelling, to match the proofing language
- clarity (wordy phrases, passive voice, long sentences), tone goals (formal, friendly, confident, diplomatic) and readability

```ts
import { proofread } from '@kainoter/kaiproofread';

const { findings, readability, tone } = proofread('We could of left.', { language: 'en-GB', tone: 'formal' });
// findings[0] → { rule: 'modal-of', kind: 'grammar', offset: 9, length: 2, original: 'of', suggestions: ['have'], message: '…' }
```

Options: `language` (default `en-GB`), `checks` (switch off `grammar`,
`spelling`, `punctuation`, `clarity` or `tone`), `tone`, `style`, `limit`.
Offsets are UTF-16 positions in the input string.

## Spelling and long documents

The engine has no dictionary of its own; pass any object with `correct(word)` and
`suggest(word)` (KaiWriter passes a Hunspell dictionary loaded with nspell):

```ts
import { proofread, proofreadDocument } from '@kainoter/kaiproofread';

proofread('I recieve it.', { dictionary, accepted: ['Prowire'] });
// → a 'spelling' finding for "recieve" with suggestions ranked closest first

for (const step of proofreadDocument(longText, { dictionary, chunkSize: 8000 })) {
  report(step.done / step.total, step.findings); // offsets are in the whole text
}
```

`proofreadDocument` splits at paragraph breaks (then sentence ends, then spaces), so no rule sees
half a sentence when feasible, and shares the spelling cache between chunks. Explicit style variants
are checked across the whole document, while code and URLs remain protected. `spellingFindings`,
`rankSuggestions`, `splitIntoChunks` and `maskNonProse` are exported for apps that want only part
of this.

## Apps that can't run TypeScript

`rules/kaiproofread-rules.json` holds the word lists (misheard phrases,
UK/US spelling pairs, allowed repeats) for native apps such as the KaiKeys
keyboard. Regenerate it with `npm run rules` after changing a list; a test
fails if it is out of date.

## Where it is used

- KaiWriter: live checking, Spelling & Grammar, Writing Suggestions, Word Count readability
- KaiNotes (web): Writing Tools ▸ Proofread (a vendored copy in `app/src/lib/kaiproofread`)

## Shared lexicon and local HTTP API

The dependency-free SDK exposes createThesaurus(loader) and baseForms; supply a local WordNet
shard loader for definitions, synonyms, antonyms and broader terms. KaiWriter uses this same
lookup. Exact entries (including singular terms) are preferred to heuristic inflections.

Version 1.4 also exposes `createVocabularyCatalog(loader)`, an isolated, lazy lookup and
prefix-completion index. Supply a function that reads a letter's catalog TSV locally.

```ts
const catalog = createVocabularyCatalog(loadLocalShard);
const entry = await catalog.lookup('sweetener');
const suggestions = await catalog.complete('colo', { language: 'en-GB', limit: 5 });
```

The checkout catalog contains 270,529 normalized source-backed forms, 80,571 backed by
existing dictionaries. Default completions are locale-appropriate dictionary words;
extended forms require explicit opt-in and do not alter proofreading acceptance.
The app must preserve the asset notices and verify shard integrity when distributing them.
See docs/KAILEXICON.md. Native SDK integration and keyboard UI adoption remain separate release milestones.
Version 1.5 adds `catalog.complete(prefix, { previous: "send the" })` and
`catalog.next("send the", { language: "en-GB" })`: a small curated phrase table
boosts existing dictionary-backed suggestions and abstains when context is unknown.

`previewSafeCorrections(text, { dictionary, accepted })` produces a spelling-only
preview and UTF-16 edits, leaving ambiguous grammar or semantics as review findings.
It does not apply edits to a host field. The caller must check the source revision and
explicitly confirm application. Literal protection includes incomplete inline and fenced
code. The separate quality audit measures source-family corroboration without promoting
extended words into spelling acceptance.

## Local semantic intelligence (1.6)

`createSemanticLexicon(source, load)` accepts an asynchronous local entry loader. It returns
a source-labelled meaning list, part of speech, definitions, synonyms, antonyms, examples,
related concepts and transparent context-overlap evidence. Exact phrases and explicitly labelled
inflection lookups are supported. The engine abstains when multiple senses have insufficient
evidence; it never automatically replaces words or promotes them into spelling acceptance.

The browser's existing Thesaurus ranks supported meanings using only nearby text and its
existing Princeton WordNet 3.1 shard loader. No request contains the surrounding context.
The local HTTP service can additionally use an installed, checksum-pinned Open English
WordNet 2025 indexed pack. To install the full optional pack once:

    npm --prefix packages/kaiproofread run semantic:install -- --download

Or supply the verified npm archive path instead of `--download`. The pack is stored by
default at `~/.config/kai-ai/lexicon/oewn-2025`; use KAILEXICON_PACK_DIR for another location.
The service never downloads assets automatically. Without it, semantic lookup uses the
existing WordNet 3.1 fallback with null upstream sense IDs and a truthful source label.
See docs/KAILEXICON.md and docs/KAIPROOFREAD_API.md.

## Professional terminology (1.7)

Seven bundled packs cover construction, plumbing and heating, electrical services,
engineering, business and finance, software and technology, and academic writing.
Use `listProfessionalPacks()`, `lookupProfessional('consumer unit')`,
`searchProfessional('heat', {pack:'plumbing', limit:10})` and
`findProfessionalTerms(text, {pack:'business'})`. Scan results carry exact UTF-16
ranges; they identify lexical occurrences, not confirmed word senses. Prefix search
does not guess misspellings. A selected pack can be browsed with an empty prefix.
Optional en-GB/en-US filters include shared terms and the requested regional label.
All 308 reference glosses are original, bundled and available without the installed
semantic pack, a network connection or a provider account. Exact key evidence was audited
against the pinned OEWN and existing catalog and is not evidence of regulatory validation.
No entry changes spellchecker acceptance or performs automated text replacements.
To regenerate or check evidence with the verified installed pack:

    KAILEXICON_PACK_DIR="$HOME/.config/kai-ai/lexicon/oewn-2025" npm --prefix packages/kaiproofread run professional:audit -- --check

Remove --check to generate. Commit resulting evidence with seed changes.
See docs/KAILEXICON.md for coverage, provenance and limitations.

## Professional intelligence (1.8)

The 308 entries include 70 new curated technical and business phrases. Use
`contextualProfessional('heat', 'combi boiler and expansion vessel')` to obtain
plumbing prefix references with explicit lexical evidence. Context is bounded to 2,000 UTF-16
units, a prefix must be at least two characters, at least two distinct multiword signals must
support a domain and the winning score must lead alternatives by at least two points.
Repeated terms and protected code/URLs/emails do not establish context. Explicit pack selection
is also supported. The result is reference-only; no confidence percentage, neural inference or
silent pack activation.

`npm --prefix packages/kaiproofread run professional:export -- --check` verifies the
deterministic `rules/professional-lexicon.json` data-only bundle against the SDK;
remove --check to regenerate after auditing evidence. The adjacent
`professional-context-fixtures.json` captures shared cross-platform expected cases.
Native integration must copy both files exactly and verify hashes; the existing spelling engine
and native language pack are independent. Importing this reference data is not a full native
port of all 1.5–1.8 proofreading/semantic features.

A loopback-only service is available from the KaiWriter checkout:

    npm --prefix packages/kaiproofread run serve:local

Set KAIPROOFREAD_API_KEY first. It uses existing local dictionaries and KaiLexicon assets,
with no external provider calls. See docs/KAIPROOFREAD_API.md for startup, endpoints,
limits, security boundaries and roadmap. The server is checkout-only (not in the SDK
tarball), and is not a deployed commercial service.

## Benchmarks

`npm run bench:proofread` (from the KaiWriter root) writes `docs/KAIPROOFREAD_BENCHMARKS.md`
and `bench/baseline.json`; the data and its licences are in `bench/data/README.md`.

## Tests

From the KaiWriter root: `npx vitest run packages/kaiproofread`.

## Versions and distribution

See `CHANGELOG.md`. The package is marked `private` and is not on npm: apps in the KaiHub
family vendor a copy of `src/` (see docs/KAIHUB_INTEGRATION.md in KaiWriter). `npm pack` builds a
compiled SDK tarball (`dist/`, `rules/`, README) ready to publish once a registry, a package
scope and a licence are chosen.


## Dictionary Connect (1.9)

```ts
import { createDictionaryConnect, parseDictionaryGlossary, listDictionarySources } from '@kainoter/kaiproofread';

const local = createDictionaryConnect(); // optionally inject local semantic/catalog loaders and parsed glossaries
const reference = await local.lookup('consumer unit', 'en-GB');
const directory = listDictionarySources();
```

`parseDictionaryGlossary` validates bounded JSON for user-authored or authorised
local display; `validateDictionaryGlossaries`, `lookupGlossaries` and
`glossarySummary` provide validation, exact references and source labels. The
SDK has no provider HTTP client or storage. The host manages persistence, and
the SDK does not use reference matches for spelling acceptance. Manual sites
are fixed URLs and do not receive a lookup term. See KaiWriter's KaiLexicon and
API docs for the schema and local configuration.


## Contextual Language Intelligence (2.0)

```ts
import { contextualGrammarFindings, phraseContextFollowers } from '@kainoter/kaiproofread';

const findings = contextualGrammarFindings('The price of the products are rising.');
// The verb "are" is reviewable as "is"; evidence and original UTF-16 context range are included.
const phrase = phraseContextFollowers('please let me');
// { matchedContext: 'please let me', candidates: ['know'] }
// Use catalog.contextualNext(previous, { language: 'en-GB', prefix: 'kn' })
// to return only dictionary-confirmed completions.
```

Twenty bounded rule families handle separated agreement, intervening adverbs in
auxiliary constructions, narrowly evidenced word choices and fixed phrases.
The new checks enter existing proofread/grammar findings without changing their
shape. Standalone contextual findings include cue labels and evidence ranges.
All corrections are review-only. The existing spelling-only typo preview never
applies these grammatical changes. The local thesaurus now suppresses a preferred
sense when evidence is repeated, shared, insufficient or explicitly contrasted.
Phrase suggestions are authored patterns, not neural or learned predictions.


### 2.1.5: explicit offline word prediction

The existing /v1/predict and /v1/next contracts remain curated by default.
Clients may opt in to the corpus signal:

```ts
await catalog.complete('sweetener', { language: 'en-GB', includeExact: true });
await catalog.complete('swe', { language: 'en-GB', previous: 'a', corpus: true });
await catalog.next('according', { language: 'en-GB', corpus: true, limit: 3 });
```

Use the same optional boolean fields on authenticated /v1/predict (corpus and
includeExact) and /v1/next (corpus). Corpus suggestions use existing Google Books
frequency tiers, not a language model or a probability. Missing evidence is an
abstention; every suggestion must be accepted by the selected dictionary. The
unchanged default never includes the exact prefix. Suggestions are review-only.
KaiWriter exposes the opt-in path in Review ▸ Thesaurus ▸ Word suggestions.
The UI uses local dictionary files and explicitly approved personal words;
the static files must be saved before a completely offline first use.

### 2.2.4: two-sided editing and prediction recovery

In adaptive contextual mode only, the existing local retained bigrams can
fill unused suggestion slots. Existing ranked strong continuations keep
their order; unknown pairs do not create fabricated evidence.

For an explicit gap or a partially typed word **inside** a sentence, supply
the immediately following intact English word (1–32 ASCII letters) as well
as a valid preceding context of one to four words:

```ts
await catalog.next('according', {
  language: 'en-GB', contextualRank: true, following: 'the', limit: 3
});
await catalog.complete('col', {
  language: 'en-GB', previous: 'the', following: 'of',
  contextualRank: true, includeExact: true, limit: 3
});
```

The same optional `following` string works on authenticated `/v1/next`
and `/v1/predict` with `contextualRank: true`; their response modes are
`two-sided-context-next-word` and `two-sided-context-prefix`. The server
rejects malformed input, punctuation, multiword following context and
following context without a valid preceding anchor. Legacy requests keep
their existing mode. Both neighbouring pairs must have retained corpus
evidence to boost a candidate, which still must pass locale validation.
Exact completions and approved personal/remembered choices stay protected.
In KaiWriter: Review ▸ Thesaurus ▸ Word suggestions ▸ Following word
(optional). Leave the field empty for normal continuation. This is
review-only, not an automatic rewrite. There is no new external API.

### 2.2.5: short sound spelling and inflected vocabulary

The offline spelling reviewer can now retrieve short distinctive sounded
endings, including an unusual written terminal `j` versus conventional
`ge/dge`, and a narrow `shur/zhur` family. All proposals require dictionary
acceptance and bounded edit distance. A relaxed sound match needs both
adjacent word pairs to support the word, with a clear margin. A unique
strict sound match may recover an unusual rejected word when competing
suggestions have no stronger context. Exact phrase/split winners, approved
spellings and explicit personal choices remain protected. A strongly
supported direct adjacent swap is considered before looser sound ranking.
The safe automatic-fix list is unchanged.

The thesaurus and semantic dictionary now resolve previously unresolved
comparative/superlative forms such as `happier`, `biggest`, `sunnier`, and
`healthiest` to locally verified adjective/adverb senses of the base word.
Exact entries (including noun homographs), accepted spellings and singular
forms remain authoritative. The semantic lookup labels the result
`match: "inflected"`; the editor already labels the dictionary base form.
These are meaning and vocabulary references, not instructions to replace
the inflected word ungrammatically.

### 2.2.6: independent pronunciation vocabulary

Adds CMUdict-derived review candidate evidence for 46,247 already
dictionary-backed forms, 16,421 outside the existing frequency-search list.
The pinned redistributable source and licence are recorded in
`rules/pronunciation-manifest.json` and `LICENSE-CMUdict.txt`. The generated
index is local; it does not change dictionary acceptance, automatic fixes,
prediction defaults or provider settings. The source uses American English
pronunciations, and the active UK/US dictionary independently checks every
candidate. Words with ambiguous pronunciations or stronger existing
corrections are left to the existing ranking. See
`docs/KAIPROOFREAD_PRONUNCIATION_2_2_6.md` for source research and benchmark
limitations.

### 2.2.7: modern and professional vocabulary

The versioned, explicitly reviewed ESDB supplement adds exact modern
UK/US word forms to the offline spelling engine and to the KaiWriter
word-completion catalog. Source files and distribution licence are pinned
in `rules/modern-vocabulary-manifest.json`; existing raw catalog counts
are unchanged and the approved supplement is reported separately.
Candidate recovery is bounded to unique one-edit terms and remains
review-only. Enabled Building, Finance and Technology subject packs can
also supply conservative one-edit review candidates. Large discovery
packs and arbitrary accepted add-ons are not automatically suggested.
See `docs/KAIPROOFREAD_MODERN_VOCABULARY_2_2_7.md`.

The optional UK care, support and healthcare pack ships 203 reviewed forms, with clinical terms limited to acceptance and deliberate completion for the new pack. It operates locally after installation. See the 2.2.7 report for measured results and limitations.

### 2.2.8: context-aware vocabulary and thesaurus

Shared local sense selection uses anchored sentence-level evidence and
42 reviewed usage profiles for 20 ambiguous word families. The editor
and local API preserve source senses and offer locale-dictionary-verified
inflected synonyms for manual review; ambiguous form generation abstains.
20 professional phrase profiles improve deliberate completion without
changing dictionary acceptance or automatically inserting text. No new
provider or external API. See
`docs/KAIPROOFREAD_CONTEXTUAL_THESAURUS_2_2_8.md` for the targeted
benchmarks and limitations.

### 2.2.9: adaptive vocabulary and correction intelligence

The shared local catalogue ranks locale-verified singular/plural
forms in clear count contexts, and the editor prioritises supported
context over contradictory learned completions. Four spelling frames
and three narrow review-only word-choice rules improve advice/advise
and affect/effect handling. Strong verified frames cannot be overridden
by remembered spelling choices. KaiWriter adds an optional, default-off
typed-word memory limited to verified completed words, and an explicit
Remember action. No automatic spelling acceptance or external providers.
See `docs/KAIPROOFREAD_ADAPTIVE_VOCABULARY_2_2_9.md` for evidence and limits.

### 2.3.0: independent contextual language assistance

`localRewrite(text, style, language)` is a synchronous, no-network,
review-only phrase paraphrase preview with deterministic edit ranges.
Styles: `improve`, `professional`, `concise`, `simplify`. It deliberately
does not generate new content, infer clinical meanings or rewrite
arbitrary sentences. The authenticated reference API exposes
`POST /v1/rewrite` with `{text, style, language?}` (6,000 UTF-16 characters
maximum); responses identify the local phrase-preview mode.
The KaiWriter Rewrite panel defaults to this local mode, retains existing
optional AI providers behind their key/consent workflow, and adds privacy
routing and Academy guidance. This is not a generative model.
Four conservative contextual grammar families, ten documentation spelling
frames, 22 authored continuation profiles and 70 additional UK care-pack
forms are covered by targeted regressions. See
`docs/KAIPROOFREAD_LOCAL_LANGUAGE_2_3_0.md` for results and limits.
