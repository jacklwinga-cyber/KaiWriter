# KaiWriter release notes

## Next release

### New
- **Travel mode:** carry your documents on a flash disk in one password-locked file and work on
  them on any computer through the website, with nothing to install.
  - **Make a travel file** locks this workspace (documents, history, folders, business details,
    calendar, fonts and designs) with your password on this device.
  - **Open a travel file** unlocks it into a separate travel workspace: the other computer's own
    documents stay hidden and untouched, and fonts from the file are shown but not installed.
  - **Save to flash disk** locks your work again and writes it back. Chrome and Edge on a
    computer save straight into the file (and automatically every 5 minutes); other browsers
    download the updated file for you to move onto the flash disk.
  - **Finish** saves, then erases the travel documents from that computer. A session that was
    closed without finishing is offered to resume or erase next time.
  - The password stays in memory only. A forgotten password cannot be recovered.

## 1.0.0 (17 December 2026)

KaiWriter 1.0: the everyday tasks (write, open Word documents, export to PDF and Word, print and
share) were checked from start to finish on desktop, phone and tablet.

### Fixed in the 1.0 pass
- **Share** opens a window with "Save as PDF", "Save as Word", "Copy text" and "Start an e-mail"
  when the browser can't share files directly (most desktop browsers), instead of a short message.
- **New documents** take their title from their first line, so exports are named
  "Quarterly report.pdf" rather than "Untitled Document.pdf".
- **Tables from Word on phones** keep their column widths and scroll sideways, instead of
  squeezing words and amounts onto several lines.
- **Company abbreviations** such as plc, Ltd, LLP and VAT are no longer marked as misspelt.
- **Reloading an open document** while offline works on every host (some hosts left a
  redirected page in the offline copy, which browsers refuse to show).

### New
- **Open almost any document:** Outlook e-mails (.msg) next to .eml, PowerPoint and ODP slides,
  Word templates and macro files (.dotx, .docm, .dotm; macros are never run or kept), and JSON,
  XML, YAML, log, subtitle and code files.
- **E-mail attachments** open straight in KaiWriter from the e-mail reader, and an e-mail can be
  opened as an editable document.
- **Convert** any supported file to PDF, Word, RTF, HTML, Markdown or plain text.
- The installed app and the desktop app offer KaiWriter in "Open with" for these files.
- **File safety checks** run on this device before any file is opened, read or converted:
  - programs, shortcuts and disguised names (such as `invoice.pdf.exe`) are blocked, even when
    renamed to look like documents;
  - empty, cut-off, damaged and wrongly labelled files are caught with a plain explanation;
  - password-protected Office files and "zip bombs" built to overload apps are stopped;
  - macros, embedded programs, PDF scripts and launch actions, remote templates and RTF objects
    are reported (KaiWriter never runs them).
  E-mail attachments show their result before you open or save them, and **Check files for
  safety…** on the home screen checks any file without opening it. This is not antivirus.
- **Selectable text in every script:** exported PDFs now carry Chinese, Japanese, Korean, Arabic,
  Hebrew, Thai and other scripts as searchable, copyable text (emoji excepted).

## 0.3.0 (15 December 2026)

### Fixed
- **Print Studio** keeps the chosen settings when you move between sections.
- **Logo, Business Card and Print Studio** data now stays in its own workspace.
- **Crash copies** of very large documents and designs are kept instead of being dropped, and
  a warning appears when browser storage is nearly full.
- **Word lists set by a style** (for example "List Bullet") open as real lists.
- **Quotes** export to Word with Word's Quote style.
- **Footnotes** survive HTML and Markdown export and re-import.
- **PDF export** of short, picture-heavy documents is about three times faster.

### Improved
- KaiStudio PDFs draw curved, vertical, gradient and justified mixed-style text as sharp vector
  artwork.
- Security updates for the HTML sanitiser, e-mail reader, router and validation libraries.
- A 34-document compatibility corpus checks Word, HTML, Markdown and text round trips on every
  build (see DOCUMENT_COMPATIBILITY.md).

### Fixed after the 0.3.0 review
- A table of contents reopens as a table of contents from HTML and Markdown.
- Ctrl+Shift+N applies the Normal style again instead of opening a new document.
- Save review copy works (it failed with an editor error).
- The mail-merge preview shows formatting instead of falling back to plain text.
- Navigation, Comments and Styles open when Focus mode is on (Focus mode ends).
- Settings, Account, Pro, Version History and Branding windows close with Escape and are
  announced to screen readers as dialogs.

### Added after the 0.3.0 review
- Rich Text (.rtf): open RTF from Word, LibreOffice, TextEdit and WordPad, and export with
  File ▸ Export Rich Text (.rtf). Headings, formatting, lists, tables, links, notes, PNG and
  JPEG pictures and page breaks are kept; the compatibility corpus now checks RTF too.
- Word 97–2003 (.doc): open older Word files directly. Text, headings, formatting, lists,
  tables (including merged cells), links, notes, page breaks and pictures are kept, as are
  page size, margins, headers and footers (first-page and odd/even too), page numbering
  comments (author, text, date and the text they cover), text boxes, drawn shapes and lines, grouped drawings, and section breaks with each section's own page settings.
  Checked against files saved by Word and against LibreOffice's reading of them.

- Ctrl+Shift+P opens the Font dialog in its Size box, as in Word. It no longer opens
  New from Template (still in the File menu), which left the open document.

### Shared writing tools (KaiLexicon 1.1, KaiProofread 1.2.0)
- **Word data for keyboards:** `/lexicon/keyboard/index.json` lists a commonness-ranked word
  list and the subject packs, each with its size and SHA-256, for KaiKeys and other apps.
- **KaiProofread SDK** now has a changelog and version notes; it can be packed, but is not
  published to npm.
- **A design for an optional paid proofreading API** (`docs/KAIPROOFREAD_API.md`); nothing
  built or hosted.

### Thesaurus and word data (KaiLexicon 1.0)
- **Review ▸ Thesaurus (Shift+F7)** shows words with a similar meaning, opposites and more
  general words for the word at the caret, grouped by meaning, from WordNet 3.1. Click a word to
  replace the one in the document (Ctrl+Z undoes it); the arrow beside it looks that word up.
  The data downloads only when the thesaurus is first used and then works offline.
- **Spelling suggestions** are ordered by how common each word is, so the likeliest correction
  comes first more often (first-choice fixes for misspellings: 42.4% → 43.9% on the benchmark).
- **Subject word packs** (Settings ▸ Advanced proofreading): legal, medical, finance and
  business, technology, and academic and science words the spelling dictionary does not know.
  Each is a dictionary add-on you can switch off, export or remove.

### Calendars and planners (KaiStudio)
- **New design ▸ Calendars and planners** makes a calendar (a month per page, 1–24 months, with
  an optional photo space and ISO week numbers) or a year on one page, and weekly, daily,
  monthly, to-do, habit and meal planners with as many pages as you need.
- Weeks start on Monday or Sunday; UK bank holidays for England and Wales, Scotland or Northern
  Ireland are marked, with substitute days. A4, A5, A3 and US Letter, portrait or landscape.
- With a brand chosen, it uses the brand's colours and fonts. Every date, box and line is an
  ordinary object you can edit, and Export makes a print-ready PDF.

### Sentence-level grammar (KaiProofread 1.2)
- **Grammar now reads whole sentences**, tagging each word (pronoun, verb form, determiner …) so
  it can fix mistakes a word list cannot: “I seen” → “saw”, “has wrote” → “written”, “Did you
  went” → “go”, “might of” → “might have”, “can sings” → “sing”, “she walk” → “walks”, “there is
  three” → “are”, “their going to” → “they’re”, “better then” → “than”, comma splices and more.
- **Checked on sentences it was not built from**: on 58 new mistakes it finds 88% and fixes 86%
  correctly, and flags none of the 30 correct versions. Corrections on 1,000 published news
  sentences stay at 28 per 1,000 words.
- **More clarity suggestions** for wordy phrases, redundancies and noun-heavy wording. None of the
  optional suggestions changes a name, a number or a “not” in the benchmark sentences.
- Small offline AI grammar models were measured and **not** added: they rewrote a quarter to a third of correct
  sentences and sometimes changed the meaning (see docs/KAIPROOFREAD_NEURAL_EVALUATION.md).

### Workspace data
- **Delete this workspace from this device** (Settings ▸ Workspace protection): after typing DELETE,
  it removes everything one workspace keeps on the device: documents and their history, brand and
  printer profiles, recovery copies, encrypted checkpoints, cached imports and settings. Other
  workspaces and device settings are kept.
- **AutoCorrect entries, the default document design and the brand publisher name** now belong to
  their workspace instead of being shared by every workspace on the device. Existing values are
  copied into each workspace the first time it opens them, so nothing disappears.
- **Cached imports** are kept per workspace, so one workspace never reuses a conversion made in another.

### Proofreading engine (KaiProofread 1.1)
- **Whole documents of any length** are checked. The check used to stop at 100,000 characters,
  100 misspellings and 150 grammar points; a 50-page document now gets every finding.
- **One background language worker** does all spelling, grammar and style checks, so typing stays
  responsive during a long check. It keeps its dictionaries loaded between checks (about a tenth of
  a second saved each time) and closes after five idle minutes.
- **Progress and cancelling:** Spelling & Grammar shows how far a long check has got, and starting
  a new check stops the old one.
- **Spelling moved into KaiProofread**, so KaiNotes and KaiKeys can use the same rules. It now skips
  links, e-mail addresses, code, file paths, acronyms, names with inner capitals (KaiWriter, iPhone)
  and words joined to digits, and puts the likeliest correction first (a swapped pair of letters,
  as in "teh", comes before other one-letter changes).
- **Benchmarks:** `npm run bench:proofread` measures false alarms on 1,000 edited sentences, recall on
  1,248 real typos and 68 grammar errors, and speed. Results are in KAIPROOFREAD_BENCHMARKS.md, and the
  normal test run fails if accuracy falls below them.

### Known limits
- Complex Word layouts can differ slightly from Word; the import report lists what was not kept.
- PDF/X and CMYK output pass KaiWriter's own checks but are not independently certified.

## Unreleased (PR #2)

### New
- **Cloud sync across devices** that doesn't lose edits: offline changes are queued,
  conflicts keep both versions, and changes appear live on your other devices. Trash, pins,
  folders and page setup sync too.
- **Page layout:** page breaks (Ctrl/Cmd+Enter), page guides, page size (including Legal),
  orientation, margins, headers, footers and page numbers.
- **PDF export** with selectable text, headers, footers and "Page X of Y".
- **Open Word (.docx), text and HTML files.**
- **Track changes** with accept/reject, exported to Word as real revisions.
- **Proofreading:**
  - live checking as you type (offline);
  - a personal dictionary that syncs across devices;
  - UK/US spelling consistency and readability scores;
  - offline grammar checks (a/an, agreement, "could of", than/then, its/it's, punctuation, capitals, comma splices, inconsistent spellings);
  - Accept all.
- **AI rewriting** of a selection: improve, more professional, more friendly, shorten,
  simplify, expand, summarise. You see a comparison before anything changes, and it works
  with track changes. It needs your consent and counts against a daily allowance.
- **Shortcuts:** F7 for Spelling & Grammar, Alt/Option+F7 for Rewrite.
- **Your data:** download everything as a file, choose how long version history is kept,
  and delete your account.

### Fixed
- Newer edits from another device were ignored, and a false "Unsaved content recovered" banner appeared.
- Proofreading fixes landed one character off in documents starting with a blank line.
- Online checks failed silently.
- Saving dropped a document's pin and folder.
- Opening a document moved it to the top of Recents.
- Word export dropped the text of links.

### Before upgrading
See `docs/KAIWRITER_DEPLOYMENT.md`: apply the three database migrations before deploying
the web app and edge functions.
