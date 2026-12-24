# Fresh held-out benchmark (24/12/2026)

KaiHub brief, section 15. `packages/kaiproofread/bench/data/fresh-2026-12.json` was written after all
current rules and **committed before its first run** (commit 2233951), so it cannot have been used
to tune KaiProofread. Measure only: never develop rules against it. If a rule is ever tuned on its
examples, write a new set.

Run: `npx vitest run src/lib/__tests__/freshBenchmark.test.ts`. Use `KAI_BENCH_WRITE=1` only to
record a new baseline after an engine change.

Contents, in everyday UK trades and office writing:
- 60 grammar and usage errors, each with its corrected sentence;
- 30 correct sentences that look like the error patterns (its/it's, there/their, had had, that that…);
- 50 sentences with one real-world spelling slip each.

## Results (first run)

| Measure | Result |
| --- | --- |
| Grammar recall (errors found) | 63.3% (38 of 60) |
| Grammar precision (flags on the error itself) | 100% |
| Exact correction offered in the first three | 60.0% |
| False alarms on the 90 correct sentences | 2 (2.2%): "that that" and "had had", both correct English |
| Spelling slips detected | 100% (50 of 50) |
| Right spelling first / in the first three | 90% / 92% |
| Speed | 3.2 ms per sentence |
| Memory growth for the whole run | 58 MB of JavaScript heap (includes loading the dictionaries) |

### What it misses (all 22 are listed in `bench/fresh-results.json`)
- **Subject–verb agreement with plural nouns** ("The new sockets works", "The tenants has", "Our van are"): 6 of 10 missed.
- **their / there / they're and you're / your**, when the sentence around them has to be read to decide: 5 missed.
- **Word confusions** (except/accept, loose/lose, bare/bear, past/passed, whose/who's, compliment/complement, weather/whether): 7 missed.
- A sentence starting with lower case on its own line, a question ending in a full stop, and "Me and Sam will…".

### False alarms
"that that" and "had had" are flagged as repeated words, although both are correct here. The doubled-word rule should leave these two pairs alone.

These are measurements, not targets. Improvements should be developed on the development sets
(`grammar-cases.json`, `ewt.json`, `pud.json`), then checked once on this set.
