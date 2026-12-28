# KaiWriter 1.0 Professional Workspace: schedule, release acceptance and final report (Phases 14–16)

Written 28/12/2026. It covers Phases 0–13 of the KaiWriter 1.0 programme. Results come from each phase's report in `docs/`. Each line says whether a thing was **tested** (by an automated or browser test), **partly verified** or **not verified**.

## Where each phase is

| Phase | Pull request | State |
|---|---|---|
| 0 Audit | #100 | Merged and live |
| 2 Editor reliability | #102 | Merged and live |
| 3 Complete workspace backup | #101 | Merged and live |
| 4 KaiProofread accuracy | #103 | Merged and live |
| 5 Kai AI routing and cost controls | #104 | Merged and live |
| 6 PDF Studio and file safety | #105 | Merged and live |
| 7 KaiPresent | #106 | Merged and live |
| 8 KaiStudio, Logo and Brand Studio | #107 | Merged and live |
| 9 Business workflows | #108 | Merged and live (live site at `37d5420`) |
| 10 KaiAcademy | #109 | **Waiting for the owner** |
| 11 Privacy and security | #110 | **Waiting for the owner** |
| 12 Performance, accessibility, platforms | #111 | **Waiting for the owner** |
| 13 Beta and commercial readiness, Phases 14–16 report | #112 | **Waiting for the owner** |

To undo any merged phase, revert its merge commit on `main` and deploy again. Each phase was merged as a single merge commit.

## Phase 14: the schedule from here

The brief allows four to six weeks. Weeks 1–3 of its plan are done: audit, data safety, proofreading, KaiAcademy, the business workflow and the release candidate checklist. What's left needs the owner or real people:

| When | What | Needs |
|---|---|---|
| Now | Merge Phases 10–13, then tag `v1.0.0-rc.1` | The owner's "Merge and deploy" |
| Week 1 of the beta | Owner runs Safari on their Mac and iPhone; recruit 10–20 testers | The owner's devices and contacts |
| Weeks 1–2 of the beta | Testers do `docs/beta/BETA_TASKS.md` | Testers |
| Weeks 3–4 | Fix what testers find; re-run benchmarks and backup tests; open KaiPresent files in PowerPoint | A PC or Mac with PowerPoint |
| After | Decide on the 1.0 release, and on charging | Beta evidence |

If a critical item below fails, the release waits.

## Phase 15: release acceptance

| Area | Requirement | Result |
|---|---|---|
| Repository | The live branch and commit can be identified | **Met.** `main`; the live `/build.json` matches a clean build of `37d5420` |
| Document editor | Critical business editing works | **Met, tested** (Phase 2, Phase 9's 13-step workflow) |
| Tables | Select, change, delete and undo | **Met, tested** (Phase 1 table tests, Phase 2) |
| Images | Pictures stay intact going in and out | **Met, tested** (photo, Word and PDF round trips; a 24 MP photo in Phase 12) |
| Email | Files prepared and attached reliably | **Met for preparing files**, tested. Sending depends on the person's own email app, so it isn't tested |
| Word compatibility | Representative exports checked independently | **Partly verified.** Tested against files made by Word itself and through LibreOffice. Not opened in Word on a Mac or PC |
| PDF Studio | Representative operations checked independently | **Met, tested** with pdf.js. Not checked in Acrobat or Preview |
| Data protection | No known critical data-loss bugs | **Met once the open PRs merge.** The last one known, old backups losing folders, is fixed in Phase 13 |
| Backup | Every kind of saved data is included or listed as left out | **Met, tested** (Phase 3 `BACKUP_COVERAGE`) |
| Recovery | Backup test files restore | **Met: 4 of 4 (100%)** (Phase 13) |
| Proofreading | Precision, recall and false alarms measured and reported | **Reported** (Phase 4). Targets **not yet met:** 8.34 corrections per 1,000 correct words (target 5); held-out grammar found 73.3% (target 75%) |
| Vocabulary | Context-aware suggestions and personal learning work | **Met, tested** (KaiLexicon, personal dictionary in the backup) |
| Kai AI | Offline and online clearly kept apart | **Met, tested** (Phase 5 routing; Phase 11 "Where your data goes") |
| KaiPresent | PowerPoint compatibility checked before promotion | **Not met.** Verified in LibreOffice only. PowerPoint and Keynote are unverified |
| KaiStudio | Editing and export work | **Met, tested** (Phase 8) |
| KaiAcademy | Essential tutorials complete and tested | **Met on the branch** (#109): every guide's controls are checked by a browser test |
| Privacy | Real data flows match what we promise | **Met, tested** (#110: a test fails if the code reaches an unlisted host) |
| Security | No unresolved critical security bugs | **Met** (#110: secret scan, file safety, untrusted-content tests) |
| Performance | Editing stays quick on representative hardware | **Met in Chromium on a Linux server** (Phase 12: 95% of keys within 29 ms in 116 pages). **Not measured on the owner's Mac or iPhone** |
| Accessibility | Essential tasks work by keyboard | **Met, tested** (Phase 12: 0 serious problems on 40 screen scans; keyboard and Escape tests) |
| Beta | Real users finish meaningful work | **Not started** |
| Costs | New infrastructure stays within approved limits | **Met.** Nothing paid was added. KaiWriter is still a static site |

**Experimental or not available:** cloud sync, team workspaces and live co-editing (not built); the on-device AI model (it failed the quality bar, so it isn't offered); Story Studio's AI help (needs the person's own key).

## Phase 16: final report

### 1. Before and now

| | Before (Phase 0) | Now |
|---|---|---|
| Backup | Left out presentations, the personal dictionary, signatures, settings and KaiAcademy progress; refused above 60 MB | Covers everything, and lists what it leaves out (AI keys). Tested restore of every format |
| Proofreading false alarms | 33.7% of correct sentences got a correction | 13.7% |
| Tests | 1,732 unit tests, 44 browser tests | 1,782 unit tests and 60 browser tests on the Phase 12 branch, plus `test:perf` |
| Accessibility | 7 serious problems on 6 screens | 0 |
| Data flows | Not written down | Listed in the app and kept true by a test |

### 2–4. What was added, what's unfinished, and bugs fixed

What was added is in each phase report. Bugs fixed in Phases 11–13: comments hidden on opening; a confusing message on opening Word files with tracked changes; loose text in imported documents; Safari presentations stuck on "Opening…"; old backups losing their folders; seven accessibility problems. Unfinished work is listed under 17 and 18.

### 5. Branches and commits

The live site is `main` at `37d5420`. Open phases: #109 (`feature/academy-phase10`), #110 (`feature/privacy-security-phase11`), #111 (`feature/performance-a11y-phase12`) and #112 (`feature/beta-commercial-phase13`). #68 stays unmerged, by the owner's choice.

### 6–7. Test results

See each PR for its final numbers: type check, lint, unit tests and the browser suite all pass on each branch. Checked by hand with screenshots: Settings ▸ Where your data goes; the WebKit journey (Phase 12).

### 8. Proofreading benchmarks (Phase 4)

| Per 1,000 words of correct writing (development set) | Before | After |
|---|---|---|
| Sentences given a correction | 33.7% | 13.7% |
| Grammar false alarms | 8 | 0 |

Compared on the same data: KaiWriter makes **8.34** corrections per 1,000 correct words, against 18.03 and 29.88 for two free checkers. They find slightly more real typos (61.2% and 59.5% against 58.8%) and more often suggest the right word first.

### 9. Vocabulary (counted, KaiLexicon)

| What | Entries |
|---|---|
| Words ranked by commonness | 84,210 |
| Thesaurus entries | 74,958 |
| Extended vocabulary, off by default | 39,817 |
| Word forms the spelling dictionaries accept | about 110,400 |

The 500,000 target was not reached on purpose. Above SCOWL size 70, the words are mostly rare forms that would hide people's typos.

### 10. Backup and restore

4 of 4 backup test files restore in full (Phase 13). The workspace backup round trip, protected backups, and "restoring never removes your work" are tested (Phase 3). Backing up and restoring 116 pages took 79–98 ms and 45–94 ms (Phase 12).

### 11. Word, PDF and PowerPoint

- **Word:** files made by Word itself opened with no word lost, and saved back the same (Phase 9). Opening KaiWriter's Word files in Word: **not verified**.
- **PDF:** every exported PDF is checked when it's made (Phase 6). Acrobat and Preview: **not verified**.
- **PowerPoint:** 431 slides checked in LibreOffice. The median difference is 1.9% of pixels, and a line-spacing bug was fixed. PowerPoint and Keynote: **not verified**.

### 12. Kai AI independence

Everything works without AI. Online AI runs only with the person's own key and their consent, within the cost limits they set (Phase 5). The on-device model was tested: it changed 17% of correct sentences, against a limit of 2%, so it isn't offered.

### 13. Performance

See the Phase 12 report. Everything was within budget, with no bottleneck found. Measured in Chromium on a Linux server, not on the owner's devices.

### 14. Security and privacy

See the Phase 11 report. No secrets in the built files, and every data flow is listed and tested. Recommended to the owner: remove the unused Supabase settings from Vercel.

### 15. Beta and commercial evidence

**None yet.** No testers have been contacted. The plan and tester pack are in `docs/beta/`.

### 16. Costs and what KaiWriter depends on

No paid service was added. KaiWriter is a static site on Vercel, so it has no server functions. It optionally uses the person's own LanguageTool, Anthropic or OpenAI key. The cost settings for Vercel are in `docs/COMMERCIAL_READINESS.md`.

### 17. Known limitations

`docs/beta/KNOWN_LIMITATIONS.md`.

### 18. What blocks the release

1. Phases 10–13 aren't merged yet.
2. KaiPresent isn't checked in PowerPoint or Keynote.
3. No test on a real Mac or iPhone, or in Firefox.
4. The Mac app isn't signed or notarised. That needs the owner's Apple developer account.
5. The beta hasn't started.
6. Proofreading's false-alarm target isn't met.

### 19. What to do next, most important first

1. Merge Phases 10–13 and tag the release candidate.
2. The owner tries `docs/beta/BETA_TASKS.md` on their own Mac and iPhone.
3. Open a few KaiPresent and Word exports in Microsoft Office.
4. Run a small beta of 5–10 people first.
5. Fix what testers find. Then decide on the 1.0 release and on charging.
6. KaiAcademy 2.0 (interactive tutorials), after the beta has shown which lessons people need.

### 20. Is it ready?

**Ready for a controlled beta once Phases 10–13 are merged. Not yet ready to be called a finished 1.0 for paying customers.** The core document, backup and privacy work is tested and holds up. What's missing is proof from real people and real devices: Microsoft Office, Safari on Apple devices, and testers doing their own work.
