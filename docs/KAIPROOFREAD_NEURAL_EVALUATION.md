# Offline neural grammar models: evaluation (December 2026)

> **Update (Phase 10):** a second evaluation with three larger instruction models and a new correction guard is in [KAIPROOFREAD_LOCAL_MODELS.md](KAIPROOFREAD_LOCAL_MODELS.md). Decision unchanged: not shipped.

**Decision: not shipped.** KaiProofread stays rule-based. The models tested change too many
correct sentences, sometimes change their meaning, and are 60–140 MB per language even when
compressed, against 0 MB extra for the rules.

## What was tested
Two small public grammar-correction models (T5 "efficient" tiny and mini, MIT licence, trained on
a C4_200M subset), run with ONNX Runtime on one CPU thread (fp32, greedy decoding), on the same
data as `docs/KAIPROOFREAD_BENCHMARKS.md`. Script: `packages/kaiproofread/bench/neural/eval.py`
(the models are not in the repository).

| | KaiProofread 1.2 rules | T5 tiny | T5 mini |
|---|---|---|---|
| Held-out mistakes fixed exactly (58) | **86%** | 45% | 53% |
| Correct held-out sentences changed (of 30 corrected twins / 88 sentences) | **0** | 27 of 88 | 34 of 88 |
| Development set fixed exactly (68) | 94% (built from it) | 56% | 57% |
| Correct dev sentences changed (70) | 0 | 17 | 24 |
| Published news sentences rewritten (200) | 34% get a correction | 107 (54%) | 143 (72%) |
| Time per short sentence | under 1 ms | 24 ms | 45 ms |
| Time per news sentence | under 1 ms | 66 ms | 132 ms |
| Download (fp32 / int8) | none | 209 MB / 33 MB | 360 MB / 56 MB |

"Changed" counts a rewrite after ignoring spacing around punctuation and quote styles.

## Why not
- Rewrites of correct text included tense changes (“she's saying” → “she said”) and added or
  removed articles: a change of meaning, applied silently if the model's output replaced the text.
- Per-sentence latency rules out checking as you type on phones; a full document of 5,000
  sentences would take 2–11 minutes on one core.

## When to look again
A model could be useful only as an opt-in "Suggest a rewrite of this sentence" action, shown
as a side-by-side preview, never as automatic correction. Re-run the script on any candidate:
it must change no more than 2% of correct sentences before it is considered.
