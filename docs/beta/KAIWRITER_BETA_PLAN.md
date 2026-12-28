# KaiWriter 1.0 beta plan (Phase 13)

For the owner. Nothing here has been sent to anyone. No tester has been contacted, no payment is switched on, and no paid service has been added. Each step that involves other people or money waits for the owner.

## 1. What KaiWriter says about itself

**KaiWriter: your business, your documents, your data.**

Create professional documents, proposals, presentations and branded materials in one private workspace that works without an internet connection.

Each claim below is backed by a test that runs today (see `e2e/real-world.e2e.mjs` and the phase reports). Claims about saving time or replacing other software are **not** made yet. The beta is how we find out whether they're true.

| Say this | Because this is tested |
|---|---|
| Opens and saves Word documents | The Word fidelity set and the Phase 2 editor checks |
| Makes PDFs that open correctly | Each PDF is checked after it is made (Phase 6) |
| Checks spelling and grammar without the internet | The on-device KaiProofread checks (Phase 4) |
| Presentations with speaker notes, which save as PowerPoint files | KaiPresent tests. Opening them in PowerPoint itself is not yet tested |
| Your work stays on your device unless you choose to send it | Phase 11: where data goes, and the secret scan |
| A backup brings everything back | Section 4 below: 100% of the backup test files |

## 2. Who to invite (10–20 people)

Mostly people who do real paperwork for work: tradespeople, small-business owners, freelancers, contractors and consultants. Add a couple of people who aren't confident with computers, because they show where the screens are unclear.

**Before anyone is asked:** the owner picks who to invite, and how. I won't contact anyone. Testers can share examples of documents that open badly, but only with the permission of whoever owns the document, and with names, addresses and prices removed or replaced. Those files go only into the private test set, never into this public repository unless they are fully invented.

## 3. The frozen release candidate

Testers all use one version that doesn't change during the test period.

| Before the beta | State on 28/12/2026 |
|---|---|
| Critical reliability fixes done | The Safari "Opening presentation…" hang is fixed in Phase 12 (pull request, not yet merged) |
| No known data-loss bugs | One found and fixed in this phase: restoring an old backup lost its folders (section 4). No others are known |
| Backup restore checked | 100% of the backup test files restore in full (section 4) |
| Security checks pass | Phase 11's secret scan and checks pass (pull request, not yet merged) |
| Release candidate commit recorded | **Not yet.** It is set once the owner has merged the Phase 10–13 pull requests, by tagging that commit `v1.0.0-rc.1` |
| New features frozen | From that tag: only fixes for problems testers find |
| Welcome guide | `BETA_WELCOME.md` |
| Known limitations written down | `KNOWN_LIMITATIONS.md` |

The beta runs on its own preview address, so changes to the live site don't reach testers mid-test. Vercel's preview links cost nothing extra on the current plan, but the owner should confirm that.

## 4. Backup restore: 100% of the test files

`src/lib/__tests__/backupFixtures.test.ts` restores one file of each backup format KaiWriter has ever written into an empty workspace, then checks every item came back.

| Test file | Restored in full |
|---|---|
| Version 1 (first format, November 2026): documents, a folder, a binned document | **Yes, after the fix** |
| Version 2 (December 2026): documents, folder, comment, version history, calendar, brand | Yes |
| Version 3 (current): all of the above, plus a picture, a presentation with notes and personal words | Yes |
| Version 3, protected with a password | Yes. The wrong password restores nothing |

**Result: 4 of 4 (100%).**

**Bug found and fixed:** version 1 backups kept folders in a different place in the file. Restoring one brought the documents back but loose, with every folder gone, and the preview before restoring said "0 folders". It now restores the folders and puts each document back in its folder. Without the fix, the test fails.

## 5. What to measure

The app has no analytics and the beta adds none. Everything comes from what testers choose to tell us: `BETA_TASKS.md` (timed tasks they try alone) and `BETA_FEEDBACK_FORM.md`. Testers never send their documents' contents unless they decide to share a specific file.

| Measure | How |
|---|---|
| Unaided task completion | Each task in `BETA_TASKS.md`: done alone, done with help, or not done |
| Time to the first professional document | The tester notes the start and finish times of task 1 |
| Workflow failures | "Did anything stop you?" after each task |
| Export compatibility | Task 4: did the Word file and the PDF open correctly where they were sent? |
| Proofreading usefulness, and wrong corrections | Form questions 6–7: a rough count of suggestions that were wrong |
| Ease of use | Form question 1 (1–5) |
| Repeat use | Form question 9, asked again after two weeks |
| Understanding backups | Task 6, then question 8 |
| Would use it for real work | Question 10 |
| Would pay, and for what | Questions 11–12 |

Downloads, visits, stars and "sounds interesting" don't count as evidence.

## 6. Targets (to aim for, not promises)

Every result is reported with its number of testers, for example "8 of 9 (89%)".

| Target | Result |
|---|---|
| 10–20 testers | Not started |
| At least 90% of core tasks completed | Not started |
| At least 80% finish the first task alone | Not started |
| At least 5 testers make a genuine work document | Not started |
| Evidence of repeat use | Not started |
| No known critical data-loss bugs | 0 known today. To re-check at the end of the beta |
| 100% of backup test files restore | **4 of 4 (100%)**, section 4 |

## 7. Charging for it (evaluation only)

Wait for what testers say before deciding anything. A possible shape, kept from `docs/COMMERCIAL_READINESS.md`:

| Tier | Contains | Running cost to the owner |
|---|---|---|
| KaiWriter Free | Everything needed to write, check, design, present and export | Static hosting only |
| KaiWriter Professional | Only what testers show they value: perhaps premium templates and brand kits | None extra, unless it needs a server |
| Kai AI (optional) | Managed AI without bringing your own key, with a monthly allowance | Pay-per-use AI. Needs a server and limits |
| KaiHub Business | KaiWriter with KaiInvoice and KaiNotes | Depends on shared sync. Not built |

No payment or subscription is switched on, and none will be without the owner. Nothing paid gets built for a feature testers haven't asked for.

## 8. What the owner decides

1. Whether to run the beta, and who to invite.
2. How testers send feedback: a form or an email address of the owner's choosing. The app has no feedback button, because that needs one of these.
3. Merging the Phase 10–13 pull requests, then tagging `v1.0.0-rc.1`.
4. A separate preview address for testers.
5. After the beta: whether to charge, and for what.
