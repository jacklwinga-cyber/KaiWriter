/**
 * Font files for exports: the families bundled with KaiWriter (from @fontsource) and fonts
 * the user added, used to embed text in PDFs or turn it into outlines.
 */
import fontkit from '@pdf-lib/fontkit';
import { layoutText, richPieces, verticalLayout, type Measure, type OutlinePart } from './render';
import { hasRuns } from './richText';
import { flattenPoints } from './geometry';
import type { PathPoint, TextNode } from './model';

type FkFont = ReturnType<typeof fontkit.create>;
type Loader = () => Promise<string>;

const FILES = import.meta.glob('/node_modules/@fontsource/{inter,arimo,tinos,cousine,carlito,caladea}/files/*-{latin,latin-ext,cyrillic,greek}-{400,700}-{normal,italic}.woff', { query: '?url', import: 'default' }) as Record<string, Loader>;
const BUNDLED: Record<string, string> = {
  inter: 'inter', arimo: 'arimo', tinos: 'tinos', cousine: 'cousine', carlito: 'carlito', caladea: 'caladea',
  arial: 'arimo', helvetica: 'arimo', 'helvetica neue': 'arimo', 'times new roman': 'tinos', times: 'tinos', 'courier new': 'cousine', courier: 'cousine', calibri: 'carlito', cambria: 'caladea',
};
const SUBSETS = ['latin', 'latin-ext', 'cyrillic', 'greek'];

export interface FontStack {
  /** Fonts to try in order for each character. */
  fonts: FkFont[];
  /** Raw bytes of each font, for embedding. */
  bytes: Uint8Array[];
  /** The family actually used, when it differs from the one asked for. */
  substitute: string | null;
}

let byteReader: (url: string) => Promise<Uint8Array> = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('A font file could not be loaded.');
  return new Uint8Array(await r.arrayBuffer());
};
/** Tests read font files from disk instead of fetching them. */
export function setFontByteReader(fn: (url: string) => Promise<Uint8Array>): void { byteReader = fn; cache.clear(); }
let localFontReader: (family: string) => Promise<Uint8Array | null> = async (family) => {
  const { listLocalFonts } = await import('../customFonts');
  const f = (await listLocalFonts()).find((x) => x.family === family);
  return f ? new Uint8Array(f.data) : null;
};
export function setLocalFontReader(fn: (family: string) => Promise<Uint8Array | null>): void { localFontReader = fn; cache.clear(); }

const cache = new Map<string, Promise<{ font: FkFont; bytes: Uint8Array } | null>>();
function load(key: string, get: () => Promise<Uint8Array | null>) {
  let p = cache.get(key);
  if (!p) {
    p = get().then((bytes) => (bytes ? { font: fontkit.create(bytes as unknown as Buffer), bytes } : null)).catch(() => null);
    cache.set(key, p);
  }
  return p;
}
async function liberation(): Promise<{ font: FkFont; bytes: Uint8Array } | null> {
  return load('liberation', async () => {
    const { default: url } = await import('pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?url');
    return byteReader(url);
  });
}

/** Whether a family comes with KaiWriter (so exports can always use the real font). */
export function isBundledFamily(family: string): boolean { return Boolean(BUNDLED[family.trim().toLowerCase()]); }

export async function loadFontStack(family: string, weight: number, italic: boolean): Promise<FontStack> {
  const key = family.trim().toLowerCase();
  const out: Array<{ font: FkFont; bytes: Uint8Array }> = [];
  let substitute: string | null = null;
  if (family.startsWith('KaiWriter ')) {
    const local = await load(`local:${family}`, () => localFontReader(family));
    if (local) out.push(local);
  }
  if (!out.length) {
    const folder = BUNDLED[key] ?? 'arimo';
    if (!BUNDLED[key]) substitute = folder[0].toUpperCase() + folder.slice(1);
    const w = weight >= 600 ? 700 : 400;
    for (const subset of SUBSETS) {
      const path = `/node_modules/@fontsource/${folder}/files/${folder}-${subset}-${w}-${italic ? 'italic' : 'normal'}.woff`;
      const loader = FILES[path];
      if (!loader) continue;
      const f = await load(path, async () => byteReader(await loader()));
      if (f) out.push(f);
    }
  }
  const lib = await liberation();
  if (lib) out.push(lib);
  if (!out.length) throw new Error('No font is available to draw this text.');
  return { fonts: out.map((f) => f.font), bytes: out.map((f) => f.bytes), substitute };
}

/** Splits text into runs, each drawn with the first font in the stack that has its characters. */
export function fontRuns(text: string, stack: Pick<FontStack, 'fonts'>): Array<{ text: string; font: number }> {
  const runs: Array<{ text: string; font: number }> = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    let fi = stack.fonts.findIndex((f) => f.hasGlyphForCodePoint(cp));
    if (fi < 0) fi = 0;
    if (/\s/.test(ch) && runs.length) fi = runs[runs.length - 1].font;
    const last = runs[runs.length - 1];
    if (last && last.font === fi) last.text += ch; else runs.push({ text: ch, font: fi });
  }
  return runs;
}

/** Width of a line in points using the real font metrics. */
export function stackWidth(text: string, stack: Pick<FontStack, 'fonts'>, size: number, letterSpacing: number): number {
  let w = 0, chars = 0;
  for (const run of fontRuns(text, stack)) {
    const f = stack.fonts[run.font];
    w += (f.layout(run.text).advanceWidth / f.unitsPerEm) * size;
    chars += [...run.text].length;
  }
  return w + Math.max(0, chars - 1) * letterSpacing;
}

/** A measure function backed by font stacks (used for outlines so widths match the glyphs). */
export function stackMeasure(stacks: Map<string, FontStack>, fallback: Measure): Measure {
  return (text, font, letterSpacing) => {
    const stack = stacks.get(font);
    if (!stack) return fallback(text, font, letterSpacing);
    const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '16');
    return stackWidth(text, stack, size, letterSpacing);
  };
}

export interface PlacedGlyphRun { text: string; font: number; x: number; y: number; size: number; letterSpacing: number; wordSpacing: number }
/** Where each run of a text node goes: line breaks, alignment and justification resolved. */
export function placeText(t: TextNode, stack: FontStack, measure: Measure): PlacedGlyphRun[] {
  const lay = layoutText(t, measure);
  const out: PlacedGlyphRun[] = [];
  for (const line of lay.lines) {
    if (line.marker) {
      let mx = line.marker.x;
      for (const run of fontRuns(line.marker.text, stack)) {
        out.push({ text: run.text, font: run.font, x: mx, y: line.baseline, size: t.fontSize, letterSpacing: t.letterSpacing, wordSpacing: 0 });
        const f = stack.fonts[run.font];
        mx += (f.layout(run.text).advanceWidth / f.unitsPerEm) * t.fontSize + [...run.text].length * t.letterSpacing;
      }
    }
    if (!line.text) continue;
    const width = stackWidth(line.text, stack, t.fontSize, t.letterSpacing);
    const spaces = (line.text.match(/ /g) ?? []).length;
    const justify = t.align === 'justify' && !line.last && spaces > 0;
    const left = t.x + (line.indent ?? 0), avail = t.w - (line.indent ?? 0);
    const wordSpacing = justify ? (avail - width) / spaces : 0;
    let x = t.align === 'center' ? left + (avail - width) / 2 : t.align === 'right' ? left + avail - width : left;
    for (const run of fontRuns(line.text, stack)) {
      out.push({ text: run.text, font: run.font, x, y: line.baseline, size: t.fontSize, letterSpacing: t.letterSpacing, wordSpacing });
      const f = stack.fonts[run.font];
      const n = [...run.text].length;
      x += (f.layout(run.text).advanceWidth / f.unitsPerEm) * t.fontSize + n * t.letterSpacing + (run.text.match(/ /g) ?? []).length * wordSpacing;
    }
  }
  return out;
}

/** The text of a node as one SVG path (artboard coordinates, before rotation). */
export function outlineText(t: TextNode, stack: FontStack, measure: Measure): string {
  const parts: string[] = [];
  for (const run of placeText(t, stack, measure)) {
    const f = stack.fonts[run.font];
    const scale = run.size / f.unitsPerEm;
    const glyphs = f.layout(run.text);
    let x = run.x;
    const chars = [...run.text];
    glyphs.glyphs.forEach((g, i) => {
      const pos = glyphs.positions[i];
      const d = commandsToPath((g.path as unknown as { commands: Cmd[] }).commands, x + pos.xOffset * scale, run.y - pos.yOffset * scale, scale);
      if (d) parts.push(d);
      x += pos.xAdvance * scale + run.letterSpacing + (chars[i] === ' ' ? run.wordSpacing : 0);
    });
    if (t.underline) {
      const thick = Math.max(0.5, run.size * 0.06);
      const y = run.y + run.size * 0.12;
      parts.push(`M${r(run.x)} ${r(y)}H${r(x - run.letterSpacing)}V${r(y + thick)}H${r(run.x)}Z`);
    }
  }
  return parts.join('');
}
const r = (n: number) => Math.round(n * 100) / 100;
type Cmd = { command: string; args: number[] };
/** Font units (y up) to SVG coordinates (y down) at the given origin. */
export function commandsToPath(cmds: Cmd[], ox: number, oy: number, s: number): string {
  let d = '';
  for (const c of cmds) {
    const a = c.args;
    const P = (i: number) => `${r(ox + a[i] * s)} ${r(oy - a[i + 1] * s)}`;
    switch (c.command) {
      case 'moveTo': d += `M${P(0)}`; break;
      case 'lineTo': d += `L${P(0)}`; break;
      case 'quadraticCurveTo': d += `Q${P(0)} ${P(2)}`; break;
      case 'bezierCurveTo': d += `C${P(0)} ${P(2)} ${P(4)}`; break;
      case 'closePath': d += 'Z'; break;
    }
  }
  return d;
}

/** Outlines for every visible text node in an artboard (for SVG and PNG exports). */
export async function outlineArtboardText(nodes: Array<import('./model').DesignNode>, measure: Measure): Promise<Map<string, string | OutlinePart[]>> {
  const out = new Map<string, string | OutlinePart[]>();
  const visit = async (list: Array<import('./model').DesignNode>) => {
    for (const n of list) {
      if (n.hidden) continue;
      if (n.type === 'group') await visit(n.children);
      else if (n.type === 'text') {
        if (hasRuns(n)) out.set(n.id, await outlineRichText(n, measure));
        else out.set(n.id, outlineTextNode(n, await loadFontStack(n.fontFamily, n.fontWeight, n.italic), measure));
      }
    }
  };
  await visit(nodes);
  return out;
}

/** Outlines for a text box with mixed styles: one path per piece, keeping each part's colour. */
export async function outlineRichText(t: TextNode, measure: Measure): Promise<OutlinePart[]> {
  const parts: OutlinePart[] = [];
  for (const piece of richPieces(t, measure)) {
    const d = outlineText(piece, await loadFontStack(piece.fontFamily, piece.fontWeight, piece.italic), measure);
    if (d) parts.push({ d, ...(piece.colour.toUpperCase() !== t.colour.toUpperCase() ? { colour: piece.colour } : {}) });
  }
  return parts;
}

/** Outlines for any text node: straight lines, vertical columns or text along a curve. */
export function outlineTextNode(t: TextNode, stack: FontStack, measure: Measure): string {
  const content = t.transform === 'uppercase' ? t.text.toUpperCase() : t.text;
  if (t.textPath) return outlineAlongPath(t, content.replace(/\s*\n\s*/g, ' '), stack);
  if (t.vertical) {
    const v = verticalLayout(t);
    const parts: string[] = [];
    v.cols.forEach((col, i) => col.forEach((ch, j) => {
      if (!ch.trim()) return;
      const one: TextNode = { ...t, text: ch, transform: 'none', vertical: false, underline: false, letterSpacing: 0, align: 'center', x: t.x + v.adv * i, w: v.adv,
        y: t.y + j * v.step - (t.fontSize * t.lineHeight - t.fontSize) / 2 };
      parts.push(outlineText(one, stack, measure));
    }));
    return parts.join('');
  }
  return outlineText(t, stack, measure);
}

/** The curve of a text-on-path node as points (artboard coordinates). */
export function textPathPolyline(t: TextNode): Array<{ x: number; y: number }> {
  const tp = t.textPath!;
  if (tp.kind === 'custom' && tp.points?.length) {
    const abs = (q: { x: number; y: number }) => ({ x: t.x + q.x * t.w, y: t.y + q.y * t.h });
    const pts: PathPoint[] = tp.points.map((p) => ({ ...abs(p), ...(p.in ? { in: abs(p.in) } : {}), ...(p.out ? { out: abs(p.out) } : {}) }));
    return flattenPoints(pts, tp.closed === true, 0.2);
  }
  if (tp.kind === 'circle') {
    const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
    const rx = Math.max(1, t.w / 2 - t.fontSize * 0.9), ry = Math.max(1, t.h / 2 - t.fontSize * 0.9);
    const a = ((180 + tp.bend) * Math.PI) / 180;
    return Array.from({ length: 241 }, (_, i) => ({ x: cx + rx * Math.cos(a + (i / 240) * 2 * Math.PI), y: cy + ry * Math.sin(a + (i / 240) * 2 * Math.PI) }));
  }
  const sag = (Math.max(-100, Math.min(100, tp.bend)) / 100) * (t.w / 2);
  const ye = sag >= 0 ? t.y + t.h - t.fontSize * 0.3 : t.y + t.fontSize * 0.9;
  const P0 = { x: t.x, y: ye }, C = { x: t.x + t.w / 2, y: ye - 2 * sag }, P2 = { x: t.x + t.w, y: ye };
  return Array.from({ length: 121 }, (_, i) => { const k = i / 120, u = 1 - k; return { x: u * u * P0.x + 2 * u * k * C.x + k * k * P2.x, y: u * u * P0.y + 2 * u * k * C.y + k * k * P2.y }; });
}

function outlineAlongPath(t: TextNode, text: string, stack: FontStack): string {
  const line = textPathPolyline(t);
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  const L = cum[cum.length - 1];
  if (L <= 0) return '';
  const circle = t.textPath!.kind === 'circle';
  const W = stackWidth(text, stack, t.fontSize, t.letterSpacing);
  const [frac, anchor] = t.align === 'center' || t.align === 'justify' ? [circle ? 0.25 : 0.5, 0.5] : t.align === 'right' ? [circle ? 0.5 : 1, 1] : [0, 0];
  const at = (s: number) => {
    if (circle || t.textPath!.closed) s = ((s % L) + L) % L;
    s = Math.max(0, Math.min(L, s));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const a = line[i - 1], b = line[i], seg = cum[i] - cum[i - 1] || 1, k = (s - cum[i - 1]) / seg;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  let x = frac * L - anchor * W;
  const parts: string[] = [];
  for (const run of fontRuns(text, stack)) {
    const f = stack.fonts[run.font];
    const scale = t.fontSize / f.unitsPerEm;
    const glyphs = f.layout(run.text);
    glyphs.glyphs.forEach((g, i) => {
      const pos = glyphs.positions[i];
      const adv = pos.xAdvance * scale;
      const mid = x + adv / 2;
      if (circle || (mid >= 0 && mid <= L)) {
        const P = at(mid), cos = Math.cos(P.angle), sin = Math.sin(P.angle);
        let d = '';
        for (const c of (g.path as unknown as { commands: Cmd[] }).commands) {
          const pt = (j: number) => { const u = c.args[j] * scale - adv / 2 + pos.xOffset * scale, v = -(c.args[j + 1] * scale) - pos.yOffset * scale; return `${r(P.x + u * cos - v * sin)} ${r(P.y + u * sin + v * cos)}`; };
          switch (c.command) {
            case 'moveTo': d += `M${pt(0)}`; break;
            case 'lineTo': d += `L${pt(0)}`; break;
            case 'quadraticCurveTo': d += `Q${pt(0)} ${pt(2)}`; break;
            case 'bezierCurveTo': d += `C${pt(0)} ${pt(2)} ${pt(4)}`; break;
            case 'closePath': d += 'Z'; break;
          }
        }
        if (d) parts.push(d);
      }
      x += adv + t.letterSpacing;
    });
  }
  return parts.join('');
}

export type FontLicence = 'installable' | 'editable' | 'preview' | 'restricted';
/** What the font's maker allows (the OS/2 fsType embedding bits); a hint, not legal advice. */
export function fontLicence(f: { 'OS/2'?: { fsType?: number } } | unknown): FontLicence {
  const fsType = (f as { 'OS/2'?: { fsType?: number } })?.['OS/2']?.fsType ?? 0;
  if (fsType & 0x0008) return 'editable';
  if (fsType & 0x0004) return 'preview';
  if (fsType & 0x0002) return 'restricted';
  return 'installable';
}
/** The embedding licence of font file bytes (TTF, OTF, WOFF, WOFF2). */
export function fontFileLicence(bytes: Uint8Array): FontLicence | null {
  try { return fontLicence(fontkit.create(bytes as unknown as Buffer)); } catch { return null; }
}
