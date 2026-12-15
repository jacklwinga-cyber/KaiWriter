# KaiWriter document compatibility

What KaiWriter keeps when it opens and saves each format, as checked by the
automated corpus test (`src/lib/__tests__/documentCorpus.test.ts`). KaiWriter does
not promise perfect Microsoft Word compatibility; this page lists what is tested and
what is known to be lost.

## Formats

| Format | Open | Save | Notes |
| --- | --- | --- | --- |
| Word (.docx) | Yes | Yes | The main exchange format. See the corpus results below. |
| Word 97–2003 (.doc) | Yes | No | Text, headings, bold, italic, underline, strikethrough, superscript, subscript, alignment, lists, tables with merged cells, links, footnotes, endnotes, page breaks, inline and floating PNG and JPEG pictures, page size and margins, and headers and footers (first-page, odd and even, with page-number fields, numbering format and start). Comments are imported with their author, text and date (Word 2002 and later), tied to the text they cover. Tracked changes are opened as accepted. Text boxes become KaiWriter text boxes with their text, size, position, wrapping, fill and outline; text boxes inside grouped shapes keep their text as paragraphs. Drawn shapes (rectangles, ovals, arrows, stars, flowchart shapes and others) and lines (with their direction, colour, weight and arrowheads) become KaiWriter shapes. Grouped drawings (diagrams and organisation charts) are drawn shape by shape where each sits in the group, in front of the text (or behind it, as the group is). Section breaks become KaiWriter section breaks with each section's page size, orientation, margins, columns, headers, footers and page numbering, starting on a new page or continuing on the same one. Comment replies, freeform shapes and pictures inside groups are not read. Word 6, Word 95 and older, and password-protected files are refused with a message. Save as .docx to keep working in Word. |
| PDF | Read and convert | Yes | Export keeps selectable text, links, bookmarks, equations (as text) and tables. Opening a PDF converts its text; layout is not kept. |
| HTML (.html, .htm) | Yes | Yes | Scripts, external pictures and unsafe markup are removed on opening. |
| Markdown (.md) | Yes | Yes | GitHub-style tables, footnotes as `[^1]`. |
| Plain text (.txt) | Yes | Yes | Words and paragraphs only. |
| OpenDocument (.odt) | Yes | No | Text, headings, lists, tables and embedded pictures. Not part of the round-trip corpus, because KaiWriter cannot save .odt. |
| KaiWriter (.kaiwriter) | Yes | Yes | Complete: everything in the document. |
| Rich Text (.rtf) | Yes | Yes | Paragraphs, headings (Word's heading styles), bold, italic, underline, strikethrough, superscript, subscript, alignment, lists, tables, links, footnotes and endnotes, PNG and JPEG pictures, page breaks, quotes and a table of contents (as Word's TOC field). Opens RTF from KaiWriter, Word, LibreOffice, TextEdit and WordPad. |

## The test corpus

34 Word files:

- **18 feature files** (`fixtures/docx`), one Word feature each: styles, fonts and colours, lists, tables, inline, floating and cropped pictures, links, headers and footers by section, page numbers, footnotes, a table of contents, comments, tracked changes, columns, section breaks, page breaks, borders and spacing.
- **5 files saved by Microsoft Word** (`fixtures/docx/genuine-word`), from the Apache POI project's test data.
- **11 realistic business documents** (`fixtures/corpus`, made by `scripts/generate-corpus.py` with python-docx): a business letter, an invoice with a totals table, a CV with bullet lists, meeting minutes with numbered actions, an academic essay with a quote and references, a policy with two-level numbering, a two-column newsletter, a report with a picture, caption and a landscape appendix, a contract with numbered clauses and a signature table, multilingual text (French, German, Polish, Czech, Greek, Russian, Japanese, Arabic, symbols), and a 20-page handbook with 48 headings.

Each file is opened, then saved and reopened as Word, HTML, Markdown, Rich Text and plain text.
After each round trip the test compares: every word in order, and the number of
headings, tables, list items, pictures and quotes, and the text of every footnote and
endnote. Any difference not listed below fails the test.

### Word 97–2003 (.doc)

Checked in `wordBinary.test.ts` against two sets (see `fixtures/doc/README.md`):

- **35 files saved by Word** (Apache POI's test data), including a Word 6 file, a Word for Windows 2.0 file, a password-protected file and four deliberately damaged files. Every file LibreOffice can read gives the same words in KaiWriter, apart from list numbers and note marks, which KaiWriter keeps as lists and notes. Merged table cells match LibreOffice's reading, and the headers, footers and page size of the five header test files match LibreOffice's, as do the authors, text, dates and ranges of the comments in three files, the text, size, wrapping and outline of the text boxes in three files, the lines and rectangle in two files, and the grouped shapes, lines and text boxes in three files (including an organisation chart of 18 lines and 15 text boxes), and a continuous three-column section. The older-version, password-protected and damaged files are refused with a message.
- **All 34 corpus files saved as .doc by LibreOffice.** Each opens with the same words, headings, tables, list items, pictures, quotes and notes as the original .docx. The exception is `checkboxes`, whose checkbox controls LibreOffice drops when it saves .doc. Their page size, margins, headers, footers and page numbering also match the original .docx, as do the section breaks of the six files with sections (LibreOffice saves one continuous break as a new page, and reads its own .doc that way too).
- **A first-page, odd and even header test file** (`fixtures/doc/headers`, made as .docx and saved as .doc by LibreOffice) gives the same headers, footers, margins, Roman page numbers and start-at value as the original.
- **Line and shape test files** (`fixtures/doc/shapes`): diagonal lines with flips and arrowheads keep their direction, and twelve Word shape types open as the same shapes LibreOffice reads.

## Known losses

A table of contents now survives HTML and Markdown: KaiWriter writes it in a form it reads back
(a hidden comment in Markdown, a marked `<nav>` in HTML), so it reopens as a table of contents
that Update Table refreshes.

| Format | What is lost |
| --- | --- |
| Plain text | Everything except the words and paragraph breaks: headings, lists, tables, pictures, notes, formatting. |
| Markdown | Page layout, colours, fonts, alignment, comments, merged table cells (split so columns line up), picture sizes and positions. Tracked changes are saved as if accepted. |
| HTML | Page layout, headers and footers, comments. Tracked changes are saved as if accepted. |
| Rich Text | Fonts, colours, highlighting, page layout, headers and footers, comments, merged table cells, picture positions, and pictures other than PNG and JPEG (EMF and WMF pictures in RTF from other programs are left out, and the import report counts them). Tracked changes are saved as if accepted. |
| Word | Features KaiWriter has no equivalent for, such as SmartArt editing, macros and embedded fonts, are listed in the import report shown after opening a Word file. |

The test checks structure and text. It does not compare how pages look, such as
line breaks, exact spacing or where pages break; check those by eye before sending
an important document.

## Fixed by the corpus

Building the corpus found four problems, now fixed:

1. Lists whose numbering comes from a paragraph style (Word's "List Bullet" and "List Number" styles, common in real documents) opened as plain paragraphs.
2. A quote created in KaiWriter was saved to Word without the Quote style, and Word files saved by KaiWriter did not define that style, so quotes came back as ordinary paragraphs.
3. Footnote text was lost when a document was saved as HTML and opened again.
4. Markdown footnotes (`[^1]`) opened as literal text instead of footnotes.
