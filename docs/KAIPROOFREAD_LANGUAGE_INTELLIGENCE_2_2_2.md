# KaiProofread 2.2.2 — personal correction recall and silent-letter recovery

Date: 2 January 2027

## Scope

The goal is a more independent, useful spelling service, not adding a new
provider or changing the detection threshold. The 2.2.1 production release
was confirmed ready on Vercel; the public language manifest reported 2.2.1.

- A selected spelling correction can now be restored to the local worker's
  shortlist even when the ordinary dictionary did not suggest it. This
  applies only to rejected lowercase single words, with exact typo matching,
  a bounded edit distance, current dictionary or explicitly approved
  personal vocabulary validation, and most-recent valid selection first.
  Known words, protected literals, and the engine's exact contractions and
  segmentation suggestions are not changed by the new recall stage. The
  ordinary dictionary cache is not personalized. No new automatic edits.
- In KaiWriter, successful explicit spelling replacements in the document
  editor also record the chosen word in the existing, bounded completion
  memory. The Word suggestions panel validates the active locale before
  promoting remembered vocabulary. No raw keystrokes, sentences or context
  are stored. The learner remains optional, the local worker receives at
  most 500 choices, and the completion list stays capped at 200. Forgetting
  a correction and forgetting a completion are separate operations. Older
  choices are not retroactively promoted into the completion list.
- The shared SDK exposes an optional caller-supplied
  `rememberedCorrections` list. The existing HTTP API contract remains
  unchanged; personal memory is not sent to an online provider or to the
  local HTTP service. KaiWriter's one-off spelling and chunked document
  worker both use the new option. Other generic text-field popups retain
  the previous behavior; they do not add learning from raw text.
- A separate bounded strict sound index covers common silent consonant
  spelling families (such as *mb*, *bt*, *eipt*, *igh*, *eigh* and *alk*).
  It is sourced from the existing licensed frequency vocabulary and checked
  against the active dictionary. Approximate sound evidence is review-only;
  established phrase/context wins remain protected. Ambiguous alternatives
  do not take the first position without sufficient evidence. No lexicon,
  training dataset, neural service, or network dependency was added.

## Before and after

The 20 scored examples in `src/lib/__tests__/spelling222.test.ts` were
authored and measured before implementing the change. The 15 separate clean
controls include ordinary words and possible real-word traps. This is a
focused development challenge, not an independently labelled test corpus.

| Measure | 2.2.1 | 2.2.2 |
|---|---:|---:|
| Errors detected | 20/20 | 20/20 |
| Correct first suggestion | 5/20 | 8/20 |
| Correct among first four | 12/20 | 14/20 |
| False flags on clean controls | 0/15 | 0/15 |

New first-choice successes: *suttle → subtle*, *plumer → plumber*,
*chawk → chalk*. *lites → lights* and *brite → bright* enter the first
four. Remaining difficult cases include *hite → height*, *wayt → weight*,
*nite → night* and *bort → bought*. The personal-recall test demonstrates
that explicitly remembering *hite → height* can recover the absent option
on a future check, without altering the ordinary list for other users.

The independent existing PUD/EWT scorecard completed in 91.95 seconds.
Every recorded accuracy value was byte-for-byte identical to the frozen
2.2.1 benchmark baseline:

| Measure | Both versions |
|---|---:|
| Genuine false alarms / 1,000 clean words | 3.61 |
| Corrections / 1,000 including dialect | 5.92 |
| All-typo recall | 59.3% |
| All-typo first choice | 24.4% |
| All-typo top four | 27.3% |
| Nonword recall | 94.2% |
| Nonword first choice | 52.0% |

The approximately 24,896-word check took 993 ms on the Linux benchmark
runner. This is not a controlled hardware or speed comparison. No
overall independent accuracy uplift is claimed. In particular, real-word
confusions, context-dependent ranking, and severely misspelled words
remain important weaknesses.

## Release and native handoff

The release gates include the existing scorecard, targeted SDK, worker,
completion and privacy controls, generated manifest check, local HTTP
contract tests, production build and bundle secret scan. The release notes
and PR report the actual final gate results. The new behavior must be
ported and verified separately in KaiKeys, where explicit selections
are known to have succeeded, with on-device tests and an appropriate
TestFlight build. This web/SDK milestone is not an iPhone update.
