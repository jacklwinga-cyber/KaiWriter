# KaiWriter reliability (Phase 13), 29 December 2026

New feature work was paused for this phase. It fixed two defects the brief names, and it checked KaiWriter's files in a second office program. It is honest about which programs could not be tested here.

## Defects fixed

### Company name printed twice

- **What happened.** When branding came from a Brand Studio profile, the logo used is the profile's wide logo. That logo already spells out the company name, and KaiWriter then printed the name again beside it. This happened in three places: the editor, the PDF and the Word header.
- **Now.**
  - A wide profile logo is marked as "the logo already shows the company name", and the name is printed once. This affects the editor, the PDF and Word.
  - The name stays as the logo's description, so screen readers still announce it.
  - The Document branding dialog has a tick box for this. It is ticked automatically for a profile's wide logo and cleared when a new logo is uploaded, so the owner can always choose.
  - A symbol-only logo, or no logo at all, still gets the name beside it.
- **Tests.**
  - `documentBranding.test.ts` checks the Word header XML and the PDF header.
  - The existing "Brand Studio to a letter" browser test now checks that the name is not repeated in the editor or in Word.

### WebP, SVG and GIF logos in Word headers

- **What happened.** The Word header told Word that every logo was a JPEG unless it was a PNG. A WebP, SVG or GIF logo was written with the wrong type, which Word shows as a broken picture.
- **Now.**
  - The type comes from the logo itself.
  - WebP and SVG logos are redrawn as PNG in the browser before export.
  - GIF goes in as GIF.
  - A logo that still cannot be shown is left out rather than written broken, and then the name is printed in its place.
  - Pictures in the body of a document already converted WebP correctly.
- **Tests.**
  - A new browser test makes a real WebP in Chromium, uses it as the logo, exports Word and checks that the picture inside is a real PNG.
  - Unit tests check GIF, WebP and SVG.

### Word changes panel hidden behind a notice (found by this phase's full test run)

- **What happened.** After opening a Word file that has tracked changes, the "Opened a copy of this file" notice could cover the Review ▸ Word changes panel, so Accept all and Reject all could not be clicked. Phase 9's Fix All buttons made the ribbon a row taller, and that brought the two into the same place.
- **Now.** The panel opens above everything on the page.
- **Where.** The fix is on Phase 9's own pull request (#145), so that pull request is correct on its own.
- **Test.** The existing review browser test, which failed before the fix, passes again.

## Opened by another program (13.2)

| Program | Result | How |
|---|---|---|
| **LibreOffice Writer 24.2** | **Opens KaiWriter's Word file correctly.** A quote with a heading, a table with £ amounts, three photos, a UK date and a branded header was printed to PDF by LibreOffice. All the text, the table and the 4 pictures (3 photos and the logo) are there, and the company name appears once. | `src/lib/__tests__/docxLibreOffice.test.ts` (runs when LibreOffice is installed) |
| **LibreOffice Impress 24.2** | **Opens KaiPresent's PowerPoint files:** one page per slide, the same line spacing, and KaiPresent re-opens LibreOffice's saved copy with the same slides and titles. python-pptx also reads every template's export. | `kaipresentInterop.test.ts`, 5 of 5 passed today |
| Microsoft Word, PowerPoint | **Not tested** | needs a Windows or Mac machine with Office |
| Apple Pages, Keynote, Preview, Mail | **Not tested** | needs the owner's Mac or iPhone |
| Adobe Acrobat | **Not tested** | not available here |

The Word and PowerPoint files are written to the published file formats, and a second program opens them correctly. That is not the same as being checked in Word, PowerPoint, Pages or Keynote, and this document does not claim it.

**Emailing a document with photos from Apple Mail** (the owner's earlier difficulty) has to be tried on the owner's Mac and iPhone. Inside KaiWriter, Send & Export already makes the Word or PDF file and attaches it where the device allows it.

## Everyday editing checked (13.1)

The full browser suite was run on this branch. It covers whole-table selection and Delete or Backspace, cell selection, moving and resizing tables, undo and redo, inserting one or many photos, cropping, position and text wrap, saving and reopening, and Word and PDF export. The result is in the pull request.

## KaiPresent (13.3)

- **Fonts.** A font that may not be installed where the file is opened is already listed in the export report, so PowerPoint's substitution is not a surprise.
- **Charts and tables.** These stay editable, as native PowerPoint charts and tables.
- **Speaker notes.** These are kept on export and import.
- **Not checked.** None of this has been seen in PowerPoint or Keynote, so KaiPresent should not be called "fully verified" yet.

## Creative studios (13.4)

- **Fixed.** The WebP and imported-logo handling in Word, and the duplicate company name, were the defects named in the brief; both are fixed above.
- **Deferred.** No new creative tools were added.
