# Local AI models for grammar correction: evaluation 2 (Phase 10)

_Measured 2026-12-29 on a 4-core Linux cloud machine (not the owner's Mac). Last updated: 2026-12-29._

**Decision: not approved.** No local model is added to KaiWriter. Even behind the new
correction guard, every model tested changed more than 2% of correct sentences it had not
seen before (the ceiling set in the brief). KaiProofread's rules stay the only automatic
corrector. What did ship from this phase is the guard itself, and a warning in the AI
rewrite preview when a rewrite changes an amount, a date, a name or a "not".

## What was tested

Three openly licensed instruction models, 4-bit quantised (GGUF Q4_K_M), run with
llama.cpp (llama-cpp-python 0.3.38, CPU only, 4 threads, greedy decoding). Same instruction
for all: correct only grammar, spelling and punctuation; keep meaning, names and numbers;
return a correct sentence unchanged.

| Model | Licence | Download | Peak memory |
|---|---|---|---|
| Qwen2.5 0.5B Instruct | Apache 2.0 | 0.49 GB | 0.9 GB |
| Qwen2.5 1.5B Instruct | Apache 2.0 | 1.1 GB | 2.2 GB |
| Phi-3.5 mini Instruct (3.8B) | MIT | 2.4 GB | 5.1 GB |

The 3.8B model would leave little room on an 8 GB Mac with other apps open. Phones were not
tested.

## The correction guard (`packages/kaiproofread/src/correctionGuard.ts`)

A model's output is accepted only if it is plainly a correction of the same sentence.
It is refused if:

- any number, amount, date, time, e-mail or web address changed;
- a likely name (capitalised mid-sentence) went missing;
- quoted text changed;
- a "not", "no" or "never" was added or removed;
- sentences were split or joined;
- commas, semicolons, colons, dashes or brackets changed;
- contractions were written out or shortened;
- a British spelling was switched to American or back;
- a word was removed (unless it was a repeat);
- a word other than a verb helper (am, is, have, to…) was added;
- more than one small word was swapped;
- too many words changed;
- a changed word is not a near spelling or another form of the same word.

It has 8 unit tests: corrections it must accept, and facts, meaning changes, style changes
and rewrites it must refuse.

## Results

"Fixed" means the output exactly matches the expected correction (ignoring spacing around
punctuation, quote style and letter case). "Changed" means a correct sentence was altered.

### Mistakes (grammar practice set 68, held-out set 58)

| | Rules (Fix All) | 0.5B raw | 0.5B guarded | 1.5B raw | 1.5B guarded | 3.8B raw | 3.8B guarded |
|---|---|---|---|---|---|---|---|
| Practice set fixed | 55 | 43 | 30 | 50 | 36 | 57 | 42 |
| Held-out fixed | **48** | 33 | 26 | 39 | 30 | 43 | 33 |
| Rules first, then guarded model, held-out | n/a | | 50 | | 51 | | 53 |

### Correct sentences changed (the 2% gate)

| | Rules | 0.5B raw | 0.5B guarded | 1.5B raw | 1.5B guarded | 3.8B raw | 3.8B guarded |
|---|---|---|---|---|---|---|---|
| Held-out correct sentences (88) | 0 | 11 | 1 | 6 | 1 | 8 | 2 |
| News sentences 1–200 (used to build the guard) | 0 | 57 | 1 | 81 | 2 | 59 | 2 |
| **News sentences 201–600 (never seen while building the guard)** | **0** | 118 (30%) | **19 (4.8%)** | 157 (39%) | **15 (3.8%)** | 129 (32%) | **15 (3.8%)** |

The first 200 news sentences were used to find the guard's loopholes, so their low figures
flatter it. The fresh 400 are the honest test, and every model fails it.

Changes that still slipped through on fresh text (1.5B model, 15 sentences):
"Sulphur" → "Sulfur" and "colonisation" → "colonization" (pairs not in the British/American
list); "which" → "that" and "that" → "who" (style); singular and plural swaps ("lengths" →
"length", "emoji" → "emojis"). Two were genuine mistakes in the published text ("worries …
has risen" → "have risen"; "during the 16th century lead to" → "led to"). Counting every
arguable one as correct still leaves about 10 in 400 (2.5%).

Note on held-out data: while finding the guard's loopholes, examples from all sets were
printed together, so a few held-out sentences were seen. The guard's rules are general
(punctuation, contractions, dialect, added or removed words), not written for particular
sentences, but its held-out figures are not strictly blind. The fresh news figures are.

### Speed (CPU, 4 threads, average per sentence)

| | Rules | 0.5B | 1.5B | 3.8B |
|---|---|---|---|---|
| Short practice sentence | under 1 ms | 0.18 s | 0.36 s | 1.3 s |
| News sentence | under 1 ms | 0.55 s | 1.1 s | 3.1 s |

A 5,000-sentence document would take 45 minutes to 4 hours with a model. The rules take
seconds.

## Why not approved

1. **Fails the 2% gate on unseen correct text** (3.8–4.8% even guarded; 30–39% raw).
2. **Adds little**: rules plus the best guarded model fix 53 of 58 held-out mistakes,
   against 48 for the rules alone, and change 2 of 88 correct held-out sentences that the
   rules leave alone.
3. **Cost on the device**: a 0.5–2.4 GB download per language and 1–5 GB of memory.

## What did ship

- `correctionGuard.ts` (`guardCorrection`, `factChanges`) in the shared engine, with tests.
- **AI rewrite preview check**: when a rewrite from Claude or OpenAI drops or changes an
  amount, date, address or name, or adds or removes "not", "no" or "never", the preview
  says so ("Check before replacing: £1,250 is not in the rewrite; …") before anything is
  replaced. Browser test with a fake AI reply.
- Evaluation tools, so the test can be repeated on any new model:
  `packages/kaiproofread/bench/neural/llm_eval.py` (runs a model, saves every output) and
  `src/lib/__tests__/llmEvalScore.test.ts` (skipped unless `KAI_LLM_EVAL` is set; scores raw,
  guarded and rules-first). The models and outputs are not in the repository.

## 10.4 adaptation: not started

Fine-tuning a model on curated sentence pairs was not attempted. It would need an authored,
licensed training set kept apart from the test sets, and a GPU budget the owner has not
approved. Given the results above, a first step would be a larger fresh test set, so that a
tuned model's improvement can be measured honestly.

## When to look again

Re-run both tools on any candidate model. It must change no more than 2% of the fresh news
sentences after the guard, and should fix noticeably more held-out mistakes than the rules
alone, before it is offered, and then only as an opt-in "suggest a correction" with a
preview, never as automatic correction.
