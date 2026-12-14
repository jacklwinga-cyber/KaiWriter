/** Draws designs as SVG — the same markup on screen and in exported files. */
import { centre, pathData, polygonPoints, type Artboard, type DesignNode, type TextNode, UNIT_PT } from './model';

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

export interface TextLine { text: string; width: number; baseline: number; x: number; last: boolean }
export interface TextLayout { lines: TextLine[]; height: number; lineAdvance: number }

/** Breaks a text node into lines that fit its width and works out where each line sits. */
export function layoutText(t: TextNode, measure: Measure): TextLayout {
  const font = cssFont(t);
  const content = t.transform === 'uppercase' ? t.text.toUpperCase() : t.text;
  const width = Math.max(1, t.w);
  const lines: Array<{ text: string; width: number; last: boolean }> = [];
  const m = (s: string) => measure(s, font, t.letterSpacing);
  for (const para of content.split('\n')) {
    const words = para.split(/(\s+)/).filter((w) => w.length);
    let line = '';
    const push = (s: string, last: boolean) => { const trimmed = s.replace(/\s+$/, ''); lines.push({ text: trimmed, width: m(trimmed), last }); };
    if (!words.length) { lines.push({ text: '', width: 0, last: true }); continue; }
    for (const word of words) {
      const trial = line + word;
      if (!line || m(trial.replace(/\s+$/, '')) <= width + 0.01) { line = trial; continue; }
      if (/^\s+$/.test(word)) { line = trial; continue; }
      push(line, false);
      line = word;
      // A single word longer than the line is broken by character.
      while (m(line) > width && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && m(line.slice(0, cut)) > width) cut--;
        push(line.slice(0, cut), false);
        line = line.slice(cut);
      }
    }
    push(line, true);
  }
  const lineAdvance = t.fontSize * t.lineHeight;
  const first = (lineAdvance - t.fontSize) / 2 + t.fontSize * ASCENT;
  return {
    lineAdvance,
    height: Math.max(lineAdvance, lines.length * lineAdvance),
    lines: lines.map((l, i) => ({
      ...l,
      baseline: t.y + first + i * lineAdvance,
      x: t.align === 'center' ? t.x + (width - l.width) / 2 : t.align === 'right' ? t.x + width - l.width : t.x,
    })),
  };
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
  outlines?: Map<string, string>;
  /** Show hidden nodes faintly (never in exports). */
  showHidden?: boolean;
}

/** One node as SVG markup. */
export function nodeSvg(n: DesignNode, o: RenderOptions): string {
  if (n.hidden && !o.showHidden) return '';
  const c = centre(n);
  const rot = n.type !== 'group' && n.rotation ? ` transform="rotate(${n2(n.rotation)} ${n2(c.x)} ${n2(c.y)})"` : '';
  const op = n.opacity < 1 ? ` opacity="${n2(Math.max(0, n.opacity))}"` : '';
  const ghost = n.hidden ? ' opacity="0.25"' : '';
  const attrs = `${rot}${op || ghost}`;
  switch (n.type) {
    case 'group': return `<g${op}>${n.children.map((k) => nodeSvg(k, o)).join('')}</g>`;
    case 'rect': case 'ellipse': case 'polygon': case 'star': case 'line': {
      const paint = `fill="${n.type === 'line' ? 'none' : colour(n.fill)}" stroke="${colour(n.stroke)}" stroke-width="${n2(n.stroke ? n.strokeWidth : 0)}"`;
      if (n.type === 'rect') return `<rect x="${n2(n.x)}" y="${n2(n.y)}" width="${n2(n.w)}" height="${n2(n.h)}"${n.radius ? ` rx="${n2(Math.min(n.radius, n.w / 2, n.h / 2))}"` : ''} ${paint}${attrs}/>`;
      if (n.type === 'ellipse') return `<ellipse cx="${n2(c.x)}" cy="${n2(c.y)}" rx="${n2(n.w / 2)}" ry="${n2(n.h / 2)}" ${paint}${attrs}/>`;
      if (n.type === 'line') return `<line x1="${n2(n.x)}" y1="${n2(c.y)}" x2="${n2(n.x + n.w)}" y2="${n2(c.y)}" ${paint} stroke-linecap="round"${attrs}/>`;
      const pts = polygonPoints(n.sides ?? (n.type === 'star' ? 5 : 6), n.type === 'star' ? n.innerRatio ?? 0.45 : undefined);
      return `<polygon points="${pts.map((p) => `${n2(n.x + p.x * n.w)},${n2(n.y + p.y * n.h)}`).join(' ')}" ${paint} stroke-linejoin="round"${attrs}/>`;
    }
    case 'path':
      return `<path d="${pathData(n.points, n.closed, n.x, n.y, n.w, n.h)}" fill="${n.closed ? colour(n.fill) : 'none'}" stroke="${colour(n.stroke)}" stroke-width="${n2(n.stroke ? n.strokeWidth : 0)}" stroke-linejoin="round" stroke-linecap="round"${attrs}/>`;
    case 'image': {
      const par = n.fit === 'fill' ? 'none' : n.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
      const safe = /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/i.test(n.src) ? n.src : '';
      return safe ? `<image href="${esc(safe)}" x="${n2(n.x)}" y="${n2(n.y)}" width="${n2(n.w)}" height="${n2(n.h)}" preserveAspectRatio="${par}"${attrs}/>` : '';
    }
    case 'text': {
      const outline = o.outlines?.get(n.id);
      if (outline !== undefined) return `<path d="${outline}" fill="${colour(n.colour)}"${attrs}/>`;
      const lay = layoutText(n, o.measure);
      const deco = n.underline ? ' text-decoration="underline"' : '';
      const ls = n.letterSpacing ? ` letter-spacing="${n2(n.letterSpacing)}"` : '';
      const spans = lay.lines.map((l) => {
        const justify = n.align === 'justify' && !l.last && /\s/.test(l.text) ? ` textLength="${n2(n.w)}" lengthAdjust="spacing"` : '';
        return `<tspan x="${n2(l.x)}" y="${n2(l.baseline)}"${justify}>${esc(l.text) || ' '}</tspan>`;
      }).join('');
      return `<text font-family="${esc(fontStack(n.fontFamily))}" font-size="${n2(n.fontSize)}" font-weight="${n.fontWeight}"${n.italic ? ' font-style="italic"' : ''} fill="${colour(n.colour)}"${ls}${deco} xml:space="preserve"${attrs}>${spans}</text>`;
    }
  }
}

export interface ArtboardSvgOptions extends RenderOptions {
  /** Add the bleed area around the page (background and objects that reach into it). */
  includeBleed?: boolean;
  /** Draw at this physical unit in the width/height attributes. */
  physical?: boolean;
}
/** A whole artboard as a standalone SVG file. */
export function artboardSvg(a: Artboard, o: ArtboardSvgOptions): string {
  const b = o.includeBleed ? a.bleed : 0;
  const unit = a.unit;
  const size = (pt: number) => (o.physical && unit !== 'px' ? `${n2(pt / UNIT_PT[unit])}${unit === 'pt' ? 'pt' : unit}` : n2(unit === 'px' ? pt / UNIT_PT.px : pt));
  const bg = a.background ? `<rect x="${n2(-b)}" y="${n2(-b)}" width="${n2(a.w + 2 * b)}" height="${n2(a.h + 2 * b)}" fill="${colour(a.background)}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size(a.w + 2 * b)}" height="${size(a.h + 2 * b)}" viewBox="${n2(-b)} ${n2(-b)} ${n2(a.w + 2 * b)} ${n2(a.h + 2 * b)}"><title>${esc(a.name)}</title>${bg}${a.children.map((n) => nodeSvg(n, o)).join('')}</svg>`;
}
