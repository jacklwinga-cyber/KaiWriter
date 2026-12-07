# Prompt: make KaiWriter work like Microsoft Word

_Written 2026-12-05 from an audit of `jacklwinga-cyber/KaiWriter` (branch
`claude/great-turing-ps5a2g`, PR #2, plus branch `feat/backup-and-import`).
Paste everything below the line into a new Claude Code session that has the
KaiWriter repository attached._

---

## Your role and goal

You are the lead engineer on **KaiWriter**, a web word processor (React 19, Vite 8,
TypeScript 6, Lexical 0.45, Supabase, Tauri desktop shell). Its owner uses it every day
**instead of Microsoft Word**. Make it a dependable Word replacement. Above all, make
**images, tables, links, styles, page layout, references, and faithful .docx round-trips**
behave the way a Word user expects.

Work incrementally and verify everything. A feature is done only when it works in the
editor, survives save/reload/sync, and exports and imports correctly (DOCX and PDF), with
tests that prove it. Never call something done because it compiles.

## Start here

1. Check out `claude/great-turing-ps5a2g` (open PR #2, CI green, 312 tests passing).
   Branch from it, or continue on it if PR #2 is still open. If it has merged, start from
   the default branch.
2. Read `docs/KAIPROOFREAD_KAIKEYS_PROGRESS.md`, `docs/KAIWRITER_DEPLOYMENT.md` and
   `docs/KAIWRITER_PRIVACY_DATA_FLOW.md`.
3. Branch `feat/backup-and-import` overlaps with this work:
   - It adds full backup/restore, a Data menu, Markdown import and **a second .docx
     importer** (`src/lib/docxImport.ts`, which *skips images*).
   - The PR branch already has a .docx importer (`src/lib/importDocument.ts`: mammoth →
     HTML → Lexical, which keeps images).
   - **Reconcile them into one importer.** Keep the better behaviour of each (image
     support, import guards, friendly errors), with tests.
   - Don't delete either branch without the owner's approval.
4. Run `npm ci && npm test && npm run build` and record the baseline. The 44 lint problems
   are pre-existing; don't add new ones.

## What exists today (verified in code)

| Area | State | Where |
|---|---|---|
| Text formatting | Phase 3 done: see `docs/KAIWRITER_WORD_PARITY_PROGRESS.md` (self-hosted Word-compatible fonts, Font dialog, Change Case, Format Painter, AutoFormat/AutoCorrect, Find formatting, Paste options) | `ribbon/HomeRibbon.tsx`, `textTools/`, `autoformat/`, `find/`, `paste/` |
| Paragraphs | Align L/C/R/justify, indent, line spacing 1–2, space before/after, first-line/hanging indent | `ParagraphFormatPopover.tsx`, `lib/paragraphFormat.ts` |
| Styles | Phase 3 done: modifiable built-ins, custom styles, Styles pane, themes, Word styles both ways | `lib/documentStyles.ts`, `components/editor/styles/` |
| Lists | Phase 3 done: number/bullet libraries, multilevel, restart/continue/set value, Word numbering both ways | `components/editor/lists/` |
| Images | Insert from file (several at once, ≤25 MB), paste screenshots or image files, drag and drop, inserted after a selected image (not replacing it). Large photos are downscaled to a 2,000 px longest edge and re-encoded (EXIF dropped). HEIC and unreadable files get a clear message. 8-handle resize, crop, align inline/left/centre/right, signature as image. Still **stored as a base64 data URL inside the document JSON** | `nodes/ImageNode.tsx`, `ImageComponent.tsx`, `components/editor/imageInsert.ts`, `lib/imageProcessing.ts` |
| Tables | Phase 2 done: see `docs/KAIWRITER_WORD_PARITY_PROGRESS.md` (insert grid/dialog/convert, Table tab and right-click menu, rows/columns, merge/split, styles and options, shading, borders, alignment, sort, sizing, header repeat, Word/PDF export and Word import of widths/shading) | `components/editor/table/`, `TableRibbon.tsx`, `TableDesignPlugin.tsx` |
| Links | Phase 3 done: Ctrl+K, link toolbar, AutoLink, links to headings, Word hyperlinks/bookmarks both ways | `components/editor/links/` |
| Page layout | Phase 4 done: see `docs/KAIWRITER_WORD_PARITY_PROGRESS.md` (Print Layout pages, rich headers/footers, section breaks, columns, page colour/borders/watermark, line numbers, hyphenation, rulers and tab stops, Print Preview with page ranges, markup and comments) | `lib/pageSetup.ts`, `lib/sections.ts`, `PaginationPlugin.tsx`, `components/editor/ruler/`, `components/editor/print/` |
| Review | Phase 7 done: comments on text with threads, resolve and Word comments both ways; track changes for text, formatting, paragraph breaks and pictures; Display for Review; Compare and Combine; accessibility checker; proofreading, AI rewrite. Real-time co-editing is future work | `components/editor/comments/`, `components/editor/review/`, `trackChanges.ts`, `lib/compareDocuments.ts` |
| View | Phase 9 done: Read Mode (read-only), Print/Web Layout, formatting marks (¶, Ctrl+Shift+8), table gridlines, ruler, navigation pane, focus mode, zoom; Word shortcuts with Mac keys, Keyboard Shortcuts dialog (Ctrl+/), Tell me (Alt+Q), mini toolbar, right-click menus, Picture Format tab | `ViewRibbon.tsx`, `components/editor/shortcuts/`, `MiniToolbarPlugin.tsx`, `ContextMenuPlugin.tsx` |
| File | New, open (.docx/.md/.html/.txt), export DOCX (Pro), PDF, TXT, Markdown, web page (.html), print, version history (local, 50 versions, **full copy each**), templates, merge fields | `MainLayout.tsx`, `lib/export*.ts`, `lib/markdownDocument.ts`, `lib/versionStore.ts` |
| DOCX fidelity | Phase 8 done: an 18-file round-trip corpus with a fidelity table in `docs/KAIWRITER_WORD_PARITY_PROGRESS.md`. Both ways: styles, character and paragraph formatting, lists, tables, pictures (size and wrapping), links, sections, headers/footers, footnotes, TOC, comments, tracked changes, columns. **Loses:** picture cropping, paragraph borders | `lib/exportDocx.ts`, `lib/importDocument.ts`, `lib/docx*Import.ts` |
| PDF export | Good: images, tables with spans, inline colours/fonts, headers/footers, page numbers | `lib/pdfDocument.ts` |
| References | Phase 5 done: table of contents, footnotes/endnotes, captions, cross-references, bookmarks; Word both ways and PDF (citations not implemented) | `components/editor/references/`, `lib/references.ts` |
| Insert | Phase 6 and Phase 10 done: Word's Insert tab groups; cover pages, blank page, Draw Table, 40 shapes in Word's groups, icons, SmartArt (8 layouts), WordArt, drop caps, screenshot, text box styles; symbols, emoji, equations (Word OMML, PDF SVG), date & time fields, charts. Shapes, SmartArt and WordArt reach Word/PDF as pictures; drop caps are not exported; stock images, video and 3D models not implemented | `components/editor/insert/`, `lib/drawings.ts`, `lib/equations.ts` |
| Not present at all | Citations/bibliography, embedded objects, .odt/.rtf, picture cropping from Word, paragraph borders | none |

`@lexical/table` 0.45 already provides what Word-like tables need:
- **Row and column editing:** `$insertTableRowAtSelection`, `$insertTableColumnAtSelection`, `$deleteTableRowAtSelection`, `$deleteTableColumnAtSelection`.
- **Merging:** `$mergeCells` and `$unmergeCell`.
- **Table node methods:** `TableNode.setColWidths`, `setRowStriping`, `setFrozenColumns`.
- **Cell node methods:** `TableCellNode.setBackgroundColor` and `setVerticalAlign`.
- **Plugin options:** `hasCellMerge`, `hasCellBackgroundColor` and `hasNestedTables`.

The Lexical playground has reference implementations of `TableActionMenuPlugin`,
`TableCellResizer` and `TableHoverActionsPlugin`. Lexical 0.48 (July 2026) adds table
fixes: TSV paste across cells, drag-select auto-scroll, read-only copy. Upgrading is
optional; if you do it, do it as its own commit with the full test suite.

## Non-negotiable engineering rules

- **Keep existing documents working.** Documents are serialized Lexical JSON in IndexedDB
  and Supabase.
  - Any new node or new node field must import older JSON unchanged. Bump node `version`
    and handle the old shape.
  - Add a test that loads a fixture created with the current code.
- **Text integrity first.** Every edit operation is undoable in one step. It must work with
  track changes on (or be refused with a clear message), and it must not corrupt offsets
  used by proofreading (`lib/plainTextMap.ts`).
- **Round-trip tests with real files.** For each feature:
  - **Word → KaiWriter → Word:** build a `.docx` fixture with the `docx` library (or check
    in small real Word files), import it, and assert on the Lexical JSON. Then export and
    re-read with JSZip or mammoth, and assert the feature survived.
  - **KaiWriter → PDF:** assert the feature renders in the PDF (pdfmake document
    definition, and `pdftotext`/`pdftoppm` where available).
- **Browser checks with Playwright** (Chromium is preinstalled). For each feature: insert
  it, edit it, undo it, reload, export it. Check there are no page errors.
- **Performance budgets:**
  - Typing latency must not regress. Re-measure the existing 30,000-character benchmark
    with 20 images and 10 tables in it.
  - Opening a 50-page document must stay under 2 s on the cloud VM.
- **Security:**
  - Sanitize pasted and imported HTML.
  - Allow only `http(s):`, `mailto:` and `tel:` links.
  - Never execute SVG scripts: rasterize SVG on import, or sanitize it.
  - Images from the web are **downloaded into the document only on explicit user action**;
    don't hot-link them silently.
- **Privacy:** nothing new leaves the device without the user's action or the existing
  consent. Update `docs/KAIWRITER_PRIVACY_DATA_FLOW.md` for anything that does.
- **Approvals:** don't apply database migrations, deploy, change production credentials or
  delete branches without the owner's approval. Write migrations as additive files and
  list them in the deployment doc.
- After every phase: run `npm test`, `npm run build` and lint, plus the relevant
  Playwright checks. Commit with a clear message, update `docs/KAIWRITER_WORD_PARITY_PROGRESS.md`
  (create it), and keep PR descriptions current.

## Work plan (in priority order)

### Phase 1: Images, as Word users expect them

**Getting images in** (from this device, paste, drop and multiple files already work; keep
them working and add the rest)
- Insert ▸ Picture ▸ Online (by URL, downloaded into the document after the user confirms).
- Images inside pasted HTML from web pages and other Office apps.
- Images inside imported `.docx` (verify mammoth's inline conversion end to end, with a
  test). Images in Markdown and HTML import.
- Supported formats: PNG, JPEG, GIF (first frame or animated, your choice, documented),
  WebP, SVG (sanitized or rasterized), HEIC (convert, or explain it's unsupported).

**Storage** (the current design doesn't scale): a 5 MB photo becomes about 7 MB of base64
inside the document. That copy is then repeated in every version-history snapshot (up to
50) and in every cloud sync upload.
- Downscaling on insert exists (`lib/imageProcessing.ts`). Add an "original size" option.
- Store image bytes **separately from document JSON**:
  - **Locally:** an IndexedDB `images` store keyed by content hash (SHA-256).
  - **Cloud:** a Supabase Storage bucket `kaiwriter-images` with RLS on the owner's prefix
    `{user_id}/{hash}`, written as an additive migration.
  - **In documents:** `ImageNode` keeps `src: "kwimg:{hash}"` plus width/height/alt.
  - **Upload:** through the existing sync outbox, deduplicated.
  - **Download:** on demand, with an offline placeholder.
  - **Old documents:** keep working, because data URLs are still accepted. Migrate them
    lazily on first edit.
- Version history and Download my data must reference images, not duplicate them. The
  data export bundles the images, so the JSON export becomes a ZIP.
- Account deletion and permanent document deletion must also delete unreferenced images.
  Write a tested garbage collection that is safe with multiple devices.

**Editing** (context toolbar and Picture Format controls)
- Resize, keeping aspect ratio by default (Shift frees it), with exact width and height in
  cm/in/px and Reset size.
- Crop (exists; add a crop-to-aspect-ratio option), rotate 90° left/right, flip
  horizontal/vertical.
- **Text wrapping**, as in Word:
  - **In line with text** (default).
  - **Square and Tight**, left or right: the image floats and text flows around it.
  - **Top and bottom.**
  - **Behind and in front of text:** absolute position relative to the paragraph, and the
    image moves with its paragraph.
  - Floating positions must export to DOCX as anchored images (`ImageRun` with `floating`),
    and to PDF as faithfully as pdfmake allows. Document anything pdfmake can't do.
- Alignment, border (none/thin/colour), and **alt text** (an edit dialog, not just the
  file name). An image with no alt text should show in the accessibility status check.
- **Captions:** Insert Caption ▸ "Figure N: …", auto-numbered, updated when figures move,
  exportable to DOCX as a SEQ field (or plain text plus a documented limitation).
- Copy, cut and paste images inside and between documents. Arrow keys and Delete/Backspace
  behave correctly around an image.

**Export**
- DOCX: real `ImageRun` with the correct size in EMU, rotation and flip, alt text
  (`altText` description), floating options, crop applied to the pixels.
- PDF: already supported; add rotation, flip, border and wrapping.
- HTML/Markdown export (if present after the reconciliation): `<img>` with alt text.

**Tests**
- Unit: hashing, downscaling (canvas mocked or `@napi-rs/canvas` in Node), node
  serialization (v1 → v2), outbox image upload, garbage collection.
- Round-trip: a .docx with inline and floating images.
- Playwright: paste, drop, resize, crop, rotate, wrap, undo, reload, export.

### Phase 2: Tables, as Word users expect them

- **Insert:** a grid picker (hover up to 10×8), Insert Table… (rows, columns, fixed or
  autofit), Draw/Convert text to table (tab- or comma-separated), and quick tables from
  templates.
- **Layout** (a contextual "Table" ribbon tab when the cursor is in a table, plus a
  right-click menu):
  - insert row above or below, and column left or right (Tab in the last cell adds a row);
  - delete row, column, table or cells;
  - merge cells, split cell (rows × columns);
  - distribute rows and columns evenly;
  - exact column widths and row heights in cm/in (drag-resizing already exists in
    `TableCellResizerPlugin.tsx`; build on it);
  - AutoFit to contents or to window;
  - repeat header rows across pages (in the editor's page guides, PDF and DOCX `tableHeader`);
  - "Allow row to break across pages";
  - cell margins;
  - text direction (optional).
- **Design:**
  - table styles gallery (plain, grid, banded rows/columns, header row, first column, total row);
  - cell shading (`setBackgroundColor`);
  - borders: per side, style, width and colour, with a border painter;
  - vertical alignment (`setVerticalAlign`).
- **Behaviour:**
  - cell selection by drag and Shift+arrows;
  - copy and paste of cell ranges, including TSV and Excel/Google Sheets HTML into cells;
  - formatting across selected cells (bold, align, shading);
  - nested tables (enable `hasNestedTables` if stable);
  - sort table by column (A–Z, numbers, dates);
  - simple formulas are optional; mark Not Implemented if skipped.
- **Export and import:**
  - DOCX export must write real column widths (from `colWidths`, not a fixed 2,000 twips),
    `columnSpan`/`rowSpan` (vMerge), shading, borders, vertical alignment, header-row repeat.
  - DOCX import must read those back. Check what mammoth preserves (gridSpan and vMerge
    spans, widths, shading). Where mammoth drops something, parse `word/document.xml`
    table properties with JSZip for tables specifically, and document the result.
  - PDF already handles spans; add widths, shading, borders and header repeat.
- **Track changes:** changing table structure while tracking is on should either be
  tracked (if you can make it robust) or refused with a clear message. Never let it
  silently corrupt the document.
- **Tests:**
  - unit tests for every command, including merged-cell edge cases (insert a column
    through a merged cell, delete a row containing a row-span);
  - round-trip tests with fixtures containing merges, widths, shading and header repeat;
  - Playwright tests for the context menu, resize, merge, paste from TSV, undo and export.

### Phase 3: Links, styles and text, as in Word

- **Hyperlinks:**
  - Ctrl/⌘+K dialog (text, address, open in new tab), a floating link editor (edit, copy,
    open, remove), and AutoLinkPlugin for typed URLs and emails.
  - Links to headings and bookmarks inside the document.
  - DOCX: `ExternalHyperlink` and `InternalHyperlink`/`Bookmark`, and import them back.
- **Fonts:**
  - Add Word's defaults with metric-compatible free fonts, so layout matches Word:
    Calibri → Carlito, Cambria → Caladea, Arial → Liberation Sans,
    Times New Roman → Liberation Serif.
  - Self-host the fonts (this also removes the Google Fonts request noted in the privacy doc).
  - Use a font list with live preview, and recently used fonts.
- **Character formatting:**
  - change case (Shift+F3 cycle; Sentence/lower/UPPER/Capitalize/tOGGLE);
  - character spacing; small caps; double strikethrough (optional);
  - **format painter** (single click once, double click to lock).
- **Styles:**
  - modifiable built-in styles (Normal, Title, Subtitle, H1–H6, Quote, Intense Quote,
    List Paragraph, Caption, No Spacing), plus custom styles with based-on, next style and
    a style for the following paragraph;
  - "Update style to match selection"; a styles pane listing every style in use;
  - a document theme (fonts and colours).
  - Styles live in the document (a `documentStyles` record at the root, with a versioned
    migration) and map to DOCX styles both ways, so H1 in KaiWriter is "Heading 1" in Word
    and vice versa.
- **Lists:**
  - bullet glyph and numbering format libraries (1., a), i., I., A.), multilevel lists,
    restart or continue numbering, set numbering value;
  - list indent controls;
  - correct DOCX numbering definitions both ways.
- **AutoFormat as you type** (each switchable in Settings):
  - smart quotes, -- → em dash, (c) → ©, 1st → superscript;
  - automatic bullets and numbering ("* " / "1. ");
  - "---" → horizontal rule; Markdown shortcuts (`@lexical/markdown`);
  - an AutoCorrect list editable by the user and synced with the personal dictionary.
- **Find & Replace:**
  - match case, whole words, regular expressions, find formatting (bold, style);
  - Replace All in one undo step;
  - Go To page or heading.
- **Paste options:** Keep source formatting, Merge formatting, Keep text only, and
  Ctrl+Shift+V paste as plain text. Clean Word/Google Docs HTML (mso-* junk).

### Phase 4: Page layout and print, as in Word

- **True page view.** Today pages are guides drawn on one continuous surface. Implement a
  paged layout:
  - separate page boxes with gaps;
  - content flowing across pages, with keep-with-next and widow/orphan control;
  - headers and footers rendered on every page;
  - a "Web layout" toggle for the continuous view.
  - This is the hardest item. Prototype first: measure Lexical DOM per block and split
    across page containers, or use CSS paged media for print preview only. Choose with
    evidence (typing latency, stability with 100 pages) and document the trade-off.
- **Section breaks:** next page and continuous. Each section has its own orientation,
  margins, columns and header/footer. Export these as DOCX sections and read them back on
  import.
- **Columns:** 1, 2, 3, left/right, column break.
- **Headers and footers:**
  - rich content, not just one text line: images such as a logo, tables, fields;
  - different first page and different odd/even pages;
  - page number formats (1, i, a) and start-at.
- Page colour, page borders, watermark (text or image; DOCX watermark export), line
  numbers (optional), hyphenation (CSS `hyphens`, optional).
- **Rulers:** horizontal (and vertical in page view), with draggable indents and **tab
  stops** (left/centre/right/decimal, leader dots, used by the TOC).
- **Print:**
  - Print Preview that matches the PDF export;
  - print the current page or a page range;
  - "Export as PDF" options: page range, include comments or markup.

### Phase 5: References, as in Word

- **Table of contents:**
  - Insert ▸ Table of Contents from headings, with levels 1–3 and page numbers from the
    page layout;
  - clickable entries;
  - Update Table (page numbers only, or the entire table);
  - DOCX export as a real TOC field (Word asks to update fields on open; document that) and
    import back.
- **Footnotes and endnotes:**
  - Insert Footnote (Ctrl+Alt+F), auto-numbered, rendered at the page bottom in page view
    and in PDF, editable;
  - endnotes; convert footnotes to endnotes;
  - DOCX `FootnoteReferenceRun` both ways.
- **Captions and cross-references:**
  - captions for figures, tables and equations;
  - Insert Cross-reference (to heading, bookmark, figure, table, footnote), updated when
    numbering changes.
- **Bookmarks** (Insert ▸ Bookmark, Go To).
- **Citations and bibliography** are optional (APA/MLA/Harvard source manager). Mark as
  Not Implemented if skipped.

### Phase 6: The rest of the Insert tab

- Symbol (recent, plus a searchable set), emoji, special characters (non-breaking space,
  em/en dash, ©).
- Equation (KaTeX editor; DOCX export as OMML is optional, otherwise an image fallback;
  document the choice).
- Horizontal line, date and time (with an "update automatically" field).
- Text box and simple shapes: rectangle, ellipse, line, arrow, with fill, outline and text.
  Floating like images. DOCX export as a text box/drawing, or a documented image fallback.
- Charts are optional (a small data table → SVG chart → image).
- Embedded file or "object" is optional; mark as Not Implemented if skipped.

### Phase 7: Review and collaboration, as in Word

- **Comments anchored to text:**
  - select text ▸ New Comment (Ctrl+Alt+M);
  - highlighted ranges (`@lexical/mark` MarkNode);
  - threaded replies, resolve and reopen, delete;
  - comments listed in the margin aligned with their text.
  - Migrate existing document-level comments as unanchored comments (still visible).
  - Sync them through the existing comments table; an additive migration for the anchor
    fields is fine.
  - DOCX: `comments.xml` export and import.
- **Track changes coverage:** formatting changes, paragraph splits and joins, table
  structure, and image insert/delete, or clear "not tracked" notices for each. "Show
  markup" options: simple, all, none, original.
- **Compare documents** (two versions or a version-history entry vs current, shown as
  tracked changes) and Combine.
- Accessibility checker (missing alt text, empty headings, heading order, table header
  rows, low-contrast text).
- Real-time co-editing (Yjs via `@lexical/yjs` and Supabase Realtime) is **out of scope**
  unless the owner asks. Note it in the progress doc as future work.

### Phase 8: File format fidelity (the "it opens like Word" test)

- Build a **fidelity corpus** under `src/lib/__tests__/fixtures/docx/` of at least 15
  small `.docx` files:
  - generated with the `docx` library, or real files with permissively licensed content;
  - covering: styles, fonts and colours, lists (multilevel), tables (merged, widths,
    shading), images (inline and floating, cropped), hyperlinks, headers and footers per
    section, page numbers, footnotes, TOC, comments, tracked changes, columns, section
    breaks, page breaks.
- For each file, the automated test must:
  1. import it;
  2. assert the key content in the Lexical JSON;
  3. export it;
  4. re-import it;
  5. assert nothing important was lost.

  Output a fidelity report table (feature × import/export ✓/✗) into
  `docs/KAIWRITER_WORD_PARITY_PROGRESS.md`.
- Also: `.odt` import/export (optional), `.rtf` import (optional), `.md` import/export,
  `.html` export, and "Save a copy as .docx" for free users (owner decision: currently
  Pro-only; ask before changing).
- Large documents: a 200-page document with 100 images opens, scrolls, exports and syncs
  within documented times.

### Phase 9: Word-familiar keyboard shortcuts and UI polish

- **Shortcuts:**
  - Ctrl+B/I/U, Ctrl+E/L/R/J (align), Ctrl+1/2/5 (line spacing);
  - Ctrl+Shift+> / < (font size), Ctrl+] / [;
  - Ctrl+K (link), Ctrl+Shift+N (Normal), Ctrl+Alt+1/2/3 (headings);
  - Ctrl+Enter (page break), Ctrl+Shift+Enter (column break);
  - Shift+F3 (case), Ctrl+H (replace), Ctrl+G (go to), Ctrl+P (print), F7 (exists);
  - Ctrl+Alt+M (comment), Ctrl+Alt+F (footnote).
  - Mac equivalents for all of these, and a searchable Keyboard Shortcuts dialog
    (Ctrl+/ or Help).
- **Mini toolbar** on text selection (font, size, bold, italic, colour, styles).
- **Right-click context menus** for text, image, table, link and comment.
- **Ribbon:**
  - a contextual tab for Picture/Table/Header & Footer when active;
  - a "Tell me what you want to do" command search (Alt+Q);
  - a Quick Access Toolbar (save state, undo, redo).
- **View:** read mode, side-to-side page view (optional), show/hide formatting marks (¶),
  gridlines for tables without borders.
- Accessibility of the editor itself: every ribbon control keyboard reachable with a
  visible focus ring, screen-reader labels, high-contrast theme check.

### Phase 10: Insert tab parity

- Lay out the Insert tab in Word's groups: Pages, Tables, Illustrations, Links, Comments,
  Header & Footer, Text, Symbols.
- Pages: Cover Page gallery (insert, replace, remove), Blank Page, Page Break.
- Table: Draw Table, next to the grid, Insert Table… and Convert Text to Table.
- Illustrations: Pictures (device, online), a categorised Shapes gallery with Recently Used,
  Icons, SmartArt, Chart, Screenshot.
- Text: Text Box styles, WordArt, Drop Cap, Signature, Date & Time.
- Stock images, online video and 3D models need outside services: ask first.

## Definition of done (for each feature)

1. It works in the editor, with keyboard and mouse, and undo/redo works.
2. It survives reload, the cloud sync round trip (two browser contexts) and version restore.
3. DOCX export, then re-import, keeps it. PDF export renders it. Any limitation is
   documented in the progress doc's fidelity table.
4. Tests cover it: unit, round-trip, Playwright. The full suite, build and lint pass. CI is green.
5. Performance budgets hold.
6. Privacy and security rules hold. Docs are updated (progress, privacy data flow if
   relevant, release notes, deployment doc for any migration).

## Reporting

After each phase, report:
- what now works, with evidence (test names, Playwright results, fidelity table rows);
- what doesn't yet, and why;
- migrations or owner decisions needed.

Never mark a feature Working because it builds or because a mocked test passed.
Distinguish "verified in Chromium on a cloud VM" from "verified in Word": you cannot run
Word in the cloud, so ask the owner to open the exported fixture files in Word and confirm
them.
