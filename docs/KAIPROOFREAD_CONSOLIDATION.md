# KaiProofread consolidation (Phase 1), 29 December 2026

The aim was one language engine on `main`, not several competing ones. This file records what was
found, what became canonical, how it was measured and how to undo it.

## What was found

| PR | Branch | Based on | State | What it holds | Decision |
| --- | --- | --- | --- | --- | --- |
| #115 → #116 → #118 → #124 → #126 → #127 → #129 → #130 | `kaiproofread/…` chain, head `kaiproofread/2.0-contextual-intelligence` | `develop` (an old copy of `main`, 176 commits behind) | open, CI green | KaiProofread 1.3–2.0: KaiLexicon catalogue (270,529 distinct words, licensed sources), literal spans, autocorrect, context prediction, review-only contextual grammar, professional glossaries, Dictionary Connect, local service | **Merged into this branch** (it was never on `main`, so users did not have it) |
| #62 | `kai-ai/v0.9-offline-proofread` | `claude/kaiproofread-3` | open | Kai AI v0.9 on KaiProofread 1.3.1, 162 commits behind | Not merged: superseded by the chain and by `main` |
| #63 | `claude/local-ai-research` | `main` | open | local AI research | Not merged (the owner asked for it to stay open); Phase 4 work |
| #64 | `claude/language-platform` | `main` | open | shared manifest, platform packs | Not merged here; reviewed again in Phase 3 |
| #67 | `claude/fresh-benchmarks` | `main` | open | fresh held-out benchmark | Not merged here; the held-out set stays measure-only |

`main` already had the strongest grammar engine (contextual grammar "3.0", ranked spelling,
web and e-mail address checks), but called itself 1.3.0. The chain called itself 2.0.0. The
merged engine is **2.1.0**: one version for the package, the shared rules file and the app.

## How the two were joined

- `main`'s rules stay in charge where both had one (repeated words, spelling ranking, non-prose
  masking of links and e-mail addresses).
- The chain's additions sit on top: literal spans (code, quotes, names), the catalogue and
  lexicon, document consistency, and its review-only contextual grammar.
- Address checks (`web-address`, `email-address`) now run on the real text and are the only
  findings allowed inside links and addresses. Every other finding inside a link is dropped.
- Grammar now sees the whole sentence around a link. Before, a blanked-out link broke the
  sentence and hid mistakes next to it ("my mothers father (see https://…)").
- "will effect the market" is flagged again (the chain had narrowed this rule). Things people
  really do bring about ("will effect the changes", "effect the repairs", "effect their release")
  are left alone. There are tests for both.

- `main`'s rules for "you have another thing coming" and "of" for "off" ("turn of the lights",
  "he took of his coat") are kept. The "off" rule no longer flags nouns ("Back of the house",
  "the first drop of the season"), a false alarm it had on `main`. The older branch's narrower
  "pour over the report" rule stays, so "pour over the ice" is not flagged.

**Correction (same day):** the first push of this PR lost those two `main` rules while it
resolved a conflict, and its benchmark had been measured just before that. They are restored
and everything was measured again; the table below is from the corrected code.

## Measured against `main` (same benchmark, same data)

| Measure | `main` | 2.1.0 |
| --- | --- | --- |
| False alarms per 1,000 words of correct text | 8.34 | 8.34 |
| Grammar cases found | 100% | 100% |
| Grammar first suggestion right | 94.1% | 94.1% |
| Coverage set found | 93.1% | 93.1% |
| Web typos found | 58.9% | 58.8% |
| Web typos, first suggestion right | 22.4% | 22.4% |
| Optional suggestions per 1,000 words | 7.70 | 7.81 |
| Rewrites that change a name, number or negation | 0 of 25 | 0 of 27 |

Why the last three moved:

- **Web typos 58.9% → 58.8% (one case).** On `main` that one "hit" was a long-sentence note
  that ran into a web link and happened to cover the error. It was not a real catch. 2.1.0
  drops notes that run into links, so the count is lower but more honest.
- **Optional suggestions 7.70 → 7.81, rewrites 25 → 27.** Two new "toward / towards"
  consistency notes appear where one document mixes both spellings. They are optional
  suggestions, not corrections, and change no meaning.
- "very very" and "really really" are no longer flagged as repeated words. The chain decided
  these are normal emphasis, and there is a test for it.

The held-out sets were measured only. No rule was written against them.

## Still to do (later phases)

- There are two contextual rule sets: `context.ts` (in use, from `main`) and
  `contextualGrammar.ts` (the chain's, review-only). Phase 2 should fold them into one.
- The old PRs stay open until the owner decides. Nothing was deleted or rewritten.

## Undo

`main` is untouched until this PR is merged. After a merge, reverting the merge commit returns
the engine to `main`'s 1.3.0. The chain's PRs stay open as the record of its history.
