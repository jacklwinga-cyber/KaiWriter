# KaiProofread scorecard (Phase 12), 29 December 2026

Every number here comes from a run of a test in this repository on the date shown. Nothing is estimated. Spelling, grammar and optional style advice are counted separately throughout.

## Against the brief's proposed targets (12.4)

| Measure | Before | Now | Target | Met? |
|---|---|---|---|---|
| Genuine false alarms per 1,000 correct words (1,000 news sentences, American English) | 5.98 | **3.61** (engine 2.1.1) | ≤5 | Yes |
| Held-out grammar recall (`fresh-2026-12`, 60 errors, frozen, never tuned against) | 73.3% | **80.0%** | ≥75% | Yes |
| Correct held-out sentences wrongly corrected (90) | 0 genuine | 0 genuine | ≤5% | Yes |
| Misspellings: first suggestion is the correction (556 real non-word typos in web writing) | 47.3% | 49.5% | ≥60% | **No** |
| Correct sentences changed by a local model, after the guard (Phase 10, 400 fresh sentences) | 17% raw | 3.8% | ≤2% | **No**: no model approved |
| Offline: web app's defined offline test (Phase 3) | partly verified | passes | 100% | Yes for the web app; native apps not tested |

Notes:
- **Engine 2.1.1 (fewer false alarms):** a capitalised word in the middle of a sentence is now taken as a name (Fallon, Reddit, Siri, Uber) unless the evidence of a slip is strong: two letters swapped ("Unlce"), a first letter typed twice ("Sstaff"), a long common word, or one letter from a name the dictionary knows ("Hoston"). Typos caught in web writing: 59.3%, the same as before (one real slip lost, "Bramen"; one gained). Tuned only on news sentences 1–200; the held-out sets were measured, not tuned against.

- **The held-out rise from 73.3% to 80.0%** is the effect of Phases 4 to 9. Those phases were developed against other sets. The held-out file lives only on PR #67's branch, and was read once for this measurement. One caveat from earlier still stands: two false alarms on this set were fixed in Phase 4 of KaiWriter 1.0 with knowledge of it.
- **The two held-out correct sentences that get a correction** are "labour" and "favourite" checked as American English. That is correct for the chosen dialect, so they are not counted as genuine false alarms. The same rule is used for the 5.98 figure.
- **Precision.** Every grammar correction on the held-out wrong sentences was on the error itself in KaiWriter 1.0 Phase 4. None of the 90 correct sentences got a genuine correction now. That meets "≥95%" on this set, but 90 sentences is a small sample.

## Side by side with free checkers

These figures use the same data, the same scoring script logic and American English. LanguageTool and Harper were measured in KaiWriter 1.0 Phase 4 and were not re-run. KaiProofread was re-run today with `src/lib/__tests__/languageScorecard.test.ts`, which copies their scoring exactly: each sentence is checked on its own, and a typo counts as found when any finding covers it.

| | KaiProofread today | KaiProofread (main) | LanguageTool 6.6 offline | Harper 3.2 |
|---|---|---|---|---|
| Corrections per 1,000 words of correct news writing | **10.93** | 10.93 | 18.03 | 29.88 |
| Real typos in web writing found (1,248) | 60.5% | 60.1% | **61.2%** | 59.5% |
| … first suggestion right | 22.9% | 22.0% | **31.6%** | 25.1% |
| … right in the first three | 25.6% | 24.8% | not measured | not measured |
| Held-out grammar errors found (60) | **80.0%** | 73.3% | 76.7% | 60.0% |
| Held-out correct sentences given a correction (90, dialect spellings included) | **2** | 2 | 2 | 4 |
| Held-out spelling slips found / right first (50) | 100% / **96%** | 100% / 96% | 100% / 94% | 100% / 88% |
| Second grammar set (`grammar-heldout`) found (58) / correct twins corrected (88) | **89.7%** / 2 | 89.7% / 2 | 74.1% / 3 | 51.7% / 3 |
| Grammar coverage set found (101) / correct twins corrected (143) | **93.1%** / 5 | 93.1% / 5 | 58.4% / 4 | 37.6% / 10 |

Read with care:

- **The second grammar set and the coverage set were written for KaiProofread.** The coverage set was developed against, and the second set has been measured many times since, so they favour KaiProofread. Only the `fresh-2026-12` rows are a fair contest.
- **On news writing, the per-sentence figure (10.93) is higher than the benchmark's 8.34.** Checking whole documents gives the engine more context. This table checks one sentence at a time, the way the other tools were run.
- **LanguageTool still finds slightly more web typos and ranks the right word first more often.** Its large n-gram data was not used, and it would likely do better with it.
- **Commercial checkers (Grammarly, Microsoft Editor) were not measured.** They need an account and send text to their servers, so a fair offline run was not possible.

## Other measures the brief asks for (12.3)

| Measure | Result | Where measured |
|---|---|---|
| Corrected sentence accuracy: a suggestion gives exactly the corrected sentence | practice 94.1%, held-out (grammar-heldout) 87.9%, coverage 90.1% | `proofreadBenchmark.test.ts` |
| Fix All: held-out errors fixed exactly / correct sentences changed | 47 of 58 / 0 of 30 | `docs/KAIPROOFREAD_FIX_ALL.md` |
| Meaning preservation: optional rewrites that change a name, number or negation | 0 of 27 | `proofreadBenchmark.test.ts` |
| Meaning preservation: local-model rewrites stopped by the guard | all changes to amounts, dates, names, quotes and negation refused | `correctionGuard.test.ts` |
| Real misspellings from codespell's list: right first / in first four | 90.4% / 95.0% | `docs/KAIPROOFREAD_SPELLING_RANKING.md` |
| **Next-word prediction** | see below | `languageScorecard.test.ts` |
| Personal vocabulary retention | added words, kept-as-written words and picked corrections survive reload, export and import | `personalVocabulary.test.ts`, Phase 8 browser test |
| Speed: 24,896-word document, warm | 337 ms | `proofreadBenchmark.test.ts` |
| Speed: local API, one sentence / 350 words | 22 ms / about 180 ms | `docs/KAIPROOFREAD_API.md` |
| Memory: local API server | about 190 MB | same |
| Offline success | web app offline test passes; KaiKeys and desktop apps not tested | `docs/KAIPROOFREAD_OFFLINE.md` |

### Next-word prediction: a real gap

KaiWriter's next-word list is small and curated on purpose: it says nothing when it has no evidence. Measured on every word of 1,000 news sentences and 1,000 web sentences:

| | News (17,289 positions) | Web writing (18,740 positions) |
|---|---|---|
| Positions where one word before gets a list | 57 (0.3%) | 185 (1.0%) |
| … real next word in the first three | 8 (14%) | 23 (12%) |
| Positions where a longer phrase gets a list | 229 | 202 |
| … real next word in the first three | 7 | 24 |

So prediction rarely gets in the way, but it rarely helps either. Making it useful needs word-pair counts from a large text collection whose licence allows shipping. That is a decision for a later phase, not something to fake here. The test fails if any of these counts drops.

## Datasets (12.1)

| Kind of writing in the brief | Set | Labelled by | Role |
|---|---|---|---|
| Correct professional writing | `pud.json`, 1,000 news and Wikipedia sentences | Universal Dependencies (independent) | false-alarm control |
| Ordinary messaging, real spelling mistakes | `ewt.json`, 1,248 real typos in web writing | Universal Dependencies (independent) | recall and ranking |
| Deliberate grammar errors, contextual real-word errors | `grammar-cases.json` (development), `grammar-v3.json` (coverage) | written for KaiProofread | development |
| Same | `grammar-heldout.json` | written for KaiProofread, kept apart | validation |
| Same, plus spelling slips | `fresh-2026-12.json` (PR #67's branch) | written before its first run, frozen | held-out evaluation |
| Real misspellings | codespell's list (Phase 5) | codespell project (independent) | ranking |
| British English | dialect rules and tests (Phase 6) | written for KaiProofread | tests only, **no correct British text control yet** |
| Names, foreign words | inside `pud.json` | independent | most remaining false alarms are here |
| Financial information, protected content | Fix All and guard tests | written for KaiProofread | tests only |
| Technical and trade terms, business letters, document formatting, ambiguous structures | **none yet** | | gap |

Honest limits:

- **Only the Universal Dependencies and codespell data were labelled by someone else.** The grammar sets were written for this project; they are kept apart and frozen, but that is not independent labelling.
- **Still missing:** a set of correct British writing, trade and business letters, and formatting. Each needs real, licensed or owner-supplied text, with no private customer details.

## Release gate (12.5)

`npm run gate:language` runs before any language-engine change is merged:

| Check | What fails it |
|---|---|
| Benchmark against the saved baseline | any fall in recall, exact fixes or meaning checks, or a rise in false alarms |
| Correct-text controls | any genuine correction on the precision sets |
| Protected content | the guard or Fix All changing numbers, amounts, dates, names, quotes or negation |
| Prediction | any count above dropping |
| Engine and resource tests | KaiProofread package, shared language platform, lexicon, offline dictionary, worker |
| Manifest | engine or data changed without regenerating `public/language/manifest.json` |
| Local API | any of the 15 HTTP tests over a real server |

It passed on 29 December 2026: 31 test files, 441 tests, the manifest check and 15 API tests.

Checks outside the gate:

- **Long documents** are covered by `npm run test:perf`.
- **Native parity** needs the KaiKeys and desktop builds (Phase 17).
- **The held-out comparison** runs only on request (`KAI_COMPARE=<folder with fresh-2026-12.json>`), so it stays a measurement and is never something to tune against.
