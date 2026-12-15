/** Export of artboards from the browser: SVG, PNG/JPEG and vector PDF. */
import { artboardSvg, canvasMeasure, nodeSvg, segFont, type Measure } from './render';
import { hasRuns, segments } from './richText';
import { outlineArtboardText, loadFontStack, stackMeasure, type FontStack } from './fonts';
import { exportDesignPdf, type PdfOptions } from './pdfExport';
import { UNIT_PT, nodeBounds, walk, type Artboard, type Design, type DesignNode, type ImageNode, type TextNode } from './model';
import { svgDataUrl, loadImage } from '../brand/logoArt';

/** Waits until the fonts the artboard uses are ready, so text measures correctly. */
export async function fontsReady(a: Artboard): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const wanted = new Set<string>();
  const add = (family: string, weight: number, italic: boolean) => wanted.add(`${italic ? 'italic ' : ''}${weight >= 600 ? 700 : 400} 16px "${family.replace(/"/g, '')}"`);
  walk(a.children, (n) => {
    if (n.type !== 'text') return;
    add(n.fontFamily, n.fontWeight, n.italic);
    if (hasRuns(n)) for (const s of segments(n)) add(s.style.family, s.style.weight, s.style.italic);
  });
  await Promise.all([...wanted].map((f) => document.fonts.load(f).catch(() => undefined)));
}

/** A measure that uses real font files where they are available (so outlines line up). */
async function exportMeasure(a: Artboard): Promise<Measure> {
  await fontsReady(a);
  const base = canvasMeasure();
  const stacks = new Map<string, FontStack>();
  const texts: TextNode[] = [];
  walk(a.children, (n) => { if (n.type === 'text') texts.push(n); });
  for (const t of texts) {
    // Each style a text box uses (its own and its mixed-style parts) needs its own font file.
    const styles = [{ family: t.fontFamily, size: t.fontSize, weight: t.fontWeight, italic: t.italic }, ...(hasRuns(t) ? segments(t).map((s) => s.style) : [])];
    for (const st of styles) {
      const font = segFont(t, { style: st });
      if (!stacks.has(font)) stacks.set(font, await loadFontStack(st.family, st.weight, st.italic));
    }
  }
  return stackMeasure(stacks, base);
}

export async function artboardSvgFile(a: Artboard, outline: boolean, animate?: { step: number; duration: number }): Promise<string> {
  await fontsReady(a);
  const measure = outline ? await exportMeasure(a) : canvasMeasure();
  const outlines = outline ? await outlineArtboardText(a.children, measure) : undefined;
  return artboardSvg(a, { measure, outlines, physical: true, ...(animate ? { animate } : {}) });
}

/** Pixel size of an artboard export: px artboards at their pixel size × scale; print at dpi. */
export function exportPixels(a: Artboard, scale: number, dpi?: number): { w: number; h: number } {
  const k = dpi ? dpi / 72 : a.unit === 'px' ? scale / UNIT_PT.px : (scale * 96) / 72;
  return { w: Math.max(1, Math.round(a.w * k)), h: Math.max(1, Math.round(a.h * k)) };
}

export async function artboardCanvas(a: Artboard, size: { w: number; h: number }, transparent = false): Promise<HTMLCanvasElement> {
  if (size.w * size.h > 120_000_000) throw new Error('That size is too large for this browser. Choose a lower resolution.');
  const svg = await artboardSvgFile(transparent ? { ...a, background: null } : a, true);
  const img = await loadImage(svgDataUrl(svg));
  const c = document.createElement('canvas');
  c.width = size.w; c.height = size.h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw images.');
  if (!transparent && !a.background) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** The area a node's effects can reach (shadows, glows, extrusion, reflection), in artboard points. */
export function effectBox(n: DesignNode): { x: number; y: number; w: number; h: number } {
  const b = nodeBounds(n);
  let l = 0, t = 0, rr = 0, bt = 0;
  const all: DesignNode[] = [];
  walk([n], (k) => all.push(k));
  for (const k of all) for (const e of k.effects ?? []) {
    if (!e.on) continue;
    const reach = e.blur * 1.5 + Math.max(0, e.spread);
    if (e.kind === 'extrude') { rr = Math.max(rr, e.dx); bt = Math.max(bt, e.dy); l = Math.max(l, -e.dx); t = Math.max(t, -e.dy); continue; }
    if (e.kind === 'reflection') { bt = Math.max(bt, b.h + Math.abs(e.dy) + e.blur); continue; }
    l = Math.max(l, reach - e.dx); rr = Math.max(rr, reach + e.dx); t = Math.max(t, reach - e.dy); bt = Math.max(bt, reach + e.dy);
  }
  const sw = 'strokeWidth' in n ? n.strokeWidth * 2 : 0;
  return { x: b.x - l - sw, y: b.y - t - sw, w: b.w + l + rr + 2 * sw, h: b.h + t + bt + 2 * sw };
}
/** A node with all its effects as PNG at print resolution, and where it goes. */
export async function rasteriseNode(n: DesignNode, measure: Measure, ppi = 300): Promise<{ png: Uint8Array; box: { x: number; y: number; w: number; h: number } }> {
  const box = effectBox(n);
  const k = Math.min(ppi / 72, 6000 / Math.max(box.w, box.h, 1));
  const W = Math.max(1, Math.round(box.w * k)), H = Math.max(1, Math.round(box.h * k));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">${nodeSvg({ ...n, opacity: 1, blend: undefined }, { measure, idPrefix: 'r' })}</svg>`;
  const img = await loadImage(svgDataUrl(svg));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  c.getContext('2d')!.drawImage(img, 0, 0, W, H);
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw an effect.'))), 'image/png'));
  return { png: new Uint8Array(await blob.arrayBuffer()), box };
}

/** PNG bytes of an image node at the resolution it will print (SVG images are drawn crisply). */
export async function rasteriseImageNode(n: ImageNode, ppi = 300): Promise<Uint8Array> {
  const img = await loadImage(n.src);
  const isSvg = /^data:image\/svg/i.test(n.src);
  const maxSide = 6000;
  let w = isSvg ? Math.round((n.w / 72) * ppi) : img.naturalWidth || n.naturalWidth;
  let h = isSvg ? Math.round((n.h / 72) * ppi) : img.naturalHeight || n.naturalHeight;
  if (isSvg && n.fit !== 'fill') { const ar = n.naturalWidth / Math.max(1, n.naturalHeight); if (w / h > ar) w = Math.round(h * ar); else h = Math.round(w / ar); }
  const k = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw an image.'))), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

export interface DigitalPdfChoice { artboardIds: string[]; text: 'embed' | 'outline'; includeBleed?: boolean }
export async function designPdf(design: Design, choice: DigitalPdfChoice, extra: Partial<PdfOptions> = {}): Promise<{ bytes: Uint8Array; substitutions: string[]; appearance: string[] }> {
  const boards = design.artboards.filter((a) => choice.artboardIds.includes(a.id));
  for (const a of boards) await fontsReady(a);
  const substitutions = new Set<string>();
  const appearance = new Set<string>();
  const measure = boards.length ? await exportMeasure({ ...boards[0], children: boards.flatMap((b) => b.children) }) : canvasMeasure();
  const bytes = await exportDesignPdf(design, choice.artboardIds, {
    colour: 'rgb', text: choice.text, includeBleed: Boolean(choice.includeBleed),
    rasterise: (n) => rasteriseImageNode(n),
    rasteriseNode: (n) => rasteriseNode(n, measure),
    onAppearance: (n, how) => appearance.add(`${n.name}: ${how === 'image' ? 'effects drawn as a 300 ppi image' : 'drawn without effects this PDF can’t hold'}`),
    onSubstitute: (family, used) => substitutions.add(`${family} → ${used}`),
    ...extra,
  }, measure);
  return { bytes, substitutions: [...substitutions], appearance: [...appearance] };
}

/* ---------- Print production ---------- */

export interface PrintChoice {
  artboardIds: string[];
  colour: 'cmyk' | 'rgb';
  standard: 'pdfx1a' | 'pdf';
  conditionId: string;
  text: 'embed' | 'outline';
  includeBleed: boolean;
  marks: { crop: boolean; bleed: boolean; registration: boolean; colourBars: boolean; pageInfo: boolean };
  fileName: string;
  brand?: import('../brand/brandProfile').BrandProfile | null;
  /** A printer profile for colour-managed CMYK, and how to map colours into it. */
  icc?: { bytes: Uint8Array; name: string; intent: import('./icc').Intent } | null;
  /** With conditionId 'custom': the printer's own condition, named as they give it. */
  customCondition?: { identifier: string; condition: string };
}
export interface PrintResult { bytes: Uint8Array; substitutions: string[]; flattened: string[]; check: import('./printProduction').PdfXCheck | null }

async function decodePixels(png: Uint8Array): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  const bmp = await createImageBitmap(new Blob([png.slice().buffer], { type: 'image/png' }));
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0); bmp.close();
  return { width: c.width, height: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data };
}

const hexToRgbTuple = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** A press-ready PDF: CMYK (exact brand values), marks, bleed and optional PDF/X-1a with checks. */
export async function printPdf(design: Design, c: PrintChoice): Promise<PrintResult> {
  const pp = await import('./printProduction');
  const pdfx = c.standard === 'pdfx1a';
  const colour = pdfx ? 'cmyk' : c.colour;
  if (pdfx && c.conditionId === 'custom' && !c.icc) throw new Error('A printer’s own printing condition needs their ICC profile: load it under Colour management, or choose a standard condition.');
  const anyMarks = Object.values(c.marks).some(Boolean);
  const brandCmyk = new Map((c.brand?.colours ?? []).filter((x) => x.cmyk).map((x) => [x.hex.toUpperCase(), x.cmyk!]));
  const flattened = new Set<string>();
  const firstBg = design.artboards.find((a) => c.artboardIds.includes(a.id))?.background ?? '#FFFFFF';
  let convert: ((rgb: [number, number, number]) => [number, number, number, number]) | undefined;
  let imageConvert: ((r: number, g: number, b: number) => [number, number, number, number]) | undefined;
  if (colour === 'cmyk' && c.icc) {
    const icc = await import('./icc');
    const conv = icc.iccConverter(icc.parseIcc(c.icc.bytes), c.icc.intent);
    convert = conv.rgb; imageConvert = icc.imageTable(conv);
  }
  const { bytes, substitutions } = await designPdf(design, { artboardIds: c.artboardIds, text: c.text, includeBleed: c.includeBleed }, {
    colour,
    slug: anyMarks ? pp.MARKS_SLUG : 0,
    cmykFor: (hex) => brandCmyk.get(hex) ?? (convert ? convert(hexToRgbTuple(hex)) : undefined),
    flattenTransparency: pdfx,
    onFlatten: (n) => flattened.add(n.name),
    pdfx: pdfx ? { ...pp.resolveOutputIntent(c.conditionId, c.customCondition, c.icc?.name), profile: c.icc?.bytes } : undefined,
    embedImage: colour === 'cmyk' ? pp.cmykImageEmbedder(decodePixels, firstBg, imageConvert) : undefined,
    // Effects are only placed as images in RGB files; CMYK and PDF/X files draw those objects without them (listed in the report).
    ...(colour === 'cmyk' ? { rasteriseNode: undefined, onAppearance: (n: DesignNode) => flattened.add(`${n.name} (effects left out)`) } : {}),
    decorate: anyMarks ? pp.printerMarks({ ...c.marks, fileName: c.fileName, date: new Date() }) : undefined,
  });
  return { bytes, substitutions, flattened: [...flattened], check: pdfx ? await pp.validatePdfX(bytes) : null };
}
