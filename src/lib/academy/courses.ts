/**
 * KaiAcademy courses and lessons (brief §4, §18, §26): versioned, structured
 * learning content kept in one place rather than scattered through the app.
 *
 * Every lesson names the features it teaches; a unit test checks each one is in
 * the feature registry and is `available` (or `experimental`, said in the
 * lesson), so no lesson can teach something the app does not have. Example data
 * in lessons is fictional and labelled as such.
 */
import type { FeatureModule } from './featureRegistry';
import type { PracticeSpec } from './practice';
import { ESSENTIAL_LESSONS } from './lessonsEssential';
import { ADVANCED_LESSONS } from './lessonsAdvanced';
import { CREATIVE_LESSONS } from './lessonsCreative';
import { LANGUAGE_LESSONS } from './lessonsLanguage';

export type Level = 1 | 2 | 3 | 4;
export const LEVELS: Record<Level, { name: string; aim: string }> = {
  1: { name: 'Beginner', aim: 'Everything you need to start using KaiWriter confidently.' },
  2: { name: 'Intermediate', aim: 'Efficient formatting, editing, design tools and quicker ways of working.' },
  3: { name: 'Advanced', aim: 'Sophisticated documents, design, branding, presentations and AI-assisted work.' },
  4: { name: 'Professional mastery', aim: 'Complete real-world jobs that combine several KaiWriter tools.' },
};

export interface Course {
  id: string;
  number: number;
  title: string;
  level: Level;
  modules: FeatureModule[];
  summary: string;
  /** The KaiAcademy milestone in which the full course is written. */
  milestone: number;
}

export const COURSES: Course[] = [
  { id: 'getting-started', number: 1, title: 'Getting started with KaiWriter', level: 1, modules: ['Dashboard and files', 'Documents'], summary: 'The dashboard, new and existing documents, saving, templates, offline working and backups.', milestone: 2 },
  { id: 'documents', number: 2, title: 'Professional document creation', level: 1, modules: ['Documents'], summary: 'Formatting, styles, lists, page layout, headers and footers, references and printing.', milestone: 2 },
  { id: 'tables', number: 3, title: 'Tables, charts and data', level: 2, modules: ['Tables'], summary: 'Every table feature: inserting, styling, borders, rows and columns, formulas and long tables.', milestone: 2 },
  { id: 'pictures', number: 4, title: 'Images, illustrations and attachments', level: 2, modules: ['Pictures', 'Documents'], summary: 'Photos, scans, shapes and icons, and sending documents with their attachments.', milestone: 2 },
  { id: 'proofreading', number: 5, title: 'KaiProofread and language intelligence', level: 1, modules: ['Proofreading'], summary: 'Spelling, grammar, clarity, tone, the thesaurus and word count, all on this device.', milestone: 2 },
  { id: 'kai-ai', number: 6, title: 'Mastering Kai AI', level: 3, modules: ['Kai AI'], summary: 'Using AI help responsibly: what is sent, what it costs, and checking what it writes.', milestone: 4 },
  { id: 'kaistudio', number: 7, title: 'KaiStudio professional graphic design', level: 3, modules: ['KaiStudio design'], summary: 'The design canvas, layers, colour, effects, exports and print production.', milestone: 3 },
  { id: 'logo-studio', number: 8, title: 'Logo Studio and brand identity', level: 3, modules: ['Brand Studio'], summary: 'Making a logo, app icons and business cards.', milestone: 3 },
  { id: 'brand-kit', number: 9, title: 'Brand Studio and KaiBrand Kit', level: 3, modules: ['Brand Studio'], summary: 'Brand profiles used across documents, designs and presentations.', milestone: 3 },
  { id: 'kaipresent', number: 10, title: 'KaiPresent: presentation fundamentals', level: 2, modules: ['KaiPresent'], summary: 'Slides, layouts, themes, pictures, tables, charts, animations and presenting.', milestone: 3 },
  { id: 'storytelling', number: 11, title: 'Storytelling and audience-focused presentations', level: 3, modules: ['KaiPresent'], summary: 'Story Studio: audience, aim, storyboard and turning a story into slides.', milestone: 3 },
  { id: 'refresh', number: 12, title: 'Presentation refresh and creative transformation', level: 3, modules: ['KaiPresent'], summary: 'Bringing an old presentation up to date.', milestone: 5 },
  { id: 'project-planning', number: 13, title: 'Project planning and business presentations', level: 4, modules: ['KaiPresent', 'Tables'], summary: 'Timelines, Gantt charts, risk registers and status reports.', milestone: 4 },
  { id: 'review', number: 14, title: 'Collaboration and professional review', level: 2, modules: ['Documents'], summary: 'Comments, track changes, comparing versions and sending for review.', milestone: 4 },
  { id: 'reading', number: 15, title: 'Reading, research and document analysis', level: 2, modules: ['Reading and PDFs'], summary: 'PDFs, emails, scans and finding things in long documents.', milestone: 4 },
  { id: 'productivity', number: 16, title: 'Productivity, shortcuts and advanced workflows', level: 2, modules: ['Shortcuts'], summary: 'Keyboard shortcuts, Tell me, mail merge and quicker ways of working.', milestone: 4 },
  { id: 'files', number: 17, title: 'File management, compatibility and troubleshooting', level: 2, modules: ['Dashboard and files'], summary: 'Formats, Word compatibility, file safety, backups, recovery and fixing problems.', milestone: 4 },
  { id: 'present-advanced', number: 18, title: 'Advanced presentation editing', level: 3, modules: ['KaiPresent'], summary: 'Refresh Studio, checking slides, comments and diagrams.', milestone: 10 },
  { id: 'business-workflows', number: 19, title: 'Professional business workflows', level: 4, modules: ['Documents', 'Brand Studio', 'Pictures'], summary: 'Whole jobs: a quotation into a branded proposal, and a customer report with photographs.', milestone: 10 },
  { id: 'backup-recovery', number: 20, title: 'Backup and recovery', level: 2, modules: ['Dashboard and files'], summary: 'Backups, recovering a whole workspace, Trash and clearing clutter safely.', milestone: 10 },
  { id: 'offline-privacy', number: 21, title: 'Offline and privacy-first working', level: 1, modules: ['Documents', 'Kai AI'], summary: 'Working with no connection, and seeing where your text goes.', milestone: 10 },
  { id: 'kaihub', number: 22, title: 'KaiHub integrations', level: 3, modules: ['KaiPresent', 'Documents'], summary: 'Bringing KaiInvoice quotations into KaiWriter documents and KaiPresent slides.', milestone: 10 },
];

/** The courses the KaiWriter 1.0 brief lists (§10.1), and the KaiAcademy course that covers each. */
export const BRIEF_COURSES: { title: string; courses: string[] }[] = [
  { title: 'Getting started with KaiWriter', courses: ['getting-started'] },
  { title: 'Professional document editing', courses: ['documents'] },
  { title: 'Document formatting and styles', courses: ['documents'] },
  { title: 'Tables and images', courses: ['tables', 'pictures'] },
  { title: 'File importing and exporting', courses: ['files'] },
  { title: 'KaiProofread', courses: ['proofreading'] },
  { title: 'Advanced vocabulary and thesaurus', courses: ['proofreading'] },
  { title: 'Kai AI writing assistance', courses: ['kai-ai', 'offline-privacy'] },
  { title: 'PDF Studio and OCR', courses: ['reading', 'pictures'] },
  { title: 'KaiPresent foundations', courses: ['kaipresent'] },
  { title: 'Presentation storytelling', courses: ['storytelling'] },
  { title: 'Advanced presentation editing', courses: ['present-advanced', 'refresh'] },
  { title: 'Vector artwork creation', courses: ['kaistudio'] },
  { title: 'Logo Studio', courses: ['logo-studio'] },
  { title: 'Brand Studio', courses: ['brand-kit'] },
  { title: 'Professional business workflows', courses: ['business-workflows'] },
  { title: 'Backup and recovery', courses: ['backup-recovery'] },
  { title: 'Offline and privacy-first workflows', courses: ['offline-privacy'] },
  { title: 'Advanced productivity shortcuts', courses: ['productivity'] },
  { title: 'KaiHub integrations', courses: ['kaihub'] },
];

export interface LessonStep {
  text: string;
  /** Mac wording, when it differs. */
  mac?: string;
}
export interface Question { question: string; options: string[]; answer: number; why: string }

export interface Lesson {
  id: string;
  version: number;
  title: string;
  courseId: string;
  level: Level;
  featureIds: string[];
  kind: 'quick guide' | 'lesson';
  minutes: number;
  objective: string;
  prerequisites: string[];
  explanation: string;
  steps: LessonStep[];
  example: string;
  exercise: string;
  expected: string;
  mistakes: string[];
  troubleshooting: string[];
  shortcuts: string[];
  check: Question[];
  /** What the lesson needs to work (e.g. a camera, an internet connection). */
  needs: string[];
  /** App version the steps were checked against, and when. */
  checkedOn: { version: string; date: string };
  revisions: { version: number; date: string; note: string }[];
  /** Lessons to suggest next. */
  next: string[];
  /** A separate practice document the guide can open. */
  practice?: PracticeSpec;
  /** Controls the steps name, checked against the real app by the browser tests. */
  ui?: UiCheck[];
}

export type RibbonTab = 'Home' | 'Insert' | 'Design' | 'Layout' | 'References' | 'Mailings' | 'Review' | 'View';
/** A control a guide names: a dashboard button, a ribbon button (by its tooltip or name) or a File menu item. */
export type UiCheck =
  | { at: 'dashboard'; button?: string; title?: string }
  | { at: 'document'; tab?: RibbonTab; title?: string; button?: string; file?: string; context?: 'table' }
  /** On the KaiPresent screen, or inside a blank presentation: a button or a tab, by name. */
  | { at: 'present-home' | 'present'; button?: string; tab?: string; region?: string }
  /**
   * In KaiStudio (Brand Studio ▸ KaiStudio), in a new design: a tool or button by name, a field by its label, a
   * paint type, a group of buttons, a side tab or a control in the Export window. `selected` means a shape is
   * selected first, so its Properties are shown; `'two'` means two shapes are.
   */
  | { at: 'studio'; button?: string; title?: string; label?: string; radio?: string; group?: string; tab?: string; dialogLabel?: string; selected?: boolean | 'two' }
  /** In Brand Studio ▸ Logo designer. */
  | { at: 'logo'; button?: string; label?: string };

const CHECKED = { version: '1.0.0', date: '2026-12-27' };
const FIRST = [{ version: 1, date: '2026-12-27', note: 'First version.' }];

const BASE_LESSONS: Lesson[] = [
  {
    id: 'qg-new-document', version: 1, title: 'Create, name and save a document', courseId: 'getting-started', level: 1, featureIds: ['blank-document', 'save-word'], kind: 'quick guide', minutes: 4,
    objective: 'Start a new document, give it a name, and save a Word copy to your device.',
    prerequisites: [],
    explanation: 'KaiWriter keeps your documents on this device and saves them as you type. A Word (.docx) copy is a separate file you download when you want to send or keep the document elsewhere.',
    steps: [
      { text: 'On the dashboard, select Blank document.' },
      { text: 'Select the document title at the top, type a name such as “Practice letter”, and press Enter.' },
      { text: 'Type a sentence. KaiWriter saves it on this device as you type.' },
      { text: 'To save a Word copy, select Save at the top right, or File ▸ Save Word document (.docx)….' },
    ],
    example: 'A letter to a fictional customer, “Sample Ltd”, saved as Practice letter.docx.',
    exercise: 'Create a document called “Practice letter”, type two lines, and save a Word copy.',
    expected: 'The document is listed on the dashboard as Practice letter, and Practice letter.docx is in your downloads.',
    mistakes: ['Looking for the Word file on the dashboard: the dashboard lists KaiWriter documents; the .docx goes to your downloads folder.'],
    troubleshooting: ['If nothing downloads, check whether your browser asked where to save the file or blocked the download.'],
    shortcuts: [],
    check: [{ question: 'Where does KaiWriter keep the document while you type?', options: ['On this device', 'Only in the Word file', 'Nowhere until you select Save'], answer: 0, why: 'It saves on this device as you type; Save makes a separate Word copy.' }],
    needs: [], checkedOn: CHECKED, revisions: FIRST, next: ['qg-template', 'qg-send'],
    ui: [{ at: 'dashboard', button: 'Blank document' }, { at: 'document', file: 'Save Word document (.docx)…' }],
  },
  {
    id: 'qg-template', version: 1, title: 'Start from a template', courseId: 'getting-started', level: 1, featureIds: ['document-templates'], kind: 'quick guide', minutes: 3,
    objective: 'Make a new document from a ready-made template and fill it in.',
    prerequisites: [],
    explanation: 'Templates give you a finished layout, such as an invoice, CV, letter or expenses form. Everything in them can be edited.',
    steps: [
      { text: 'On the dashboard, select Browse templates.' },
      { text: 'Choose a template, for example an invoice, to see its details and a preview.' },
      { text: 'Create the document, then replace the sample text with your own.' },
    ],
    example: 'An invoice for fictional work for “Sample Ltd”.',
    exercise: 'Make a document from any template and change its title.',
    expected: 'A new document opens with the template layout and your title.',
    mistakes: ['Leaving sample details in a document you send: check every field before sending.'],
    troubleshooting: ['If you cannot find a template, use Search documents and templates on the dashboard.'],
    shortcuts: [],
    check: [{ question: 'Can you change everything in a template?', options: ['Yes, it is a normal document', 'No, only the coloured fields'], answer: 0, why: 'A template becomes an ordinary document you can edit.' }],
    needs: [], checkedOn: CHECKED, revisions: FIRST, next: ['qg-insert-table'],
    ui: [{ at: 'dashboard', button: 'Browse templates' }],
  },
  {
    id: 'qg-send', version: 1, title: 'Send a document as PDF and Word', courseId: 'getting-started', level: 1, featureIds: ['send-export'], kind: 'quick guide', minutes: 4,
    objective: 'Prepare a PDF and a Word file of your document, ready to email.',
    prerequisites: ['qg-new-document'],
    explanation: 'Send prepares the files you choose (the document as PDF, Word, and its pictures) so you can attach them to an email or share them.',
    steps: [
      { text: 'In an open document, select Send at the top.' },
      { text: 'Under What to include, choose the document as PDF and as Word.' },
      { text: 'Check the file names under Prepared files, then download or share them.' },
    ],
    example: 'A quotation for a fictional customer sent as a PDF.',
    exercise: 'Prepare a PDF of your practice letter.',
    expected: 'A PDF with the same pages as the document appears under Prepared files.',
    mistakes: ['Sending before reading the PDF: preview it first.'],
    troubleshooting: ['If preparing stops, cancel and prepare again.'],
    shortcuts: [],
    check: [{ question: 'Which button prepares files for an email?', options: ['Send', 'Print', 'Convert'], answer: 0, why: 'Send prepares PDF, Word and pictures to email or share.' }],
    needs: [], checkedOn: CHECKED, revisions: FIRST, next: ['qg-find-replace'],
    ui: [{ at: 'document', button: 'Send and export' }],
  },
  {
    id: 'qg-insert-table', version: 1, title: 'Insert a table and give it a style', courseId: 'tables', level: 1, featureIds: ['insert-table', 'table-design'], kind: 'quick guide', minutes: 5,
    objective: 'Insert a three-column table, type in it and apply a table style.',
    prerequisites: [],
    explanation: 'Tables arrange information in rows and columns. While the cursor is in a table, the Table Design and Table Layout tabs appear.',
    steps: [
      { text: 'Open a practice document and select the Insert tab.' },
      { text: 'Select Table, then choose 3 columns and 4 rows.' },
      { text: 'Type headings in the first row: Date, Item, Amount (example data).' },
      { text: 'On the Table Design tab, pick a style from Table styles.' },
    ],
    example: 'A fictional expenses list: Date, Item, Amount.',
    exercise: 'Make the table, fill in one row of example data and apply a style.',
    expected: 'A styled table with a coloured header row.',
    mistakes: ['Typing outside the table: click inside a cell first.'],
    troubleshooting: ['If the Table Design tab is missing, click inside the table.'],
    shortcuts: [],
    check: [{ question: 'When does the Table Design tab appear?', options: ['While the cursor is in a table', 'Always', 'Only after saving'], answer: 0, why: 'It is shown while the cursor is in a table.' }],
    needs: [], checkedOn: CHECKED, revisions: FIRST, next: ['qg-delete-table'],
    ui: [{ at: 'document', tab: 'Insert', button: 'Table' }],
  },
  {
    id: 'qg-delete-table', version: 1, title: 'Delete a table, rows, columns or cell text', courseId: 'tables', level: 1, featureIds: ['delete-table'], kind: 'quick guide', minutes: 3,
    objective: 'Remove a whole table, or only some rows, columns or the text in cells.',
    prerequisites: ['qg-insert-table'],
    explanation: 'The Delete menu on the Table Layout tab removes exactly what you choose. Clear Cell Text empties cells but keeps the table, its sizes, colours and lines.',
    steps: [
      { text: 'Click in the table (or select the rows, columns or cells you want).' },
      { text: 'Select the Table Layout tab, then Delete.' },
      { text: 'Choose Delete Columns, Delete Rows, Delete Table, or Clear Cell Text.' },
      { text: 'If you removed the wrong thing, press Ctrl+Z to undo.', mac: 'If you removed the wrong thing, press Cmd+Z to undo.' },
    ],
    example: 'Removing an unused column from a fictional expenses table.',
    exercise: 'Delete one row, undo it, then clear the text from two cells.',
    expected: 'The row comes back after undo; the two cells are empty but the table looks the same.',
    mistakes: ['Choosing Delete Table when you only wanted to empty it: use Clear Cell Text instead.'],
    troubleshooting: ['If Delete is greyed out, click inside the table first.'],
    shortcuts: ['Ctrl+Z (Undo)'],
    check: [{ question: 'Which option keeps the table but removes its text?', options: ['Clear Cell Text', 'Delete Table', 'Delete Rows'], answer: 0, why: 'Clear Cell Text empties the selected cells and keeps the table.' }],
    needs: [], checkedOn: CHECKED, revisions: FIRST, next: [],
    ui: [{ at: 'document', context: 'table', button: 'Delete' }],
  },
  {
    id: 'qg-find-replace', version: 1, title: 'Find and replace words', courseId: 'documents', level: 1, featureIds: ['find-replace'], kind: 'quick guide', minutes: 3,
    objective: 'Find a word in a document and replace it everywhere.',
    prerequisites: [],
    explanation: 'Find shows every place a word appears; Replace changes it once or everywhere; Go To jumps to a page, heading, table or picture.',
    steps: [
      { text: 'On the Home tab, under Editing, select Replace (or press Ctrl+H).', mac: 'On the Home tab, under Editing, select Replace (or press Cmd+H).' },
      { text: 'Type the word to find and the word to replace it with.' },
      { text: 'Replace them one at a time, or all at once.' },
    ],
    example: 'Changing a fictional customer name from “Sample Ltd” to “Example Ltd”.',
    exercise: 'Replace one word in your practice letter.',
    expected: 'Every copy of the word is changed.',
    mistakes: ['Replacing a short word that is also part of longer words: check each match first.'],
    troubleshooting: ['If nothing is found, check the spelling and capital letters.'],
    shortcuts: ['Ctrl+F (Find)', 'Ctrl+H (Replace)', 'Ctrl+G (Go To)'],
    check: [{ question: 'Which keys open Replace?', options: ['Ctrl+H', 'Ctrl+R', 'Ctrl+P'], answer: 0, why: 'Ctrl+H is Find and replace; Ctrl+R aligns right.' }],
    needs: [], checkedOn: CHECKED, revisions: FIRST, next: ['qg-tell-me'],
    ui: [{ at: 'document', tab: 'Home', title: 'Replace (Ctrl+H)' }],
  },
  {
    id: 'qg-tell-me', version: 1, title: 'Find any command with Tell me', courseId: 'productivity', level: 1, featureIds: ['tell-me', 'shortcuts-list'], kind: 'quick guide', minutes: 2,
    objective: 'Run a command by typing what you want to do.',
    prerequisites: [],
    explanation: 'Tell me finds commands by name or by other words for them, so you do not need to know which tab they are on.',
    steps: [
      { text: 'In a document, press Alt+Q, or select the search box beside the ribbon tabs.', mac: 'In a document, press Option+Q, or select the search box beside the ribbon tabs.' },
      { text: 'Type a few words, for example “page break”.' },
      { text: 'Choose the command to run it.' },
      { text: 'To see every shortcut, press Ctrl+/.', mac: 'To see every shortcut, press Cmd+/.' },
    ],
    example: 'Inserting a page break without opening the Insert tab.',
    exercise: 'Use Tell me to make some text bold.',
    expected: 'The selected text becomes bold.',
    mistakes: ['Not selecting text first for commands that change text.'],
    troubleshooting: ['Some browsers keep certain shortcuts for themselves; the Keyboard shortcuts list marks these.'],
    shortcuts: ['Alt+Q (Tell me)', 'Ctrl+/ (Keyboard shortcuts)'],
    check: [{ question: 'Which keys open Tell me?', options: ['Alt+Q', 'Ctrl+Q', 'F1'], answer: 0, why: 'Alt+Q (Option+Q on a Mac).' }],
    needs: [], checkedOn: CHECKED, revisions: FIRST, next: [],
  },
  {
    id: 'qg-presentation-template', version: 1, title: 'Start a presentation from a template', courseId: 'kaipresent', level: 1, featureIds: ['kaipresent', 'kaipresent-templates'], kind: 'quick guide', minutes: 4,
    objective: 'Find a presentation template in ordinary words and start from it.',
    prerequisites: [],
    explanation: 'KaiPresent has templates for business, project planning, construction and services, creative work, education and personal life. Search understands other words for the same thing.',
    steps: [
      { text: 'On the dashboard side panel, select KaiPresent.' },
      { text: 'In Search templates, type what you need, for example “programme of work”.' },
      { text: 'Select Preview to see every slide, then Use this template.' },
      { text: 'Replace the [bracketed] text with your own details.' },
    ],
    example: 'A Gantt chart for a fictional kitchen fitting job.',
    exercise: 'Find a template by searching in your own words and open it.',
    expected: 'A new presentation opens with the template slides.',
    mistakes: ['Leaving [bracketed] text in: every bracket is something to fill in.'],
    troubleshooting: ['If no templates match, select Clear and try fewer words.'],
    shortcuts: [],
    check: [{ question: 'What does [bracketed] text mean in a template?', options: ['Replace it with your own details', 'It is a real figure', 'It is hidden when presenting'], answer: 0, why: 'Templates never present example figures as real; brackets mark what to fill in.' }],
    needs: [], checkedOn: CHECKED, revisions: FIRST, next: [],
    ui: [{ at: 'dashboard', button: 'KaiPresent' }],
  },
  {
    id: 'qg-calendar-import', version: 1, title: 'Bring events in from another calendar', courseId: 'files', level: 1, featureIds: ['calendar'], kind: 'quick guide', minutes: 4,
    objective: 'Import events from Google, Apple or Outlook calendars, and send KaiWriter events back.',
    prerequisites: [],
    explanation: 'Calendars exchange events as .ics files. KaiWriter shows a preview before importing and does not add the same event twice.',
    steps: [
      { text: 'Save a calendar file from your other calendar. Google: calendar.google.com ▸ ⚙ Settings ▸ Import & export ▸ Export (a .zip). Apple on a Mac: File ▸ Export ▸ Export…. Outlook on Windows: File ▸ Save Calendar.' },
      { text: 'On the dashboard, select Calendar, then Import calendar file, and choose the .ics or .zip file. “Where do I get the file?” on the Calendar screen has every step.' },
      { text: 'Check the events in the preview, then select Import.' },
      { text: 'To send events the other way, select Export .ics and open the file in the other calendar.' },
    ],
    example: 'A fictional site visit imported from another calendar.',
    exercise: 'Export your KaiWriter calendar as an .ics file.',
    expected: 'An .ics file in your downloads that other calendars can open.',
    mistakes: ['Expecting automatic sync: import and export are done by hand.'],
    troubleshooting: ['If the preview is empty, the file may not be an .ics calendar file.'],
    shortcuts: [],
    check: [{ question: 'Does importing the same file twice make duplicates?', options: ['No', 'Yes'], answer: 0, why: 'Events already imported are recognised and not added again.' }],
    needs: [], checkedOn: CHECKED, revisions: FIRST, next: [],
    ui: [{ at: 'dashboard', button: 'Calendar' }],
  },
];

export const LESSONS: Lesson[] = [...BASE_LESSONS, ...ESSENTIAL_LESSONS, ...ADVANCED_LESSONS, ...CREATIVE_LESSONS, ...LANGUAGE_LESSONS];

export const lessonById = (id: string): Lesson | undefined => LESSONS.find((l) => l.id === id);
export const courseById = (id: string): Course | undefined => COURSES.find((c) => c.id === id);
export const lessonsOfCourse = (id: string): Lesson[] => LESSONS.filter((l) => l.courseId === id);

/** KaiAcademy 2.0 (Module 1.1): the dashboard's learning centres, each a group of courses. */
export const CENTRES: { id: string; title: string; summary: string; courses: string[] }[] = [
  { id: 'start', title: 'Start here', summary: 'The first things to learn, and working safely offline.', courses: ['getting-started', 'offline-privacy', 'backup-recovery'] },
  { id: 'professional', title: 'Professional productivity centre', summary: 'Documents, tables, pictures, review, PDFs, files and whole business jobs.', courses: ['documents', 'tables', 'pictures', 'review', 'reading', 'productivity', 'files', 'business-workflows', 'project-planning', 'kaihub'] },
  { id: 'creative', title: 'Creative learning centre', summary: 'Design, logos, brands and presentations.', courses: ['kaistudio', 'logo-studio', 'brand-kit', 'kaipresent', 'storytelling', 'refresh', 'present-advanced'] },
  { id: 'language', title: 'AI and language intelligence centre', summary: 'Proofreading, the thesaurus, and using optional AI help carefully.', courses: ['proofreading', 'kai-ai'] },
];

/**
 * KaiAcademy 2.0 (Module 1.2): what a course asks and gives, worked out from its guides,
 * so it can never disagree with them.
 */
export function courseDetails(courseId: string) {
  const ls = lessonsOfCourse(courseId);
  const inCourse = new Set(ls.map((l) => l.id));
  const before = [...new Set(ls.flatMap((l) => l.prerequisites).filter((p) => !inCourse.has(p) && lessonById(p)))];
  return {
    minutes: ls.reduce((n, l) => n + l.minutes, 0),
    objectives: ls.map((l) => l.objective),
    features: [...new Set(ls.flatMap((l) => l.featureIds))],
    /** Guides from other courses to know first. */
    before,
    needs: [...new Set(ls.flatMap((l) => l.needs))],
    versions: [...new Set(ls.map((l) => l.checkedOn.version))],
    outcomes: ls.map((l) => l.expected),
    /** How the course is finished: every guide in it marked finished. */
    completion: ls.length ? `Finish all ${ls.length} guide${ls.length === 1 ? '' : 's'}. You can take them in any order and skip ones you know.` : '',
  };
}
