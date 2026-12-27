/**
 * PowerPoint export. Slides become real, editable PowerPoint objects: text boxes keep their
 * fonts, sizes, colours, bold/italic/underline, alignment, line spacing and bullets; shapes,
 * lines and drawn paths become shapes; pictures stay pictures (cropped as on the slide); speaker
 * notes, hidden slides, backgrounds and the slide size carry over. Only an object PowerPoint
 * cannot draw the same way (effects, blend modes, colour fields, text on a curve) is placed as
 * a picture of itself, and every such change is listed in the report. The whole presentation is
 * never flattened to pictures.
 */
import { EFFECTS, liveAnimations } from './animation';
import type PptxGenJS from 'pptxgenjs';
import { type DesignNode, type ImageNode, type PathNode, type ShapeNode, type TextNode, type PathPoint } from '../design/model';
import { polygonPoints } from '../design/model';
import { segments } from '../design/richText';
import { needsRaster } from '../design/style';
import { metaOf, type Presentation, type SlideMeta } from './model';
import { formatCode, isDataBlock, isLight, parseNumber, sliceColours, tint, type ChartData, type TableData } from '../design/dataBlock';
import { fileName } from './exportPresentation';

type Slide = PptxGenJS.Slide;
type TextProps = PptxGenJS.TextProps;
export interface PptxOptions {
  /** Draws one object as a PNG (with its effects) and says where it goes; the browser uses the canvas. */
  rasterise?: (n: DesignNode) => Promise<{ png: Uint8Array; box: { x: number; y: number; w: number; h: number } } | null>;
  /** Turns an SVG picture into a PNG data URL (PowerPoint's older readers need a PNG). */
  svgToPng?: (n: ImageNode) => Promise<string | null>;
}

const IN = 72;
const inch = (pt: number) => Math.round((pt / IN) * 1e6) / 1e6;
const hexOf = (c: string | null | undefined) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c.slice(1).toUpperCase() : c && /^#[0-9a-f]{3}$/i.test(c) ? c.slice(1).split('').map((x) => x + x).join('').toUpperCase() : null);
const hex = hexOf;
const transparency = (opacity: number) => Math.round(Math.max(0, Math.min(100, (1 - opacity) * 100)));
const b64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
/** PptxGenJS wants "image/png;base64,…" without the "data:" prefix. */
const pptxData = (url: string) => url.replace(/^data:/, '');
const STANDARD_FONTS = new Set(['arial', 'calibri', 'cambria', 'georgia', 'times new roman', 'verdana', 'tahoma', 'trebuchet ms', 'courier new', 'helvetica', 'segoe ui', 'garamond', 'aptos']);

/** Why an object can't be an editable PowerPoint object, or null when it can. */
export function flattenReason(n: DesignNode): string | null {
  if (n.effects?.some((e) => e.on)) return 'effects (shadow, glow, bevel and so on)';
  if (n.blend && n.blend !== 'normal') return `the ${n.blend} blend mode`;
  if (n.type === 'text') {
    if (n.textPath) return 'text along a curve';
    if (n.vertical) return 'vertical text';
    if (n.fillPaint) return 'gradient text';
  }
  if ((n.type !== 'text' && n.type !== 'image' && n.type !== 'group') && (n.fillPaint || n.strokePaint)) return 'a gradient or colour field';
  if (n.type === 'group' && n.clip) return n.clip === 'mask' ? 'a mask' : 'a clipping shape';
  if (n.type === 'group' && n.rotation) return 'a rotated group';
  if (n.type !== 'text' && n.type !== 'image' && n.type !== 'group' && needsRaster(n)) return 'a fill PowerPoint can’t draw';
  return null;
}

/** Text as PowerPoint paragraphs: one per line, with the rich-text runs, bullets and nesting. */
export function textRuns(t: TextNode): TextProps[] {
  const out: TextProps[] = [];
  const segs = segments(t);
  const text = t.transform === 'uppercase' ? t.text.toUpperCase() : t.text;
  const lines = text.split('\n');
  let at = 0;
  lines.forEach((raw, li) => {
    const depth = t.list ? Math.min(4, /^\t*/.exec(raw)![0].length) : 0;
    const start = at + depth, end = at + raw.length;
    const para: TextProps[] = [];
    for (const s of segs) {
      const a = Math.max(s.a, start), b = Math.min(s.b, end);
      if (b <= a) continue;
      para.push({
        text: text.slice(a, b),
        options: {
          lang: 'en-GB', fontFace: s.style.family, fontSize: Math.round(s.style.size * 10) / 10, bold: s.style.weight >= 600, italic: s.style.italic,
          ...(s.style.underline ? { underline: { style: 'sng' as const } } : {}),
          color: hex(s.style.colour) ?? '000000', ...(t.letterSpacing ? { charSpacing: t.letterSpacing } : {}),
        },
      });
    }
    if (!para.length) para.push({ text: '', options: { fontFace: t.fontFamily, fontSize: t.fontSize, color: hex(t.colour) ?? '000000' } });
    const first = para[0].options!;
    first.align = t.align;
    // An exact spacing in points. PowerPoint and Impress read a multiple as a multiple of the
    // font's own line height (about 1.2 × its size), so 1.35 would come out about 20% looser.
    const biggest = Math.max(...para.map((r) => r.options?.fontSize ?? t.fontSize));
    first.lineSpacing = Math.round(Math.max(0.5, Math.min(5, t.lineHeight)) * biggest * 10) / 10;
    if (t.list) {
      first.bullet = t.list === 'number'
        ? { type: 'number', numberType: depth % 3 === 1 ? 'alphaLcPeriod' : depth % 3 === 2 ? 'romanLcPeriod' : 'arabicPeriod', indent: Math.round(t.fontSize * 1.3) }
        : { characterCode: depth % 3 === 1 ? '2013' : depth % 3 === 2 ? '25AA' : '2022', indent: Math.round(t.fontSize * 1.3) };
      if (depth) first.indentLevel = depth;
    }
    if (li < lines.length - 1) para[para.length - 1].options!.breakLine = true;
    out.push(...para);
    at = end + 1;
  });
  return out;
}

/** A path's outline as PowerPoint custom-geometry points, in inches from the shape's corner. */
export function geometry(n: PathNode | ShapeNode): Array<Record<string, unknown>> {
  const P = (p: { x: number; y: number }) => ({ x: inch(p.x * n.w), y: inch(p.y * n.h) });
  const outline = (pts: PathPoint[], closed: boolean) => {
    const g: Array<Record<string, unknown>> = [];
    if (!pts.length) return g;
    g.push({ ...P(pts[0]), moveTo: true });
    const seg = (a: PathPoint, b: PathPoint) => (a.out || b.in
      ? { ...P(b), curve: { type: 'cubic', x1: P(a.out ?? a).x, y1: P(a.out ?? a).y, x2: P(b.in ?? b).x, y2: P(b.in ?? b).y } }
      : P(b));
    for (let i = 1; i < pts.length; i++) g.push(seg(pts[i - 1], pts[i]));
    if (closed && pts.length > 2) { g.push(seg(pts[pts.length - 1], pts[0])); g.push({ close: true }); }
    return g;
  };
  if (n.type === 'path') return [outline(n.points, n.closed), ...(n.subpaths ?? []).map((s) => outline(s.points, s.closed))].flat();
  const pts = polygonPoints(n.sides ?? (n.type === 'star' ? 5 : 6), n.type === 'star' ? n.innerRatio ?? 0.45 : undefined);
  return outline(pts, true);
}

export interface PptxResult { name: string; blob: Blob; report: string[] }

/** Builds the .pptx file. `report` lists every object that could not stay editable, and why. */
export async function presentationPptx(p: Presentation, o: PptxOptions = {}): Promise<PptxResult> {
  const { default: Pptx } = await import('pptxgenjs');
  const opts: PptxOptions = { ...o };
  if (!opts.rasterise && typeof document !== 'undefined') {
    const { rasteriseNode } = await import('../design/designExport');
    const { canvasMeasure } = await import('../design/render');
    const measure = canvasMeasure();
    opts.rasterise = (n) => rasteriseNode(n, measure, 220);
  }
  if (!opts.svgToPng && typeof document !== 'undefined') {
    const { rasteriseImageNode } = await import('../design/designExport');
    opts.svgToPng = async (n) => `data:image/png;base64,${b64(await rasteriseImageNode(n, 220))}`;
  }
  const pptx = new Pptx();
  pptx.defineLayout({ name: 'KAIPRESENT', width: p.size.w / IN, height: p.size.h / IN });
  pptx.layout = 'KAIPRESENT';
  pptx.title = p.name; pptx.company = ''; pptx.author = p.author || ''; pptx.subject = p.description || '';
  const report: string[] = [];
  const fonts = new Set<string>();

  /** Tables and charts go in as PowerPoint's own tables and charts, so their data stays editable. */
  const addDataBlock = (slide: Slide, d: TableData | ChartData, b: { x: number; y: number; w: number; h: number }) => {
    const pos = { x: inch(b.x), y: inch(b.y), w: inch(b.w), h: inch(b.h) };
    const hex = (c: string) => hexOf(c) ?? 'FFFFFF';
    fonts.add(d.fontFamily);
    if (d.kind === 'table') {
      const rh = b.h / Math.max(1, d.rows.length);
      const band = (ri: number) => (d.header && ri === 0 ? d.accent : d.banded ? ((ri - (d.header ? 1 : 0)) % 2 === 0 ? tint(d.accent, 0.86) : tint(d.accent, 0.94)) : '#FFFFFF');
      const fs = Math.max(4, Math.min(d.fontSize, rh * 0.62));
      const rows = d.rows.map((r, ri) => r.map((cell, ci) => {
        const head = d.header && ri === 0;
        return { text: cell, options: {
          fill: { color: hex(band(ri)) }, color: head ? (isLight(d.accent) ? '111111' : 'FFFFFF') : hex(d.colour), bold: head, fontFace: d.fontFamily, fontSize: fs,
          align: d.align?.[ci] ?? (!head && parseNumber(cell) !== null ? 'right' : 'left'), valign: 'middle' as const,
          border: [0, 1, 2, 3].map(() => ({ type: 'solid' as const, pt: 0.75, color: hex(head ? d.accent : tint(d.accent, 0.6)) })) as [PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps],
          // Cell margins are in inches here (PptxGenJS reads values under 1 as inches).
          margin: [0.02, 0.06, 0.02, 0.06] as [number, number, number, number],
        } };
      }));
      slide.addTable(rows, { ...pos, colW: d.cols.map((c) => inch(c * b.w)), rowH: d.rows.map(() => inch(rh)), autoPage: false });
      return;
    }
    const pie = d.chart === 'pie' || d.chart === 'doughnut';
    const series = (pie ? d.series.slice(0, 1) : d.series).map((s) => ({ name: s.name, labels: d.categories, values: s.values }));
    const type = d.chart === 'column' || d.chart === 'bar' ? 'bar' : d.chart;
    const code = formatCode(d.format);
    // The same text sizes and colour as KaiPresent draws the chart with (1 slide pixel = 1 point).
    const fs = Math.max(7, Math.min(16, Math.min(b.w, b.h) / 22));
    const pt = (k: number) => Math.round(fs * k * 10) / 10;
    const ink = hex(d.colour);
    slide.addChart(type as PptxGenJS.CHART_NAME, series, {
      ...pos, ...(type === 'bar' ? { barDir: d.chart === 'bar' ? 'bar' : 'col', barGrouping: 'clustered' } : {}),
      chartColors: (pie ? sliceColours(d) : d.series.map((s) => s.colour)).map(hex),
      showLegend: d.legend, legendPos: 'b', legendFontFace: d.fontFamily, legendFontSize: pt(0.9), legendColor: ink,
      ...(d.title.trim() ? { showTitle: true, title: d.title, titleFontFace: d.fontFamily, titleFontSize: pt(1.25), titleBold: true, titleColor: ink } : { showTitle: false }),
      showValue: d.dataLabels && !(pie && d.format === 'percent'), showPercent: d.dataLabels && pie && d.format === 'percent', dataLabelFormatCode: pie && d.format === 'percent' ? '0%' : code, dataLabelFontSize: pt(0.8), dataLabelColor: pie ? 'FFFFFF' : ink,
      ...(pie ? { holeSize: d.chart === 'doughnut' ? 55 : undefined } : {
        valAxisLabelFormatCode: code, valAxisLabelFontSize: pt(0.85), catAxisLabelFontSize: pt(0.9), valAxisLabelColor: ink, catAxisLabelColor: ink, catAxisLabelFontFace: d.fontFamily, valAxisLabelFontFace: d.fontFamily,
        valGridLine: d.gridlines ? { color: 'D9DEE4', size: 0.5 } : { style: 'none' }, catGridLine: { style: 'none' },
      }),
    });
  };
  const place = async (slide: Slide, n: DesignNode, label: string) => {
    if (n.hidden) return;
    const why = flattenReason(n);
    if (why) {
      const r = opts.rasterise ? await opts.rasterise(n).catch(() => null) : null;
      if (r) {
        slide.addImage({ data: `image/png;base64,${b64(r.png)}`, x: inch(r.box.x), y: inch(r.box.y), w: inch(r.box.w), h: inch(r.box.h), altText: n.type === 'image' ? n.alt ?? '' : n.name });
        report.push(`${label}: “${n.name}” is a picture in PowerPoint because it uses ${why}.`);
      } else report.push(`${label}: “${n.name}” uses ${why} and could not be drawn, so it was left out.`);
      return;
    }
    const pos = { x: inch(n.x), y: inch(n.y), w: inch(Math.max(n.w, 0.01)), h: inch(Math.max(n.h, 0.01)), ...(n.rotation ? { rotate: n.rotation } : {}) };
    if (isDataBlock(n) && n.data.kind !== 'diagram' && !n.rotation) { addDataBlock(slide, n.data, n); return; }
    if (n.type === 'group') { for (const c of n.children) await place(slide, c, label); return; }
    if (n.type === 'text') {
      fonts.add(n.fontFamily);
      for (const r of n.runs ?? []) if (r.family) fonts.add(r.family);
      slide.addText(textRuns(n), {
        ...pos, margin: 0, valign: 'top', wrap: true, fit: n.autoFit ? 'shrink' : 'none',
        ...(n.opacity < 1 ? { transparency: transparency(n.opacity) } : {}),
      });
      return;
    }
    if (n.type === 'image') {
      let src = n.src;
      if (/^data:image\/svg/i.test(src)) {
        const png = opts.svgToPng ? await opts.svgToPng(n).catch(() => null) : null;
        if (!png) { report.push(`${label}: the SVG picture “${n.name}” could not be converted, so it was left out.`); return; }
        src = png;
      }
      if (!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(src)) { report.push(`${label}: the picture “${n.name}” is in a format PowerPoint can’t hold, so it was left out.`); return; }
      if (/^data:image\/webp/i.test(src)) report.push(`${label}: “${n.name}” is a WebP picture; older PowerPoint versions may not show it.`);
      const base = { data: pptxData(src), altText: n.alt ?? '', ...(n.opacity < 1 ? { transparency: transparency(n.opacity) } : {}) };
      const nw = n.naturalWidth || n.w, nh = n.naturalHeight || n.h;
      if (n.fit === 'cover') {
        slide.addImage({ ...base, ...pos, sizing: { type: 'cover', w: pos.w, h: pos.h } });
      } else if (n.fit === 'contain') {
        const k = Math.min(n.w / nw, n.h / nh), w = nw * k, h = nh * k;
        slide.addImage({ ...base, x: inch(n.x + (n.w - w) / 2), y: inch(n.y + (n.h - h) / 2), w: inch(w), h: inch(h), ...(n.rotation ? { rotate: n.rotation } : {}) });
      } else slide.addImage({ ...base, ...pos });
      return;
    }
    const fill = hex(n.fill);
    const line = n.stroke && n.strokeWidth > 0 && hex(n.stroke)
      ? { color: hex(n.stroke)!, width: Math.max(0.25, n.strokeWidth), ...(n.dash?.length ? { dashType: 'dash' as const } : {}), ...(n.opacity < 1 ? { transparency: transparency(n.opacity) } : {}) }
      : undefined;
    const paint = { fill: fill && n.type !== 'line' ? { color: fill, ...(n.opacity < 1 ? { transparency: transparency(n.opacity) } : {}) } : { type: 'none' as const }, ...(line ? { line } : { line: { type: 'none' as const } }) } as PptxGenJS.ShapeProps;
    if (n.type === 'rect') {
      const r = n.radius ?? 0;
      slide.addShape(r > 0 ? pptx.ShapeType.roundRect : pptx.ShapeType.rect, { ...pos, ...paint, ...(r > 0 ? { rectRadius: Math.min(0.5, r / Math.max(1, Math.min(n.w, n.h))) } : {}) });
    } else if (n.type === 'ellipse') slide.addShape(pptx.ShapeType.ellipse, { ...pos, ...paint });
    else if (n.type === 'line') {
      // A line runs across the middle of its box.
      slide.addShape(pptx.ShapeType.line, { x: pos.x, y: inch(n.y + n.h / 2), w: pos.w, h: 0, ...(n.rotation ? { rotate: n.rotation } : {}), line: line ?? { color: '1F2937', width: 1 } });
    } else {
      const points = geometry(n) as PptxGenJS.ShapeProps['points'];
      slide.addShape('custGeom' as PptxGenJS.SHAPE_NAME, { ...pos, ...paint, points });
    }
  };

  for (const [i, a] of p.deck.artboards.entries()) {
    const meta = metaOf(p, a.id);
    const slide = pptx.addSlide();
    const bg = hex(a.background);
    if (bg) slide.background = { color: bg };
    if (meta.hidden) slide.hidden = true;
    for (const n of a.children) await place(slide, n, `Slide ${i + 1}`);
    if (meta.notes.trim()) slide.addNotes(meta.notes);
    const anims = liveAnimations(meta.animations, a);
    if (anims.length) report.push(`Slide ${i + 1}: its ${anims.length} animation${anims.length === 1 ? '' : 's'} (${[...new Set(anims.map((x) => EFFECTS[x.effect].label.toLowerCase()))].join(', ')}) ${anims.length === 1 ? 'is' : 'are'} not included; the objects appear with the slide.`);
    if (meta.transition === 'rise') report.push(`Slide ${i + 1}: PowerPoint has no “rise” transition, so it fades in instead.`);
  }
  const nonStandard = [...fonts].filter((f) => !STANDARD_FONTS.has(f.trim().toLowerCase()));
  if (nonStandard.length) report.push(`Fonts used that may not be installed where the file is opened: ${nonStandard.join(', ')}. PowerPoint shows a similar font in their place.`);
  let out = await pptx.write({ outputType: 'uint8array', compression: true }) as Uint8Array;
  out = await withTransitions(out, p.deck.artboards.map((a) => metaOf(p, a.id)));
  await checkPptx(out, p.deck.artboards.length);
  return { name: fileName(p, 'pptx'), blob: new Blob([out.slice().buffer], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), report };
}

/** PowerPoint's own transitions; KaiPresent's “rise” has no equivalent and is written as a fade (and reported). */
const TRANSITION_XML: Record<string, string> = { fade: '<p:fade/>', dissolve: '<p:dissolve/>', push: '<p:push dir="l"/>', cover: '<p:cover dir="l"/>', wipe: '<p:wipe dir="r"/>', zoom: '<p:zoom/>', rise: '<p:fade/>' };
/** Writes each slide's transition and automatic timing, which PptxGenJS has no option for. */
export async function withTransitions(bytes: Uint8Array, metas: SlideMeta[]): Promise<Uint8Array> {
  if (!metas.some((m) => m.transition !== 'none' || m.advanceAfter > 0)) return bytes;
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  for (const [i, m] of metas.entries()) {
    if (m.transition === 'none' && !(m.advanceAfter > 0)) continue;
    const f = zip.file(`ppt/slides/slide${i + 1}.xml`);
    if (!f) continue;
    const xml = await f.async('string');
    if (xml.includes('<p:transition')) continue;
    const adv = m.advanceAfter > 0 ? ` advTm="${Math.round(m.advanceAfter * 1000)}"` : '';
    const tag = `<p:transition spd="med"${adv}>${TRANSITION_XML[m.transition] ?? ''}</p:transition>`;
    const at = xml.indexOf('<p:timing') >= 0 ? xml.indexOf('<p:timing') : xml.lastIndexOf('</p:sld>');
    zip.file(f.name, xml.slice(0, at) + tag + xml.slice(at));
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/** Opens the finished file again: it must be a valid package with one slide part per slide. */
export async function checkPptx(bytes: Uint8Array, slides: number): Promise<void> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes).catch(() => null);
  if (!zip || !zip.file('[Content_Types].xml') || !zip.file('ppt/presentation.xml')) throw new Error('The PowerPoint file did not come out right, so it was not saved.');
  const parts = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).length;
  if (parts !== slides) throw new Error(`The PowerPoint file has ${parts} slides instead of ${slides}, so it was not saved.`);
  for (const f of Object.keys(zip.files).filter((x) => x.endsWith('.xml'))) {
    const xml = await zip.file(f)!.async('string');
    if (typeof DOMParser !== 'undefined' && new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('parsererror').length) {
      throw new Error(`Part of the PowerPoint file (${f}) is not valid, so it was not saved.`);
    }
  }
}
