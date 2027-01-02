# KaiProofread 2.1.9 — shared language intelligence

**2 January 2027 · release candidate based on deployed 2.1.8**

## Purpose and boundaries

Improve the shared offline SDK rather than depending on the web editor's
additional dictionary suggestion layer. Keep KaiWriter's existing spelling,
grammar, prefix predictions and learned vocabulary intact. The engine adds
no external service, model, dependency or data licence. All candidate
recovery is review-only; the dictionary still decides acceptance and the
autocorrect allowlist is unchanged.

### General spelling recovery

- Retrieve a rejected word's plausible replacement using both immediate
  neighbours and the existing, licensed 50,000-pair corpus. Require two
  positive signals, a strong margin, at most two edits, and actual dictionary
  acceptance in the selected locale. Preserve an existing one-edit leader.
- Use the existing 40,000-word corpus as a bounded fallback when the supplied
  dictionary leaves review slots empty or its first choice is far from the
  typed word. Length, first/second letters and suffix buckets bound search;
  the suffix bucket can help when both initial letters are wrong. Only real
  locale-accepted candidates are returned. Preserve established close
  candidates rather than guessing. Static indexes are lazy; occurrence-independent
  recovery is reused within a spelling pass. No stored document text or cloud call.
- Do not expand error-flagging rules. Genuine words, personal approvals,
  literal spans and exact contractions retain existing safeguards.

### Context-sensitive vocabulary

- Rank existing thesaurus alternatives **within their current WordNet sense**
  using strong two-sided phrase frequency. Show a phrase-frequency match, not
  a claim that every synonym is interchangeable. Keep other meanings and
  alternatives, and require the person to choose a replacement. Abstain on
  inflections, stale selection offsets, punctuation, newlines and masked
  literal spans.
- Expose enabled, locale-compatible personal dictionary-pack alternatives in
  the KaiWriter Thesaurus, separately labelled from WordNet. These are
  existing user-supplied entries, not new spell-acceptance or learned synonym
  claims. No external API requests are required.
- The authenticated local `POST /v1/thesaurus` accepts optional `context`
  and `at` (UTF-16 offset of the exact selected word). Context is bounded to
  1,600 code units, selection is validated, and requests are metered. Plain
  `{ "word": "aid" }` retains its old shape. Example:
  ```json
  {"word":"aid","context":"We will aid you with the project.","at":8}
  ```
  A supported sense may return `contextualAlternative: "help"`; this is
  contextual usage evidence, not automatic rewriting. Definitions and other
  existing endpoints retain their original request schema.

## Frozen 300-case general typing challenge

The project sampled 300 distinct lower-case source words from the existing
English PUD external sentences using seed `0x4b414932`. Each of five
corruption classes has exactly 60 labels. The original word must be valid in
the British English web dictionary and the corrupted token must be rejected.
Known literal spans are excluded. Mutations are generated from the source word
and seed, never from suggestion outputs; the fixture was generated and the web
baseline run before the new recovery code. Source sentence IDs and UTF-16
ranges reference `pud.json` (UD English PUD, CC BY-SA 3.0), rather than
duplicating the corpus. The fixture is committed unchanged.

This is **synthetic typing-error coverage on external source text**, not an
independent human-labelled UK business error set. In particular it contains
only dictionary-rejected corruptions, so detecting 300/300 is not a claim of
100% detection across real typing errors.

| First-suggestion / top-four counts | 2.1.8 | 2.1.9 |
|---|---:|---:|
| Web worker, first | 263/300 | 263/300 |
| Web worker, top four | 293/300 | 293/300 |
| Standalone SDK, first | 264/300 | 267/300 |
| Standalone SDK, top four | 284/300 | 294/300 |
| SDK two substitutions, first | 36/60 | 39/60 |
| SDK two substitutions, top four | 44/60 | 54/60 |
| Correct target words flagged, web/SDK | 0/300 | 0/300 |

The standalone run uses the same British nspell dictionary as the local
reference service and the existing rank file, without the web worker's
SCOWL augmentation. The first experimental candidate was rejected after
one previously correct web suggestion was displaced; final rules preserve
close leaders and fill otherwise unused review slots. The fixed fixture,
source, labels and test denominator did not change.

Reproduce the verified measurements from repository root:
```sh
KAI_219_VERIFY_FIXTURE=1 KAI_219_REPORT=/tmp/typing-web.json \
  KAI_219_SDK_REPORT=/tmp/typing-sdk.json \
  npx vitest run src/lib/__tests__/spelling219.test.ts
KAI_BENCH_REPORT=/tmp/external.json npm run gate:language
```
The baseline measurement can be reproduced on the 2.1.8 engine with the
same fixture/test and `KAI_219_BASELINE=1`. The ordinary CI gate never
regenerates the fixture or bypasses thresholds.

## Broad external accuracy

The frozen PUD/EWT benchmark is unchanged in the revised candidate:
nonword detection 94.2%, nonword first choice 52.0%, all-typo recall
59.3%, all-typo first 24.4%, top four 27.3%; 3.61 genuine false alarms
per 1,000 clean words, 5.92 including dialect differences. Held-out
grammar recall 89.7%, exact correction 87.9%. No wider accuracy uplift
is claimed. First-choice accuracy and broader real-word detection are
still priority research gaps.

## Final verification

- 49 language test files, 535 passed, one existing skip. The frozen
  fixture was regenerated in memory and matched exactly.
- 22 local API tests passed, including existing authentication and
  validation, plus contextual thesaurus compatibility and selection tests.
- Changed-file ESLint, TypeScript application production build, rules and
  manifest checks, and the secret scan (362 built files) passed.
- Previous professional spelling challenge retained 69/70 first suggestions,
  with no flags on 90 clean controls. Existing targeted contextual and
  phonetic challenge gates passed.
- Final concurrent Linux benchmark measured 24,896 words in 914 ms and
  the paragraph workload in 21.8 ms (Node 24.24.0). Machine and concurrent
  load differ from earlier phases; no speed improvement or phone latency
  claim. The new index's memory and mobile latency need device testing.
  The full suite took 139.41 s including synthetic checks.

## Deployment and interoperability

2.1.8 was shipped independently after remote CI passed (production commit
`f7b7ebce279435daadfae56a8e741f66cf5fd295`; live build
`1.0.0-189ce5f78bcf`). 2.1.9 is a separate candidate. The existing
prefix prediction and learning behaviour is preserved, not newly
benchmarked as improved. Native iOS/Android, macOS and TestFlight are not
verified by this Linux workspace. The shared SDK tests and frozen fixture
are suitable for native regression handoff, not proof of native deployment.

Next: independently labelled UK work documents, general real-word typing
errors, calibrated contextual rankings and real-device latency testing.
The engine needs reliable, consented, anonymised spelling/error examples
from actual usage rather than more narrowly authored rules alone.
