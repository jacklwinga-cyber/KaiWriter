# KaiPresent — architecture assessment and milestone 1

KaiPresent is a presentation module inside KaiWriter. It shares KaiWriter's design canvas
(KaiStudio), storage, brand profiles and proofreading rather than being a separate app.
"KaiPresent" and the `.kaipresent` file extension are working names, not yet approved.

## 1. What already exists and is reused

| Area | Existing code | How KaiPresent uses it |
|---|---|---|
| Object model | `src/lib/design/model.ts`: shapes, paths, text with rich runs, images, groups, masks, components; move, resize, rotate, align, distribute, group, snap | Each slide **is** a KaiStudio artboard, so every object type and operation works on slides unchanged |
| Canvas | `src/components/design/CanvasView.tsx`: selection, handles, rotation, multi-select, snapping, smart guides, rulers, text editing, pen and pencil, drop targets | Used as is. KaiPresent passes a one-slide view of the deck (`slideView`) and merges the edits back (`mergeSlideView`) |
| Properties | `DesignPanels.tsx` (`NodeProperties`), `PathOpsPanel.tsx` (`SelectionOps`), `LayersPanel.tsx`, `LibraryPanel.tsx` | Used as is |
| Undo | `useDesignHistory.ts` | Made generic (`useDesignHistory<T>`); KaiPresent keeps the **whole presentation** in one history, so slide add, delete, reorder and notes are undoable as well as object edits |
| Rendering and export | `render.ts`, `designExport.ts` (`artboardCanvas`, SVG, PNG), `pdfExport.ts` (vector PDF with embedded fonts) | Slide previews use `artboardCanvas`. PDF and image export for slides (milestone 3) will call the same functions |
| Storage | `src/lib/brand/brandStore.ts`: an IndexedDB database per signed-in workspace (`kaiwriter-brand:<owner>`) | A new `presentations` store (database version 3). Adding a store keeps every existing record. Versions reuse the existing `versions` store, keyed by presentation id |
| Recovery | `src/lib/recoverySpill.ts` and the KaiStudio draft pattern in `projects.ts` | Same pattern: a draft in localStorage, overflowing to IndexedDB for large presentations, kept per workspace and per presentation |
| Brand | Brand profiles, logos, colours, fonts, imagery | The Brand menu and the Insert panel use the chosen profile's logos, colours, fonts and pictures |
| Image safety | `sanitizeSvg`, type and size checks | Same checks for slide pictures (PNG, JPEG, WebP, cleaned SVG; 15 MB each) |
| Proofreading | `packages/kaiproofread` | Not yet connected (milestone 4) |
| AI | `aiStudio.ts`, KaiProofread providers | Not yet connected (milestone 4). Nothing in milestone 1 calls any AI or network service |

## 2. Problems found during the audit

1. **KaiStudio silently dropped artboards beyond 50.** `normalizeDesign` kept only the first 50
   artboards when a design was opened, but nothing stopped you adding more (for example a long
   planner or duplicated pages), so the rest were lost at the next save. **Fixed:** the limit is
   now 500 (`MAX_ARTBOARDS`), and Add artboard and Duplicate are switched off at the limit, so
   nothing is cut without saying so. Tested with an 80-artboard design.
2. The existing PowerPoint support only converts `.pptx` slides into a *text document*
   (`documentConversion.ts`); there is no slide-level PPTX reader or writer yet. That work is
   milestone 3.
3. KaiStudio's library code (`addItem`, `addFiles`) lives inside `DesignStudio.tsx`. KaiPresent
   has its own copy in `src/components/present/insertItems.ts` with slide-sized defaults. A later
   tidy-up can make KaiStudio use the shared module.

## 3. The presentation document (format `kaipresent`, version 1)

```
Presentation
  format: 'kaipresent', version: 1
  id, name, description, author, brandId, createdAt, updatedAt, folder?, favourite?, thumb?
  size: { id, label, w, h }                         points; one size for every slide
  deck: Design                                      KaiStudio document; artboards = slides, in order
  slides: { [slideId]: { notes, hidden, layout, transition, advanceAfter, roles? } }
  sections: [{ id, name, startSlideId, collapsed? }]
  theme?:  { background, text, heading, accent, muted, headingFont, bodyFont }
  master?: { footer, showFooter, showNumber, logo?, showLogo, skipTitle }
```

- `roles` says what each layout object is for (title, body, picture, accent…). Themes and layout
  changes only touch objects with a role, so objects the user added keep their own look.
- Master items (footer, slide number, logo) are ordinary locked objects with fixed ids
  (`<slide>-kpm-footer` and so on), kept in step after every change. Exports and previews show
  them with no extra code, and numbers follow the slides when they are reordered.
- **Pictures are stored once.** On saving, each distinct picture goes into an `assets` table and
  slides refer to it by key, so a photo used on ten slides, or a duplicated slide, is kept once
  (`src/lib/present/assets.ts`). The editor always works with ordinary pictures.

- One canonical document serves the editor, the slideshow and every export.
- 16:9 is 13.333 × 7.5 in and 4:3 is 10 × 7.5 in, the same sizes PowerPoint uses, so PPTX export
  needs no scaling.
- `normalizePresentation` checks every stored or imported file: it limits sizes and text lengths,
  removes sections that point at missing slides, and *reports* (never silently drops) slides
  beyond the limit.
- `transition`, `layout` and `advanceAfter` are stored but not yet used; the editor does not
  offer them until the slideshow plays them (milestones 3 and 5).
- **Proposed file packaging (not yet built, needs approval):** a `.kaipresent` file as a ZIP
  holding `presentation.json` and an `assets/` folder, using the same picture keys as the
  on-device storage above.

## 4. Milestone 1 — status

| Item | Status | Evidence |
|---|---|---|
| Repository audit and reuse assessment | Implemented | This document |
| Presentation document schema with checks | Implemented and verified | `src/lib/present/model.ts`; unit tests in `kaipresentModel.test.ts` |
| Storage per workspace, versions, crash recovery | Implemented and verified | `src/lib/present/store.ts`; unit tests cover saving, reopening, workspace separation, versions and recovery |
| Dashboard: Presentations in the sidebar, New presentation on the home page | Implemented and verified | Browser test |
| Start page: blank presentation (16:9, 4:3, portrait, A4, square, custom size), search, sort, favourites, rename, folder, duplicate, delete | Implemented and verified | Browser test |
| Editor workspace (loaded only when opened) | Implemented and verified | `/present/:id`, its own lazy chunk |
| Slide list: previews, new, duplicate, delete, hide, sections (add, rename, remove, collapse), multi-select (Ctrl and Shift click), drag to reorder, copy and paste slides | Implemented; new, delete, undo and reorder verified in a browser | e2e test "KaiPresent: …" |
| Slide editing: text, shapes, pictures (upload, drop, paste), groups, align, layers, the full KaiStudio properties panel | Implemented (reused); text, shapes, pictures and object deletion verified | e2e test |
| Speaker notes | Implemented and verified | e2e test (survive reload) |
| Autosave with save status, crash recovery, named and automatic versions | Implemented; autosave and reopen verified in a browser; recovery verified by unit test | |
| Slide previews drawn only when visible and cached per slide state | Implemented | Not yet measured on a 100-slide deck (milestone 7) |

### Not in milestone 1 (planned, not shown in the editor)
Slideshow and presenter mode, PPTX import and export, slide PDF and image export, tables and
charts on slides, layouts and masters, templates, Kai AI, proofreading in slides, transitions and
animations. Each is listed in the original plan's milestones 2–7.

## 4b. Milestone 2 — status

| Item | Status | Evidence |
|---|---|---|
| Bulleted, numbered and nested lists (Tab / Shift+Tab, Enter keeps the level), on screen, in SVG and in vector PDF text | Implemented and verified | `designLists.test.ts`, `kaistudioVectorText.test.ts`, browser test. KaiStudio designs get lists too |
| 13 slide layouts (title, title and content, section, two and three columns, comparison, picture and text, full picture, timeline, quotation, statistics, conclusion, blank) | Implemented and verified | `kaipresentLayouts.test.ts` checks every layout fits the slide |
| New slide from a layout menu; New slide follows the current layout | Implemented and verified | Browser test |
| Change layout with a preview first; typed text moves across and nothing typed is lost | Implemented and verified | Unit and browser tests |
| Picture placeholders: Add picture fills and crops to the frame | Implemented and verified | Browser test (survives reopening) |
| Six themes plus one made from the chosen brand; preview first; all slides or one slide | Implemented and verified | Unit test (user's own objects keep their colours), browser tests in Chromium and WebKit |
| Footer, slide numbers and brand logo on every slide, optionally not on title and section slides | Implemented and verified | Unit test (reordering, saving, copying), browser test |
| Text running off the slide is reported, never hidden; fixes offered: continue on a new slide, shrink to fit (only when chosen), select it | Implemented and verified | Unit and browser tests |
| Replace picture; picture description (alt text), written into SVG exports | Implemented; alt text in SVG verified by unit test | |
| Six original templates (renovation proposal, progress report, business pitch, training session, product launch, photo portfolio) | Implemented; renovation proposal verified end to end | Browser test |
| Pictures stored once per presentation | Implemented and verified | Unit test: ten slides with one photo store one copy |

Not yet: tables and charts on slides, diagrams, slide sorter view, saving a presentation as a
user template, brand masters saved per brand, light/dark logo variants beyond the automatic
choice, hyperlinks and highlights in slide text.

## 4c. Milestone 3 — status

| Item | Status | Evidence |
|---|---|---|
| Slideshow: full screen, keys, black/white screen, slide grid, hidden slides skipped, end screen, timed advance, transitions (fade, push, wipe, zoom; none when reduced motion is on) | Implemented and verified, **corrected in M5**: in M3 every transition except “none” actually played as a fade, and the test only checked that a transition was set. M5 draws each one properly (see §4e) | Browser test; offline run of the renovation template (all 7 slides, no network) |
| Presenter view: current and next slide, notes, timer, in a second window | Implemented and verified | Browser test |
| PDF export (vector text, embedded fonts), handout, outline, PNG/JPEG pictures | Implemented and verified | 7-page PDF inspected page by page; fonts embedded (`pdffonts`) |
| `.kaipresent` file: ZIP with the presentation and its pictures stored once; size, path and ratio checks; always opens as a new copy | Implemented and verified | Unit tests, browser test (save, reopen) |
| PowerPoint export (PptxGenJS 4.0.1, MIT): editable text, shapes, pictures with descriptions, notes, hidden slides, transitions, native tables and charts with their data | Implemented; checked in LibreOffice only | Unit tests; files converted by LibreOffice and viewed |
| PowerPoint import: text and bullets, theme colours and fonts, layout and master inheritance, shapes, pictures, groups, backgrounds, notes, hidden slides, transitions, tables and charts as editable blocks; warnings listed before opening; macros and embedded programs never run | Implemented and verified on two files | Fixtures: a file made from PowerPoint's own template (python-pptx) and one saved by LibreOffice |
| Tables: insert, type, paste rows from a spreadsheet, CSV/TSV/Excel import, add/remove rows and columns, column widths, alignment, header row, banded rows, colour, text size; select on the slide and delete, with undo | Implemented and verified | `dataBlock.test.ts`, browser test, acceptance test 2 |
| Charts: column, bar, line, area, pie, doughnut; title, legend, data labels, gridlines, series colours, number formats (plain, decimals, £, $, €, %); new charts hold labelled placeholder values only | Implemented and verified | Unit tests, browser test (Chromium), WebKit check |

Not yet (later milestones or follow-ups): merging and splitting table cells, per-row heights,
scatter, combination, waterfall, Gantt, timeline and KPI chart types, rotated tables and charts
(these export to PowerPoint as drawn shapes, not native tables or charts), animations inside a
slide. PowerPoint, Keynote and Google Slides have **not** been tested: only LibreOffice was
available. The PPTX export option says nothing about other applications for that reason.

## 4d. Milestone 4 — status (Kai AI and offline intelligence)

| Item | Status | Evidence |
|---|---|---|
| Plan from an idea, on this device: reads slide count, purpose and topics from a description, plans the slides, and puts [bracketed] placeholders where facts are needed. No prices, dates or results are made up | Implemented and verified | Unit tests (an 8-slide bathroom brief gives 8 planned slides with no figures outside brackets); browser test |
| Plan from a document: a KaiWriter document or a file (Word, PDF, Markdown, text and more), in 7 kinds (executive, detailed, teaching, proposal, visual, sales, client). Headings become slides, and tables become tables or charts. Pictures come along with their alt text, and the full text goes into the speaker notes with a source line. The document is only read | Implemented and verified | Unit tests; browser test with a Markdown file |
| Outline editor: change kind, title, points, table rows and notes; reorder, add and remove slides before any are made | Implemented and verified | Browser test (rename, remove a slide, make 7 slides) |
| “Make a presentation from this document…” in the document editor's File menu | Implemented | Type-checked; opens the planner with the document chosen. Not yet in a browser test |
| Layout engine: picks a layout from the content (picture, figures, comparison, timeline, table, chart, quote), fits text to its box and removes empty boxes | Implemented and verified | Unit tests; slides inspected in screenshots |
| Slide review (Check tab): placeholders, cut-off text, text off the slide, overlaps, contrast (WCAG), too much text, small text, empty picture frames, missing fonts, unchecked AI figures; go to the item, ignore | Implemented and verified | Unit tests; browser test |
| Proofreading on slides and speaker notes (selected boxes, slide, notes, whole presentation), UK English by default, US optional, apply, dismiss, add to dictionary. Each fix is undoable and keeps the text styling | Implemented and verified | Browser test: “Allways” corrected, then undone |
| Thesaurus: look up a word and use a synonym in the selected text box | Implemented | Type-checked; reuses the tested KaiLexicon thesaurus. Not yet in a browser test |
| Offline assistant (Assist tab): speaker notes from the slide, layout suggestion, split a crowded slide, summary slide; each previewed before Apply | Implemented and verified | Unit tests; browser test (notes previewed, applied, undone) |
| Kai AI first-party service | **Not available**, and the app says so | No such service exists yet; the tested neural model was not shipped (see the KaiProofread neural evaluation) |
| Optional AI with the person's own key (Anthropic or OpenAI): plan a presentation; improve, rewrite, shorten, expand, simplify, change tone, write notes, translate, correct, or offer an alternative for a slide. It shows exactly what will be sent, asks consent, previews before and after, and Accept/Reject is undoable. Replies are checked (plain text only, only the boxes that were sent). Figures the AI added are flagged, and the review lists them until checked | Implemented; tested with a stand-in AI service only | Unit tests with a fake client. **No real AI request was made**: no key was used in testing |
| Usage controls: daily request limit (default 20, 0 turns AI off), at least 8 s between requests, the same request within 30 minutes reuses the answer, a history of the last 50, and token figures clearly marked as estimates. No AI request comes from typing, moving or resizing, and nothing falls back to another service automatically | Implemented and verified | Unit tests |
| Theme colours: muted text in 5 built-in themes was below the 4.5 : 1 contrast guideline and has been darkened slightly (new presentations only; saved ones keep their colours) | Fixed | Unit test checks every theme |

## 4e. Milestone 5 — status (in progress)

| Item | Status | Evidence |
|---|---|---|
| Transitions drawn properly: fade, dissolve, push, slide in (cover), wipe, zoom and rise; the previous slide stays on screen while the next one comes in; none with reduced motion | Implemented and verified | Browser test catches the push half-way (both slides on screen); screenshot checked |
| Transitions in PowerPoint files: dissolve and cover written as PowerPoint's own; “rise” has no PowerPoint equivalent, so it is written as a fade and the export report says so. Imported files map PowerPoint's dissolve, cover, split, strips, wheel and others to the nearest KaiPresent transition | Implemented and verified | Unit tests read the slide XML |
| Object animations (Animate tab): entrance (appear, fade, fly in, zoom, rise), emphasis (pulse, spin, grow), motion (move along a line), exit (disappear, fade out, fly out); start on click, with or after the previous; duration, delay, direction; reorder and remove; preview | Implemented and verified | Unit tests; browser test (add, preview, reopen, play) |
| Slideshow plays animations click by click; Back undoes the last click; going back to a slide shows it finished; timed advance waits for the last animation; the counter shows the clicks left. Each animated object is drawn on its own layer, in the slide's drawing order | Implemented and verified | Browser test checks which layers are shown after each click; screenshots checked |
| Reduced motion: movement becomes a short fade and emphasis effects do not play | Implemented and verified | Unit test |
| Animations are kept with their objects when slides are copied, and dropped when their object is deleted | Implemented and verified | Unit tests |
| Animations in PowerPoint files | **Not included yet**: the export report lists each slide that loses its animations, and the objects simply appear with the slide | Unit test checks the report |
| KaiPresent in the KaiWriter side panel, near the top, labelled KaiPresent; the side panel can be placed left, right, top or bottom and remembers the choice on this device | Implemented and verified | Browser test; screenshots in all four positions |
| Diagrams (Insert tab): process, steps (flowchart), cycle, hierarchy (org chart), timeline / roadmap, pyramid, Venn and comparison. They stay editable: the items are typed one per line (Tab nests a hierarchy item, a dash adds detail), the layout can be switched, and resizing redraws them. Drawn by fixed local layouts from the items, with no picture service; new diagrams hold plain placeholders (“Step 1”), never made-up facts | Implemented and verified | Unit tests (every layout stays inside its box, same items give the same drawing, hierarchy placement, saving); browser test (insert into the empty body box, type, switch layout, reopen); screenshots of all eight checked |
| Diagrams in PowerPoint files: separate shapes, lines and text that can still be edited there, not a picture. They are not turned into PowerPoint SmartArt | Implemented and verified | Unit test reads the slide XML (text present, no pictures) |
| Presenter view: built in M3 (current and next slide, notes and timer, in a second window; see §4c) | Already done | M3 browser test |
| Theme editor: “Customise colours and fonts” changes the background, title, text, accent and quiet colours and the title and text fonts (the six fonts that come with KaiWriter, so exports use the real font). Shows a preview of the slide first, then applies to all slides or this slide; Undo reverses it. Colours that are hard to read on the background are called out in plain words before anything changes | Implemented and verified | Unit test (built-in themes pass, a pale text colour is flagged); browser test (warning, preview, apply, reopen); screenshot checked |
| Master items (footer, slide number, logo): a slide can now leave them off on purpose (“Leave them off this slide”); numbers still count every slide | Implemented and verified | Unit test; browser test |
| Accessibility in the Check tab: pictures with no description (with “Mark as decoration”, and a new “Decoration only” tick box on pictures), slides with no title, slides with the same title, a title read after other text (with “Put the title first”, which keeps the look and refuses when it would change it), tables with no header row (with “Turn on the header row”), and diagram placeholders. These add to the existing contrast, small text and too-much-text checks. No score is given: each finding says what to change | Implemented and verified | Unit tests; browser test (picture flagged, marked as decoration, reopened); the renovation template raises no false alarms |
| Animations in PowerPoint files, and turning diagrams into PowerPoint SmartArt | Not done; the export report says what is left out | |

## 4f. Milestone 6 — status (KaiHub integration)

The apps share files in small versioned formats rather than calling each other, so each app can change on its own. Each format is a dependency-free package in `packages/` with its own contract tests; KaiInvoice and KaiNotes keep a copy of the package they write. Nothing is sent between apps automatically: the person saves a file in one app and opens it in the other.

| Item | Status | Evidence |
|---|---|---|
| **KaiQuote** (`kaihub-quote` v1, `.kaiquote.json`, `packages/kaiquote-kit`): a quotation, estimate or invoice with every amount in whole pence. Opening refuses amounts that are not exact pence, other formats and newer versions; when lines do not add up to the subtotal, or subtotal + VAT − CIS is not the total, it warns and changes nothing | Implemented and verified | Contract tests |
| **KaiNotes Share** (`kaihub-notes` v1, `.kainotes.json`, `packages/kainotes-kit`): notes as Markdown-style text read into headings, paragraphs, lists (with tasks), tables and quotations | Implemented and verified | Contract tests |
| Plan a presentation ▸ **From KaiHub apps**: a KaiInvoice quotation becomes client slides (about the work, what is included, price breakdown split 12 lines per slide, total with VAT, CIS and deposit, next steps). The figures are copied exactly as written in the file and never worked out again | Implemented and verified | Unit tests; browser test |
| A **Quotation figure** check in the Check tab: if an approved amount from the quotation is no longer on its slide, it says so and asks for it to be put back or changed in KaiInvoice | Implemented and verified | Unit test changes £240.04 and sees the warning |
| KaiNotes notes (a file or pasted text) become a meeting, research or general presentation. Meeting notes gather “Action:” lines and open tasks into an Actions table (who and when only when the note says so, otherwise left as [Who]/[When]) and “Decision:” lines into a Decisions slide | Implemented and verified | Unit tests |
| **Brand** (Slide settings): one step applies a brand profile's or a KaiBrand Kit file's colours, fonts, logo (colour or light version chosen for the background) and company footer to all slides or this slide. A footer someone already wrote is kept. “Add a contact slide” uses the company's phone, e-mail, website and address and is not offered when there are none | Implemented and verified | Unit tests; browser test |
| **Company templates**: “Save as a company template” keeps a copy under “Your templates” on the KaiPresent home page; “Use” makes a new presentation from it and leaves the template unchanged | Implemented and verified | Unit test; browser test |
| **From KaiStudio** (Insert tab): a KaiStudio design's artboard is copied onto the slide as one group of shapes that can still be edited, scaled to fit. The KaiStudio design is not changed | Implemented and verified | Unit test |
| **Shared Kai AI services**: KaiPresent's assistant uses KaiWriter's own AI connection (`lib/brand/aiStructured`), so it uses the same AI provider and key the person set in KaiWriter, the same consent prompt before any text is sent, and the same usage limits and cache (`aiUsage`). No AI is needed for anything in this milestone | Confirmed in code | M4 tests |
| KaiInvoice “Send to KaiPresent” (document page) and KaiNotes “Send to KaiPresent” (beside Share) | Written in those apps' own repositories, each with its own review PR and tests | Their PRs |

## 4g. Story Studio, stage 1 — status (storytelling foundation)

Story Studio is part of KaiPresent: the first tab of “Plan a presentation”, and the **Storyboard** button in the editor. It runs entirely on this device; no AI is used. Code: `lib/present/story.ts` (audiences, blueprints, storyboard, story check, outline) and `lib/present/storySync.ts` (linking the storyboard and the slides).

| Item | Status | Evidence |
|---|---|---|
| Audience and aim: kind of presentation, audience, what they know, minutes, subject, key message, what they should do afterwards, objective, expectations, tone and the person's own evidence | Implemented and verified | Browser test |
| Nine audience profiles (customers, investors, employees, management, stakeholders, students, technical, partners, general). Each sets the most points per slide, about how long a slide takes, and speaker-note advice (explain terms for newcomers, skip the basics for experts) | Implemented and verified | Unit tests |
| Fifteen blueprints, each with its own storyline: general story (the eight-part narrative), customer pitch, client proposal, product demonstration, marketing campaign, project plan, construction project, progress update, investor pitch, team strategy, business report, financial review, research findings, educational presentation, training session | Implemented and verified | Unit tests: every one opens with a title and ends with a conclusion |
| Nothing invented: the person's key message goes on the opening and the closing, their call to action on the closing, their evidence on the sections that ask for it; everything else is a [bracketed] placeholder | Implemented and verified | Unit test checks that no number appears that the person did not give |
| Storyboard: cards that can be dragged into a new order (or moved with buttons), with title, key message, points, evidence, visual idea, speaker notes and reference material (never opened). Cards can be added, removed and started again from the storyline without touching the others | Implemented and verified | Unit tests; browser test |
| Story check, by fixed rules: no key message, no call to action, no real title, not ending on a conclusion, repeated titles, empty sections, too many points for the audience, claims without evidence, placeholder figures, dates or people, unexplained abbreviations for non-experts, too long or too short for the time, middle sections that do not mention the key message, placeholders left | Implemented and verified | Unit tests |
| Storyboard to slides: one slide per card through the existing layout engine; message, evidence and visual idea go into the speaker notes | Implemented and verified | Unit tests; browser test |
| Storyboard and slides stay linked: the storyboard is saved with the presentation. “Update the slides” redraws only slides nobody has changed by hand (each card keeps a fingerprint of its slide as made), adds slides for new cards, follows the storyboard's order, and leaves slides that are not on the storyboard where they were. It reports what it kept, and Ctrl+Z undoes it | Implemented and verified | Unit tests; browser test edits a slide by hand, updates, and sees it kept |
| An existing presentation can be planned from its own slides (“Plan from these slides”) without changing them | Implemented and verified | Unit test |
| AI help in Story Studio (rewriting a section for another audience, alternative outlines) | Not in stage 1; the existing Assist tab still offers AI with consent | |

## 4h. Template Library, stage 1 — status

Part of KaiPresent: **Start from a template** on the KaiPresent start page, and **Ready-made slides…** in the editor's ▾ New slide menu. It is all local; nothing is sent anywhere. Code: `lib/present/templateCatalogue.ts` (the templates), `lib/present/slideLibrary.ts` (single slides), `lib/present/templates.ts` (making them, search and suggestions), `lib/present/templatePrefs.ts` (favourites and recently used), `components/present/TemplateLibrary.tsx`, `components/present/SlideLibraryDialog.tsx`.

| Item | Status | Evidence |
|---|---|---|
| 55 original templates in six collections. Business (9): company introduction, business proposal, sales, business pitch, financial report, annual report, strategic plan, marketing proposal, product demonstration. Project planning (12): timeline, Gantt chart, roadmap, milestone tracker, resource plan, responsibility (RACI) matrix, risk register, status report, progress dashboard, action plan, sprint planning, implementation schedule. Construction and services (10): renovation proposal, kitchen and bathroom design, electrical project, property improvement, material specification, client quotation, before and after, handover, progress report, health and safety briefing. Creative (9): modern editorial, minimalist, photo portfolio, product launch, technology briefing, architectural, visual storytelling, infographic, creative business. Education (7): lesson, training session, research, workshop, course module, academic, knowledge sharing. Personal and community (8): charity fundraiser, community event, club AGM, wedding or celebration, travel recap, personal goals and budget, job interview, school information evening | Implemented and verified | Unit tests check every template: valid layouts and boxes, a title slide first, a known theme and audiences |
| Nothing presented as real: in the new templates, figures, dates and names are [bracketed]; no money amount appears outside brackets. The six older templates keep their sample text | Implemented and verified | Unit test |
| Gantt charts, risk registers, RACI matrices, budgets, quotations and similar use real editable tables in the presentation's colours | Implemented and verified | Unit tests |
| Finding templates: search in ordinary words, with other words for the same thing ("programme of work" finds the Gantt chart, "who does what" finds the RACI matrix), best matches first; filters by collection, audience, style, colours and length; favourites; recently used; a preview of every slide before use | Implemented and verified | Unit tests; browser test (favourite survives a reload, recently used appears after use) |
| Ready-made slides (19): title, agenda, executive summary, section, problem, solution, comparison, case study, testimonial, statistics, KPI dashboard, financial summary, table, timeline, milestones, roadmap, team, conclusion, call to action. Added after the current slide in the presentation's own theme, fonts, size and footer; Ctrl+Z undoes it | Implemented and verified | Unit test checks the theme colours and the slide order; browser test |
| Changing the theme now recolours tables that were still in the old theme's colours (hand-coloured tables keep theirs). Table text on a dark theme is dark, because table cells are light | Implemented and verified | Unit test. Fixes tables made from documents and outlines too |
| Saving your own templates (rename, duplicate, delete, use) | Already available as company templates (Brand ▸ Save as a company template) | Earlier milestone |
| Still to do: tags and collections for your own templates, template packs to export and import, protected company elements, team sharing (needs a decision on hosting and cost first) | Not started | |

## 5. Acceptance tests so far

| # | Test | Result |
|---|---|---|
| 1 | Blank presentation, text and pictures, save, close, reopen without loss | **Pass** (automated browser test) |
| 2 | Select an inserted table and delete it | **Pass** (browser check: click the table on the slide, Delete removes all of it, Undo brings it back) |
| 13 | User data isolation | **Pass** (unit test: a second workspace sees none of the first's presentations) |
| 6 | Import a representative PowerPoint file | **Partly pass**: two files (PowerPoint's own template via python-pptx, and a LibreOffice-saved file) import with warnings shown; no file saved by PowerPoint itself was available |
| 7 | Export an editable PowerPoint file and check it opens | **Partly pass**: opens and looks right in LibreOffice; PowerPoint, Keynote and Google Slides not available to test |
| 8 | Export a professional PDF and inspect every page | **Pass**: renovation template, 7 pages at 960 × 540 pt, every page viewed, fonts embedded |
| 9 | Presentation playback without an internet connection | **Pass**: browser set offline, all 7 slides played |
| 4 | Turn a KaiWriter document into a presentation | **Pass** for a Markdown file in the browser test, and for Word-structured content in unit tests; the File-menu route is not yet browser-tested |
| 5 | Plan a presentation from an idea, offline | **Pass** (browser test; no request to any AI service was made) |
| 12 | Proofread slides and speaker notes | **Pass** (browser test: a fix applied and undone) |
| 14 | Existing document, design and export workflows still work | **Pass**: all unit tests (1,611) and all KaiPresent browser tests pass |
| 10 | Brand profile applied to a presentation (colours, fonts, logo) | **Partly pass**: brand theme and logo are built and unit tested, not yet in a browser test with a real brand profile |
| 3, 11, 15 | | Not started (later milestones) |
| AI with a real key | | **Not tested**: needs your own key; only a stand-in service was used |

## 6. Decisions waiting for approval
- The name KaiPresent and the `.kaipresent` extension.
- The packaged file format (ZIP with shared assets), before it is built.
- PptxGenJS 4.0.1 (MIT licence) is now used as the PPTX writer. It loads only when someone
  exports (a separate 272 KB file), so the editor does not get bigger.

## Refresh Studio (Story Studio stage 3)

The **Refresh** button in the presentation's top bar opens Refresh Studio, for improving an existing presentation without starting again. Code: `src/lib/present/refresh.ts` (logic, no UI) and `src/components/present/RefreshStudio.tsx`.

- **Slides tab: analysis by slide.** It combines the existing presentation checks with refresh checks: years from the last ten years and time words ("this year", "latest"); a title no bigger than its body text; generic titles ("Slide 5"); a title with nothing under it; backgrounds and text colours outside the theme; layouts that don't suit the content; the same point (4+ words) on several slides; ordinary slide titles in more than two sizes; no title slide at the start; no summary or next step at the end; and overlaps, placeholders and accessibility problems from the existing checks. It only reports.
- **Slide plan and locking.** Each slide can get a plan: keep, improve, redesign, update, rewrite, remove, replace, or move to a section. Each slide can also be locked. Plan and lock are saved in `SlideMeta` (`plan`, `moveTo`, `locked`; older files open unchanged). Locked slides show a "Locked" badge in the slide list, and no refresh change touches them. "Carry out the plan" does only what needs no new words: remove hides the slide (it is not deleted), move puts it at the end of the chosen section, and redesign re-applies a suitable layout. Improve, update, rewrite and replace are listed for the person to do, with the Assist tab.
- **Transform tab.** Twelve original design directions (modern corporate, minimalist, premium editorial, technology, architectural, photography-led, data-driven, luxury business, educational, infographic, bold typography and professional monochrome), plus the user's Brand Studio brands. Each changes colours and fonts only, using bundled fonts, and every one passes the theme contrast checks. Also: improve layouts; turn short lists (3–6 points) into a diagram of the same words; and turn slides where every line is "label: number" into a chart of exactly those figures. Mixed units are not charted, and nothing is estimated.
- **Preview, then apply.** Every transformation shows the changed slides before and after, and changes nothing until "Apply this change". Applying first keeps a version named "Before refresh: …", then makes one undoable change.
- **Versions tab.** Lists the presentation's versions: refresh, "Save version" and automatic. Restore keeps the current slides as a version first.
- Everything runs on the device. Shortening, expanding, changing the tone or adapting to a new audience needs new words. For those, use the Assist tab (optional AI, which asks first) or the Storyboard.

## Audience adaptation (Story Studio stage 4)

Refresh Studio's **Audience** tab (`src/lib/present/adapt.ts`) adapts the slides you already have for a chosen audience and length. It uses the audience profiles from Story Studio.

- **Storytelling check.** Runs the storyboard check on the presentation's own slides: the opening and close, duplicate titles, points per slide for this audience, terms to explain, placeholders, and whether the middle slides support the key message. It also checks the time: shown slides × the audience's seconds per slide, against the minutes you have. For managers and investors it says when the recommendation or decision sits far from the start.
- **Put the decision first:** moves the recommendation, decision or summary slide to just after the title.
- **Split slides with too many points:** splits only slides with more points than this audience follows comfortably. The extra points go to a "(continued)" slide; nothing is cut.
- **Speaker notes:** writes notes from each slide's own text, with the audience's advice and timing, only on slides that have none. Notes you wrote are never replaced.
- All three use Refresh Studio's preview, version and undo, and skip locked slides.
- **Optional AI:** "Adapt for an audience" on the Assist tab rewrites one slide for an audience, keeping every fact, figure, date and name. Like the other Assist actions, it shows what will be sent, asks first, and flags any new figure for checking.

## Rehearsal (Story Studio module 14)

**Rehearse** in the top bar (`src/lib/present/rehearse.ts`, `RehearseDialog.tsx`) runs on this device; nothing listens to a microphone.

- **Practice run.** Plays in presenter view with your notes and a "this slide" timer, records the seconds on each slide, and turns automatic advance off. The last run is kept with the presentation (`rehearsal`) and checked when the file opens.
- **Report.** Each slide's time against an estimate, section totals, and the total against the minutes you have. It flags slides passed in under 3 seconds and slides that took much longer than the rest.
- **Estimate.** Notes written out as a script (40 words or more) at 130 words a minute; otherwise the audience's usual time per slide.
- **Practise a different length.** 5, 10, 15 or 20 minutes, shared across the slides by the run (or the estimate, for slides passed quickly).
- **Automatic advance.** The run's times or the plan can be used as each slide's automatic advance; Ctrl+Z undoes it.
- **Questions to prepare for.** Fixed rules on what the slides contain (figures, dates, costs, risks, decisions, changes) plus what the chosen audience usually wants. They are labelled as suggestions, not audience feedback, and no facts are added.

## Review comments (Story Studio stage 5, the part that needs no server)

The **Comments** tab (`src/lib/present/comments.ts`, `CommentsPanel.tsx`) holds review comments on a slide, or on the object selected on it, with replies, resolve and reopen, and delete (undoable).

- **Storage.** Comments are saved in the presentation (`comments`), so they stay on this device and go with an exported .kaipresent file. A reviewer opens the file, comments, and sends it back.
- **New ids.** Opening a .kaipresent file gives slides and objects new ids. Comments, the last rehearsal and storyboard links follow them to the new ids.
- **Counts.** The slide list shows a count of open comments on each slide, and the tab shows the total.
- **Deleted slides and objects.** A comment on a deleted object stays on its slide, marked as such. Comments on a deleted slide go with it, and undo brings them back.
- **Plain text only.** Comment text is never acted on, never sent anywhere, and links in it are not opened. Opening a file keeps only well-formed comments (at most 500, with 50 replies each and 2,000 characters each) and removes control characters.
- **Not in exports.** Comments do not appear in the slideshow or in PowerPoint, PDF or picture exports.
- **Not built yet:** live shared editing, sharing with permissions, and AI-assisted resolution of comments. These need a server and hosting costs, so they wait for the owner's decision.
