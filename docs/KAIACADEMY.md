# KaiAcademy — learning centre for KaiWriter

KaiAcademy is part of KaiWriter. Open it from **Dashboard ▸ side panel ▸ KaiAcademy**.

Everything in it is bundled with the app and works offline. No AI service and no paid service is used.

## Milestone 1 — Learning foundation

| Item | Status | Where / evidence |
|---|---|---|
| Feature audit | Done for what lessons will teach: 79 features across 13 areas, gathered from the ribbon tabs, the dashboard side panel, Settings, the Keyboard Shortcuts list, KaiStudio, Brand Studio, KaiPresent, Calendar and the readers. Each one was checked against the code, using the app's real labels. | `src/lib/academy/featureRegistry.ts` |
| Central feature registry | Each feature records its status (available, experimental or planned), where to find it, a verified shortcut, search words, whether it works offline, and the automated tests that check it. A unit test fails if any listed test file is missing, if an available feature has no tests, or if a non-available feature does not say what is missing. | `kaiacademy.test.ts` |
| Course data architecture | 17 courses at 4 levels. Each lesson follows the standard structure: objective, prerequisites, explanation, steps with Mac wording, example, exercise, expected result, mistakes, troubleshooting, shortcuts, knowledge check, what it needs, the version and date it was checked against, a revision history, and what to do next. A unit test fails if a lesson teaches a feature the registry does not have, or one marked planned. | `src/lib/academy/courses.ts` |
| Learning dashboard | Learn (Getting started or Continue learning, plus quick guides), All courses by level, Keyboard shortcuts, and Feature health. | `src/components/academy/AcademyCentre.tsx` |
| Offline search | Searches lessons, features and shortcuts by ordinary words, menu names and keys, including other words for the same thing. "delete table", "remove table" and "get rid of table" all find the same guide first. | Unit test; browser test |
| KaiQuality feature health | Real status only. **Tested** means automated tests are listed and exist. **Documented** means a guide teaches it. "Demonstrated" (a checked screenshot) is not tracked yet. | Feature health tab |
| First quick guides | 9 guides, written against KaiWriter 1.0.0: create, name and save; templates; send as PDF and Word; insert a table; delete a table or parts of it; find and replace; Tell me; a presentation from a template; importing calendar events. | `courses.ts` |
| Progress | Saved on this device, per workspace. It survives a reload. | Browser test |

## Milestone 2 — Essential courses

| Item | Status | Where / evidence |
|---|---|---|
| Getting started | 6 guides: create and save, templates, send, open a file, Recents and Trash, backups. | `lessonsEssential.ts` |
| Professional document creation | 8 guides: find and replace, text formatting, headings and styles, lists, page setup, headers and footers, table of contents, print and PDF. | |
| Tables | 7 guides: insert and style, delete, rows and columns, borders and shading, long tables, copy and paste keeping the look, formulas. | |
| Images | 4 guides: insert, crop and wrap, Take Photo and Scan Document, Scan to text (OCR). | |
| KaiProofread | 4 guides: spelling and grammar, Writing Suggestions, thesaurus, word count. | |
| File management | 4 guides: calendar import, other formats, File safety, version history. | |
| Practice documents | 22 guides have **Open a practice document**. It makes a new, separate document called “Practice: …” from fictional text or a template's sample content. Opening it again makes a fresh copy, so an exercise can be repeated. Guides never open or change your own documents. | `practice.ts`; browser test checks your own document is unchanged |
| Every named control checked | 23 guides list the buttons, tabs and File menu items their steps name. A browser test opens the app and finds every one; it fails if a guide names something that is not there. On its first run it found 6 that it could not find, which were fixed. | `e2e/academy-ui-checks.json`, browser test |
| Contextual help | **Tell me** (Alt+Q) inside a document now also lists matching guides as “Learn: …”. Choosing one opens that guide in KaiAcademy. Guides can be linked directly with `/app?view=academy&lesson=<id>`. | Unit test; browser test |
| Guided tutorials inside the app | **Not done.** Highlighting the real controls step by step inside the editor is still planned. The written steps are checked against the app instead (see above). | Feature health lists it as planned |

## Acceptance criteria — results so far

| # | Criterion | Result now |
|---|---|---|
| 1 | Every released feature is in the registry | **Partly.** 79 features are registered. Smaller options (for example each table border style or each export setting) are covered inside their parent feature, not listed one by one. |
| 2 | Every major feature has an accurate written tutorial | **Partly.** 38 of 77 available or experimental features now have a guide (35 guides). The Feature health tab shows which. |
| 3 | Every major workspace has a course | **Partly.** The six essential courses have guides (4 to 8 each). The creative and advanced courses are milestones 3 to 5. |
| 4 | Every course includes practical examples | **Yes, for the guides written.** Each has an example and an exercise, using labelled fictional data. |
| 5 | Guided tutorials work against the current interface | **Partly.** There is no in-app guided mode yet. Every control the written steps name is found in the running app by a browser test, which fails if one goes missing. |
| 6 | Exercises cannot damage important files | **Yes.** Practice opens a separate “Practice: …” document. A browser test types into one of your own documents, opens practice twice, and checks your document is unchanged and each practice copy is new. |
| 7 | Progress survives restarts | **Yes.** The browser test reloads and checks. |
| 8 | Search works offline | **Yes.** It runs entirely in the app with no network calls. |
| 9 | Contextual help opens relevant lessons | **Partly.** Tell me inside a document offers the matching guide and opens it (browser test). Help buttons on each tool are not added yet. |
| 10 | Learning materials work without paid AI | **Yes.** No AI is used anywhere in KaiAcademy. |
| 11 | Experimental functionality is clearly identified | **Yes.** Shown as a status in Feature health, and as a note in any guide that uses an experimental feature. |
| 12 | Kai AI tutoring does not invent features | **Not applicable yet.** There is no AI tutor. When one is added, it must answer only from the registry and the guides. |
| 13 | Example documents open correctly | **Yes, for the 22 practice documents.** A unit test builds every one; the browser test opens one and checks its table is there. |
| 14 | Tutorials can be updated as the app changes | **Yes.** Lessons are versioned data, with the date they were checked and a revision history. Tests flag lessons that point at missing or planned features, or at shortcuts no longer in the list. |
| 15 | Existing functionality unaffected | **Yes.** The full unit and browser test suites pass (see the PR). |

## Next milestones

- **2:** done, except the in-app guided tutorial engine and Help buttons on each tool, which move to milestone 3.
- **3:** creative courses (KaiStudio, Logo Studio, Brand Studio, KaiPresent, Storytelling), the guided tutorial engine, and Help buttons on major tools.
- **4:** the remaining courses, learning paths and assessments.
- **5:** the presentation refresh course, an optional Kai AI tutor answering only from KaiAcademy content, and Demonstrated checks (screenshots compared on each release).
