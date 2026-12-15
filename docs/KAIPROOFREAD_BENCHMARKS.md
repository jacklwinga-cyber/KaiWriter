# KaiProofread benchmarks

Measured with `npm run bench:proofread` on 2026-12-15, using KaiWriter's offline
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

## Real typos in web writing

1,248 typos marked by annotators in the English Web Treebank, in 1,055 sentences.

| Measure | All typos | Misspellings (not dictionary words) |
| --- | --- | --- |
| Errors | 1248 | 556 |
| Found (recall) | 54.9% | 93.3% |
| First suggestion is the correction | 19.2% | 42.4% |
| Correction among the first four suggestions | 23.3% | |

The rest of the typos are real words used wrongly (*inks* for *links*, *contradict* for
*contradicts*), which a dictionary cannot catch.

## Grammar and usage errors

68 errors written for this benchmark, each with a corrected twin (`grammar-cases.json`).

| Measure | Result |
| --- | --- |
| Found (recall) | 47.1% |
| A suggestion gives exactly the corrected sentence | 41.2% |
| Corrected twins wrongly flagged | 0 of 70 |

Error types not caught yet: agreement, apostrophe, comma-splice, comparative, conditional, confused, its-its, noun-form, pronoun, spacing, than-then, their-there, verb-form, word-choice, your-youre.

## Speed

Intel(R) Xeon(R) Processor @ 2.10GHz (4 cores), Node v22.23.5.

| Measure | Result |
| --- | --- |
| Building the dictionary (once per worker) | 97 ms |
| Checking a 24,896-word document (about 50 pages), dictionary warm | 219 ms (113,499 words a second) |
| Checking one 360-word passage | 6.5 ms |

In the app this work runs in the background worker, so typing is not blocked while a long
document is checked; the pane shows progress and a new check cancels the old one.
