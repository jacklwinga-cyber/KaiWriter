# KaiProofread 2.2.5 — contextual spelling and inflected vocabulary

**2 January 2027 · release candidate dependent on 2.2.4**

## Scope

- A separate bounded sound-spelling index for short rejected tokens with
  distinctive final j and shur/zhur spellings, derived from the existing
  licensed frequency vocabulary. For instance, typed terminal j can match
  conventional -ge/-dge; a relaxed vowel-group/silent-letter match requires
  two-sided corpus evidence and a clear margin. A unique strict match
  may lead only when the existing shortlist has no comparable strict sound
  or stronger context. No new external corpus, provider, acceptance rule,
  automatic correction, personal-data persistence, or billing change.
- Independent strong two-sided evidence can protect a direct adjacent swap
  from an incompatible looser sound ranking. Dictionary, existing
  phrase/context, exact splits, approval and explicit memory still win.
- Real local WordNet adjective/adverb lookup for unresolved comparative
  and superlative forms, including y-to-i, consonant doubling and ordinary
  endings. Exact entries always win; the base-form lookup requires a
  relevant sense rather than taking an unrelated noun. Both the compact
  thesaurus and semantic lexicon share the new candidate logic. The
  existing UI already labels base forms and asks users to review grammar.
  The semantic API reports the inflected match. No new vocabulary count
  claim, no arbitrary synonym generation, no automatic edits.

## Measured targeted gains

The **fixed authored development challenge** in
`bench/data/spelling-2.2.5.json` contains 54 labelled cases with 37 clean
controls, recorded before code changes.

| Measure | 2.2.4 | 2.2.5 |
|---|---:|---:|
| Detected (all) | 54/54 | 54/54 |
| Correct first (short sound cases) | 13/28 | 17/28 |
| Correct top four (short sound cases) | 15/28 | 19/28 |
| Correct first (ordinary typing slips) | 25/26 | 26/26 |
| Correct top four (ordinary typing slips) | 26/26 | 26/26 |
| Correct first (all) | 38/54 | 43/54 |
| Correct top four (all) | 41/54 | 45/54 |
| Clean control passages flagged | 0/37 | 0/37 |

Recovered `nolij` → knowledge in “a lack of nolij about the system,”
`brij` → bridge (two contexts), `prezhur` → pressure and `wrok` → work.
The pre-existing severe-spelling challenge also now returns the correct
first suggestion in all 24 cases. These are targeted development results,
not overall spelling accuracy. Ambiguous short sound spellings still
cause misses (e.g. `gaj`, `lissens`, `heit`); the engine deliberately
does not guess beyond its evidence.

### Inflected vocabulary (real existing local WordNet files)

Thirty fixed authored comparative/superlative lookup cases were recorded
before implementation (no exact entries in the comparison set).

| Measure | 2.2.4 | 2.2.5 |
|---|---:|---:|
| Correct thesaurus base word | 3/30 | 30/30 |
| Correct base with adjective/adverb-only senses | 0/30 | 30/30 |
| Correct semantic dictionary base word | 0/30 | 30/30 |

Examples: happier → happy, biggest → big, healthiest → healthy, sunnier
→ sunny (formerly the unrelated noun sunni). Explicit exact noun entries
such as drier, thinner and fitter still work; sweetener and sweeteners
remain available. This is morphological lookup coverage, not new headwords
or a guarantee of correct synonyms in all sentence contexts.

## Existing independent external benchmark

The external 1,000-sentence clean / 1,248 injected typo scorecard passed
with metrics identical to 2.2.4: 3.61 genuine false flags/1,000 words
(5.92 including dialect), 59.3% all-typo recall, 24.4% first choice,
27.3% top four, 94.2% nonword recall and 52.0% nonword first choice.
The 24,896-word Linux scan took 393 ms (not a controlled comparison).
Grammar and meaning-preservation gates passed. There is no evidence of
broad spelling accuracy uplift on this external benchmark. Predictive
ranking is intentionally unchanged from 2.2.4; its regression gates still
apply. Future improvements need more independently labelled natural typos.

## Release gates

- 28 loopback API tests passed, including exact offsets and review-only
  spelling, accepted words, semantic base labels and correct POS.
- 563 language tests passed across 62 files, with one pre-existing skip (including external scorecard).
- Manifest check, production TypeScript/Vite build and 363-file bundle secret scan passed. Existing large-chunk and ineffective-dynamic-import warnings remain.
- Native Safari/iPhone and KaiKeys/TestFlight not tested or released.
- Release in order: 2.2.4 must pass CI and enter main before 2.2.5 can
  be considered for production. Never skip the earlier release gates.
