/**
 * KaiPresent templates: original, editable presentations built from the slide layouts, with
 * example text to replace, and ready-made single slides for any presentation. Finding templates
 * (search, filters, suggestions) is done here too, by plain word matching on this device; no AI.
 */
import { newId } from '../brand/brandProfile';
import { makeText, type Artboard, type TextNode } from '../design/model';
import { drawDataBlock, makeDataBlock, newTable } from '../design/dataBlock';
import { newPresentation, insertSlides, type Presentation, type SlideMeta, type SlideSize, type Theme } from './model';
import { THEMES, applyMaster, layoutSlide, tableTextColour, themeOfPresentation } from './layouts';
import { TEMPLATE_CATALOGUE, type Fill, type TemplateInfo } from './templateCatalogue';
import { SLIDE_LIBRARY } from './slideLibrary';

export type { TemplateInfo } from './templateCatalogue';
export { TEMPLATE_COLLECTIONS, TEMPLATE_STYLES } from './templateCatalogue';
export { SLIDE_LIBRARY } from './slideLibrary';
export const PRESENTATION_TEMPLATES: TemplateInfo[] = TEMPLATE_CATALOGUE;

type Fit = (n: TextNode) => TextNode;

/** One slide from a layout and its text, in the presentation's theme. A `table` replaces the body. */
export function filledSlide(p: Presentation, layout: string, fill: Fill, name: string, fit: Fit = (n) => n): { artboard: Artboard; meta: SlideMeta } {
  const s = layoutSlide(p, layout, (fill.name ?? name).slice(0, 60));
  const roles = { ...(s.meta.roles ?? {}) };
  let children = s.artboard.children.map((n) => {
    const r = roles[n.id];
    if (!r || n.type !== 'text' || fill[r] === undefined) return n;
    return fit({ ...(n as TextNode), text: fill[r]! });
  });
  // An empty optional box is removed rather than left showing a prompt.
  children = children.filter((n) => !(n.type === 'text' && roles[n.id] && roles[n.id] !== 'title' && fill[roles[n.id]] === ''));
  if (fill.table?.length) {
    const th: Theme = themeOfPresentation(p);
    const body = children.find((n) => roles[n.id] === 'body');
    const box = body ? { x: body.x, y: body.y, w: body.w, h: body.h } : { x: p.size.w * 0.07, y: p.size.h * 0.3, w: p.size.w * 0.86, h: p.size.h * 0.58 };
    children = children.filter((n) => n !== body);
    if (body) delete roles[body.id];
    const width = Math.max(...fill.table.map((r) => r.length));
    const t = newTable(fill.table.length, width, th.accent, th.bodyFont);
    const fontSize = Math.max(10, Math.round(p.size.h * (fill.table.length > 6 || width > 6 ? 0.019 : 0.024)));
    const data = { ...t, colour: tableTextColour(th), fontSize, rows: fill.table.map((r) => Array.from({ length: width }, (_, c) => r[c] ?? '')) };
    const h = Math.min(box.h - (fill.tableNote ? p.size.h * 0.08 : 0), fontSize * 2.2 * fill.table.length);
    const block = makeDataBlock(data, { ...box, h }, 'Table');
    children.push(drawDataBlock(block as typeof block & { data: NonNullable<typeof block.data> }));
    if (fill.tableNote) children.push(fit(makeText(fill.tableNote, { x: box.x, y: box.y + h + p.size.h * 0.025, w: box.w, h: p.size.h * 0.06 }, { fontFamily: th.bodyFont, fontSize: p.size.h * 0.026, colour: th.muted, name: 'Note' })));
  }
  // Roles only for the boxes that are still on the slide.
  const kept = new Set(children.map((n) => n.id));
  for (const id of Object.keys(roles)) if (!kept.has(id)) delete roles[id];
  return { artboard: { ...s.artboard, children }, meta: { ...s.meta, roles, notes: fill.notes ?? '' } };
}

const themeFor = (tpl: TemplateInfo, theme?: Theme) => theme ?? THEMES.find((t) => t.id === tpl.theme) ?? THEMES[0];

/**
 * A new presentation from a template, in its own theme (or the one given, such as a brand's);
 * the template itself is never changed.
 */
export function presentationFromTemplate(id: string, size: SlideSize, fit: Fit = (n) => n, theme?: Theme): Presentation | null {
  const tpl = PRESENTATION_TEMPLATES.find((t) => t.id === id);
  if (!tpl) return null;
  const base = newPresentation(tpl.name, size);
  let p: Presentation = { ...base, theme: themeFor(tpl, theme), deck: { ...base.deck, artboards: [] }, slides: {} };
  const artboards: Artboard[] = []; const slides: Presentation['slides'] = {};
  for (const [i, [layout, fill]] of tpl.slides.entries()) {
    const s = filledSlide(p, layout, fill, (fill.title ?? `Slide ${i + 1}`).replace(/\n/g, ' '), fit);
    const a = { ...s.artboard, id: newId() };
    artboards.push(a);
    slides[a.id] = s.meta;
  }
  p = { ...p, deck: { ...p.deck, artboards }, slides };
  return applyMaster(p);
}

/** Just the first slide of a template, for a preview card (cheaper than making the whole presentation). */
export function templateCover(id: string, size: SlideSize, fit: Fit = (n) => n): Artboard | null {
  const tpl = PRESENTATION_TEMPLATES.find((t) => t.id === id);
  if (!tpl || !tpl.slides.length) return null;
  const base = newPresentation(tpl.name, size);
  const [layout, fill] = tpl.slides[0];
  return filledSlide({ ...base, theme: themeFor(tpl) }, layout, fill, 'Cover', fit).artboard;
}

/** Adds a ready-made slide after `afterId`, drawn in this presentation's theme, size and master items. */
export function addLibrarySlide(p: Presentation, libraryId: string, afterId: string | null, fit: Fit = (n) => n): { presentation: Presentation; id: string } | null {
  const item = SLIDE_LIBRARY.find((s) => s.id === libraryId);
  if (!item) return null;
  const s = filledSlide(p, item.layout, item.fill, item.name, fit);
  return { presentation: applyMaster(insertSlides(p, [s], afterId)), id: s.artboard.id };
}

// ───────────── Finding templates ─────────────

/** Words people use for the same thing, so "gantt", "schedule" and "programme" find the same templates. */
const SAME: string[][] = [
  ['quote', 'quotation', 'estimate', 'price', 'pricing', 'costs', 'cost'],
  ['schedule', 'programme', 'program', 'timeline', 'gantt', 'plan', 'planning'],
  ['pitch', 'sales', 'sell', 'selling', 'offer'],
  ['investor', 'investors', 'funding', 'investment', 'raise', 'startup'],
  ['report', 'update', 'status', 'progress'],
  ['finance', 'financial', 'accounts', 'budget', 'money', 'results'],
  ['training', 'lesson', 'teach', 'teaching', 'course', 'workshop', 'class'],
  ['safety', 'health', 'induction', 'toolbox', 'ppe'],
  ['renovation', 'refurbishment', 'kitchen', 'bathroom', 'builder', 'building', 'construction', 'trades'],
  ['electrical', 'electrician', 'rewire', 'wiring', 'lighting'],
  ['photo', 'photos', 'photography', 'pictures', 'portfolio', 'gallery'],
  ['risk', 'risks', 'issues', 'hazards'],
  ['roles', 'responsibilities', 'raci', 'who does what'],
  ['company', 'business', 'about', 'introduction', 'profile'],
  ['event', 'party', 'celebration', 'wedding', 'birthday', 'anniversary'],
  ['charity', 'fundraising', 'appeal', 'donation'],
  ['research', 'study', 'findings', 'academic', 'university'],
];
const words = (s: string) => s.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9£]+/).filter((w) => w.length > 1);
const stem = (w: string) => w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '');
function expand(w: string): string[] {
  const out = new Set([w, stem(w)]);
  for (const g of SAME) if (g.some((x) => x === w || stem(x) === stem(w))) g.forEach((x) => { out.add(x); out.add(stem(x)); });
  return [...out];
}
const haystack = (t: TemplateInfo) => {
  const text = [t.name, t.description, t.purpose, t.category, t.style, ...t.tags, ...t.audiences].join(' ');
  return new Set(words(text).flatMap((w) => [w, stem(w)]));
};
const STOP = new Set(['a', 'an', 'the', 'for', 'to', 'of', 'and', 'or', 'in', 'on', 'my', 'our', 'with', 'about', 'presentation', 'slides', 'deck', 'template', 'i', 'we', 'need', 'want', 'make', 'who', 'what', 'does', 'do', 'is', 'how', 'it', 'be']);

/** How well a template matches some words: higher is better, 0 is no match. */
export function scoreTemplate(t: TemplateInfo, text: string): number {
  const hay = haystack(t);
  const name = new Set(words(t.name).map(stem));
  let score = 0;
  // A phrase people use for something ("who does what") counts as its other words.
  const lower = ` ${words(text).join(' ')} `;
  const extra = SAME.filter((g) => g.some((x) => x.includes(' ') && lower.includes(` ${x} `))).flatMap((g) => g.filter((x) => !x.includes(' ')));
  for (const w of [...words(text).filter((x) => !STOP.has(x)), ...extra]) {
    if (name.has(stem(w))) score += 3;
    if (hay.has(w) || hay.has(stem(w))) score += 2;
    else if (expand(w).some((x) => hay.has(x))) score += 1;
  }
  return score;
}

export interface TemplateFilter {
  query?: string;
  collection?: string;
  audience?: string;
  style?: string;
  /** 'short' up to 5 slides, 'medium' 6–7, 'long' 8 or more. */
  length?: '' | 'short' | 'medium' | 'long';
  /** Only these ids (favourites, for example). */
  only?: string[];
}
const lengthOf = (n: number) => (n <= 5 ? 'short' : n <= 7 ? 'medium' : 'long');

/** Templates matching the filters; with a query, best matches first. */
export function searchTemplates(list: TemplateInfo[], f: TemplateFilter): TemplateInfo[] {
  let out = list.filter((t) => (!f.collection || t.category === f.collection) && (!f.audience || t.audiences.includes(f.audience))
    && (!f.style || t.style === f.style) && (!f.length || lengthOf(t.slides.length) === f.length) && (!f.only || f.only.includes(t.id)));
  const q = (f.query ?? '').trim();
  if (q) {
    const scored = out.map((t) => ({ t, s: scoreTemplate(t, q) })).filter((x) => x.s > 0);
    scored.sort((a, b) => b.s - a.s || a.t.name.localeCompare(b.t.name));
    out = scored.map((x) => x.t);
  }
  return out;
}

/** Up to `n` templates that suit a description of the presentation ("a quote for a bathroom refit"). */
export function recommendTemplates(list: TemplateInfo[], brief: string, n = 3): TemplateInfo[] {
  return searchTemplates(list, { query: brief }).slice(0, n);
}
