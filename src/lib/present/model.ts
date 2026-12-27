/**
 * KaiPresent: the presentation document.
 *
 * A presentation keeps its slides as KaiStudio artboards inside `deck`, so the slide canvas,
 * rendering, PDF export, undo and version history are the ones KaiStudio already uses. What
 * only presentations have (speaker notes, hidden slides, sections, layouts, transitions) lives
 * in `slides`, keyed by the artboard's id. One canonical document serves the editor, the
 * slideshow and every export.
 */
import { newId } from '../brand/brandProfile';
import { MAX_ARTBOARDS, normalizeDesign } from '../design/designStore';
import { refreshDataBlocks } from '../design/dataBlock';
import { PT_PER_PX, cloneNode, type Artboard, type Design, type DesignNode } from '../design/model';

export const PRESENTATION_FORMAT = 'kaipresent';
export const PRESENTATION_VERSION = 1;
/** The most slides a presentation can hold (the same limit as KaiStudio artboards). */
export const MAX_SLIDES = MAX_ARTBOARDS;
const MAX_NOTES = 20_000;
const MAX_SECTIONS = 100;

import { normalizeAnimations, TRANSITIONS as TRANSITION_LIST, type Animation, type TransitionKind } from './animation';
import { normalizeStory, type Story } from './story';
import { normalizeComments, type SlideComment } from './comments';
export type { TransitionKind } from './animation';
export interface SlideMeta {
  /** Speaker notes, plain text. */
  notes: string;
  hidden: boolean;
  /** The layout the slide was made from (title, title-content, blank…), for re-applying later. */
  layout: string;
  transition: TransitionKind;
  /** Advance automatically after this many seconds in the slideshow (0: on click). */
  advanceAfter: number;
  /** What the layout's objects are for (title, body, picture…), keyed by object id; themes and layout changes use it. */
  roles?: Record<string, SlideRole>;
  /** Figures on the slide that came from an AI reply and were not in what was sent: listed by the review until checked. */
  check?: string[];
  /** Object animations, in playing order. */
  animations?: Animation[];
  /** Leave the master items (footer, number, logo) off this slide only. */
  hideMaster?: boolean;
  /** Exact figures from another app (a KaiInvoice quotation): the review lists any that are no longer on the slide. */
  figures?: { source: string; values: string[] };
  /** Refresh Studio: a locked slide is left exactly as it is by every refresh change. */
  locked?: boolean;
  /** Refresh Studio: what to do with this slide in the refresh. */
  plan?: RefreshPlan;
  /** Refresh Studio: the section to move the slide to, when the plan is “move”. */
  moveTo?: string;
}
export type RefreshPlan = 'keep' | 'improve' | 'redesign' | 'update' | 'rewrite' | 'remove' | 'replace' | 'move';
export const REFRESH_PLANS: RefreshPlan[] = ['keep', 'improve', 'redesign', 'update', 'rewrite', 'remove', 'replace', 'move'];
export type SlideRole = 'title' | 'subtitle' | 'body' | 'body2' | 'body3' | 'quote' | 'stat' | 'caption' | 'picture' | 'accent' | 'footer' | 'number' | 'logo';
export const SLIDE_ROLES: SlideRole[] = ['title', 'subtitle', 'body', 'body2', 'body3', 'quote', 'stat', 'caption', 'picture', 'accent', 'footer', 'number', 'logo'];
/** Colours and fonts shared by every slide. */
export interface Theme {
  id: string; name: string;
  background: string; text: string; heading: string; accent: string; muted: string;
  headingFont: string; bodyFont: string;
}
/** Items repeated on every slide, like a slide master's footer. */
export interface Master {
  footer: string; showFooter: boolean; showNumber: boolean;
  /** A logo picture (data URL) in the top-right corner. */
  logo?: string; logoW?: number; logoH?: number; showLogo: boolean;
  /** Leave the footer, number and logo off title and section slides. */
  skipTitle: boolean;
}
/** A named section starting at a slide; it runs until the next section. */
export interface Section { id: string; name: string; startSlideId: string; collapsed?: boolean }
export interface SlideSize { id: string; label: string; w: number; h: number }
export interface Presentation {
  format: typeof PRESENTATION_FORMAT;
  version: typeof PRESENTATION_VERSION;
  id: string;
  name: string;
  description: string;
  author: string;
  brandId: string | null;
  createdAt: number;
  updatedAt: number;
  /** Slide size in points, the same for every slide. */
  size: SlideSize;
  /** The slides, in order, as artboards (positions are not used). */
  deck: Design;
  slides: Record<string, SlideMeta>;
  sections: Section[];
  folder?: string;
  favourite?: boolean;
  /** A small picture of the first slide, for the list of presentations. */
  thumb?: string;
  theme?: Theme;
  master?: Master;
  /** Set on a presentation saved as a reusable template (a company template, say); using it makes a copy. */
  template?: { category: string; savedAt: number };
  /** The Story Studio storyboard this presentation was planned with, linked to its slides. */
  story?: Story;
  /** The last practice run: seconds spent on each slide. Kept on this device with the presentation. */
  rehearsal?: { at: number; seconds: Record<string, number> };
  /** Review comments on slides and objects. They travel with the file. */
  comments?: SlideComment[];
}

const px = (n: number) => n * PT_PER_PX;
/** Slide sizes in points. 16:9 and 4:3 match PowerPoint's own sizes (13.333 × 7.5 in and 10 × 7.5 in). */
export const SLIDE_SIZES: SlideSize[] = [
  { id: 'wide', label: 'Widescreen 16:9', w: px(1280), h: px(720) },
  { id: 'standard', label: 'Standard 4:3', w: px(960), h: px(720) },
  { id: 'portrait', label: 'Portrait 9:16', w: px(720), h: px(1280) },
  { id: 'a4', label: 'A4 portrait', w: 595.28, h: 841.89 },
  { id: 'a4l', label: 'A4 landscape', w: 841.89, h: 595.28 },
  { id: 'square', label: 'Square 1:1', w: px(1080), h: px(1080) },
];
/** A custom size, from a width and height in pixels (at 96 per inch, as PowerPoint measures). */
export function customSize(wPx: number, hPx: number): SlideSize {
  const w = Math.round(Math.min(5000, Math.max(100, wPx || 0)));
  const h = Math.round(Math.min(5000, Math.max(100, hPx || 0)));
  return { id: 'custom', label: `Custom ${w} × ${h}`, w: px(w), h: px(h) };
}

export const defaultMeta = (layout = 'blank'): SlideMeta => ({ notes: '', hidden: false, layout, transition: 'none', advanceAfter: 0 });

export function newSlide(size: SlideSize, name: string, children: DesignNode[] = [], background: string | null = '#FFFFFF'): Artboard {
  return { id: newId(), name, x: 0, y: 0, w: size.w, h: size.h, background, unit: 'px', bleed: 0, safe: 0, children };
}

export function newPresentation(name = 'Untitled presentation', size: SlideSize = SLIDE_SIZES[0], brandId: string | null = null): Presentation {
  const now = Date.now();
  const first = newSlide(size, 'Slide 1');
  return {
    format: PRESENTATION_FORMAT, version: PRESENTATION_VERSION, id: newId(), name, description: '', author: '', brandId,
    createdAt: now, updatedAt: now, size,
    deck: { format: 'kaiwriter-design', version: 2, id: newId(), name, brandId, createdAt: now, updatedAt: now, artboards: [first] },
    slides: { [first.id]: defaultMeta('blank') }, sections: [],
  };
}

/** The slide's extra settings, defaulting any that are missing. */
export const metaOf = (p: Presentation, slideId: string): SlideMeta => p.slides[slideId] ?? defaultMeta();

/* ---------- Slide operations (each returns a new presentation) ---------- */

const withDeck = (p: Presentation, artboards: Artboard[], slides = p.slides, sections = p.sections): Presentation => {
  const ids = new Set(artboards.map((a) => a.id));
  const keptSlides = Object.fromEntries(Object.entries(slides).filter(([id]) => ids.has(id)));
  const keptSections = sections.filter((s) => ids.has(s.startSlideId));
  return { ...p, deck: { ...p.deck, artboards }, slides: keptSlides, sections: keptSections };
};

export class SlideLimitError extends Error {
  constructor() { super(`A presentation can hold up to ${MAX_SLIDES} slides.`); }
}

/** Adds slides after the slide `afterId` (at the end when it is missing). */
export function insertSlides(p: Presentation, slides: Array<{ artboard: Artboard; meta?: SlideMeta }>, afterId?: string | null): Presentation {
  if (p.deck.artboards.length + slides.length > MAX_SLIDES) throw new SlideLimitError();
  const at = afterId ? p.deck.artboards.findIndex((a) => a.id === afterId) + 1 : p.deck.artboards.length;
  const index = at <= 0 && afterId ? p.deck.artboards.length : at;
  const artboards = [...p.deck.artboards.slice(0, index), ...slides.map((s) => s.artboard), ...p.deck.artboards.slice(index)];
  const metas = { ...p.slides };
  for (const s of slides) metas[s.artboard.id] = s.meta ?? defaultMeta();
  return withDeck(p, artboards, metas);
}

export function addBlankSlide(p: Presentation, afterId?: string | null): { presentation: Presentation; id: string } {
  const slide = newSlide(p.size, `Slide ${p.deck.artboards.length + 1}`);
  return { presentation: insertSlides(p, [{ artboard: slide, meta: defaultMeta('blank') }], afterId), id: slide.id };
}

/** Deep copies of slides with new ids for every slide and object. */
export function copySlides(p: Presentation, ids: string[]): Array<{ artboard: Artboard; meta: SlideMeta }> {
  return p.deck.artboards.filter((a) => ids.includes(a.id)).map((a) => {
    const id = newId();
    const children = a.children.map((n) => cloneNode(n));
    const meta = { ...metaOf(p, a.id) };
    // Roles follow the copied objects to their new ids; repeated master items get the new slide's ids.
    if (meta.roles) {
      const roles: Record<string, SlideRole> = {};
      a.children.forEach((n, i) => { const r = meta.roles![n.id]; if (r) roles[children[i].id] = r; });
      meta.roles = roles;
    }
    // Animations follow their objects to the new ids, and get ids of their own.
    if (meta.animations) {
      const to = new Map(a.children.map((n, i) => [n.id, children[i].id]));
      meta.animations = meta.animations.filter((x) => to.has(x.nodeId)).map((x) => ({ ...x, id: newId(), nodeId: to.get(x.nodeId)! }));
    }
    for (let i = 0; i < children.length; i++) {
      const m = /-kpm-(footer|number|logo)$/.exec(a.children[i].id);
      if (m) { delete meta.roles?.[children[i].id]; children[i] = { ...children[i], id: `${id}-kpm-${m[1]}` }; (meta.roles ??= {})[children[i].id] = m[1] as SlideRole; }
    }
    return { artboard: { ...JSON.parse(JSON.stringify(a)) as Artboard, id, children }, meta };
  });
}

export function duplicateSlides(p: Presentation, ids: string[]): { presentation: Presentation; ids: string[] } {
  const copies = copySlides(p, ids).map((c) => ({ ...c, artboard: { ...c.artboard, name: `${c.artboard.name} copy`.slice(0, 120) } }));
  const last = [...p.deck.artboards].reverse().find((a) => ids.includes(a.id))?.id ?? null;
  return { presentation: insertSlides(p, copies, last), ids: copies.map((c) => c.artboard.id) };
}

/** Deletes slides. The last slide is never deleted, so a presentation always has one. */
export function deleteSlides(p: Presentation, ids: string[]): Presentation {
  const left = p.deck.artboards.filter((a) => !ids.includes(a.id));
  if (!left.length) return p;
  // A section whose first slide is deleted starts at the next slide that stays, if it has one in the section.
  const order = p.deck.artboards.map((a) => a.id);
  const starts = new Set(p.sections.map((s) => s.startSlideId));
  const sections = p.sections.map((s) => {
    if (!ids.includes(s.startSlideId)) return s;
    for (let i = order.indexOf(s.startSlideId) + 1; i < order.length && !(starts.has(order[i]) && !ids.includes(order[i])); i++) {
      if (!ids.includes(order[i])) return { ...s, startSlideId: order[i] };
    }
    return s;
  });
  return withDeck(p, left, p.slides, sections);
}

/** Moves slides (keeping their order) so they start at `toIndex` among the remaining slides. */
export function moveSlides(p: Presentation, ids: string[], toIndex: number): Presentation {
  const moving = p.deck.artboards.filter((a) => ids.includes(a.id));
  if (!moving.length) return p;
  const rest = p.deck.artboards.filter((a) => !ids.includes(a.id));
  const at = Math.max(0, Math.min(rest.length, toIndex));
  return withDeck(p, [...rest.slice(0, at), ...moving, ...rest.slice(at)]);
}

export function updateSlideMeta(p: Presentation, ids: string[], patch: Partial<SlideMeta>): Presentation {
  const slides = { ...p.slides };
  for (const id of ids) if (p.deck.artboards.some((a) => a.id === id)) slides[id] = { ...metaOf(p, id), ...patch };
  return { ...p, slides };
}

export function addSection(p: Presentation, startSlideId: string, name: string): Presentation {
  if (p.sections.length >= MAX_SECTIONS || !p.deck.artboards.some((a) => a.id === startSlideId)) return p;
  const others = p.sections.filter((s) => s.startSlideId !== startSlideId);
  return { ...p, sections: [...others, { id: newId(), name: name.trim().slice(0, 80) || 'Section', startSlideId }] };
}
export function renameSection(p: Presentation, id: string, name: string): Presentation {
  return { ...p, sections: p.sections.map((s) => (s.id === id ? { ...s, name: name.slice(0, 80) } : s)) };
}
export function removeSection(p: Presentation, id: string): Presentation {
  return { ...p, sections: p.sections.filter((s) => s.id !== id) };
}
export function toggleSection(p: Presentation, id: string): Presentation {
  return { ...p, sections: p.sections.map((s) => (s.id === id ? { ...s, collapsed: !s.collapsed } : s)) };
}

/** The slides grouped by section, in order. Slides before the first section are in a group with no section. */
export function sectionGroups(p: Presentation): Array<{ section: Section | null; slides: Artboard[] }> {
  const starts = new Map(p.sections.map((s) => [s.startSlideId, s]));
  const groups: Array<{ section: Section | null; slides: Artboard[] }> = [];
  for (const a of p.deck.artboards) {
    const s = starts.get(a.id);
    if (s || !groups.length) groups.push({ section: s ?? null, slides: [] });
    groups[groups.length - 1].slides.push(a);
  }
  return groups;
}

/** The slides shown in the slideshow, in order (hidden ones left out). */
export const visibleSlides = (p: Presentation): Artboard[] => p.deck.artboards.filter((a) => !metaOf(p, a.id).hidden);

/* ---------- The one-slide view the canvas edits ---------- */

/** The deck as the canvas sees it: just the slide being edited, so other slides are never drawn or hit. */
export function slideView(p: Presentation, slideId: string): Design {
  const a = p.deck.artboards.find((x) => x.id === slideId) ?? p.deck.artboards[0];
  return { ...p.deck, artboards: [{ ...a, x: 0, y: 0 }] };
}
/** Puts the canvas's edited one-slide view back into the presentation. */
export function mergeSlideView(p: Presentation, view: Design): Presentation {
  const edited = view.artboards[0];
  if (!edited) return p;
  // Tables and charts that were moved or resized are drawn again for their new box.
  const artboards = p.deck.artboards.map((a) => (a.id === edited.id ? { ...edited, x: 0, y: 0, children: refreshDataBlocks(edited.children) } : a));
  return { ...p, deck: { ...p.deck, artboards } };
}

/* ---------- Checking stored or imported presentations ---------- */

const str = (v: unknown, max: number, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const num = (v: unknown, min: number, max: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const TRANSITIONS: TransitionKind[] = TRANSITION_LIST.map((t) => t.id);
const THUMB = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const ID = /^[\w-]{1,64}$/;

export interface NormalizeReport { droppedSlides: number }

/**
 * Checks a stored or imported presentation; returns null when it is not one. Slides beyond the
 * limit are reported in `report`, never dropped without saying so.
 */
export function normalizePresentation(v: unknown, report?: NormalizeReport): Presentation | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  if (p.format !== PRESENTATION_FORMAT) return null;
  const rawDeck = p.deck as Record<string, unknown> | undefined;
  const rawCount = Array.isArray(rawDeck?.artboards) ? rawDeck!.artboards.length : 0;
  const deck = normalizeDesign(rawDeck);
  if (!deck) return null;
  if (report) report.droppedSlides = Math.max(0, rawCount - deck.artboards.length);
  const sizeIn = (p.size ?? {}) as Record<string, unknown>;
  const first = deck.artboards[0];
  const size: SlideSize = {
    id: str(sizeIn.id, 20, 'custom') || 'custom', label: str(sizeIn.label, 60, 'Custom') || 'Custom',
    w: num(sizeIn.w, 50, 20000, first.w), h: num(sizeIn.h, 50, 20000, first.h),
  };
  // Every slide takes the presentation's size.
  deck.artboards = deck.artboards.map((a) => ({ ...a, x: 0, y: 0, w: size.w, h: size.h, bleed: 0 }));
  const metasIn = (p.slides && typeof p.slides === 'object' ? p.slides : {}) as Record<string, Record<string, unknown>>;
  const slides: Record<string, SlideMeta> = {};
  for (const a of deck.artboards) {
    const m = metasIn[a.id] ?? {};
    slides[a.id] = {
      notes: str(m.notes, MAX_NOTES), hidden: m.hidden === true, layout: str(m.layout, 40, 'blank') || 'blank',
      transition: TRANSITIONS.find((t) => t === m.transition) ?? 'none', advanceAfter: num(m.advanceAfter, 0, 3600, 0),
    };
    const roles = rolesOf(m.roles, a);
    if (roles) slides[a.id].roles = roles;
    const check = Array.isArray(m.check) ? m.check.filter((c): c is string => typeof c === 'string').map((c) => c.slice(0, 60)).slice(0, 30) : [];
    if (check.length) slides[a.id].check = check;
    const animations = normalizeAnimations(m.animations, a);
    if (animations) slides[a.id].animations = animations;
    if (m.hideMaster === true) slides[a.id].hideMaster = true;
    if (m.locked === true) slides[a.id].locked = true;
    const plan = REFRESH_PLANS.find((x) => x === m.plan);
    if (plan) slides[a.id].plan = plan;
    if (plan === 'move' && typeof m.moveTo === 'string' && m.moveTo) slides[a.id].moveTo = m.moveTo.slice(0, 60);
    const f = m.figures as { source?: unknown; values?: unknown } | undefined;
    if (f && typeof f === 'object' && Array.isArray(f.values)) {
      const values = f.values.filter((v): v is string => typeof v === 'string' && v.length > 0).map((v) => v.slice(0, 40)).slice(0, 40);
      if (values.length) slides[a.id].figures = { source: str(f.source, 120), values };
    }
  }
  const ids = new Set(deck.artboards.map((a) => a.id));
  const sections: Section[] = (Array.isArray(p.sections) ? p.sections : []).slice(0, MAX_SECTIONS)
    .map((s: Record<string, unknown>) => ({ id: typeof s?.id === 'string' && ID.test(s.id) ? s.id : newId(), name: str(s?.name, 80, 'Section') || 'Section', startSlideId: str(s?.startSlideId, 64), ...(s?.collapsed === true ? { collapsed: true } : {}) }))
    .filter((s) => ids.has(s.startSlideId))
    .filter((s, i, all) => all.findIndex((x) => x.startSlideId === s.startSlideId) === i);
  const now = Date.now();
  return {
    format: PRESENTATION_FORMAT, version: PRESENTATION_VERSION,
    id: typeof p.id === 'string' && ID.test(p.id) ? p.id : newId(),
    name: str(p.name, 120, 'Untitled presentation') || 'Untitled presentation',
    description: str(p.description, 2000), author: str(p.author, 120),
    brandId: typeof p.brandId === 'string' ? p.brandId.slice(0, 64) : null,
    createdAt: num(p.createdAt, 0, 1e14, now), updatedAt: num(p.updatedAt, 0, 1e14, now),
    size, deck, slides, sections,
    ...(typeof p.folder === 'string' && p.folder.trim() ? { folder: p.folder.trim().slice(0, 60) } : {}),
    ...(p.favourite === true ? { favourite: true } : {}),
    ...(typeof p.thumb === 'string' && THUMB.test(p.thumb) && p.thumb.length < 300_000 ? { thumb: p.thumb } : {}),
    ...(themeOf(p.theme) ? { theme: themeOf(p.theme)! } : {}),
    ...(masterOf(p.master) ? { master: masterOf(p.master)! } : {}),
    ...(() => { const c = normalizeComments(p.comments, new Set(deck.artboards.map((x) => x.id))); return c.length ? { comments: c } : {}; })(),
    ...(rehearsalOf(p.rehearsal, deck.artboards) ? { rehearsal: rehearsalOf(p.rehearsal, deck.artboards)! } : {}),
    ...(p.story ? (() => { const st = normalizeStory(p.story); return st ? { story: st } : {}; })() : {}),
    ...(p.template && typeof p.template === 'object' ? { template: { category: str((p.template as Record<string, unknown>).category, 60) || 'My templates', savedAt: num((p.template as Record<string, unknown>).savedAt, 0, 1e14, now) } } : {}),
  };
}

function rehearsalOf(v: unknown, artboards: Artboard[]): Presentation['rehearsal'] | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as { at?: unknown; seconds?: unknown };
  if (typeof r.at !== 'number' || !Number.isFinite(r.at) || !r.seconds || typeof r.seconds !== 'object') return null;
  const ids = new Set(artboards.map((a) => a.id));
  const seconds: Record<string, number> = {};
  for (const [id, s] of Object.entries(r.seconds as Record<string, unknown>)) {
    if (ids.has(id) && typeof s === 'number' && Number.isFinite(s) && s >= 0) seconds[id] = Math.min(1800, Math.round(s));
  }
  return Object.keys(seconds).length ? { at: r.at, seconds } : null;
}

function rolesOf(v: unknown, a: Artboard): Record<string, SlideRole> | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const ids = new Set(a.children.map((n) => n.id));
  const out = Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([id, r]) => ids.has(id) && SLIDE_ROLES.includes(r as SlideRole))) as Record<string, SlideRole>;
  return Object.keys(out).length ? out : undefined;
}
const HEX = /^#[0-9a-f]{6}$/i;
const FONT = (v: unknown, d: string) => (typeof v === 'string' ? v.slice(0, 80).replace(/[^\w .'-]/g, '') || d : d);
export function themeOf(v: unknown): Theme | null {
  if (!v || typeof v !== 'object') return null;
  const t = v as Record<string, unknown>;
  const c = (k: string) => (typeof t[k] === 'string' && HEX.test(t[k] as string) ? t[k] as string : null);
  const cols = ['background', 'text', 'heading', 'accent', 'muted'].map(c);
  if (cols.some((x) => !x)) return null;
  return { id: str(t.id, 40, 'custom') || 'custom', name: str(t.name, 60, 'Custom') || 'Custom', background: cols[0]!, text: cols[1]!, heading: cols[2]!, accent: cols[3]!, muted: cols[4]!,
    headingFont: FONT(t.headingFont, 'Inter'), bodyFont: FONT(t.bodyFont, 'Inter') };
}
const LOGO = /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/;
export function masterOf(v: unknown): Master | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as Record<string, unknown>;
  const logo = typeof m.logo === 'string' && LOGO.test(m.logo) && m.logo.length < 6_000_000 ? m.logo : undefined;
  return { footer: str(m.footer, 200), showFooter: m.showFooter === true, showNumber: m.showNumber === true, showLogo: m.showLogo === true && Boolean(logo), skipTitle: m.skipTitle !== false,
    ...(logo ? { logo, logoW: num(m.logoW, 1, 50000, 100), logoH: num(m.logoH, 1, 50000, 100) } : {}) };
}
