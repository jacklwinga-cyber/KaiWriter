# KaiProofread 2.1.2 — offline spelling ranking and correction-memory follow-up

Date: 29 December 2026. Base: `main` at `18b8791c1b69d22b389361cc6a43747bffb18bed` (includes the 2.1.1 consolidation and the UK trade vocabulary update). This is an incremental candidate for review, not a production release or a new competing engine.

## What changed

- A close dictionary spelling tie can now be reordered using an explicit phrase from the existing, locally authored phrase-context table. For example, the British dictionary now puts `date` first in `Please confirm the daty` and `hearing` first in `I look forward to heerng`. Without the phrase the original ranking is retained. No new data was downloaded or trained on benchmark labels.
- The context is limited to the preceding few words of the same passage. A candidate must already be offered by the dictionary pipeline, be the only compatible candidate, and be close in typing distance (at most two unweighted edits and within 0.25 weighted edits of the leading candidate). Capitalised names, contractions, and split-word leading suggestions are not reranked. Detection, offsets, accepted words and all automatic-fix eligibility remain unchanged. The cache stays context-independent, so two occurrences of the same typo may receive different ordering.
- Review & Proofread now learns a spelling choice only after a successful explicit replacement, shares correction memory with the live underline card, and refreshes other visible suggestions when that local memory changes. No sentence or surrounding text is added to that memory. Disabling learning immediately returns to the ordinary order; stale or failed edits are not learned. Existing backup and clear controls apply.
- The current benchmark gate now separately checks non-word first-choice accuracy, non-word recall, and top-four coverage. This prevents a drop in spelling ranking being hidden by overall grammar accuracy. The script also runs spelling-suggestion, memory, and Review pane integration tests.
- Engine version, generated rules and integrity manifest are updated together to 2.1.2. No server, network lookup, subscription, new dependency, native keyboard update or deployment is introduced.

## Frozen benchmark results

Measured using `KAI_BENCH_WRITE=1 npx vitest run src/lib/__tests__/proofreadBenchmark.test.ts --maxWorkers=1` on a Linux runner with Node 24.24.0. The checked-in baseline remained byte-for-byte unchanged. Neither the held-out grammar nor the EWT/PUD data was modified.

| Metric | Base 2.1.1 | Candidate 2.1.2 |
| --- | ---: | ---: |
| Genuine false alarms per 1,000 clean words | 3.61 | 3.61 |
| Non-word spelling detection (556 real misspellings) | 94.2% | 94.2% |
| Non-word first suggestion correct | 49.5% | 49.5% |
| All typos detected (1,248) | 59.3% | 59.3% |
| All typos first suggestion correct | 23.3% | 23.3% |
| All typos correction in top four | 26.6% | 26.6% |
| Previously measured grammar validation recall (58 cases, seen before) | 89.7% | 89.7% |
| Correct grammar validation twins flagged | 0/88 | 0/88 |
| Optional rewrites changing names, numbers or negation (proxy) | 0/27 | 0/27 |

The two real British dictionary phrase examples are authored regression cases, not an independently labelled accuracy corpus. The overall first-choice score **has not risen**, and the 60% goal is still unmet. The benchmark timed a 24,896-word document at 464 ms here; the recorded base used different hardware and Node 22, so this is not evidence of a speed improvement or regression. A first parallel gate run hit the existing 500 ms grammar timing assertion (663 ms); it passed when run alone. Do not relax the threshold or claim device performance from this machine.

## Next work

1. Freeze a new UK business and trade spelling/grammar evaluation set, independently reviewed and separate from training. Include legal names, addresses, amounts, quotation language and common informal messages; include exact-match and correct sentence controls.
2. Research and licence an appropriate redistributable frequency/context dataset or use owner-authorised text. Evaluate candidate generation vs ranking separately and use only the development split to tune. Report spelling detection, top 1/3/4, abstention, false alarms, latency and memory together. Do not advertise 60% before passing it.
3. Test this on the owner's real Mac and iPhone and use the versioned engine as the source for KaiKeys parity; verify native pack freshness, keyboard suggestion ranking, and grammar behavior in real host apps. Keep external AI opt-in and do not require it for core corrections.
4. Retire superseded PRs and make `main` the default only with repository-owner approval. The current branch is based on `main`; no older branches are rewritten or closed.
