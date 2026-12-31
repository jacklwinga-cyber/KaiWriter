# KaiProofread mobile contextual follow-up — 31 December 2026

Candidate based on remote `kai-ai/spelling-ranking-next` (b034c69c0a9a9919e864eee02f59caab3eabff20).
This is a shared TypeScript engine improvement for review; it is not a native keyboard release.

Five bounded context patterns distinguish form/from, weather/whether, and message/massage
in communication, source, document, and indirect-question contexts. They remain review-only
and are not added to the automatic fix allow-list. No network, model or dictionary dependency
was introduced. No existing rule was removed.

Measured in the isolated Linux Node/Vitest environment:
- 13 newly authored positive regression cases: 0/13 found before, 13/13 after.
- 23 clean/protected controls: no new contextual marks; all pass.
- Full shared package test suite: 305 passed (19 files), TypeScript build passed.
- Existing frozen benchmark executed before and after; both passed. Existing baseline and
  corpora restored unchanged.

| Metric | Before | After |
| --- | ---: | ---: |
| Genuine false alarms / 1,000 clean words | 3.61 | 3.61 |
| All 1,248 typo detection | 59.3% | 59.3% |
| All typo first suggestion correct | 23.3% | 23.3% |
| Non-word detection (556 examples) | 94.2% | 94.2% |
| Non-word first suggestion correct | 49.5% | 49.5% |
| Held-out grammar recall (58 cases) | 89.7% | 89.7% |
| Held-out grammar exact fix | 87.9% | 87.9% |
| Valid grammar twins flagged | 0/88 | 0/88 |
| Optional rewrite fact-change proxy | 0/27 | 0/27 |

These targeted cases are authored development regressions, not evidence of generalized
accuracy: the established benchmark did not improve. This does not solve every real-word
confusion and may suggest a correction in unusual valid contexts. Continue to require review.
No native Swift/Kotlin source was modified, compiled, installed or uploaded. Native parity
requires the mobile contextual patterns to be evaluated in the native candidate-ranking engine,
with safe automatic application only on independently measured high-confidence cases.
