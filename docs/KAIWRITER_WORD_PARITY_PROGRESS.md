# KaiWriter: Word parity progress

Tracks the phases in `docs/KAIWRITER_WORD_PARITY_PROMPT.md`. Last updated: 2026-12-05.

## Phase 3: Links, styles and text

| Item | Status | Evidence |
|---|---|---|
| Links: Ctrl/⌘+K dialog, floating link toolbar (edit, copy, open, remove), AutoLink for typed web addresses and emails, links to headings | **Done** | `components/editor/links/`; browser |
| Links in Word (external hyperlinks, internal hyperlinks with bookmarks) and PDF | **Done** | tests inspecting `document.xml`; Word import round trip |
| Fonts: self-hosted Word-compatible fonts (Carlito, Caladea, Liberation Sans/Serif), font list with preview and recently used fonts, sizes in points | **Done** | `src/fonts.ts`, `lib/fontList.ts`; removes the Google Fonts request |
| Font dialog (Ctrl+D): effects, small caps, all caps, double strikethrough, character spacing | **Done** | `textTools/fontSettings.ts`; unit tests (including triple-click selection) |
| Change Case (Shift+F3 cycle and menu), Format Painter (click once, double-click to lock) | **Done** | `textTools/textCase.ts`, `textTools/formatPainter.ts`; unit tests; browser |
| Styles: modifiable built-ins (Normal, No Spacing, Title, Subtitle, Heading 1–6, Quote, Intense Quote, List Paragraph, Caption), custom styles with based-on and next style | **Done** | `lib/documentStyles.ts`, `styles/StyleDialog.tsx`; unit tests; browser |
| Update style to match selection, clear formatting, Styles pane (all styles or styles in use), style gallery from the document's styles | **Done** | `plugins/StylesSidebarPlugin.tsx`, `HomeRibbon.tsx`; browser |
| Document themes (KaiWriter, Office, Classic, Modern): fonts and colours | **Done** | browser; dark mode lightens dark style colours for display only |
| Styles stored in the document (versioned `kwStyles` record on the root; only changes from the built-ins are saved). Older documents open unchanged | **Done** | unit test |
| Styles in Word both ways (Heading 1 ↔ H1, custom styles, changed built-ins) and in PDF | **Done** | round-trip tests (`styles.test.ts`) |
| Lists: number and bullet libraries, 9-level multilevel formats, Restart at 1, Continue numbering, Set numbering value, Tab/Shift+Tab indent | **Done** | `components/editor/lists/`, `ListLibraryMenu.tsx`; unit tests; browser |
| Lists in Word both ways (numbering definitions per list, start values, checklists) and PDF (formats, start, restarts) | **Done** | `lib/docxListImport.ts`; tests inspecting `numbering.xml`; round trip |
| AutoFormat as you type: smart quotes, dashes, symbols, ordinals (1st → superscript), automatic bullets/numbering, "---"/"***"/"===" + Enter → horizontal line, Markdown shortcuts; each switchable | **Done** | `autoformat/`; unit tests; browser. Horizontal lines export to Word (bottom border) and PDF |
| AutoCorrect list editable by the user (add, change, delete, search, reset); words in the personal dictionary are never corrected | **Done** | `autoformat/autoCorrectList.ts`, `AutoCorrectDialog.tsx`; unit tests. Kept on this device (see below) |
| Find & Replace: match case, whole words, regular expressions, live count, Replace All in one undo | **Done** | `find/findLexical.ts`; unit tests |
| Find formatting: bold, italic, underline, highlighted, paragraph style; with or without text | **Done** | unit tests; browser |
| Go To page, heading | **Done** | browser: page 3 of 4 lands on the right paragraph; a page past the end is explained |
| Paste options: Keep Source Formatting, Merge Formatting, Keep Text Only, Ctrl+Shift+V; Word/Google Docs HTML cleaned into real lists | **Done** | `paste/`; unit tests; browser (Merge keeps bold, drops font, size and colour) |

Phase 3 limitations:
- **AutoCorrect list storage:** the list is stored on this device (like the other AutoCorrect options), not in the account. Syncing it across devices needs a new table, so a database migration that needs owner approval.
- **Word's own style flags:** the docx library can't mark a style as custom, so on import styles that the document uses and that aren't built in are treated as custom.
- **PDF bullets:** the PDF font lacks some bullet glyphs (◦ ▪ ➢ ✓ ◆), so PDF uses the nearest available glyph.
- **Not checked in Word itself:** the Word files are verified by reading their XML and by importing them back into KaiWriter, not by opening them in Word.

## Phase 2: Tables

| Item | Status | Evidence |
|---|---|---|
| Insert: hover grid (up to 10 × 8), Insert Table… (rows, columns, header row), Convert Text to Table (tab- or comma-separated) | **Done** | `ribbon/InsertTableMenu.tsx`; unit test; browser |
| Contextual Table tab (appears while the cursor is in a table) and right-click menu | **Done** | `ribbon/TableRibbon.tsx`, `plugins/TableDesignPlugin.tsx`, `table/TableMenu.tsx`; browser |
| Insert row above/below, column left/right; delete row/column/table | **Done** | resized column widths stay consistent (unit test); browser |
| Merge cells (drag-select), split merged cells | **Done** | unit test; browser |
| Distribute rows/columns, AutoFit to contents/window, exact width and height in cm, drag-resize (earlier) | **Done** | browser: AutoFit 89/55/50/65 px → Distribute 62 each |
| Table styles (9: Table Grid, Plain, Lines, Grid Light, Banded Blue/Green/Orange/Grey, List Blue) and style options (header row, total row, first/last column, banded rows/columns) | **Done** | `table/tableDesign.ts` (`cellLook`, one source for editor, Word and PDF); unit tests; browser |
| Cell shading, borders (all/outside/inside/one side/none; solid/dashed/dotted/double; width; colour), vertical alignment | **Done** | unit tests (outside borders on a 2×2 selection); browser |
| Readable text on filled cells in dark mode | **Done** | browser |
| Sort by column (numbers, dates, text; header and total rows stay put; merged tables refused) | **Done** | unit tests; browser |
| Repeat header row on each page; keep a row on one page | **Done** | Word `tblHeader`/`cantSplit`; PDF `headerRows`/`dontBreakRows` |
| Paste tab-separated text into cells (adds rows) | **Done** | unit test; browser. HTML tables (Excel, Google Sheets) use Lexical's own table paste |
| Track Changes on: structure changes refused with an explanation | **Done** | browser |
| Word export: style fills, header text colour, per-cell borders, vertical alignment, row options, widths, merges | **Done** | test inspecting `document.xml` |
| PDF export: same look (fills, text colour, bold, borders, dashed lines, header repeat) | **Done** | test; browser export rendered and compared |
| Opening Word tables: merged cells, column widths, shading, vertical alignment | **Done** | round-trip test (widths, shading and alignment read from the Word file's XML, which mammoth drops) |
| Nested tables, table formulas, text direction, cell margins, border painter, split an unmerged cell into several | Not done | |

Table limitations:
- **PDF line widths and dashes:** these apply to whole lines, so one cell's thick or dashed border affects that whole row or column line in the PDF.
- **PDF vertical alignment:** pdfmake doesn't support vertical alignment, so cells are top-aligned in the PDF. Word export keeps it.
- **Keep a row on one page:** in PDF this applies to the whole table if any row has it set. Word export applies it per row.
- **Opening Word tables:** the table style isn't read back. Its fills and borders come back as cell shading where Word stored them per cell.


## Phase 1: Images

| Item | Status | Evidence |
|---|---|---|
| Insert from this device (several files), paste screenshots/image files, drag and drop | **Done** | `components/editor/imageInsert.ts`; browser checks (Playwright, Chromium) |
| Insert after a selected picture instead of replacing it | **Done** (bug fix) | unit test `inserting images`; browser |
| Downscale large photos (2,000 px longest edge), drop EXIF, clear message for HEIC/unreadable files | **Done** | `lib/imageProcessing.ts`; browser: 4 MB photo stored as about 1 MB |
| Insert ▸ Online Picture (by web address) | **Done** | `ribbon/OnlinePictureDialog.tsx`, `lib/remoteImages.ts`; browser: real PNG from GitHub; private address refused |
| Pictures in pasted web pages copied into the document | **Done** | mutation listener in `ImagesPlugin.tsx`; browser: reachable picture copied, unreachable one stays linked with a notice, one undo removes the paste |
| `fetch-image` edge function (CORS fallback) | **Done**, not deployed | `supabase/functions/fetch-image`; run under Deno: 401/400/403 (localhost, metadata IP)/415/404, real PNG returned; codes-only log |
| Pictures in imported .docx | **Done** | round-trip test: KaiWriter → Word → KaiWriter keeps the picture and its alt text |
| Wrap text: in line, square L/R, top and bottom L/C/R, behind, in front (drag to move, Alt+click to reselect behind text) | **Done** | `nodes/imageLayout.ts`, `ImageComponent.tsx`; browser |
| Rotate 90°, flip H/V, border, alt text / decorative, exact size (cm, aspect lock), reset size, crop (rotation-aware) | **Done** | browser; unit tests |
| Captions "Figure N: …", numbered in document order | **Done** | browser; Word SEQ field and PDF text tests |
| Picture nodes v2; v1 documents open unchanged | **Done** | unit test |
| Word export: real pictures (inline and floating), size, rotation, flip, alt text, border, wrapping, captions | **Done** (was missing: pictures were dropped or became "[Image: …]") | `lib/exportDocx.ts`; 4 tests inspecting `document.xml` |
| PDF export: pictures inside paragraphs, square beside text, rotation/flip, border, behind/front, captions | **Done** (was missing: pictures in paragraphs were dropped) | `lib/pdfDocument.ts`, `lib/exportPdf.ts`; 3 tests; browser export checked with `pdftotext`/`pdftoppm` |
| Storing picture bytes outside the document (IndexedDB + Supabase Storage), references instead of copies in versions, ZIP data export, garbage collection | **Not started** | Needs a storage bucket migration and changes the document format (older app versions couldn't show such pictures). Proposed as the next step |
| Crop to a fixed aspect ratio, "original size" insert option, SVG kept as vector | Not done | small follow-ups |

Known limitations:
- **PDF wrapping:** in PDF, text flows beside a square-wrapped picture only within that picture's own paragraph. Word lets it continue into the next paragraphs.
- **Pictures in lists:** pictures inside list items aren't in the PDF yet. Word export includes them.
- **Behind and in front of text:** a picture's position is relative to its paragraph. It is exported to Word that way ("move with text").
- **Not checked in Word itself:** the exported files are verified by reading their XML. Opening them in Word is for the owner to confirm.
