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

## KaiWriter 1.0 Phase 10: complete courses, projects and tutorial checks

| Item | Status | Where / evidence |
|---|---|---|
| The 20 courses in the brief (§10.1) | **All 20 are covered by a course that has guides.** There are 5 new courses: Advanced presentation editing, Professional business workflows, Backup and recovery, Offline and privacy-first working, and KaiHub integrations. That makes 22 courses; the brief's list maps onto them in `BRIEF_COURSES`. Two older courses still have no guides of their own: "Mastering Kai AI" (Kai Assist needs an AI key and is experimental) and "Project planning". They say so on screen. | `courses.ts`; unit test |
| New guides | **30 new guides**, 65 in all. They cover KaiPresent (blank presentation, slideshow, animations, PowerPoint files, planning), the Storyboard, Rehearse, Refresh Studio, Check, comments, diagrams, PDF Studio (searchable, smaller, organise pages, highlights and notes), KaiStudio shapes and export, Logo designer, brand profiles, document branding, quotation to proposal, a customer report, recovering a workspace, Bin clean-up, offline working, where your text goes, slides from a quotation, and review (comments, track changes, compare). | `lessonsAdvanced.ts` |
| Lesson structure (§10.2) | Every guide has an objective, prerequisites, explanation, steps (with Mac wording where keys differ), an example, an exercise, the expected result, common mistakes, troubleshooting, shortcuts and a check. A unit test fails if any part is missing. Guides that need something not yet released say so under "You will need". The two quotation guides need KaiInvoice's export, which is not yet merged. | Unit test |
| Practical projects (§10.3) | **All 9 projects in the brief:** cover letter, renovation proposal, customer report with photos, letterhead, original logo, ten-slide presentation, correcting grammar, a Word-compatible document, and recovering a workspace. Each lists its guides in order, the steps that join them, and how to tell it worked. Four of them have a practice document. | Projects tab; `projects.ts` |
| Tutorial-driven checks (§10.4) | Every guide records the version and date it was checked against. 59 guides name 87 controls, and the browser test finds each one in the running app, now including the KaiPresent screen and the presentation editor. Every project names the browser test that does the same job from start to finish. A unit test fails if that test does not exist. One new test was written for this: the ten-slide presentation, saved as PowerPoint and checked to have 10 slides. | `e2e/academy-ui-checks.json`; `docs/KAIACADEMY_QA.md` (generated) |
| Problem reports | **Report a problem with this guide** (or project) makes a report with the guide, its version, the KaiWriter version, the step, what should happen and what happened. You can copy it or save it as a text file. Nothing is sent anywhere. A browser test checks the saved file and that no network request was made. | Browser test |

Still not done, and not taught anywhere:
- Guided tutorials that point at the real buttons as you go.
- Help buttons on each tool.
- Learning paths.
- A Kai AI tutor.
- Screenshots in guides. The brief asks for "illustrations or accurate screenshots". None were added, because a screenshot goes out of date silently, while the control checks fail loudly. Screenshots should come with an automatic compare on each release.

## Acceptance criteria — results so far

| # | Criterion | Result now |
|---|---|---|
| 1 | Every released feature is in the registry | **Partly.** 79 features are registered. Smaller options (for example each table border style or each export setting) are covered inside their parent feature, not listed one by one. |
| 2 | Every major feature has an accurate written tutorial | **Partly.** 66 of 87 available or experimental features have a guide (65 guides). The Feature health tab lists the 21 without one, mostly smaller tools such as equations, mail merge and signatures. |
| 3 | Every major workspace has a course | **Yes.** Every workspace has a course with guides. The exceptions are the Kai AI course (Kai Assist is experimental and needs an AI key) and Project planning. |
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

## KaiAcademy 2.0 — Milestone 1: learning foundation

| Brief item | Result | Where / evidence |
|---|---|---|
| Audit existing KaiAcademy | Done. Already in KaiWriter: 22 courses, 65 guides, 9 projects, a feature registry of 79+ features, offline search, practice documents, progress, problem reports, and a browser test that finds every control the guides name. Missing for 2.0: bookmarks, learning history, learning preferences, centres, course details, guide status, and everything in milestones 2–7 (guided tutorials, Help on each tool, learning paths, assessments, AI tutor). | This section |
| Course and lesson structures (§1.2) | Each course now shows its time, what to know first, its objectives, the features it uses, what it needs, the version it was checked against and how to finish it. All of this is worked out from its guides, so it cannot disagree with them. Courses are grouped into four learning centres: Start here, Professional productivity, Creative, and AI and language intelligence. Learning paths and assessments are milestone 5. | `courses.ts` (`CENTRES`, `courseDetails`); unit test |
| Learning progress | Finished guides (as before), **completed courses** (every guide finished; a course with no guides is never complete), **bookmarks**, **learning history** (opened and finished, with the date, the last 200, can be cleared without losing finished guides), and **recommendations** with the reason for each, built only from what was finished and each guide's own "next" links. Nothing is guessed about the person; a new workspace shows nothing finished. | `learner.ts`, `progress.ts`; unit and browser tests |
| Learning preferences (§1.3) | Show the written steps or the hands-on exercise first; suggest short guides, full lessons, or both. KaiAcademy never starts a tour on its own. Visual demonstrations, guided tutorials and AI explanations are not offered as settings because they are not built yet. | Learn tab ▸ How you like to learn |
| Academy dashboard (§1.1) | Continue learning (and the guide last opened), Recommended for you, Bookmarked, the four learning centres, how you like to learn, quick guides, and a new **My learning** tab with completed courses, finished guides and the history. Levels by difficulty are under All courses; learning paths come in milestone 5, the optional AI tutor in milestone 6. | `AcademyCentre.tsx` |
| Feature availability tracking (Module 9) | Every guide has a status worked out from the app: **Verified**, **Requires review**, **Temporarily unavailable**, **Experimental** or **Planned**. A guide needs review when it was checked against another KaiWriter version, or when a feature it teaches has no automated tests. A feature can now be marked as switched off on a device or edition, and its guides then show as temporarily unavailable. The status shows on each guide and in Feature health ▸ Guide status. Today all 65 guides are Verified against 1.0.0. | `lessonStatus.ts`; unit test |
| Searchable help foundation | The existing offline search (guides, features and shortcuts, ordinary words) is the foundation; Help on each tool is milestone 3. | `academySearch.ts` |
| Verify existing tutorials | The browser tests that open every guide's named controls, open practice documents and carry out the projects all pass on this branch. | `e2e/real-world.e2e.mjs` |
| Backup and restore | Bookmarks, history and preferences are in the workspace backup. Restoring merges them and never removes anything; this device's own preferences are kept. | `backupSettings.ts`; unit test |

Still not done: guided tutorials that highlight the real controls (milestone 2), Help on each tool (3), creative and advanced courses (4), learning paths and assessments (5), the optional AI tutor (6), and quality checks with real people (7).

## KaiAcademy 2.0 — Milestone 2: guided tutorial engine

| Brief item | Result | Where / evidence |
|---|---|---|
| Stable control registry (§2.6) | 16 controls have stable names such as `editor.insert.table`, `editor.table.deleteTable`, `proofread.check` and `backup.workspace.export`. The name is set on the real control as `data-kw-target`; ribbon tabs use their existing `data-kw-tab`. Nothing depends on CSS classes, positions or button wording. A unit test fails if a registered name is not set on any control. | `targets.ts`; `kaiacademyTutorials.test.ts` |
| Spotlight highlighting (§2.1) | The real control is outlined, the rest of the screen is dimmed a little, and the outline pulses twice (not with Reduced motion). The highlight never catches clicks, so the control and the rest of KaiWriter work as normal; a browser test checks this. | `GuidedTour.tsx` |
| Contextual instructions | A card next to the control, with an arrow pointing at it, says what to do and why, and how to do it from the keyboard. It moves to a corner when the control is large (a window), and sits above app windows. | Browser test |
| Action validation (§2.5) | Each step is checked against what is actually in the app, compared with when the step began: a 3 × 4 table really added (a 2 × 2 table is not accepted), one more row, the table gone, the table back after Undo, the misspelling no longer in the text, the tab open, the pane or window shown, the backup reported as verified. Mouse, keyboard and touch all count, because clicks are not what is checked. | `tutorials.ts` (`stepDone`); unit and browser tests |
| Tutorial navigation (§2.4) | Previous step, Next step (once done), Skip step, Show me again, Restart step, Explain this tool, Pause tutorial and Resume tutorial (also after a reload), Exit tutorial, keyboard instructions and a progress bar. Skipped steps are kept apart from steps carried out, and a run only counts as completed when nothing was skipped. | Browser tests |
| Missing-control recovery (§2.7) | When a control is hidden, its tab is opened for you if that is safe, or the tutorial points at what to open first. If it still cannot be found after 4 seconds, the card says so, gives the recovery advice, highlights nothing, and notes it once per step and version in Feature health ▸ Problems found by guided tutorials, as a possible KaiWriter defect. A tutorial whose features are planned or switched off is not offered. A tutorial step that belongs on another screen offers a button to go back there. | Browser test |
| Safe practice environments (§2.8) | Document tutorials make a new, separate “Practice: …” document and only run while it is open. **Practise again with a fresh document** resets the exercise. The finished practice document stays as its own document, so it can be kept under a new name. A browser test checks the user's own document is unchanged. The backup tutorial says before it starts that it saves a real backup file and changes nothing. | Browser test |
| Editor, proofreading and backup tutorials | Three tutorials, each run start to finish in a real browser by a test: **Insert, change, delete and restore a table** (8 steps), **Fix a spelling mistake and check a whole document** (4 steps), **Make a protected backup of your workspace** (3 steps). They start from KaiAcademy ▸ Learn ▸ Guided tutorials, or from **Guide me in the app** on the guide they belong to. | `e2e/real-world.e2e.mjs` |

**A KaiWriter defect found by the tutorials and fixed:** the Spelling & Grammar button said "(F7)", but F7 did nothing. F7 now opens Spelling & Grammar, as in Word, and it is in the Keyboard shortcuts list. The browser test presses F7.

Status: guided tutorials are marked **experimental** in Feature health, because there are only three so far. The vector artwork tutorial in the brief (§2.3) belongs with the KaiStudio courses in milestone 4.

## KaiAcademy 2.0 — Milestone 3: KaiHelp, help on every tool

| Brief item | Result | Where / evidence |
|---|---|---|
| Help throughout the workspaces (§3.1) | **F1** opens help on the control that has the keyboard focus, or the one under the pointer, anywhere in KaiWriter: the document editor, tables, pictures, proofreading, PDF tools, KaiPresent, KaiStudio, Brand Studio, templates, Convert, Settings and backups. One **Help** button (beside Tell me in the document ribbon) opens it with a search box. **Pick a tool** lets you click any control to see its help instead of using it. No other new icons. | `KaiHelp.tsx`; browser tests |
| Help connected to the tool picked (§3.2) | The help panel works out the tool from the control itself: a `data-kw-help` feature tag, the stable tutorial name from milestone 2, or a ribbon tab (which lists the tools on that tab). For any other control it searches help for the control's own name and says so ("Help on “Bold”: closest matches"). | `help.ts` (`helpForElement`); unit tests |
| What the panel shows (§3.2) | Tool name, what it does, where it is, when to use it, how to use it, settings and options, shortcuts, examples, common mistakes, troubleshooting, related guides and **Guide me** for its interactive tutorial. Everything comes from the feature registry and the checked guides; the "when to use it", "settings" and examples for 13 main tools are written by hand and checked against the real controls. Shortcuts listed are only those about that tool. A tool that is experimental, planned or switched off says so. | `help.ts` (`helpTopic`, `HELP_EXTRAS`) |
| Gradient tool (§3.3) | Help on KaiStudio's Fill or Stroke paint covers Linear, Radial and Conic gradients, angle, centre and scale, colour stops (add, move, position, opacity, delete, reverse), transparency, the canvas handles and blend mode, with recipes for a sunset, dimensional lettering, a metallic look, atmospheric light and a soft shadow. A unit test checks every control it names exists in KaiStudio's panel. **Not yet:** "Guide me" for gradients, and a written gradient guide: these come with the KaiStudio courses in milestone 4, so the panel does not offer them. | Unit test |
| Proofreading explanations (§3.4) | The suggestion card has **Why?**: the rule that was broken, whether it is a correction or a suggestion about style, then **More help** with the suggested correction, other choices and a link to the KaiAcademy language guide. The reason comes from the proofreading engine's own rule name, which is now kept with every finding. KaiWriter's quick rules were given the same names. A unit test checks that every rule the engine can report (over 60) has an explanation. | `LiveProofreadPlugin.tsx`; `explainFinding`; unit and browser tests |
| Universal help search (§3.5) | One search finds tools, guides, guided tutorials, shortcuts, proofreading explanations and answers to everyday questions, offline. The brief's six example questions each find their answer, including "Why is sweetener not appearing in my vocabulary suggestions?". That one explains KaiWriter's own dictionary and Add to dictionary, and says that phone word suggestions come from the KaiKeys keyboard's own word list. The same search is in KaiAcademy, and a browser test runs it with the network switched off. | `academySearch.ts`; unit and browser tests |
| Optional Ask Kai AI (§3.2) | Not shown. It belongs to the optional Kai AI tutor in milestone 6 and will appear only once it works. | — |

Found while testing: spelling suggestions for some two-letter slips are poor. For "matierals" the first suggestion is "laterals", not "materials". This is noted for a later proofreading improvement and is not changed in this milestone.

## KaiAcademy 2.0 — Milestone 4: creative and advanced courses

Fourteen new guides (in `lessonsCreative.ts`) and a guided tutorial. They teach only tools, effects and export formats that KaiStudio, the Logo designer, Brand Studio, KaiPresent and the PDF tools have today. Every button, field, tab and Export setting a guide names is found in the running app by the browser test "guides only name controls that exist". That test now also opens KaiStudio with a shape selected, the Export window and the Logo designer. Writing these guides found eight places where my first draft did not match the screen, all fixed before commit. For example, Rectangle draws when you drag on the artboard (one click does nothing), and Transparent background appears only once PNG or WebP is ticked.

| Brief course (Module 5 and 6) | Guides | Practical exercise |
|---|---|---|
| 1 Vector design fundamentals | Vector artwork, artboards and the drawing tools; Fill, stroke, outlines and rounded corners; Rotate, scale, align, distribute and group | An original geometric icon placed by X, Y, W and H |
| 2 Advanced paths and Bézier curves | Draw with the Pen: anchors, curves and closed paths; Cut, subtract and overlap shapes to make silhouettes (plus the existing Unite guide) | A botanical illustration or animal silhouette from Pen paths |
| 3 Colour, gradients and lighting | Colour harmony, palettes and readable contrast; Gradients, colour stops and transparency; Lighting, shadows, glows and metallic surfaces | A desert landscape with a sunset, layered terrain and separate, editable lighting |
| 4 Professional illustration | Plan and build a layered illustration (studying the built-in "Beyond the Crimson Horizon" example) | A retro-futuristic scene in named layers and groups |
| 5 Advanced logo design | Logo variants: transparent, vector, one-colour and icon-only (plus the existing logo guide) | A logo for a fictional electrical or renovation business in four variants |
| 6 Brand identity | Apply your brand to designs and presentations (plus the existing brand profile and document branding guides) | A brand package applied to a proposal and a presentation |
| 7 Typography and layout | Typography: fonts, hierarchy, spacing and alignment | Redesign an overcrowded flyer |
| 8 Artwork production and export | Prepare artwork for the web, documents and print | One illustration for web, document and vector print |
| 6.2 Advanced PDF Studio | Combine PDFs and split out pages (plus the existing organise, searchable, smaller and notes guides) | Combine two PDFs, then split a page out |
| 6.3 Advanced KaiPresent | The 11 existing KaiPresent guides already cover the course's topics (outline, themes, diagrams, charts, refresh, comments, PowerPoint files); brand application is added above | — |

**Guided gradient tutorial (brief §2.3):** "Fill a shape with a gradient that fades to transparent". It goes from the dashboard to Brand Studio, KaiStudio and a new practice design, then a rectangle, a linear gradient, an added colour stop, a stop faded to 0% opacity, and a radial gradient. Each step is checked against what is really on screen: a new design's message, a rectangle drawn (selecting the tool is not enough), one more stop on the bar, the opacity field holding 0, and Radial being on. Your other designs are not changed. KaiHelp on Fill paint now offers this tutorial and the written guide; Milestone 3 listed both as "not yet".

**Creative exports verified:** a new browser test exports a KaiStudio PNG with and without Transparent background and reads the corner pixel: transparent (alpha 0) with it, and opaque without it. The existing test opens KaiStudio's SVG and PDF in LibreOffice.

**Gaps marked as improvement opportunities (not taught):**
- There is no one-click one-colour (monochrome) logo export; the guide shows how to do it by hand in KaiStudio.
- There is no kerning control for single letter pairs; letter spacing applies to whole text.
- There are no vector textures or pattern fills in KaiStudio.
- There is no perspective grid.

Course 7's kerning lesson and Course 4's texture and perspective lessons are therefore not written.

## Milestone 5: learning paths and assessments

**Where:** KaiAcademy ▸ Learning paths (a new tab). Started paths also show under My learning and as "From your learning paths" on the Learn tab.

**Seven paths** (`src/lib/academy/paths.ts`), each built only from guides that exist (a unit test fails if one is missing):

| Path | Guides | Final project | How it is checked |
|---|---|---|---|
| Beginner | 10 | A business letter with a logo and a small table | Practice letter: a picture, a table ≥ 2 × 2, a heading or bold text, ≥ 60 words, no `[bracketed]` parts left |
| Professional business | 10 | A renovation proposal | A chosen document: ≥ 3 headings, ≥ 2 photographs, a table, document branding, nothing left in brackets |
| Creative designer | 11 | An illustrated poster and matching logo | A chosen KaiStudio design: ≥ 8 objects, ≥ 3 named layers, a group, a gradient, a text item; plus unscored questions |
| Presentation designer | 10 | A customer pitch | A chosen presentation: 6–15 slides, a title, notes on every slide, a theme or brand, a picture, chart or table |
| Advanced writing and language | 5 | Correct a report with 8 deliberate mistakes | Practice report: each mistake gone, and the rest of the report kept |
| AI productivity | 4 | none | — |
| Privacy and data protection | 7 | Back up and restore | The guided backup tutorial completed, plus self-check questions |

**Not covered yet** is listed on each path rather than filled with an unrelated guide: mail merge, charts on slides, British English settings, the personal dictionary, and four AI topics (writing instructions, summarising, AI email writing, reviewing AI output).

**Checks** (`src/lib/academy/assess.ts`) only measure what can be measured. Each failed check says what was found, what to try and which guide teaches it. Creative and presentation projects also get "Only you can judge" questions, which are never scored. Checking reads the work on this device; nothing is changed or sent anywhere (the e2e test asserts no outside requests).

**Retry and reset:** check as often as you like; every attempt is kept (the last 20). "Start again with a fresh copy" makes a new practice document and keeps the earlier one.

**Records and backups:** started paths, the project's practice document and every attempt are stored in the learner record, which is in the workspace backup. Restoring merges: attempts from both sides are kept, nothing is removed.

**Completion summary:** Print completion summary (Learning paths and My learning) lists the paths, guides and guided tutorials actually completed on this device, and says it is not an accredited professional qualification.

## Milestone 6: Ask Kai, the optional tutor

**Where:** KaiAcademy ▸ **Ask Kai**, and from KaiHelp: type a search and choose **Ask Kai about “…”**.

**Always on this device** (`src/lib/academy/tutor.ts`, `localAnswer`):
- Every question is answered first from KaiAcademy's checked content: help answers, guides (their real steps), guided tutorials, proofreading rule explanations, keyboard shortcuts and the feature registry. It works offline with no AI service.
- **Guide me** starts the matching guided tutorial on the real controls.
- An unclear question gets "KaiAcademy has no guide that clearly answers this" and the closest guides, never a guess.
- A planned feature is named as "Not in KaiWriter yet".
- **Explain for:** a beginner (objective, explanation and steps) or a confident user (just the steps).
- **Six modes**, each giving its courses a small lift in the search: Personal tutor, Writing coach, Creative coach, Presentation coach, Business workflow coach and Troubleshooting. "Guide me" is the tutorial button on any answer.
- **Writing coach:** paste a sentence and KaiProofread's own findings are shown with its rule explanation and a link to the guide.
- **Creative coach:** choose a KaiStudio design to review. It is only read, never changed. The coach reports how the design is built (colours, typefaces, named layers, groups, gradients, text) and suggestions that follow from those facts. Taste is left to the person.
- **My goals:** the seven goals from the brief, ticked by the person. They suggest learning paths. Nothing is inferred.

**Optional AI tutor:**
- Off by default. It takes two settings to offer it: "Use the AI tutor as well" on, then "KaiAcademy only" off.
- It reuses the existing Kai AI pieces: the shared key panel (the person's own Anthropic or OpenAI key, kept for this tab only), the per-request consent tick, the shared daily limit, the minimum gap between requests, the cache and the usage history (`guarded`). No new service or subscription.
- What is sent: the question, the mode and level, and the matching KaiAcademy content. The learning context (last guide, paths, goals, a reviewed design's summary) is sent only when ticked, and text of the person's own only when they type it. Documents, designs and photos are never read for it.
- "See everything that will be sent" shows the full text.
- The reply is checked:
  - plain text only;
  - guides and tutorials that don't exist are dropped, with a warning;
  - a planned feature it mentions is flagged;
  - it is labelled "From the AI service (check it against the guides)".
- The person can turn the history off (which deletes it) or delete the conversation at any time.

**Tests:**
- `kaiacademyTutor.test.ts`: 11 unit tests, including a fake service: counted once, the cache reused, refused at limit 0.
- An e2e test covers Help → Ask Kai; offline answers; Writing coach; the AI tutor sending nothing until key, tick and press; one request that holds the question and guide content but not the open document's text; an invented guide flagged; and conversation deletion.

**Not done:**
- No on-device AI model is used: none has passed KaiWriter's quality bar (the route's `local-model` tier).
- No Prowire.io-run Kai AI service exists yet.
- The tutor does not highlight controls by itself. It hands over to the existing guided tutorials, which do.
- It cannot see pictures.

## Milestone 7: quality assurance

**New regression tests** (e2e, Chromium):

| Test | What it proves |
|---|---|
| Every tutorial × desktop, tablet (iPad), phone (iPhone 13) | Step 1 finds and highlights a real control within 4.5 s; the card is on screen and never covers the control; no sideways scrolling; no page errors (12 combinations) |
| Phone table tutorial | On a phone the Insert tab is inside **More ▾**: the tutorial points at More ▾ first, then at Insert in the menu, and the step completes |
| Keyboard and screen readers | A polite live region announces every step; **Alt+Shift+G** moves between the guide card and KaiWriter; **Alt+Shift+R** moves from the document to the ribbon tabs; step 1 is completed with keys only; Pause works from the keyboard |
| Accessibility (axe-core, WCAG 2 A/AA) | No serious or critical problems in every KaiAcademy tab, a path, three guides, an Ask Kai answer and the tutorial card, in light and dark themes |
| Offline | After one visit, with the network off and the page reloaded: Learning paths, Ask Kai (answered from KaiAcademy) and a guide all work |

The tests from Milestones 2–6 already cover: pause, reload and resume; a missing control reported in Feature health and nothing unrelated highlighted; the practice document leaving the person's own document untouched; skipped steps not counted; backup round-trip of progress.

**Defects found by these tests and fixed:**
1. On a phone, the table tutorial waited forever at "Open the Insert tab": the tab is inside More ▾, whose menu items had no tutorial name. The menu items now carry the tab name, More ▾ is a target, and tutorials look one level further for a hidden control's opener.
2. On a phone, the guide card covered the control it asked you to tap (Settings, Brand Studio). The card now moves to the top when the control is in the lower part of the screen, and is limited to 46% of the screen height.
3. In dark mode, the green, amber and red status labels failed colour contrast (3.2:1). Brighter dark-theme colours now pass.
4. New steps were not announced to screen readers. There is now one live region that stays mounted.
5. There was no keyboard way from the document to the ribbon: Tab inside the document types a tab, so the hint "Press Tab until Insert is highlighted" could not work. Alt+Shift+R was added and the hint corrected.

**Other browsers, checked by hand with WebKitGTK (the engine Safari uses), through WebDriver:**
- KaiAcademy tabs, the 7 learning paths, an Ask Kai answer with steps and Guide me, and a guide page all work.
- The table tutorial highlights the real Insert tab, advances when it is clicked, and announces step 2.
- Not checked: Firefox (not installed in the test environment), real iPhone and iPad hardware, and Android devices.

**Not done: watching real people.** The brief asks for representative users to try the lessons. That needs people and the owner's permission, so it has not been done; no results are claimed. A short script for it is in `docs/KAIACADEMY-USER-STUDY.md`.

## Acceptance criteria (Module 13), as tested

| Area | Result | Evidence |
|---|---|---|
| Guided tutorials highlight real controls | Met | Every tutorial on 3 device sizes in Chromium; WebKit by hand |
| Tutorials check real actions, not clicks | Met | Table size, rows, deletion and Undo; spelling fixed; a backup file downloaded; gradient stops and opacity checked in the saved design |
| Contextual Help opens instructions for the selected tool | Met | F1 and Pick a tool (M3 tests) |
| Learning paths, beginner to advanced | Met, with listed gaps | 7 paths; mail merge, charts on slides, UK English settings, personal dictionary and four AI topics are listed as not covered yet |
| Creative courses include original practical projects | Met | 14 creative lessons; poster project checked structurally, with unscored creative questions |
| Advanced courses cover verified functionality | Met | Every control named in a guide is found in the app (controls test) |
| Missing controls recover or report | Met | Opener recovery (including More ▾ on phones); missing controls reported in Feature health |
| Practice projects protect user work | Met | Practice documents are new; the person's own document is checked as unchanged |
| Progress persists and survives backup restore | Met | Learner record merge tests (paths, attempts, tutorials) |
| Offline learning | Met | Offline after reload: paths, Ask Kai, guides |
| Kai AI tutor optional, private, grounded | Met | Off by default; own key and a tick; no document text sent; replies checked |
| Accessibility | Met for automated checks | axe clean in light and dark; keyboard-only step; live announcements. No screen-reader user has tried it |
| Essential tutorials have regression tests | Met | All 4 tutorials end to end, plus the cross-device test |
| Unsupported features never shown as available | Met | Planned features flagged in Ask Kai, lessons and AI replies |

| Validation target | Result |
|---|---|
| Level 1 workflows have Help and lessons | Met for the registry's available Level 1 features (coverage test) |
| Published tutorials reference valid controls | 4 of 4, on desktop, tablet and phone |
| No critical tutorial interaction loses data | No loss found: own documents unchanged in every tutorial test |
| ≥ 90% success of tutorial test workflows | 100% (4 of 4 tutorials completed in their end-to-end tests) |
| ≥ 80% unaided completion in a user study | Not measured: no user study done |
| Known critical defects resolved | The 5 defects above are fixed; none known open |
