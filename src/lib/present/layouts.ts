/**
 * KaiPresent slide layouts, themes and the repeated "master" items (footer, slide number, logo).
 *
 * A layout places ordinary KaiStudio objects and records what each is for (its role) in the
 * slide's metadata. Themes and layout changes work through those roles, so text the user typed
 * and objects they added themselves are never lost. Everything here is local and deterministic.
 */
import { makeImage, makeShape, makeText, type Artboard, type DesignNode, type TextNode } from '../design/model';
import { contrastRatio } from './contrast';
import { drawDataBlock, type DataBlock } from '../design/dataBlock';
import type { BrandProfile } from '../brand/brandProfile';
import { defaultMeta, insertSlides, metaOf, newSlide, type Master, type Presentation, type SlideMeta, type SlideRole, type Theme } from './model';

export const PLACEHOLDER: Record<string, string> = {
  title: 'Click twice to add a title',
  subtitle: 'Click twice to add a subtitle',
  body: 'Click twice to add text',
  quote: '“Click twice to add a quotation”',
  stat: '00%',
  caption: 'Click twice to add a caption',
};

export const THEMES: Theme[] = [
  { id: 'clean', name: 'Clean', background: '#FFFFFF', text: '#1F2933', heading: '#102A43', accent: '#2F6FED', muted: '#6B7581', headingFont: 'Inter', bodyFont: 'Inter' },
  { id: 'slate', name: 'Slate (dark)', background: '#14202E', text: '#D9E2EC', heading: '#FFFFFF', accent: '#3EBD93', muted: '#829AB1', headingFont: 'Inter', bodyFont: 'Inter' },
  { id: 'ivory', name: 'Ivory serif', background: '#FBF7EF', text: '#3B3326', heading: '#1F1A12', accent: '#A4622B', muted: '#7A6E5D', headingFont: 'Tinos', bodyFont: 'Arimo' },
  { id: 'forest', name: 'Forest', background: '#F4F7F3', text: '#26332A', heading: '#183A27', accent: '#2F855A', muted: '#617466', headingFont: 'Caladea', bodyFont: 'Carlito' },
  { id: 'sunrise', name: 'Sunrise', background: '#FFF8F3', text: '#3A2A28', heading: '#7A1E2C', accent: '#E8743B', muted: '#816C67', headingFont: 'Inter', bodyFont: 'Arimo' },
  { id: 'mono', name: 'Monochrome', background: '#FFFFFF', text: '#222222', heading: '#000000', accent: '#000000', muted: '#757575', headingFont: 'Arimo', bodyFont: 'Arimo' },
];
export const DEFAULT_THEME = THEMES[0];
/** Table cells are always light, so on a dark theme their text uses a dark colour to stay readable. */
export const tableTextColour = (th: Theme): string => ((contrastRatio(th.text, '#FFFFFF') ?? 21) >= 4.5 ? th.text : '#1F2933');
export const themeOfPresentation = (p: Presentation): Theme => p.theme ?? DEFAULT_THEME;

/** A theme from a brand profile: its colours by role and its heading and body fonts. */
export function themeFromBrand(b: BrandProfile): Theme {
  const c = (role: string, d: string) => b.colours.find((x) => x.role === role)?.hex.toUpperCase() ?? d;
  const bg = c('background', '#FFFFFF');
  return {
    id: `brand-${b.id}`.slice(0, 40), name: b.name.slice(0, 60) || 'Brand',
    background: bg, text: c('text', '#1F2933'), heading: c('primary', '#102A43'), accent: c('secondary', c('accent', '#2F6FED')), muted: c('neutral', '#7B8794'),
    headingFont: b.typography.heading.family || 'Inter', bodyFont: b.typography.body.family || 'Inter',
  };
}

export interface LayoutInfo { id: string; label: string; hint: string }
export const LAYOUTS: LayoutInfo[] = [
  { id: 'title', label: 'Title slide', hint: 'Title and subtitle, centred' },
  { id: 'title-content', label: 'Title and content', hint: 'Title with a bulleted list' },
  { id: 'section', label: 'Section divider', hint: 'Starts a new part of the talk' },
  { id: 'two-column', label: 'Two columns', hint: 'Title with two lists side by side' },
  { id: 'three-column', label: 'Three columns', hint: 'Title with three short points' },
  { id: 'comparison', label: 'Comparison', hint: 'Two headed columns to compare' },
  { id: 'image-text', label: 'Picture and text', hint: 'A picture beside a list' },
  { id: 'full-image', label: 'Full picture', hint: 'A picture filling the slide, with a caption' },
  { id: 'timeline', label: 'Timeline', hint: 'Four steps along a line' },
  { id: 'quote', label: 'Quotation', hint: 'A large quotation and who said it' },
  { id: 'statistics', label: 'Statistics', hint: 'Three big numbers with labels' },
  { id: 'conclusion', label: 'Conclusion', hint: 'Key points and a closing line' },
  { id: 'blank', label: 'Blank', hint: 'An empty slide' },
];

interface Slot { role: SlideRole; node: DesignNode }

/** The objects a layout places on a slide of this size, in this theme. */
export function layoutSlots(layout: string, w: number, h: number, th: Theme): Slot[] {
  const m = w * 0.07, top = h * 0.1, bodyTop = h * 0.3, inner = w - m * 2;
  const t = h * 0.075, b = h * 0.036;
  const text = (role: SlideRole, s: string, x: number, y: number, bw: number, bh: number, style: Partial<TextNode>): Slot =>
    ({ role, node: makeText(s, { x, y, w: bw, h: bh }, { fontFamily: role === 'title' || role === 'stat' ? th.headingFont : th.bodyFont, colour: th.text, lineHeight: 1.2, name: role[0].toUpperCase() + role.slice(1), ...style }) });
  const title = (y = top, al: TextNode['align'] = 'left', size = t): Slot => text('title', PLACEHOLDER.title, m, y, inner, size * 1.3, { fontSize: size, fontWeight: 700, colour: th.heading, align: al });
  // `null`: plain paragraphs (an `undefined` argument would take the default, bullets).
  const body = (role: SlideRole, x: number, y: number, bw: number, bh: number, list: TextNode['list'] | null = 'bullet', size = b): Slot =>
    text(role, PLACEHOLDER.body, x, y, bw, bh, { fontSize: size, ...(list ? { list } : {}), lineHeight: 1.35 });
  const accent = (x: number, y: number, bw: number, bh: number, fill = th.accent): Slot => ({ role: 'accent', node: { ...makeShape('rect', { x, y, w: bw, h: bh }, fill), name: 'Accent' } });
  const picture = (x: number, y: number, bw: number, bh: number): Slot => ({ role: 'picture', node: { ...makeShape('rect', { x, y, w: bw, h: bh }, th.muted), name: 'Picture placeholder', opacity: 0.25 } });
  const gap = w * 0.04;
  switch (layout) {
    case 'title': return [
      title(h * 0.34, 'center', h * 0.1),
      accent(w / 2 - w * 0.06, h * 0.52, w * 0.12, Math.max(2, h * 0.008)),
      text('subtitle', PLACEHOLDER.subtitle, m, h * 0.57, inner, b * 1.6, { fontSize: b * 1.15, colour: th.muted, align: 'center' }),
    ];
    case 'section': return [
      accent(0, 0, w * 0.035, h),
      text('subtitle', 'SECTION', m, h * 0.36, inner, b * 1.4, { fontSize: b * 0.8, colour: th.accent, letterSpacing: 2, fontWeight: 700, transform: 'uppercase' }),
      title(h * 0.43, 'left', h * 0.09),
    ];
    case 'title-content': return [title(), body('body', m, bodyTop, inner, h * 0.58)];
    case 'two-column': {
      const cw = (inner - gap) / 2;
      return [title(), body('body', m, bodyTop, cw, h * 0.58), body('body2', m + cw + gap, bodyTop, cw, h * 0.58)];
    }
    case 'three-column': {
      const cw = (inner - gap * 2) / 3;
      return [title(), ...(['body', 'body2', 'body3'] as SlideRole[]).flatMap((r, i) => [
        accent(m + i * (cw + gap), bodyTop - h * 0.03, cw * 0.25, Math.max(2, h * 0.006)),
        body(r, m + i * (cw + gap), bodyTop, cw, h * 0.55, null),
      ])];
    }
    case 'comparison': {
      const cw = (inner - gap) / 2;
      return [title(),
        text('subtitle', 'Option A', m, bodyTop - h * 0.04, cw, b * 1.5, { fontSize: b * 1.1, fontWeight: 700, colour: th.accent }),
        text('caption', 'Option B', m + cw + gap, bodyTop - h * 0.04, cw, b * 1.5, { fontSize: b * 1.1, fontWeight: 700, colour: th.accent }),
        body('body', m, bodyTop + h * 0.05, cw, h * 0.52), body('body2', m + cw + gap, bodyTop + h * 0.05, cw, h * 0.52)];
    }
    case 'image-text': {
      const pw = inner * 0.48;
      return [title(), picture(m, bodyTop, pw, h * 0.58), body('body', m + pw + gap, bodyTop, inner - pw - gap, h * 0.58)];
    }
    case 'full-image': return [
      picture(0, 0, w, h),
      { role: 'accent', node: { ...makeShape('rect', { x: 0, y: h * 0.78, w, h: h * 0.22 }, '#000000'), name: 'Caption band', opacity: 0.45 } },
      text('caption', PLACEHOLDER.caption, m, h * 0.83, inner, b * 1.6, { fontSize: b * 1.2, colour: '#FFFFFF', fontWeight: 600 }),
    ];
    case 'timeline': {
      const y = h * 0.52, sw = inner / 4;
      return [title(), accent(m, y, inner, Math.max(2, h * 0.006)),
        ...(['body', 'body2', 'body3', 'caption'] as SlideRole[]).flatMap((r, i) => [
          { role: 'accent' as SlideRole, node: { ...makeShape('ellipse', { x: m + i * sw + sw / 2 - h * 0.02, y: y - h * 0.017, w: h * 0.04, h: h * 0.04 }, th.accent), name: 'Milestone' } },
          text(r, `Step ${i + 1}`, m + i * sw + sw * 0.05, y + h * 0.06, sw * 0.9, h * 0.25, { fontSize: b * 0.9, align: 'center' }),
        ])];
    }
    case 'quote': return [
      accent(m, h * 0.3, Math.max(3, w * 0.006), h * 0.32),
      text('quote', PLACEHOLDER.quote, m + w * 0.04, h * 0.28, inner - w * 0.04, h * 0.3, { fontSize: h * 0.06, fontFamily: th.headingFont, italic: true, colour: th.heading }),
      text('caption', '— Name, role', m + w * 0.04, h * 0.66, inner - w * 0.04, b * 1.5, { fontSize: b, colour: th.muted }),
    ];
    case 'statistics': {
      const cw = (inner - gap * 2) / 3;
      return [title(), ...(['stat', 'body', 'body2'] as const).flatMap((_, i) => [
        text((['stat', 'subtitle', 'caption'] as SlideRole[])[i], PLACEHOLDER.stat, m + i * (cw + gap), h * 0.37, cw, h * 0.14, { fontSize: h * 0.085, fontWeight: 700, colour: th.accent, fontFamily: th.headingFont, align: 'center' }),
        text((['body', 'body2', 'body3'] as SlideRole[])[i], 'What the number means', m + i * (cw + gap), h * 0.56, cw, h * 0.15, { fontSize: b * 0.9, align: 'center', colour: th.muted }),
      ])];
    }
    case 'conclusion': return [title(), body('body', m, bodyTop, inner, h * 0.45, 'bullet'),
      accent(m, h * 0.8, inner, Math.max(1, h * 0.003), th.muted),
      text('caption', 'Thank you — questions welcome', m, h * 0.83, inner, b * 1.5, { fontSize: b, colour: th.accent, fontWeight: 600 })];
    default: return [];
  }
}

const isText = (n: DesignNode): n is TextNode => n.type === 'text';
/** Text the user has typed (not the layout's prompt). */
const typed = (n: DesignNode) => isText(n) && n.text.trim() !== '' && !Object.values(PLACEHOLDER).includes(n.text) && !/^Step \d$|^Option [AB]$|^SECTION$|^What the number means$|^— Name, role$|^Thank you — questions welcome$/.test(n.text);

/** A new slide made from a layout, in the presentation's theme, with the master items on it. */
export function layoutSlide(p: Presentation, layout: string, name: string): { artboard: Artboard; meta: SlideMeta } {
  const th = themeOfPresentation(p);
  const slots = layoutSlots(layout, p.size.w, p.size.h, th);
  const a = newSlide(p.size, name, slots.map((s) => s.node), th.background);
  const meta: SlideMeta = { ...defaultMeta(layout), roles: Object.fromEntries(slots.map((s) => [s.node.id, s.role])) };
  return { artboard: a, meta };
}

export function addLayoutSlide(p: Presentation, layout: string, afterId?: string | null): { presentation: Presentation; id: string } {
  const s = layoutSlide(p, layout, `Slide ${p.deck.artboards.length + 1}`);
  return { presentation: applyMaster(insertSlides(p, [s], afterId)), id: s.artboard.id };
}

/**
 * Re-lays a slide out. What the user typed in a role moves into the new layout's place for it;
 * typed text, pictures and other objects with no place in the new layout stay where they are,
 * so nothing is lost. Undo restores the old layout.
 */
export function changeLayout(p: Presentation, slideId: string, layout: string): Presentation {
  const a = p.deck.artboards.find((x) => x.id === slideId);
  if (!a) return p;
  const th = themeOfPresentation(p);
  const meta = metaOf(p, slideId);
  const roles = meta.roles ?? {};
  const slots = layoutSlots(layout, p.size.w, p.size.h, th);
  const byRole = new Map<SlideRole, DesignNode>();
  for (const n of a.children) { const r = roles[n.id]; if (r && !byRole.has(r)) byRole.set(r, n); }
  const used = new Set<string>();
  const out: DesignNode[] = [];
  const newRoles: Record<string, SlideRole> = {};
  for (const s of slots) {
    const old = byRole.get(s.role);
    let node = s.node;
    if (old && isText(old) && isText(s.node) && typed(old)) {
      node = { ...s.node, text: old.text, ...(old.runs ? { runs: old.runs } : {}) };
      used.add(old.id);
    } else if (old && s.role === 'picture' && old.type === 'image') {
      node = { ...old, x: s.node.x, y: s.node.y, w: s.node.w, h: s.node.h, fit: 'cover' };
      used.add(old.id);
    }
    out.push(node);
    newRoles[node.id] = s.role;
  }
  // Kept: everything the user made or typed that the new layout has no place for; dropped: unused empty prompts and layout decoration.
  const kept = a.children.filter((n) => {
    if (used.has(n.id)) return false;
    const r = roles[n.id];
    if (!r) return true;
    if (r === 'footer' || r === 'number' || r === 'logo') return false;
    if (r === 'accent') return false;
    if (r === 'picture') return n.type === 'image';
    return typed(n);
  });
  for (const n of kept) if (roles[n.id] && roles[n.id] !== 'picture') newRoles[n.id] = roles[n.id];
  const children = [...out, ...kept];
  const artboards = p.deck.artboards.map((x) => (x.id === slideId ? { ...x, children } : x));
  return applyMaster({ ...p, deck: { ...p.deck, artboards }, slides: { ...p.slides, [slideId]: { ...meta, layout, roles: newRoles } } });
}

/** Puts a picture into a picture placeholder (or replaces a placed picture), filling its frame. */
export function fillPicture(p: Presentation, slideId: string, nodeId: string, src: string, nw: number, nh: number, name: string): Presentation {
  const a = p.deck.artboards.find((x) => x.id === slideId);
  const old = a?.children.find((n) => n.id === nodeId);
  if (!a || !old) return p;
  const img = { ...makeImage(src, { x: old.x, y: old.y, w: old.w, h: old.h }, nw, nh, name), fit: 'cover' as const };
  const artboards = p.deck.artboards.map((x) => (x.id === slideId ? { ...x, children: x.children.map((n) => (n.id === nodeId ? img : n)) } : x));
  const meta = metaOf(p, slideId);
  const roles = { ...(meta.roles ?? {}) };
  delete roles[nodeId]; roles[img.id] = 'picture';
  return { ...p, deck: { ...p.deck, artboards }, slides: { ...p.slides, [slideId]: { ...meta, roles } } };
}

/**
 * Applies a theme to some slides (all when `ids` is missing): backgrounds, and the fonts and
 * colours of the layout's own objects. Text the user typed is kept; objects the user added
 * themselves keep their own look.
 */
export function applyTheme(p: Presentation, th: Theme, ids?: string[]): Presentation {
  const old = themeOfPresentation(p);
  const artboards = p.deck.artboards.map((a) => {
    if (ids && !ids.includes(a.id)) return a;
    const roles = metaOf(p, a.id).roles ?? {};
    const children = a.children.map((n): DesignNode => {
      const r = roles[n.id];
      // A table still in the old theme's colours follows the new theme; one coloured by hand keeps its colours.
      const d = (n as DesignNode & { data?: DataBlock }).data;
      if (n.type === 'group' && d?.kind === 'table' && d.accent.toUpperCase() === old.accent.toUpperCase()) {
        return drawDataBlock({ ...n, data: { ...d, accent: th.accent, colour: tableTextColour(th), fontFamily: d.fontFamily === old.bodyFont ? th.bodyFont : d.fontFamily } } as Parameters<typeof drawDataBlock>[0]);
      }
      if (!r) return n;
      if (isText(n)) {
        const heading = r === 'title' || r === 'stat' || r === 'quote';
        const colour = r === 'title' || r === 'quote' ? th.heading : r === 'stat' || (n.colour.toUpperCase() === old.accent.toUpperCase()) ? th.accent : n.colour.toUpperCase() === old.muted.toUpperCase() ? th.muted : n.colour.toUpperCase() === '#FFFFFF' && r === 'caption' ? n.colour : th.text;
        return { ...n, colour, fontFamily: heading ? th.headingFont : th.bodyFont };
      }
      if (r === 'accent' && 'fill' in n && n.fill && n.fill.toUpperCase() !== '#000000') return { ...n, fill: n.fill.toUpperCase() === old.muted.toUpperCase() ? th.muted : th.accent };
      if (r === 'picture' && n.type === 'rect') return { ...n, fill: th.muted };
      return n;
    });
    return { ...a, background: th.background, children };
  });
  return applyMaster({ ...p, theme: ids ? p.theme ?? th : th, deck: { ...p.deck, artboards } });
}

export const DEFAULT_MASTER: Master = { footer: '', showFooter: false, showNumber: false, showLogo: false, skipTitle: true };

/**
 * Keeps the master items (footer, slide number, logo) on every slide up to date. They are ordinary
 * locked objects with fixed ids, so exports and thumbnails show them with no extra work, and
 * numbers follow the slides when they are reordered. Slides that already match are left alone.
 */
export function applyMaster(p: Presentation): Presentation {
  const m = p.master;
  const th = themeOfPresentation(p);
  const { w, h } = p.size;
  const size = Math.max(8, h * 0.022), y = h - h * 0.065, margin = w * 0.04;
  let changed = false;
  const slides = { ...p.slides };
  const artboards = p.deck.artboards.map((a, i) => {
    const meta = metaOf(p, a.id);
    const skip = !m || meta.hideMaster === true || (m.skipTitle && (meta.layout === 'title' || meta.layout === 'section'));
    const want: Array<{ role: SlideRole; node: DesignNode }> = [];
    const onDark = luminance(a.background ?? th.background) < 0.4;
    const ink = onDark ? '#D9E2EC' : th.muted;
    if (m && !skip && m.showFooter && m.footer.trim()) want.push({ role: 'footer', node: { ...makeText(m.footer.trim(), { x: margin, y, w: w * 0.6, h: size * 1.3 }, { fontSize: size, colour: ink, fontFamily: th.bodyFont, name: 'Footer' }), id: `${a.id}-kpm-footer`, locked: true } });
    if (m && !skip && m.showNumber) want.push({ role: 'number', node: { ...makeText(String(i + 1), { x: w - margin - w * 0.1, y, w: w * 0.1, h: size * 1.3 }, { fontSize: size, colour: ink, fontFamily: th.bodyFont, align: 'right', name: 'Slide number' }), id: `${a.id}-kpm-number`, locked: true } });
    if (m && !skip && m.showLogo && m.logo) {
      const lh = h * 0.07, lw = Math.min(w * 0.2, lh * ((m.logoW ?? 1) / (m.logoH ?? 1)));
      want.push({ role: 'logo', node: { ...makeImage(m.logo, { x: w - margin - lw, y: h * 0.04, w: lw, h: lh }, m.logoW ?? 100, m.logoH ?? 100, 'Logo'), id: `${a.id}-kpm-logo`, locked: true } });
    }
    const isMaster = (n: DesignNode) => /-kpm-(footer|number|logo)$/.test(n.id);
    const have = a.children.filter(isMaster);
    const strip = (n: DesignNode) => JSON.stringify(n);
    if (have.length === want.length && have.every((n, k) => strip(n) === strip(want[k].node))) return a;
    changed = true;
    const roles = Object.fromEntries(Object.entries(meta.roles ?? {}).filter(([id]) => !/-kpm-(footer|number|logo)$/.test(id)));
    for (const x of want) roles[x.node.id] = x.role;
    slides[a.id] = { ...meta, roles };
    return { ...a, children: [...a.children.filter((n) => !isMaster(n)), ...want.map((x) => x.node)] };
  });
  return changed ? { ...p, slides, deck: { ...p.deck, artboards } } : p;
}

function luminance(hex: string): number {
  const v = /^#([0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!v) return 1;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Text boxes on a slide that run past its bottom or right edge. */
export function overflowingText(a: Artboard): TextNode[] {
  return a.children.filter((n): n is TextNode => isText(n) && !n.hidden && !/-kpm-/.test(n.id) && (n.y + n.h > a.h + 0.5 || n.x + n.w > a.w + 0.5) && n.y < a.h && n.x < a.w);
}

/**
 * Splits a list box that runs off the slide: the paragraphs that fit stay, the rest go onto a
 * copy of the slide placed right after it (same layout and title, marked "(continued)").
 */
export function splitOverflow(p: Presentation, slideId: string, nodeId: string, fit: (n: TextNode) => TextNode): { presentation: Presentation; id: string } | null {
  const a = p.deck.artboards.find((x) => x.id === slideId);
  const n = a?.children.find((x): x is TextNode => x.id === nodeId && isText(x));
  if (!a || !n) return null;
  const fits = (t: TextNode) => { const f = fit(t); return f.y + f.h <= a.h - a.h * 0.08; };
  const paras = n.text.split('\n');
  let keep = paras.length - 1;
  while (keep > 0 && !fits({ ...n, text: paras.slice(0, keep).join('\n'), runs: undefined })) keep--;
  if (keep <= 0 || keep >= paras.length) return null;
  const first = fit({ ...n, text: paras.slice(0, keep).join('\n'), runs: undefined });
  const rest = paras.slice(keep).join('\n');
  const meta = metaOf(p, slideId);
  const roles = meta.roles ?? {};
  const s = layoutSlide(p, meta.layout || 'title-content', `${a.name} (continued)`.slice(0, 120));
  const sRoles = s.meta.roles ?? {};
  const titleOld = a.children.find((x) => roles[x.id] === 'title');
  const bodyRole = roles[n.id] ?? 'body';
  const children = s.artboard.children.map((x) => {
    const r = sRoles[x.id];
    if (r === 'title' && titleOld && isText(titleOld) && isText(x) && typed(titleOld)) return { ...x, text: `${titleOld.text} (continued)` };
    if (r === bodyRole && isText(x)) return fit({ ...x, text: rest, list: n.list, fontSize: n.fontSize, x: n.x, y: n.y, w: n.w });
    return x;
  });
  // A slide without a matching body place gets a copy of the box itself.
  if (!s.artboard.children.some((x) => sRoles[x.id] === bodyRole)) children.push(fit({ ...n, id: `${n.id.slice(0, 60)}-c`, text: rest, runs: undefined }));
  const next = { artboard: { ...s.artboard, background: a.background, children }, meta: { ...s.meta, notes: '' } };
  const artboards = p.deck.artboards.map((x) => (x.id === slideId ? { ...x, children: x.children.map((c) => (c.id === nodeId ? first : c)) } : x));
  const withFirst = { ...p, deck: { ...p.deck, artboards } };
  return { presentation: applyMaster(insertSlides(withFirst, [next], slideId)), id: next.artboard.id };
}

/** Plain-words warnings for theme colours that are hard to read on the background. */
export function themeWarnings(t: Theme): string[] {
  const out: string[] = [];
  const check = (fg: string, what: string, min: number) => {
    const r = contrastRatio(fg, t.background);
    if (r !== null && r < min) out.push(`${what} is hard to read on the background (${r.toFixed(1)} : 1; aim for ${min} : 1 or more).`);
  };
  check(t.text, 'Text', 4.5); check(t.heading, 'Titles', 3); check(t.muted, 'Quiet text', 3);
  return out;
}
