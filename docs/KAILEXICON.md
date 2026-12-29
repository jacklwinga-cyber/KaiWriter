# KaiLexicon (version 3.2.0)

KaiLexicon is the word data behind KaiWriter's offline writing help. It is built by one script
from permissively licensed sources and committed to the repository, so building the app needs
none of the sources.

## How big it is: honest counts

Each figure counts something different, and one word can appear in several of them. So they are
never added together into a single "total entries" figure.

| What | Count | Notes |
| --- | --- | --- |
| Spelling dictionary stems, British | 49,601 | Hunspell entries. Each stem also covers its plurals, tenses and so on through the affix rules |
| Spelling dictionary stems, American | 49,568 | As above |
| Word forms the spelling dictionaries accept, measured against SCOWL's full list | about 110,400 | Of SCOWL's 308,626 forms, sizes up to 95, all spellings |
| Words ranked by commonness (orders spelling suggestions) | 90,817 | SCOWL levels 35–60 (lexicon 3.0.1; variant-tagged entries such as "was", "centre" and "license" are no longer dropped) |
| Thesaurus entries (single-word look-ups) | 74,958 | WordNet 3.1 |
| Extended vocabulary pack | 39,117 | Off by default (see below) |
| Subject packs | legal 73, medical 401, finance and business 47, technology 35, academic 766, building and electrical 234, nature 263, arts, music and sport 109 | Off by default (lexicon 3.1.0). Every count, measured from the shipped files: [KAILEXICON_COUNTS.md](KAILEXICON_COUNTS.md) |

The KaiHub brief set a target of 500,000 entries. The sources allow it, but not without making
checking worse. SCOWL's largest lists hold about 309,000 forms. Above size 70 they are mostly
rare or archaic forms ("liltingnesses", "sulfuret"), and each one is a word that would quietly
hide someone's typo. So KaiLexicon stops at size 70, and reports what it really holds.

## Extended vocabulary and the new packs (3.0)

- **Extended vocabulary** holds 39,117 real but less common words from SCOWL size 70 that
  neither spelling dictionary knows ("bytecode", "frittata", "upslope", "wetsuit",
  "catheterisation"). They are lower-case words only, and none is one letter away from a common
  word. It is a 0.5 MB download (0.13 MB compressed).
- **Building and electrical** combines WordNet's architecture, construction and electricity
  entries with a trade word list written for KaiWriter (`scripts/lexicon/trade-words.txt`, CC0):
  "backbox", "downlighter", "drylining", "intumescent", "soffit", "splashback". The list's words
  go through the same filters, so words the dictionaries already know (for example "skirting")
  are left out.
- **Nature and earth sciences**, and **Arts, music and sport**: from WordNet topics.
- The typo guard is now exhaustive: every possible one-letter change is checked against every
  common word. Before, only the spelling suggester's guesses were checked. Six compound words left
  the old packs as a result ("write-off", "court-martial"…). The checker already accepts them
  word by word.
- Every pack file now states its format version, lexicon version, source and word count. The
  manifest gives each file's size and SHA-256, and the test suite checks them.

What switching each pack on does (`src/lib/__tests__/lexiconPackImpact.test.ts`, which fails if a
subject pack hides any typo, or the extended pack hides more than 1% of them):

| Pack | Spelling flags on 1,000 edited news sentences | Real web typos still found (of 1,248) |
| --- | --- | --- |
| None | 512 | 547 |
| Each subject pack | 511–512 | 547 |
| Extended vocabulary | 496 | 547 |

Most of the remaining news flags are names and foreign words, not missing dictionary words.

| Output | Used for | Size | Loaded |
| --- | --- | --- | --- |
| `src/vendor/lexicon/rank-en.txt` | Ordering spelling suggestions (common words first) | 0.8 MB (0.25 MB compressed), 90,817 words | Inside the language worker, with the spelling dictionaries |
| `public/lexicon/thesaurus/<a–z>.json` | Review ▸ Thesaurus | 12.5 MB in 27 files (largest 1.41 MB, about 0.43 MB compressed), 74,958 entries, up to six senses of each part of speech (lexicon 3.2.0) | One file per first letter, only when a word is looked up; kept offline after that by the service worker |
| `public/lexicon/packs/<subject>.json` | Subject word packs | 1–12 KB each | Only when a pack is switched on; then stored as a dictionary add-on in the workspace |
| `public/lexicon/manifest.json` | Versions, counts and SHA-256 of every output | — | Checked by the test suite |

## Expanded discovery catalog (1.4)

**UK Advanced Cryptics Dictionary: Copyright (c) J Ross Beresford 1993-1999. All Rights Reserved.**
The complete verbatim source notices are distributed in [KaiLexicon-ESDB.txt](../public/licenses/KaiLexicon-ESDB.txt).

The new catalog consists of 270,529 unique normalized, lowercase, source-backed single-token
forms: 80,571 are independently accepted by at least one existing UK/US dictionary;
189,958 are extended discovery entries. These are not 270,529 manually verified words, and
the 500,000+ validated-vocabulary target remains unmet. The existing 84,210 ranked words and
74,958 thesaurus entries are separate, overlapping datasets, not additive counts.

Each row in `public/lexicon/catalog/a.tsv` through `z.tsv` stores a word, a commonness
level, and a provenance bitmask. `index.json` records source revisions, licence links,
per-shard counts, byte lengths and SHA-256 hashes. All files together are approximately
4.3 MiB; the SDK lazily reads only requested first-letter shards. The local HTTP service
verifies each shard before parsing. Prefix completion defaults to dictionary-backed words
for the selected locale. Expanded entries are opt-in for discovery, never added to the
automatic spellchecker. The existing editor rank, dictionaries and thesaurus are unchanged.

The expanded sources are the pinned full ESDB through size 85, historical SCOWL through
size 70, WordNet 3.1 single-token lemmas, the existing rank table, and enumerated UK/US
Hunspell forms individually checked with nspell 2.1.5. Commonness is an ordinal source
level, not measured word frequency. Normalization excludes capitalized names, possessives,
multiword phrases, numeric forms and generated arbitrary compounds. Overlapping sources
are deduplicated; the manifest reports counts separately.

### Reproduce the expanded catalog

From the KaiWriter root:

    npm ci
    git clone https://github.com/en-wl/wordlist /tmp/kai-wordlist
    git -C /tmp/kai-wordlist checkout 92f7c7b7943e0f51d29a267cb5f402d5ed78f28b
    mkdir -p /tmp/kai-esdb
    cp /tmp/kai-wordlist/data/scowl-pre.txt /tmp/kai-wordlist/Copyright /tmp/kai-esdb/
    npm pack wordlist-english@1.2.1 --pack-destination /tmp
    npm pack wordnet-db@3.1.14 --pack-destination /tmp
    node scripts/lexicon/build-catalog.mjs --scowl /tmp/wordlist-english-1.2.1.tgz --wordnet /tmp/wordnet-db-3.1.14.tgz --esdb /tmp/kai-esdb/scowl-pre.txt
    node scripts/lexicon/audit-catalog.mjs
    npx vitest run packages/kaiproofread/test/catalog.test.ts packages/kaiproofread/test/phase15.test.ts

The builder verifies pinned source checksums and records dictionary hashes, copying full
licence notices for the expanded sources. Preserve these notices on redistribution. See
the catalog manifest for the complete licence list. These assets are not bundled into the
private SDK tarball; apps must supply their own local shard loader.

## 1.5 vocabulary quality audit

The reproducible `public/lexicon/catalog/quality.json` audits all 26 shards against
their SHA-256, byte counts, syntax, ordering, uniqueness, source flags and manifest totals.
Run `node scripts/lexicon/audit-catalog.mjs --check` to verify the committed report.

| Metric | Count |
| --- | ---: |
| Unique source-backed forms (unchanged) | 270,529 |
| Existing dictionary-backed forms | 80,571 |
| Extended discovery-only forms | 189,958 |
| Corroborated across at least two source families | 106,468 |
| Present in three source families | 40,359 |
| Extended forms corroborated across families | 26,104 |
| Extended forms with a single source family | 163,854 |

Modern/historical SCOWL and the SCOWL-derived rank are **one** family. UK/US dictionaries
are one Hunspell family, with SCOWL ancestry; WordNet is a separate lexical family.
Family overlap is not independently verified word validity. The audit neither adds
nor promotes terms to spelling acceptance. This is a quality milestone, not an invented
increase toward the 500,000 validated-vocabulary target.

## Original rank, thesaurus and pack sources and licences

All of these allow commercial use and redistribution. Each needs its notice to ship with the data.

- **SCOWL / ESDB** by Kevin Atkinson (github.com/en-wl/wordlist), MIT-like licence. Only levels
  35–60 are used (the common words), which needs only the main notice:
  `public/licenses/SCOWL.txt`.
- **Princeton WordNet 3.1** (npm `wordnet-db` 3.1.14), WordNet licence (permissive, notice
  required): `public/licenses/WordNet.txt`.
- **SCOWL size 70** (Extended vocabulary): the same licence as above. The list uses American and
  both British spellings and leaves out the Australian list, which has its own notice. Lists
  larger than size 80 would also need the UKACD notice; KaiLexicon uses none.
- **The trade word list** was written for KaiWriter and is released as CC0.
- **Open English WordNet** (globalwordnet/english-wordnet, CC BY 4.0, December 2026) was checked
  as a newer thesaurus source. It is usable with attribution, but it is not used yet: it would
  change every thesaurus file and needs its own review of meanings.

Sources considered and not used:

- **wordfreq** data is CC BY-SA 4.0 (share-alike). In a test it raised first-choice fixes for
  misspellings more than SCOWL (top-1 71.3% against 65.4% of the misspellings it found, against
  63.3% unranked), but using it is a licensing decision for the owner.
- **UD GUM** is non-commercial (CC BY-NC-SA).

## What is built

1. **Commonness.** Each word gets its SCOWL level (35 = most common … 60). Possessives share the
   word's rank; rarer words are unranked. Suggestions are ordered by edit distance, then words
   with the same letters ("teh" → "the"), then this rank.
2. **Thesaurus.** For each single-word WordNet lemma: up to six meanings in WordNet's own
   frequency order, each with a short definition, up to ten similar words (adjectives also take
   WordNet's "similar to" words), opposites (WordNet antonyms for that word) and up to three
   more general words. Phrases appear as similar words but are not look-up keys.
3. **Subject packs.** Nouns WordNet files under a topic (for example *law*, *medicine*,
   *finance*, *computer science*, *science*), their synonyms and direct narrower terms, kept
   only when neither the British nor the American spelling dictionary knows them, they are not
   acronyms, and they are not one letter away from a common word (so a pack never hides a
   typo such as "negociate").

## Rebuilding the original rank, thesaurus and packs

```
git clone https://github.com/en-wl/wordlist      # wordlist/data/scowl-pre.txt
npm pack wordnet-db@3.1.14 && tar xzf wordnet-db-3.1.14.tgz
(cd wordlist && make && ./scowl --db scowl.db word-list 70 A,B,Z 2 > wl70.txt)
npm run lexicon:build -- --scowl wordlist/data/scowl-pre.txt --wordnet package/dict --extended wordlist/wl70.txt
npm run bench:proofread   # re-measure, then commit the data and the benchmark together
```

## Limits

- English only. The thesaurus has no inflection: looking up "running" finds "run" and offers
  base forms ("sprint"), which you may need to adjust.
- WordNet's topic labels are uneven, so the packs are small (26–781 words) and include some
  older or rare words. They only stop words being flagged; they never add suggestions.
- WordNet glosses are American in spelling.


## KaiLexicon Intelligence (1.6) — semantic layer

Existing discovery (270,529 forms) and spellcheck datasets remain unchanged. The 1.6
layer adds meaning, not a new spelling acceptance threshold. KaiWriter's embedded
Thesaurus uses its existing WordNet 3.1 shards to rank clearly supported senses from
a bounded text-node-local context. The editor never sends the text to an external
dictionary. If evidence is ambiguous it preserves the existing meaning order.

The optional full local reference pack is **Open English WordNet 2025**, as independently
indexed and redistributed by TreeHouse Creations in the data-only npm package
`@treehousecreations/oewn-data@2025.0.0`. It is not the official 2026 release, nor an
official endorsement. We verified the package's SHA-256, its full index, every
compressed bucket and distinct data counts. Its upstream identity is attributed by
the redistributor; no claim of byte identity with the canonical upstream release is made.

| Measured data | Count |
| --- | ---: |
| Distinct lookup keys (including phrases/inflection aliases) | 131,094 |
| Distinct lexical sense IDs | 185,129 |
| Distinct synset IDs (concepts) | 107,519 |
| Lookup-to-sense records (includes aliases) | 196,425 |
| Compressed data bytes | 20,946,681 |
| Verified compressed buckets | 256 |

These are overlapping word/sense datasets, not additive vocabulary totals. The source
is separately attributable to [Open English WordNet 2025](https://github.com/globalwordnet/english-wordnet/releases/tag/2025-edition)
(CC BY 4.0) and Princeton WordNet. Full verbatim notices:
[OEWN licence](../public/licenses/KaiLexicon-OEWN-2025.txt) and
[Princeton notice](../public/licenses/KaiLexicon-OEWN-2025-Princeton.txt). The installer
preserves both notices next to the downloaded data. Related-concept lists in this
redistribution are bounded to eight per relation. The source's English glosses and
examples are preserved, not rewritten to imply UK-specific authority.

### One-time local installation and verification

    npm --prefix packages/kaiproofread run semantic:install -- --download
    KAILEXICON_PACK_DIR="$HOME/.config/kai-ai/lexicon/oewn-2025" npm --prefix packages/kaiproofread run test:semantic

Or independently download the pinned package using `npm pack --ignore-scripts
@treehousecreations/oewn-data@2025.0.0` and pass the resulting archive file path to the
installer. The installer never executes package scripts. The 20.9 MB pack is not checked
into the repository or bundled into the iOS keyboard; install once on the host where
semantic lookup is run. The service verifies the complete pack once at startup; each
lookup reads and validates only its required compressed bucket with an eight-bucket
LRU cache. The loader never calls a provider. No API token, subscription or ongoing
lookup bill from the dataset is required. If the optional pack is absent, the existing
compact Princeton WordNet thesaurus remains the local fallback.

The SDK is platform-neutral; adding full data to the web browser or native mobile
keyboard needs separate memory, latency, attribution and packaging work. The checked-in
web editor enhancement deliberately uses the existing thesaurus shards. Tests demonstrate
financial vs riverside bank meanings, sweeteners → sweetener, business/contextual
lookup and phrases like heat pump. Real-world context ranking is lexical overlap, not
a learned language model or validated word-sense-disambiguation benchmark; it abstains
when evidence is insufficient. It never changes spelling approval or silently rewrites
the document.

Future sources: evaluate verified official OEWN 2026, open domain terminology, and optional
commercial dictionary **display-only** integrations after written licensing approval.
Oxford standard terms prohibit use with AI tools and storage outside permitted terms;
do not scrape, bulk import, train on, or route user documents to proprietary providers.
No paid sources or external provider adapters are activated in 1.6.


## KaiLexicon Professional (1.7) — reference packs

Professional vocabulary was prioritised ahead of optional commercial Dictionary Connect.
The new layer preserves the five pre-existing opt-in spellchecker subject packs and the
270,529-form catalog without modification. All new glosses are original writing references.

| Pack | Curated term/phrase entries |
| --- | ---: |
| Construction and building | 34 |
| Plumbing and heating | 34 |
| Electrical services | 34 |
| Engineering and manufacturing | 34 |
| Business and finance | 34 |
| Software and technology | 34 |
| Academic and scientific writing | 34 |
| **Total unique keys** | **238** |

The reproducible audit reports 107 exact Open English WordNet 2025 lookup keys, 91 existing
KaiLexicon catalog keys, 79 present in both and 119 present in neither. Key presence includes
aliases; it does not demonstrate that the source shares the curated domain-specific meaning.
Use the `evidence` field to distinguish lexical attestation from original curation.
The original source notices linked above remain applicable; the output includes only counts
and source flags, not upstream definitions. Evidence includes the verified semantic pack SHA-256
and catalog manifest SHA-256. The full pack is needed to regenerate the audit, not at runtime.

The SDK supports exact case-insensitive phrase lookup, regional filtering, prefix matching and
pack browsing. Its explicit document scan returns occurrences (UTF-16 offsets, longest matching
phrase first) with code, URLs and email excluded; it is not word-sense classification or
automatic correction. KaiWriter's Thesaurus can also open on a selected exact phrase within
one text node, and browse professional packs without fetching a thesaurus shard. Professional
glosses are never presented as replacement synonyms. The 238 references are **not additive**
to the 270,529 catalog or KaiKeys' existing native language pack. No new words are added to the
spelling acceptance list; the native keyboard port and measured mobile size/latency are future
work. These are writing aids, not technical, safety, financial, legal or compliance advice.

Next: expand tested domain coverage based on real user documents (with consent); introduce a
native reference lookup UI with parity tests; assess licensed display-only dictionary connectors
only where offline coverage is insufficient. No commercial source is enabled by default.


## KaiLexicon Professional Intelligence (1.8)

All seven packs increase from 34 to 44 references, totalling 308 unique terms and phrases.
Reproducible audit: 111 exact OEWN 2025 keys, 91 existing catalog keys, 79 in both,
185 in neither. Original glosses and exact source-key evidence remain separate.
New topics include method statements, hot water cylinders, fault current, dimensional
accuracy, progress payments, release candidates and research design.

Context-supported prefix suggestions use distinct matched lexical entries. Each distinct
term contributes one point, plus one for a multiword term. The leading pack must have
at least two multiword signals and a lead of two points; terms beginning with the input
prefix are excluded. Protected data is excluded. If evidence is insufficient, abstain.
An explicit selected pack takes precedence. This is conservative heuristic evidence,
not learned intent detection or a verified professional writing standard.

The deterministic portable JSON pack (`packages/kaiproofread/rules/professional-lexicon.json`)
contains original glosses and source flags. The adjacent fixture file supplies cross-platform
context examples and abstention cases. Neither contains upstream dictionary definitions or
the full WordNet pack. The existing dictionary and native language pack are not enlarged
or reclassified. Native integration is separately reviewable; iOS build and simulator
verification are release gates, not implied by web SDK tests. No external provider,
paid allowance or runtime network connection is required for these references.


## Dictionary Connect 1.9: authorised local add-ons

Open Review → Thesaurus (Shift+F7) → Dictionary Connect. This preserves offline
WordNet and the 308 professional references while adding local custom reference
glossaries. Manual links open the official Merriam-Webster and Oxford Learner's
Dictionaries websites without automatically submitting any document text or term.
The user must enter the term on the external site themselves.

Import your original entries or material explicitly authorised for local storage
and display. In Manage local glossaries, confirm rights and choose a UTF-8 JSON
file in this format:

```json
{
  "format": "kailexicon-glossary",
  "schema": 1,
  "id": "my-trade-notes",
  "title": "My trade notes",
  "author": "Your name",
  "rights": "original",
  "rightsNote": "I wrote these definitions.",
  "entries": [
    {
      "term": "project handover",
      "definition": "Our final check and document delivery before closing a job.",
      "locale": "en-GB",
      "synonyms": ["job closeout"]
    }
  ]
}
```

Rights values are `original` or `authorised-local-display`; the declaration is
not a licence verification service. Entries may include up to eight synonyms,
eight antonyms, and three example sentences. Limit: three packs of 250 entries
each, 200,000 JSON characters and 512,000 file bytes per pack. Terms support up
to five English tokens, within 80 characters. Optional locale is en-GB or en-US;
the editor shows matching entries from both variants with their labels.
Duplicate normalized terms within a pack and duplicate pack IDs are invalid.
Glossaries are reference-only and separate from personal spelling dictionaries,
prediction and automatically applied corrections.

The browser stores packs in localStorage on this origin, not an account.
Remove packs in the same panel; clearing site data also removes them.
No addon cloud sync, automatic merge, publisher API credentials, or provider
content is bundled. The local Node API optionally reads separately configured
local packs at startup; API and browser data do not automatically synchronise.

Commercial publisher API access must be negotiated separately. See
[Merriam-Webster API FAQ](https://dictionaryapi.com/info/faq),
[Oxford API terms](https://developer.oxforddictionaries.com/terms-and-conditions)
and [Oxford Learner's Dictionaries](https://www.oxfordlearnersdictionaries.com/).
Do not copy website entries into an addon without appropriate permission;
no commercial publisher API is enabled in 1.9.

The portable 1.8 professional pack remains byte-for-byte unchanged. The native
Dictionary Connect port is a separate milestone gated by KaiKeys 1.8 compilation
and device review.

## Phase 6 (lexicon 3.1.0): honest counts, more trade and business words, British usage

**Counts.** `node scripts/lexicon/count-vocabulary.mjs` measures every kind of vocabulary from
the files the app loads and writes [KAILEXICON_COUNTS.md](KAILEXICON_COUNTS.md); a test fails if
that page goes out of date. Headwords, accepted forms, inflections, discovery-only words,
definitions, senses, synonyms, antonyms, pack words, reference terms and phrase patterns are
each on their own line and are never added together. The honest headline: the British checker
accepts about 107,000 of the 270,529 forms KaiLexicon knows; the rest are discovery-only.

**The 500,000 ambition.** Reaching it with *accepted* words would mean accepting rare and
archaic forms that hide real typos (the 3.0 measurements show each larger list lets more typos
through). It is more honest to grow the parts that help writers (meanings, trade terms,
phrases) and report each count separately, as above.

**Trade and business words.** New word lists written for KaiWriter (CC0):
`scripts/lexicon/trade-words.txt` grew from 156 to 233 candidate words (plumbing, heating,
electrical, roofing, joinery, plastering, groundworks), and `business-words.txt`,
`legal-words.txt` and `technology-words.txt` are new. The build keeps a word only if neither
spelling dictionary knows it and it is not one letter from a common word, which would hide a
typo. So "unvented" (one letter from "unvested") and "screeding" ("screening") stay out on
purpose. Acronyms (RCD, EICR, HMRC) are not listed: the checker already skips capitals. Brand
names (Megaflo, Velux) are not listed either. Packs stay off by default, so other writers'
checking is unchanged; the spelling card still offers the right pack when it sees one of its
words. Result: Building and electrical 106 → 156 words, Finance and business 24 → 47,
Technology 30 → 35. Rebuilding from the sources reproduces every other file exactly (only the
build date and version change).

**Trade words checked by hand (December 2026).** Many everyday UK site words were still marked
as mistakes with the pack on, because each is one letter from a common word: "dwang" and
"twang", "coving" and "coming", "screeding" and "screening", "unvented" and "unvested". Words
in `trade-words.txt` that start with `!` have been checked by hand: the common word they are
near is not a likely slip for them, so the build keeps them. Left out on purpose: "contactor"
(it would hide a mistyped "contractor"), "unfused" ("unused") and brand names. Result: Building
and electrical 156 → 234 words. Of 396 site words tested, 125 were marked without the pack, and
7 with it, all of them left out on purpose. The 1,248 real typos in web writing are caught
exactly as before with the pack on (815 either way). Tests: `src/lib/__tests__/buildingPack.test.ts`.

**British usage that depends on meaning.** In UK English the noun is "licence" and "practice",
the verb "license" and "practise"; a length is a "metre" (a "meter" measures something); a plan
or broadcast is a "programme" (software is a "program"). These are now checked, in UK English
only, and only where the sentence settles the meaning ("your driving license", "we will licence
the software", "good practise", "4 meters wide", "the maintenance program"). They are left alone
where it could go either way ("the gas meter", "a computer program", "I went to practice").
In US English the UK forms become the US ones. -ize and -ise are never changed: both are correct
in UK spelling. Each correction is a suggestion with its reason; nothing changes by itself, and
the document's chosen language decides which way the check goes.
Tests: `packages/kaiproofread/test/britishUsage.test.ts` (12 mistakes, 9 correct sentences,
10 that must be left alone, plus capitals, US English and -ize).

### Resources evaluated (6.2)

| Resource | Licence | Status |
| --- | --- | --- |
| SCOWL / English Speller Database | MIT-like, notice kept | In use: commonness, the rarer-words list, the extended pack |
| Hunspell en-GB and en-US dictionaries | Their own notices in `src/vendor/dictionaries/*/license` | In use: the spelling checker |
| Princeton WordNet 3.1 | WordNet licence, notice kept | In use: thesaurus, definitions, subject packs |
| Open English WordNet | CC BY 4.0 | Allowed with attribution and newer than WordNet 3.1; not yet integrated. Belongs with the thesaurus work (Phase 7) |
| Word frequency | — | KaiLexicon ranks by SCOWL size level. No corpus frequency list with clear redistribution rights has been added |
| codespell misspelling list | GPL-2 | Used only to measure suggestions (Phase 5); nothing from it is shipped |
| Commercial dictionaries (Oxford, Merriam-Webster and so on) | Proprietary | Not used. They need a written licence; the app only links to their sites |
| Public-domain dictionaries (for example Webster's 1913) | Public domain | Not used: their definitions and spellings are too dated for everyday writing |

### Not done in this phase

- No new definitions, usage examples or antonyms were written: they come from WordNet, and
  inventing them would not be verifiable. A newer source (Open English WordNet) is the honest
  route.
- The trade lists are a curated start, not a complete trade vocabulary. Words one letter from a
  common word can only be accepted by a person's own dictionary.
- Healthcare and education packs were not added: most of their everyday terms are acronyms
  (GP, SENCO, GCSE) the checker already skips, or are already in the dictionaries.

## Phase 7 (lexicon 3.2.0): the meaning that fits comes first

**Verb meanings were missing.** The thesaurus build kept each word's first six senses, and
WordNet lists every noun sense before any verb sense. So for 1,468 words, including "report",
"book", "bill", "test", "order" and "charge", no verb meaning was shipped at all. The build now
keeps up to six senses of *each* part of speech: 4,431 more senses, nothing lost, and 2.7% more
data (the largest file is 1.41 MB, 0.43 MB compressed).

**Noun or verb, from the word before.** When the Thesaurus opens on a word in the document, the
word just before it decides which kind of meaning comes first: "an estimate", "the report",
"a quick check" → noun; "we estimate", "will report", "to book", "please quote" → verb. The
pane says so ("Used here as a verb (after “will”)"), and the other meanings are still listed
below. When the words before do not settle it ("copper pipes contract as they cool", the start
of a sentence, after a comma) the usual order is kept. Nothing is sent anywhere; it is a rule
over the few words before the caret (`partOfSpeechFromContext` in
`packages/kaiproofread/src/semanticLexicon.ts`).

| Measured: first meaning shown is the right part of speech | Before | After |
| --- | --- | --- |
| Practice set, 40 sentences (20 words used both ways) | 20 / 40 | 39 / 40 |
| Held back, measured once, 20 sentences (10 other words) | 10 / 20 | 20 / 20 |

**Meanings of the same kind (7.2) are still the weak part.** Within the nouns, the existing
context check (word overlap with each definition) commits only on strong evidence, and it
committed on none of these 60 sentences. So "the bank approved the loan" still shows the river
bank first, and "a quick check" shows the bank-cheque sense. Choosing between noun senses
reliably needs better meaning data (Open English WordNet's examples) or a small local model;
both are measured options for a later phase, not done here. Guessing would be worse than the
honest dictionary order.

**Not done in this phase:** formal and informal alternatives, idioms and usage examples (7.1)
need a licensed source with that information; WordNet has few examples and no register labels.
Professional vocabulary suggestions (7.3) remain the existing clarity checks, which never
replace trade terms. Links from the Thesaurus into KaiAcademy lessons (7.4) are not added.
