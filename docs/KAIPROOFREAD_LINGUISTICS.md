# KaiProofread: commonly confused words (Phase 4)

This phase adds careful rules for word pairs that a spelling checker cannot catch, because both
words are real: there / their / they're, your / you're, its / it's, advice / advise, loose / lose,
principal / principle, compliment / complement and accept / except.

## How each rule decides

A rule only fires when the words around it settle the meaning. Where they do not, it stays quiet.

| Mistake | Corrected when | Left alone |
| --- | --- | --- |
| "I think **there** going to be late" | "think / said / hope…" + there/their + "going to", "not", or a state that ends the phrase | "their happy hour", "their late father", "their going rate" |
| "left **there** tools in the van" | "left / took / packed…" + there + tools, van, equipment and similar | "left there yesterday" |
| "if **your** available" | "if / when / hope…" + your + a state (available, free, ready…) that ends the phrase | "if your free trial ends", "if your right to cancel applies" |
| "thank you for **you're** payment" | you're + payment, invoice, order, account and similar | "you're welcome" |
| "I think **its** going to rain" | its + "going to", "not", or a state that ends the phrase | "its important features", "its true value" |
| "our **advise** is" | my/our/the/good… + advise, ending the phrase or before "is", "on", "about" | "let her advise on", "staff that advise on pensions" |
| "the wire was **lose**" | is/was/came/got… + lose, ending the phrase | "nothing to lose", "win or lose" |
| "the **principle** contractor" | principle + contractor, reason, source, sum and similar | "the principle of fairness" |
| "a matter of **principal**" | "matter of / in" + principal, ending the phrase | "repay in principal and interest" |
| "the kind **complement**" | a / kind / for the… + complement, ending the phrase | "a full complement of staff", "a complement to the dish", "find the complement" |
| "we **except** card payments" | we / do not / will… + except + card, cash, payments and similar | "every day except Sunday" |
| "finished **accept** the kitchen" | "is finished / are done…" + accept + the… | "Once finished, accept the changes", "They all accept the terms" |

Every rule is tested both ways in `packages/kaiproofread/test/confusedWords.test.ts`: 22 mistakes
that must be corrected and 28 correct sentences that must be left alone.

## Results

**Practice set (47 sentences written for this phase, kept outside the repository's measured
sets):** 27 mistakes and 20 correct sentences, checked through the app's full engine in British
English.

| | Before | After |
| --- | --- | --- |
| Mistakes corrected | 11 of 27 | 27 of 27 |
| Correct sentences wrongly flagged | 0 of 20 | 0 of 20 |

**Benchmark** (`npm run bench:proofread`), compared with Phase 3:

| Measure | Phase 3 | Phase 4 |
| --- | --- | --- |
| Real typos found | 58.8% | 59.3% |
| Right word in the first four suggestions | 25.6% | 25.8% |
| False alarms on clean text (per 1,000 words) | unchanged | unchanged |
| Held-out grammar set (measured only, never developed against) | unchanged | unchanged |
| Every other measure | unchanged | unchanged |

## Fixed on the way

- `main`'s "you have another thing coming" and "of" for "off" rules had been lost when the engines
  were joined in Phase 1. Both are restored there (PR 137, commit a6df88a), and the "off" rule no
  longer flags nouns such as "Back of the house".

## Not done

- These rules cover the pairs above in common sentence shapes. Other shapes are still missed on
  purpose rather than risk false alarms.
- The practice set was written for this phase; it is not an independent measurement. The held-out
  set is the independent check, and it is unchanged.
