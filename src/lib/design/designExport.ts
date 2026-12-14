/** Export of artboards from the browser: SVG, PNG/JPEG and vector PDF. */
import { artboardSvg, canvasMeasure, type Measure } from './render';
import { outlineArtboardText, loadFontStack, stackMeasure, type FontStack } from './fonts';
import { exportDesignPdf, type PdfOptions } from './pdfExport';
import { UNIT_PT, walk, type Artboard, type Design, type ImageNode, type TextNode } from './model';
import { svgDataUrl, loadImage } from '../brand/logoArt';

/** Waits until the fonts the artboard uses are ready, so text measures correctly. */
export async function fontsReady(a: Artboard): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const wanted = new Set<string>();
  walk(a.children, (n) => { if (n.type === 'text') wanted.add(`${n.italic ? 'italic ' : ''}${n.fontWeight >= 600 ? 700 : 400} 16px "${n.fontFamily.replace(/"/g, '')}"`); });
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
    const key = `${t.italic ? 'italic ' : ''}${t.fontWeight} ${t.fontSize}px`;
    const font = `${key} ${(await import('./render')).fontStack(t.fontFamily)}`;
    if (!stacks.has(font)) stacks.set(font, await loadFontStack(t.fontFamily, t.fontWeight, t.italic));
  }
  return stackMeasure(stacks, base);
}

export async function artboardSvgFile(a: Artboard, outline: boolean): Promise<string> {
  await fontsReady(a);
  const measure = outline ? await exportMeasure(a) : canvasMeasure();
  const outlines = outline ? await outlineArtboardText(a.children, measure) : undefined;
  return artboardSvg(a, { measure, outlines, physical: true });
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
export async function designPdf(design: Design, choice: DigitalPdfChoice, extra: Partial<PdfOptions> = {}): Promise<{ bytes: Uint8Array; substitutions: string[] }> {
  const boards = design.artboards.filter((a) => choice.artboardIds.includes(a.id));
  for (const a of boards) await fontsReady(a);
  const substitutions = new Set<string>();
  const measure = boards.length ? await exportMeasure({ ...boards[0], children: boards.flatMap((b) => b.children) }) : canvasMeasure();
  const bytes = await exportDesignPdf(design, choice.artboardIds, {
    colour: 'rgb', text: choice.text, includeBleed: Boolean(choice.includeBleed),
    rasterise: (n) => rasteriseImageNode(n),
    onSubstitute: (family, used) => substitutions.add(`${family} → ${used}`),
    ...extra,
  }, measure);
  return { bytes, substitutions: [...substitutions] };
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
    decorate: anyMarks ? pp.printerMarks({ ...c.marks, fileName: c.fileName, date: new Date() }) : undefined,
  });
  return { bytes, substitutions, flattened: [...flattened], check: pdfx ? await pp.validatePdfX(bytes) : null };
}
