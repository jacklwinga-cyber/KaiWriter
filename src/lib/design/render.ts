/** Draws designs as SVG — the same markup on screen and in exported files. */
import { centre, pathData, polygonPoints, type Artboard, type DesignNode, type PathNode, type ShapeNode, type TextNode, UNIT_PT } from './model';
import { filterDefs, paintDefs } from './style';
import { hasRuns, segments, type Segment } from './richText';

export interface OutlinePart { d: string; colour?: string }
export type Measure = (text: string, font: string, letterSpacing: number) => number;
export const ASCENT = 0.8;

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
const n2 = (n: number) => String(Math.round(n * 100) / 100);
const colour = (c: string | null | undefined) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : 'none');

export function cssFont(t: Pick<TextNode, 'fontFamily' | 'fontSize' | 'fontWeight' | 'italic'>): string {
  return `${t.italic ? 'italic ' : ''}${t.fontWeight} ${t.fontSize}px ${fontStack(t.fontFamily)}`;
}
export function fontStack(family: string): string {
  const safe = family.replace(/[";{}<>\\]/g, '');
  const serif = /tinos|caladea|georgia|times|garamond|serif/i.test(safe) && !/sans/i.test(safe);
  const mono = /cousine|courier|mono/i.test(safe);
  return `"${safe}", ${mono ? 'monospace' : serif ? 'serif' : 'sans-serif'}`;
}

export interface TextLine {
  text: string; width: number; baseline: number; x: number; last: boolean; start: number; end: number;
  /** List text: how far this line starts from the box's left edge, and the bullet or number on a paragraph's first line. */
  indent?: number; marker?: { text: string; x: number };
}

/** List markers by nesting level. */
const BULLETS = ['•', '–', '▪', '•', '–'];
const roman = (n: number) => { let s = ''; for (const [v, r] of [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']] as const) while (n >= v) { s += r; n -= v; } return s; };
const alpha = (n: number) => { let s = ''; while (n > 0) { n--; s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26); } return s; };
export function listMarker(kind: 'bullet' | 'number', level: number, n: number): string {
  if (kind === 'bullet') return BULLETS[level % BULLETS.length];
  const l = level % 3;
  return `${l === 0 ? n : l === 1 ? alpha(n) : roman(n)}.`;
}
/** The width of one list level: the marker's column, and the step for each nested level. */
export const listStep = (t: Pick<TextNode, 'fontSize'>) => t.fontSize * 1.3;
export interface TextLayout { lines: TextLine[]; height: number; lineAdvance: number }

/** The text as drawn (capitals applied). */
export const shownText = (t: Pick<TextNode, 'text' | 'transform'>) => (t.transform === 'uppercase' ? t.text.toUpperCase() : t.text);

/** Breaks a text node into lines that fit its width and works out where each line sits. */
export function layoutText(t: TextNode, measure: Measure): TextLayout {
  const content = shownText(t);
  const width = Math.max(1, t.w);
  const rich = hasRuns(t) ? segments(t) : null;
  const baseFont = cssFont(t);
  // Width of content[a, b), measuring each styled stretch in its own font.
  const mr = (a: number, b: number): number => {
    if (b <= a) return 0;
    if (!rich) return measure(content.slice(a, b), baseFont, t.letterSpacing);
    let w = 0, parts = 0;
    for (const s of rich) {
      const lo = Math.max(a, s.a), hi = Math.min(b, s.b);
      if (hi <= lo) continue;
      w += measure(content.slice(lo, hi), segFont(t, s), t.letterSpacing);
      parts++;
    }
    return w + Math.max(0, parts - 1) * t.letterSpacing;
  };
  type Raw = { text: string; width: number; last: boolean; start: number; end: number; indent: number; marker?: string };
  const lines: Raw[] = [];
  const trimEnd = (a: number, b: number) => { while (b > a && /\s/.test(content[b - 1])) b--; return b; };
  let indent = 0, marker: string | undefined;
  const push = (a: number, b: number, last: boolean) => { const e = trimEnd(a, b); lines.push({ text: content.slice(a, e), width: mr(a, e), last, start: a, end: e, indent, marker }); marker = undefined; };
  const step = listStep(t), counters: number[] = [];
  let p0 = 0;
  for (const rawPara of content.split('\n')) {
    // List paragraphs: leading tabs give the level; the text starts after the marker's column.
    let lead = 0;
    if (t.list) while (lead < rawPara.length && lead < 4 && rawPara[lead] === '\t') lead++;
    const para = rawPara.slice(lead);
    const q0 = p0 + lead;
    if (t.list && para.trim()) {
      counters.length = lead + 1;
      counters[lead] = (counters[lead] ?? 0) + 1;
      for (let i = 0; i < lead; i++) counters[i] ??= 1;
      marker = listMarker(t.list, lead, counters[lead]);
      indent = (lead + 1) * step;
    } else { marker = undefined; indent = t.list ? (lead + 1) * step : 0; }
    const width = Math.max(1, t.w - indent);
    const words: Array<[number, number]> = [];
    for (const m of para.matchAll(/\s+|\S+/g)) words.push([q0 + m.index!, q0 + m.index! + m[0].length]);
    if (!words.length) lines.push({ text: '', width: 0, last: true, start: q0, end: q0, indent });
    else {
      let a = words[0][0], b = a;
      for (const [wa, wb] of words) {
        if (b === a || mr(a, trimEnd(a, wb)) <= width + 0.01) { b = wb; continue; }
        if (/^\s+$/.test(content.slice(wa, wb))) { b = wb; continue; }
        push(a, b, false);
        a = wa; b = wb;
        // A single word longer than the line is broken by character.
        while (mr(a, b) > width && b - a > 1) {
          let cut = b - 1;
          while (cut > a + 1 && mr(a, cut) > width) cut--;
          push(a, cut, false);
          a = cut;
        }
      }
      push(a, b, true);
    }
    p0 += rawPara.length + 1;
  }
  const lineAdvance = t.fontSize * t.lineHeight;
  // Each line is as tall as its largest text (mixed sizes); a line of one size matches the box's own.
  const sizeOf = (l: { start: number; end: number }): number => {
    if (!rich) return t.fontSize;
    let max = 0;
    for (const sg of rich) if (sg.b > l.start && sg.a < Math.max(l.end, l.start + 1)) max = Math.max(max, sg.style.size);
    return max || (rich.find((sg) => sg.a <= l.start && sg.b > l.start) ?? rich.find((sg) => sg.b === l.start))?.style.size || t.fontSize;
  };
  let top = 0;
  const placed = lines.map((l) => {
    const size = sizeOf(l), adv = size * t.lineHeight;
    const baseline = t.y + top + (adv - size) / 2 + size * ASCENT;
    top += adv;
    const left = t.x + l.indent, avail = Math.max(1, width - l.indent);
    const { marker: mk, indent: ind, ...rest } = l;
    return { ...rest, baseline, x: t.align === 'center' ? left + (avail - l.width) / 2 : t.align === 'right' ? left + avail - l.width : left,
      ...(t.list ? { indent: ind, ...(mk ? { marker: { text: mk, x: t.x + ind - step } } : {}) } : {}) };
  });
  return { lineAdvance, height: Math.max(lines.length ? 0 : lineAdvance, top), lines: placed };
}
/** The CSS font of one styled stretch of a text box. */
export const segFont = (t: Pick<TextNode, 'fontFamily' | 'fontSize' | 'fontWeight' | 'italic'>, s: { style: Pick<Segment['style'], 'family' | 'size' | 'weight' | 'italic'> }) =>
  cssFont({ fontFamily: s.style.family ?? t.fontFamily, fontSize: s.style.size ?? t.fontSize, fontWeight: s.style.weight, italic: s.style.italic });
/** Distance from the top of a line box to its baseline. */
export const firstBaseline = (t: Pick<TextNode, 'fontSize' | 'lineHeight'>) => (t.fontSize * t.lineHeight - t.fontSize) / 2 + t.fontSize * ASCENT;

/**
 * A text box with mixed styles as plain one-style pieces, each placed where the layout puts it
 * (for PDF text and outlines, which draw one font at a time).
 */
export function richPieces(t: TextNode, measure: Measure): TextNode[] {
  if (!hasRuns(t)) return [t];
  const segs = segments(t);
  const content = shownText(t);
  const lay = layoutText(t, measure);
  const out: TextNode[] = [];
  for (const l of lay.lines) {
    const parts = segs.map((s) => ({ s, lo: Math.max(l.start, s.a), hi: Math.min(l.end, s.b) })).filter((p) => p.hi > p.lo);
    // Justified lines (not the last of a paragraph): the spare width goes into the spaces, as in plain text.
    let gap = 0;
    const lineText = content.slice(l.start, l.end).replace(/\s+$/, '');
    const spaces = (lineText.match(/ /g) ?? []).length;
    if (t.align === 'justify' && !l.last && spaces) {
      const natural = parts.reduce((sum, p) => sum + measure(content.slice(p.lo, Math.min(p.hi, l.start + lineText.length)), segFont(t, p.s), t.letterSpacing) + t.letterSpacing, -t.letterSpacing);
      gap = Math.max(0, (t.w - (l.indent ?? 0) - natural) / spaces);
    }
    // A list marker is drawn in the box's own style.
    if (l.marker) out.push({ ...t, id: `${t.id}:m${l.start}`, runs: undefined, list: undefined, text: l.marker.text, transform: 'none', textPath: undefined, vertical: false, autoFit: false, rotation: 0,
      x: l.marker.x, y: l.baseline - firstBaseline(t), w: measure(l.marker.text, cssFont(t), t.letterSpacing) + t.fontSize, align: 'left' });
    let x = l.x;
    for (const { s, lo, hi } of parts) {
      const piece = { fontFamily: s.style.family, fontSize: s.style.size, lineHeight: t.lineHeight };
      const place = (text: string, at: number) => {
        const w = measure(text, segFont(t, s), t.letterSpacing);
        out.push({
          ...t, id: `${t.id}:${at}`, runs: undefined, list: undefined, text, transform: 'none', textPath: undefined, vertical: false, autoFit: false, rotation: 0,
          x, y: l.baseline - firstBaseline(piece), w: w + piece.fontSize, align: 'left', fontFamily: piece.fontFamily, fontSize: piece.fontSize,
          fontWeight: s.style.weight, italic: s.style.italic, underline: s.style.underline, colour: s.style.colour,
          ...(s.own.colour ? { fillPaint: undefined } : {}),
        });
        return w;
      };
      const text = content.slice(lo, hi);
      if (!gap) { x += place(text, lo) + t.letterSpacing; continue; }
      // Word by word, so each space can be widened.
      let at = lo;
      for (const chunk of text.split(/( +)/).filter(Boolean)) {
        if (/^ +$/.test(chunk)) x += measure(chunk, segFont(t, s), t.letterSpacing) + t.letterSpacing + gap * chunk.length;
        else x += place(chunk, at) + t.letterSpacing;
        at += chunk.length;
      }
    }
  }
  return out;
}

/** Width measurement with a canvas (browser). */
export function canvasMeasure(): Measure {
  const ctx = document.createElement('canvas').getContext('2d');
  const cache = new Map<string, number>();
  return (text, font, letterSpacing) => {
    if (!ctx) return text.length * 10;
    const key = `${font}|${letterSpacing}|${text}`;
    let w = cache.get(key);
    if (w === undefined) {
      ctx.font = font;
      w = ctx.measureText(text).width + Math.max(0, text.length - 1) * letterSpacing;
      if (cache.size > 5000) cache.clear();
      cache.set(key, w);
    }
    return w;
  };
}

export interface RenderOptions {
  measure: Measure;
  /** Outlined text paths by node id (for exports that must not depend on installed fonts). */
  /** Text drawn as outlines: one path, or (mixed styles) one path per coloured part. */
  outlines?: Map<string, string | OutlinePart[]>;
  /** Show hidden nodes faintly (never in exports). */
  showHidden?: boolean;
  /** Prefix for gradient, filter and clip ids, when one page shows the same node twice (thumbnails). */
  idPrefix?: string;
  /** Cheaper effects for low-powered devices (smaller blurs). */
  lite?: boolean;
}

/** One node as SVG markup, with its gradients, effects, blend mode and masks. */
export function nodeSvg(n: DesignNode, o: RenderOptions): string {
  if (n.hidden && !o.showHidden) return '';
  const pre = `${o.idPrefix ?? 'ks'}-${n.id}`;
  const defs: string[] = [];
  const c = centre(n);
  const rot = n.type !== 'group' && n.rotation ? ` transform="rotate(${n2(n.rotation)} ${n2(c.x)} ${n2(c.y)})"` : '';
  const effects = n.effects?.filter((e) => e.on) ?? [];
  let body = elementSvg(n, o, pre, defs);
  if (!body) return '';
  // Extra copies drawn by the renderer: 3D extrude behind, reflection below.
  const extrude = effects.find((e) => e.kind === 'extrude');
  const reflection = effects.find((e) => e.kind === 'reflection');
  if (extrude) {
    const steps = Math.max(1, Math.min(60, Math.round(extrude.spread || 12)));
    let copies = '';
    for (let i = steps; i >= 1; i--) copies += `<g transform="translate(${n2((extrude.dx * i) / steps)} ${n2((extrude.dy * i) / steps)})">${body}</g>`;
    defs.push(`<filter id="${pre}-x"><feFlood flood-color="${extrude.colour}" flood-opacity="${n2(extrude.opacity)}"/><feComposite operator="in" in2="SourceAlpha"/></filter>`);
    body = `<g filter="url(#${pre}-x)">${copies}</g>${body}`;
  }
  const filter = filterDefs(`${pre}-fx`, effects, o.lite);
  if (filter) { defs.push(filter); body = `<g filter="url(#${pre}-fx)">${body}</g>`; }
  if (rot) body = `<g${rot}>${body}</g>`;
  if (reflection) {
    const bottom = c.y + n.h / 2;
    const fade = Math.max(0.1, Math.min(1, reflection.spread || 0.5));
    defs.push(`<linearGradient id="${pre}-rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${n2(reflection.opacity)}"/><stop offset="${n2(fade)}" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="${pre}-rm" maskContentUnits="userSpaceOnUse"><rect x="${n2(n.x - n.w)}" y="${n2(bottom + reflection.dy)}" width="${n2(n.w * 3)}" height="${n2(n.h)}" fill="url(#${pre}-rg)"/></mask>`);
    const flipped = `<g transform="translate(0 ${n2(2 * bottom + reflection.dy)}) scale(1 -1)">${body}</g>`;
    body = `${body}<g mask="url(#${pre}-rm)"${reflection.blur ? ` filter="url(#${pre}-rb)"` : ''}>${flipped}</g>`;
    if (reflection.blur) defs.push(`<filter id="${pre}-rb"><feGaussianBlur stdDeviation="${n2(reflection.blur / 2)}"/></filter>`);
  }
  const op = n.hidden ? 0.25 : n.opacity;
  const blend = n.blend && n.blend !== 'normal' ? ` style="mix-blend-mode:${n.blend}"` : '';
  const wrap = op < 1 || blend || defs.length;
  if (!wrap) return body;
  return `<g${op < 1 ? ` opacity="${n2(Math.max(0, op))}"` : ''}${blend}>${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${body}</g>`;
}

function strokeAttrs(n: ShapeNode | PathNode, strokeRef: string, scale = 1): string {
  if (!n.stroke && !n.strokePaint) return ' stroke="none"';
  const width = n.strokeWidth * scale;
  if (width <= 0) return ' stroke="none"';
  const cap = n.strokeCap ?? 'round', join = n.strokeJoin ?? 'round';
  const dash = n.dash?.length ? ` stroke-dasharray="${n.dash.map(n2).join(' ')}"` : '';
  return ` stroke="${strokeRef}" stroke-width="${n2(width)}" stroke-linecap="${cap}" stroke-linejoin="${join}"${dash}`;
}

/** The geometry of a shape or path, without paint. */
function geometry(n: ShapeNode | PathNode): { tag: string; attrs: string } {
  const c = centre(n);
  if (n.type === 'rect') return { tag: 'rect', attrs: `x="${n2(n.x)}" y="${n2(n.y)}" width="${n2(n.w)}" height="${n2(n.h)}"${n.radius ? ` rx="${n2(Math.min(n.radius, n.w / 2, n.h / 2))}"` : ''}` };
  if (n.type === 'ellipse') return { tag: 'ellipse', attrs: `cx="${n2(c.x)}" cy="${n2(c.y)}" rx="${n2(n.w / 2)}" ry="${n2(n.h / 2)}"` };
  if (n.type === 'line') return { tag: 'line', attrs: `x1="${n2(n.x)}" y1="${n2(c.y)}" x2="${n2(n.x + n.w)}" y2="${n2(c.y)}"` };
  if (n.type === 'path') {
    const d = [pathData(n.points, n.closed, n.x, n.y, n.w, n.h), ...(n.subpaths ?? []).map((sp) => pathData(sp.points, sp.closed, n.x, n.y, n.w, n.h))].join('');
    return { tag: 'path', attrs: `d="${d}"${n.fillRule === 'evenodd' ? ' fill-rule="evenodd"' : ''}` };
  }
  const pts = polygonPoints(n.sides ?? (n.type === 'star' ? 5 : 6), n.type === 'star' ? n.innerRatio ?? 0.45 : undefined);
  return { tag: 'polygon', attrs: `points="${pts.map((p) => `${n2(n.x + p.x * n.w)},${n2(n.y + p.y * n.h)}`).join(' ')}"` };
}
/** The outline of a node for clip paths (shapes, paths and text). */
export function clipShapeSvg(n: DesignNode, o: RenderOptions): string {
  if (n.type === 'group') return n.children.map((k) => clipShapeSvg(k, o)).join('');
  if (n.type === 'text' || n.type === 'image') return nodeSvg({ ...n, effects: undefined, blend: undefined, opacity: 1, hidden: false }, o);
  const g = geometry(n);
  const c = centre(n);
  return `<${g.tag} ${g.attrs}${n.rotation ? ` transform="rotate(${n2(n.rotation)} ${n2(c.x)} ${n2(c.y)})"` : ''}/>`;
}

function elementSvg(n: DesignNode, o: RenderOptions, pre: string, defs: string[]): string {
  switch (n.type) {
    case 'group': {
      const kids = n.children;
      if (n.clip && kids.length > 1) {
        // The top object is the clipping shape or mask, as in other vector editors.
        const shape = kids[kids.length - 1], rest = kids.slice(0, -1);
        const inner = rest.map((k) => nodeSvg(k, o)).join('');
        if (n.clip === 'clip') { defs.push(`<clipPath id="${pre}-c">${clipShapeSvg(shape, o)}</clipPath>`); return `<g clip-path="url(#${pre}-c)">${inner}</g>`; }
        defs.push(`<mask id="${pre}-m" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000">${nodeSvg({ ...shape, hidden: false }, o)}</mask>`);
        return `<g mask="url(#${pre}-m)">${inner}</g>`;
      }
      return `<g>${kids.map((k) => nodeSvg(k, o)).join('')}</g>`;
    }
    case 'rect': case 'ellipse': case 'polygon': case 'star': case 'line': case 'path': {
      const g = geometry(n);
      let fillRef = n.type === 'line' || (n.type === 'path' && !n.closed && !n.subpaths?.some((sp) => sp.closed)) ? 'none' : colour(n.fill);
      if (n.fillPaint && fillRef !== 'none') { const p = paintDefs(`${pre}-f`, n.fillPaint, n); defs.push(p.defs); fillRef = p.ref; }
      let strokeRef = colour(n.stroke);
      if (n.strokePaint) { const p = paintDefs(`${pre}-s`, n.strokePaint, n); defs.push(p.defs); strokeRef = p.ref; }
      const align = n.strokeAlign ?? 'center';
      if (align !== 'center' && fillRef !== 'none' && (n.stroke || n.strokePaint) && n.strokeWidth > 0) {
        const fillEl = `<${g.tag} ${g.attrs} fill="${fillRef}" stroke="none"/>`;
        const strokeEl = `<${g.tag} ${g.attrs} fill="none"${strokeAttrs(n, strokeRef, 2)}/>`;
        if (align === 'outside') return `${strokeEl}${fillEl}`;
        defs.push(`<clipPath id="${pre}-in"><${g.tag} ${g.attrs}/></clipPath>`);
        return `${fillEl}<g clip-path="url(#${pre}-in)">${strokeEl}</g>`;
      }
      return `<${g.tag} ${g.attrs} fill="${fillRef}"${strokeAttrs(n, strokeRef)}/>`;
    }
    case 'image': {
      const par = n.fit === 'fill' ? 'none' : n.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
      const safe = /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/i.test(n.src) ? n.src : '';
      const alt = n.alt?.trim() ? ` role="img" aria-label="${esc(n.alt.trim())}"` : '';
      return safe ? `<image href="${esc(safe)}" x="${n2(n.x)}" y="${n2(n.y)}" width="${n2(n.w)}" height="${n2(n.h)}" preserveAspectRatio="${par}"${alt}/>` : '';
    }
    case 'text': {
      let fill = colour(n.colour);
      if (n.fillPaint) { const p = paintDefs(`${pre}-f`, n.fillPaint, n); defs.push(p.defs); fill = p.ref; }
      const outline = o.outlines?.get(n.id);
      if (typeof outline === 'string') return `<path d="${outline}" fill="${fill}"/>`;
      if (outline) return outline.map((part) => `<path d="${part.d}" fill="${part.colour ? colour(part.colour) : fill}"/>`).join('');
      const deco = n.underline ? ' text-decoration="underline"' : '';
      const ls = n.letterSpacing ? ` letter-spacing="${n2(n.letterSpacing)}"` : '';
      const head = `<text font-family="${esc(fontStack(n.fontFamily))}" font-size="${n2(n.fontSize)}" font-weight="${n.fontWeight}"${n.italic ? ' font-style="italic"' : ''} fill="${fill}"${ls}${deco} xml:space="preserve"`;
      const content = n.transform === 'uppercase' ? n.text.toUpperCase() : n.text;
      if (n.textPath) {
        defs.push(`<path id="${pre}-tp" d="${textPathD(n)}"/>`);
        const circle = n.textPath.kind === 'circle';
        const [offset, anchor] = n.align === 'center' || n.align === 'justify' ? [circle ? '25%' : '50%', 'middle'] : n.align === 'right' ? [circle ? '50%' : '100%', 'end'] : ['0%', 'start'];
        return `${head}><textPath href="#${pre}-tp" startOffset="${offset}" text-anchor="${anchor}">${esc(content.replace(/\s*\n\s*/g, ' '))}</textPath></text>`;
      }
      if (n.vertical) {
        const v = verticalLayout(n);
        const spans = v.cols.flatMap((col, i) => col.map((ch, j) => ch.trim() ? `<tspan x="${n2(n.x + v.adv * (i + 0.5))}" y="${n2(n.y + n.fontSize * ASCENT + j * v.step)}">${esc(ch)}</tspan>` : '')).join('');
        return `${head.replace(ls, '')} text-anchor="middle">${spans}</text>`;
      }
      const lay = layoutText(n, o.measure);
      const segs = hasRuns(n) ? segments(n) : null;
      const spans = lay.lines.map((l) => {
        const justify = n.align === 'justify' && !l.last && /\s/.test(l.text) ? ` textLength="${n2(n.w - (l.indent ?? 0))}" lengthAdjust="spacing"` : '';
        const inner = segs ? styledSpans(content, l.start, l.end, segs) : esc(l.text);
        const mark = l.marker ? `<tspan x="${n2(l.marker.x)}" y="${n2(l.baseline)}">${esc(l.marker.text)}</tspan>` : '';
        return `${mark}<tspan x="${n2(l.x)}" y="${n2(l.baseline)}"${justify}>${inner || ' '}</tspan>`;
      }).join('');
      return `${head}>${spans}</text>`;
    }
  }
}

/** One line of mixed-style text as nested tspans (only the parts that differ carry attributes). */
function styledSpans(content: string, start: number, end: number, segs: Segment[]): string {
  let out = '';
  for (const s of segs) {
    const lo = Math.max(start, s.a), hi = Math.min(end, s.b);
    if (hi <= lo) continue;
    const text = esc(content.slice(lo, hi));
    const o = s.own;
    const attrs = `${o.family !== undefined ? ` font-family="${esc(fontStack(o.family))}"` : ''}${o.size !== undefined ? ` font-size="${n2(o.size)}"` : ''}${o.weight !== undefined ? ` font-weight="${o.weight}"` : ''}${o.italic !== undefined ? ` font-style="${o.italic ? 'italic' : 'normal'}"` : ''}${o.underline !== undefined ? ` text-decoration="${o.underline ? 'underline' : 'none'}"` : ''}${o.colour ? ` fill="${colour(o.colour)}"` : ''}`;
    out += attrs ? `<tspan${attrs}>${text}</tspan>` : text;
  }
  return out;
}

/** The curve a text-on-path node follows, in artboard coordinates. */
export function textPathD(n: TextNode): string {
  const t = n.textPath!;
  if (t.kind === 'custom' && t.points?.length) return pathData(t.points, t.closed === true, n.x, n.y, n.w, n.h);
  if (t.kind === 'circle') {
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    const rx = Math.max(1, n.w / 2 - n.fontSize * 0.9), ry = Math.max(1, n.h / 2 - n.fontSize * 0.9);
    const a = ((180 + t.bend) * Math.PI) / 180;
    const P = (q: number) => `${n2(cx + rx * Math.cos(q))} ${n2(cy + ry * Math.sin(q))}`;
    return `M${P(a)}A${n2(rx)} ${n2(ry)} 0 1 1 ${P(a + Math.PI)}A${n2(rx)} ${n2(ry)} 0 1 1 ${P(a)}`;
  }
  const sag = (Math.max(-100, Math.min(100, t.bend)) / 100) * (n.w / 2);
  const ye = sag >= 0 ? n.y + n.h - n.fontSize * 0.3 : n.y + n.fontSize * 0.9;
  return `M${n2(n.x)} ${n2(ye)}Q${n2(n.x + n.w / 2)} ${n2(ye - 2 * sag)} ${n2(n.x + n.w)} ${n2(ye)}`;
}
/** Vertical text: one column per line of text, read top to bottom, columns left to right. */
export function verticalLayout(n: TextNode): { cols: string[][]; adv: number; step: number } {
  const content = n.transform === 'uppercase' ? n.text.toUpperCase() : n.text;
  return { cols: content.split('\n').map((l) => [...l]), adv: n.fontSize * n.lineHeight, step: n.fontSize + n.letterSpacing };
}

export interface ArtboardSvgOptions extends RenderOptions {
  /** Add the bleed area around the page (background and objects that reach into it). */
  includeBleed?: boolean;
  /** Draw at this physical unit in the width/height attributes. */
  physical?: boolean;
  /** Animated SVG: each top-level object or layer fades in, one after another (SVG animation, no scripts). */
  animate?: { step: number; duration: number };
}
/** A whole artboard as a standalone SVG file. */
export function artboardSvg(a: Artboard, o: ArtboardSvgOptions): string {
  const b = o.includeBleed ? a.bleed : 0;
  const unit = a.unit;
  const size = (pt: number) => (o.physical && unit !== 'px' ? `${n2(pt / UNIT_PT[unit])}${unit === 'pt' ? 'pt' : unit}` : n2(unit === 'px' ? pt / UNIT_PT.px : pt));
  const bg = a.background ? `<rect x="${n2(-b)}" y="${n2(-b)}" width="${n2(a.w + 2 * b)}" height="${n2(a.h + 2 * b)}" fill="${colour(a.background)}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size(a.w + 2 * b)}" height="${size(a.h + 2 * b)}" viewBox="${n2(-b)} ${n2(-b)} ${n2(a.w + 2 * b)} ${n2(a.h + 2 * b)}"><title>${esc(a.name)}</title>${bg}${a.children.map((n, i) => (o.animate
    ? `<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="${n2(i * o.animate.step)}s" dur="${n2(o.animate.duration)}s" fill="freeze"/>${nodeSvg(n, o)}</g>`
    : nodeSvg(n, o))).join('')}</svg>`;
}
