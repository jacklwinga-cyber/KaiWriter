# KaiLexicon (version 3.0.0)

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
| Extended vocabulary pack | 39,817 | Off by default (see below) |
| Subject packs | legal 74, medical 406, finance 24, technology 30, academic 781, building and electrical 107, nature 264, arts, music and sport 115 | Off by default |

The KaiHub brief set a target of 500,000 entries. The sources allow it, but not without making
checking worse. SCOWL's largest lists hold about 309,000 forms. Above size 70 they are mostly
rare or archaic forms ("liltingnesses", "sulfuret"), and each one is a word that would quietly
hide someone's typo. So KaiLexicon stops at size 70, and reports what it really holds.

## Extended vocabulary and the new packs (3.0)

- **Extended vocabulary** holds 39,817 real but less common words from SCOWL size 70 that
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
| `public/lexicon/thesaurus/<a–z>.json` | Review ▸ Thesaurus | 12 MB in 27 files (largest 1.35 MB, about 0.4 MB compressed), 74,958 entries | One file per first letter, only when a word is looked up; kept offline after that by the service worker |
| `public/lexicon/packs/<subject>.json` | Subject word packs | 1–12 KB each | Only when a pack is switched on; then stored as a dictionary add-on in the workspace |
| `public/lexicon/manifest.json` | Versions, counts and SHA-256 of every output | — | Checked by the test suite |

## Sources and licences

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

## Rebuilding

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
