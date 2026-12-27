/**
 * The presentation outline: a checked, plain-data description of slides (never HTML or code),
 * shared by the offline brief reader, document conversion and the optional AI helpers. Whatever
 * produced it, an outline passes `validateOutline` before slides are made from it, and the person
 * reviews and edits it first.
 *
 * Nothing here invents facts. Where the source does not say something, the outline holds a
 * clearly bracketed placeholder ("[Add the price]") that the review flags until it is replaced.
 */

export type OutlineKind = 'title' | 'agenda' | 'section' | 'content' | 'columns' | 'comparison' | 'timeline' | 'statistics' | 'picture' | 'quote' | 'table' | 'chart' | 'conclusion';
export const OUTLINE_KINDS: Array<{ id: OutlineKind; label: string }> = [
  { id: 'title', label: 'Title' }, { id: 'agenda', label: 'Agenda' }, { id: 'section', label: 'Section divider' },
  { id: 'content', label: 'Points' }, { id: 'columns', label: 'Three columns' }, { id: 'comparison', label: 'Comparison' },
  { id: 'timeline', label: 'Timeline' }, { id: 'statistics', label: 'Key figures' }, { id: 'picture', label: 'Picture and text' },
  { id: 'quote', label: 'Quotation' }, { id: 'table', label: 'Table' }, { id: 'chart', label: 'Chart' }, { id: 'conclusion', label: 'Conclusion' },
];

export interface OutlineImage { src: string; alt: string; w: number; h: number }
export interface OutlineSlide {
  id: string;
  kind: OutlineKind;
  title: string;
  /** The one thing the slide should say (subtitle on a title slide, closing line on a conclusion). */
  message: string;
  points: string[];
  /** Second column (comparison) or labels for key figures. */
  points2: string[];
  /** Comparison headings, or the person a quotation is from (first item). */
  labels: string[];
  /** Rows of a table or chart (first row: headings). */
  table: string[][];
  image: OutlineImage | null;
  notes: string;
  /** Where the content came from ("Section “Costs” of Kitchen report.docx"). */
  sources: string[];
}
export interface Outline {
  title: string;
  subtitle: string;
  audience: string;
  purpose: Purpose;
  tone: string;
  language: 'en-GB' | 'en-US';
  slides: OutlineSlide[];
  /** What the reader or converter could not do, in plain English. */
  notes: string[];
}

export type Purpose = 'proposal' | 'report' | 'training' | 'sales' | 'general';
export const MAX_OUTLINE_SLIDES = 30;
const LIMITS = { title: 120, message: 240, point: 240, points: 10, notes: 4000, sources: 6, rows: 21, cols: 8, cell: 80 };

let seq = 0;
export const outlineId = () => `o${Date.now().toString(36)}${(seq++).toString(36)}`;

/** One line of plain text: tags, control characters and runs of spaces removed, cut to a length. */
export function clean(v: unknown, max: number): string {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
// eslint-disable-next-line no-control-regex -- strips control characters from untrusted text
  return String(v).replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, ' ').trim().slice(0, max);
}
// eslint-disable-next-line no-control-regex -- strips control characters from untrusted text
const cleanNotes = (v: unknown) => (typeof v === 'string' ? v.replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, LIMITS.notes) : '');
const list = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.map((x) => clean(x, max)).filter(Boolean).slice(0, n) : []);
const isKind = (k: unknown): k is OutlineKind => OUTLINE_KINDS.some((o) => o.id === k);

export function blankSlide(kind: OutlineKind = 'content', title = ''): OutlineSlide {
  return { id: outlineId(), kind, title, message: '', points: [], points2: [], labels: [], table: [], image: null, notes: '', sources: [] };
}

/** Checks and tidies an outline from anywhere (the brief reader, a document, or an AI reply). Null if unusable. */
export function validateOutline(v: unknown): Outline | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.slides)) return null;
  const slides: OutlineSlide[] = [];
  for (const raw of o.slides.slice(0, MAX_OUTLINE_SLIDES)) {
    if (!raw || typeof raw !== 'object') continue;
    const s = raw as Record<string, unknown>;
    const kind = isKind(s.kind) ? s.kind : 'content';
    const table = Array.isArray(s.table) ? s.table.slice(0, LIMITS.rows).map((r) => (Array.isArray(r) ? r.slice(0, LIMITS.cols).map((c) => clean(c, LIMITS.cell)) : [])).filter((r) => r.length) : [];
    const img = s.image as Record<string, unknown> | null | undefined;
    // Only pictures already in the document (data: URLs) are accepted; links are never fetched.
    const image = img && typeof img.src === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(img.src)
      ? { src: img.src, alt: clean(img.alt, 300), w: Math.max(1, Number(img.w) || 800), h: Math.max(1, Number(img.h) || 600) } : null;
    const slide: OutlineSlide = {
      id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : outlineId(),
      kind, title: clean(s.title, LIMITS.title), message: clean(s.message, LIMITS.message),
      points: list(s.points, LIMITS.points, LIMITS.point), points2: list(s.points2, LIMITS.points, LIMITS.point),
      labels: list(s.labels, 3, LIMITS.title), table, image, notes: cleanNotes(s.notes), sources: list(s.sources, LIMITS.sources, 200),
    };
    if (!slide.title && !slide.points.length && !slide.message && !slide.table.length && !slide.image) continue;
    slides.push(slide);
  }
  if (!slides.length) return null;
  const purpose = (['proposal', 'report', 'training', 'sales', 'general'] as const).find((p) => p === o.purpose) ?? 'general';
  return {
    title: clean(o.title, LIMITS.title) || slides[0].title || 'Untitled presentation',
    subtitle: clean(o.subtitle, LIMITS.message), audience: clean(o.audience, 80), purpose, tone: clean(o.tone, 40),
    language: o.language === 'en-US' ? 'en-US' : 'en-GB', slides, notes: list(o.notes, 10, 300),
  };
}

// ---- Reading a brief -------------------------------------------------------------------------------

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, dozen: 12 };
const numberOf = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUMBER_WORDS[s.toLowerCase()]);

export interface Brief {
  topic: string;
  /** Slides asked for, or 0 when the brief doesn't say. */
  slideCount: number;
  minutes: number;
  audience: string;
  purpose: Purpose;
  tone: string;
  language: 'en-GB' | 'en-US';
  /** The topics the brief lists ("showing A, B and C"), in order. */
  topics: string[];
}

const sentenceCase = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const stripArticle = (s: string) => s.replace(/^(the|a|an|our|your|their|its|my)\s+/i, '');

/** Reads what a brief says about the talk. Only what is written is used; nothing is guessed beyond defaults. */
export function readBrief(text: string): Brief {
  const t = clean(text, 2000);
  const lower = t.toLowerCase();
  const count = /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|dozen)[- ]slides?\b/i.exec(t)
    ?? /\b(\d{1,2}|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty) slides?\b/i.exec(t);
  const minutes = /\b(\d{1,3})[- ]?(?:minute|min)s?\b/i.exec(t);
  const audienceWord = /\b(clients?|customers?|board|investors?|students?|pupils|staff|team|colleagues|managers?|councillors|homeowners?|landlords?|tenants?|stakeholders|parents|trainees|apprentices|suppliers)\b/i.exec(t);
  const purpose: Purpose = /\b(proposal|quotation|quote|tender|bid|estimate|pitch to win)\b/.test(lower) ? 'proposal'
    : /\b(report|progress|update|review|results|quarterly|annual)\b/.test(lower) ? 'report'
      : /\b(training|teach|lesson|workshop|course|induction|tutorial|explain how)\b/.test(lower) ? 'training'
        : /\b(sales|sell|pitch|launch|product|marketing)\b/.test(lower) ? 'sales' : 'general';
  const tone = /\b(formal|professional|friendly|casual|informal|persuasive|inspiring|technical|simple|plain)\b/i.exec(t)?.[1].toLowerCase() ?? '';
  const language: Brief['language'] = /\b(US|American) English\b/i.test(t) ? 'en-US' : 'en-GB';
  // The topic: "a presentation about / on / for X", up to the list or the end of the clause.
  const topicMatch = /\b(?:presentation|deck|slides|talk|slideshow)\s+(?:about|on|for|covering|explaining|introducing)\s+(.+?)(?=,|;|\.|\s+(?:showing|covering|including|with|that|which|to|for (?:the|our|my|a))\b|$)/i.exec(t)
    ?? /^(?:create|make|build|write|prepare|design)\s+(?:me\s+)?(?:an?\s+)?(.+?)(?=,|;|\.|$)/i.exec(t);
  let topic = stripArticle((topicMatch ? topicMatch[1] : t.split(/[.,;]/)[0]).trim());
  topic = topic.replace(/\b(professional|formal|friendly|short|long|simple|\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)[- ](slides?|minutes?)\b/gi, '')
    .replace(/\b(presentation|deck|slideshow)\b/gi, '').replace(/\s+/g, ' ').trim();
  // The listed topics: "showing / covering / including / with sections on A, B and C".
  const listMatch = /\b(?:showing|covering|including|with (?:sections?|slides?) (?:on|about|for)|sections? on|slides? on|cover(?:ing)?|explain(?:ing)?|outlin(?:e|ing)|walk(?:ing)? through)\s+(.+)$/i.exec(t);
  const topics = listMatch
    ? listMatch[1].replace(/\.$/, '').split(/\s*,\s*|\s+and\s+|\s*;\s*/i).map((x) => sentenceCase(stripArticle(x.trim()))).filter((x) => x && x.length <= 80).slice(0, MAX_OUTLINE_SLIDES)
    : [];
  return {
    topic: sentenceCase(clean(topic, LIMITS.title)) || 'Presentation',
    slideCount: count ? Math.max(1, Math.min(MAX_OUTLINE_SLIDES, numberOf(count[1]) ?? 0)) : 0,
    minutes: minutes ? Math.min(240, Number(minutes[1])) : 0,
    audience: audienceWord ? audienceWord[1].toLowerCase() : '', purpose, tone, language, topics,
  };
}

/** The usual shape of each kind of talk, used when a brief lists no topics (or too few). */
const STRUCTURES: Record<Purpose, string[]> = {
  proposal: ['What you asked for', 'Our approach', 'Scope of work', 'Timeline', 'Investment', 'Why choose us'],
  report: ['Summary', 'Progress so far', 'Key figures', 'Issues and risks', 'Next period'],
  training: ['What you will learn', 'Background', 'Key idea', 'How to do it', 'Practice', 'Summary'],
  sales: ['The problem', 'Our solution', 'How it works', 'Benefits', 'Proof', 'Pricing'],
  general: ['Introduction', 'Background', 'Main points', 'Details', 'Summary'],
};

/** The slide kind a topic suggests, from its words. */
export function kindForTopic(topic: string): OutlineKind {
  const l = topic.toLowerCase();
  if (/\b(agenda|contents|overview of the talk)\b/.test(l)) return 'agenda';
  if (/\b(timeline|schedule|programme|program|plan of work|phases?|milestones?|roadmap|stages|how the work will run)\b/.test(l)) return 'timeline';
  if (/\b(quotation|quote|price|prices|pricing|costs?|budget|investment|fees?|estimate)\b/.test(l)) return 'table';
  if (/\b(key figures|statistics|figures|numbers|kpis?|metrics|results)\b/.test(l)) return 'statistics';
  if (/\b(compar\w*|options|versus|vs|pros and cons|before and after)\b/.test(l)) return 'comparison';
  if (/\b(existing|current|photos?|pictures?|gallery|portfolio|proposed design|design|layout|site|showroom|examples?|recent work)\b/.test(l)) return 'picture';
  if (/\b(testimonials?|feedback|reviews?|what (our )?clients say)\b/.test(l)) return 'quote';
  if (/\b(next steps|conclusion|summary|questions|contact|thank you|call to action)\b/.test(l)) return 'conclusion';
  return 'content';
}

function placeholderSlide(kind: OutlineKind, title: string, subject: string): OutlineSlide {
  const s = blankSlide(kind, title);
  const about = title.toLowerCase();
  s.notes = `Talk through ${about}. Replace each [bracketed] placeholder with your own details before presenting.`;
  switch (kind) {
    case 'timeline': s.points = ['[Stage 1]', '[Stage 2]', '[Stage 3]', '[Stage 4]']; break;
    case 'table': s.table = [['Item', 'Cost'], ['[Item]', '[£ amount]'], ['[Item]', '[£ amount]'], ['Total', '[£ total]']]; s.message = '[Add what the price includes]'; break;
    case 'statistics': s.points = ['[Figure]', '[Figure]', '[Figure]']; s.points2 = ['[What it means]', '[What it means]', '[What it means]']; break;
    case 'comparison': s.labels = ['[Option A]', '[Option B]']; s.points = ['[Point]', '[Point]']; s.points2 = ['[Point]', '[Point]']; break;
    case 'picture': s.points = [`[Describe ${about}]`, '[Add a detail]']; break;
    case 'quote': s.message = '[Add a quotation from a client]'; s.labels = ['[Name, role]']; break;
    case 'conclusion': s.points = ['[Main point to remember]', '[What happens next]']; s.message = '[Add how to contact you]'; break;
    default: s.points = [`[Add the main point about ${about}]`, '[Add a supporting point]', '[Add a supporting point]'];
  }
  void subject;
  return s;
}

/**
 * An outline from a brief, offline. Slide titles come from the topics the brief lists (or the usual
 * shape of that kind of talk); the content is bracketed placeholders for the person to fill.
 */
export function outlineFromBrief(text: string): Outline {
  const b = readBrief(text);
  const notes: string[] = [];
  const wanted = b.slideCount || (b.minutes ? Math.max(3, Math.min(MAX_OUTLINE_SLIDES, Math.round(b.minutes / 1.5))) : 0);
  let topics = b.topics.slice();
  const hasClose = topics.some((t) => kindForTopic(t) === 'conclusion');
  const target = wanted || Math.max(topics.length + 1 + (hasClose ? 0 : 1), 6);
  // Room for the topics: the title slide, plus a closing slide unless one is listed.
  const room = target - 1 - (hasClose ? 0 : 1);
  if (topics.length < room) {
    for (const s of STRUCTURES[b.purpose]) {
      if (topics.length >= room) break;
      if (!topics.some((t) => t.toLowerCase() === s.toLowerCase() || kindForTopic(t) === kindForTopic(s) && kindForTopic(s) !== 'content')) topics.push(s);
    }
    while (topics.length < room) topics.push(`Point ${topics.length + 1}`);
  } else if (wanted && topics.length > room) {
    notes.push(`You asked for ${wanted} slides; the brief lists ${topics.length} topics, so each has its own slide (${topics.length + 1 + (hasClose ? 0 : 1)} in all).`);
  }
  topics = topics.slice(0, MAX_OUTLINE_SLIDES - 2);
  const title = blankSlide('title', b.topic);
  const audience = b.audience ? `${b.audience[0].toUpperCase()}${b.audience.slice(1)}` : '';
  title.message = b.purpose === 'proposal' ? `Proposal for [${audience ? audience.replace(/s$/, '') + ' name' : 'client name'}] · [Your company name]` : `[Presenter name] · [Date]`;
  title.notes = 'Introduce yourself and what the presentation covers.';
  const slides = [title, ...topics.map((t) => placeholderSlide(kindForTopic(t), t, b.topic))];
  if (!hasClose) {
    const close = placeholderSlide('conclusion', b.purpose === 'training' || b.purpose === 'general' ? 'Summary' : 'Next steps', b.topic);
    slides.push(close);
  }
  notes.push('Every [bracketed] line is a placeholder: KaiPresent does not invent prices, dates or results. The review lists any left before you present.');
  return { title: b.topic, subtitle: title.message, audience: b.audience, purpose: b.purpose, tone: b.tone, language: b.language, slides, notes };
}

// ---- Converting a document --------------------------------------------------------------------

export type ConvertMode = 'executive' | 'detailed' | 'educational' | 'proposal' | 'visual' | 'sales' | 'client';
export const CONVERT_MODES: Array<{ id: ConvertMode; label: string; hint: string }> = [
  { id: 'executive', label: 'Executive summary', hint: 'One slide per main section, three points each' },
  { id: 'detailed', label: 'Detailed presentation', hint: 'Every section, continued over more slides when needed' },
  { id: 'educational', label: 'Educational', hint: 'Learning goals first, a summary and questions at the end' },
  { id: 'proposal', label: 'Business proposal', hint: 'Ends with next steps' },
  { id: 'visual', label: 'Visual report', hint: 'Tables become charts; pictures get their own slides' },
  { id: 'sales', label: 'Sales presentation', hint: 'Short points, ends with a call to action' },
  { id: 'client', label: 'Client presentation', hint: 'Agenda first, ends with next steps' },
];

export type DocBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; rows: string[][] }
  | { kind: 'image'; src: string; alt: string; w: number; h: number }
  | { kind: 'quote'; text: string };

interface LexNode { type?: string; tag?: string; text?: string; children?: LexNode[]; src?: string; altText?: string; width?: number; height?: number; caption?: string }
const textOf = (n: LexNode): string => (n.type === 'text' ? n.text ?? '' : n.type === 'linebreak' ? ' ' : n.type === 'tab' ? ' ' : (n.children ?? []).map(textOf).join(''));

/** Blocks from a KaiWriter document (the editor's saved JSON). Pictures keep their data URLs only. */
export function documentBlocks(content: string): DocBlock[] {
  let root: LexNode | undefined;
  try { root = (JSON.parse(content) as { root?: LexNode }).root; } catch { return []; }
  const out: DocBlock[] = [];
  const images = (n: LexNode) => {
    if (n.type === 'image' && typeof n.src === 'string' && n.src.startsWith('data:image/')) out.push({ kind: 'image', src: n.src, alt: clean(n.altText ?? n.caption ?? '', 300), w: Number(n.width) || 800, h: Number(n.height) || 600 });
    for (const c of n.children ?? []) images(c);
  };
  const walk = (n: LexNode) => {
    const t = clean(textOf(n), 2000);
    switch (n.type) {
      case 'heading': if (t) out.push({ kind: 'heading', level: Number((n.tag ?? 'h1').slice(1)) || 1, text: t }); images(n); return;
      case 'paragraph': if (t) out.push({ kind: 'paragraph', text: t }); images(n); return;
      case 'quote': if (t) out.push({ kind: 'quote', text: t }); return;
      case 'list': {
        const items: string[] = [];
        const add = (li: LexNode) => { for (const c of li.children ?? []) { if (c.type === 'list') c.children?.forEach(add); } const own = clean((li.children ?? []).filter((c) => c.type !== 'list').map(textOf).join(''), 400); if (own) items.push(own); };
        (n.children ?? []).forEach(add);
        if (items.length) out.push({ kind: 'list', items });
        return;
      }
      case 'table': {
        const rows = (n.children ?? []).map((r) => (r.children ?? []).map((c) => clean(textOf(c), LIMITS.cell))).filter((r) => r.some(Boolean));
        if (rows.length) out.push({ kind: 'table', rows });
        return;
      }
      case 'image': images(n); return;
      default: if (n.children) n.children.forEach(walk);
    }
  };
  (root?.children ?? []).forEach(walk);
  return out;
}

/** The first sentence of a paragraph, as a point (at most about 25 words). */
export function keySentence(text: string): string {
  const first = /^(.+?[.!?])(\s|$)/.exec(text)?.[1] ?? text;
  const words = first.split(/\s+/);
  return words.length > 25 ? `${words.slice(0, 24).join(' ')}…` : first;
}
const numericColumns = (rows: string[][]) => (rows[0] ?? []).map((_, c) => c > 0 && rows.slice(1).length > 0 && rows.slice(1).every((r) => /^[-−]?[£$€]?\s?\d[\d,]*(\.\d+)?\s?%?$/.test((r[c] ?? '').trim())));

interface Section { title: string; level: number; points: string[]; paragraphs: string[]; tables: string[][][]; images: Array<Extract<DocBlock, { kind: 'image' }>>; quotes: string[] }

/**
 * An outline from a document, offline: one or more slides per section, the points taken from the
 * document's own lists and first sentences, tables kept as tables (or charts), pictures reused,
 * and the full text of each section in the speaker notes with where it came from. The document
 * itself is only read.
 */
export function outlineFromDocument(blocks: DocBlock[], docName: string, mode: ConvertMode): Outline {
  const notes: string[] = [];
  const topLevel = Math.min(...blocks.filter((b) => b.kind === 'heading').map((b) => (b as { level: number }).level), 9);
  // A first top-level heading before any content is the document's title.
  let title = docName.replace(/\.[^.]+$/, '') || 'Presentation';
  let start = 0;
  if (blocks[0]?.kind === 'heading' && blocks.filter((b) => b.kind === 'heading' && b.level === topLevel).length === 1) { title = blocks[0].text; start = 1; }
  const sections: Section[] = [];
  let cur: Section = { title: '', level: 0, points: [], paragraphs: [], tables: [], images: [], quotes: [] };
  const push = () => { if (cur.title || cur.points.length || cur.paragraphs.length || cur.tables.length || cur.images.length || cur.quotes.length) sections.push(cur); };
  const splitLevel = blocks.some((b) => b.kind === 'heading' && b.level === topLevel + 1) && start === 1 ? topLevel + 1 : topLevel;
  for (const b of blocks.slice(start)) {
    if (b.kind === 'heading' && b.level <= splitLevel) { push(); cur = { title: b.text, level: b.level, points: [], paragraphs: [], tables: [], images: [], quotes: [] }; continue; }
    if (b.kind === 'heading') cur.points.push(b.text);
    else if (b.kind === 'paragraph') cur.paragraphs.push(b.text);
    else if (b.kind === 'list') cur.points.push(...b.items);
    else if (b.kind === 'table') cur.tables.push(b.rows);
    else if (b.kind === 'image') cur.images.push(b);
    else cur.quotes.push(b.text);
  }
  push();
  if (!sections.length) return { title, subtitle: '', audience: '', purpose: 'general', tone: '', language: 'en-GB', slides: [{ ...blankSlide('title', title), message: '[Add a subtitle]' }], notes: ['The document has no text to turn into slides.'] };

  const maxPoints = mode === 'executive' ? 3 : mode === 'sales' ? 4 : 6;
  const source = (s: Section) => (s.title ? `Section “${s.title}” of ${docName}` : `The opening of ${docName}`);
  const slides: OutlineSlide[] = [];
  const titleSlide = blankSlide('title', title);
  titleSlide.message = sections[0].title ? '[Add a subtitle]' : keySentence(sections[0].paragraphs[0] ?? '') || '[Add a subtitle]';
  titleSlide.sources = [docName];
  slides.push(titleSlide);
  const named = sections.filter((s) => s.title);
  if ((mode === 'client' || mode === 'detailed' || mode === 'educational') && named.length >= 3) {
    const a = blankSlide(mode === 'educational' ? 'agenda' : 'agenda', mode === 'educational' ? 'What we will cover' : 'Agenda');
    a.points = named.slice(0, 8).map((s) => s.title);
    a.sources = [`Headings of ${docName}`];
    slides.push(a);
  }
  for (const s of sections) {
    if (slides.length >= MAX_OUTLINE_SLIDES - 1) { notes.push(`The document has more sections than fit in ${MAX_OUTLINE_SLIDES} slides; the rest were left out.`); break; }
    const own = [...s.points, ...s.paragraphs.map(keySentence)].filter(Boolean);
    const body = s.paragraphs.join('\n\n');
    const sectionTitle = s.title || title;
    const base = (kind: OutlineKind, t: string): OutlineSlide => ({ ...blankSlide(kind, t), sources: [source(s)], notes: body ? body.slice(0, LIMITS.notes) : '' });
    const visual = mode === 'visual';
    let used = false;
    for (const rows of s.tables) {
      const numeric = numericColumns(rows);
      const chart = (visual || mode === 'executive') && numeric.some(Boolean) && rows.length >= 3;
      const sl = base(chart ? 'chart' : 'table', sectionTitle);
      sl.table = chart ? rows.map((r) => [r[0], ...r.slice(1).filter((_, c) => numeric[c + 1])]) : rows.slice(0, LIMITS.rows);
      if (rows.length > LIMITS.rows) notes.push(`A table in “${sectionTitle}” has ${rows.length} rows; the first ${LIMITS.rows} are on the slide.`);
      slides.push(sl); used = true;
    }
    const pictures = visual ? s.images : s.images.slice(0, 1);
    for (const img of pictures) {
      const sl = base('picture', sectionTitle);
      sl.image = { src: img.src, alt: img.alt, w: img.w, h: img.h };
      sl.points = own.slice(0, Math.min(3, maxPoints));
      if (!sl.points.length && img.alt) sl.points = [img.alt];
      slides.push(sl); used = true;
    }
    if (s.quotes.length && mode !== 'executive') {
      const q = base('quote', sectionTitle); q.message = s.quotes[0].slice(0, LIMITS.message); q.labels = ['[Who said it]']; slides.push(q); used = true;
    }
    if (own.length && !(used && pictures.length && own.length <= 3)) {
      const per = maxPoints;
      const parts = mode === 'detailed' || mode === 'educational' ? Math.min(3, Math.ceil(own.length / per)) : 1;
      for (let i = 0; i < parts; i++) {
        const sl = base('content', i ? `${sectionTitle} (continued)` : sectionTitle);
        sl.points = own.slice(i * per, (i + 1) * per);
        if (i) sl.notes = '';
        slides.push(sl);
      }
      if (parts === 1 && own.length > per) notes.push(`“${sectionTitle}” has ${own.length} points; the first ${per} are on its slide and the rest are in its speaker notes.`);
    } else if (!used && s.title) {
      const sl = base('section', s.title); slides.push(sl);
    }
  }
  const close = mode === 'educational' ? { t: 'Summary', m: 'Questions?' } : mode === 'sales' ? { t: 'Next steps', m: '[Add your call to action]' } : mode === 'proposal' || mode === 'client' ? { t: 'Next steps', m: '[Add how to contact you]' } : null;
  if (close && slides.length < MAX_OUTLINE_SLIDES) {
    const c = blankSlide('conclusion', close.t);
    c.points = mode === 'educational' ? named.slice(0, 5).map((s) => s.title) : ['[What happens next]'];
    c.message = close.m;
    c.sources = mode === 'educational' ? [`Headings of ${docName}`] : [];
    slides.push(c);
  }
  return { title, subtitle: titleSlide.message, audience: '', purpose: mode === 'proposal' || mode === 'client' ? 'proposal' : mode === 'sales' ? 'sales' : mode === 'educational' ? 'training' : 'report', tone: '', language: 'en-GB', slides: slides.slice(0, MAX_OUTLINE_SLIDES), notes };
}

/** Plain text of an outline for review, AI requests and tests. */
export function outlineText(o: Outline): string {
  return o.slides.map((s, i) => [`${i + 1}. ${s.title}`, s.message, ...s.points.map((p) => `- ${p}`), ...s.points2.map((p) => `- ${p}`), ...s.table.map((r) => r.join(' | '))].filter(Boolean).join('\n')).join('\n\n');
}
