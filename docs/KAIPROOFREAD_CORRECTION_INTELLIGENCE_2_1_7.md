# KaiProofread 2.1.7 — independent correction intelligence

Date: 1 January 2027 (UK). Base: deployed KaiProofread 2.1.6, main
`6f9b90b2bfe36555e34dc1722351230c551e00eb`.

## Production baseline

PR #168 passed GitHub CI and Native Wry recovery checks, was merged, and
deployed to Vercel production (`dpl_HRGiJepHgy277oKNgirFbiXt4Voc`).
The live `https://kaiwriter.kainoter.com/language/manifest.json` returned
2.1.6 and `/build.json` returned `1.0.0-42ed91413757`, both HTTP 200.
The deployment's aliases include kaiwriter.kainoter.com and kaiwriter.com.
The scoped 15-minute server error/fatal log query returned no matching
groups; this does not establish browser/device error-free operation.

## New work

1. Sound-spelling candidate index from the already licensed local unigram
   vocabulary. Conservative English grapheme folds (e.g. ph/f, shun/tion,
   silent initial letters, c/k/s, double consonants) support phonetic
   misspellings and multi-letter slips. Strict and relaxed vowel-shape
   keys are approximate, not a pronunciation model. Lookups are bounded,
   locale-dictionary confirmed, preserve known splits/contractions, established
   contextual ranks and compatible one-edit fixes. No unknown word is accepted
   by frequency alone; no new automatic correction eligibility.
2. Frequency-ranked **explicit** prefix search: exact form, curated context,
   strong bigram evidence, existing unigram tier, dictionary rank. Existing
   API default behavior is unchanged. Opt in with `frequencyRank: true` on
   `/v1/predict` (mode `frequency-ranked-prefix`). The KaiWriter Word suggestions
   pane uses the opt-in mode. The next-word mode without a typed prefix is unchanged.
3. Explicit chosen-word learning in Word suggestions. Only a successful
   document replacement via Use learns the word; no search or surrounding
   context is recorded. Up to 200 single words, counts and last-selection
   times, stored locally; exact forms and the personal dictionary remain
   first, and a learned candidate must remain approved in the selected
   locale or in an enabled dictionary pack. Disabled learning, forgetting,
   and validated backup/restore are supported. The pane also shows an
   explicit label for enabled pack terms.
4. Irregular noun and verb base-form lookup (children/child, written/write,
   etc.) with exact matched entries taking precedence. A base-form label
   warns the person to review grammar before using bare-form synonyms.

No additional external API, language model, licence, dependency, cloud
data or service costs. New sound candidates are review-only.

## Measurements

The new `bench/data/spelling-2.1.7.json` challenge was authored and frozen
before running the new mechanism. It is a targeted development benchmark;
it does not establish independent UK accuracy. The unchanged frozen
professional spelling and external PUD/EWT datasets remain regression gates.

| Targeted UK challenge | 2.1.6 | 2.1.7 |
|---|---:|---:|
| Phonetic error detection | 22/22 | 22/22 |
| Phonetic intended word first | 14/22 | 19/22 |
| Phonetic intended word top four | 15/22 | 20/22 |
| Multi-letter intended word first | 15/16 | 16/16 |
| Multi-letter intended word top four | 16/16 | 16/16 |
| False flags on corrected twins and controls | 0/56 | 0/56 |
| Existing professional first choice | 68/70 | 68/70 |
| Existing professional top four | 69/70 | 69/70 |
| Existing professional false flags | 0/90 | 0/90 |

Unresolved challenge examples: akshun/action (second), teknik/technique,
nolij/knowledge. Avoid forcing these ambiguous matches.

| External benchmark measure | 2.1.6 | 2.1.7 |
|---|---:|---:|
| Nonword detection (556) | 94.2% | 94.2% |
| Nonword first choice | 51.8% | 52.0% |
| All typo detection (1,248) | 59.3% | 59.3% |
| All typo first choice | 24.4% | 24.4% |
| All typo top four | 27.2% | 27.3% |
| Genuine false alarms/1,000 words | 3.61 | 3.61 |
| Total flags/1,000 including dialect | 5.92 | 5.92 |
| Held-out grammar recall | 89.7% | 89.7% |

Only the two improved old baseline floors were ratcheted. No threshold
was lowered. These are small overall spelling gains, not a breakthrough
in general spelling accuracy.

### Prefix prediction with two typed letters and preceding word

Same real text positions, same selected dictionary, same three choices,
with actual outcomes rather than a synthetic word-count claim.

| Corpus | Positions | 2.1.6 first | 2.1.7 first | 2.1.6 top 3 | 2.1.7 top 3 |
|---|---:|---:|---:|---:|---:|
| PUD news | 12,325 | 2,697 (21.88%) | 4,016 (32.58%) | 3,651 (29.62%) | 5,516 (44.75%) |
| EWT web | 13,196 | 3,158 (23.93%) | 4,936 (37.41%) | 4,340 (32.89%) | 6,870 (52.06%) |
| Combined | 25,521 | 5,855 (22.94%) | 8,952 (35.08%) | 7,991 (31.31%) | 12,386 (48.53%) |

The 2.1.7 mode adds unigram frequency **after** exact, curated and pair
evidence; unknown frequencies are not invalid vocabulary. These historical
news/web corpora are not newly labelled UK business text; controls are
authored, not an independent evaluator. Live automatic prediction remains
disabled pending native device and latency testing.

## Verification

- 44 language test files, 516 passed, one pre-existing skip.
- 20 local HTTP API tests, all passed, including phonetic review-only
  behavior and opt-in frequency ranking; default contracts preserved.
- Production web build, typecheck and secret scan passed (362 files).
- Linux/Node benchmark: 24,896 words took 586 ms (previous 540 ms);
  360-word passage took 37.9 ms (previous 17.9 ms). Concurrent build/test
  load was not controlled. Re-measure cold/warm latency on Mac and iPhone
  before enabling live suggestions. No speed uplift claimed.
- Candidate prepared separately; no 2.1.7 live deployment until GitHub CI
  passes and release reviewed.

## Native KaiKeys handoff / remaining work

KaiKeys default main currently reports the initial commit. The visible
`kaiproofread/native-reliability-gate-20261231` branch at
`bdfd2d8a05320ad137ba56227cde47179982e2fd` contains an explicitly
uncompiled native candidate patch. Do not merge new native work against
the initial branch or present that patch as a verified iPhone build. The
Linux workspace has no Swift compiler, Xcode, signing or connected iPhone.
Identify the exact TestFlight source branch and build first.

Use the 2.1.6 and 2.1.7 JSON challenge fixtures, the SDK phonetic test
(`test/phonetic.test.ts`), and the frozen prediction scorecard as the
cross-platform contract. Port the bounded local phonetic indexing and
frequency-ranking rules against the shipped locale-approved KaiKeys
dictionary, invalidate caches on locale/dictionary changes, preserve
existing toolbar actions and local personal dictionary, and keep raw
context off-network. The rules manifest's exported lists do not implement
the TypeScript sound-ranking algorithm by themselves. Validate candidate
parity, false alarms, protected fields, sentence boundaries, stable
cursor replacement, memory/extension latency and on-device behavior
before any TestFlight upload. Do not claim native parity from web tests.

Next: independent UK business and trade evaluation by a separate
labeller, higher accuracy on real-word and ambiguous phonetic errors,
controlled performance on real hardware, and native integration.
