# KaiWriter 1.0 — Phase 6: PDF Studio and file safety

Phase 6 asked for the existing PDF tools to be checked and refined, without adding duplicate tools, and for file safety to be strengthened. This report gives the actual result for each item on the brief's list.

## What was added

Four tools were missing and have been added. All of them run on the device; nothing is uploaded.

| Tool | Where | What it does |
|---|---|---|
| Highlight and Add note | Reader toolbar, for PDFs | Select text, then choose Highlight (in yellow, green, blue or pink), or click the page to place a note. **Save with notes** makes a new copy that holds standard PDF annotations (Highlight and Text). Acrobat, Preview and web browsers show these annotations, and people can move or delete them there. KaiWriter asks before closing the reader if there are unsaved marks. |
| Make searchable | Organise pages… | Recognises the text on scanned pages (up to 50 at a time) and lays invisible text over each page image. The page still looks the same, but its text can now be searched, selected and copied. Pages that already had text are left exactly as they were. |
| Save pictures | Organise pages… | Saves every picture in the PDF, at full size, as PNG files inside one zip. Tiny pictures such as icons and rules are skipped. A single zip holds at most 500 pictures. |
| Make smaller | Organise pages… | Saves large photos at a slightly lower quality, with the long side at most 2,800 px (about 240 dpi on A4). Text, drawings, line art and pictures with transparency are not changed. The new copy is saved only if it is really smaller. |

Every tool works on the PDF as it is currently organised in Organise pages, so pages can be rotated, reordered or removed first. Each tool reports what actually happened: how many pages it recognised, how many pictures it found, and the size before and after. The longer tools can be cancelled.

## File safety (6.1)

Two places opened files without the shared safety check. Both now use it.

- **Organise pages → Add pages from a PDF**: a file is added only if its contents really are a PDF. A program renamed `.pdf`, or a damaged file, is refused with the reason, and the page list is not changed.
- **KaiPresent → Open a file…**: PowerPoint and `.kaipresent` files go through the same checks as documents. These cover disguised programs, damaged archives, zip bombs and macros. A blocked file creates no presentation. Cautions, such as links to outside files, are listed with the import notes.

The shared checks in `fileSafety.ts` were already in place and cover:

- misleading extensions
- empty or damaged files
- files over 100 MB
- archive expansion limits (300 MB, 20,000 entries, a 200:1 ratio)
- Office macros and links to outside files
- JavaScript and launch actions in PDFs
- scripts in HTML and SVG
- programs

Macros, scripts and other active content are never run. These checks lower the risk; they cannot guarantee that every file is safe.

## Results for each item on the brief

| Item | Result | How it was checked |
|---|---|---|
| PDF viewing | Works (already in place) | Existing reader tests: pages, zoom, rotation, page thumbnails, bookmarks, password-protected PDFs |
| Editing supported content | Works (already in place) | Edit / OCR and Convert… to Word are covered by the existing tests. Editing the text inside a PDF itself is not offered: KaiWriter converts the PDF to a document instead. |
| Annotation | **Added, works** | e2e: a note with "Zoë" in it, saved as a Text annotation, read back with a separate PDF reader (pdf.js in Node) |
| Highlights | **Added, works** | e2e: text selected with the mouse and highlighted, saved as a Highlight annotation over the right line. The saved copy was reopened and the highlight was drawn from the file itself. The original file is unchanged. |
| Page rotation | Works (already in place) | Existing Organise pages tests |
| Rearranging pages | Works (already in place) | Existing tests: buttons and drag |
| Splitting | Works (already in place) | Existing test for "Save selected pages" |
| Merging | Works (already in place) | Existing test for "Add pages from a PDF" |
| Compression | **Added, works** | e2e: a PDF with a 1600×1200 photo came out smaller, with 2 pages and the message "1 photo was saved at a slightly lower quality" |
| Image extraction | **Added, works** | e2e: a zip of 2 PNGs (the photo and the scan), with the photo at its full width of 1,600 px |
| OCR | Works (already in place) | Existing test: Edit / OCR to text |
| Searchable PDF generation | **Added, works** | e2e: on a scanned letter, "Patel", "Rowan Cottage" and "4,850" were found in the saved PDF's text by a separate PDF reader. The page that already had text was left unchanged. |
| Document conversion | Works (already in place) | Existing Convert… tests (24 PDF, reader, conversion and KaiPresent browser tests passed on this branch) |
| Print and export | Works (already in place) | Existing Print… and "Save this page" tests |
| Test corpus | Scans, embedded photos, a disguised program, a damaged PowerPoint | Built inside the tests (see `e2e/real-world.e2e.mjs`, the "PDF Studio", "PDF highlights and notes" and "KaiPresent file safety" tests) |

## Not done, or not verified

- **Unusual fonts**: no test PDF with embedded Type 3 or CID fonts was added in this phase. The existing PDF export corpus covers KaiWriter's own fonts only.
- **Text recognition can make mistakes.** The app says so after making a PDF searchable. The test passed on a clean, typed letter; handwriting and poor scans will be less accurate.
- **Other apps**: the saved highlights and notes were checked with pdf.js, which is what KaiWriter and Firefox use. They were not opened in Adobe Acrobat or Apple Preview, because that needs a Mac or PC. They use the standard annotation types that those apps read.
- **Grey photos** become colour JPEGs that look the same when made smaller, because browsers save only colour JPEGs.
- **Very large PDFs**: Make searchable stops at 50 scanned pages at a time, and Save pictures stops at 500 pictures, and each says so. Speed on a phone has not been measured.

## Tests

- Unit: `src/lib/__tests__/pdfAnnotate.test.ts` (3 tests). Full suite: 225 files, 1,766 tests passed.
- Browser (e2e), 3 new tests: "PDF Studio…", "PDF highlights and notes…" and "KaiPresent file safety…". All 24 PDF, reader, conversion and KaiPresent browser tests passed.
