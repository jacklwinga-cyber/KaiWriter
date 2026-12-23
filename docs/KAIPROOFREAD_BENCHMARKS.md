# KaiProofread benchmarks

Measured with `npm run bench:proofread` on 2026-12-23, using KaiWriter's offline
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
| Found (recall) | 60.0% | 97.1% |
| First suggestion is the correction | 20.5% | 43.7% |
| Correction among the first four suggestions | 24.4% | |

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
| Found (recall) | 89.7% |
| A suggestion gives exactly the corrected sentence | 87.9% |
| Corrected twins and controls wrongly flagged (grammar or punctuation) | 0 of 88 |

Error types with misses: comparative, confused, misheard, pronoun, their-there, your-youre.

History, for honesty: on its first run the held-out set found at least 49 of the 58 errors and
wrongly flagged 3 correct sentences ("Their going rate", "better then than", and "She and I
are" from an older duplicate rule). Those three false alarms were then fixed, and "did went"
and "might of forgotten" were added, so the set has been seen once; new held-out cases should
be added before the next round of rule work.

## Coverage of every grammar area (KaiProofread 3.0)

101 errors, about four for each grammar area in the KaiHub brief, and 42
correct sentences that look like the patterns (`grammar-v3.json`). The set was written before the 3.0 rules and
measured first, then the rules were written with it in view, so it shows coverage rather than a fair
accuracy figure. The earlier held-out set above is the fairer check that nothing was overfitted.

| Measure | Before the 3.0 rules | Now |
| --- | --- | --- |
| Found as a correction (recall) | 44.6% (45 of 101) | 93.1% |
| A suggestion gives exactly the corrected sentence | 36.6% | 90.1% |
| Found only as an optional suggestion (clarity or style) | not measured | 6 |
| Corrected twins and controls wrongly flagged (grammar or punctuation) | 0 of 143 | 0 of 143 |

Found as corrections, by area (before → now):

| Area | Before | Now |
| --- | --- | --- |
| apostrophe | 3 of 4 | 4 of 4 |
| article | 3 of 4 | 4 of 4 |
| capitals | 2 of 4 | 4 of 4 |
| comma-splice | 1 of 3 | 3 of 3 |
| comparative | 3 of 4 | 4 of 4 |
| conditional | 1 of 3 | 3 of 3 |
| confused | 2 of 5 | 5 of 5 |
| double-negative | 0 of 3 | 3 of 3 |
| fragment | 0 of 3 | 1 of 3 |
| homophone | 2 of 6 | 6 of 6 |
| idiom | 3 of 4 | 4 of 4 |
| irregular | 3 of 4 | 4 of 4 |
| modal | 2 of 4 | 4 of 4 |
| possessive | 2 of 3 | 3 of 3 |
| preposition | 0 of 4 | 4 of 4 |
| pronoun | 2 of 4 | 4 of 4 |
| punctuation | 3 of 4 | 4 of 4 |
| redundant | 0 of 4 | 0 of 4 |
| run-on | 0 of 3 | 3 of 3 |
| singular-plural | 0 of 4 | 4 of 4 |
| subject-verb | 1 of 4 | 4 of 4 |
| tense | 1 of 4 | 4 of 4 |
| transcription | 4 of 5 | 4 of 5 |
| uk-us | 4 of 4 | 4 of 4 |
| verb-form | 3 of 4 | 4 of 4 |
| word-order | 0 of 3 | 3 of 3 |

Redundant wording (“return back”, “end result”) and sentence fragments are reported on purpose as
optional clarity suggestions, not corrections, because they are often deliberate. Informal words
(“gonna”) are only flagged when the tone goal is set to Formal.

## Speed

Intel(R) Xeon(R) Processor (4 cores), Node v22.24.0.

| Measure | Result |
| --- | --- |
| Building the dictionary (once per worker) | 80 ms |
| Checking a 24,896-word document (about 50 pages), dictionary warm | 291 ms (85,678 words a second) |
| Checking one 360-word passage | 21.4 ms |

In the app this work runs in the background worker, so typing is not blocked while a long
document is checked; the pane shows progress and a new check cancels the old one.
