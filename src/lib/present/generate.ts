/**
 * The layout engine: an outline becomes an editable presentation, placed by rules rather than by
 * an AI. Each outline slide picks one of the presentation layouts, its text goes into that
 * layout's boxes (fitted where the caller passes a measurer), tables and charts become editable
 * data blocks, and document pictures fill picture frames. Every object stays editable.
 */
import { drawDataBlock, chartFromGrid, makeDataBlock, newChart, newTable, type ChartData, type NumberFormat } from '../design/dataBlock';
import { newId } from '../brand/brandProfile';
import { makeText, type Artboard, type DesignNode, type TextNode } from '../design/model';
import { applyMaster, fillPicture, layoutSlide, tableTextColour, THEMES } from './layouts';
import { newPresentation, type Presentation, type SlideMeta, type SlideRole, type SlideSize, type Theme } from './model';
import type { Outline, OutlineSlide } from './outline';
import { unverifiedFigures } from './aiUsage';

/** The presentation layout an outline slide uses. */
export function layoutFor(s: OutlineSlide): string {
  switch (s.kind) {
    case 'title': return 'title';
    case 'section': return 'section';
    case 'agenda': return 'title-content';
    case 'columns': return s.points.length === 3 ? 'three-column' : s.points.length > 6 ? 'two-column' : 'title-content';
    case 'comparison': return 'comparison';
    case 'timeline': return s.points.length >= 2 && s.points.length <= 4 ? 'timeline' : 'title-content';
    case 'statistics': return s.points.length >= 1 && s.points.length <= 3 ? 'statistics' : 'title-content';
    case 'picture': return 'image-text';
    case 'quote': return 'quote';
    case 'conclusion': return 'conclusion';
    case 'table': case 'chart': return 'title-content';
    default: return s.points.length > 6 ? 'two-column' : 'title-content';
  }
}

const formatFor = (rows: string[][]): NumberFormat => {
  const cells = rows.slice(1).flatMap((r) => r.slice(1));
  return cells.some((c) => c.includes('£')) ? 'gbp' : cells.some((c) => c.includes('$')) ? 'usd' : cells.some((c) => c.includes('€')) ? 'eur' : cells.some((c) => c.includes('%')) ? 'percent' : 'plain';
};

/** The text for each of a layout's boxes, by role. */
function fills(s: OutlineSlide, layout: string): Partial<Record<SlideRole, string>> {
  const lines = (xs: string[]) => xs.join('\n');
  const half = Math.ceil(s.points.length / 2);
  switch (layout) {
    case 'title': return { title: s.title, subtitle: s.message || ' ' };
    case 'section': return { title: s.title, subtitle: 'SECTION' };
    case 'two-column': return { title: s.title, body: lines(s.points.slice(0, half)), body2: lines(s.points.slice(half)) };
    case 'three-column': return { title: s.title, body: s.points[0] ?? '', body2: s.points[1] ?? '', body3: s.points[2] ?? '' };
    case 'comparison': return { title: s.title, subtitle: s.labels[0] ?? 'Option A', caption: s.labels[1] ?? 'Option B', body: lines(s.points), body2: lines(s.points2) };
    case 'timeline': { const [a, b, c, d] = s.points; return { title: s.title, body: a ?? '', body2: b ?? '', body3: c ?? '', caption: d ?? '' }; }
    case 'statistics': { const [a, b, c] = s.points; const [la, lb, lc] = s.points2; return { title: s.title, stat: a ?? '', subtitle: b ?? '', caption: c ?? '', body: la ?? '', body2: lb ?? '', body3: lc ?? '' }; }
    case 'quote': return { quote: s.message ? `“${s.message.replace(/^[“"]|[”"]$/g, '')}”` : '', caption: s.labels[0] ? `— ${s.labels[0]}` : '' };
    case 'conclusion': return { title: s.title, body: lines(s.points), caption: s.message || ' ' };
    case 'image-text': return { title: s.title, body: lines(s.points) };
    default: return { title: s.title, body: s.kind === 'table' || s.kind === 'chart' ? '' : lines(s.points) };
  }
}

export interface GenerateOptions {
  theme?: Theme;
  /** Fits a text box's text to its box (the editor passes its measurer); identity in tests. */
  fit?: (n: TextNode) => TextNode;
  name?: string;
  /** For an AI-made outline: the text it was made from. Figures on a slide that are not in it are listed for checking. */
  checkAgainst?: string;
}

/** A new presentation from a checked outline. The outline and any source document are not changed. */
export function presentationFromOutline(o: Outline, size: SlideSize, options: GenerateOptions = {}): Presentation {
  const fit = options.fit ?? ((n: TextNode) => n);
  const theme = options.theme ?? THEMES[0];
  const base = newPresentation(options.name ?? o.title, size);
  let p: Presentation = { ...base, theme, deck: { ...base.deck, artboards: [] }, slides: {} };
  const artboards: Artboard[] = []; const slides: Presentation['slides'] = {};
  const pictures: Array<{ slideId: string; nodeId: string; s: OutlineSlide }> = [];
  for (const s of o.slides) {
    const layout = layoutFor(s);
    const made = layoutSlide(p, layout, (s.title || 'Slide').slice(0, 60));
    const roles = { ...(made.meta.roles ?? {}) };
    const want = fills(s, layout);
    let children: DesignNode[] = made.artboard.children.map((n) => {
      const r = roles[n.id];
      if (!r || n.type !== 'text' || want[r] === undefined) return n;
      return fit({ ...(n as TextNode), text: want[r]! });
    });
    // Empty optional boxes (a missing third column, an unused timeline step) are removed, not left as prompts.
    children = children.filter((n) => !(n.type === 'text' && roles[n.id] && want[roles[n.id]] === '' && roles[n.id] !== 'title'));
    if (s.kind === 'table' || s.kind === 'chart') {
      const body = children.find((n) => roles[n.id] === 'body');
      const box = body ? { x: body.x, y: body.y, w: body.w, h: body.h } : { x: size.w * 0.07, y: size.h * 0.3, w: size.w * 0.86, h: size.h * 0.58 };
      children = children.filter((n) => n !== body);
      if (body) delete roles[body.id];
      const rows = s.table.length ? s.table : [['Item', 'Value'], ['[Item]', '[Value]']];
      let block;
      if (s.kind === 'chart') {
        const c: ChartData = { ...newChart('column', theme.bodyFont), title: s.message, format: formatFor(rows), colour: theme.text };
        block = makeDataBlock(chartFromGrid(rows, c).data, box, 'Chart');
      } else {
        const t = newTable(rows.length, Math.max(...rows.map((r) => r.length)), theme.accent, theme.bodyFont);
        const width = Math.max(...rows.map((r) => r.length));
        const data = { ...t, colour: tableTextColour(theme), rows: rows.map((r) => Array.from({ length: width }, (_, c) => r[c] ?? '')), fontSize: rows.length > 10 ? 11 : 14 };
        const rowH = data.fontSize * 2.2;
        const h = Math.min(box.h - (s.message ? size.h * 0.08 : 0), rowH * rows.length);
        block = makeDataBlock(data, { ...box, h }, 'Table');
        // A line under the table (what a price includes, where figures come from).
        if (s.message) children.push(fit(makeText(s.message, { x: box.x, y: box.y + h + size.h * 0.025, w: box.w, h: size.h * 0.06 }, { fontFamily: theme.bodyFont, fontSize: size.h * 0.03, colour: theme.muted, name: 'Note' })));
      }
      children.push(drawDataBlock(block as typeof block & { data: NonNullable<typeof block.data> }));
    }
    const unverified = options.checkAgainst !== undefined ? unverifiedFigures([s.title, s.message, ...s.points, ...s.points2, ...s.labels, ...s.table.flat()].join('\n'), options.checkAgainst) : [];
    const meta: SlideMeta = { ...made.meta, roles, ...(unverified.length ? { check: unverified } : {}), notes: [s.notes, s.sources.length ? `Source: ${s.sources.join('; ')}` : ''].filter(Boolean).join('\n\n').slice(0, 10000) };
    const id = newId();
    artboards.push({ ...made.artboard, id, children });
    slides[id] = meta;
    if (s.image) {
      const frame = children.find((n) => roles[n.id] === 'picture');
      if (frame) pictures.push({ slideId: id, nodeId: frame.id, s });
    }
  }
  p = { ...p, deck: { ...p.deck, artboards }, slides };
  for (const { slideId, nodeId, s } of pictures) p = fillPicture(p, slideId, nodeId, s.image!.src, s.image!.w, s.image!.h, s.image!.alt || 'Picture');
  // Picture descriptions from the document become the pictures' alt text.
  p = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((a) => {
    const src = pictures.find((x) => x.slideId === a.id)?.s.image;
    return src ? { ...a, children: a.children.map((n) => (n.type === 'image' && src.alt ? { ...n, alt: src.alt } : n)) } : a;
  }) } };
  return applyMaster(p);
}
