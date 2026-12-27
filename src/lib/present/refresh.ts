/**
 * Refresh Studio: improve an existing presentation without starting again.
 *
 * analyseForRefresh reads every slide and reports, slide by slide, what could be better (outdated
 * years, a weak opening, a missing close, repeated points, too much text, mixed fonts, colours off
 * the theme, layouts that don't suit the content, unclear titles, slides with nothing to support
 * their title, overlaps and accessibility problems). Each slide can be given a plan (keep, improve,
 * redesign, update, rewrite, remove, replace, move) and can be locked.
 *
 * The transformations below change only unlocked slides and never invent content: a new design
 * direction changes colours and fonts, layouts move the same text into a better arrangement, a
 * short list becomes a diagram with the same words, and a list of figures becomes a chart with
 * exactly those figures. Everything runs on this device; nothing is sent anywhere.
 */
import { isDataBlock, isLight, makeDataBlock, newChart, PALETTE, type ChartData, type NumberFormat } from '../design/dataBlock';
import { newDiagram, type DiagramLayout } from '../design/diagrams';
import type { Artboard, DesignNode, TextNode } from '../design/model';
import { applyTheme, changeLayout, PLACEHOLDER, themeOfPresentation } from './layouts';
import { metaOf, moveSlides, sectionGroups, updateSlideMeta, type Presentation, type RefreshPlan, type Theme } from './model';
import { reviewPresentation, type ReviewKind } from './review';
import { suggestLayout } from './slideTools';

export type RefreshCategory = 'outdated' | 'hierarchy' | 'formatting' | 'repeated' | 'readability' | 'too-much-text' | 'conclusion' | 'opening'
  | 'layout' | 'branding' | 'unclear' | 'support' | 'overlap' | 'accessibility' | 'placeholder';
export const REFRESH_CATEGORY_LABEL: Record<RefreshCategory, string> = {
  outdated: 'Outdated content', hierarchy: 'Weak visual hierarchy', formatting: 'Inconsistent formatting', repeated: 'Repeated information',
  readability: 'Poor readability', 'too-much-text': 'Too much text', conclusion: 'Missing conclusion', opening: 'Weak opening',
  layout: 'Layout could suit the content better', branding: 'Inconsistent branding', unclear: 'Unclear message', support: 'Missing supporting information',
  overlap: 'Objects overlap', accessibility: 'Accessibility', placeholder: 'Unfinished placeholder',
};
export const REFRESH_PLAN_LABEL: Record<RefreshPlan, string> = {
  keep: 'Keep unchanged', improve: 'Improve content', redesign: 'Redesign layout', update: 'Update information', rewrite: 'Rewrite completely',
  remove: 'Remove', replace: 'Replace', move: 'Move to another section',
};

export interface RefreshFinding { slideId: string; slideNumber: number; category: RefreshCategory; message: string; layout?: string }
export interface SlideReport { slideId: string; slideNumber: number; title: string; locked: boolean; plan: RefreshPlan | null; suggested: RefreshPlan; findings: RefreshFinding[] }

const REVIEW_TO_CATEGORY: Partial<Record<ReviewKind, RefreshCategory>> = {
  placeholder: 'placeholder', clipped: 'readability', 'off-slide': 'overlap', overlap: 'overlap', contrast: 'readability', 'small-text': 'readability',
  'too-much-text': 'too-much-text', 'missing-picture': 'placeholder', fonts: 'formatting', 'alt-text': 'accessibility', 'no-title': 'unclear',
  'same-title': 'unclear', 'reading-order': 'accessibility', 'table-header': 'accessibility',
};
const PROMPTS = new Set(Object.values(PLACEHOLDER));
const isText = (n: DesignNode): n is TextNode => n.type === 'text';
const real = (s: string) => Boolean(s.trim()) && !PROMPTS.has(s.trim());
const CLOSING = /\b(summary|conclusions?|next steps?|thank you|thanks|questions|recap|in closing|wrap[- ]up|decision|what we need|call to action)\b/i;
const OPENING_LAYOUTS = new Set(['title', 'section', 'full-image', 'quote']);
const NO_SUPPORT_NEEDED = new Set(['title', 'section', 'quote', 'conclusion', 'full-image', 'statistics', 'blank']);
const GENERIC_TITLE = /^(slide\s*\d*|untitled( slide)?|title|new slide|heading|text|click twice to add a title)$/i;

/** The slide's title and its other text, leaving out the repeated footer, number and logo. */
function slideParts(p: Presentation, a: Artboard) {
  const roles = metaOf(p, a.id).roles ?? {};
  const texts = a.children.filter(isText).filter((n) => !/-kpm-/.test(n.id) && roles[n.id] !== 'footer' && roles[n.id] !== 'number');
  const titleNode = texts.find((n) => roles[n.id] === 'title') ?? null;
  const title = titleNode && real(titleNode.text) ? titleNode.text.trim() : '';
  const body = texts.filter((n) => n !== titleNode && real(n.text));
  const lines = body.flatMap((n) => n.text.split('\n')).map((l) => l.replace(/^[\t•\-–*\d.)\s]+/, '').trim()).filter(Boolean);
  return { roles, texts, titleNode, title, body, lines };
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').replace(/\s+/g, ' ').trim();

/**
 * What could be better on each slide. `now` decides which years count as old; findings only
 * report, and nothing on the slides changes.
 */
export function analyseForRefresh(p: Presentation, now = new Date()): SlideReport[] {
  const out = new Map<string, RefreshFinding[]>();
  const order = p.deck.artboards;
  const number = new Map(order.map((a, i) => [a.id, i + 1]));
  const add = (slideId: string, category: RefreshCategory, message: string, layout?: string) => {
    const list = out.get(slideId) ?? [];
    if (!list.some((f) => f.category === category && f.message === message)) list.push({ slideId, slideNumber: number.get(slideId) ?? 0, category, message, ...(layout ? { layout } : {}) });
    out.set(slideId, list);
  };
  // The presentation checks KaiPresent already runs, grouped under the refresh headings.
  for (const r of reviewPresentation(p)) {
    const c = REVIEW_TO_CATEGORY[r.kind];
    if (c && r.slideId) add(r.slideId, c, r.message);
  }
  const theme = themeOfPresentation(p);
  const themeColours = new Set([theme.background, theme.text, theme.heading, theme.accent, theme.muted, '#FFFFFF', '#000000'].map((c) => c.toUpperCase()));
  const year = now.getFullYear();
  const visible = order.filter((a) => !metaOf(p, a.id).hidden);
  const seenLines = new Map<string, number[]>();
  const titleSizes = new Map<number, string[]>();
  for (const a of order) {
    const meta = metaOf(p, a.id);
    const { roles, texts, titleNode, title, body, lines } = slideParts(p, a);
    const all = [title, ...lines, meta.notes].join('\n');
    // Years that may be out of date: from the last ten years, not this one (older years are usually history, like “founded in 1998”).
    const old = [...new Set((all.match(/\b(19\d\d|20\d\d)\b/g) ?? []).map(Number).filter((y) => y >= year - 10 && y <= year - 1))].sort();
    if (old.length) add(a.id, 'outdated', `Mentions ${old.slice(-3).join(', ')}. Check the figures and dates are still current for ${year}.`);
    if (/\b(last year|this year|next year|recently|currently|at the moment|latest|new for)\b/i.test([title, ...lines].join(' '))) {
      add(a.id, 'outdated', 'Uses time words like “this year”, “recently” or “latest”. Check they are still true, or give the date.');
    }
    // Hierarchy: the title should stand out from the body text.
    if (titleNode && real(titleNode.text) && body.length) {
      const biggestBody = Math.max(...body.map((n) => n.fontSize));
      if (titleNode.fontSize <= biggestBody * 1.15) add(a.id, 'hierarchy', 'The title is no bigger than the text under it, so nothing tells the eye where to start. Make the title larger or the text smaller.');
      if (meta.layout !== 'title' && meta.layout !== 'section') titleSizes.set(Math.round(titleNode.fontSize), [...(titleSizes.get(Math.round(titleNode.fontSize)) ?? []), a.id]);
    }
    // Unclear message: a title that says nothing about the point.
    if (title && GENERIC_TITLE.test(title)) add(a.id, 'unclear', `The title “${title}” doesn’t say what the slide is about. Use the slide’s main point as its title.`);
    // A content slide with a title and nothing under it.
    if (title && !body.length && !NO_SUPPORT_NEEDED.has(meta.layout) && !a.children.some((n) => n.type === 'image' || isDataBlock(n))) {
      add(a.id, 'support', 'There is only a title here. Add the points, a picture, a chart or a table that back it up, or merge it with another slide.');
    }
    // Colours off the theme (backgrounds and text in the layout's own boxes).
    if (a.background && !themeColours.has(a.background.toUpperCase()) && meta.roles && Object.keys(meta.roles).length) {
      add(a.id, 'branding', `The background (${a.background.toUpperCase()}) isn’t one of the theme’s colours. A new design direction or the theme puts it back in line.`);
    }
    const offColour = texts.filter((t) => roles[t.id] && roles[t.id] !== 'caption' && real(t.text) && !themeColours.has(t.colour.toUpperCase()));
    if (offColour.length) add(a.id, 'branding', `${offColour.length === 1 ? 'One text box uses' : `${offColour.length} text boxes use`} a colour outside the theme (${[...new Set(offColour.map((t) => t.colour.toUpperCase()))].slice(0, 3).join(', ')}).`);
    // A layout that would suit the content better.
    const s = suggestLayout(p, a.id);
    if (s && meta.layout !== 'title' && meta.layout !== 'section') add(a.id, 'layout', s.reason, s.layout);
    // The same point on several slides.
    for (const l of lines) {
      const k = norm(l);
      if (k.split(' ').length >= 4) seenLines.set(k, [...new Set([...(seenLines.get(k) ?? []), number.get(a.id)!])]);
    }
  }
  for (const [line, slides] of seenLines) {
    if (slides.length < 2) continue;
    for (const n of slides) add(order[n - 1].id, 'repeated', `The point “${line.slice(0, 60)}” is on slides ${slides.join(', ')}. Say it once, or say why it is repeated.`);
  }
  // Titles of ordinary slides in several different sizes.
  if (titleSizes.size > 2) {
    const sizes = [...titleSizes.entries()].sort((x, y) => y[1].length - x[1].length);
    for (const [, ids] of sizes.slice(1)) for (const id of ids) add(id, 'formatting', `Titles are in ${titleSizes.size} different sizes across the slides. One size for ordinary slides looks more consistent; “Redesign layout” sets it.`);
  }
  // The opening and the close.
  const first = visible[0], last = visible[visible.length - 1];
  if (first) {
    const fm = metaOf(p, first.id);
    const { title } = slideParts(p, first);
    if (!OPENING_LAYOUTS.has(fm.layout)) add(first.id, 'opening', 'The presentation opens straight into content. A title slide that names the subject and the speaker gives the audience a starting point.');
    else if (!title) add(first.id, 'opening', 'The opening slide has no title. Say what the presentation is about.');
  }
  if (last && visible.length >= 3) {
    const lm = metaOf(p, last.id);
    const { title, lines } = slideParts(p, last);
    if (lm.layout !== 'conclusion' && !CLOSING.test(title) && !lines.some((l) => CLOSING.test(l))) {
      add(last.id, 'conclusion', 'The presentation ends without a summary or a next step. “Add a summary slide” on the Check tab builds one from your slide titles.');
    }
  }
  return order.map((a, i) => {
    const meta = metaOf(p, a.id);
    const findings = out.get(a.id) ?? [];
    return { slideId: a.id, slideNumber: i + 1, title: slideParts(p, a).title || a.name, locked: meta.locked === true, plan: meta.plan ?? null, suggested: suggestPlan(findings), findings };
  });
}

/** A starting plan from the findings; the person decides. */
export function suggestPlan(findings: RefreshFinding[]): RefreshPlan {
  const has = (...c: RefreshCategory[]) => findings.some((f) => c.includes(f.category));
  if (!findings.length) return 'keep';
  if (has('placeholder', 'unclear', 'support')) return 'rewrite';
  if (has('outdated')) return 'update';
  if (has('layout', 'overlap', 'hierarchy', 'formatting', 'branding')) return 'redesign';
  return 'improve';
}

export const isLocked = (p: Presentation, id: string) => metaOf(p, id).locked === true;
export const unlockedIds = (p: Presentation, ids = p.deck.artboards.map((a) => a.id)) => ids.filter((id) => !isLocked(p, id));
export const setLocked = (p: Presentation, ids: string[], locked: boolean) => updateSlideMeta(p, ids, { locked: locked || undefined });
export function setPlan(p: Presentation, ids: string[], plan: RefreshPlan | null, moveTo?: string): Presentation {
  return updateSlideMeta(p, ids, { plan: plan ?? undefined, moveTo: plan === 'move' ? moveTo : undefined });
}

/* ---------- Design directions ---------- */

export interface Makeover { id: string; name: string; hint: string; theme: Theme; titleWeight?: number }
const t = (id: string, name: string, background: string, text: string, heading: string, accent: string, muted: string, headingFont: string, bodyFont: string): Theme =>
  ({ id: `makeover-${id}`, name, background, text, heading, accent, muted, headingFont, bodyFont });
/** Original design directions using the fonts bundled with KaiWriter, so they look the same offline. */
export const MAKEOVERS: Makeover[] = [
  { id: 'corporate', name: 'Modern corporate', hint: 'Clean white slides, navy titles and a confident blue.', theme: t('corporate', 'Modern corporate', '#FFFFFF', '#243B53', '#0B2545', '#1D5FD1', '#627D98', 'Inter', 'Inter') },
  { id: 'minimal', name: 'Minimalist', hint: 'Quiet greys and plenty of space.', theme: t('minimal', 'Minimalist', '#FAFAFA', '#3A3A3A', '#111111', '#4F5B66', '#6E6E6E', 'Inter', 'Inter') },
  { id: 'editorial', name: 'Premium editorial', hint: 'Warm paper, serif titles and a bronze accent, like a magazine.', theme: t('editorial', 'Premium editorial', '#FFFDF8', '#3B3530', '#1A1714', '#8C6A3B', '#6F655B', 'Tinos', 'Arimo') },
  { id: 'technology', name: 'Technology', hint: 'Dark slides with a bright cyan accent.', theme: t('technology', 'Technology', '#0B1220', '#CBD5E1', '#FFFFFF', '#22D3EE', '#94A3B8', 'Inter', 'Inter') },
  { id: 'architectural', name: 'Architectural', hint: 'Stone grey with a terracotta accent and plain sans-serif type.', theme: t('architectural', 'Architectural', '#F2F2EF', '#2E2E2E', '#1C1C1C', '#B04E26', '#5F5F5A', 'Arimo', 'Arimo') },
  { id: 'photo', name: 'Photography-led', hint: 'Near-black slides that let pictures stand out.', theme: t('photo', 'Photography-led', '#111111', '#E5E5E5', '#FFFFFF', '#F5C451', '#A3A3A3', 'Inter', 'Inter') },
  { id: 'data', name: 'Data-driven', hint: 'Crisp white with teal for figures and charts.', theme: t('data', 'Data-driven', '#FFFFFF', '#1F2933', '#0B3954', '#087E8B', '#5C6B73', 'Carlito', 'Carlito') },
  { id: 'luxury', name: 'Luxury business', hint: 'Deep midnight, cream type and a gold accent.', theme: t('luxury', 'Luxury business', '#10141C', '#E8E2D0', '#F4EBD0', '#C9A45C', '#A39E8F', 'Tinos', 'Arimo') },
  { id: 'education', name: 'Educational', hint: 'Friendly, warm and easy to read at the back of a room.', theme: t('education', 'Educational', '#FFFDF5', '#2D3748', '#2B5797', '#C05621', '#5A6473', 'Carlito', 'Carlito') },
  { id: 'infographic', name: 'Infographic', hint: 'Bold colour for diagrams and big numbers.', theme: t('infographic', 'Infographic', '#FFFFFF', '#243B53', '#102A43', '#D64527', '#5F6C7B', 'Inter', 'Inter') },
  { id: 'bold', name: 'Bold typography', hint: 'Heavy black titles with a red accent.', theme: t('bold', 'Bold typography', '#FFFFFF', '#1A1A1A', '#000000', '#D7261E', '#555555', 'Arimo', 'Arimo'), titleWeight: 800 },
  { id: 'mono', name: 'Professional monochrome', hint: 'Black, white and greys only.', theme: t('mono', 'Professional monochrome', '#FFFFFF', '#222222', '#000000', '#444444', '#6B6B6B', 'Arimo', 'Arimo') },
];

/** The ids of slides whose content differs between two versions of a presentation. */
export function changedSlides(before: Presentation, after: Presentation): string[] {
  const old = new Map(before.deck.artboards.map((a) => [a.id, a]));
  const out: string[] = [];
  after.deck.artboards.forEach((a, i) => {
    const b = old.get(a.id);
    const moved = before.deck.artboards[i]?.id !== a.id;
    if (!b || moved || b !== a && JSON.stringify(b) !== JSON.stringify(a) || JSON.stringify(metaOf(before, a.id)) !== JSON.stringify(metaOf(after, a.id))) out.push(a.id);
  });
  return out;
}

export interface RefreshResult { presentation: Presentation; changed: string[]; skippedLocked: number; message: string }
const result = (before: Presentation, after: Presentation, skippedLocked: number, what: string, none: string): RefreshResult => {
  const changed = changedSlides(before, after);
  const lock = skippedLocked ? ` ${skippedLocked} locked slide${skippedLocked === 1 ? ' was' : 's were'} left unchanged.` : '';
  return { presentation: after, changed, skippedLocked, message: (changed.length ? `${what} on ${changed.length} slide${changed.length === 1 ? '' : 's'}.` : none) + lock };
};

/** A new design direction (or a brand) on every unlocked slide: colours and fonts change, the words don't. */
export function applyMakeover(p: Presentation, m: Makeover | { name: string; theme: Theme; titleWeight?: number }): RefreshResult {
  const ids = unlockedIds(p);
  const all = ids.length === p.deck.artboards.length;
  // New slides follow the new design too; locked slides keep the look they have.
  let next = { ...applyTheme(p, m.theme, all ? undefined : ids), theme: m.theme };
  const weight = m.titleWeight;
  if (weight) {
    next = { ...next, deck: { ...next.deck, artboards: next.deck.artboards.map((a) => {
      if (!ids.includes(a.id)) return a;
      const roles = metaOf(next, a.id).roles ?? {};
      return { ...a, children: a.children.map((n) => (isText(n) && roles[n.id] === 'title' ? { ...n, fontWeight: weight } : n)) };
    }) } };
  }
  return result(p, next, p.deck.artboards.length - ids.length, `Applied “${m.name}”`, 'Every slide already looks like this.');
}

/** Moves each unlocked slide's content into the layout that suits it (the same text, rearranged). */
export function improveLayouts(p: Presentation, only?: string[]): RefreshResult {
  let next = p;
  const ids = unlockedIds(p, only);
  for (const id of ids) {
    const meta = metaOf(next, id);
    if (meta.layout === 'title' || meta.layout === 'section') continue;
    const s = suggestLayout(next, id);
    if (s) next = changeLayout(next, id, s.layout);
  }
  return result(p, next, (only ?? p.deck.artboards.map((a) => a.id)).length - ids.length, 'Changed the layout', 'Every slide’s layout already suits its content.');
}

/** Re-applies each slide's layout (or a better one), putting titles and boxes back in their places and sizes. */
export function redesignSlides(p: Presentation, ids: string[]): Presentation {
  let next = p;
  for (const id of unlockedIds(p, ids)) {
    const meta = metaOf(next, id);
    if (meta.layout === 'blank') continue;
    next = changeLayout(next, id, suggestLayout(next, id)?.layout ?? meta.layout);
  }
  return next;
}

/** The slide's one list box, when it is the only body text and there are 3 to 6 short points. */
function shortList(p: Presentation, a: Artboard): { box: TextNode; lines: string[] } | null {
  if (a.children.some((n) => n.type === 'image' || isDataBlock(n))) return null;
  const { body } = slideParts(p, a);
  if (body.length !== 1) return null;
  const box = body[0];
  const lines = box.text.split('\n').map((l) => l.replace(/^[\t•\-–*\s]+/, '').trim()).filter(Boolean);
  if (lines.length < 3 || lines.length > 6 || lines.some((l) => l.split(/\s+/).length > 10)) return null;
  return { box, lines };
}

/** Turns short lists on unlocked slides into diagrams of the same points (steps, a cycle, a pyramid…). */
export function listsToDiagrams(p: Presentation, layout: DiagramLayout = 'process', only?: string[]): RefreshResult {
  const th = themeOfPresentation(p);
  const ids = unlockedIds(p, only);
  const artboards = p.deck.artboards.map((a) => {
    if (!ids.includes(a.id)) return a;
    const list = shortList(p, a);
    if (!list) return a;
    const d = newDiagram(layout, th.accent, th.bodyFont);
    const data = { ...d, items: list.lines.map((text) => ({ text: text.replace(/^\d+[.)]\s*/, '') })) };
    const g = makeDataBlock(data, { x: list.box.x, y: list.box.y, w: list.box.w, h: list.box.h }, 'Diagram');
    return { ...a, children: a.children.map((n) => (n.id === list.box.id ? g : n)) };
  });
  return result(p, { ...p, deck: { ...p.deck, artboards } }, (only ?? p.deck.artboards.map((a) => a.id)).length - ids.length, 'Turned the list into a diagram', 'No unlocked slide has a short list of 3 to 6 points on its own.');
}

const FIGURE = /^(.{1,60}?)\s*(?:[:–—=]|\s-\s)\s*([£$€])?\s*(-?\d[\d,]*(?:\.\d+)?)\s*(%|k|m|bn)?$/i;
/** Lines of “label: figure”, taken exactly as written; null unless every line on the slide is one. */
export function figuresOnSlide(p: Presentation, a: Artboard): { box: TextNode; labels: string[]; values: number[]; format: NumberFormat; unit: string } | null {
  if (a.children.some((n) => n.type === 'image' || isDataBlock(n))) return null;
  const { body } = slideParts(p, a);
  if (body.length !== 1) return null;
  const lines = body[0].text.split('\n').map((l) => l.replace(/^[\t•\-–*\s]+/, '').trim()).filter(Boolean);
  if (lines.length < 2 || lines.length > 12) return null;
  const parsed = lines.map((l) => FIGURE.exec(l));
  if (parsed.some((m) => !m)) return null;
  const cur = new Set(parsed.map((m) => m![2] ?? ''));
  const suf = new Set(parsed.map((m) => (m![4] ?? '').toLowerCase()));
  // Mixed units can't share one axis.
  if (cur.size > 1 || suf.size > 1) return null;
  const c = [...cur][0], s = [...suf][0];
  const format: NumberFormat = s === '%' ? 'percent' : c === '£' && !s ? 'gbp' : c === '$' && !s ? 'usd' : c === '€' && !s ? 'eur' : 'plain';
  const values = parsed.map((m) => Number(m![3].replace(/,/g, '')));
  return { box: body[0], labels: parsed.map((m) => m![1].trim()), values: format === 'percent' ? values.map((v) => v / 100) : values, format, unit: `${c}${s}` };
}

/** Turns slides that list figures into a chart of exactly those figures. Nothing is estimated or added. */
export function figuresToCharts(p: Presentation, only?: string[]): RefreshResult {
  const th = themeOfPresentation(p);
  const ids = unlockedIds(p, only);
  const artboards = p.deck.artboards.map((a) => {
    if (!ids.includes(a.id)) return a;
    const f = figuresOnSlide(p, a);
    if (!f) return a;
    const shares = f.format === 'percent' && Math.abs(f.values.reduce((x, y) => x + y, 0) - 1) < 0.011;
    const base = newChart(shares ? 'doughnut' : 'column', th.bodyFont, [th.accent, ...PALETTE.filter((c) => c !== th.accent)]);
    const unitName = f.unit && !['£', '$', '€', '%'].includes(f.unit) ? ` (${f.unit})` : '';
    const data: ChartData = { ...base, categories: f.labels, series: [{ name: `Value${unitName}`, values: f.values, colour: th.accent }], format: f.format, legend: shares, dataLabels: true,
      colour: isLight(th.background) ? th.text : '#E5E7EB' };
    const g = makeDataBlock(data, { x: f.box.x, y: f.box.y, w: f.box.w, h: f.box.h }, 'Chart');
    return { ...a, children: a.children.map((n) => (n.id === f.box.id ? g : n)) };
  });
  return result(p, { ...p, deck: { ...p.deck, artboards } }, (only ?? p.deck.artboards.map((a) => a.id)).length - ids.length, 'Made a chart from the slide’s own figures', 'No unlocked slide lists figures as “label: number” on every line.');
}

/**
 * Carries out the slide plan where it can be done without writing new content: “Remove” hides
 * the slide (it can be shown again), “Move” moves it to the end of the chosen section and
 * “Redesign layout” re-applies a suitable layout. Improve, update, rewrite and replace need
 * new words, so they are listed for the person to do. Locked slides are never changed.
 */
export function applyPlan(p: Presentation): RefreshResult & { todo: Array<{ slideNumber: number; title: string; plan: RefreshPlan }> } {
  const reports = analyseForRefresh(p);
  let next = p;
  const todo: Array<{ slideNumber: number; title: string; plan: RefreshPlan }> = [];
  let skipped = 0;
  const redesign: string[] = [];
  for (const r of reports) {
    if (!r.plan || r.plan === 'keep') continue;
    if (r.locked) { skipped++; continue; }
    if (r.plan === 'remove') next = updateSlideMeta(next, [r.slideId], { hidden: true });
    else if (r.plan === 'redesign') redesign.push(r.slideId);
    else if (r.plan === 'move') {
      const to = metaOf(p, r.slideId).moveTo;
      const groups = sectionGroups(next);
      const g = groups.find((x) => x.section?.id === to);
      if (g) {
        const lastOfSection = g.slides.filter((s) => s.id !== r.slideId).pop();
        const order = next.deck.artboards.filter((a) => a.id !== r.slideId).map((a) => a.id);
        const at = lastOfSection ? order.indexOf(lastOfSection.id) + 1 : order.indexOf(g.section!.startSlideId);
        next = moveSlides(next, [r.slideId], at);
      } else todo.push({ slideNumber: r.slideNumber, title: r.title, plan: r.plan });
    } else todo.push({ slideNumber: r.slideNumber, title: r.title, plan: r.plan });
  }
  next = redesignSlides(next, redesign);
  const res = result(p, next, skipped, 'Carried out the plan', 'Nothing in the plan could be done automatically.');
  return { ...res, todo };
}
