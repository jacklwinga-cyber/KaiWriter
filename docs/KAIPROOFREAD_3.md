# KaiProofread 3.0: what is in the engine

KaiProofread runs on the device, needs no network, and does not depend on any AI service.
External AI is an optional extra that the person turns on. This page maps the eleven parts the
KaiHub brief asks for to the code, and says plainly what each one does today.

| Part | Where | Status |
|---|---|---|
| 1. Spelling | `packages/kaiproofread/src/spelling.ts` with the Hunspell dictionaries in `src/vendor/dictionaries`, frequency-ranked suggestions | Working. 97.1% of misspelled non-words in web writing are found |
| 2. Grammar | `grammar.ts` (patterns), `sentence.ts` (word classes and short patterns), `context.ts` (3.0 contextual rules) | Working. Every area in the brief has rules (see [the benchmarks](KAIPROOFREAD_BENCHMARKS.md)) |
| 3. Context | `sentence.ts` tagger and `context.ts`: rules read the words around a word and, for fragments, run-ons, splices and questions, the whole sentence | Working, rule-based |
| 4. Punctuation | `grammar.ts` punctuation rules, `context.ts` (comma splices, run-ons, question marks) | Working |
| 5. Vocabulary | `vocabulary.ts` (misheard phrases, confused words), KaiLexicon packs (`docs/KAILEXICON.md`) | Working |
| 6. Sentence structure | `context.ts` (fragments, run-ons, word order), `grammar.ts` (fragments as optional advice) | Working |
| 7. Clarity and readability | `clarityTone.ts`, `readability.ts` | Working, optional suggestions only |
| 8. Style and tone | `clarityTone.ts` (tone goals: neutral, friendly, formal…), `englishVariants.ts` (UK/US) | Working, optional suggestions only |
| 9. Personal learning | Words the person adds to their dictionary or accepts (`ctx.accepted`) are never flagged again. Fuller learning (ranking, “never suggest”) is part of the KaiKeys learning engine phase | Partial |
| 10. Local neural model | Evaluated and **not shipped**: tested models changed the meaning of correct sentences ([evaluation](KAIPROOFREAD_NEURAL_EVALUATION.md)) | Not included, on purpose |
| 11. Cloud AI | `src/lib/aiRewrite*.ts`: only when the person chooses a provider and asks for a rewrite | Optional, off by default |

## Rules for every check
- A rule fires only where the surrounding words settle the meaning. Missing an error is better than flagging correct writing.
- Names, numbers, technical words and capitalised words in the middle of a sentence are left alone.
- Every finding is a suggestion. Nothing is changed until the person chooses a fix.
- Rewrites (clarity, tone) are never applied automatically. The benchmark checks that they don't drop or add a name, a number or a negation.

## How accuracy is kept honest
`npm run bench:proofread` measures four things:
- false alarms on 1,000 edited news sentences;
- real typos in web writing;
- a development grammar set;
- a held-out grammar set and the 3.0 coverage set.

The normal test run fails if any number gets worse. Rules written with a set in view are labelled as such in [the benchmarks](KAIPROOFREAD_BENCHMARKS.md).
