/**
 * Vector PDF export of artboards: shapes and paths stay vectors, text is embedded with the
 * real font (subset) or turned into outlines, images are placed at their size.
 */
import fontkit from '@pdf-lib/fontkit';
import {
  PDFDocument, PDFName, PDFNumber, PDFOperator, PDFOperatorNames, setDashPattern, PDFString, PDFHexString, PDFDict, type PDFFont, type PDFImage, type PDFPage,
  appendBezierCurve, beginText, closePath, concatTransformationMatrix, drawObject, endPath, endText, fill, fillAndStroke, lineTo, moveTo,
  popGraphicsState, pushGraphicsState, rectangle, setCharacterSpacing, setFillingCmykColor, setFillingRgbColor, setFontAndSize, setGraphicsState,
  setLineCap, setLineJoin, setLineWidth, setStrokingCmykColor, setStrokingRgbColor, setTextMatrix, showText, stroke, clip, LineCapStyle, LineJoinStyle,
} from 'pdf-lib';
import { absolutePoints, centre, nodeBounds, polygonPoints, type Artboard, type Design, type DesignNode, type ImageNode, type PathNode, type PathPoint, type ShapeNode, type TextNode } from './model';
import { nodeOutlines } from './geometry';
import { needsRaster, type Gradient } from './style';
import { fontLicence, loadFontStack, outlineText, outlineTextNode, placeText, type FontStack } from './fonts';
import { richPieces, type Measure } from './render';
import { hasRuns } from './richText';
import { hexToRgb, rgbToCmyk } from '../brand/brandProfile';

export interface PdfOptions {
  colour: 'rgb' | 'cmyk';
  text: 'embed' | 'outline';
  includeBleed: boolean;
  /** Extra margin around the bleed for printer marks (points). */
  slug?: number;
  /** Exact CMYK for brand colours, by upper-case HEX. */
  cmykFor?: (hex: string) => [number, number, number, number] | undefined;
  title?: string;
  author?: string;
  /** Embeds an image; the default embeds PNG/JPEG as RGB. Print export replaces this for CMYK. */
  embedImage?: (doc: PDFDocument, node: ImageNode, png: () => Promise<Uint8Array>) => Promise<PDFImage | import('pdf-lib').PDFRef>;
  /** Draws printer marks and the like after the artwork. */
  decorate?: (page: PDFPage, g: PageGeometry, artboard: Artboard) => void | Promise<void>;
  /** Called when a font had to be replaced, for the export report. */
  onSubstitute?: (family: string, used: string) => void;
  /** Turns an image node into PNG bytes at print size (browser canvas). */
  rasterise?: (node: ImageNode) => Promise<Uint8Array>;
  /**
   * No transparency in the file (PDF/X-1a): see-through objects are printed solid, their colour
   * mixed with the artboard background by their opacity. onFlatten reports each one.
   */
  flattenTransparency?: boolean;
  onFlatten?: (node: DesignNode) => void;
  /**
   * Draws a node with effects, masks or other looks PDF vectors can't hold as a 300 ppi image
   * (box in artboard points). Without it such nodes are drawn without those looks.
   */
  rasteriseNode?: (node: DesignNode) => Promise<{ png: Uint8Array; box: { x: number; y: number; w: number; h: number } }>;
  /** Reports each node drawn as an image, or drawn without a look the file can't hold. */
  onAppearance?: (node: DesignNode, how: 'image' | 'simplified') => void;
  /** Writes a PDF/X-1a:2001 file: PDF 1.3, output intent, trapping key and file ID. */
  pdfx?: PdfXOptions;
}
export interface PdfXOptions {
  /** Registered characterisation name, e.g. FOGRA39. */
  identifier: string;
  /** Human-readable description of the printing condition. */
  condition: string;
  registry?: string;
  trapped?: boolean;
  /** The printer's ICC profile, embedded as the output intent's DestOutputProfile. */
  profile?: Uint8Array;
}
export interface PageGeometry { width: number; height: number; trim: { x: number; y: number; w: number; h: number }; bleed: number; slug: number }

type Op = PDFOperator;

export async function exportDesignPdf(design: Design, artboardIds: string[], o: PdfOptions, measure: Measure): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(o.title ?? design.name);
  doc.setCreator('KaiWriter Brand Studio');
  doc.setProducer('KaiWriter');
  if (o.author) doc.setAuthor(o.author);
  const fonts = new Map<Uint8Array, PDFFont>();
  const stacks = new Map<string, FontStack>();
  const images = new Map<string, PDFImage | import('pdf-lib').PDFRef>();
  for (const id of artboardIds) {
    const a = design.artboards.find((x) => x.id === id);
    if (!a) continue;
    const bleed = o.includeBleed ? a.bleed : 0;
    const slug = o.slug ?? 0;
    const width = a.w + 2 * (bleed + slug), height = a.h + 2 * (bleed + slug);
    const page = doc.addPage([width, height]);
    const g: PageGeometry = { width, height, trim: { x: bleed + slug, y: bleed + slug, w: a.w, h: a.h }, bleed, slug };
    page.setTrimBox(g.trim.x, g.trim.y, a.w, a.h);
    page.setBleedBox(slug, slug, a.w + 2 * bleed, a.h + 2 * bleed);
    page.setCropBox(0, 0, width, height);
    const ox = g.trim.x, oy = slug + bleed;
    /** Artboard point → PDF point (y up). */
    const P = (x: number, y: number): [number, number] => [ox + x, height - (oy + y)];
    const ctx: Ctx = { doc, page, o, P, fonts, stacks, images, measure, gstates: new Map(), bg: a.background ?? '#FFFFFF', alpha: 1 };
    const ops: Op[] = [];
    if (a.background) {
      const [x0, y0] = P(-bleed, a.h + bleed);
      ops.push(pushGraphicsState(), ...fillColour(ctx, a.background), rectangle(x0, y0, a.w + 2 * bleed, a.h + 2 * bleed), fill(), popGraphicsState());
    }
    page.pushOperators(...ops);
    // Clip artwork to the bleed edge so nothing spills into the marks area.
    const [cx, cy] = P(-bleed, a.h + bleed);
    page.pushOperators(pushGraphicsState(), rectangle(cx, cy, a.w + 2 * bleed, a.h + 2 * bleed), clip(), endPath());
    for (const n of a.children) await drawNode(ctx, n, 1);
    page.pushOperators(popGraphicsState());
    if (o.decorate) await o.decorate(page, g, a);
  }
  if (o.pdfx) writePdfX(doc, o.pdfx, o.title ?? design.name);
  const bytes = await doc.save({ useObjectStreams: false });
  // pdf-lib always writes a 1.7 header; PDF/X-1a:2001 is PDF 1.3. Same length, so offsets stay valid.
  if (o.pdfx && bytes[5] === 0x31 && bytes[6] === 0x2e) bytes[7] = 0x33;
  return bytes;
}

/** The keys and output intent a PDF/X-1a:2001 file needs. */
/** Plain ASCII stays a literal string; anything else is written as UTF-16 so readers show it correctly. */
const pdfText = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? PDFString.of(s) : PDFHexString.fromText(s));

function writePdfX(doc: PDFDocument, x: PdfXOptions, title: string): void {
  const ctx = doc.context;
  const info = ctx.lookup(ctx.trailerInfo.Info, PDFDict);
  info.set(PDFName.of('Title'), PDFString.of(title || 'Untitled'));
  info.set(PDFName.of('GTS_PDFXVersion'), PDFString.of('PDF/X-1:2001'));
  info.set(PDFName.of('GTS_PDFXConformance'), PDFString.of('PDF/X-1a:2001'));
  info.set(PDFName.of('Trapped'), PDFName.of(x.trapped ? 'True' : 'False'));
  const intent = ctx.obj({
    Type: 'OutputIntent', S: 'GTS_PDFX',
    OutputConditionIdentifier: pdfText(x.identifier),
    OutputCondition: pdfText(x.condition),
    ...(x.registry === '' ? {} : { RegistryName: PDFString.of(x.registry ?? 'http://www.color.org') }),
    Info: pdfText(x.condition),
    ...(x.profile ? { DestOutputProfile: ctx.register(ctx.flateStream(x.profile, { N: 4 })) } : {}),
  });
  doc.catalog.set(PDFName.of('OutputIntents'), ctx.obj([ctx.register(intent)]));
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  ctx.trailerInfo.ID = ctx.obj([PDFHexString.of(hex), PDFHexString.of(hex)]);
}

interface Ctx {
  doc: PDFDocument; page: PDFPage; o: PdfOptions; P: (x: number, y: number) => [number, number];
  fonts: Map<Uint8Array, PDFFont>; stacks: Map<string, FontStack>; images: Map<string, PDFImage | import('pdf-lib').PDFRef>; measure: Measure;
  gstates: Map<string, PDFName>;
  /** Artboard background, for flattening transparency; and the current opacity. */
  bg: string; alpha: number;
  shadings?: number;
}
/** A colour as it looks at opacity a over the background (for flattening). */
function mix(hex: string, bg: string, a: number): string {
  if (a >= 0.999) return hex;
  const f = hexToRgb(hex), b = hexToRgb(bg);
  return `#${f.map((v, i) => Math.round(v * a + b[i] * (1 - a)).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

export function cmykOf(ctx: { o: Pick<PdfOptions, 'cmykFor'> }, hex: string): [number, number, number, number] {
  return ctx.o.cmykFor?.(hex.toUpperCase()) ?? rgbToCmyk(hexToRgb(hex));
}
function fillColour(ctx: Ctx, hexIn: string): Op[] {
  const hex = ctx.o.flattenTransparency ? mix(hexIn, ctx.bg, ctx.alpha) : hexIn;
  if (ctx.o.colour === 'cmyk') { const [c, m, y, k] = cmykOf(ctx, hex); return [setFillingCmykColor(c / 100, m / 100, y / 100, k / 100)]; }
  const [r, g, b] = hexToRgb(hex); return [setFillingRgbColor(r / 255, g / 255, b / 255)];
}
function strokeColour(ctx: Ctx, hexIn: string): Op[] {
  const hex = ctx.o.flattenTransparency ? mix(hexIn, ctx.bg, ctx.alpha) : hexIn;
  if (ctx.o.colour === 'cmyk') { const [c, m, y, k] = cmykOf(ctx, hex); return [setStrokingCmykColor(c / 100, m / 100, y / 100, k / 100)]; }
  const [r, g, b] = hexToRgb(hex); return [setStrokingRgbColor(r / 255, g / 255, b / 255)];
}
function opacityState(ctx: Ctx, alpha: number): Op[] {
  if (alpha >= 0.999 || ctx.o.flattenTransparency) return [];
  const key = alpha.toFixed(3);
  let name = ctx.gstates.get(key);
  if (!name) {
    const dict = ctx.doc.context.obj({ Type: 'ExtGState', ca: PDFNumber.of(alpha), CA: PDFNumber.of(alpha) });
    name = ctx.page.node.newExtGState('GS', ctx.doc.context.register(dict));
    ctx.gstates.set(key, name);
  }
  return [setGraphicsState(name)];
}
/** Rotation about the node's centre, in PDF space. */
function rotation(ctx: Ctx, n: DesignNode): Op[] {
  if (n.type === 'group' || !n.rotation) return [];
  const c = centre(n);
  const [cx, cy] = ctx.P(c.x, c.y);
  const phi = (-n.rotation * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  return [concatTransformationMatrix(cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy)];
}
function pathOps(ctx: Ctx, pts: PathPoint[], closed: boolean): Op[] {
  const ops: Op[] = [moveTo(...ctx.P(pts[0].x, pts[0].y))];
  const seg = (a: PathPoint, b: PathPoint) => {
    if (a.out || b.in) { const c1 = a.out ?? a, c2 = b.in ?? b; ops.push(appendBezierCurve(...ctx.P(c1.x, c1.y), ...ctx.P(c2.x, c2.y), ...ctx.P(b.x, b.y))); }
    else ops.push(lineTo(...ctx.P(b.x, b.y)));
  };
  for (let i = 1; i < pts.length; i++) seg(pts[i - 1], pts[i]);
  if (closed && pts.length > 2) { seg(pts[pts.length - 1], pts[0]); ops.push(closePath()); }
  return ops;
}
const K = 0.5522847498;
function shapePoints(n: import('./model').ShapeNode): PathPoint[] {
  const { x, y, w, h } = n;
  if (n.type === 'ellipse') {
    const kx = (w / 2) * K, ky = (h / 2) * K, cx = x + w / 2, cy = y + h / 2;
    return [
      { x: cx, y, in: { x: cx - kx, y }, out: { x: cx + kx, y } },
      { x: x + w, y: cy, in: { x: x + w, y: cy - ky }, out: { x: x + w, y: cy + ky } },
      { x: cx, y: y + h, in: { x: cx + kx, y: y + h }, out: { x: cx - kx, y: y + h } },
      { x, y: cy, in: { x, y: cy + ky }, out: { x, y: cy - ky } },
    ];
  }
  if (n.type === 'rect') {
    const r = Math.min(n.radius ?? 0, w / 2, h / 2);
    if (!r) return [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
    const k = r * K;
    return [
      { x: x + r, y, in: { x: x + r - k, y } }, { x: x + w - r, y, out: { x: x + w - r + k, y } },
      { x: x + w, y: y + r, in: { x: x + w, y: y + r - k } }, { x: x + w, y: y + h - r, out: { x: x + w, y: y + h - r + k } },
      { x: x + w - r, y: y + h, in: { x: x + w - r + k, y: y + h } }, { x: x + r, y: y + h, out: { x: x + r - k, y: y + h } },
      { x, y: y + h - r, in: { x, y: y + h - r + k } }, { x, y: y + r, out: { x, y: y + r - k } },
    ];
  }
  return polygonPoints(n.sides ?? (n.type === 'star' ? 5 : 6), n.type === 'star' ? n.innerRatio ?? 0.45 : undefined).map((p) => ({ x: x + p.x * w, y: y + p.y * h }));
}

const BLEND_PDF: Record<string, string> = {
  multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten', 'color-dodge': 'ColorDodge', 'color-burn': 'ColorBurn',
  'hard-light': 'HardLight', 'soft-light': 'SoftLight', difference: 'Difference', exclusion: 'Exclusion', hue: 'Hue', saturation: 'Saturation', color: 'Color', luminosity: 'Luminosity',
};
function blendState(ctx: Ctx, n: DesignNode): Op[] {
  const bm = n.blend && BLEND_PDF[n.blend];
  if (!bm || ctx.o.flattenTransparency) return [];
  const key = `bm:${bm}`;
  let name = ctx.gstates.get(key);
  if (!name) {
    name = ctx.page.node.newExtGState('GS', ctx.doc.context.register(ctx.doc.context.obj({ Type: 'ExtGState', BM: PDFName.of(bm) })));
    ctx.gstates.set(key, name);
  }
  return [setGraphicsState(name)];
}
/** Whether this node must be drawn as an image to look right (effects, masks, conic / field paint, see-through gradients). */
function rasterNeeded(n: DesignNode): boolean {
  if (n.effects?.some((e) => e.on)) return true;
  if (n.type === 'group') return n.clip === 'mask';
  // Text along a curve, vertical text and linear / radial gradient text are drawn as vector outlines.
  if (n.type === 'text') return Boolean(n.fillPaint && !vectorGradient(n));
  if (n.type !== 'image') {
    const p = (n as ShapeNode | PathNode).fillPaint;
    if (p && (p.kind === 'conic' || p.kind === 'field' || p.stops.some((st) => st.opacity < 1))) return true;
    if ((n as ShapeNode | PathNode).strokePaint || ((n as ShapeNode | PathNode).strokeAlign ?? 'center') !== 'center') return true;
  }
  return false;
}

async function drawNode(ctx: Ctx, n: DesignNode, parentAlpha: number): Promise<void> {
  if (n.hidden) return;
  const alpha = Math.max(0, Math.min(1, n.opacity)) * parentAlpha;
  if (rasterNeeded(n)) {
    if (ctx.o.rasteriseNode && !ctx.o.flattenTransparency) { await drawRaster(ctx, n, parentAlpha); ctx.o.onAppearance?.(n, 'image'); return; }
    ctx.o.onAppearance?.(n, 'simplified');
  } else if (ctx.o.flattenTransparency && needsRaster(n)) ctx.o.onAppearance?.(n, 'simplified');
  if (n.type === 'group') {
    if (n.clip === 'clip' && n.children.length > 1) {
      const shape = n.children[n.children.length - 1], rest = n.children.slice(0, -1);
      const clipOps: Op[] = [];
      for (const o of nodeOutlines(shape)) if (o.points.length > 1) clipOps.push(...pathOps(ctx, o.points, true));
      ctx.page.pushOperators(pushGraphicsState(), ...clipOps, clip(), endPath());
      for (const c of rest) await drawNode(ctx, c, alpha);
      ctx.page.pushOperators(popGraphicsState());
      return;
    }
    for (const c of n.children) await drawNode(ctx, c, alpha);
    return;
  }
  if (ctx.o.flattenTransparency && alpha < 0.999) ctx.o.onFlatten?.(n);
  ctx.alpha = alpha;
  const ops: Op[] = [pushGraphicsState(), ...opacityState(ctx, alpha), ...blendState(ctx, n), ...rotation(ctx, n)];
  switch (n.type) {
    case 'rect': case 'ellipse': case 'polygon': case 'star':
      ops.push(...pathOps(ctx, shapePoints(n), true), ...paintNode(ctx, n, n.fill, true));
      break;
    case 'line': {
      const cy = n.y + n.h / 2;
      ops.push(...pathOps(ctx, [{ x: n.x, y: cy }, { x: n.x + n.w, y: cy }], false), ...paintNode(ctx, n, null, false));
      break;
    }
    case 'path': {
      if (n.points.length < 2) break;
      const subs = [{ points: absolutePoints(n), closed: n.closed }, ...(n.subpaths ?? []).map((sp) => ({ points: absolutePoints({ ...n, points: sp.points }), closed: sp.closed }))];
      for (const sp of subs) if (sp.points.length > 1) ops.push(...pathOps(ctx, sp.points, sp.closed));
      const anyClosed = subs.some((sp) => sp.closed);
      ops.push(...paintNode(ctx, n, anyClosed ? n.fill : null, anyClosed, n.fillRule === 'evenodd'));
      break;
    }
    case 'image':
      ops.push(...(await imageOps(ctx, n)));
      break;
    case 'text':
      ops.push(...(await textOps(ctx, n)));
      break;
  }
  ops.push(popGraphicsState());
  ctx.page.pushOperators(...ops);
}

/** Fill (flat colour or vector gradient) and stroke with the node's caps, joins and dashes. */
function paintNode(ctx: Ctx, n: ShapeNode | PathNode, fillHex: string | null, closed: boolean, evenOdd = false): Op[] {
  const grad = closed && n.fillPaint && (n.fillPaint.kind === 'linear' || n.fillPaint.kind === 'radial') ? n.fillPaint as Gradient : null;
  const strokeOps: Op[] = [];
  const s = n.stroke && n.strokeWidth > 0;
  if (s) {
    const cap = n.strokeCap ?? 'round', join = n.strokeJoin ?? 'round';
    strokeOps.push(...strokeColour(ctx, n.stroke!), setLineWidth(n.strokeWidth),
      setLineJoin(join === 'miter' ? LineJoinStyle.Miter : join === 'bevel' ? LineJoinStyle.Bevel : LineJoinStyle.Round),
      setLineCap(cap === 'butt' ? LineCapStyle.Butt : cap === 'square' ? LineCapStyle.Projecting : LineCapStyle.Round),
      ...(n.dash?.length ? [setDashPattern(n.dash, 0)] : []));
  }
  if (grad && !ctx.o.flattenTransparency) {
    // The outline is already built: clip to it, paint the gradient, then rebuild it for the stroke.
    const outline = pathOpsFor(ctx, n);
    const sh = shading(ctx, grad, nodeBounds({ ...n, rotation: 0 } as DesignNode));
    const ops: Op[] = [PDFOperator.of(evenOdd ? PDFOperatorNames.ClipEvenOdd : PDFOperatorNames.ClipNonZero), endPath(), pushGraphicsState(), PDFOperator.of(PDFOperatorNames.ShadingFill, [sh]), popGraphicsState()];
    if (s) ops.push(...outline, ...strokeOps, stroke());
    return ops;
  }
  const f = closed && (fillHex ?? (grad ? grad.stops[0].colour : null));
  if (!f && !s) return [endPath()];
  const ops: Op[] = [];
  if (f) ops.push(...fillColour(ctx, f));
  ops.push(...strokeOps);
  if (f && s) ops.push(evenOdd ? PDFOperator.of(PDFOperatorNames.FillEvenOddAndStroke) : fillAndStroke());
  else if (f) ops.push(evenOdd ? PDFOperator.of(PDFOperatorNames.FillEvenOdd) : fill());
  else ops.push(stroke());
  return ops;
}
function pathOpsFor(ctx: Ctx, n: ShapeNode | PathNode): Op[] {
  if (n.type !== 'path') return pathOps(ctx, shapePoints(n), true);
  const ops: Op[] = [];
  for (const sp of [{ points: n.points, closed: n.closed }, ...(n.subpaths ?? [])]) {
    const pts = absolutePoints({ ...n, points: sp.points });
    if (pts.length > 1) ops.push(...pathOps(ctx, pts, sp.closed));
  }
  return ops;
}
/** A PDF axial or radial shading for a gradient over a box (stitched exponential functions for each stop pair). */
function shading(ctx: Ctx, g: Gradient, box: { x: number; y: number; w: number; h: number }): PDFName {
  const c = ctx.doc.context;
  const cmyk = ctx.o.colour === 'cmyk';
  const comp = (hex: string) => (cmyk ? cmykOf(ctx, hex).map((v) => v / 100) : hexToRgb(hex).map((v) => v / 255));
  const stops = g.stops.length >= 2 ? g.stops : [g.stops[0], g.stops[0]];
  const pieces = stops.slice(1).map((b, i) => c.obj({ FunctionType: 2, Domain: [0, 1], C0: comp(stops[i].colour), C1: comp(b.colour), N: 1 }));
  const fn = pieces.length === 1 ? pieces[0] : c.obj({
    FunctionType: 3, Domain: [0, 1], Functions: pieces.map((p) => c.register(p)),
    Bounds: stops.slice(1, -1).map((st) => st.offset), Encode: pieces.flatMap(() => [0, 1]),
  });
  const first = stops[0].offset, last = stops[stops.length - 1].offset;
  const map = (u: number, v: number) => ctx.P(box.x + u * box.w, box.y + v * box.h);
  let dict;
  if (g.kind === 'linear') {
    const r = (g.angle * Math.PI) / 180, dx = Math.cos(r) / 2 / g.scale, dy = Math.sin(r) / 2 / g.scale;
    const a = map(0.5 - dx + 2 * dx * first, 0.5 - dy + 2 * dy * first), b = map(0.5 - dx + 2 * dx * last, 0.5 - dy + 2 * dy * last);
    dict = c.obj({ ShadingType: 2, ColorSpace: cmyk ? 'DeviceCMYK' : 'DeviceRGB', Coords: [...a, ...b], Function: c.register(fn), Domain: [0, 1], Extend: [true, true] });
  } else {
    const [cx, cy] = map(g.cx, g.cy);
    const rr = 0.71 * g.scale * Math.max(box.w, box.h);
    dict = c.obj({ ShadingType: 3, ColorSpace: cmyk ? 'DeviceCMYK' : 'DeviceRGB', Coords: [cx, cy, rr * first, cx, cy, rr * last], Function: c.register(fn), Domain: [0, 1], Extend: [true, true] });
  }
  const res = ctx.page.node.normalizedEntries();
  let shDict = res.Resources.lookup(PDFName.of('Shading'));
  if (!shDict) { shDict = c.obj({}); res.Resources.set(PDFName.of('Shading'), shDict); }
  const name = PDFName.of(`Sh${(ctx.shadings = (ctx.shadings ?? 0) + 1)}`);
  (shDict as PDFDict).set(name, c.register(dict));
  return name;
}
/** A node with looks PDF vectors can't hold, placed as a 300 ppi image. */
async function drawRaster(ctx: Ctx, n: DesignNode, parentAlpha: number): Promise<void> {
  const { png, box } = await ctx.o.rasteriseNode!(n);
  const img = await ctx.doc.embedPng(png);
  const name = ctx.page.node.newXObject('Im', img.ref);
  const [px, py] = ctx.P(box.x, box.y + box.h);
  ctx.page.pushOperators(pushGraphicsState(), ...opacityState(ctx, parentAlpha), ...blendState(ctx, n), concatTransformationMatrix(box.w, 0, 0, box.h, px, py), drawObject(name), popGraphicsState());
}

async function imageOps(ctx: Ctx, n: ImageNode): Promise<Op[]> {
  const key = `${n.src.length}:${n.src.slice(-64)}:${ctx.o.colour}`;
  let img = ctx.images.get(key);
  if (!img) {
    const png = async () => (ctx.o.rasterise ? ctx.o.rasterise(n) : dataUrlBytes(n.src));
    if (ctx.o.embedImage) img = await ctx.o.embedImage(ctx.doc, n, png);
    else if (/^data:image\/jpeg/i.test(n.src)) img = await ctx.doc.embedJpg(dataUrlBytes(n.src));
    else if (/^data:image\/png/i.test(n.src)) img = await ctx.doc.embedPng(dataUrlBytes(n.src));
    else img = await ctx.doc.embedPng(await png());
    ctx.images.set(key, img);
  }
  const ref = 'ref' in img ? img.ref : img;
  const name = ctx.page.node.newXObject('Im', ref);
  // Work out the drawn rectangle for contain / cover / fill.
  const ar = n.naturalWidth / Math.max(1, n.naturalHeight);
  let w = n.w, h = n.h;
  if (n.fit !== 'fill') {
    const boxAr = n.w / Math.max(0.01, n.h);
    const wider = ar > boxAr;
    if ((n.fit === 'contain') === wider) { w = n.w; h = n.w / ar; } else { h = n.h; w = n.h * ar; }
  }
  const x = n.x + (n.w - w) / 2, y = n.y + (n.h - h) / 2;
  const ops: Op[] = [];
  if (n.fit === 'cover') { const [bx, by] = ctx.P(n.x, n.y + n.h); ops.push(rectangle(bx, by, n.w, n.h), clip(), endPath()); }
  const [px, py] = ctx.P(x, y + h);
  ops.push(concatTransformationMatrix(w, 0, 0, h, px, py), drawObject(name));
  return ops;
}
export function dataUrlBytes(url: string): Uint8Array {
  const comma = url.indexOf(',');
  const meta = url.slice(0, comma), body = url.slice(comma + 1);
  if (/;base64$/i.test(meta)) { const s = atob(body); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
  return new TextEncoder().encode(decodeURIComponent(body));
}

async function stackFor(ctx: Ctx, t: TextNode): Promise<FontStack> {
  const key = `${t.fontFamily}|${t.fontWeight >= 600 ? 700 : 400}|${t.italic}`;
  let s = ctx.stacks.get(key);
  if (!s) {
    s = await loadFontStack(t.fontFamily, t.fontWeight, t.italic);
    if (s.substitute) ctx.o.onSubstitute?.(t.fontFamily, s.substitute);
    ctx.stacks.set(key, s);
  }
  return s;
}
/** A text gradient PDF can draw as a vector shading: linear or radial with every stop opaque. */
function vectorGradient(t: TextNode): Gradient | null {
  const p = t.fillPaint;
  return p && (p.kind === 'linear' || p.kind === 'radial') && p.stops.length > 0 && p.stops.every((st) => st.opacity >= 1) ? (p as Gradient) : null;
}
/** Fills glyph outlines with a flat colour, or clips to them and paints the gradient over the text box. */
function outlineFill(ctx: Ctx, d: string, grad: Gradient | null, colour: string, box: { x: number; y: number; w: number; h: number }): Op[] {
  if (!d) return [];
  if (grad && !ctx.o.flattenTransparency) {
    return [...svgPathOps(ctx, d), PDFOperator.of(PDFOperatorNames.ClipNonZero), endPath(),
      pushGraphicsState(), PDFOperator.of(PDFOperatorNames.ShadingFill, [shading(ctx, grad, box)]), popGraphicsState()];
  }
  return [...svgPathOps(ctx, d), ...fillColour(ctx, grad ? grad.stops[0].colour : colour), fill()];
}

async function textOps(ctx: Ctx, t: TextNode): Promise<Op[]> {
  // Curved, vertical and gradient text: vector glyph outlines (the gradient spans the whole box, as on screen).
  const grad = vectorGradient(t);
  if (t.textPath || t.vertical || grad) {
    const box = nodeBounds({ ...t, rotation: 0 });
    if (t.textPath || t.vertical) return outlineFill(ctx, outlineTextNode(t, await stackFor(ctx, t), ctx.measure), grad, t.colour, box);
    const ops: Op[] = [];
    for (const piece of hasRuns(t) ? richPieces(t, ctx.measure) : [t]) {
      // pushGraphicsState keeps each piece's clip to itself.
      ops.push(pushGraphicsState(), ...outlineFill(ctx, outlineText(piece, await stackFor(ctx, piece), ctx.measure), piece.fillPaint ? grad : null, piece.colour, box), popGraphicsState());
    }
    return ops;
  }
  // Mixed styles: each styled part is placed as its own plain piece with its own font.
  if (hasRuns(t)) {
    const ops: Op[] = [];
    for (const piece of richPieces(t, ctx.measure)) ops.push(...(await textOps(ctx, piece)));
    return ops;
  }
  const stack = await stackFor(ctx, t);
  // A font whose licence forbids embedding is drawn as outlines instead.
  if (ctx.o.text === 'outline' || stack.fonts.some((f) => fontLicence(f) === 'restricted')) {
    const d = outlineText(t, stack, ctx.measure);
    return d ? [...svgPathOps(ctx, d), ...fillColour(ctx, t.colour), fill()] : [];
  }
  const ops: Op[] = [...fillColour(ctx, t.colour)];
  for (const run of placeText(t, stack, ctx.measure)) {
    const bytes = stack.bytes[run.font];
    let font = ctx.fonts.get(bytes);
    if (!font) { font = await ctx.doc.embedFont(bytes, { subset: true }); ctx.fonts.set(bytes, font); }
    const fontName = ctx.page.node.newFontDictionary(font.name, font.ref);
    // Justified lines: place each word so the spacing matches the layout.
    const pieces = run.wordSpacing ? splitWords(run.text) : [run.text];
    let x = run.x;
    const f = stack.fonts[run.font];
    for (const piece of pieces) {
      if (piece.trim()) {
        const [px, py] = ctx.P(x, run.y);
        ops.push(beginText(), setFontAndSize(fontName, run.size), setCharacterSpacing(run.letterSpacing), setTextMatrix(1, 0, 0, 1, px, py), showText(font.encodeText(piece)), endText());
      }
      const n = [...piece].length;
      x += (f.layout(piece).advanceWidth / f.unitsPerEm) * run.size + n * run.letterSpacing + (piece.match(/ /g) ?? []).length * run.wordSpacing;
    }
    if (t.underline) {
      const thick = Math.max(0.5, run.size * 0.06);
      const [ux, uy] = ctx.P(run.x, run.y + run.size * 0.12 + thick);
      ops.push(rectangle(ux, uy, x - run.x - run.letterSpacing, thick), fill());
    }
  }
  return ops;
}
const splitWords = (s: string) => s.split(/( )/).filter(Boolean);

/** Our own SVG path output (absolute M L Q C H V Z) as PDF path operators. */
export function svgPathOps(ctx: Pick<Ctx, 'P'>, d: string): Op[] {
  const ops: Op[] = [];
  const re = /([MLQCHVZ])([^MLQCHVZ]*)/gi;
  let cx = 0, cy = 0, sx = 0, sy = 0;
  for (const m of d.matchAll(re)) {
    const a = m[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
    switch (m[1].toUpperCase()) {
      case 'M': cx = sx = a[0]; cy = sy = a[1]; ops.push(moveTo(...ctx.P(cx, cy))); break;
      case 'L': cx = a[0]; cy = a[1]; ops.push(lineTo(...ctx.P(cx, cy))); break;
      case 'H': cx = a[0]; ops.push(lineTo(...ctx.P(cx, cy))); break;
      case 'V': cy = a[0]; ops.push(lineTo(...ctx.P(cx, cy))); break;
      case 'C': ops.push(appendBezierCurve(...ctx.P(a[0], a[1]), ...ctx.P(a[2], a[3]), ...ctx.P(a[4], a[5]))); cx = a[4]; cy = a[5]; break;
      case 'Q': {
        // Quadratic → cubic.
        const c1x = cx + (2 / 3) * (a[0] - cx), c1y = cy + (2 / 3) * (a[1] - cy);
        const c2x = a[2] + (2 / 3) * (a[0] - a[2]), c2y = a[3] + (2 / 3) * (a[1] - a[3]);
        ops.push(appendBezierCurve(...ctx.P(c1x, c1y), ...ctx.P(c2x, c2y), ...ctx.P(a[2], a[3])));
        cx = a[2]; cy = a[3]; break;
      }
      case 'Z': ops.push(closePath()); cx = sx; cy = sy; break;
    }
  }
  return ops;
}
