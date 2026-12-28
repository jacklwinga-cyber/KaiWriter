/**
 * KaiAcademy 2.0, Milestone 5 (Module 8.2): objective checks of practical work.
 *
 * Each check reads the saved document, design or presentation and tests only things that
 * can be measured: a table's size, a picture being there, text formatting, mistakes gone,
 * the number of slides, named layers. Nothing about style or taste is scored: creative
 * work gets a separate list of questions only the person can answer. The work is read on
 * this device and never changed or sent anywhere.
 */
import type { Design, DesignNode } from '../design/model';
import type { Presentation } from '../present/model';

export interface CheckResult {
  id: string;
  /** What was checked, in plain words. */
  label: string;
  passed: boolean;
  /** What was found, so a failed check says why. */
  found: string;
  /** What to try, and the guide that teaches it. */
  hint?: string;
  lesson?: string;
}
export interface Assessment {
  results: CheckResult[];
  passed: number;
  total: number;
  /** Questions about the creative side that only the person can judge. Not scored. */
  reflect: string[];
}

const done = (results: CheckResult[], reflect: string[] = []): Assessment => ({ results, passed: results.filter((r) => r.passed).length, total: results.length, reflect });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ── Documents (Lexical JSON) ───────────────────────────────────────────────
interface LexNode { type?: string; text?: string; format?: number; tag?: string; children?: LexNode[] }
export interface DocFacts { tables: { rows: number; cols: number }[]; images: number; headings: number; boldRuns: number; text: string; words: number }

export function docFacts(content: string): DocFacts {
  let root: LexNode | undefined;
  try { root = (JSON.parse(content) as { root?: LexNode }).root; } catch { root = undefined; }
  const f: DocFacts = { tables: [], images: 0, headings: 0, boldRuns: 0, text: '', words: 0 };
  const parts: string[] = [];
  const walk = (n: LexNode | undefined) => {
    if (!n) return;
    if (n.type === 'table') {
      const rows = (n.children ?? []).filter((r) => r.type === 'tablerow');
      f.tables.push({ rows: rows.length, cols: Math.max(0, ...rows.map((r) => (r.children ?? []).filter((c) => c.type === 'tablecell').length)) });
    }
    if (n.type === 'image') f.images++;
    if (n.type === 'heading') f.headings++;
    if (n.type === 'text' && typeof n.text === 'string') { parts.push(n.text); if ((n.format ?? 0) & 1) f.boldRuns++; }
    if (n.type === 'paragraph' || n.type === 'heading' || n.type === 'listitem' || n.type === 'tablecell') parts.push('\n');
    for (const c of n.children ?? []) walk(c);
  };
  walk(root);
  f.text = parts.join('').replace(/[ \t]+\n/g, '\n');
  f.words = (f.text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  return f;
}

/** Beginner path: a formatted business letter with a logo and a small table. */
export function assessLetter(content: string): Assessment {
  const f = docFacts(content);
  const table = f.tables.find((t) => t.rows >= 2 && t.cols >= 2);
  const placeholders = f.text.match(/\[[^\]\n]{1,60}\]/g) ?? [];
  return done([
    { id: 'logo', label: 'A logo or picture is in the letter', passed: f.images >= 1, found: plural(f.images, 'picture'), hint: 'Insert ▸ Pictures, or brand the letter from your brand profile.', lesson: 'img-insert' },
    { id: 'table', label: 'A small table with at least 2 rows and 2 columns', passed: !!table, found: f.tables.length ? f.tables.map((t) => `${t.cols} × ${t.rows}`).join(', ') : 'no table', hint: 'Insert ▸ Table, then move over the grid to choose its size.', lesson: 'qg-insert-table' },
    { id: 'format', label: 'Some text is formatted as a heading or in bold', passed: f.headings + f.boldRuns > 0, found: `${plural(f.headings, 'heading')}, ${plural(f.boldRuns, 'bold piece')} of text`, hint: 'Select text and choose Bold (Ctrl+B), or a heading style on the Home tab.', lesson: 'doc-format-text' },
    { id: 'length', label: 'The letter has at least 60 words', passed: f.words >= 60, found: plural(f.words, 'word'), hint: 'Write the body of the letter: who it is to, why you are writing and what happens next.', lesson: 'qg-template' },
    { id: 'filled', label: 'No [bracketed] parts of the template are left', passed: placeholders.length === 0, found: placeholders.length ? `still to fill: ${placeholders.slice(0, 3).join(', ')}` : 'none left', hint: 'Replace each [bracketed] part with your own details.', lesson: 'qg-template' },
  ]);
}

/** The deliberate mistakes in the writing path's practice report, and what each should become. */
export const PLANTED_MISTAKES: { wrong: RegExp; shown: string; right: string; why: string }[] = [
  { wrong: /\bTheir is\b/, shown: 'Their is', right: 'There is', why: '“Their” means belonging to them; “there is” says something exists.' },
  { wrong: /\bsentense\b/i, shown: 'sentense', right: 'sentence', why: 'Spelling.' },
  { wrong: /\brecieve\b/i, shown: 'recieve', right: 'receive', why: 'Spelling: i before e except after c.' },
  { wrong: /\bmonday\b/, shown: 'monday', right: 'Monday', why: 'Days of the week start with a capital letter.' },
  { wrong: /\bWe has\b/, shown: 'We has', right: 'We have', why: 'Subject and verb agreement: “we have”.' },
  { wrong: /\bthe the\b/i, shown: 'the the', right: 'the', why: 'A repeated word.' },
  { wrong: /\bcomplimentary to\b/i, shown: 'complimentary to', right: 'complementary to', why: 'A confused word: “complementary” means going well with; “complimentary” means free or praising.' },
  { wrong: /\bless mistakes\b/i, shown: 'less mistakes', right: 'fewer mistakes', why: '“Fewer” for things you can count.' },
];
export const PROOFREAD_PRACTICE = [
  'Practice report (example data)',
  'Their is a mistake in this sentense, and we will recieve the parts on monday.',
  'We has checked the the measurements twice.',
  'The new lighting is complimentary to the kitchen design, and the team made less mistakes this week.',
  'Sam Sample, Sample Ltd',
];

/** Writing path: every planted mistake is corrected, and the rest of the report is kept. */
export function assessProofread(content: string): Assessment {
  const f = docFacts(content);
  const results: CheckResult[] = PLANTED_MISTAKES.map((m, i) => {
    const left = m.wrong.test(f.text);
    return { id: `mistake-${i + 1}`, label: `“${m.shown}” is corrected`, passed: !left, found: left ? `“${m.shown}” is still there` : 'corrected', hint: `Change it to “${m.right}”. ${m.why}`, lesson: i === 6 || i === 7 ? 'pr-suggestions' : 'pr-spelling' };
  });
  const kept = /measurements/i.test(f.text) && /kitchen/i.test(f.text);
  results.push({ id: 'kept', label: 'The rest of the report is kept', passed: kept, found: kept ? 'its meaning is kept' : 'some sentences were removed', hint: 'Correct the mistakes without deleting the sentences around them. Undo (Ctrl+Z) brings text back.', lesson: 'pr-spelling' });
  return done(results);
}

/** Professional path: a proposal with headings, photographs, a table, branding and nothing left to fill in. */
export function assessProposal(content: string, branded: boolean): Assessment {
  const f = docFacts(content);
  const placeholders = f.text.match(/\[[^\]\n]{1,60}\]/g) ?? [];
  return done([
    { id: 'sections', label: 'At least 3 headings divide the proposal into sections', passed: f.headings >= 3, found: plural(f.headings, 'heading'), hint: 'Use Heading 1 and Heading 2 for the scope, the price and the next steps.', lesson: 'doc-styles' },
    { id: 'photos', label: 'At least 2 photographs', passed: f.images >= 2, found: plural(f.images, 'picture'), hint: 'Insert ▸ Pictures to add site photographs.', lesson: 'img-insert' },
    { id: 'table', label: 'A table of work or prices', passed: f.tables.length >= 1, found: plural(f.tables.length, 'table'), hint: 'Insert ▸ Table for the list of work and prices.', lesson: 'qg-insert-table' },
    { id: 'brand', label: 'The document is branded from a brand profile', passed: branded, found: branded ? 'branded' : 'no document branding', hint: 'Layout tab ▸ Document branding ▸ choose your profile.', lesson: 'brand-document' },
    { id: 'filled', label: 'No [bracketed] parts are left', passed: placeholders.length === 0, found: placeholders.length ? `still to fill: ${placeholders.slice(0, 3).join(', ')}` : 'none left', hint: 'Fill in every [bracketed] part before sending.', lesson: 'biz-proposal' },
  ]);
}

// ── KaiStudio designs ─────────────────────────────────────────────────────
const DEFAULT_NAME = /^(Rectangle|Ellipse|Polygon|Star|Line|Image|Text|Path|Group|Shape|Layer)( \d+)?$/i;
const allNodes = (nodes: DesignNode[]): DesignNode[] => nodes.flatMap((n) => [n, ...('children' in n && Array.isArray(n.children) ? allNodes(n.children) : [])]);
const hasGradient = (n: DesignNode) => {
  const p = (n as { fillPaint?: { kind?: string }; strokePaint?: { kind?: string } });
  return [p.fillPaint?.kind, p.strokePaint?.kind].some((k) => k === 'linear' || k === 'radial' || k === 'conic');
};

/** Creative path: an illustrated poster built from named layers, groups, a gradient and text. */
export function assessPoster(d: Design): Assessment {
  const nodes = d.artboards.flatMap((a) => allNodes(a.children));
  const named = nodes.filter((n) => n.name && !DEFAULT_NAME.test(n.name.trim())).length;
  const groups = nodes.filter((n) => n.type === 'group').length;
  const gradients = nodes.filter(hasGradient).length;
  const texts = nodes.filter((n) => n.type === 'text').length;
  return done([
    { id: 'objects', label: 'At least 8 objects make up the artwork', passed: nodes.length >= 8, found: plural(nodes.length, 'object'), hint: 'Build the scene from separate shapes: sky, ground, the main subject and details.', lesson: 'ks-illustration' },
    { id: 'named', label: 'At least 3 layers have names you gave them', passed: named >= 3, found: `${named} named, the rest still called Rectangle, Ellipse and so on`, hint: 'Double-click a layer’s name in Layers to rename it.', lesson: 'ks-illustration' },
    { id: 'groups', label: 'Parts of objects are kept together in groups', passed: groups >= 1, found: plural(groups, 'group'), hint: 'Select the parts of one object and choose Group (Ctrl+G).', lesson: 'ks-arrange' },
    { id: 'gradient', label: 'At least one gradient', passed: gradients >= 1, found: plural(gradients, 'object') + ' with a gradient', hint: 'Under Fill paint, choose Linear or Radial.', lesson: 'ks-gradients' },
    { id: 'text', label: 'The poster has a text item (a title or a line of information)', passed: texts >= 1, found: plural(texts, 'text item'), hint: 'Select Text (T), click the artboard and type.', lesson: 'ks-typography' },
  ], [
    'Is there one clear focal point that the eye goes to first?',
    'Does the light come from one direction?',
    'Can the title be read from across a room?',
    'Is it your own original idea, not a copy of someone else’s work?',
  ]);
}

// ── KaiPresent presentations ──────────────────────────────────────────────
/** Presentation path: a customer pitch with enough slides, notes, a theme and something visual. */
export function assessPitch(p: Presentation): Assessment {
  const boards = p.deck.artboards;
  const slides = boards.length;
  const withNotes = boards.filter((a) => (p.slides[a.id]?.notes ?? '').trim().length > 0).length;
  const nodes = boards.flatMap((a) => allNodes(a.children));
  const visual = nodes.filter((n) => n.type === 'image' || !!(n as { data?: unknown }).data).length;
  const themed = !!p.theme || !!p.brandId;
  const firstHasText = !!boards[0] && allNodes(boards[0].children).some((n) => n.type === 'text');
  return done([
    { id: 'slides', label: 'Between 6 and 15 slides', passed: slides >= 6 && slides <= 15, found: plural(slides, 'slide'), hint: 'A customer pitch usually needs a title, the problem, your solution, the plan, the price and next steps.', lesson: 'kp-plan' },
    { id: 'title', label: 'The first slide has a title', passed: firstHasText, found: firstHasText ? 'title slide has text' : 'no text on the first slide', hint: 'Add a heading to the first slide on the Insert tab.', lesson: 'kp-blank' },
    { id: 'notes', label: 'Every slide has speaker notes', passed: slides > 0 && withNotes === slides, found: `${withNotes} of ${slides} slides have notes`, hint: 'Type what you will say in the notes box under each slide.', lesson: 'kp-blank' },
    { id: 'theme', label: 'One theme or brand is used throughout', passed: themed, found: themed ? 'theme or brand set' : 'no theme or brand', hint: 'Choose a Theme, or apply your brand to all slides, in the slide settings.', lesson: 'brand-apply' },
    { id: 'visual', label: 'At least one picture, chart or table', passed: visual >= 1, found: plural(visual, 'picture, chart or table', 'pictures, charts or tables'), hint: 'Insert a picture or a chart on the Insert tab.', lesson: 'kp-blank' },
  ], [
    'Does each slide make one point?',
    'Would the customer know what to do next after the last slide?',
  ]);
}
