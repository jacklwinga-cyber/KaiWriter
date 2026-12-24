# KaiHub core reliability and language intelligence: delivery report

24/12/2026. Covers KaiWriter, KaiProofread, KaiLexicon, KaiKeys and the KaiWriting API (brief section 18).
Every figure below was measured or read from files in this work. Wherever something is not done or
not verified, the report says so.

**Status in one line:** the fixes the owner asked to ship are merged and live on kaiwriter.kainoter.com.
The rest of the work is in open pull requests that pass their checks and are waiting for review.
Nothing from KaiKeys has been uploaded to TestFlight or the App Store.

---

## 1. Initial audit findings
- **KaiWriter:** a whole selected table could not be deleted with Backspace or Delete. Camera photos (DNG, HEIC, TIFF) were refused. The picture right-click menu had only a few static actions. Crop was not interactive. No single place prepared a document and its photos for email.
- **KaiKeys:** typing "sweetener" hid the base word behind its plural ("sweeteners"). There was no personal learning that survived a restart. The language pack had 286,969 entries.
- **KaiProofread:** grammar was rule-by-rule, with no sentence context, and it had never been measured on data it wasn't developed on.
- **KaiWriting API:** no spending limit, no circuit breaker and no kill switch.

## 2. Root causes
- **Table deletion:** a table selection was not treated as a node selection, so the delete keys reached the cell text instead of the table.
- **Camera photos:** the browser can't decode DNG, HEIC or TIFF, and nothing converted them.
- **Sweetener bug:** suggestions were ranked purely by frequency, so the more common inflected form pushed the base word out of the three slots.
- **Offline pictures (found by the new real-browser tests):** the offline cache matched on the `Vary` header, so when a host sends `Vary: Origin`, module requests missed the cache. Production on Vercel sends no `Vary`, so it was not affected.
- **Typos offered as next word (found by the new restart tests):** next-word candidates skipped the typo check that completions already had.

## 3. Fixes
| Fix | Where | State |
| --- | --- | --- |
| Delete a whole selected table; Undo restores it | KaiWriter #55 | Merged, live |
| DNG/HEIC/TIFF photos, Word-style crop and picture menu, camera and scanning | KaiWriter #51–#54 | Merged, live |
| Pictures keep their place; failures are never dropped silently; memory is freed | KaiWriter #58 | Merged, live |
| Offline pictures when the host sends `Vary` | KaiWriter #66 | Merged, live |
| Sweetener: base word kept next to its plural or verb form | KaiKeys #3 | Open |
| A typo is never offered as the next word until it is trusted | KaiKeys #15 | Open |
| iOS build: `SettingsStore.appGroup` made `nonisolated` | KaiKeys #13 (copied into #10, #15, #16) | Open |

## 4. New functionality
- **Templates:** premium designs and genuine content for all 50 templates (#56, live), plus 7 forms (#65, live): Expenses & Cash Ledger (all 12 columns asked for), Monthly Calendar, Year Planner 2027, Timesheet, Mileage Log, Sign-in Register and Job Sheet.
- **Send & Export Centre:** prepare, check, preview and share documents and photos (#57, live).
- **Tables:** select, copy, cut, duplicate and move from the menu; Tab adds a row (#59, live).
- **KaiProofread 3.0:** contextual grammar (#60, merged). **KaiLexicon 3.0:** extended vocabulary and honest counts (#61, merged). Both are on main; deploying them needs the owner's go-ahead.
- **Local AI:** Kai AI offline editor integration (#62), optional on-device models (#63), shared language manifest (#64), all open.
- **KaiKeys:** personal learning (#4), sound-alike matching (#5), AI Quick Access (#6), companion AI allowance and billing destination (#8), Kai AI hybrid engine with KaiRouter and KaiGuard (#13, #14), all open.
- **KaiWriting API:** first-party `/api/v3` (#7), spending limits, circuit breaker, kill switch and safe diagnostics (#10), all open.

## 5. Modified files (main areas)
- **KaiWriter:** `src/components/editor/` (tables, pictures, menus), `src/data/templates/` (templates and forms), `src/components/send/`, `src/lib/` (language worker, export), `offlinePlugin.ts`, `packages/kaiproofread/`, `e2e/real-world.e2e.mjs`, `docs/`.
- **KaiKeys:** `Sources/KaiKeysCore/` (FrequencyLexicon, PredictionLearning, Predictor, SettingsStore, AIQuickAccess), `ios/`, `backend/`, `Benchmarks/`, `Tests/KaiKeysCoreTests/`.

Each pull request lists its exact files.

## 6. Architecture changes
- Proofreading runs in one persistent background worker shared by all of KaiWriter, and checks long documents in chunks.
- KaiProofread is a package (`packages/kaiproofread`) that KaiWriter, KaiKeys, KaiNotes and the API all use.
- KaiKeys learns on the device. Its learning is saved and restored with the keyboard and never leaves the phone.
- In KaiKeys, a router (KaiRouter) picks between the local engine and the optional AI service, and KaiGuard filters what may be sent.
- The API applies spending limits and a circuit breaker before calling any paid provider.

## 7. Verified vocabulary counts
| Item | Count | Source |
| --- | --- | --- |
| KaiKeys language pack | **502,125 entries** (287,005 everyday + 215,120 rare) | `en.kklp`, checked against its manifest by tests |
| KaiWriter spelling stems, British / American | 49,601 / 49,568 | Hunspell |
| Word forms the spelling dictionaries accept | about 110,400 | measured against SCOWL's 308,626 forms |
| Words ranked by commonness | 84,210 | counted in `public/lexicon/keyboard/words-en.txt` |
| Thesaurus entries | 74,958 | WordNet 3.1 |
| KaiWriter extended vocabulary pack (off by default) | 39,817 | #61 |

KaiWriter does not claim 500,000 entries: SCOWL's largest lists hold about 309,000 forms, and padding them would make spell-checking worse.

## 8. Language pack sizes
- KaiKeys `en.kklp`: 12.5 MB.
- KaiWriter `public/lexicon`: 13 MB in total, of which 12 MB is thesaurus files loaded one letter at a time when needed, 776 KB the keyboard word list and 36 KB the subject packs.
- KaiWriter spelling dictionaries: 1.2 MB.

## 9. Proofreading benchmarks, before and after
**Development sets** (saved baseline; the test fails if any score drops):

| Measure | Result |
| --- | --- |
| False corrections on 1,000 edited sentences | 28.0 per 1,000 words |
| Real web typos found | 55.6%; typos that aren't real words: 93.3% |
| Grammar cases found / exactly fixed | 100% / 94.1% |
| Earlier held-out grammar set: found / exactly fixed | 87.9% / 86.2% |
| Rewrites that changed a name, number or negation | 0 of 25 |

**Fresh held-out set** (new, written and committed before its first run, #67):

| Measure | Result |
| --- | --- |
| Grammar recall / precision | 63.3% before KaiProofread 3.0 (#60), **71.7% after** / 100% |
| Exact correction offered | 60.0% before, **68.3% after** |
| False alarms on 90 correct sentences | 2 ("that that", "had had") |
| Spelling slips detected / right first / in top 3 | 100% / 90% / 92% |

#60 was written before the fresh set existed, so its gain (+8.4 points) is genuine. The gap that remains between 87.9% on the earlier held-out set and 71.7% on the fresh one shows the engine has not fully generalised: it still misses plural subject–verb agreement, their/there and you're/your in context, and word confusions like accept/except. Nothing has been tuned against this set, by design.

## 10. Keyboard benchmarks, before and after
| Measure | Original held-out | Fresh held-out (#16) |
| --- | --- | --- |
| Common-word completion, top 3 | 32.7% | 68.0% |
| Trade and technical words, top 3 | 18.0% | **5.7%** |
| Completion with one slip, top 3 | 40.7% | 39.4% |
| Next word, top 3 (everyday / professional) | 30.5% / 33.3% | 34.1% / 31.8% |
| Keystroke savings | 41.9–46.7% | 42.7–47.0% |
| Correct words damaged by autocorrect | 1 | 0 |
| Protected tokens kept | 100% | 100% |
| Latency p95 | 0.73 ms | 0.64 ms |

**Before and after the learning fix (#15):** the development benchmark gave the same scores both times (typo top 1 85.2%, top 3 98.4%, next word top 3 36.5%, keystroke savings 46.2%). The fix removes a wrong suggestion without costing accuracy.

## 11. Personal learning results
Tested in KaiKeys, 252 tests passing on Linux:
- a valid word becomes trusted after repeated use;
- a typo is not learned, and is not offered as the next word until it has been trusted;
- deleted dictionary entries stay deleted;
- accepted and rejected suggestions change later rankings;
- everything learned is remembered after the keyboard restarts (6 restart tests).

## 12. Offline verification
- **KaiWriter:** a real browser loads the app, goes offline and reopens the document with its pictures in a new tab (#66).
- **KaiProofread:** spelling, grammar and the thesaurus run entirely in the browser.
- **KaiKeys:** prediction, correction and learning run entirely on the device; the benchmarks run with no network.
- **Not tested:** offline on a real iPhone, which needs the owner's device.

## 13. API independence
- Spelling, grammar, thesaurus, prediction and learning need no outside service.
- AI features are optional, only used after the user turns them on, and only reached through the first-party KaiWriting API, never with a provider key in the app.
- With no AI credits, everything local keeps working.

## 14. External API reductions
- Spelling, grammar and keyboard prediction never call a paid API.
- The proxy enforces a spending limit, a circuit breaker and a kill switch on every AI call (#10, open).
- Exact call savings were not measured, because there is no traffic history to compare against.

## 15. Infrastructure cost
- The local engines add no hosting cost.
- The JL website moved from Vercel to Google Cloud Run, where it scales down to zero when idle. KaiWriter is still on Vercel.
- No paid plan was added or changed by this work.
- Monthly figures were not measured; they need the owner's billing pages.

## 16. Security and privacy
- No provider keys in the apps or keyboard.
- KaiKeys skips secure fields (passwords, codes) and never learns from them.
- KaiGuard filters what may leave the device.
- Learning stays on the device.
- API diagnostics are designed so that they never include document text.
- Files are checked for danger and damage before they open (#48, live).

## 17. Automated and manual test results
- **KaiWriter:** 1,428 unit tests pass on main. 8 real-browser acceptance tests pass (multiple real photos including DNG, photos in tables, table delete and undo, save and reopen, PDF and Word export contents, email attachments, failed imports, cancelled export, offline). The release check passes (26/26). Both benchmark tests pass.
- **KaiKeys:** 252 Swift tests pass on Linux, and iOS CI is green on #10, #13 and #15.
- **Manual:** the templates were checked on the live site (the Expenses ledger closes at £263.27).
- **Not done:** a manual pass on the owner's iPhone and the Mac model evaluation, which the owner runs (steps in KaiKeys `docs/KAI_AI_MAC_EVALUATION.md`).

## 18. Limitations
- On fresh text, grammar finds 72% of errors; the main gaps are listed in section 9.
- KaiKeys rarely completes trade words with default settings.
- Many pull requests are still open, so their work is not live yet.
- No test has run on a real device.
- The Mac AI evaluation figures are still to come.
- No cost figures.

## 19. Commits and pull requests
- **Live:** KaiWriter #51–#59, #65 and #66. **Merged, not yet deployed:** #60 and #61.
- **Open, all passing:** KaiWriter #62–#64 and #67; KaiKeys #2–#16. (KaiKeys #1 merged earlier; #3–#16 are from this programme.)
- Benchmark data commits made before the first runs: KaiWriter `2233951` and KaiKeys `fd1331d`.

## 20. Next priorities
1. Deploy #60 and #61, then review the remaining open pull requests.
2. Plural subject–verb agreement and context-dependent their/there and your/you're, developed on the development sets and checked once on the fresh set.
3. Turn on the trades word pack for trades users, which fixes the 5.7% trade-word result.
4. Stop "that that" and "had had" being flagged as repeated words.
5. Test KaiKeys on the owner's iPhone, run the Mac AI evaluation, then prepare a TestFlight build, with the owner's approval.
