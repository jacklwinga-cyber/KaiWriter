# KaiWriter & KaiProofread independence programme: final report (Phases 18–21), 29 December 2026

**The most important fact: none of this work is live yet.** Every phase is a draft pull request waiting for your review. kaiwriter.kainoter.com still runs KaiProofread **1.3.0** (build `1.0.0-caf9fcb884fa`). Nothing has been merged or deployed, because each step waits for your "Merge and deploy".

How each item is labelled:

| Label | Meaning |
|---|---|
| **Implemented** | The code is written, in a pull request |
| **Tested** | Automated tests here pass (unit, browser, benchmark) |
| **Independently verified** | Checked against something this work did not write: data labelled by others, a frozen held-out set, another program opening the files, or KaiInvoice's own code |
| **Experimental** | Evaluated, but not offered to users |
| **Unavailable** | Not in KaiWriter |
| **Externally dependent** | Needs an outside service, a device or a decision from you |

Nothing has been verified on your own Mac or iPhone.

## Pull requests, in merge order

Each one is based on the one before it, so they must be merged in this order. Each says how to undo it: reverting its merge commit puts the previous state back.

| PR | Phase | What it does | Track |
|---|---|---|---|
| [#136](https://github.com/jacklwinga-cyber/KaiWriter/pull/136) | earlier | Brand profile: checks e-mail and phone, and stops saving broken social links | A |
| [#137](https://github.com/jacklwinga-cyber/KaiWriter/pull/137) | 1 | One engine, KaiProofread 2.1.0 | A |
| [#138](https://github.com/jacklwinga-cyber/KaiWriter/pull/138) | 2 | One language platform: a versioned manifest, integrity checks and sources | A |
| [#139](https://github.com/jacklwinga-cyber/KaiWriter/pull/139) | 3 | Offline use measured; word data can be saved for offline use | A |
| [#140](https://github.com/jacklwinga-cyber/KaiWriter/pull/140) | 4 | Commonly confused words | A |
| [#141](https://github.com/jacklwinga-cyber/KaiWriter/pull/141) | 5 | The right spelling first | A |
| [#142](https://github.com/jacklwinga-cyber/KaiWriter/pull/142) | 6 | KaiLexicon: honest counts, trade words, British usage | A |
| [#143](https://github.com/jacklwinga-cyber/KaiWriter/pull/143) | 7 | Thesaurus: verb meanings, and the meaning that fits listed first | A |
| [#144](https://github.com/jacklwinga-cyber/KaiWriter/pull/144) | 8 | Personal dictionary centre and correction memory | A |
| [#145](https://github.com/jacklwinga-cyber/KaiWriter/pull/145) | 9 | Fix All, Fix Grammar, Fix Spelling | A |
| [#146](https://github.com/jacklwinga-cyber/KaiWriter/pull/146) | 10 | Local AI models evaluated, and not approved; correction guard | B |
| [#147](https://github.com/jacklwinga-cyber/KaiWriter/pull/147) | 11 | Local API: one-call correction, language detection, execution mode | B |
| [#148](https://github.com/jacklwinga-cyber/KaiWriter/pull/148) | 12 | Scorecard, comparison with other checkers, release gate | A |
| [#149](https://github.com/jacklwinga-cyber/KaiWriter/pull/149) | 13 | Company name printed once, logos Word can show, LibreOffice check | A |
| [#150](https://github.com/jacklwinga-cyber/KaiWriter/pull/150) | 14 | Backups keep the proofing language, refuse cut-off files and use less memory | A |
| [#151](https://github.com/jacklwinga-cyber/KaiWriter/pull/151) | 15 | KaiAcademy language courses and tutorials; Ask Kai word help | A |
| [#152](https://github.com/jacklwinga-cyber/KaiWriter/pull/152) | 16 | Quotation-to-proposal workflow, checked with KaiInvoice's own file | A |
| [#153](https://github.com/jacklwinga-cyber/KaiWriter/pull/153) | 17 | Device check for your Mac and iPhone | A |
| this PR | 18–21 | This report, plus one corrected word count | A |

These stay open and unmerged, as you asked:
- KaiWriter#62, #63, #64, #67, and #115 to #130;
- KaiWriter#68;
- KaiInvoice#34.

Nothing was deleted, and no history was rewritten.

## Phase 18: two tracks

- **Track A, the stable professional workspace:** 17 of the 19 pull requests above.
- **Track B, research:** 2 of them.
  - #146: the local models were evaluated and **none was approved**. Only the correction guard ships.
  - #147: the local API server. It runs only when someone starts it, and KaiWriter never calls it.

Counted by pull request that is about 90/10, against the brief's 80/20. Most of the work had to go to making the existing product dependable.

**Research is kept away from your everyday work.** Nothing from Track B changes what KaiWriter does when you write. There is no model inside KaiWriter, and no hidden fallback to the API.

## Phase 19: priorities

| Priority | Status |
|---|---|
| 0: consolidation and correctness | **Done in PRs.** One engine (#137); one platform and manifest (#138); benchmark baselines and a release gate (#148); fixes to the risk of losing work (#150, and the Language-window bug in #151) |
| 1: independent KaiProofread | **Done in PRs:**<br>• offline (#139)<br>• confused words (#140)<br>• ranking (#141)<br>• Fix All (#145)<br>• Oxford -ize spellings accepted in British English (#151)<br>**Still too high:** false alarms, 5.98 per 1,000 words against a target of 5 or fewer |
| 2: KaiLexicon and personal intelligence | **Done in PRs:** #142, #143, #144<br>**Not done:** checking KaiKeys on the phone; useful word prediction (no word-pair data with a licence that allows shipping) |
| 3: real professional workflows | **Done in PRs:** #149, #150, #151, #152<br>**Waiting:** KaiInvoice#34, so the quotation file can be made in production |
| 4: controlled AI research | **Done:** evaluated (#146, #147). No model approved and no paid service added. |
| 5: release and beta | **Tool ready (#153).** The hardware checks, release candidate and beta wait for you. |

## Phase 20: acceptance criteria

| Area | Required | Status | Evidence |
|---|---|---|---|
| Language architecture | One canonical, versioned platform | **Met in PRs**, not live | #137, #138; `public/language/manifest.json` with SHA-256 for each file; `language:manifest --check` |
| Repository | No unresolved language conflicts | **Met in PRs** | #137 joined the two engines; the old chains stay open but are superseded |
| Core proofreading | Works without external AI | **Independently verified** in the browser | The Phase 3 offline browser test blocks every outside address |
| Grammar | Accuracy measured independently | **Independently verified** | Frozen held-out set `fresh-2026-12`: 80.0% found (73.3% before), 0 correct sentences given a genuine correction |
| Spelling | Better candidate ranking | **Improved; target not met** | First suggestion right on 556 web typos: 47.3% → 49.5% (target 60%) |
| Vocabulary | Accurate, source-backed | **Met** | `docs/KAILEXICON_COUNTS.md`, generated from the files |
| Morphology | Right word forms in context | **Partly met** | "a sweetner" → sweetener, "several sweetners" → sweeteners (#144); trade plurals such as "plasterboards" are still marked (#151) |
| Thesaurus | Meaning-sensitive | **Met in PRs** | #143: the meaning that fits the sentence comes first |
| Personal memory | Words kept, and you can manage them | **Tested** | They survive reload, export and import (#144) |
| British English | Verified | **Tested**; one false alarm fixed | #151: -ize spellings accepted; UK/US list; the Language window bug fixed |
| One-click correction | Fast, safe, reversible | **Tested** | Held-out errors: 47 of 58 fixed exactly, 0 of 30 correct sentences changed; one Undo puts everything back (#145) |
| KaiKeys | Verified native behaviour | **Not met: externally dependent** | Needs your iPhone |
| Kai AI | Clear about what runs locally and remotely | **Tested** | Settings ▸ Where your text goes; browser test that nothing is sent |
| Neural models | Quality-gated | **Met, by refusing** | None reached 2% or fewer correct sentences changed (best 3.8%); none ships |
| Internal API | Secure, compatible, versioned | **Tested; local only** | A key is required and the server binds to 127.0.0.1 only (#147) |
| Costs | No uncontrolled paid processing | **Met** | No new paid service; all AI uses your own key and asks each time |
| KaiWriter | Dependable professional workflows | **Tested in simulation** | #149–#152 |
| KaiAcademy | Verified educational functionality | **Tested** | #151: 10 of 10 browser tests |
| Compatibility | Office and PDF checked independently | **Partly** | LibreOffice opens the Word files (#149); Microsoft Word itself not tested |
| Backup | Full recovery of supported data | **Tested** | Restore on an empty device in the browser (#150); not tested across real devices |
| Beta | Real users | **Not started** | You choose who to invite |

## Phase 21: final report

**1. Consolidation.** There is one engine (2.1.0) and one platform, both in PRs #137–#138. The older chains stay open as you asked. There is no competing engine.

**2. Milestones integrated.** Phases 1–17, all in draft PRs; none is merged.

**3. Production engine version.** 1.3.0 is live. 2.1.0 goes live once #137 is merged and deployed.

**4. Vocabulary, by category.** These counts come from the files, are counted separately and must not be added together:

| Category | Count |
|---|---|
| Spelling headwords, British | 49,601 |
| Spelling headwords, American | 49,568 |
| Accepted spelling forms, British | 106,626 |
| Accepted spelling forms, American | 106,570 |
| Rare words accepted but never suggested, British / American | 28,626 / 28,615 |
| Source-backed catalogue forms | 270,529, of which 160,194 are for searching only |
| Thesaurus headwords | 74,958 |
| Senses | 123,608 |
| Definitions | 82,117 |
| Synonym links | 221,278 |
| Extended vocabulary pack (off by default) | 39,117 |
| Distinct professional pack words | 1,828 |
| Professional reference terms | 238 |
| Personal words shipped | 0 |

A correction made in this PR: `docs/KAILEXICON.md` still gave the pack as 39,817, its size in KaiLexicon 3.0 before a merge on 24/12/2026 trimmed it. The file holds 39,117.

**5. New grammar and word-form abilities:**
- confused-word rules, each tested both ways: 22 mistakes that must be caught and 28 correct sentences that must be left alone (#140);
- singular or plural chosen from the sentence (#144);
- -ize spellings accepted in British English (#151).

**6. Better corrections in context:**
- ranking that follows how people really mistype (#141);
- thesaurus meanings ordered by the sentence (#143);
- correction memory (#144).

**7. Personal vocabulary.** Personal dictionary centre and correction memory. Nothing is added unless you press a button, and the words go into backups (#144, #150).

**8. Before and after**, all measured, with the targets in brackets:

| Measure | Before | After | Target |
|---|---|---|---|
| Held-out grammar found | 73.3% | 80.0% | ≥75% |
| False alarms per 1,000 words | 5.98 | 5.98 | ≤5 |
| Typo first suggestion right | 47.3% | 49.5% | ≥60% |
| Correct held-out sentences wrongly corrected | 0 | 0 | — |

The full scorecard and a side-by-side comparison with LanguageTool and Harper are in `docs/KAIPROOFREAD_SCORECARD.md`.

**9. Offline.** The web app's offline browser test passes with every outside address blocked. The native apps have not been tested.

**10. Remaining outside services.** All are optional and off until you set them up:
- a LanguageTool account;
- your own OpenAI or Anthropic key, for AI rewriting and design help;
- Vercel hosting for the website itself.

Proofreading, the thesaurus, Fix All, KaiAcademy and the device check need none of them.

**11. Kai AI working independently.** Everyday correction is KaiProofread's rules. AI rewriting is not independent: it uses your own key, and warns before replacing anything if a rewrite changes an amount or a name.

**12. Local models.**
- Tested: Qwen2.5 0.5B, Qwen2.5 1.5B and Phi-3.5 mini.
- Result: **not approved**. After the guard, the best still changed 3.8% of correct sentences, against a limit of 2% or fewer.

**13. Internal API.** A local reference server: key required, 127.0.0.1 only, versioned `/v1` (#147). It is not hosted anywhere, and nothing is sold.

**14. KaiKeys.**
- The engine copy and the rules data are checked by `language:check-copies`.
- The keyboard pack lists "sweetener" and "sweeteners" at equal weight.
- Native behaviour on the iPhone is **not tested**.

**15. KaiAcademy.**
- Eight language lessons, checked against the real engine.
- Two tutorials that check results on screen.
- Offline word help in Ask Kai.
- Two bugs found by the tutorials and fixed (#151).

**16. Workflows.** The eleven steps from quotation to proposal are tested (#152). The first step needs KaiInvoice#34.

**17. Data recovery.** Restore on an empty device works in the browser. Cut-off files are refused, and nothing is restored from them. Backup memory use is down by about 40% (#150).

**18. Real devices.**
- Your hardware: **none tested.**
- Simulation: Chromium, and WebKitGTK (Safari's engine), where the device check gives 8 passes and 2 notes (#153).

**19. Costs and dependencies.**
- Nothing new: the same Vercel project and no new paid service.
- The local model and API work ran in this development machine only.

**20. Commercial evidence.** None yet. The beta has not started.

**21. Remaining defects and release blockers.**
- Not one of the stacked PRs is merged.
- False alarms are above target.
- Typo ranking is below target.
- Not caught yet: "materials has", "it's door", "their at", "to small".
- Trade plurals are marked as mistakes.
- Word prediction is barely useful (1 place in 300).
- Untested: your Mac, iPhone, KaiKeys, Mail, Microsoft Word, and Mac signing.
- KaiInvoice#34 is unmerged.

**22. Recommended next steps**, most useful first:
1. Review and merge the stack in order, deploying after each step or once at the end. Then run Settings ▸ Device check on your Mac, the installed app and your iPhone.
2. Fewer false alarms: get them to 5 per 1,000 words or below, without catching less.
3. A licensed trade word list (plasterboards, studwork, dwang, kerbline) so your own documents stop being marked.
4. The four grammar gaps above, each with examples of mistakes, correct sentences, and cases where the rule must stay quiet.
5. Typo ranking towards 60%, using the word-commonness data already shipped.
6. Only then, word prediction, if you agree to word-pair data with a licence that allows shipping.
