# KaiPresent — production hardening results (Milestone 7)

Every result below was produced by a test that is in this repository and runs with the normal
suites (`npm test` and `npm run test:e2e`). Where a check needs a tool that may not be installed
(python-pptx, LibreOffice), the test is skipped and prints why; it is never replaced by a mock.

Environment: Linux, 4 CPU cores, Node 22, Chromium (Playwright), LibreOffice 24.2, python-pptx 1.0.2.
These are **not** Apple Silicon measurements; the Mac figures still need to be taken on the Mac.

## Interoperability (`kaipresentInterop.test.ts`)

| Check | Result |
| --- | --- |
| Every one of the 56 templates exported to .pptx and read by python-pptx (an independent reader): slide count, slide shape, each slide's title, speaker notes | Pass, 56/56 |
| 7 templates (a spread of layouts, tables, charts, diagrams) opened by LibreOffice Impress and rendered to PDF, one page per slide | Pass, 7/7 |
| The same 7 re-saved as .pptx by LibreOffice, then opened by KaiPresent: same slides, titles still there | Pass, 7/7 |
| A .pptx written by python-pptx with PowerPoint's own built-in layouts (title, two-level bullets, a table with £ figures, a picture, notes, a hidden slide) opened by KaiPresent | Pass: every figure exact, picture kept, notes and hidden slide kept |

Not tested here: Microsoft PowerPoint itself, Keynote and Google Slides. KaiPresent does not claim
compatibility with them beyond what the earlier PowerPoint-made fixture files show.

## Data integrity (`kaipresentIntegrity.test.ts`)

- Checking a presentation twice changes nothing the second time, for all 56 templates.
- 3,000 randomly damaged files (values replaced with junk, keys deleted, nested damage): opening never crashes, what opens is stable, no prototype pollution.
- Saving to .kaipresent and opening keeps every slide, object, note, comment, theme, master and section (ids are new by design). Group sizes can differ in the 14th decimal place.

Bugs found and fixed:
1. **A gap in the slide list crashed opening** (a damaged file whose slide list had a hole). Fixed in `normalizeDesign`.
2. **Templates kept a layout role for a box they had removed.** Harmless (opening dropped it), now cleaned where it is made.

## Security of opening files (`kaipresentSecurity.test.ts`)

Refused or made harmless, each with a test:
- pictures that would load from the internet (`https:`, `http:`, `//`), `javascript:`, `file:`, `blob:` and HTML data URLs;
- script, event handlers and outside links inside SVG pictures;
- links that are not http, https or mailto;
- unsafe paths inside the ZIP (`../`), files that unpack to far more than their size ("zip bombs"), files that are not KaiPresent files, damaged JSON. Each gives a plain message.
- An ordinary picture is kept (so the checks are not simply dropping everything).

Comments are shown as plain text, never as HTML (tested in the comments e2e).

## Performance (`kaipresentPerformance.test.ts`), 500 slides (the maximum) with 200 comments

| Step | Time |
| --- | --- |
| Check (open from storage) | 28 ms |
| Save as .kaipresent | 77 ms (185 KB) |
| Open a .kaipresent | 60 ms |
| Review checks | 12 ms |
| Refresh Studio analysis | 25 ms |
| PowerPoint export | 1.2 s (4.8 MB) |

The test fails only on a large slowdown (limits are 5–60 s).

## Offline (`KaiPresent offline` e2e)

With the offline copy installed and the network cut, KaiWriter reopens, and a presentation is made from
the storyboard, commented on, rehearsed, played and saved as .kaipresent, PowerPoint and PDF, with no
failed requests and no errors.

Bug found and fixed: **PDF export failed offline** because the offline copy left out every font.
The service worker now keeps the fonts export needs (Liberation Sans, Inter 400/700 in Latin,
Latin Extended, Cyrillic and Greek, 476 KB) and keeps any other font the first time it is used.

## Accessibility (`KaiPresent accessibility` e2e, axe-core 4.14)

No serious or critical problems on the home screen, storyboard, editor, comments, rehearsal,
Refresh Studio and slideshow.

Bug found and fixed: the "Add a heading / Add body text / Add a label" buttons had a different
spoken name from their visible words, which breaks voice control.

Not covered by an automatic scan: a full screen-reader walk-through (VoiceOver) and keyboard-only
use of every dialog; these need a person on a Mac.

## Regression

Full suites on this branch: 1,716 unit tests and 39 browser tests pass; type check and lint clean.

## Still to do before calling KaiPresent production-ready

- Timings and memory on an 8 GB Apple Silicon Mac (and in the Tauri app).
- Opening exported files in Microsoft PowerPoint, Keynote and Google Slides, by a person.
- A VoiceOver walk-through.
