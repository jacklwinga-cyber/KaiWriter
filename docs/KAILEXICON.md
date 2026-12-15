# KaiLexicon

KaiLexicon is the word data behind KaiWriter's offline writing help. It is built by one script
from two permissively licensed sources and committed to the repository, so building the app
needs neither source.

| Output | Used for | Size | Loaded |
| --- | --- | --- | --- |
| `src/vendor/lexicon/rank-en.txt` | Ordering spelling suggestions (common words first) | 0.8 MB (0.25 MB compressed), 84,210 words | Inside the language worker, with the spelling dictionaries |
| `public/lexicon/thesaurus/<a–z>.json` | Review ▸ Thesaurus | 12 MB in 27 files (largest 1.35 MB, about 0.4 MB compressed), 74,958 entries | One file per first letter, only when a word is looked up; kept offline after that by the service worker |
| `public/lexicon/packs/<subject>.json` | Subject word packs | 1–12 KB each | Only when a pack is switched on; then stored as a dictionary add-on in the workspace |
| `public/lexicon/manifest.json` | Versions, counts and SHA-256 of every output | — | Checked by the test suite |

## Sources and licences

- **SCOWL / ESDB** by Kevin Atkinson (github.com/en-wl/wordlist), MIT-like licence. Only levels
  35–60 are used (the common words), which needs only the main notice:
  `public/licenses/SCOWL.txt`.
- **Princeton WordNet 3.1** (npm `wordnet-db` 3.1.14), WordNet licence (permissive, notice
  required): `public/licenses/WordNet.txt`.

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
npm run lexicon:build -- --scowl wordlist/data/scowl-pre.txt --wordnet package/dict
npm run bench:proofread   # re-measure, then commit the data and the benchmark together
```

## Limits

- English only. The thesaurus has no inflection: looking up "running" finds "run" and offers
  base forms ("sprint"), which you may need to adjust.
- WordNet's topic labels are uneven, so the packs are small (26–781 words) and include some
  older or rare words. They only stop words being flagged; they never add suggestions.
- WordNet glosses are American in spelling.
