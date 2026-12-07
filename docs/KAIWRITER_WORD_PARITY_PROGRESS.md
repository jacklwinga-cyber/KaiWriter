# KaiWriter: Word parity progress

Tracks the phases in `docs/KAIWRITER_WORD_PARITY_PROMPT.md`. Last updated: 2026-12-07.

## Phase 10: Insert tab like Word's

"Checked in Chromium" means a Playwright script drove the dev build in headless Chromium on a cloud VM. Nothing here was opened in Microsoft Word, on a Mac, or with a screen reader.

The Insert tab is now laid out in Word's groups: **Pages**, **Tables**, **Illustrations**, **Links**, **Comments**, **Header & Footer**, **Text** and **Symbols**. Less-used commands are small stacked buttons, as in Word. At 1440 px wide the whole tab fits (checked in Chromium).

| Item | Status | Evidence |
|---|---|---|
| **Cover Page ▾**: four designs (Classic, Banded, Sideline, Minimal). A dialog asks for title, subtitle, author and date (today, DD/MM/YYYY). The cover goes before page 1 with a page break. Inserting another cover replaces the first. **Remove Current Cover Page** takes it out | **Done** (checked in Chromium: insert, replace, remove) | `insert/coverPage.ts`, `insert/InsertExtras.tsx` |
| **Blank Page**: a whole empty page at the cursor | **Done** (checked in Chromium) | `InsertExtras.tsx`; also in Tell me |
| **Table ▾ ▸ Draw Table**: drag a rectangle on the page to get a table that size, about one column per 3 cm and one row per 0.75 cm. Rows and columns are then added or split with the Table Layout tab | **Done** (checked in Chromium: a 3 × 3 table, 361 px wide). Word draws each line separately; this draws the outline only | `InsertExtras.tsx` (`DrawTableOverlay`), `ribbon/InsertTableMenu.tsx` |
| **Pictures ▾**: This Device…, Online Pictures… | **Done** (existing features, regrouped) | `ribbon/InsertRibbon.tsx` |
| **Shapes ▾**: 40 shapes in Word's groups, with **Recently Used Shapes** (kept in this browser). The groups are Lines (line, arrow, double arrow); Rectangles; Basic Shapes (diamond, parallelogram, trapezoid, pentagon, hexagon, octagon, cross, heart, lightning bolt, can and more); Block Arrows (right, left, up, down, left-right, chevron, pentagon arrow); Flowchart; Stars (4, 5, 6, 8 points); Callouts (rectangle, rounded and oval speech bubbles). Shapes can have a **shadow** | **Done** (checked in Chromium; every shape is checked by unit tests to be well-formed SVG drawn inside its box) | `lib/shapeGeometry.ts`, `lib/drawings.ts`, `insert/DrawingMenus.tsx`; `insertParity.test.ts` |
| **Icons**: about 150 line icons in 15 groups (People, Business, Analytics, Money, Communication, Travel, Technology…), searchable and in any colour; several can be inserted at once. They are inserted as pictures with alt text. The icons ship with the app, so this works offline | **Done** (checked in Chromium) | `insert/IconsDialog.tsx`, `insert/iconSet.ts` (Lucide icons, ISC licence, loaded only when the dialog opens) |
| **SmartArt ▾**: List, Process, Cycle, Hierarchy, Relationship (Venn), Matrix, Pyramid, Timeline. The text is typed one item per line; Tab indents a sub-item (a child box in a Hierarchy). Choose the layout and colour, and change them later with **Edit** | **Done** (checked in Chromium; every layout unit-tested) | `lib/smartArt.ts`, `DrawingDialog.tsx` |
| **Chart ▾** and **Screenshot**. Screenshot asks the browser which window, tab or screen to capture and inserts one frame as a picture | Chart: **Done** (Phase 6). Screenshot: **Done**, but **not tested**: headless Chromium has no screen to share | `InsertExtras.tsx` (`ScreenshotButton`) |
| **Links**: Link, Bookmark, Cross-reference | **Done** (existing dialogs; Cross-reference is now also on the Insert tab) | `ribbon/InsertRibbon.tsx` |
| **Comment** | **Done** (existing command, now on the Insert tab) | |
| **Header, Footer, Page Number** | **Done**: each opens the Header & Footer dialog (Phase 4). Word's galleries of ready-made headers are not copied | |
| **Text Box ▾**: Simple, Sidebar, Banded and Quote | **Done** (checked in Chromium) | `DrawingMenus.tsx` |
| **WordArt ▾**: six styles (fill, outline, shadow). The text shrinks to fit its box. Format WordArt changes the style, colours, size and alignment | **Done** (checked in Chromium) | `lib/drawings.ts` (`wordArtText`) |
| **Drop Cap ▾**: None, Dropped, In Margin | **Done** in the editor (checked in Chromium). **Word and PDF get a normal first letter**; see below | `lib/paragraphFormat.ts` (`--kw-drop-cap`), `Editor.module.css` |
| Signature, Date & Time, Horizontal Line, Equation ▾, Symbol ▾, Emoji | **Done** (existing, regrouped) | |
| Tell me: Insert SmartArt, Insert WordArt, Insert blank page | **Done** | `shortcuts/TellMe.tsx` |
| **Not done**: Stock Images, Online Video and 3D Models | These need an outside licensed service or a 3D viewer. Ask before adding a paid or third-party service | |

### Choices and trade-offs

- **Shapes, SmartArt and WordArt are pictures that remember what they are.** As in Phase 6, each is drawn as SVG from a saved description, so it stays editable here and reaches Word and PDF as a picture. In Word they are not editable shapes or SmartArt. That would need DrawingML and SmartArt XML; ask if Word-editable diagrams matter.
- **Drop caps are not exported.** Word stores a drop cap as a separate framed paragraph. Exporting it needs that conversion, so for now Word and PDF show the paragraph with a normal first letter.
- **Cover pages use fixed text colours,** as Word's do. They are designed for a white page, so in the dark page theme the grey author and date lines look dim on screen.
- **The Insert tab is packed tighter** than the other tabs so that it fits at 1440 px. At narrower widths it still runs off the right edge. Word collapses groups into single buttons there; that responsive behaviour is not built yet.

## Tables, ribbon and dates (after Phase 9)

| Item | Status | Evidence |
|---|---|---|
| New tables use Word's **Table Grid** look: black 1 pt borders and **no bold header**. Tables made earlier keep their bold header row | **Done** (checked in Chromium) | `table/tableDesign.ts`; `tables.test.ts` |
| Word's table handles. **Top left**: click to select the whole table; drag to move it above or below another paragraph. **Bottom right**: drag to resize the whole table (Shift keeps its shape). Undo works for both | **Done** (checked in Chromium, including undo and reload) | `plugins/TableHandlesPlugin.tsx`, `lib/tableLayout.ts` (`scaleTable`) |
| Gridlines on tables without borders are now dashed per side, so they no longer draw over real borders | **Fixed** | `table/tableDom.ts`, `Editor.module.css` |
| Ribbon tabs as in Word: File, Home, Insert, **Design** (styles and themes, page colour, borders, watermark), **Layout** (Margins, Orientation, Size, Columns, Breaks, Line Numbers, Hyphenation, and paragraph indent and spacing in cm and pt), References, Review, View. In a table, the **Table Design** and **Table Layout** tabs appear | **Done** (checked in Chromium) | `ribbon/DesignRibbon.tsx`, `ribbon/LayoutRibbon.tsx`, `ribbon/ParagraphSpacingGroup.tsx`, `ribbon/TableRibbon.tsx` |
| **UK dates (DD/MM/YYYY) by default** everywhere: comments, tracked changes, version history, dashboard, templates, merge fields, Date & Time fields, the `{date}` header and footer field, and Word and PDF export. The Date & Time dialog lists UK formats first. US formats can still be chosen there | **Done** | `lib/dateFormat.ts` (`UK_DATE`, `formatDate`, `formatDateTime`); `dateFormat.test.ts` |
| The proofing language is still **English (United States)** (status bar, spelling) | **Not changed**; ask if it should become English (UK) | |

## Phase 9: Keyboard shortcuts and UI polish

"Checked in Chromium" means a Playwright script drove the dev build in headless Chromium on a cloud VM. Nothing here was checked in Microsoft Word, on a real Mac, or with a screen reader.

| Item | Status | Evidence |
|---|---|---|
| Word shortcuts: Ctrl+B/I/U, Ctrl+E/L/R/J, Ctrl+1/2/5, Ctrl+Shift+> / <, Ctrl+] / [, Ctrl+K, Ctrl+Shift+N, Ctrl+Alt+1/2/3, Ctrl+Enter, Ctrl+Shift+Enter, Shift+F3, Ctrl+F/H/G, Ctrl+P, F7, Ctrl+Alt+M, Ctrl+Alt+F, Ctrl+D, Ctrl+Shift+8 | **Done** (checked in Chromium) | `shortcuts/WordShortcutsPlugin.tsx`, `shortcutList.ts`; `wordShortcuts.test.ts` |
| Mac keys: Cmd for Ctrl, Option for Alt, Cmd+Shift+Z for redo | **Done** (Mac key mapping unit-tested; not run on a Mac) | `lib/platform.ts`, `shortcutKeysFor` |
| Keyboard Shortcuts dialog with search (Ctrl+/, or File ▸ Keyboard Shortcuts) | **Done** (checked in Chromium) | `shortcuts/ShortcutsDialog.tsx` |
| Ctrl+Z / Ctrl+Y still undo and redo the document after clicking a ribbon button | **Done** (checked in Chromium) | `WordShortcutsPlugin.tsx` |
| "Tell me what you want to do" (Alt+Q, or the box after the ribbon tabs): about 60 commands | **Done** (checked in Chromium) | `shortcuts/TellMe.tsx` |
| Mini toolbar after a mouse selection: font, size, grow/shrink, bold, italic, underline, font colour, highlight, styles. It hides when you type, scroll or click away, and does not appear for keyboard selections | **Done** (checked in Chromium) | `plugins/MiniToolbarPlugin.tsx` |
| Right-click menus. **Text:** cut, copy, paste, paste as text, link, font, new comment. **Links:** edit, open, copy, remove. **Commented text:** show comment. **Pictures:** alt text and size, wrap text, delete. **Tables** keep their own menu. Shift+right-click gives the browser's menu, with spelling suggestions | **Done** (checked in Chromium, including undo) | `plugins/ContextMenuPlugin.tsx` |
| "Remove link" on a typed web address now sticks: before, the address was linked again straight away. Removed links are plain text in Word and PDF | **Fixed** | `links/linkActions.ts`; unit test |
| Contextual tabs: **Table** (Phase 2) and a new **Picture Format** tab (wrap, rotate, flip, crop or edit shape/chart, border, alt text and size, caption, delete) | **Done** (checked in Chromium) | `ribbon/PictureRibbon.tsx` |
| Header & Footer contextual tab | **Not done**: headers and footers are edited in a dialog (Phase 4) | |
| Quick Access Toolbar: AutoSave, undo, redo and save status in the title bar | **Already present** | `MainLayout.tsx` |
| View tab. **Read Mode** is now read-only, with an "Edit Document" bar. **Print Layout** and **Web Layout**. **Formatting marks** (¶ and tab arrows; also Ctrl+Shift+8). **Gridlines** for tables without borders. Zoom | **Done** (checked in Chromium; settings kept after reload) | `ribbon/ViewRibbon.tsx`, `Editor.module.css` |
| Side-by-side view (optional) | **Not done** | |
| Keyboard access: every ribbon control, the File menu (arrows, Home/End, Esc, → into Export as), the Navigation pane tabs and its close button, and the account button are real buttons. A visible focus ring everywhere; high-contrast (forced colours) styles | **Done** (checked in Chromium, including forced colours) | `index.css`, `MainLayout.tsx` |

### Choices and trade-offs

- **Some browsers keep some keys.** In a normal Chrome or Edge window, Ctrl+1–8 switch tabs and Ctrl+Shift+N opens a new window, so the page may never see them. (Headless Chromium passed them through, so the shortcuts are tested; a real browser window was not.) The Keyboard Shortcuts dialog marks these keys, and the same commands are on the ribbon and in Tell me.
- **Formatting marks show ¶ and tabs, not spaces.** Word also shows each space as a dot. Here that would mean changing the document's DOM on every key, so spaces are left as they are. The marks and gridlines are screen-only: they are never printed or exported.
- **Read Mode keeps the page layout and makes the text larger.** It does not repaginate into columns like Word's Read Mode. Its larger text had never applied (the stylesheet selector didn't match); that is fixed.
- **The browser's own right-click menu has the spelling suggestions,** so it stays one Shift+right-click away rather than being copied.

Phase 9 limitations:
- **Not tested with a screen reader** (NVDA, JAWS or VoiceOver). Controls have names and roles, and the File menu and right-click menus follow the menu pattern, but this needs a real screen-reader pass.
- **No Playwright suite in the repo yet.** The browser checks are scripts run against the dev server. Adding `@playwright/test` and moving them into CI is a separate piece of work.
- **Already there before Phase 9:** reloading a document that contains a picture logs a React development warning ("flushSync was called from inside a lifecycle method"). It also happens on the commit before Phase 9, and the document loads normally.

## Phase 8: File format fidelity

| Item | Status | Evidence |
|---|---|---|
| Fidelity corpus: 18 small Word files, made by `scripts/generate-docx-fixtures.mjs` with the `docx` library | **Done** | `src/lib/__tests__/fixtures/docx/` |
| Round-trip test for each file: import, check the content, export to Word, import again, check again (and the text is unchanged) | **Done** | `docxFidelity.test.ts` (20 tests) |
| The exported files open in LibreOffice (all 18 converted to PDF; six checked by eye) | **Done** | LibreOffice headless; Word itself not available here |
| Markdown: open `.md` files with their formatting; File ▸ Export as ▸ Markdown (.md) | **Done** | `lib/markdownDocument.ts`; `markdownDocument.test.ts`; browser smoke test |
| File ▸ Export as ▸ Web Page (.html): a standalone page with a small stylesheet | **Done** | `lib/markdownDocument.ts` (`editorStateToHtml`); browser smoke test |
| Large document: 199 pages, 100 pictures. Opens, scrolls, saves and exports within the times below | **Measured** | `scripts/generate-large-docx.mjs`; production build in Chromium |
| `.odt` import/export, `.rtf` import (optional) | **Not done** | |
| "Save a copy as .docx" for free users | **Owner decision** (still Pro-only; not changed) | `MainLayout.tsx`, `EditorView.tsx` |

### Fidelity report

✓ = kept, ✗ = lost. **Import** is opening the Word file; **Export** is KaiWriter's Word file read back in. Each row is checked by `docxFidelity.test.ts`.

| Feature | Import | Export | Notes |
|---|---|---|---|
| Title, Heading 1–3 | ✓ | ✓ | |
| Custom paragraph styles (with their look) | ✓ | ✓ | |
| Quote style | ✓ | ✓ | Its look now comes from the Quote style, not direct formatting |
| Paragraph alignment | ✓ | ✓ | New in this phase (import) |
| Bold, italic, underline, strikethrough, subscript, superscript | ✓ | ✓ | |
| Font, size, colour, highlight, small caps, all caps, character spacing | ✓ | ✓ | New in this phase (import) |
| Multilevel numbered and bulleted lists | ✓ | ✓ | The top level keeps its numbering format; deeper levels use the default sequence (1, a, i) |
| Tables: column widths, merged cells (across and down), shading | ✓ | ✓ | |
| Table header row | ✓ | ✓ | Export fixed in this phase (it came back as bold text) |
| Inline pictures: alt text, size | ✓ | ✓ | Size new in this phase (import); spaces next to a picture no longer lost |
| Floating pictures (square, top and bottom, behind, in front; left/right/centre) | ✓ | ✓ | New in this phase (import) |
| Cropped pictures | ✗ | ✗ | Shown uncropped, squeezed to the cropped size |
| Hyperlinks: web addresses and links to headings (bookmarks) | ✓ | ✓ | Export now uses Word's Hyperlink style instead of direct blue underline |
| Headers and footers, different per section | ✓ | ✓ | |
| Page numbers: start at, "Page X of Y" | ✓ | ✓ | |
| Footnotes | ✓ | ✓ | |
| Table of contents | ✓ | ✓ | Import fixed for TOC fields whose parts share one run |
| Comments with replies | ✓ | ✓ | |
| Tracked changes: insertions, deletions, formatting, paragraph marks (author and date) | ✓ | ✓ | New in this phase (import); they used to be accepted on opening |
| Columns | ✓ | ✓ | |
| Section breaks: next page, continuous, orientation | ✓ | ✓ | |
| Page breaks, and "page break before" | ✓ | ✓ | "Page break before" becomes a page break |
| Paragraph spacing before/after, line spacing, indents | ✓ | ✓ | Spacing and line spacing new in this phase (import) |
| Paragraph borders | ✗ | ✗ | KaiWriter has no paragraph borders; the text is kept |

### Large document

A Word file with 199 pages, 100 different pictures (about 55 KB each) and headings and lists throughout (`node scripts/generate-large-docx.mjs`, 5.6 MB). Measured on 2026-12-07 with the production build (`vite build` + `vite preview`) in headless Chromium, in this cloud container (no GPU). Run twice; ranges show both runs.

| Step | Time |
|---|---|
| Open (File ▸ Open → document saved and editor shown) | 2.5–2.6 s |
| All 199 pages laid out | 2.6–2.7 s from choosing the file |
| Scroll top to bottom (251,000 px in 400 px steps) | 60 fps: frame median 17 ms, 95th percentile 19 ms, worst 42 ms |
| Typing at the top: key to next paint | median 32–40 ms, 95th percentile 190–200 ms |
| Save on this device ("Saved" shown) | 0.9 s after the last key (0.8 s of it is the pause before autosave) |
| Export Markdown / web page | 0.4 s / 0.5 s |
| Export PDF (dialog opened → file saved) | 3.6–4.0 s |
| Export Word (Pro only, so timed in Node with the same code) | 1.7 s; 6.7 MB file |
| Cloud sync | **Not measured**: no Supabase project is reachable from this container |

Fixed on the way:
- Every keystroke serialized the whole document for autosave (about 20 ms with 8 MB of pictures), and the status bar recounted words and re-ran the accessibility check. Autosave now serializes only when it saves, and the status bar waits for a 0.3 s pause. Typing went from a median of 72 ms to 32 ms per key.

Still slow: the 95th percentile (about 0.2 s) is the page layout re-flowing all 199 pages while you type.

### Choices and trade-offs

- **Word import keeps more than mammoth does.** Before mammoth runs, invisible markers are added to the Word XML for what it drops: paragraph format, run format, tracked changes, picture size and layout. They are swapped for real formatting after conversion. The test checks that no marker is ever left in a document.
- **Fixtures are generated, not hand-made.** The script is committed, so the corpus can be rebuilt and extended. Real Word files would be a useful addition: they have quirks the `docx` library doesn't produce.
- **Markdown and web page export are free**, like plain text. Tracked changes are exported as if accepted, and comments are left out.
- **Markdown keeps** headings, bold, italic, strikethrough, inline code, links, pictures, quotes, lists, check lists, horizontal lines and tables. **It drops** page layout, fonts, colours, alignment, comments, footnotes and merged cells; Markdown has no form for them.

Phase 8 limitations:
- **Not checked in Microsoft Word itself.** Files were checked by re-importing them and by rendering them with LibreOffice.
- **Not supported:** cropped pictures and paragraph borders (see the table above).
- **Pictures are still stored inside the document** (8.2 MB of JSON for the large document). Every save writes and uploads the whole document. Storing pictures as separate files is the fix, but it changes storage and sync, so it needs the owner's go-ahead.
- **`.odt` and `.rtf`** were optional and are not done.

## Phase 7: Review and collaboration

| Item | Status | Evidence |
|---|---|---|
| Comments on selected text (Review ▸ New Comment, Ctrl+Alt+M, or the word at the cursor): highlighted in the text, listed in the margin beside their text; replies, edit, resolve and reopen, delete (a thread or one reply) | **Done** | `components/editor/comments/`, `lib/commentThreads.ts`; `commentThreads.test.ts`; browser smoke test |
| Existing document-level comments kept, listed as "Not attached to text" (also threads whose text was deleted); the Comments pane lists threads in document order | **Done** | `CommentsSidebarPlugin.tsx` (`orderThreads`) |
| Comment sync through the existing `kaiwriter_comments` table; replies and quotes need the additive migration (two nullable columns) and fall back to the old columns until it is applied | **Done** (migration **not applied** to any live database) | `supabase/migrations/20261206120000_kaiwriter_comment_threads.sql`, `lib/cloudSync.ts` |
| Comments in Word both ways: ranges, replies and resolved state (`comments.xml`, `commentsExtended.xml`) | **Done** | `lib/exportDocx.ts`, `lib/docxCommentImport.ts`; `comments.test.ts`; exported file read by LibreOffice |
| Track changes: formatting (bold, italic, font, size, colour…; reject restores the old formatting), paragraph splits and joins (¶ marks), Shift+Enter line breaks, inserting and deleting pictures | **Done** | `trackChanges.ts`, `TrackChangesPlugin.tsx`, `TrackedChangeNodes.ts`; `trackChanges.test.ts`; browser smoke test |
| Not tracked, with a notice: table rows, columns and merges (refused while tracking); paragraph formatting (said when Track Changes is turned on) | **Notice** | `table/useTableCommand.ts`, `EditorView.tsx` |
| Tracked formatting and paragraph marks in Word (`w:rPrChange`, paragraph-mark `w:ins`/`w:del`) | **Done** | `exportDocx.ts`; `exportDocx.test.ts` |
| Display for Review: Simple Markup, All Markup, No Markup, Original | **Done** | `review/markupView.ts`, `Editor.module.css`; screenshots checked |
| Compare: this document with a saved version, another document or a file (Word, text, HTML); the result opens as a new document with tracked changes (words, whole paragraphs, formatting, list items, cells of same-shaped tables) | **Done** | `lib/compareDocuments.ts`, `review/CompareDialog.tsx`; `compareDocuments.test.ts`; browser smoke test |
| Combine: another reviser's copy added to this document as tracked changes, keeping this document's own tracked changes and comments | **Done** | `compareDocuments(..., { mode: 'combine' })`; `compareDocuments.test.ts` |
| Accessibility checker: missing alt text (pictures, charts, shapes), empty headings, skipped heading levels, tables without a header row, low contrast text; live pane, go to each finding, fixes for headings and header rows; the status bar indicator uses it | **Done** | `review/accessibility.ts`, `review/AccessibilityPlugin.tsx`; `accessibility.test.ts`; browser smoke test |
| Real-time co-editing | **Future work** (out of scope for this phase) | See below |

Fixed on the way:
- Opening another document from inside the editor (File ▸ Open, or a comparison's "Open it") changed the address but kept showing the old document. Each document now gets a fresh editor.
- Accepting the deletion of a whole paragraph merged the next paragraph into it (a heading after it became a paragraph, or the reverse). The empty paragraph is now removed instead.

### Choices and trade-offs

- **Comments are marks in the text** (`@lexical/mark`), named by the first comment's id. Comment text stays in the comments table, not in the document, so sync and permissions work as before.
- **Paragraph breaks are tracked with an invisible ¶ marker** at the end of the paragraph. Accepting or rejecting it joins the paragraphs, as in Word.
- **Compare and Combine run on this device.** Nothing is sent anywhere. The result is always a new document, so nothing existing is changed.
  - Paragraphs are matched first (identical ones, then the most similar nearby), then compared word by word.
  - Combine compares the other copy with this document's *original* text, as Word does when both copies came from the same original. So your own pending insertions are kept, not treated as missing from the other copy.
- **Contrast** uses the WCAG 2 formula: 4.5:1, or 3:1 for text of 18 pt (14 pt bold) and up. It is checked against the text's highlight, then the table cell, then the page colour.

Phase 7 limitations:
- **Simple and No Markup** show a deleted paragraph break as two paragraphs (the join appears once it is accepted). **Original** shows the current formatting of formatted text, not the old formatting.
- **Paragraph formatting is not tracked:** styles, alignment, indents, spacing and list type.
- **Comparing:**
  - Changes to images, equations and other objects show as a deletion plus an insertion.
  - Table rows or columns that were added or removed are listed in a note, and the revised table is used.
  - Compare results don't carry comments. Combine keeps this document's comments, but not the other copy's.
  - Very large paragraphs (over roughly 2,000 words each side) are shown as replaced rather than compared word by word.
- **Accessibility:**
  - The checker doesn't yet check reading order of floating pictures, link text ("click here"), or language.
  - Contrast is checked only for text with its own font colour (the default colour is assumed readable).
- **Word files:** tracked changes are written to Word (text, formatting, paragraph marks). Reading them back was added in Phase 8.
- **Not checked in Word itself:** the Word files were checked by reading their XML and rendering them with LibreOffice.
- **Supabase migration** `20261206120000_kaiwriter_comment_threads.sql` is additive (two nullable columns) and has **not** been applied to any live database. Until the owner applies it, replies sync as top-level comments, and the editor still shows them as threads on the device that made them.

### Future work: real-time co-editing

Not built in this phase. A likely route:
- `@lexical/yjs` for the document;
- Supabase Realtime (broadcast and presence) as the Yjs provider;
- awareness for remote cursors;
- version history snapshots taken from the shared document.

It needs decisions about access control, storage of the shared document, and offline merges before it is started.

## Phase 6: Insert

| Item | Status | Evidence |
|---|---|---|
| Symbol: recent symbols (Word's defaults until you use others), More Symbols… with Symbols / Special Characters / Emoji tabs, search by name or code (e.g. "2014"), character code shown | **Done** | `insert/SymbolMenu.tsx`, `lib/symbols.ts`; `symbols.test.ts` |
| Emoji picker by group; special characters with Word's shortcuts: non-breaking space (Ctrl+Shift+Space), non-breaking hyphen (Ctrl+Shift+_), © ® ™ (Alt+Ctrl+C/R/T), … (Alt+Ctrl+.), en/em dash (Ctrl(+Alt)+Num −) | **Done** | `SpecialCharactersPlugin.tsx`, `specialCharacterFor` |
| Equation: Insert New Equation (Alt+=) on its own line or in the line of text, Word's built-in equations, a LaTeX editor with structure buttons (fraction, script, root, sum, integral, matrix…) and a live KaTeX preview | **Done** | `insert/EquationNode.ts`, `EquationView.tsx`, `EquationMenu.tsx`, `lib/equationTemplates.ts` |
| Equations in Word as real Office Math (OMML), editable in Word; Word's equations come back as KaiWriter equations | **Done** | `lib/equations.ts` (`mathmlToOmml`, `ommlToLatex`); `equations.test.ts` round trip |
| Equations in PDF: display equations as vector drawings (MathJax SVG); inline equations as Unicode text | **Done** | `lib/equationRender.ts`; PDF checked as an image |
| Date & Time: Word's formats, "Update automatically" as a field that stays current on screen; Word `DATE`/`TIME` fields both ways | **Done** | `DateFieldNode.ts`, `DateTimeDialog.tsx`, `lib/dateFormat.ts`; `dateFormat.test.ts` |
| Horizontal Line | **Done** | `INSERT_LINE_COMMAND` |
| Shapes (rectangle, rounded rectangle, oval, triangle, line, arrow) and Text Box: fill, outline colour and weight, text with colour, size, bold and alignment; float with text wrapped round them (or in front of or behind text, where they can be dragged), resize (redrawn at the new size), rotate, flip; Format Shape from the picture toolbar or by double-click | **Done** | `lib/drawings.ts`, `insert/DrawingPlugin.tsx`, `DrawingDialog.tsx`, `DrawingMenus.tsx`; `drawings.test.ts`; browser smoke test |
| Charts: column, bar, line, pie from an editable data table (up to 24 categories and 6 series), title and legend | **Done** | `lib/drawings.ts` (`chartBody`); browser smoke test; Word and PDF rendered as images |
| Embedded files / OLE objects | **Not implemented** | Optional in the prompt |

Fixed on the way: in Word export, pictures that wrap text could overlap each other; they now ask Word not to (`allowOverlap="0"`).

### Choices and trade-offs

- **Equations are stored as LaTeX.** KaTeX (MIT) draws them in the editor and converts them to MathML; KaiWriter turns MathML into OMML for Word. MathJax (Apache-2.0) draws them as SVG for the PDF, because pdfmake has no math support. Both load only when a document has equations.
- **Shapes, text boxes and charts are pictures with a description.** The description (shape, colours, text, chart data) is kept in the document and the picture is drawn from it as SVG. They therefore reuse everything pictures already do (wrap, move, resize, rotate, alt text, caption), and stay editable in KaiWriter.
  - Word and PDF receive a sharp PNG (drawn at twice the size), **not** a Word shape, text box or chart. In Word they look right but their text and data cannot be edited there.
  - A Word file's own shapes, text boxes and charts are not imported as editable KaiWriter drawings (this was not changed in Phase 6).
- **Alt text** is written from the drawing ("Oval: Start here"; charts list their data) unless you change it yourself.

Phase 6 limitations:
- **Inline equations in the PDF** are plain Unicode text (e.g. "x² + 1"), not typeset.
- **Text in a shape** is one style per shape (no mixed bold or colour) and is not checked for spelling. Text that does not fit is cut off at the shape's edge rather than growing the shape.
- **Charts** have no axis titles, data labels (except pie percentages), stacked or 3-D types, and are not Word charts.
- **Two pictures floated on consecutive empty lines** sit side by side in the editor and in Word, but LibreOffice draws them on top of each other.
- **Not checked in Word itself:** Word files were checked by reading their XML, importing them back and rendering them with LibreOffice.

## Phase 5: References

| Item | Status | Evidence |
|---|---|---|
| References tab: Table of Contents (Heading 1–3, 1–2 or 1 only), Update Table (page numbers only, or the entire table), Insert Footnote (Ctrl/⌘+Alt+F), Insert Endnote (Ctrl/⌘+Alt+D), Next/Previous note, Convert all, Insert Caption, Cross-reference, Bookmark | **Done** | `ribbon/ReferencesRibbon.tsx`, `components/editor/references/`; browser smoke test with no console errors |
| Table of contents from headings, with page numbers from the page layout; entries are links; "Update Table…" on the table itself; Remove | **Done** | `ReferencesPlugin.tsx` (`INSERT_TOC_COMMAND`, `UPDATE_TOC_COMMAND`); browser: "Introduction 1", "Methods 1" |
| Footnotes and endnotes: numbered by document order (1, 2, 3; endnotes i, ii, iii); written in a pop-up at the mark; footnotes print at the foot of their page in Print Layout (room is kept so text never runs into them); endnotes after the text; convert one or all between kinds | **Done** | `NoteNode`, `PageNotes.tsx`, `lib/pagination.ts` (`FlowBlock.notes`); browser |
| Captions (Figure, Table, Equation) numbered automatically; Insert Cross-reference to a heading, bookmark, caption (entire caption, label and number, number) or note, or the page it is on; refs stay current as numbers change; a deleted target shows "Error! Reference source not found." as in Word | **Done** | `CaptionNumberNode`, `CrossRefNode`, `lib/references.ts`; `references.test.ts` |
| Bookmarks: Insert ▸ Bookmark (in Insert and References), name checks as Word's, list, Go To, Delete; a name reused moves the bookmark | **Done** | `BookmarkDialog`; browser |
| Word export: a real TOC field (Word refreshes it on open), `SEQ` captions, `REF`/`PAGEREF`/`NOTEREF` cross-references with hidden `_Ref…` bookmarks, Word footnotes and endnotes, bookmarks; last results kept, so the file reads right before fields update | **Done** | `lib/exportDocx.ts`; tests read `document.xml`, `footnotes.xml`, `endnotes.xml`, `settings.xml`; LibreOffice render: "See Figure 1 and Introduction on page 1, note 2" |
| Word import: TOC fields, SEQ, REF/PAGEREF/NOTEREF (from KaiWriter or from Word's own complex fields), footnotes, endnotes and bookmarks become KaiWriter references, tied to their targets | **Done** | `lib/docxReferenceImport.ts`; round-trip test (ids, targets, kinds kept); Word complex-field test |
| PDF: footnotes at the foot of the page their mark is on, endnotes after the text, table of contents and "page N" references with real page numbers, caption and note numbers, links to targets | **Done** | `lib/pdfReferences.ts`, `exportPdf.ts`; `references.test.ts`; pages checked as images |
| Citations and bibliography | **Not implemented** | Optional in the prompt; left for a later phase |

Fixed on the way: Word export gave every bookmark the same id, so in Word only the first heading link or bookmark worked. Ids are now unique (`renumberBookmarks`).

### Choices and trade-offs

- **Numbers are never stored.** Footnote, endnote and caption numbers come from document order whenever they are shown (editor, Word, PDF), so moving or deleting one renumbers the rest, as in Word. Cross-references keep their last text so a Word file reads correctly before its fields update.
- **Word fields.** The docx library has no multi-paragraph field, so the TOC is written with marker runs that are swapped for Word field characters after the file is built. The file asks Word to update fields when opened (`updateFields`): Word then shows "This document contains fields that may refer to other files. Do you want to update the fields in this document?". Answer Yes to refresh page numbers.
- **Word import** follows the Phase 4 approach: fields become invisible markers before mammoth (which drops field results), and mammoth's footnote list and bookmarks become markers in its HTML. Markers turn into reference nodes in the editor state.
- **PDF footnotes.** pdfmake draws footers during layout, and only says which page each block is on afterwards. So the PDF is laid out, then laid out again using the pages found, until they stop changing (at most four layouts, only for documents with footnotes, a TOC or page references). The same pages give the TOC and "page N" references their real numbers.
  - Cost: export takes up to a few times longer for those documents. Every page keeps room at its foot for the most footnotes any page has.

Phase 5 limitations:
- **Note text** is plain text (line breaks kept); bold, italic or links inside a note are not.
- **Bookmarks are points**, not ranges. A Word cross-reference showing a bookmark's text shows nothing after Word updates it. KaiWriter shows the bookmark's paragraph.
- **On screen, endnotes** sit on the last page and can run past its foot if they are very long. **Footnotes in a paragraph split over two pages** show on the page where the paragraph starts. The PDF places them by where the mark is.
- **Page numbers in references and the TOC** are physical page numbers in the PDF. They ignore section number formats such as i, ii, iii or "start at".
- **Captions** have Figure, Table and Equation labels only: no custom labels, chapter numbers or Table of Figures.
- **Spell-check marks** may appear beside note marks and cross-references.
- **Not checked in Word itself:** the Word files are checked by reading their XML, importing them back and rendering them with LibreOffice.

## Phase 4: Page layout and print

| Item | Status | Evidence |
|---|---|---|
| Print Layout: separate pages with gaps; text flows between pages (blocks move whole, headings keep with next, paragraphs split between lines with widow/orphan control, lists between items, tables between rows); manual page breaks; Web Layout keeps the continuous view | **Done** | `plugins/PaginationPlugin.tsx`, `lib/pagination.ts`; unit tests; browser: 102-page document, 24 ms median key-to-screen (headless Chromium), same as Web Layout |
| Headers and footers: left/centre/right text with fields (page, pages, title, date), a picture such as a logo, different first page, different odd/even, page number formats (1, i, I, a, A), start at; shown on every page; Word (first/even/default headers, fields, `pgNumType`) and PDF; read back from Word | **Done** | `HeaderFooterDialog.tsx`, `PageHeaderFooter.tsx`; tests inspecting `document.xml` and header parts |
| More paper (A5, Executive), Moderate and custom margins (in or cm); Word page size, orientation and margins read on import | **Done** | `lib/pageSetup.ts`, `lib/docxPageImport.ts`; unit tests |
| Page colour, page borders (single, double, dashed, dotted; width, colour), watermark (preset or custom text, diagonal or horizontal, colour; or a washed-out picture), line numbers (continuous or per page), hyphenation | **Done** | `ribbon/PageBackgroundMenus.tsx`; `pageBackground.test.ts`; Word: background, `pgBorders`, VML text watermark / behind-text picture in each header, `lnNumType`, `autoHyphenation`, all read back; PDF draws colour, border and watermark; LibreOffice render checked |
| Section breaks (next page, continuous) with their own paper, orientation, margins, columns, headers/footers (or linked to previous) and numbering (continue or restart); ribbon and Header & Footer dialog act on the caret's section | **Done** | `lib/sections.ts`, `nodes/SectionBreakNode.ts`, `sections/`; `sections.test.ts`; browser: per-section headers "Main 1, Main 2, Appendix A, Appendix B" |
| Columns: one, two, three, left, right, line between, spacing; column break (Ctrl/⌘+Shift+Enter) | **Done** | `ribbon/SectionMenus.tsx`; Word `w:cols` (with per-column widths for left/right) and column breaks both ways; PDF snaking columns |
| Sections and columns in Word both ways (one Word section per section; section and column breaks kept in place on import) | **Done** | `docxPageImport.ts` (markers survive mammoth); round-trip tests |
| Horizontal ruler: drag first-line, hanging, left and right indents; tab stops (left, centre, right, decimal) by click, drag to move, drag off to remove; Tabs dialog with leaders (dots, hyphens, underscores); snaps to 1/16 in (Alt for free) | **Done** | `components/editor/ruler/`; browser: centre tab centres "Middle" at 3 in, right tab ends "12.50" at 5 in, dot leader drawn, indent kept after reload |
| Vertical ruler beside the caret's page (Print Layout); View ▸ Ruler hides both | **Done** | `ruler/VerticalRuler.tsx`; browser |
| Real tab characters laid out to the paragraph's stops (Word's half-inch defaults after them); Enter carries the paragraph format, tab stops included | **Done** | `ruler/TabStopsPlugin.tsx`, `ParagraphFormatPlugin.tsx`; `tabStops.test.ts` |
| Tab stops, indents and tabs in Word both ways; tab stops in PDF | **Done** | `docxParagraphImport.ts`, `pdfTabs.ts`; round-trip test; editor, PDF and LibreOffice render of the Word file agree |
| Print and Export as PDF share one dialog with a preview of the actual PDF; all pages, current page or a range ("1-3, 5, 8-"); include tracked changes as markup; include open comments (listed at the end); Ctrl/⌘+P | **Done** | `print/PrintDialog.tsx`, `lib/pdfPreview.ts`, `lib/pageRange.ts`; `printOptions.test.ts`; browser: range "2" saves a 1-page PDF containing page 2's text |

### Choices and trade-offs

- **Paged layout.** Two options were tried:
  - *Split the content into page containers.* This breaks Lexical's single editable root, selection across pages and undo.
  - *CSS paged media.* Browsers only apply it when printing, not on screen.

  Chosen instead: measure each block's lines in the one Lexical root and insert the page gaps as a generated style sheet. The document and Lexical's DOM are unchanged. Re-flow waits for a pause in typing. On a 102-page document, typing latency equals Web Layout (24 ms median).
  - Cost: during a burst of typing, pages re-flow a moment later rather than on every key.
- **Columns in the editor** use CSS multi-column on the root, with blocks outside column sections spanning all columns. This avoids moving nodes into column containers, which would break selection.
- **Word import markers.** mammoth drops section breaks, column breaks, tab stops, indents and tab characters. Before conversion they are written into `document.xml` as invisible marker text, then swapped back in the editor state. No extra DOCX parser is needed.
- **PDF tabs.** pdfmake has no tabs and can't measure text while the document is described. A tabbed line becomes columns at its stops, sized from a character-width estimate.
  - Cost: leaders and centred pieces can sit a few points off where Word puts them. A line too long for its stops falls back to spaces.
- **Print Preview** is the real PDF, drawn by pdf.js, so it can't differ from the export.
  - **Page ranges** are copied out of the full PDF with pdf-lib, so "Page 3 of 10" stays as in the whole document, as Word prints a range.
  - **Printing** sends the pages as pictures at about 216 dpi through a hidden frame. This behaves the same in every browser, including Safari, which doesn't print PDFs in frames reliably.
  - Cost: printed text is not vector. For vector output, save the PDF and print it from a PDF reader.
  - Both libraries are pinned (pdfjs-dist 4.10.38, pdf-lib 1.17.1) and load only when the dialog opens (≈274 kB gzipped, plus the pdf.js worker).

Phase 4 limitations:
- **Editor page geometry:** the editor draws every page with the first section's paper and margins. Word and PDF output use each section's own geometry, so a landscape section shows as portrait pages on screen.
- **Column count in the editor:** the editor shows one column count at a time (the first column section's). Left/right columns show as equal columns there; Word and PDF get the true widths.
- **Column sections on screen:** a column section moves between pages as one unit in the editor. PDF does not balance columns at a continuous section break.
- **Line numbers and hyphenation:** both are in the editor and Word but not in the PDF (pdfmake supports neither). Lines inside columns are not numbered on screen.
- **Rich headers:** headers and footers hold text, fields and one picture each. Tables in headers are not supported.
- **Comments:** comments are document-level (not attached to text), so the PDF lists them at the end rather than in margin balloons. Resolved comments are left out.
- **Current page:** "Current page" uses the editor's page number. Editor and PDF pagination can differ slightly on long documents.
- **Not checked in Word itself:** the Word files are checked by reading their XML, importing them back and rendering them with LibreOffice, not by opening them in Word.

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
