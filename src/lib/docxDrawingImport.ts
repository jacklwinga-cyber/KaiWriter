/**
 * Word text boxes, shapes and charts on import, which mammoth drops (or flattens to
 * loose paragraphs). Each becomes a KaiWriter drawing that remembers what it shows,
 * so it can be edited with Format Shape or Edit Chart:
 *  1. before mammoth, each <w:drawing> holding a shape or chart is swapped for a marker
 *     carrying the drawing, its size and its text wrapping;
 *  2. in the editor state, markers become picture nodes with that drawing;
 *  3. the importer then draws each one (a placeholder until it is drawn).
 */
import { drawingAltText, normalizeDrawing, type ChartKind, type Drawing, type ShapeKind } from './drawings';

const W_MAIN = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MARK = '⁣';
const MARK_RE = /⁣KWD\|([^⁣]*)⁣/g;
const EMU_PER_PX = 9525;
const MAX_DRAWINGS = 200;
/** A transparent pixel, until the drawing is drawn (the editor redraws placeholders). */
export const DRAWING_PLACEHOLDER = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** Word's preset shapes KaiWriter has; any other becomes a rectangle. */
const PRESETS: Record<string, ShapeKind> = {
  rect: 'rect', roundRect: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', rtTriangle: 'rightTriangle', line: 'line',
  straightConnector1: 'line', diamond: 'diamond', parallelogram: 'parallelogram', trapezoid: 'trapezoid', pentagon: 'pentagon',
  hexagon: 'hexagon', octagon: 'octagon', plus: 'cross', heart: 'heart', lightningBolt: 'lightning', can: 'can',
  rightArrow: 'rightArrow', leftArrow: 'leftArrow', upArrow: 'upArrow', downArrow: 'downArrow', leftRightArrow: 'leftRightArrow',
  chevron: 'chevron', homePlate: 'homePlate', flowChartTerminator: 'flowTerminator', flowChartPredefinedProcess: 'flowPredefined',
  flowChartDocument: 'flowDocument', flowChartManualInput: 'flowManualInput', flowChartOffpageConnector: 'flowOffPage',
  flowChartMerge: 'flowMerge', flowChartProcess: 'rect', flowChartAlternateProcess: 'roundRect', flowChartDecision: 'diamond',
  star4: 'star4', star5: 'star5', star6: 'star6', star8: 'star8', wedgeRectCallout: 'calloutRect',
  wedgeRoundRectCallout: 'calloutRound', wedgeEllipseCallout: 'calloutOval',
};

const kids = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).filter((c) => c.localName === local) : []);
const kid = (el: Element | null | undefined, local: string) => kids(el, local)[0] ?? null;
const deep = (el: Element | null | undefined, local: string) => (el ? Array.from(el.getElementsByTagNameNS('*', local)) : []);
const hex = (v: string | null | undefined) => (v && /^[0-9A-Fa-f]{6}$/.test(v) ? `#${v.toUpperCase()}` : null);

/** A solid colour, none, or undefined when the shape doesn't say (Word's theme default applies). */
function paint(el: Element | null): string | null | undefined {
  if (!el) return undefined;
  if (kid(el, 'noFill')) return null;
  const solid = kid(el, 'solidFill');
  if (!solid) return undefined;
  return hex(kid(solid, 'srgbClr')?.getAttribute('val')) ?? undefined;
}

/** The text of a text box: one line per paragraph. */
function boxText(txbx: Element): string {
  return kids(deep(txbx, 'txbxContent')[0], 'p')
    .map((p) => {
      let line = '';
      for (const n of deep(p, '*')) {
        if (n.namespaceURI !== W_MAIN) continue;
        if (n.localName === 't') line += n.textContent ?? '';
        else if (n.localName === 'tab') line += '\t';
        else if (n.localName === 'br') line += '\n';
      }
      return line;
    })
    .join('\n')
    .replace(/\n+$/, '')
    .slice(0, 2000);
}

function shapeDrawing(wsp: Element): Drawing | null {
  const spPr = kid(wsp, 'spPr');
  const prst = kid(spPr, 'prstGeom')?.getAttribute('prst') ?? 'rect';
  const txbx = kid(wsp, 'txbx');
  const text = txbx ? boxText(txbx) : '';
  // A plain rectangle with text is Word's text box.
  const shape: ShapeKind = txbx && prst === 'rect' ? 'textbox' : PRESETS[prst] ?? 'rect';
  const style = kid(wsp, 'style');
  const ln = kid(spPr, 'ln');
  let fill = paint(spPr);
  let stroke = paint(ln);
  // Shapes styled by the theme (no colours of their own): Word draws them blue with a darker outline.
  if (fill === undefined) fill = shape === 'textbox' ? '#FFFFFF' : style ? '#4472C4' : '#FFFFFF';
  if (stroke === undefined) stroke = shape === 'textbox' ? '#000000' : style ? '#2F528F' : '#000000';
  const lnW = Number(ln?.getAttribute('w'));
  const strokeWidth = Number.isFinite(lnW) && lnW > 0 ? Math.max(0.5, Math.round((lnW / EMU_PER_PX) * 2) / 2) : 1;
  // The first run's look stands for the box's text.
  const rPr = txbx ? deep(txbx, 'rPr')[0] ?? null : null;
  const size = Number(kid(rPr, 'sz')?.getAttribute(`w:val`) ?? kid(rPr, 'sz')?.getAttributeNS(W_MAIN, 'val'));
  const color = hex(kid(rPr, 'color')?.getAttributeNS(W_MAIN, 'val') ?? kid(rPr, 'color')?.getAttribute('w:val'));
  const bold = !!kid(rPr, 'b') && kid(rPr, 'b')?.getAttributeNS(W_MAIN, 'val') !== '0' && kid(rPr, 'b')?.getAttribute('w:val') !== '0';
  const jc = txbx ? deep(txbx, 'jc')[0] : null;
  const jcVal = jc?.getAttributeNS(W_MAIN, 'val') ?? jc?.getAttribute('w:val');
  const align = jcVal === 'center' ? 'center' : jcVal === 'right' || jcVal === 'end' ? 'right' : shape === 'textbox' ? 'left' : 'center';
  return normalizeDrawing({
    kind: 'shape', shape, fill, stroke, strokeWidth, text,
    textColor: color ?? (shape !== 'textbox' && fill && fill !== '#FFFFFF' && style ? '#FFFFFF' : '#000000'),
    fontSize: Number.isFinite(size) && size > 0 ? Math.round((size / 2) * (4 / 3)) : 15,
    bold, align,
  });
}

const CHART_TYPES: Record<string, ChartKind> = {
  barChart: 'column', bar3DChart: 'column', lineChart: 'line', line3DChart: 'line', areaChart: 'line', area3DChart: 'line',
  scatterChart: 'line', radarChart: 'line', pieChart: 'pie', pie3DChart: 'pie', doughnutChart: 'pie', ofPieChart: 'pie',
};

/** A chart part (word/charts/chartN.xml) as a KaiWriter chart, from the numbers Word saved with it. */
export function chartDrawing(chartXml: string): Drawing | null {
  if (/<!DOCTYPE|<!ENTITY/i.test(chartXml)) return null;
  const doc = new DOMParser().parseFromString(chartXml, 'application/xml');
  const plot = deep(doc.documentElement, 'plotArea')[0];
  if (!plot) return null;
  const typeEl = Array.from(plot.children).find((c) => CHART_TYPES[c.localName]);
  if (!typeEl) return null;
  let chart = CHART_TYPES[typeEl.localName];
  if (chart === 'column' && kid(typeEl, 'barDir')?.getAttribute('val') === 'bar') chart = 'bar';
  const points = (el: Element | null) => {
    const cache = el ? deep(el, 'strCache')[0] ?? deep(el, 'numCache')[0] : null;
    const out: string[] = [];
    for (const pt of kids(cache, 'pt')) {
      const idx = Number(pt.getAttribute('idx'));
      if (Number.isInteger(idx) && idx >= 0 && idx < 24) out[idx] = kid(pt, 'v')?.textContent ?? '';
    }
    return Array.from(out, (v) => v ?? '');
  };
  const series = kids(typeEl, 'ser').slice(0, 6);
  if (!series.length) return null;
  let categories = points(kid(series[0], 'cat') ?? kid(series[0], 'xVal'));
  const rows = series.map((s, i) => ({
    name: points(kid(s, 'tx')).join(' ') || `Series ${i + 1}`,
    values: points(kid(s, 'val') ?? kid(s, 'yVal')).map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)),
  }));
  if (!categories.length) categories = rows[0].values.map((_, i) => String(i + 1));
  if (!categories.length || rows.every((r) => !r.values.length)) return null;
  const titleEl = kid(doc.documentElement.getElementsByTagNameNS('*', 'chart')[0] ?? null, 'title');
  const title = deep(titleEl, 't').map((t) => t.textContent ?? '').join('').trim();
  return normalizeDrawing({ kind: 'chart', chart, title, categories, series: chart === 'pie' ? rows.slice(0, 1) : rows });
}

interface Placed { drawing: Drawing; width: number; height: number; wrap: string; align: string; offsetX: number; offsetY: number }

function placement(frame: Element): Omit<Placed, 'drawing'> {
  const extent = kid(frame, 'extent');
  const width = Math.max(8, Math.round(Number(extent?.getAttribute('cx')) / EMU_PER_PX) || 200);
  const height = Math.max(8, Math.round(Number(extent?.getAttribute('cy')) / EMU_PER_PX) || 100);
  let wrap = 'inline';
  let align = 'left';
  let offsetX = 0;
  let offsetY = 0;
  if (frame.localName === 'anchor') {
    if (kid(frame, 'wrapSquare') || kid(frame, 'wrapTight') || kid(frame, 'wrapThrough')) wrap = 'square';
    else if (kid(frame, 'wrapTopAndBottom')) wrap = 'topBottom';
    else wrap = frame.getAttribute('behindDoc') === '1' ? 'behind' : 'front';
    const posH = kid(frame, 'positionH');
    const hAlign = kid(posH, 'align')?.textContent?.trim();
    if (hAlign === 'right' || hAlign === 'outside') align = 'right';
    else if (hAlign === 'center') align = 'center';
    offsetX = Math.round(Number(kid(posH, 'posOffset')?.textContent ?? 0) / EMU_PER_PX) || 0;
    offsetY = Math.round(Number(kid(kid(frame, 'positionV'), 'posOffset')?.textContent ?? 0) / EMU_PER_PX) || 0;
  }
  return { width: Math.min(width, 2000), height: Math.min(height, 3000), wrap, align, offsetX, offsetY };
}

/**
 * document.xml with each Word text box, shape and chart swapped for a marker; null when
 * there are none. `charts` maps relationship ids to chart part XML. Grouped shapes and
 * drawing canvases are left as they are.
 */
export function markWordDrawings(documentXml: string, charts: Map<string, string> = new Map()): string | null {
  if (!/<wps:wsp\b|drawingml\/2006\/chart"/.test(documentXml)) return null;
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  let done = 0;
  for (const local of ['inline', 'anchor']) {
    for (const frame of Array.from(doc.getElementsByTagNameNS(WP, local))) {
      if (done >= MAX_DRAWINGS || !frame.isConnected) continue;
      const data = deep(frame, 'graphicData')[0];
      if (!data || deep(frame, 'blip').length) continue;
      const children = Array.from(data.children);
      if (children.some((c) => c.localName === 'wgp' || c.localName === 'wpc')) continue;
      let drawing: Drawing | null = null;
      const wsp = children.find((c) => c.localName === 'wsp');
      const chartRef = children.find((c) => c.localName === 'chart');
      if (wsp) drawing = shapeDrawing(wsp);
      else if (chartRef) {
        const id = chartRef.getAttributeNS(R, 'id') ?? chartRef.getAttribute('r:id') ?? '';
        const xml = charts.get(id);
        drawing = xml ? chartDrawing(xml) : null;
      }
      if (!drawing) continue;
      const placed: Placed = { drawing, ...placement(frame) };
      // Replace the whole <mc:AlternateContent> (its fallback repeats the text box), else the <w:drawing>.
      const wDrawing = frame.parentElement;
      if (!wDrawing || wDrawing.localName !== 'drawing') continue;
      let target: Element = wDrawing;
      for (let a = wDrawing.parentElement; a && a.localName !== 'r'; a = a.parentElement) if (a.namespaceURI === MC && a.localName === 'AlternateContent') target = a;
      const t = doc.createElementNS(W_MAIN, 'w:t');
      t.setAttribute('xml:space', 'preserve');
      t.textContent = `${MARK}KWD|${encodeURIComponent(JSON.stringify(placed))}${MARK}`;
      target.replaceWith(t);
      done += 1;
    }
  }
  return done ? new XMLSerializer().serializeToString(doc) : null;
}

interface JsonNode { type: string; text?: string; children?: JsonNode[]; [key: string]: unknown }

function imageNode(p: Placed): JsonNode | null {
  const drawing = normalizeDrawing(p.drawing);
  if (!drawing) return null;
  const wrap = ['inline', 'square', 'topBottom', 'behind', 'front'].includes(p.wrap) ? p.wrap : 'inline';
  const align = wrap === 'square' && p.align === 'center' ? 'left' : ['left', 'center', 'right'].includes(p.align) ? p.align : 'left';
  const width = Math.max(8, Math.min(2000, Math.round(Number(p.width)) || 200));
  const height = Math.max(8, Math.min(3000, Math.round(Number(p.height)) || 100));
  return {
    type: 'image', version: 1, altText: drawingAltText(drawing), src: DRAWING_PLACEHOLDER, width, height, maxWidth: 2000,
    layout: { wrap, align, offsetX: Number(p.offsetX) || 0, offsetY: Number(p.offsetY) || 0 },
    // In front of or behind the text, a drawing is drawn where Word anchors it (the editor's position offset).
    ...(wrap === 'front' || wrap === 'behind' ? { offsetX: Math.round(Number(p.offsetX)) || 0, offsetY: Math.round(Number(p.offsetY)) || 0 } : {}),
    alignment: wrap === 'square' ? (align === 'right' ? 'right' : 'left') : wrap === 'topBottom' ? align : 'inline',
    drawing,
  };
}

/** Markers in the editor state become drawings (pictures that remember what they show). */
export function applyDrawingMarkers(stateJson: string): string {
  if (!stateJson.includes('KWD|')) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };
  const walk = (n: JsonNode) => {
    if (!n.children) return;
    const out: JsonNode[] = [];
    for (const c of n.children) {
      if (c.type === 'text' && typeof c.text === 'string' && c.text.includes('KWD|')) {
        let last = 0;
        for (const m of c.text.matchAll(MARK_RE)) {
          if (m.index! > last) out.push({ ...c, text: c.text.slice(last, m.index) });
          try { const img = imageNode(JSON.parse(decodeURIComponent(m[1])) as Placed); if (img) out.push(img); } catch { /* drop a damaged marker */ }
          last = m.index! + m[0].length;
        }
        if (last < c.text.length) out.push({ ...c, text: c.text.slice(last) });
        continue;
      }
      walk(c);
      out.push(c);
    }
    n.children = out;
  };
  walk(state.root);
  return JSON.stringify(state);
}

/**
 * Draws each imported drawing as a PNG (in the browser). Each gets a few seconds; one
 * that can't be drawn keeps the placeholder, and the editor draws it when it opens.
 */
export async function drawImportedDrawings(stateJson: string, draw: (d: Drawing, w: number, h: number) => Promise<string>): Promise<string> {
  if (!stateJson.includes(DRAWING_PLACEHOLDER)) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };
  const jobs: Promise<void>[] = [];
  const walk = (n: JsonNode) => {
    if (n.type === 'image' && n.src === DRAWING_PLACEHOLDER && n.drawing && jobs.length < MAX_DRAWINGS) {
      const d = n.drawing as Drawing;
      jobs.push(Promise.race([
        draw(d, Number(n.width), Number(n.height)).then((src) => { if (/^data:image\/png;base64,/.test(src)) n.src = src; }),
        new Promise<void>((resolve) => setTimeout(resolve, 4000)),
      ]).catch(() => undefined));
    }
    n.children?.forEach(walk);
  };
  walk(state.root);
  await Promise.all(jobs);
  return JSON.stringify(state);
}
