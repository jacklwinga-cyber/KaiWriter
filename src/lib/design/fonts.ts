/**
 * Font files for exports: the families bundled with KaiWriter (from @fontsource) and fonts
 * the user added, used to embed text in PDFs or turn it into outlines.
 */
import fontkit from '@pdf-lib/fontkit';
import { layoutText, type Measure } from './render';
import type { TextNode } from './model';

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
    if (!line.text) continue;
    const width = stackWidth(line.text, stack, t.fontSize, t.letterSpacing);
    const spaces = (line.text.match(/ /g) ?? []).length;
    const justify = t.align === 'justify' && !line.last && spaces > 0;
    const wordSpacing = justify ? (t.w - width) / spaces : 0;
    let x = t.align === 'center' ? t.x + (t.w - width) / 2 : t.align === 'right' ? t.x + t.w - width : t.x;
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
export async function outlineArtboardText(nodes: Array<import('./model').DesignNode>, measure: Measure): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const visit = async (list: Array<import('./model').DesignNode>) => {
    for (const n of list) {
      if (n.hidden) continue;
      if (n.type === 'group') await visit(n.children);
      else if (n.type === 'text') out.set(n.id, outlineText(n, await loadFontStack(n.fontFamily, n.fontWeight, n.italic), measure));
    }
  };
  await visit(nodes);
  return out;
}
