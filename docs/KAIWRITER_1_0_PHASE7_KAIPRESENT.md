# KaiWriter 1.0 — Phase 7: KaiPresent

Phase 7 asked for KaiPresent to be checked and completed before it is promoted as a flagship feature. Most of KaiPresent was built in earlier milestones (M1–M7, Story Studio, Template Library and Refresh Studio). This phase checked each item on the brief, filled the gaps it found, and ran the PowerPoint compatibility gate against a second, independent program.

## Release gate: PowerPoint compatibility

**Status: verified in LibreOffice Impress 24.2. UNVERIFIED in Microsoft PowerPoint and Apple Keynote.**

PowerPoint and Keynote are not available in this environment, because they need a Mac or a PC. As the brief requires, the gate stays marked as unverified for them. Making a `.pptx` file is not counted as proof that PowerPoint will display it correctly.

### What was tested

The test set was every one of the 55 templates, plus three extra decks: one of 120 slides, one with a column chart, a pie chart, a photo and shapes, and one using every transition. Every slide had speaker notes containing "£1,250" and "Zoë". That makes 431 slides in all.

| Check | Result |
|---|---|
| Slide count and slide size (16:9, 960 × 540 pt) | All 56 decks match in LibreOffice |
| Text wrapping | No line broke differently on any slide checked by eye. The worst slides were compared side by side. |
| Visual match (share of pixels that differ, KaiPresent's own PDF against LibreOffice's rendering) | Before this phase: median 2.8%, worst slide 6.2%, 189 slides over 3%. **After: median 1.9%, worst 4.1%, 26 slides over 3%.** What remains is font smoothing and a 2–3 pt downward shift of the first line in each text box. |
| Line spacing | **Bug found and fixed.** Lines in multi-line text came out about 20% too far apart (see below). |
| Charts | Charts stay native, editable PowerPoint charts with the same data and colours. **Fixed:** the title, axis labels, legend and value labels were much smaller than in KaiPresent. They now use KaiPresent's sizes and colour, and the title is bold. LibreOffice chooses its own axis steps (for example 2,000 instead of 5,000). |
| Tables | Native tables, which stay editable. Their text matched. |
| Pictures and shapes | Same position and size. The photo, ellipse and rectangle matched to within font smoothing. |
| Speaker notes | Kept in all 56 decks after LibreOffice re-saved them, including "£" and "Zoë". |
| Editable content | KaiPresent reopened LibreOffice's re-saved copy of every deck with the same slides, titles, body text and notes. |
| Transitions | LibreOffice kept Fade, Dissolve, Push, Cover, Wipe, the Rise→Fade fallback, and an automatic 5-second advance. **Zoom is dropped by LibreOffice when it saves**: it does not support PowerPoint's Zoom transition. PowerPoint does support Zoom, but that is unverified here. |
| Large presentations | 120 slides exported in 0.3 seconds (1.8 MB). LibreOffice opened and rendered all 120 in 1.5 seconds. |
| Saving and reopening | Covered by the re-save and reopen check above, and by the existing browser tests. |
| Font substitution | The export report already names fonts that may be missing on the other computer, such as Inter. Where Inter is not installed, PowerPoint shows a similar font, so line breaks can change. Unverified on Windows or Mac. |

### The line-spacing bug

KaiPresent stores line spacing as a multiple of the font size (1.35 means 1.35 × the size). The export wrote that same number as a PowerPoint "multiple". PowerPoint and LibreOffice read a multiple differently: as a multiple of the font's own natural line height, which is about 1.2 × its size. So every multi-line text box came out about 20% looser than in KaiPresent, and long text could spill past its box.

The export now writes an exact spacing in points (line height × font size), which every app reads the same way. KaiPresent's own PowerPoint import reads exact spacing back into the same line height.

A new test proves the fix. It measures where LibreOffice actually draws each line of a five-line text box. With the old export, the lines were 43.2 pt apart instead of 36 pt, and the test fails. With the fix, they are within 1.5 pt, and the test passes.

## 7.1 Presentation editing

| Item | Result | How it was checked |
|---|---|---|
| Blank presentations; template-based presentations | Works | Existing browser tests (blank deck; template library) |
| Slide management, duplication, reordering | Works | Existing tests (delete, undo, drag to reorder). New test: duplicate, undo, redo. |
| Text, images, shapes, tables, charts | Works | Existing tests |
| Themes, backgrounds, layouts | Works | Existing tests (layout change, theme editor) |
| Alignment and **distribution** | **Distribute was missing; added** | KaiPresent had Align but no Distribute (KaiStudio had both). New browser test: three unevenly spaced shapes end up with equal gaps (within 1.5 px), and the outer two stay where they were. Align top then lines up their tops. |
| Grouping | Works | New test: the group of three is kept through slide duplication and reopening |
| Speaker notes; presentation mode | Works | Existing tests (presenter view and notes, slideshow keys) |
| Accessibility | Works | Existing axe-core test: no serious or critical problems on any KaiPresent screen |
| Undo and redo; saving and reopening | Works | New and existing tests |

## 7.2 Storytelling and 7.3 Refresh

These were built and tested in earlier stages, and their tests still pass. Story Studio covers the audience, the objective, the blueprints (pitch, sales, project plan, progress report, proposal, education and training), a storyboard to review and edit before any slide is made, and checks for a beginning, middle and end. Refresh Studio covers locking and keeping slides, previewing before applying, restoring a version, and new visual directions. Speaker notes are never replaced. Figures and facts are not changed without the user's approval: the KaiInvoice quotation test checks that the exact figures carry through. Everything runs on the device unless the user turns on an AI service and agrees to it.

## How to repeat the gate

The scripts are in `scripts/interop/`:

- `kaipresent_corpus.mjs` builds the decks as `.pptx` and as KaiPresent PDFs.
- `compare_renders.py` compares those PDFs with LibreOffice's renderings.
- `kaipresent_reimport.mjs` checks the re-saved copies.

The commands are at the top of each file. To verify PowerPoint and Keynote, open the `.pptx` files from `kaipresent_corpus.mjs` on a Mac or PC and compare them with the KaiPresent PDFs.

## Tests

- New unit test in `kaipresentInterop.test.ts`: line spacing in LibreOffice. It runs only where LibreOffice and pdftotext are installed, and otherwise is skipped and says so.
- New browser test: "KaiPresent arranging…".
- Full unit suite: 224 files, 1,764 tests passed. All 21 KaiPresent browser tests passed.

## Not done or not verified

- Microsoft PowerPoint and Apple Keynote, which need a Mac or PC.
- Fonts on other computers: the effect of Inter not being installed in PowerPoint on Windows.
- The 2–3 pt shift of the first line of text in LibreOffice. It was not corrected, because how PowerPoint places exact spacing could not be checked, and a correction aimed at LibreOffice might make PowerPoint worse.
