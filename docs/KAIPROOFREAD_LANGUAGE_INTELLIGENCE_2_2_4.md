# KaiProofread 2.2.4 — conservative predictive vocabulary and severe spelling recovery

**2 January 2027 · release candidate based on production 2.2.3**

## What changed

- Adaptive next-word prediction fills otherwise vacant review slots with
  actual lower-tier retained bigrams, independently checked against the
  chosen UK/US dictionary. No arbitrary unigram fallback; no displacement
  of stronger previously ranked candidates.
- Explicit gap editing adds one optional following word alongside one to
  four preceding words. Eligible candidates with support from both word
  pairs are promoted. A fully typed valid exact completion stays first;
  personal vocabulary and explicit learned completions retain precedence in
  KaiWriter. Without following context prefix ranking is unchanged.
- The same bounded mode is available through the existing local authenticated
  API and the real Review / Thesaurus / Word suggestions panel. Input remains
  ephemeral; only static letter files are fetched by the web panel. The local
  server meters both context fields. No third-party provider, new paid API,
  telemetry or vocabulary purchase.
- The rejected-word spelling engine has a narrow sound-suffix fallback
  for long severe errors ending in sounded -shun or -sun. It requires a
  unique dictionary-accepted candidate from the existing frequency data,
  a matching stem sound skeleton and bounded edit distance. It runs
  only when all prior candidate stages return an empty list. No existing
  leader, accepted word, personal choice or autocorrect allowlist changes.

## Fixed authored severe-spelling development challenge

| Metric | 2.2.3 | 2.2.4 |
|---|---:|---:|
| Detected | 24/24 | 24/24 |
| Correct first suggestion | 20/24 | 23/24 |
| Correct in top four | 20/24 | 23/24 |
| Clean control passages flagged | 0/28 | 0/28 |

Recovered `recomendasun` → recommendation, `exajerashun` → exaggeration,
and `komunikashun` → communication. `nolij` → knowledge remains unsolved
in this challenge. This is targeted development coverage, not an overall
spelling-accuracy estimate; detection itself was already 100%.

## Prediction evaluation

Identical deterministic positions (token index modulo 3), independent
existing PUD and EWT corpus texts. First 300 sentences per corpus are
development, remaining sentences held-out. The same target and preceding
context are used before/after. The baseline does not receive following context;
the explicit gap and prefix modes receive the intact right neighbour in the
new engine. These scores measure the benefit of the new *mode*, not a
claim that ordinary end-of-sentence prediction has right context. Corpus
slices have been used in earlier milestones and are not a fresh private
test set. No training or alteration of corpus data occurred.

| Held-out mode | Positions | 2.2.3 first | 2.2.4 first | 2.2.3 top 3 | 2.2.4 top 3 |
|---|---:|---:|---:|---:|---:|
| Next word (left context only) | 8,037 | 11.76% | 12.64% | 18.60% | 20.55% |
| Gap (explicit following word) | 6,933 | 12.72% | 17.11% | 20.14% | 25.72% |
| Prefix (two or three letters, following word) | 3,891 | 20.79% | 21.49% | 49.11% | 49.94% |

Next-word suggestion coverage: 79.93% → 86.24% of held-out positions.
Gap coverage: 80.69% → 86.77%. Prefix coverage: unchanged 99.72%.
All four corpus/partition rows improve first and top-three counts for next,
gap and prefix modes; the test freezes prior position counts and requires
no decrease in coverage or accuracy. This is not a learnt neural prediction
model; traditional next-word accuracy remains low.

The existing full next-word regression also passed on all 31,968
positions: 3,994 first choices (12.49%) and 6,396 top-three choices
(20.01%). The previously frozen no-following-word prefix ranking gates
passed unchanged.

## Existing external spelling/grammar scorecard

The 1,000-sentence clean and 1,248 injected-typo metrics match the prior
frozen scorecard exactly: 3.61 genuine false alarms/1,000 words (5.92
including dialect), 59.3% all-typo recall, 24.4% all-typo top one, 27.3%
all-typo top four, 94.2% nonword recall and 52.0% nonword top one. The
existing full scorecard passed, including the grammar, meaning-preservation
and performance gates. 24,896-word document scan: 402 ms on this Linux
runner (not a controlled device comparison). This is *not* a broad accuracy
uplift; the authored severe-error gains did not alter the external typo score.

## Release gates

- Targeted browser/SDK tests: 11 passed.
- Local authenticated API tests: 26 passed.
- Generated rule and language manifests: engine version 2.2.4.
- Full language regression: 559 tests passed across 60 files, one pre-existing skip (including external scorecard).
- Production build and bundle checks: see release PR.
- No native Safari or iPhone verification; no KaiKeys release or TestFlight
  upload. No claim of external API replacement for general generative tasks.
- Production deployment requires required GitHub CI checks and explicit
  verification of the live language manifest.
