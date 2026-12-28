/**
 * KaiAcademy feature registry: every KaiWriter feature the learning centre may
 * teach, where it lives in the app, and the automated tests that check it.
 *
 * Rules (KaiAcademy brief §2):
 * - Only list a feature as `available` when it is in the app and has tests.
 * - `experimental` features work but are new or limited; lessons must say so.
 * - `planned` features are not in the app; no lesson may teach them.
 * - `where` uses the app's real menu, tab and button names.
 * `tests` are paths from the repository root; a unit test checks they exist.
 */
export type FeatureStatus = 'available' | 'experimental' | 'planned';

export const FEATURE_MODULES = [
  'Dashboard and files', 'Documents', 'Tables', 'Pictures', 'Proofreading', 'Kai AI',
  'KaiStudio design', 'Brand Studio', 'KaiPresent', 'Calendar', 'Reading and PDFs', 'Accessibility', 'Shortcuts',
] as const;
export type FeatureModule = (typeof FEATURE_MODULES)[number];

export interface Feature {
  id: string;
  name: string;
  module: FeatureModule;
  status: FeatureStatus;
  /** How to reach it, in the app's own words. */
  where: string;
  /** What it does, in one plain sentence. */
  summary: string;
  /** Verified keyboard shortcut (from the Keyboard Shortcuts list), when there is one. */
  shortcut?: string;
  /** Extra words people might search with. */
  keywords?: string;
  /** Works with no internet connection. */
  offline: boolean;
  /** Automated tests that check it (repository-relative paths). */
  tests: string[];
  /** For experimental or planned features: what is missing. */
  limits?: string;
  /** Set when the feature exists but is switched off in this edition or on this kind of device: why. */
  unavailable?: string;
}

const L = 'src/lib/__tests__/';
const E = 'e2e/real-world.e2e.mjs';
const ED = 'src/components/editor/__tests__/';

export const FEATURES: Feature[] = [
  // Dashboard and files
  { id: 'dashboard', name: 'Dashboard', module: 'Dashboard and files', status: 'available', where: 'The first screen after opening KaiWriter', summary: 'Your documents, folders, templates and the side panel with every app area.', keywords: 'home start screen', offline: true, tests: [L + 'navigationPanels.test.tsx', E] },
  { id: 'side-panel-position', name: 'Move the side panel', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ side panel ▸ Panel position', summary: 'Put the side panel on the left, right, top or bottom; it stays there after a reload.', keywords: 'sidebar orientation', offline: true, tests: [L + 'resizablePanel.test.tsx', E] },
  { id: 'blank-document', name: 'New blank document', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ Blank document', summary: 'Starts an empty document that saves on this device as you type.', keywords: 'create new document', offline: true, tests: [L + 'documentStore.test.ts', E] },
  { id: 'document-templates', name: 'Document templates', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ Start from a template, or Browse templates', summary: 'Ready-made letters, CVs, invoices, reports, forms, calendars and more, fully editable.', keywords: 'template invoice cv letter form', offline: true, tests: [L + 'templateCatalog.test.ts', 'src/data/templates/designed/__tests__/designedTemplates.test.ts', 'src/data/templates/designed/__tests__/forms.test.ts'] },
  { id: 'open-files', name: 'Open a file', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ Open', summary: 'Opens Word (.docx and .doc), PDF, RTF, Markdown, text, spreadsheets, emails and more.', keywords: 'import load word pdf', offline: true, tests: [L + 'openAnyFile.test.ts', L + 'readerFormats.test.ts', L + 'wordBinary.test.ts'] },
  { id: 'file-safety', name: 'File safety check', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ File safety', summary: 'Checks files for programs, damage and risky content before opening them.', keywords: 'virus security', offline: true, tests: [L + 'fileSafety.test.ts'] },
  { id: 'folders', name: 'Folders', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ Folders ▸ New folder', summary: 'Group documents in folders, move them in and out, rename and delete folders.', keywords: 'organise organize', offline: true, tests: [L + 'folderStore.test.ts'] },
  { id: 'search-documents', name: 'Search all documents', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ Search all documents (Ctrl+K)', summary: 'Finds documents and templates by name and by the words inside them.', keywords: 'find document', offline: true, tests: [L + 'searchStore.test.ts'] },
  { id: 'trash', name: 'Trash and restore', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ Trash', summary: 'Deleted documents wait in Trash until you restore them or delete them permanently.', keywords: 'recycle bin undelete recover', offline: true, tests: [L + 'documentStore.test.ts'] },
  { id: 'backups', name: 'Backups', module: 'Dashboard and files', status: 'available', where: 'Settings ▸ Workspace & backups ▸ Export protected backup / Restore backup', summary: 'A password-protected backup file of everything, and restoring from it.', keywords: 'back up recover restore', offline: true, tests: [L + 'protectedBackup.test.ts', L + 'recoveryStore.test.ts', L + 'largeRecovery.test.ts'] },
  { id: 'travel-mode', name: 'Travel mode', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ Travel mode', summary: 'Carry your documents on a flash disk in a password-locked file.', keywords: 'usb flash drive portable', offline: true, tests: [L + 'travelMode.test.ts', L + 'portableDocument.test.ts'] },
  { id: 'business-library', name: 'Business library', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ Business library', summary: 'Reusable company details, clients and saved templates.', keywords: 'company clients details', offline: true, tests: [L + 'businessCompatibility.test.ts'] },

  { id: 'bin-cleanup', name: 'Bin clean-up', module: 'Dashboard and files', status: 'available', where: 'Dashboard ▸ Trash ▸ Check for cache, clutter and dead files', summary: 'Finds empty documents, old saved versions and cached files, and removes only what you tick and confirm.', keywords: 'clean clutter cache tidy space storage', offline: true, tests: [L + 'binCleanup.test.ts', E] },

  // Documents
  { id: 'quote-proposal', name: 'Quotation to proposal', module: 'Documents', status: 'available', where: 'Dashboard ▸ Open ▸ a KaiInvoice .kaiquote.json file', summary: 'A KaiInvoice quotation opens as a proposal with its exact figures, and [brackets] for what the quotation does not hold.', keywords: 'quote quotation estimate proposal kaiinvoice tender', offline: true, tests: [L + 'proposalFromQuote.test.ts', E] },
  { id: 'save-word', name: 'Save as a Word document', module: 'Documents', status: 'available', where: 'Document ▸ Save, or File ▸ Save Word document (.docx)…', summary: 'Saves a .docx file to your device that opens in Microsoft Word.', keywords: 'download docx export word', offline: true, tests: [L + 'docxFidelity.test.ts', L + 'genuineWord.test.ts', L + 'wordWorkflow.test.ts'] },
  { id: 'send-export', name: 'Send and export', module: 'Documents', status: 'available', where: 'Document ▸ Send', summary: 'Prepares the document as PDF, Word and pictures, ready to email or share.', keywords: 'email share pdf attach', offline: true, tests: ['src/lib/sendExport/__tests__/attachments.test.ts', L + 'shareFile.test.ts', E] },
  { id: 'print', name: 'Print with preview', module: 'Documents', status: 'available', where: 'Document ▸ Print', summary: 'Print preview, page range and PDF options.', shortcut: 'Ctrl+P', keywords: 'printer pdf', offline: true, tests: [L + 'printOptions.test.ts', L + 'pdfPagination.test.ts'] },
  { id: 'text-formatting', name: 'Text formatting', module: 'Documents', status: 'available', where: 'Home tab ▸ Font', summary: 'Fonts, size, bold, italic, underline, colour, highlight and more.', shortcut: 'Ctrl+B', keywords: 'bold italic font colour color size', offline: true, tests: [L + 'exportHomeFormatting.test.ts', L + 'fontSizeSelection.test.tsx'] },
  { id: 'styles', name: 'Styles', module: 'Documents', status: 'available', where: 'Home tab ▸ Styles', summary: 'Headings, Title, Quote and your own styles, kept in the document and in Word.', shortcut: 'Ctrl+Alt+1', keywords: 'heading style', offline: true, tests: [L + 'styles.test.ts'] },
  { id: 'lists', name: 'Bulleted and numbered lists', module: 'Documents', status: 'available', where: 'Home tab ▸ Paragraph ▸ Bullet list / Numbered list', summary: 'Lists with different bullets and numbering, restart and continue.', keywords: 'bullets numbering', offline: true, tests: [L + 'docxFidelity.test.ts'] },
  { id: 'paragraph-spacing', name: 'Alignment and line spacing', module: 'Documents', status: 'available', where: 'Home tab ▸ Paragraph', summary: 'Left, centre, right and justified text, indents and line spacing.', shortcut: 'Ctrl+E', keywords: 'align centre center justify indent', offline: true, tests: [L + 'paragraphFormat.test.ts'] },
  { id: 'find-replace', name: 'Find and replace', module: 'Documents', status: 'available', where: 'Home tab ▸ Editing ▸ Find / Replace / Go To', summary: 'Find words, replace them, and go to a page, heading, table or picture.', shortcut: 'Ctrl+H', keywords: 'search replace go to', offline: true, tests: [L + 'findReplace.test.ts'] },
  { id: 'page-setup', name: 'Margins, orientation and paper size', module: 'Documents', status: 'available', where: 'Layout tab ▸ Page Setup', summary: 'Margins, portrait or landscape, paper size, columns and breaks.', keywords: 'landscape portrait a4 letter margin', offline: true, tests: [L + 'layoutTab.test.ts', L + 'sections.test.ts'] },
  { id: 'headers-footers', name: 'Headers, footers and page numbers', module: 'Documents', status: 'available', where: 'Insert tab ▸ Header and footer', summary: 'Headers and footers, page numbers, different first and odd/even pages.', keywords: 'page number footer header', offline: true, tests: [L + 'headerFooter.test.ts'] },
  { id: 'page-design', name: 'Page colour, borders and watermark', module: 'Documents', status: 'available', where: 'Design tab ▸ Page Color / Page Borders / Watermark', summary: 'Document themes, page colour, page borders and a watermark such as DRAFT.', keywords: 'watermark draft border background', offline: true, tests: [L + 'designTab.test.ts'] },
  { id: 'references', name: 'Table of contents, footnotes and captions', module: 'Documents', status: 'available', where: 'References tab', summary: 'Table of contents, footnotes, endnotes, captions, cross-references and bookmarks.', shortcut: 'Ctrl+Alt+F', keywords: 'toc contents footnote caption bookmark', offline: true, tests: [L + 'references.test.ts'] },
  { id: 'equations', name: 'Equations', module: 'Documents', status: 'available', where: 'Insert tab, or Alt+=', summary: 'Maths equations that go to Word and PDF.', shortcut: 'Alt+=', keywords: 'maths math formula', offline: true, tests: [L + 'equations.test.ts', L + 'equationCalc.test.ts'] },
  { id: 'shapes', name: 'Shapes, text boxes and icons', module: 'Documents', status: 'available', where: 'Insert tab ▸ Illustrations', summary: 'Shapes, text boxes, diagrams and icons inside the document.', keywords: 'drawing shape textbox icon smartart', offline: true, tests: [L + 'insertParity.test.ts', L + 'drawingLines.test.ts'] },
  { id: 'mail-merge', name: 'Mail merge', module: 'Documents', status: 'available', where: 'Mailings tab', summary: 'Merge fields filled from a list to make many letters at once.', keywords: 'merge letters labels', offline: true, tests: [L + 'mailingsTab.test.ts', L + 'mergeFieldWorkflow.test.ts'] },
  { id: 'track-changes', name: 'Track changes', module: 'Documents', status: 'available', where: 'Review tab ▸ Tracking', summary: 'Record edits, then accept or reject them one by one or all at once.', keywords: 'revisions markup accept reject', offline: true, tests: [ED + 'trackChanges.test.ts', L + 'wordReview.test.ts'] },
  { id: 'comments', name: 'Comments', module: 'Documents', status: 'available', where: 'Review tab ▸ Comments', summary: 'Comment on selected text, reply and resolve; comments go to Word.', shortcut: 'Ctrl+Alt+M', keywords: 'note remark', offline: true, tests: [L + 'commentThreads.test.ts'] },
  { id: 'compare', name: 'Compare documents', module: 'Documents', status: 'available', where: 'Review tab ▸ Compare', summary: 'Shows what changed between two versions of a document.', keywords: 'difference versions diff', offline: true, tests: [L + 'compareDocuments.test.ts', L + 'wordDiff.test.ts'] },
  { id: 'signature', name: 'Signatures', module: 'Documents', status: 'available', where: 'Dashboard ▸ Add your signature', summary: 'Draw or upload a signature and place it in documents and PDFs.', keywords: 'sign autograph', offline: true, tests: [L + 'savedSignatures.test.tsx', L + 'signaturePosition.test.ts'] },
  { id: 'convert', name: 'Convert to another format', module: 'Documents', status: 'available', where: 'Document ▸ Convert', summary: 'Saves a copy as PDF, Markdown, HTML, RTF or plain text.', keywords: 'export markdown html rtf txt', offline: true, tests: [L + 'documentConversion.test.ts', L + 'markdownDocument.test.ts', L + 'rtfDocument.test.ts'] },
  { id: 'offline', name: 'Working offline', module: 'Documents', status: 'available', where: 'Everywhere: documents save on this device', summary: 'Write, add photos, save and export with no internet connection.', keywords: 'no internet offline local', offline: true, tests: [L + 'localOnly.test.tsx', L + 'pwa.test.ts', E] },

  // Tables
  { id: 'insert-table', name: 'Insert a table', module: 'Tables', status: 'available', where: 'Insert tab ▸ Table', summary: 'Pick the number of rows and columns, draw a table, or turn text into a table.', keywords: 'grid rows columns create table', offline: true, tests: [L + 'tablePickerLogic.test.ts', E] },
  { id: 'table-design', name: 'Table styles, shading and borders', module: 'Tables', status: 'available', where: 'Table Design tab (shown while the cursor is in a table)', summary: 'Ready-made table styles, cell colour, line style, weight and the Border Painter.', keywords: 'table style colour border shading', offline: true, tests: [L + 'tableWordLook.test.ts', E] },
  { id: 'table-layout', name: 'Rows, columns, merge and size', module: 'Tables', status: 'available', where: 'Table Layout tab (shown while the cursor is in a table)', summary: 'Insert rows and columns, merge and split cells, set sizes, align and sort.', keywords: 'add row column merge split width height', offline: true, tests: [L + 'tableAlignExport.test.ts', ED + 'tableSplitConvert.test.ts'] },
  { id: 'delete-table', name: 'Delete a table or part of it', module: 'Tables', status: 'available', where: 'Table Layout tab ▸ Delete ▸ Delete Columns / Delete Rows / Delete Table / Clear Cell Text', summary: 'Removes columns, rows, the whole table, or just the text in the selected cells.', keywords: 'remove table get rid of table erase clear cells', offline: true, tests: [ED + 'tableDelete.test.ts', E] },
  { id: 'table-formula', name: 'Table formulas', module: 'Tables', status: 'available', where: 'Table Layout tab ▸ Data ▸ Formula', summary: 'Sums and other formulas in table cells, kept as Word fields.', keywords: 'sum total calculate', offline: true, tests: [L + 'tableFormula.test.ts', L + 'tableFormulaField.test.ts'] },
  { id: 'table-pages', name: 'Tables across pages', module: 'Tables', status: 'available', where: 'Happens automatically', summary: 'Long tables break cleanly between rows onto the next page, as in Word.', keywords: 'page break long table', offline: true, tests: [E] },
  { id: 'table-paste', name: 'Paste a table keeping its look', module: 'Tables', status: 'available', where: 'Paste ▸ Keep Source Formatting', summary: 'A copied table keeps its colours, lines and column widths.', keywords: 'copy paste formatting', offline: true, tests: [L + 'paste.test.ts', E] },

  // Pictures
  { id: 'insert-picture', name: 'Insert pictures', module: 'Pictures', status: 'available', where: 'Insert tab ▸ Tables and pictures ▸ Picture', summary: 'Add photos in JPEG, PNG, WebP, GIF, HEIC, TIFF and camera RAW (DNG) formats.', keywords: 'image photo jpg png heic', offline: true, tests: [L + 'imageImport.test.ts', E] },
  { id: 'picture-format', name: 'Picture tools', module: 'Pictures', status: 'available', where: 'Picture tab, or right-click a picture', summary: 'Crop, resize, wrap text, borders and the picture menu.', keywords: 'crop resize wrap image', offline: true, tests: [L + 'pictureFormat.test.ts', 'src/components/editor/nodes/__tests__/imageCrop.test.ts'] },
  { id: 'take-photo', name: 'Take Photo and Scan Document', module: 'Pictures', status: 'available', where: 'Insert tab ▸ Take Photo / Scan Document', summary: 'Use the device camera to add a photo or a cleaned-up scan of a page.', keywords: 'camera scanner', offline: true, tests: [L + 'documentScan.test.ts'] },
  { id: 'ocr', name: 'Read scans as text (OCR)', module: 'Pictures', status: 'available', where: 'Dashboard ▸ Scan to text', summary: 'Turns a photographed or scanned page into editable text on this device.', keywords: 'ocr scan text recognition', offline: true, tests: [L + 'documentOcr.test.ts'] },

  // Proofreading
  { id: 'spelling-grammar', name: 'Spelling and grammar', module: 'Proofreading', status: 'available', where: 'Review tab ▸ Proofing ▸ Spelling & Grammar (F7)', summary: 'Mistakes are underlined as you type; click one to fix it. Works offline.', shortcut: 'F7', keywords: 'spell check grammar proofread kaiproofread', offline: true, tests: [L + 'liveProofreading.test.tsx', L + 'grammarRules.test.ts', L + 'proofreadBenchmark.test.ts', E] },
  { id: 'clarity-tone', name: 'Clarity and tone', module: 'Proofreading', status: 'available', where: 'Review tab ▸ Writing Suggestions', summary: 'Suggestions for wordy, unclear or too casual sentences.', keywords: 'style tone wordy formal', offline: true, tests: [L + 'clarityTone.test.ts'] },
  { id: 'thesaurus', name: 'Thesaurus', module: 'Proofreading', status: 'available', where: 'Review tab ▸ Thesaurus', summary: 'Words with a similar meaning.', shortcut: 'Shift+F7', keywords: 'synonym similar word', offline: true, tests: [L + 'kaiLexicon.test.ts'] },
  { id: 'word-count', name: 'Word count and readability', module: 'Proofreading', status: 'available', where: 'Review tab ▸ Word Count', summary: 'Words, characters and how easy the text is to read.', shortcut: 'Ctrl+Shift+G', keywords: 'count characters readability', offline: true, tests: [L + 'readability.test.ts'] },
  { id: 'english-variants', name: 'UK and US English', module: 'Proofreading', status: 'available', where: 'Settings ▸ language', summary: 'Checks spelling in UK or US English.', keywords: 'british american spelling language', offline: true, tests: [L + 'englishVariants.test.ts'] },
  { id: 'autocorrect', name: 'AutoCorrect', module: 'Proofreading', status: 'available', where: 'Review tab ▸ AutoCorrect Options', summary: 'Fixes common typing slips as you type.', keywords: 'auto correct typo', offline: true, tests: [L + 'autoCorrect.test.ts', L + 'autoFormat.test.ts'] },
  { id: 'accessibility-checker', name: 'Check Accessibility', module: 'Accessibility', status: 'available', where: 'Review tab ▸ Check Accessibility', summary: 'Finds missing picture descriptions, headings out of order and other problems.', keywords: 'alt text screen reader', offline: true, tests: [ED + 'accessibility.test.ts'] },

  // Kai AI
  { id: 'kai-assist', name: 'Kai Assist rewrite', module: 'Kai AI', status: 'experimental', where: 'Review tab ▸ Kai Assist', summary: 'Rewrites the selected text with an AI service you choose to turn on.', keywords: 'ai rewrite improve', offline: false, tests: [L + 'aiRewrite.test.ts', L + 'rewriteCore.test.ts'], limits: 'Needs an internet connection and an AI service set up in settings; nothing is sent until you turn it on. Suggestions must be checked.' },

  { id: 'ai-routing', name: 'Where your text goes', module: 'Kai AI', status: 'available', where: 'Settings ▸ Where your text goes · Kai AI', summary: 'Shows where each kind of help runs, and one daily limit for all AI requests.', keywords: 'privacy private data ai send local device', offline: true, tests: [L + 'kaiAIRouting.test.ts', E] },

  // KaiStudio
  { id: 'kaistudio', name: 'KaiStudio design canvas', module: 'KaiStudio design', status: 'available', where: 'Brand Studio ▸ design workspace', summary: 'Design posters, cards and graphics with shapes, text, layers and effects.', keywords: 'graphic design poster canvas', offline: true, tests: [L + 'kaistudioEngine.test.ts', L + 'kaistudioWorkspace.test.ts', L + 'kaistudioLayers.test.ts'] },
  { id: 'kaistudio-style', name: 'Colours, gradients and effects', module: 'KaiStudio design', status: 'available', where: 'KaiStudio ▸ Properties', summary: 'Fill and stroke colours, gradients, shadows and other effects.', keywords: 'gradient shadow colour', offline: true, tests: [L + 'kaistudioStyle.test.ts'] },
  { id: 'kaistudio-export', name: 'Export designs', module: 'KaiStudio design', status: 'available', where: 'KaiStudio ▸ Export design', summary: 'PNG, JPEG, SVG and PDF exports, and the editable source file.', keywords: 'png svg export', offline: true, tests: [L + 'kaistudioExport.test.ts'] },
  { id: 'print-production', name: 'Print production', module: 'KaiStudio design', status: 'available', where: 'KaiStudio ▸ Print production', summary: 'Bleed, safe margins and a preflight check before sending to a printer.', keywords: 'bleed preflight printer', offline: true, tests: [L + 'printProduction.test.ts'] },
  { id: 'calendars-planners', name: 'Calendars and planners', module: 'KaiStudio design', status: 'available', where: 'KaiStudio ▸ Calendars and planners', summary: 'Design printable calendars and planners.', keywords: 'planner year month', offline: true, tests: [L + 'calendars.test.ts'] },

  { id: 'vector-combine', name: 'Combine shapes', module: 'KaiStudio design', status: 'available', where: 'KaiStudio ▸ Combine shapes ▸ Unite and the others', summary: 'Join, cut or overlap vector shapes to make new ones.', keywords: 'boolean union unite subtract intersect merge shapes vector', offline: true, tests: [L + 'kaistudioVectorText.test.ts', E] },

  // Brand Studio
  { id: 'logo-studio', name: 'Logo Studio', module: 'Brand Studio', status: 'available', where: 'Dashboard ▸ Brand Studio', summary: 'Make a logo and app icons for your business.', keywords: 'logo icon', offline: true, tests: [L + 'logoStudio.test.tsx', L + 'iconFormats.test.ts'] },
  { id: 'brand-profiles', name: 'Brand profiles and KaiBrand Kit', module: 'Brand Studio', status: 'available', where: 'Dashboard ▸ Brand Studio ▸ Brand profiles', summary: 'Your company name, colours, fonts and logo in one place, used by documents and slides.', keywords: 'brand colours company kit', offline: true, tests: [L + 'brandProfile.test.ts', L + 'kaibrandKit.test.ts'] },
  { id: 'business-card', name: 'Business cards', module: 'Brand Studio', status: 'available', where: 'Dashboard ▸ Brand Studio', summary: 'Design and print business cards.', keywords: 'card print', offline: true, tests: [L + 'businessCard.test.ts'] },

  { id: 'document-branding', name: 'Document branding', module: 'Brand Studio', status: 'available', where: 'Layout tab ▸ Document branding', summary: 'Puts a brand profile’s company name, logo and colour at the top of a document, in Word and in the PDF.', keywords: 'letterhead header logo company', offline: true, tests: [L + 'documentBranding.test.ts', E] },

  // KaiPresent
  { id: 'refresh-studio', name: 'Refresh Studio', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Refresh', summary: 'Improve an old presentation: a report by slide, new designs with a preview, locked slides and versions to go back to.', keywords: 'update modernise redesign old presentation', offline: true, tests: [L + 'kaipresentRefresh.test.ts', E] },
  { id: 'rehearse', name: 'Rehearse', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Rehearse', summary: 'Times a practice run, compares it with the time you have and lists questions to prepare for.', keywords: 'practise practice timing timer talk', offline: true, tests: [L + 'kaipresentRehearse.test.ts', E] },
  { id: 'kaipresent-comments', name: 'Comments on slides', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Comments', summary: 'Comments on a slide or an object, with replies and resolve.', keywords: 'note review feedback', offline: true, tests: [L + 'kaipresentComments.test.ts', E] },
  { id: 'kaipresent', name: 'KaiPresent presentations', module: 'KaiPresent', status: 'available', where: 'Dashboard ▸ side panel ▸ KaiPresent', summary: 'Make slides with text, pictures, shapes, tables, charts and notes.', keywords: 'slides powerpoint presentation deck', offline: true, tests: [L + 'kaipresentModel.test.ts', E] },
  { id: 'kaipresent-templates', name: 'Presentation templates', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Start from a template', summary: 'Searchable templates for business, projects, trades, creative work, education and personal life.', keywords: 'slide template deck', offline: true, tests: [L + 'kaipresentLayouts.test.ts'] },
  { id: 'kaipresent-slideshow', name: 'Slideshow and presenter view', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Present', summary: 'Present full screen with notes, keys, a slide grid and a black screen.', keywords: 'present slideshow notes', offline: true, tests: [E] },
  { id: 'kaipresent-animation', name: 'Animations and transitions', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Animate', summary: 'Objects appear click by click, and slides change with a transition.', keywords: 'animate transition', offline: true, tests: [L + 'kaipresentAnimation.test.ts', E] },
  { id: 'kaipresent-files', name: 'PowerPoint files', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Export / open a .pptx', summary: 'Open PowerPoint files and save as PowerPoint, PDF or a .kaipresent file.', keywords: 'pptx powerpoint export import', offline: true, tests: [L + 'kaipresentFiles.test.ts', L + 'kaipresentImport.test.ts', E] },
  { id: 'kaipresent-outline', name: 'Slides from an idea or a document', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Plan', summary: 'An outline or a document becomes editable slides on this device.', keywords: 'outline generate convert document to slides', offline: true, tests: [L + 'kaipresentOutline.test.ts', E] },
  { id: 'story-studio', name: 'Story Studio', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Story', summary: 'Choose an audience and aim, build a storyboard, check it, and make the slides.', keywords: 'storyboard story audience narrative', offline: true, tests: [L + 'kaipresentStory.test.ts', E] },
  { id: 'kaipresent-diagrams', name: 'Diagrams', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Insert ▸ Diagram', summary: 'Process, cycle, hierarchy and other diagrams you type into.', keywords: 'smartart process chart', offline: true, tests: [L + 'kaipresentDiagrams.test.ts', E] },
  { id: 'kaipresent-check', name: 'Check and assist', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ Check', summary: 'Proofread slides, find accessibility problems and write speaker notes.', keywords: 'proofread slide accessibility', offline: true, tests: [L + 'kaipresentAccessibility.test.ts', L + 'kaipresentAssist.test.ts', E] },
  { id: 'kaipresent-kaihub', name: 'Slides from KaiInvoice and KaiHub apps', module: 'KaiPresent', status: 'available', where: 'KaiPresent ▸ From KaiHub apps', summary: 'A quotation or invoice file becomes slides with its exact figures.', keywords: 'kaiinvoice quotation invoice', offline: true, tests: [L + 'kaipresentKaiHub.test.ts', E] },
  { id: 'kaipresent-collaboration', name: 'Real-time collaboration on presentations', module: 'KaiPresent', status: 'planned', where: 'Not in the app yet', summary: 'Several people editing the same presentation at once.', keywords: 'share team collaborate', offline: false, tests: [], limits: 'Needs a decision on hosting and running costs before it is built.' },

  // Calendar
  { id: 'calendar', name: 'Calendar', module: 'Calendar', status: 'available', where: 'Dashboard ▸ Calendar', summary: 'Events on this device. Import calendar file reads an .ics file or Google Calendar\'s .zip export; Export .ics sends events to Google, Apple and Outlook. Not a live sync.', keywords: 'events ics google outlook apple sync', offline: true, tests: [L + 'calendar.test.ts', L + 'calendarImport.test.ts', L + 'calendarFile.test.ts', E] },

  // Reading and PDFs
  { id: 'pdf-studio', name: 'PDF Studio', module: 'Reading and PDFs', status: 'available', where: 'Dashboard ▸ Open a PDF ▸ Make searchable / Make smaller / Save pictures', summary: 'Make a scanned PDF searchable, make a PDF smaller, and save the pictures in it.', keywords: 'ocr compress shrink reduce size scan searchable images', offline: true, tests: [L + 'pdfSearch.test.ts', E] },
  { id: 'pdf-annotate', name: 'PDF highlights and notes', module: 'Reading and PDFs', status: 'available', where: 'PDF reader ▸ Highlight / Add note ▸ Save with notes', summary: 'Highlight text and add notes, saved as standard PDF annotations.', keywords: 'annotate highlight comment mark up', offline: true, tests: [L + 'pdfAnnotate.test.ts', E] },
  { id: 'pdf-reader', name: 'PDF reader', module: 'Reading and PDFs', status: 'available', where: 'Dashboard ▸ Open a PDF', summary: 'Read PDFs, search them, go to a page and zoom.', keywords: 'pdf read search', offline: true, tests: [L + 'pdfSearch.test.ts', L + 'pdfTextLayer.test.ts'] },
  { id: 'pdf-organise', name: 'Organise PDF pages', module: 'Reading and PDFs', status: 'available', where: 'PDF reader ▸ Organise pages', summary: 'Reorder, rotate, remove and extract PDF pages.', keywords: 'merge split rotate pages', offline: true, tests: [L + 'pdfOrganise.test.ts'] },
  { id: 'email-reader', name: 'Open emails', module: 'Reading and PDFs', status: 'available', where: 'Dashboard ▸ Open an .eml or .msg file', summary: 'Read saved emails and their attachments.', keywords: 'eml msg outlook email', offline: true, tests: [L + 'emailFile.test.ts'] },

  // Shortcuts
  { id: 'tell-me', name: 'Tell me what you want to do', module: 'Shortcuts', status: 'available', where: 'The search box beside the ribbon tabs', summary: 'Type a few words and run the command straight away.', shortcut: 'Alt+Q', keywords: 'command search help', offline: true, tests: [ED + 'wordShortcuts.test.ts'] },
  { id: 'shortcuts-list', name: 'Keyboard shortcuts list', module: 'Shortcuts', status: 'available', where: 'Ctrl+/ in a document', summary: 'Every keyboard shortcut KaiWriter has.', shortcut: 'Ctrl+/', keywords: 'keys hotkeys', offline: true, tests: [ED + 'wordShortcuts.test.ts'] },

  // KaiAcademy itself
  { id: 'kaiacademy', name: 'KaiAcademy learning centre', module: 'Shortcuts', status: 'experimental', where: 'Dashboard ▸ side panel ▸ KaiAcademy', summary: 'Courses, guides, projects, search, bookmarks, your learning history and feature health in one place.', keywords: 'help learn tutorial training course bookmark history progress', offline: true, tests: [L + 'kaiacademy.test.ts', L + 'kaiacademyFoundation.test.ts', E], limits: 'Guided tutorials inside the app, Help on each tool, learning paths, assessments and the AI tutor are still to come.' },
  { id: 'academy-guided', name: 'Guided tutorials inside the app', module: 'Shortcuts', status: 'experimental', where: 'KaiAcademy ▸ Learn ▸ Guided tutorials, or Guide me in the app on a guide', summary: 'Highlights the real controls and checks each step as you practise, in a separate practice document.', keywords: 'interactive tutorial walkthrough guide me show me', offline: true, tests: [L + 'kaiacademyTutorials.test.ts', E], limits: 'Three tutorials so far: tables, spelling and grammar, and backups. More come with later milestones.' },
];

export const featureById = (id: string): Feature | undefined => FEATURES.find((f) => f.id === id);
