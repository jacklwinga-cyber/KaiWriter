# KaiProofread benchmarks

Measured with `npm run bench:proofread` on 2026-12-16, using KaiWriter's offline
pipeline exactly as the Spelling & Grammar pane runs it (background worker, American English
dictionary, all checks on, default settings). The data is described in
`packages/kaiproofread/bench/data/README.md`. The normal test run fails if accuracy drops below
these numbers (`packages/kaiproofread/bench/baseline.json`).

## False alarms on correct writing

1000 edited news and Wikipedia sentences (18,576 words, UD English PUD).

| Measure | Result |
| --- | --- |
| Corrections (spelling, grammar, punctuation) per 1,000 words | 27.99 |
| Sentences with at least one correction | 33.7% |
| Optional suggestions (clarity, style, tone) per 1,000 words | 7.7 |

Everything reported in this set is a false alarm or optional advice. By kind: clarity 140, spelling 512, style 3, grammar 8.

Most frequent false corrections:

- 491 × spelling: Possible spelling error. Choose a replacement or add this wo
- 21 × spelling: UK spelling. In US English this is spelled differently.
- 4 × grammar: In this phrasal verb the word is “off”.
- 1 × grammar: Use “a” before a consonant sound (“a F1”).
- 1 × grammar: Use “a” before a consonant sound (“a M”).
- 1 × grammar: Repeated word.
- 1 × grammar: Use “were” with you, we or they.

Words the dictionary does not know (mostly names and foreign words): de (6), tumour (5), Qing (5), Achaemenid (4), Danevirke (4), Kesha (4), Uber (3), defence (3), Seagal (3), Papua (3), Bogd (3), Khaan (3), Shen (3), Roma (3), Winstone (3).

### Meaning check for optional suggestions

Of the 25 optional suggestions (clarity, style, tone) with a replacement in this set,
0 would drop or add a name, a number or a negation (“not”, “no”, “never”) if applied.
This is an automatic proxy: it cannot tell whether other rewordings keep the meaning, which is
why rewrites are only ever suggested, never applied automatically.

## Real typos in web writing

1,248 typos marked by annotators in the English Web Treebank, in 1,055 sentences.

| Measure | All typos | Misspellings (not dictionary words) |
| --- | --- | --- |
| Errors | 1248 | 556 |
| Found (recall) | 55.6% | 93.3% |
| First suggestion is the correction | 20.2% | 43.9% |
| Correction among the first four suggestions | 24.2% | |

The rest of the typos are real words used wrongly (*inks* for *links*, *contradict* for
*contradicts*), which a dictionary cannot catch.

## Grammar and usage errors

68 errors written for this benchmark, each with a corrected twin (`grammar-cases.json`).

| Measure | Result |
| --- | --- |
| Found (recall) | 100.0% |
| A suggestion gives exactly the corrected sentence | 94.1% |
| Corrected twins and controls wrongly flagged (grammar or punctuation) | 0 of 70 |

Error types not caught yet: none.

The rules were written with this set in view, so these numbers flatter them. The held-out set
below is the fairer measure.

### Held-out set

58 different errors and 30 tricky correct sentences (`grammar-heldout.json`), written after the
sentence-level rules and not used to write them.

| Measure | Result |
| --- | --- |
| Found (recall) | 87.9% |
| A suggestion gives exactly the corrected sentence | 86.2% |
| Corrected twins and controls wrongly flagged (grammar or punctuation) | 0 of 88 |

Error types with misses: comparative, confused, its-its, misheard, pronoun, their-there, your-youre.

History, for honesty: on its first run the held-out set found at least 49 of the 58 errors and
wrongly flagged 3 correct sentences ("Their going rate", "better then than", and "She and I
are" from an older duplicate rule). Those three false alarms were then fixed, and "did went"
and "might of forgotten" were added, so the set has been seen once; new held-out cases should
be added before the next round of rule work.

## Speed

Intel(R) Xeon(R) Processor @ 2.10GHz (4 cores), Node v22.23.5.

| Measure | Result |
| --- | --- |
| Building the dictionary (once per worker) | 95 ms |
| Checking a 24,896-word document (about 50 pages), dictionary warm | 225 ms (110,618 words a second) |
| Checking one 360-word passage | 5.4 ms |

In the app this work runs in the background worker, so typing is not blocked while a long
document is checked; the pane shows progress and a new check cancels the old one.
