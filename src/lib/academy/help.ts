/**
 * KaiHelp (KaiAcademy 2.0, Module 3): help on the tool the person picked.
 *
 * A help topic is built from what KaiWriter already knows and has checked: the feature
 * registry (what it does, where it is, its status), the guides that teach it (steps,
 * examples, common mistakes, troubleshooting), the keyboard shortcuts list and the guided
 * tutorials. A few tools also have hand-written notes on when to use them and their
 * settings, checked against the real controls. Nothing here calls an AI service.
 */
import { FEATURES, type Feature } from './featureRegistry';
import { LESSONS, type Lesson } from './courses';
import { TUTORIALS, type Tutorial } from './tutorials';
import { TARGETS } from './targets';
import { SHORTCUTS } from '../../components/editor/shortcuts/shortcutList';

export interface HelpExtra {
  when?: string[];
  settings?: string[];
  examples?: string[];
}

/** Hand-written notes, each checked against the real control. */
export const HELP_EXTRAS: Record<string, HelpExtra> = {
  'insert-table': {
    when: ['To line up prices, quantities, dates or names in rows and columns.', 'For a schedule of works, a price list or a simple form.'],
    settings: ['Grid: move over it to choose columns and rows (columns first), then click.', 'Table Design tab: styles, shading and borders, once the cursor is in the table.', 'Table Layout tab: add or delete rows and columns, merge cells, set sizes.'],
  },
  'table-layout': {
    when: ['When a table needs another row or column, cells merged into one, or columns the same width.'],
    settings: ['Rows and columns: Insert row above, Insert row below, Insert column left, Insert column right.', 'Merge: Merge Cells and Split Cells.', 'Cell size: row height and column width in centimetres; Distribute Rows and Distribute Columns.', 'Delete: cells, columns, rows or the whole table.'],
  },
  'delete-table': {
    when: ['When a row, a column or a whole table is no longer wanted. Undo (Ctrl+Z) puts it back.'],
    settings: ['Table Layout ▸ Delete: Delete Cells, Delete Columns, Delete Rows, Delete Table.', 'Clear cell text empties the cells and keeps the table.'],
  },
  'picture-format': {
    when: ['To crop a photo, make it smaller, put it beside the text, or give it a border.'],
    settings: ['Crop and size, on the Picture tab or by right-clicking the picture.', 'Wrap text, to put the picture in line with the text or let the text flow round it.', 'A border, and alt text (a description read aloud by screen readers).'],
  },
  'spelling-grammar': {
    when: ['While you write: possible mistakes are underlined as you type.', 'Before you send a document: Spelling & Grammar (F7) checks all of it.'],
    settings: ['Proofing language, UK or US English.', 'Add to dictionary: a word you use that KaiWriter does not know.', 'Ignore: keep your word this time.', 'Word packs for trade and subject words.'],
    examples: ['“We will recieve the materials” is underlined: click it and choose “receive”.'],
  },
  'pdf-studio': {
    when: ['A scanned PDF you cannot search or copy text from.', 'A PDF too large to email.', 'To save the photos inside a PDF.'],
    settings: ['Make searchable (reads the text on this device).', 'Make smaller.', 'Save pictures.'],
  },
  kaipresent: {
    when: ['To present a quotation, a project update or a training session on a screen.'],
    settings: ['Layouts and themes for each slide.', 'Speaker notes, slide numbers and footers.', 'Slideshow and presenter view.', 'Export: PowerPoint (.pptx), PDF slides, PDF handout with notes, PNG or JPEG pictures, an outline, or a KaiPresent file.'],
  },
  'kaistudio-style': {
    when: ['To colour a shape, text or line with one colour, or with a gradient that blends from one colour to another.'],
    settings: [
      'Fill (and Stroke): Solid, Linear, Radial, Conic or Colour field.',
      'Linear: colours change along a straight line. Angle sets the direction (0° runs left to right).',
      'Radial: colours spread out in rings from a centre. Centre X and Centre Y move the centre; Scale sets how far the rings reach.',
      'Conic: colours sweep round a centre, like the hands of a clock.',
      'Colour stops: the bar shows the gradient. Click the bar to add a stop; drag a stop to move it; Stop position, Stop opacity and the stop colour set it exactly; Delete stop removes it (a gradient keeps at least two); Reverse flips the order.',
      'Transparency: lower a stop’s opacity to fade the colour out.',
      'Drag the round handles on the canvas to move the gradient on the object.',
      'Blend mode (with the object selected) changes how its colours mix with what is underneath.',
    ],
    examples: [
      'A sunset: Linear, Angle 90°, stops deep orange at 0%, pink at 50%, dark purple at 100%.',
      'Dimensional lettering: give text a Linear fill from a light to a dark shade of one colour at 90°, so letters look lit from above.',
      'A metallic look: Linear with five stops alternating light grey and darker grey, close together in the middle.',
      'Atmospheric light: a Radial fill from pale yellow in the centre to fully transparent at the edge, over a dark background.',
      'A soft shadow: a Radial fill from black at 40% opacity to black at 0%, on a flattened ellipse under the object.',
    ],
  },
  'logo-studio': {
    when: ['To make a logo for your business and the app icons that go with it.'],
  },
  'brand-profiles': {
    when: ['So documents and slides use your company name, colours, fonts and logo without setting them each time.'],
  },
  'document-templates': {
    when: ['To start a letter, invoice, CV, report or form from a ready-made layout instead of a blank page.'],
    settings: ['Search and filter templates; select one to see its sections; Expand for a full-size preview; Create to make your own copy.'],
  },
  convert: {
    when: ['When someone needs the document as PDF, Markdown, HTML, RTF or plain text. Your original stays as it is.'],
  },
  backups: {
    when: ['Regularly, and before changing device, so nothing is lost if this device breaks.'],
    settings: ['Backup password (it cannot be recovered).', 'Choose backup folder and save, or Download encrypted copy.', 'Recovery checkpoints every 15 minutes while the window is open.', 'Restore backup adds what is in the file without removing what is already here.'],
  },
};

export interface HelpTopic {
  feature: Feature;
  when: string[];
  how: string[];
  settings: string[];
  shortcuts: string[];
  examples: string[];
  mistakes: string[];
  troubleshooting: string[];
  lessons: Lesson[];
  tutorials: Tutorial[];
}

const uniq = (a: string[]) => [...new Set(a.map((s) => s.trim()).filter(Boolean))];

/** Everything KaiWriter knows about a feature, or null for an unknown id. */
export function helpTopic(featureId: string): HelpTopic | null {
  const feature = FEATURES.find((f) => f.id === featureId);
  if (!feature) return null;
  const extra = HELP_EXTRAS[featureId] ?? {};
  // Guides that teach this feature, the ones mainly about it first.
  const lessons = LESSONS.filter((l) => l.featureIds.includes(featureId)).sort((a, b) => a.featureIds.indexOf(featureId) - b.featureIds.indexOf(featureId) || a.featureIds.length - b.featureIds.length);
  const main = lessons[0];
  // A guide's shortcut belongs here only if it is about this tool (a table guide may also mention Heading 1).
  const words = `${feature.name} ${feature.keywords ?? ''}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
  const about = (k: string) => words.some((w) => k.toLowerCase().includes(w.replace(/s$/, '')));
  const label = feature.shortcut ? SHORTCUTS.find((s) => s.keys === feature.shortcut)?.label : undefined;
  return {
    feature,
    when: extra.when ?? [],
    how: main ? main.steps.map((s) => s.text) : [],
    settings: extra.settings ?? [],
    shortcuts: uniq([...(feature.shortcut ? [`${feature.shortcut}${label ? `: ${label}` : ''}`] : []), ...(main?.shortcuts ?? []).filter((k) => about(k))]),
    examples: uniq([...(extra.examples ?? []), ...(main?.example ? [main.example] : [])]),
    mistakes: uniq(lessons.slice(0, 2).flatMap((l) => l.mistakes)),
    troubleshooting: uniq(lessons.slice(0, 2).flatMap((l) => l.troubleshooting)),
    lessons,
    tutorials: TUTORIALS.filter((t) => t.featureIds.includes(featureId)),
  };
}

/** Feature for a tutorial target, so Help on a highlighted control finds its topic. */
export const TARGET_HELP: Record<string, string> = {
  'editor.insert.table': 'insert-table', 'editor.insert.tableGrid': 'insert-table', 'editor.tab.Table Layout': 'table-layout',
  'editor.table.insertRowBelow': 'table-layout', 'editor.table.delete': 'delete-table', 'editor.table.deleteTable': 'delete-table',
  'proofread.check': 'spelling-grammar', 'proofread.pane': 'spelling-grammar', 'proofread.suggestion': 'spelling-grammar',
  'dashboard.settings': 'backups', 'backup.workspace.export': 'backups', 'backup.dialog': 'backups', 'editor.undo': 'text-formatting',
  'dashboard.brandStudio': 'brand-profiles', 'studio.open': 'kaistudio', 'studio.newDesign': 'kaistudio', 'studio.tool.rect': 'kaistudio',
  'studio.fill': 'kaistudio-style', 'studio.fill.linear': 'kaistudio-style', 'studio.fill.radial': 'kaistudio-style', 'studio.fill.stops': 'kaistudio-style',
  'studio.fill.stop': 'kaistudio-style', 'studio.fill.stopOpacity': 'kaistudio-style',
};

/** Features found on a ribbon tab, from where the registry says they are. */
export function tabFeatures(tab: string): Feature[] {
  const t = tab.toLowerCase();
  return FEATURES.filter((f) => f.where.toLowerCase().split(/, or |; /).some((w) => w.trim().startsWith(`${t} tab`)));
}

/** What the person asked for help on: a feature, or failing that the control's own name to search with. */
export interface HelpFinding { rule?: string; kind: string; message: string; original: string; suggestions: string[] }
export interface HelpRequest { feature?: string; query?: string; control?: string; answer?: string; finding?: HelpFinding; ruleFamily?: number; tab?: string }

export const HELP_EVENT = 'kw-help';
/** Opens the KaiHelp panel anywhere in KaiWriter. */
export function openHelp(req: HelpRequest = {}) { window.dispatchEvent(new CustomEvent<HelpRequest>(HELP_EVENT, { detail: req })); }

/** Work out the help topic for a control: its `data-kw-help`, its tutorial target, or its visible name. */
export function helpForElement(el: Element | null): HelpRequest | null {
  const node = el?.closest('[data-kw-help],[data-kw-target],[data-kw-tab],button,[role="button"],[role="tab"],a,input,select,label');
  if (!node) return null;
  const tagged = node.closest('[data-kw-help]')?.getAttribute('data-kw-help');
  if (tagged && FEATURES.some((f) => f.id === tagged)) return { feature: tagged };
  const tab = node.closest('[data-kw-tab]')?.getAttribute('data-kw-tab');
  if (tab && tabFeatures(tab).length) return { tab, control: `${tab} tab` };
  const target = node.closest('[data-kw-target]')?.getAttribute('data-kw-target');
  if (target && TARGET_HELP[target]) return { feature: TARGET_HELP[target], control: TARGETS.find((t) => t.id === target)?.name };
  const name = (node.getAttribute('aria-label') || node.getAttribute('title') || node.getAttribute('data-kw-tab') || node.textContent || '').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return name ? { query: name, control: name } : null;
}

// ── Proofreading explanations (Module 3.4) ──────────────────────────────────

export type Necessity = 'correction' | 'style';
export interface RuleHelp { name: string; rule: string; necessity: Necessity; lesson: string }

/**
 * What each KaiProofread rule checks, by its rule id (prefixes cover families such as
 * `agreement-*`). Written from the rules themselves; the finding's own message gives the
 * detail of this particular case.
 */
const RULE_HELP: [RegExp, Omit<RuleHelp, 'lesson'>][] = [
  [/^(spelling|nonword-form)$/, { name: 'Spelling', rule: 'The word is not in KaiWriter’s dictionary, or is a common misspelling of a word that is. Names and trade words may be correct: add them to your dictionary.', necessity: 'correction' }],
  [/^email-address$/, { name: 'E-mail addresses', rule: 'The part after the @ looks like a slip in a well-known address, such as “gmial.com” for “gmail.com”, “.con” for “.com”, or a comma for a full stop. Check it before you print or send it.', necessity: 'correction' }],
  [/^web-address$/, { name: 'Web addresses', rule: 'A web address must start exactly “https://” or “http://”, or simply “www.”. A slip such as “http//:” or “wwww.” stops it working when someone types it in, for example from a business card.', necessity: 'correction' }],
  [/^variant-spelling$/, { name: 'UK and US spelling', rule: 'The word is spelled the other country’s way. KaiWriter follows the proofing language of the document.', necessity: 'correction' }],
  [/^(agreement|be-agree|am|third-person-s|plural-subject|there-is-plural|each-of-singular)/, { name: 'Subject and verb agreement', rule: 'The verb must match its subject: one person or thing takes “is”, “has”, “does”; more than one take “are”, “have”, “do”.', necessity: 'correction' }],
  [/^article/, { name: 'A, an and the', rule: '“An” goes before a vowel sound (an hour, an invoice), “a” before a consonant sound (a user). Some words, such as “advice” and “information”, take no “a”.', necessity: 'correction' }],
  [/^(modal|do-base-form)/, { name: 'Verb after could, should, did', rule: 'After words such as could, should, would, must and did, use the plain verb (“did go”), and “could have”, never “could of”.', necessity: 'correction' }],
  [/^(tense-past-time|perfect-participle|passive-participle|verb-past-participle|progressive-ing|conditional)/, { name: 'Verb form', rule: 'The verb is in the wrong form for the time or the sentence, for example “has went” instead of “has gone”, or “if I would have” instead of “if I had”.', necessity: 'correction' }],
  [/^(its-|homophone|their|theyre|your-youre|whose-whos|than-then|confused|advice-advise|principle-principal|borrow-lend|lets-apostrophe)/, { name: 'Words that are easily confused', rule: 'Two words sound alike or are close in meaning, and the other one fits here: its/it’s, their/there/they’re, your/you’re, than/then, lose/loose and similar.', necessity: 'correction' }],
  [/^(misheard-phrase|alot|everyday)/, { name: 'Misheard phrase', rule: 'A phrase written the way it sounds rather than the way it is spelled, for example “could of” or “alot”.', necessity: 'correction' }],
  [/^(pronoun)/, { name: 'Pronoun', rule: '“I” is always a capital letter, and “I/me”, “he/him”, “they/them” change with their place in the sentence.', necessity: 'correction' }],
  [/^(plural-after-number|singular-noun|uncountable|peoples|apostrophe-plural|possessive-apostrophe)/, { name: 'Plurals and apostrophes', rule: 'More than one takes a plural (“three days”); an apostrophe shows belonging (“the client’s address”), not a plural.', necessity: 'correction' }],
  [/^(double-negative|double-comparative|double-superlative)/, { name: 'Doubled meaning', rule: 'Two negatives, or two comparisons (“more better”), say the same thing twice and can reverse the meaning.', necessity: 'correction' }],
  [/^(comma-splice|run-on)/, { name: 'Joined sentences', rule: 'Two complete sentences are joined with only a comma, or with nothing. Use a full stop, a semicolon or a joining word such as “and” or “but”.', necessity: 'correction' }],
  [/^fragment/, { name: 'Incomplete sentence', rule: 'This looks like part of a sentence: it may be missing its main verb or the clause it belongs to.', necessity: 'correction' }],
  [/^(capital|sentence-capital)/, { name: 'Capital letters', rule: 'A sentence starts with a capital letter, and so do days, months and languages.', necessity: 'correction' }],
  [/^(space|extra-space|doubled-punctuation|question-mark)/, { name: 'Spacing and punctuation', rule: 'A space goes after punctuation, not before it, and a mark is not doubled. A question ends with a question mark.', necessity: 'correction' }],
  [/^repeated-word$/, { name: 'Repeated word', rule: 'The same word appears twice in a row, which is usually a slip.', necessity: 'correction' }],
  [/^(word-order)/, { name: 'Word order', rule: 'The words are in an unusual order for English, for example an adverb between a verb and its object.', necessity: 'correction' }],
  [/^(preposition|discuss-about|off-of|suggest-that)/, { name: 'Word that goes with another', rule: 'Some words take a particular partner word (“discuss the price”, not “discuss about”).', necessity: 'correction' }],
  [/^consistency$/, { name: 'Consistency', rule: 'The same word is written two ways in this document. Choosing one keeps it consistent.', necessity: 'style' }],
  [/^(style|clarity)$/, { name: 'Clearer wording', rule: 'The sentence is correct, but this wording may be long, vague or hard to follow. It is a suggestion; keep yours if you prefer it.', necessity: 'style' }],
  [/^tone$/, { name: 'Tone', rule: 'This wording may not suit the tone you chose for the document. It is a suggestion, not a mistake.', necessity: 'style' }],
];

const KIND_FALLBACK: Record<string, Omit<RuleHelp, 'lesson'>> = {
  spelling: RULE_HELP[0][1], grammar: { name: 'Grammar', rule: 'KaiWriter’s grammar rules found a possible mistake here.', necessity: 'correction' },
  punctuation: { name: 'Punctuation', rule: 'KaiWriter’s punctuation rules found a possible mistake here.', necessity: 'correction' },
  style: { name: 'Clearer wording', rule: RULE_HELP.find(([r]) => r.test('style'))![1].rule, necessity: 'style' },
  clarity: { name: 'Clearer wording', rule: RULE_HELP.find(([r]) => r.test('clarity'))![1].rule, necessity: 'style' },
  tone: { name: 'Tone', rule: RULE_HELP.find(([r]) => r.test('tone'))![1].rule, necessity: 'style' },
};

/** The rule behind a finding. Uses the engine's rule id when it gave one, else the kind of finding. */
export function explainFinding(f: { rule?: string; kind: string }): RuleHelp {
  const byRule = f.rule ? RULE_HELP.find(([re]) => re.test(f.rule!))?.[1] : undefined;
  const base = byRule ?? KIND_FALLBACK[f.kind] ?? KIND_FALLBACK.grammar;
  return { ...base, lesson: base.necessity === 'style' ? 'pr-suggestions' : 'pr-spelling' };
}

/** Every rule family, for the help search (error explanations). */
export const RULE_FAMILIES = RULE_HELP.map(([, h]) => h);

// ── Common tasks and problems (Module 3.5) ───────────────────────────────────

export interface HelpAnswer { id: string; question: string; answer: string[]; features: string[]; keywords: string }

/** Answers to everyday questions and problems, each pointing at the real tools. */
export const HELP_ANSWERS: HelpAnswer[] = [
  { id: 'ans-word-not-suggested', question: 'A word I use is not suggested, or is underlined as a mistake', features: ['spelling-grammar'], keywords: 'vocabulary suggestions word missing not appearing sweetener dictionary underlined',
    answer: ['KaiWriter’s spelling suggestions come from its own dictionary on this device, so a less common word may be missing.', 'Click the underlined word and choose Add to dictionary; it will not be flagged again and is kept in your backups.', 'For a trade or subject word, the suggestion card may also offer Add … words, which adds a whole word pack.', 'Word suggestions while typing on a phone come from the KaiKeys keyboard, which keeps its own word list; KaiWriter’s dictionary does not change them.'] },
  { id: 'ans-email-document', question: 'Attach my document to an email', features: ['send-export'], keywords: 'email attach send attachment mail',
    answer: ['In the document, choose Send and export.', 'Tick what to include, such as Document as PDF or Document as Word (.docx), then Prepare files.', 'Share them, where the device allows it, or download them and attach them in your email app. KaiWriter tells you which happened: an email draft it opens has no attachments until you add them.'] },
  { id: 'ans-transparent-logo', question: 'Make a logo with a transparent background', features: ['logo-studio', 'kaistudio-export'], keywords: 'transparent logo background png',
    answer: ['Make the logo in Brand Studio, or design it in KaiStudio.', 'In Brand Studio, the logo files in the asset pack are SVG, PNG and PDF; the PNGs have a transparent background.', 'In KaiStudio, export as PNG or SVG to keep the background transparent. JPEG has no transparency.'] },
  { id: 'ans-export-presentation', question: 'Export my presentation', features: ['kaipresent-files', 'kaipresent'], keywords: 'export presentation pptx pdf powerpoint slides save',
    answer: ['Open the presentation in KaiPresent and choose Export or share.', 'Pick a format: PowerPoint (.pptx), PDF slides, PDF handout with notes, PNG or JPEG pictures, an outline, or a KaiPresent file.', 'A KaiPresent file keeps everything editable in KaiWriter.'] },
  { id: 'ans-restore-documents', question: 'Restore my documents', features: ['backups', 'trash'], keywords: 'restore recover documents lost deleted backup bring back',
    answer: ['A document deleted in the last while: Dashboard ▸ Trash ▸ Restore.', 'From a backup file: Settings ▸ Workspace & backups ▸ Restore backup, choose the .kwbackup file and enter its password.', 'Restoring adds what is in the backup and does not remove what is already here.'] },
  { id: 'ans-delete-table', question: 'Delete a table', features: ['delete-table'], keywords: 'delete remove table get rid of',
    answer: ['Click in the table.', 'Table Layout ▸ Delete ▸ Delete Table.', 'Changed your mind? Ctrl+Z (Cmd+Z on a Mac) puts it back.'] },
];

export const answerById = (id: string) => HELP_ANSWERS.find((a) => a.id === id);
