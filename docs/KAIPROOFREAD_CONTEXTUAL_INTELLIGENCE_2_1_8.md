# KaiProofread 2.1.8 — contextual misspelling intelligence
**2 January 2027 — candidate, based on the deployed 2.1.7**

## Scope

This is an offline, deterministic, review-only increment to the shared engine;
it does not add a network service or a model. It does not increase permission
to automatically change a user's text.

- Add twelve constrained real-word confusion rule families covering financial
  paid/payed, proceed/precede, complaint/compliant, personal/personnel,
  role/roll, access/excess, sight/site and team morale. Do not treat the
  legitimate nautical verb “payed out” or “insure that” as definite errors.
  Rules require grammatical/semantic anchors and ordinary lowercase targets;
  they use the same protected literal, UTF-16 offset and review-only path as
  the earlier contextual rules.
- Add a small original professional collocation index: both adjacent tokens
  must match one frame. Prefer a unique, locale-accepted candidate already
  within two edits, or a compatible sound-spelling candidate within six
  edits and a four-character length difference. No candidate is invented
  from a frame alone. The relaxed vowel fold is only used with this additional
  two-sided evidence. Exact split/contraction preservation and prior personal
  acceptance checks remain in force. No new datasets or third-party licences.
- Examples: district **counsl** issued → council; legal **counsl** advised →
  counsel; practical **nolij** of → knowledge; written **kwotashun** for →
  quotation; welding **teknik** during → technique.
- Existing grammar/spelling endpoints, review workflow, personal vocabulary,
  predictions and thesaurus remain available. Real-word checks are contextual
  grammar findings, not dictionary invalidations; use the full Proofread
  workflow to see them.

## Measured local results

The challenge `packages/kaiproofread/bench/data/contextual-2.1.8.json` was
authored and frozen before the first local baseline run. It is deliberately
targeted project-authored regression coverage, **not an independently authored
or representative human evaluation**. Measured through the web document worker
with British English and the existing local dictionary.

| Measure | 2.1.7 before | 2.1.8 after |
|---|---:|---:|
| Contextual real-word targets detected and first-ranked | 0/24 | 22/24 |
| Difficult nonwords detected | 18/18 | 18/18 |
| Difficult nonwords first-ranked | 9/18 | 18/18 |
| Difficult nonwords top four | 12/18 | 18/18 |
| Correct twins and controls with flags | 2/76 | 2/76 |
| Earlier 2.1.7 phonetic challenge first-ranked | 19/22 | 20/22 |
| Earlier 2.1.7 multi-edit challenge first-ranked | 16/16 | 16/16 |
| Earlier 2.1.7 corrected twins/controls with flags | 0/56 | 0/56 |
| Earlier professional spelling first-ranked | 68/70 | 69/70 |
| Earlier professional spelling corrected controls flagged | 0/90 | 0/90 |

The two contextual labels left unfixed are “insure that”, a usage distinction
not a certain misspelling across English varieties. They remain in the original
denominator, rather than removing the cases to inflate recall. The same two
pre-existing line-start capitalization false alarms on wrapped lines remain in
both versions; no new false alarms on the 76 controls. The older phonetic
challenge still misses “teknik description” and “more nolij of” without a
sufficiently distinctive frame. The professional test is spelling-only and
still does not detect the valid word “payed”; full proofread does in the
specific financial context.

Reproduce (from repo root):
```sh
KAI_SPELL218_BASELINE=1 KAI_SPELL218_REPORT=/tmp/contextual-report.json \
  npx vitest run src/lib/__tests__/spelling218.test.ts
KAI_BENCH_REPORT=/tmp/external-report.json npm run gate:language
```

For an actual before run, use the 2.1.7 source with the same unchanged fixture
and measurement test. The baseline override only bypasses assertions, not
the measurement. Production CI does not set that override.

## External comparison and limitations

The frozen PUD/EWT clean and typo corpus gate is the independent external text
regression sentinel, not a new independently labelled UK business benchmark.
The prior baseline was 94.2% nonword detection and 52.0% nonword first choice;
all-typo recall 59.3%, first choice 24.4%, top four 27.3%; 3.61 genuine false
alarms per 1,000 clean words, 5.92 including dialect differences. These figures
were unchanged in both whole-language 2.1.8 runs. Held-out grammar recall remained 89.7% and exact correction remained 87.9%. The final local measurement processed 24,896 words in 413 ms (Linux, Node 24.24.0, concurrent test run); this is not a device latency claim. The broad spelling and
precision goals remain open; targeted improvement is not evidence of general
accuracy improvement. Existing raw denominator and baseline are not lowered.

## Verification

- Final language gate: 46 test files, 529 passed, one existing skip.
- 21 local HTTP API tests passed, including the new review-only, protected
  text and personal vocabulary checks.
- Changed TypeScript/JavaScript lint, rules/manifest verification,
  application production build and secret scan (362 files) passed.
- Production 2.1.7 was merged and deployed separately; live manifest returned
  engine 2.1.7 and build endpoint returned `1.0.0-bb95dc0e6b43`.

## Release and cross-app handoff

The versioned SDK, web worker, API tests and language manifest describe this
candidate. No native Swift/Android code or TestFlight upload is implied.
The portable JSON challenge can be reused by KaiKeys once its actual release
branch and device toolchain are confirmed. The 2.1.8 candidate must pass remote
CI and production verification before release. For the next increment,
prioritise general real-word detection and independently labelled business text,
then real device latency and context-sensitive correction; avoid growing an
unbounded set of memorised phrases. More dictionary entries alone are not
a substitute for ranking and calibrated confidence.
