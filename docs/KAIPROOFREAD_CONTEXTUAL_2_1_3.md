# KaiProofread 2.1.3 — independent professional contextual grammar
Date: 1 January 2027. Incremental review candidate on the existing 2.1.2 PR #158, consolidated with main at `8947ed689e5973c3e093bced9cd9e065c626784f`. This is not a production release.

## Scope
Eight bounded, review-only grammar patterns improve UK business and everyday correspondence: gerunds after prepositions; modal perfect participles; infinitives after able/unable; weather/whether in indirect questions; lose access; accept an apology; and for/since with explicit durations. Dialect is propagated through the SDK and document-worker path, including cancelling/canceling. No new dependency, external API, remote text processing, model, or change to automatic-fix eligibility. Existing 2.1.2 spelling and correction-memory functionality is retained.

Ambiguous noun/verb constructions, protected literals, names/capitalized targets and duration phrases with explicit starting points should abstain. New corrections remain review-only, not bulk automatic edits. This is intentionally a narrow rule expansion, not general linguistic understanding.

## Targeted before/after challenge
`packages/kaiproofread/bench/data/professional-context-2027-01.json` was written and frozen before implementing the rules (SHA-256 `733ba38509b8a165d56a6e597bc632e8ea3c97ca22841cdce1ceefc5a60b0c86`). It is project-authored and used to guide the work; it is not an independent or blind accuracy benchmark. The SDK checks grammar in en-GB with spelling, clarity, tone and punctuation disabled.

| Family | Exact correction before | Exact correction after |
| --- | ---: | ---: |
| Prepositional verb | 0/12 | 12/12 |
| Modal perfect | 7/8 | 8/8 |
| Infinitive form | 0/6 | 6/6 |
| Confused condition | 2/6 | 6/6 |
| Confused idiom | 4/6 | 6/6 |
| Duration | 0/6 | 6/6 |
| Total | 13/44 (29.5%) | 44/44 (100%) |
| Correct sentences flagged (44 corrected twins + 45 controls) | 0/89 | 0/89 |
| Protected contexts flagged by contextual evaluator | 0/9 | 0/9 |

Run `KAI_CONTEXT_REPORT=/tmp/kai-context.json npx vitest run packages/kaiproofread/test/professionalContextBenchmark.test.ts`. The test also checks 22 adversarial contexts, exact UTF-16 offsets, locale, disabled grammar and automatic-edit exclusion. The worker integration test covers representative new patterns, chunk offsets and dialect; the local API test verifies representative output and no automatic application.

## Wider regression evidence
The existing offline document-worker benchmark passed with a byte-for-byte unchanged baseline (SHA-256 `cb1c48fcafe57bff02daf4c46d2f87159746c284c96aa26112722611e7d51678`). No benchmark labels or acceptance thresholds changed.

| Existing benchmark metric | 2.1.2 | 2.1.3 |
| --- | ---: | ---: |
| All corrections per 1,000 clean words (includes dialect conversions) | 5.92 | 5.92 |
| False alarms per 1,000 clean words excluding dialect conversions | 3.61 | 3.61 |
| Non-word spelling detection | 94.2% | 94.2% |
| Non-word top-1 correction | 49.5% | 49.5% |
| All-typo detection | 59.3% | 59.3% |
| All-typo top-1 correction | 23.3% | 23.3% |
| Historical grammar held-out recall | 89.7% | 89.7% |
| Historical grammar held-out exact correction | 87.9% | 87.9% |
| Historical grammar held-out correct twins and controls flagged | 0/88 | 0/88 |

The earlier project-authored UK business set in the separate branch `claude/fresh-benchmarks` at `d0d4e8f84700a6b7178b19db5cdffca2de26b864` was also scored without tuning against its text. Data SHA-256 `566fb43b63813a8cbbf55ab6c627cb1c7e66eeaf615be48b85669ba68b169060`. Using the same standalone SDK options (en-GB, grammar and punctuation enabled, spelling/clarity/tone disabled), both versions gave an exact single-suggestion correction on **44/60** error sentences and flagged none of the **90** corrected twins/controls. This is a separate controlled regression check, not directly comparable to that branch's original app-worker score. The 16 remaining errors are a real future challenge; the new targeted improvements have not solved all general grammar or spelling.

## Limits and next milestone
- Independent, fresh human-labelled UK professional text, spelling top-1 ranking, real-word contextual errors and meaning preservation remain priorities.
- The wider benchmark is not an assertion of 100% accuracy; spelling first-choice ranking remains below the 60% non-word target.
- No live deployment, App Store/TestFlight, native KaiKeys integration, Safari/iPhone test, billing change or cloud migration took place. A shared engine/pack manifest is not proof of native parity.
- Keep the review candidate on one canonical PR. Require CI and real-document review before promoting to production.

## Verification
- 34 language test files: 487 passed, 1 skipped; historical benchmark separately: 1 passed (35 files total, 488 passed).
- Local API: 16/16 passed.
- TypeScript build check, changed-file ESLint, and language-manifest integrity check passed.
- `git diff --check` passed.
