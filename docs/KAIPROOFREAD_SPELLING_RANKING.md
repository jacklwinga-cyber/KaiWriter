# KaiProofread: putting the right spelling first (Phase 5)

A spelling checker is only as good as its first suggestion. This phase improves which words are
offered for a misspelling and in what order. It does not change which words are flagged: false
alarms on correct text are exactly as before.

## What changed

**Ranking by how people really mistype.** Suggestions used to be ordered by the plain number of
letters changed. Now an ordinary lower-case word is ranked by a weighted distance
(`typingDistance` in `packages/kaiproofread/src/spelling.ts`) plus how common the word is:

| Slip | Cost | Example |
| --- | --- | --- |
| A missed letter | 0.6 (0.45 if it doubles a neighbour) | "featurd" → "featured", "adress" → "address" |
| An extra letter | 0.9 (0.5 repeated, 0.75 next to its neighbour on the keyboard) | "untill" → "until" |
| A neighbouring key or a mixed-up vowel | 0.75 | "thw" → "the", "seperate" → "separate" |
| Two letters swapped | 0.6 | "teh" → "the" |
| Any other change | 1 | |
| A contraction without its apostrophe | 0.3 | "im" → "I'm", "thats" → "that's" |
| A phrase people often type as one word | 0.3 | "alot" → "a lot", "infact" → "in fact" |

How common a word is adds 0 to 0.4 (from KaiLexicon's SCOWL levels), so a slip on a common word
beats a rarer word that is the same number of letters away, but a much closer rare word still
wins. A possessive is not treated as a missing apostrophe ("potatos" → "potatoes", not
"potato's"), and only a fixed list of phrases counts as a missed space, so "delayis" offers
"delays", not "delay is".

**Finding more candidates.** The dictionary's own suggestions stop at the first word one letter
away. For an ordinary word, KaiWriter now also searches its common words, two letters deep, or
three for words of eight letters or more ("garenteed" → "guaranteed", "accidantely" →
"accidentally"). The search only compares words that share the first or second letter and gives
up on a word as soon as it cannot be close enough, so it adds about a millisecond a misspelt word
(each word is worked out once per document).

**Names are untouched.** A capitalised word the dictionary does not know is often a name, so its
suggestions keep the dictionary's order and its candidates are unchanged, and the checks that
decide whether to flag it see exactly what they saw before: no name is newly flagged. (Ranking
capitalised words the new way as well would lift the benchmark's first-suggestion score to about
50.5%, but it reorders names, which an existing test deliberately prevents.)

**AutoCorrect is unchanged.** KaiWriter only ever changes text by itself through AutoCorrect: a
fixed list of known corrections, which can be switched off, never touches words in the personal
dictionary, and is a single undo step. The new ranking only orders the suggestions a person
chooses from; it never applies one.

## Results

Three practice sets were used while working; none is in the repository's measured sets.

| Set | First suggestion right, before | After | Right word in the first four, before | After |
| --- | --- | --- | --- | --- |
| Real misspellings from codespell's list (1,829 whose correct word the dictionary knows) | 87.9% | 90.4% | 92.1% | 95.0% |
| Typing slips generated from common words (1,557) | 91.5% | 93.3% | 98.5% | 99.6% |
| Web-writing slips (missing spaces and apostrophes, 46) | 67.3% | 95.9% | 71.4% | 100% |

**Held back and measured once at the end:** another 926 misspellings from codespell's list, never
looked at while working: first suggestion right **88.4% → 91.4%**, right word not offered at all
**6.9% → 3.3%**.

**Benchmark** (`npm run bench:proofread`, real typos marked by annotators in the English Web
Treebank), compared with Phase 4:

| Measure | Phase 4 | Phase 5 |
| --- | --- | --- |
| Misspellings: first suggestion is the correction | 47.3% | 49.5% |
| All typos: first suggestion is the correction | 22.4% | 23.3% |
| All typos: correction among the first four | 25.8% | 26.6% |
| False alarms on clean text, recall, grammar, held-out set | unchanged | unchanged |

Codespell's list is GPL-2 licensed and was used only to measure; nothing from it is in KaiWriter.

## Tests

- `packages/kaiproofread/test/ranking.test.ts`: the weighted distance, the ranking rules, the
  apostrophe and missed-space cases and where they must not apply.
- `src/lib/__tests__/spellingSuggestions.test.ts`: real first suggestions from the British
  dictionary for misspellings the measurements showed improving, and correct text left unflagged.

## Not done

- The brief also lists sentence context, grammatical fit and the user's own past corrections as
  ranking signals. KaiWriter has no word-pair statistics yet, so context is not used; that belongs
  with Phase 6 (the language knowledge base).
- "cant", "wont" and "alright" are real words to a dictionary, so the spelling checker cannot
  correct them; that is a job for the grammar rules.
- About half of the real typos in the benchmark are real words used wrongly ("inks" for "links").
  A spelling checker cannot see those; only context can.
