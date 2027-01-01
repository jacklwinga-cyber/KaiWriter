# KaiProofread 2.1.5 — offline word prediction and spelling recovery

**Status: review candidate, not the live release.** The owner-requested 2.1.4
production release was merged in [PR #158](https://github.com/jacklwinga-cyber/KaiWriter/pull/158)
at `11a6b1503e7886bc6b1f86cacdc55e9cbc5cdc14` and verified on the live
`https://kaiwriter.kainoter.com` domain: build `1.0.0-192ce8ea7476`, rules and
manifest engine 2.1.4, production HTTP 200 and unchanged CSP. Vercel deployment
`dpl_6mHh7YWiDH8ZFKqzfGnyUm73ZsPE` is ready with the production aliases.
The previous deployment remains the rollback point. No hosting settings, billing,
native release, or user data were changed. The follow-up is based on that merged
tree, not the older develop line.

## What is new in the candidate

- Dictionary-confirmed one-edit initial-letter recovery from the existing common
  word index (initial swap, added first letter, missing first letter). Lowercase
  words only; no widened name acceptance.
- Review-only missing-space recovery: rejected lowercase words can be segmented
  into two locally accepted words when an existing pair has strong frequency
  evidence and a clear margin. Existing exact contractions and curated splits
  remain preferred; valid words, personal approvals, URLs and code are protected.
- Corpus-assisted next-word ranking is opt-in. Preserve curated suggestions
  whenever a curated anchor exists. Otherwise use the immutable existing 50k
  bigram table, only evidence at least 10 tiers above its minimum, sorted by
  tier and bounded to 20 candidate lookups with locale filtering. Prefix
  completion ranks by curated match, then the same strong pair signal, then the
  existing vocabulary rank. Explicit includeExact makes an accepted completed
  singular (such as sweetener) visible.
- Review ▸ Thesaurus ▸ Word suggestions has an explicit prefix and optional
  preceding-word search, defaulting to the selected word and document dialect.
  An already completed word and approved personal words are prioritised.
  Suggestions can be looked up or explicitly used to replace the selected prefix;
  an old selection cannot silently overwrite changed text. Next-word-only
  suggestions are reference-only. No as-you-type auto-insertion.
- The web catalog module is loaded only when the user requests suggestions. Its
  loader requests only static letter shards, never the actual
  word or context. Save the lexicon for an offline first use; previously cached
  shards and approved personal vocabulary work locally. Missing shards are
  reported rather than pretending to return a complete result. The API continues
  to work on the local authenticated service with no external provider.
- Existing API defaults and response modes are unchanged. Optional booleans
  `corpus` (prediction and next) and `includeExact` (prediction) are validated.
  No new model, dependency, dataset download, automatic-fix rule or vocabulary
  count claim. The new mode is a frequency-based aid, not a trained neural model.
- KaiAcademy Thesaurus lesson and capability registry describe the actual panel;
  automatic suggestions while typing remain marked planned.

## Measured prediction quality

Same frozen public PUD/EWT corpora as the earlier scorecard, tested on adjacent
English words separated by spaces/tabs (not punctuation, compounds, or newlines),
using actual catalog API calls and locale-accepted US English entries. For prefix
prediction, the first two letters are already typed, and the target has at least
three letters. Counts include every eligible position even when the engine abstains.
The existing source data and fixed threshold were not selected using these labels.
These are public historical regression corpora, not a fresh independently collected
UK professional user test.

| Measure | PUD curated | PUD corpus | EWT curated | EWT corpus |
| --- | ---: | ---: | ---: | ---: |
| Next-word positions | 15,159 | 15,159 | 16,809 | 16,809 |
| Suggestions offered | 55 (0.36%) | 10,185 (67.19%) | 174 (1.04%) | 12,554 (74.69%) |
| Next-word correct first | 0 (0.00%) | 1,722 (11.36%) | 8 (0.05%) | 1,553 (9.24%) |
| Next-word correct top 3 | 8 (0.05%) | 2,376 (15.67%) | 23 (0.14%) | 2,553 (15.19%) |
| Top 3 among offered | 14.55% | 23.33% | 13.22% | 20.34% |
| Two-letter prefix positions | 12,325 | 12,325 | 13,196 | 13,196 |
| Prefix correct first | 540 (4.38%) | 2,697 (21.88%) | 842 (6.38%) | 3,158 (23.93%) |
| Prefix correct top 3 | 2,191 (17.78%) | 3,651 (29.62%) | 2,338 (17.72%) | 4,340 (32.89%) |

The absolute top-three next-word rate remains only about 15%, and about
20–23% when a suggestion is offered. That is not yet sufficient to enable
automatic live typing suggestions. A two-letter prefix is stronger. The
test ratchets the new actual counts as well as comparing to the old method.

Reproduce: `KAI_PREDICTION_REPORT=/tmp/prediction.json npx vitest run packages/kaiproofread/test/predictionScorecard.test.ts`.

## Spelling and grammar quality

Frozen worker benchmark, 1,248 annotated typos (556 non-words), 1,000 clean
sentences/18,576 words, unchanged versus 2.1.4:

| Measure | 2.1.4 and 2.1.5 |
| --- | ---: |
| Non-word detection | 94.2% |
| Non-word first choice | 51.8% |
| All-typo recall | 59.3% |
| All-typo first choice | 24.4% |
| All-typo top four | 27.2% |
| Genuine false flags per 1k correct words | 3.61 |
| All correction flags including dialect per 1k | 5.92 |
| Held-out grammar recall / exact correction | 89.7% / 87.9% |

The authored new initial-letter shapes and four missing-space regressions
previously failed and now pass. Protected, accepted and valid compounds stay
unchanged, and no automatic fix is generated. The historical spelling score did
not improve; the 60% non-word first-choice goal is still unmet. The frozen UK
professional spelling challenge and Fix All gates pass without lowering any
threshold. Repeated timing on Linux varies substantially; no Mac/iPhone
performance claim is made.

## Verification

- Full local language gate: 39 files, 503 passed, one intentionally skipped
  optional external comparison; final manifest verified; 18/18 local API tests.
  The candidate also adds the panel integration test to the future language gate.
- Final panel, KaiAcademy and selection regression checks: 17 passed. TypeScript
  and targeted ESLint passed. The new opt-in API's invalid-flag test initially
  found a missing boolean guard; fixed and all 18 API tests passed.
- Web build and bundle scan are release gates; no production publication of
  2.1.5 is requested or implied by this candidate.

## Next priorities

1. Independently annotated British workplace and everyday typing samples,
   including context-based real-word errors, beginning-of-word slips, missed
   spaces, and names. Report the first-choice, top-three, coverage and false
   flags separately. Do not retune against the held-out labels.
2. Improve contextual candidate recovery from both preceding and following
   words, especially real-word errors, under the existing review-only guards.
   Work toward at least 60% non-word first-choice while protecting 94.2%
   detection and genuine false flags of at most 5 per 1,000.
3. Measure prediction with three or more entered letters, actual accept/reject
   rates, latency and memory on the owner's Mac and iPhone. Prefer useful
   high-confidence abstention over always offering weak words. Only then enable
   optional live completion. No automatic insertion.
4. After the shared engine review, evaluate portable vocabulary/memory parity
   and the native KaiKeys toolbar and TestFlight separately. Web publication
   does not update a keyboard extension on a phone.
