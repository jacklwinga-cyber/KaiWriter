/**
 * Print production for Brand Studio designs: preflight checks, printer marks, CMYK images
 * and PDF/X-1a:2001 output with KaiWriter's own conformance checks.
 */
import {
  PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, PDFString, PDFHexString, decodePDFRawStream,
  type PDFFont, type PDFPage, type PDFObject,
  closePath, endText, beginText, lineTo, moveTo, popGraphicsState, pushGraphicsState, rectangle, fill, setFillingCmykColor, setFontAndSize,
  setLineWidth, setStrokingCmykColor, setTextMatrix, showText, stroke, appendBezierCurve,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { PT_PER_MM, nodeBounds, walk, type Artboard, type Design, type DesignNode, type ImageNode } from './model';
import { isBundledFamily, loadFontStack } from './fonts';
import { hasRuns, segments } from './richText';
import type { PageGeometry, PdfOptions } from './pdfExport';
import { hexToRgb, luminance, rgbToCmyk, type BrandProfile } from '../brand/brandProfile';

/* ---------- Printing conditions ---------- */

export interface OutputCondition { id: string; identifier: string; label: string; condition: string }
/** Characterisations registered with the ICC, so the PDF/X file can name them without embedding a profile. */
export const OUTPUT_CONDITIONS: OutputCondition[] = [
  { id: 'fogra39', identifier: 'FOGRA39', label: 'Europe · coated paper (FOGRA39)', condition: 'Offset commercial and specialty printing according to ISO 12647-2:2004 / Amd 1, paper type 1 or 2 (gloss or matt coated), 115 g/m2, screen ruling 60/cm' },
  { id: 'fogra51', identifier: 'FOGRA51', label: 'Europe · coated paper, PSO v3 (FOGRA51)', condition: 'Offset printing according to ISO 12647-2:2013, paper type PS1 (premium coated), screen ruling 60/cm' },
  { id: 'fogra47', identifier: 'FOGRA47', label: 'Europe · uncoated paper (FOGRA47)', condition: 'Offset printing according to ISO 12647-2:2004 / Amd 1, paper type 5 (uncoated white offset), screen ruling 60/cm' },
  { id: 'gracol', identifier: 'CGATS21-2-CRPC6', label: 'USA · GRACoL coated (CRPC6)', condition: 'Commercial printing on premium coated paper, CGATS 21-2 reference printing condition 6' },
  { id: 'swop', identifier: 'CGATS TR 001', label: 'USA · web coated (SWOP)', condition: 'SWOP (Publication) Grade 1 Paper, CGATS TR 001' },
  { id: 'japan', identifier: 'JC200103', label: 'Japan · coated (Japan Color 2001)', condition: 'Japan Color 2001 Coated, sheet-fed offset on coated paper' },
];

/** Characterisations a profile can be recognised by, from its name or 'targ' tag. Order matters: newer first. */
const CONDITION_HINTS: Array<[string, RegExp]> = [
  ['fogra51', /fogra\s*51|pso\s*coated\s*v3/i],
  ['fogra47', /fogra\s*47|pso\s*uncoated/i],
  ['fogra39', /fogra\s*39|iso\s*coated\s*v2|coated\s*fogra39/i],
  ['gracol', /gracol|crpc\s*6|cgats\s*21-?2/i],
  ['swop', /swop|us\s*web\s*coated|cgats\s*tr\s*001/i],
  ['japan', /japan\s*colou?r\s*2001|jc\s*200103/i],
];

/** The registered printing condition a printer profile was made for, or null when it can't be told. */
export function conditionForProfile(description: string, target = ''): OutputCondition | null {
  const text = `${target} ${description}`;
  const hit = CONDITION_HINTS.find(([, re]) => re.test(text));
  return hit ? OUTPUT_CONDITIONS.find((c) => c.id === hit[0]) ?? null : null;
}

/** The output intent a PDF/X file names: a registered condition, or the printer's own (which needs its profile embedded). */
export function resolveOutputIntent(conditionId: string, custom: { identifier: string; condition: string } | undefined, profileName: string | undefined): { identifier: string; condition: string; registry?: string } {
  if (conditionId === 'custom') {
    const identifier = (custom?.identifier || profileName || 'Custom').trim().slice(0, 120);
    // Not in the ICC registry: no RegistryName, and the embedded profile defines the condition.
    return { identifier, condition: (custom?.condition || (profileName ? `Printing condition of the profile "${profileName}"` : identifier)).trim().slice(0, 250), registry: '' };
  }
  const cond = OUTPUT_CONDITIONS.find((x) => x.id === conditionId) ?? OUTPUT_CONDITIONS[0];
  return { identifier: cond.identifier, condition: profileName ? `${cond.condition} (profile: ${profileName})` : cond.condition };
}

/* ---------- Effective resolution ---------- */

/** The drawn size of an image inside its box for fill, contain and cover, in points. */
export function drawnImageSize(n: ImageNode): { w: number; h: number } {
  if (n.fit === 'fill') return { w: n.w, h: n.h };
  const ar = n.naturalWidth / Math.max(1, n.naturalHeight);
  const wider = ar > n.w / Math.max(0.01, n.h);
  return (n.fit === 'contain') === wider ? { w: n.w, h: n.w / ar } : { w: n.h * ar, h: n.h };
}
export const isVectorImage = (n: ImageNode) => /^data:image\/svg/i.test(n.src);
/** Pixels per inch the image prints at (the lower of the two directions); Infinity for vector images. */
export function effectivePpi(n: ImageNode, scale = 1): number {
  if (isVectorImage(n)) return Infinity;
  const d = drawnImageSize(n);
  const sx = n.naturalWidth / ((d.w * scale) / 72), sy = n.naturalHeight / ((d.h * scale) / 72);
  return Math.round(Math.min(sx, sy));
}

/* ---------- Preflight ---------- */

export type PreflightLevel = 'error' | 'warning' | 'info';
export interface PreflightItem { level: PreflightLevel; code: string; message: string; artboardId: string; nodeId?: string }
export interface PreflightOptions { colour: 'rgb' | 'cmyk'; pdfx: boolean; text: 'embed' | 'outline'; includeBleed: boolean; brand?: BrandProfile | null; minPpi?: number; goodPpi?: number; convert?: (rgb: [number, number, number]) => [number, number, number, number]; profileName?: string }

const mm = (pt: number) => `${(pt / PT_PER_MM).toFixed(1)} mm`;
/** Total ink of a colour once converted to CMYK, in per cent. */
export function inkCoverage(cmyk: [number, number, number, number]): number { return cmyk.reduce((s, v) => s + v, 0); }

/**
 * Checks artboards for print problems: low-resolution images, artwork that stops at the trim
 * instead of running into the bleed, text outside the safe area, tiny text and hairlines, heavy
 * ink, four-colour black text, transparency in PDF/X-1a, missing fonts and more.
 */
export function preflightDesign(design: Design, artboardIds: string[], o: PreflightOptions): PreflightItem[] {
  const out: PreflightItem[] = [];
  const minPpi = o.minPpi ?? 150, goodPpi = o.goodPpi ?? 250;
  const brandCmyk = new Map((o.brand?.colours ?? []).filter((c) => c.cmyk).map((c) => [c.hex.toUpperCase(), c.cmyk!]));
  const toCmyk = o.convert ?? rgbToCmyk;
  const cmykFor = (hex: string) => brandCmyk.get(hex.toUpperCase()) ?? toCmyk(hexToRgb(hex));
  const fontsSeen = new Set<string>();
  for (const a of design.artboards.filter((x) => artboardIds.includes(x.id))) {
    const add = (level: PreflightLevel, code: string, message: string, nodeId?: string) => out.push({ level, code, message, artboardId: a.id, nodeId });
    const isPrint = a.unit !== 'px';
    let visible = 0;
    if (isPrint && a.bleed <= 0) {
      const touches = a.children.some((n) => !n.hidden && touchesEdge(nodeBounds(n), a));
      if (touches || (a.background && a.background.toUpperCase() !== '#FFFFFF')) add('warning', 'no-bleed', `${a.name} has artwork or a background colour that reaches the edge but no bleed. Set a bleed (usually 3 mm) so no white edge shows after trimming.`);
    } else if (isPrint && !o.includeBleed && a.bleed > 0) add('info', 'bleed-off', `${a.name} has a ${mm(a.bleed)} bleed, but “Include bleed” is off. Printers usually need it.`);
    for (const top of a.children) {
      walk([top], (n) => {
        if (n.hidden) { add('info', 'hidden', `“${n.name}” is hidden and will not print.`, n.id); return; }
        if (n.type === 'group') return;
        visible++;
        const b = nodeBounds(n);
        if (b.x > a.w + a.bleed || b.y > a.h + a.bleed || b.x + b.w < -a.bleed || b.y + b.h < -a.bleed) { add('info', 'off-artboard', `“${n.name}” is outside the artboard and will not print.`, n.id); return; }
        const alpha = n.opacity;
        if (o.pdfx && alpha < 0.999) add('warning', 'transparency', `“${n.name}” is ${Math.round(alpha * 100)}% opaque. PDF/X-1a has no transparency, so it is printed solid${n.type === 'image' ? '' : ' in the colour it shows over the background'}.`, n.id);
        if (n.type === 'image') {
          const ppi = effectivePpi(n);
          if (Number.isFinite(ppi)) {
            if (ppi < minPpi) add('error', 'low-res', `“${n.name}” prints at ${ppi} ppi — too low for print and likely to look blurred. Use a larger image or make it smaller (at least ${goodPpi} ppi is best).`, n.id);
            else if (ppi < goodPpi) add('warning', 'mid-res', `“${n.name}” prints at ${ppi} ppi. ${goodPpi}–300 ppi is best for print.`, n.id);
            else add('info', 'res-ok', `“${n.name}” prints at ${ppi} ppi.`, n.id);
          }
          if (o.colour === 'cmyk' && !isVectorImage(n)) add('info', 'image-cmyk', `“${n.name}” is converted from RGB to CMYK; bright colours may look duller in print.`, n.id);
        }
        if (n.type === 'text') {
          const smallest = Math.min(n.fontSize, ...(hasRuns(n) ? segments(n).map((s) => s.style.size) : []));
          if (smallest < 6) add('warning', 'small-text', `“${n.name}” has text at ${smallest} pt. Text under 6 pt can be hard to read in print.`, n.id);
          for (const fam of new Set([n.fontFamily, ...(hasRuns(n) ? segments(n).map((s) => s.style.family) : [])])) {
            if (!isBundledFamily(fam) && !fontsSeen.has(fam)) { fontsSeen.add(fam); add('warning', 'font', `The font ${fam} is not built into KaiWriter, so the PDF uses Arimo (or a font you installed) in its place. Check the proof.`, n.id); }
          }
          if (o.colour === 'cmyk') {
            const [c, m, y, k] = cmykFor(n.colour);
            if (luminance(hexToRgb(n.colour)) < 0.04 && c + m + y > 0 && n.fontSize < 14) add('warning', 'rich-black-text', `“${n.name}” is small black text printed in four colours (C${c} M${m} Y${y} K${k}). Use 100% black (#000000) so it stays sharp.`, n.id);
          }
          if (isPrint && a.safe > 0 && (b.x < a.safe - 0.5 || b.y < a.safe - 0.5 || b.x + b.w > a.w - a.safe + 0.5 || b.y + b.h > a.h - a.safe + 0.5)) add('warning', 'safe-area', `“${n.name}” is outside the safe area (${mm(a.safe)} inside the trim) and could be cut off.`, n.id);
        }
        const strokeW = 'strokeWidth' in n ? n.strokeWidth : 0;
        if ('stroke' in n && n.stroke && strokeW > 0 && strokeW < 0.25) add('warning', 'hairline', `“${n.name}” has a ${strokeW} pt line. Lines under 0.25 pt may not print.`, n.id);
        if (o.colour === 'cmyk') {
          for (const hex of colours(n)) {
            const ink = inkCoverage(cmykFor(hex));
            if (ink > 320) add('warning', 'ink', `“${n.name}” uses ${hex} at ${ink}% total ink. Most presses need 300% or less.`, n.id);
          }
        }
        if (isPrint && a.bleed > 0 && touchesEdge(b, a) && !reachesBleed(b, a)) add('warning', 'short-of-bleed', `“${n.name}” reaches the trim edge but not the bleed. Extend it ${mm(a.bleed)} past the edge so it prints to the edge.`, n.id);
      });
    }
    if (!visible) add('warning', 'empty', `${a.name} is empty.`);
  }
  if (o.colour === 'cmyk' && (o.brand?.colours ?? []).some((c) => c.spot)) out.push({ level: 'info', code: 'spot', message: 'Spot colours in the brand profile are printed as CMYK process colours.', artboardId: artboardIds[0] ?? '' });
  return out;
}
function colours(n: DesignNode): string[] {
  if (n.type === 'text') return [n.colour];
  if (n.type === 'image' || n.type === 'group') return [];
  return [n.fill, n.stroke].filter((c): c is string => Boolean(c));
}
const EDGE = 0.75;
function touchesEdge(b: { x: number; y: number; w: number; h: number }, a: Artboard): boolean {
  return b.x <= EDGE || b.y <= EDGE || b.x + b.w >= a.w - EDGE || b.y + b.h >= a.h - EDGE;
}
function reachesBleed(b: { x: number; y: number; w: number; h: number }, a: Artboard): boolean {
  const need = a.bleed - EDGE;
  const left = b.x > EDGE || b.x <= -need, top = b.y > EDGE || b.y <= -need;
  const right = b.x + b.w < a.w - EDGE || b.x + b.w >= a.w + need, bottom = b.y + b.h < a.h - EDGE || b.y + b.h >= a.h + need;
  return left && top && right && bottom;
}

/* ---------- Printer marks ---------- */

export interface MarksOptions { crop: boolean; bleed: boolean; registration: boolean; colourBars: boolean; pageInfo: boolean; fileName: string; date: Date }
/** The margin printer marks need around the bleed. */
export const MARKS_SLUG = 14 * PT_PER_MM;
/** Registration colour: 100% of every plate, so marks show on all separations. */
const REG = () => setStrokingCmykColor(1, 1, 1, 1);
export function printerMarks(m: MarksOptions): NonNullable<PdfOptions['decorate']> {
  let font: PDFFont | null = null;
  let page = 0;
  return async (p: PDFPage, g: PageGeometry, a: Artboard) => {
    page++;
    const H = g.height;
    const { x: tx, y: ty, w: tw, h: th } = g.trim; // ty from the top in our geometry
    const left = tx, right = tx + tw, top = H - ty, bottom = H - ty - th;
    const off = g.bleed + 2 * PT_PER_MM, len = 5 * PT_PER_MM;
    const ops = [pushGraphicsState(), REG(), setLineWidth(0.25)];
    const line = (x1: number, y1: number, x2: number, y2: number) => ops.push(moveTo(x1, y1), lineTo(x2, y2), stroke());
    if (m.crop) {
      for (const [x, dx] of [[left, -1], [right, 1]] as const) for (const [y, dy] of [[top, 1], [bottom, -1]] as const) {
        line(x + dx * off, y, x + dx * (off + len), y);
        line(x, y + dy * off, x, y + dy * (off + len));
      }
    }
    if (m.bleed && g.bleed > 0) {
      const b = g.bleed, l2 = 3 * PT_PER_MM;
      for (const x of [left - b, right + b]) for (const [y, dy] of [[top, 1], [bottom, -1]] as const) {
        line(x, y + dy * (off + 1), x, y + dy * (off + 1 + l2));
      }
      for (const [x, dx] of [[left, -1], [right, 1]] as const) for (const y of [top + b, bottom - b]) {
        line(x + dx * (off + 1), y, x + dx * (off + 1 + l2), y);
      }
    }
    if (m.registration) {
      const r = 2.5 * PT_PER_MM, d = off + len / 2 + 1;
      for (const [cx, cy] of [[(left + right) / 2, top + d], [(left + right) / 2, bottom - d], [left - d, (top + bottom) / 2], [right + d, (top + bottom) / 2]]) {
        ops.push(...circle(cx, cy, r), stroke(), ...circle(cx, cy, r / 2), stroke());
        line(cx - r * 1.4, cy, cx + r * 1.4, cy); line(cx, cy - r * 1.4, cx, cy + r * 1.4);
      }
    }
    ops.push(popGraphicsState());
    if (m.colourBars) {
      const s = 4 * PT_PER_MM, y = bottom - off - len - s - 1;
      const patches: Array<[number, number, number, number]> = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [1, 1, 0, 0], [1, 0, 1, 0], [0, 1, 1, 0], [0.5, 0, 0, 0], [0, 0.5, 0, 0], [0, 0, 0.5, 0], [0, 0, 0, 0.5], [0, 0, 0, 0.25]];
      const start = left + (tw - patches.length * s) / 2;
      if (y > 1) patches.forEach(([c, mm2, yy, k], i) => ops.push(setFillingCmykColor(c, mm2, yy, k), rectangle(start + i * s, y, s, s), fill()));
    }
    p.pushOperators(...ops);
    if (m.pageInfo) {
      if (!font) {
        const stack = await loadFontStack('Arial', 400, false);
        p.doc.registerFontkit(fontkit);
        font = stack.bytes[0] ? await p.doc.embedFont(stack.bytes[0], { subset: true }) : null;
      }
      if (font) {
        const name = p.node.newFontDictionary(font.name, font.ref);
        const text = `${m.fileName} · ${a.name} · page ${page} · ${m.date.toLocaleDateString('en-GB')} ${m.date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
        p.pushOperators(pushGraphicsState(), setFillingCmykColor(1, 1, 1, 1), beginText(), setFontAndSize(name, 6), setTextMatrix(1, 0, 0, 1, left, top + off + len - 6), showText(font.encodeText(text.slice(0, 160))), endText(), popGraphicsState());
      }
    }
  };
}
function circle(cx: number, cy: number, r: number) {
  const k = r * 0.5522847498;
  return [moveTo(cx + r, cy), appendBezierCurve(cx + r, cy + k, cx + k, cy + r, cx, cy + r), appendBezierCurve(cx - k, cy + r, cx - r, cy + k, cx - r, cy),
    appendBezierCurve(cx - r, cy - k, cx - k, cy - r, cx, cy - r), appendBezierCurve(cx + k, cy - r, cx + r, cy - k, cx + r, cy), closePath()];
}

/* ---------- CMYK images ---------- */

/** RGBA pixels → CMYK bytes, composited over a background (no transparency in PDF/X-1a). */
export function rgbaToCmyk(rgba: Uint8ClampedArray | Uint8Array, bg: [number, number, number] = [255, 255, 255], convert: (r: number, g: number, b: number) => [number, number, number, number] = (r, g, b) => rgbToCmyk([r, g, b])): Uint8Array {
  const n = rgba.length / 4, out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3] / 255;
    const r = rgba[i * 4] * a + bg[0] * (1 - a), g = rgba[i * 4 + 1] * a + bg[1] * (1 - a), b = rgba[i * 4 + 2] * a + bg[2] * (1 - a);
    const [c, m, y, k] = convert(r, g, b);
    out[i * 4] = Math.round(c * 2.55); out[i * 4 + 1] = Math.round(m * 2.55); out[i * 4 + 2] = Math.round(y * 2.55); out[i * 4 + 3] = Math.round(k * 2.55);
  }
  return out;
}
async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate');
  const writer = cs.writable.getWriter();
  void writer.write(bytes.slice()).then(() => writer.close());
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
export type PixelDecoder = (png: Uint8Array) => Promise<{ width: number; height: number; data: Uint8ClampedArray | Uint8Array }>;
/** An embedImage hook that writes images as DeviceCMYK, flattened onto the artboard background. */
export function cmykImageEmbedder(decode: PixelDecoder, background = '#FFFFFF', convert?: (r: number, g: number, b: number) => [number, number, number, number]): NonNullable<PdfOptions['embedImage']> {
  return async (doc, _node, png) => {
    const px = await decode(await png());
    const data = await deflate(rgbaToCmyk(px.data, hexToRgb(background), convert));
    const stream = doc.context.stream(data, { Type: 'XObject', Subtype: 'Image', Width: px.width, Height: px.height, ColorSpace: 'DeviceCMYK', BitsPerComponent: 8, Filter: 'FlateDecode' });
    return doc.context.register(stream);
  };
}

/* ---------- PDF/X-1a checks ---------- */

export interface PdfXCheck { ok: boolean; checks: number; failures: string[] }
/**
 * KaiWriter's own PDF/X-1a:2001 checks on a finished file. They cover the rules this exporter
 * can break; they are not a certified preflight such as Acrobat or callas pdfToolbox.
 */
export async function validatePdfX(bytes: Uint8Array): Promise<PdfXCheck> {
  const failures: string[] = [];
  let checks = 0;
  const check = (ok: boolean, msg: string) => { checks++; if (!ok) failures.push(msg); };
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 12));
  check(/^%PDF-1\.[0-3]/.test(head), `The file is ${head.slice(1, 8)}; PDF/X-1a:2001 needs PDF 1.3 or earlier.`);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const ctx = doc.context;
  check(!ctx.trailerInfo.Encrypt, 'The file is encrypted.');
  check(ctx.trailerInfo.ID instanceof PDFArray, 'The file has no ID.');
  const info = ctx.trailerInfo.Info ? ctx.lookupMaybe(ctx.trailerInfo.Info, PDFDict) : undefined;
  const str = (k: string) => { const v = info?.lookup(PDFName.of(k)); return v instanceof PDFString ? v.decodeText() : v ? String(v) : ''; };
  check(str('GTS_PDFXVersion') === 'PDF/X-1:2001', 'GTS_PDFXVersion is missing or not PDF/X-1:2001.');
  check(str('GTS_PDFXConformance') === 'PDF/X-1a:2001', 'GTS_PDFXConformance is missing or not PDF/X-1a:2001.');
  check(Boolean(str('Title')), 'The document has no title.');
  check(Boolean(str('CreationDate')) && Boolean(str('ModDate')), 'Creation or modification date is missing.');
  check(['/True', '/False'].includes(str('Trapped')), 'Trapped must be True or False.');
  const intents = doc.catalog.lookupMaybe(PDFName.of('OutputIntents'), PDFArray);
  const pdfxIntent = intents?.asArray().map((r) => ctx.lookupMaybe(r, PDFDict)).find((d) => d?.get(PDFName.of('S'))?.toString() === '/GTS_PDFX');
  check(Boolean(pdfxIntent), 'There is no PDF/X output intent.');
  const ident = pdfxIntent?.lookup(PDFName.of('OutputConditionIdentifier'));
  const identText = ident instanceof PDFString || ident instanceof PDFHexString ? ident.decodeText() : '';
  check(Boolean(identText), 'The output intent has no OutputConditionIdentifier.');
  check(Boolean(pdfxIntent?.get(PDFName.of('DestOutputProfile'))) || Boolean(OUTPUT_CONDITIONS.find((c) => c.identifier === identText)) || (pdfxIntent?.get(PDFName.of('RegistryName')) !== undefined), 'The output intent names an unregistered condition without an ICC profile.');
  doc.getPages().forEach((p, i) => {
    const mb = p.getMediaBox(), tb = p.node.get(PDFName.of('TrimBox')) ?? p.node.get(PDFName.of('ArtBox'));
    check(Boolean(tb), `Page ${i + 1} has no TrimBox.`);
    const t = p.getTrimBox(), b = p.getBleedBox();
    const inside = (x: { x: number; y: number; width: number; height: number }, o: typeof x) => x.x >= o.x - 0.01 && x.y >= o.y - 0.01 && x.x + x.width <= o.x + o.width + 0.01 && x.y + x.height <= o.y + o.height + 0.01;
    check(inside(t, b) && inside(b, mb), `Page ${i + 1}: the trim box must sit inside the bleed box, and that inside the page.`);
  });
  const rgbOp = /(^|[\s\]])(?:[\d.]+\s+){3}(rg|RG)(?=\s)/;
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
    if (!dict) continue;
    const type = dict.get(PDFName.of('Type'))?.toString(), sub = dict.get(PDFName.of('Subtype'))?.toString();
    if (dict.has(PDFName.of('JS')) || dict.get(PDFName.of('S'))?.toString() === '/JavaScript') check(false, 'The file contains JavaScript.');
    if (type === '/ExtGState') {
      for (const k of ['CA', 'ca']) { const v = dict.lookup(PDFName.of(k)); check(!(v instanceof PDFNumber) || v.asNumber() >= 0.999, 'The file uses transparency (opacity below 100%).'); }
      const sm = dict.get(PDFName.of('SMask'));
      check(!sm || sm.toString() === '/None', 'The file uses a soft mask (transparency).');
      const bm = dict.get(PDFName.of('BM'))?.toString();
      check(!bm || bm === '/Normal' || bm === '/Compatible', 'The file uses a blend mode.');
    }
    if (sub === '/Image') {
      const cs = dict.lookup(PDFName.of('ColorSpace'));
      const name = cs instanceof PDFName ? cs.toString() : cs instanceof PDFArray ? cs.get(0).toString() : '';
      check(['/DeviceCMYK', '/DeviceGray', '/Separation', '/DeviceN', '/Indexed'].includes(name) || dict.get(PDFName.of('ImageMask'))?.toString() === 'true', `An image uses ${name || 'an unknown colour space'}; PDF/X-1a needs CMYK or grey.`);
      check(!dict.has(PDFName.of('SMask')), 'An image has transparency (soft mask).');
    }
    if (type === '/FontDescriptor') check(['FontFile', 'FontFile2', 'FontFile3'].some((k) => dict.has(PDFName.of(k))), `A font (${dict.get(PDFName.of('FontName'))?.toString() ?? 'unnamed'}) is not embedded.`);
    if (type === '/Font' && sub && !['/Type0', '/Type3'].includes(sub)) check(dict.has(PDFName.of('FontDescriptor')), `The font ${dict.get(PDFName.of('BaseFont'))?.toString() ?? ''} is not embedded.`);
  }
  for (const p of doc.getPages()) {
    for (const s of contentStreams(ctx, p.node.get(PDFName.of('Contents')))) {
      const text = new TextDecoder('latin1').decode(s);
      check(!rgbOp.test(text) && !/\/DeviceRGB\s+(cs|CS)/.test(text), 'Page content uses RGB colour.');
    }
  }
  const unique = [...new Set(failures)];
  return { ok: unique.length === 0, checks, failures: unique };
}
function contentStreams(ctx: PDFDocument['context'], c: PDFObject | undefined): Uint8Array[] {
  if (!c) return [];
  const v = c instanceof PDFRef ? ctx.lookup(c) : c;
  if (v instanceof PDFArray) return v.asArray().flatMap((x) => contentStreams(ctx, x));
  if (v instanceof PDFRawStream) return [decodePDFRawStream(v).decode()];
  if (v instanceof PDFStream) return [v.getContents()];
  return [];
}
