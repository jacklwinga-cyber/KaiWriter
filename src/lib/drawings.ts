/**
 * Shapes, text boxes and charts (Insert tab). Each is kept as a description
 * (kind, colours, text, chart data) and drawn as an SVG picture, so it floats,
 * wraps, resizes and rotates like any picture, and reaches Word and PDF as a picture.
 * The description stays in the document, so it can be edited again.
 */

import { FONT, esc, measureText, wrapLines, type Measure } from './drawingText';
import { shapeGeometry } from './shapeGeometry';
import { normalizeSmartArt, smartArtAltText, smartArtBody, type SmartArtDrawing } from './smartArt';

export type { SmartArtDrawing, SmartArtLayout } from './smartArt';
export { SMART_ART_LAYOUTS, defaultSmartArt } from './smartArt';
export type ShapeKind =
  | 'rect' | 'roundRect' | 'ellipse' | 'triangle' | 'line' | 'arrow' | 'doubleArrow' | 'textbox' | 'wordart'
  | 'rightTriangle' | 'diamond' | 'parallelogram' | 'trapezoid' | 'pentagon' | 'hexagon' | 'octagon' | 'cross' | 'heart' | 'lightning' | 'can'
  | 'rightArrow' | 'leftArrow' | 'upArrow' | 'downArrow' | 'leftRightArrow' | 'chevron' | 'homePlate'
  | 'flowTerminator' | 'flowPredefined' | 'flowDocument' | 'flowManualInput' | 'flowOffPage' | 'flowMerge'
  | 'star4' | 'star5' | 'star6' | 'star8'
  | 'calloutRect' | 'calloutRound' | 'calloutOval';
export type ChartKind = 'column' | 'bar' | 'line' | 'pie';
export type TextAlign = 'left' | 'center' | 'right';
/** Which way a line or arrow runs across its box: start to end, the arrowhead at the end. */
export type LineDir = 'ltr' | 'rtl' | 'ttb' | 'btt' | 'tl-br' | 'br-tl' | 'bl-tr' | 'tr-bl';
const LINE_DIRS: LineDir[] = ['ltr', 'rtl', 'ttb', 'btt', 'tl-br', 'br-tl', 'bl-tr', 'tr-bl'];

export interface ShapeDrawing {
  kind: 'shape';
  shape: ShapeKind;
  /** Fill colour, or null for none. */
  fill: string | null;
  /** Outline colour, or null for none. */
  stroke: string | null;
  strokeWidth: number;
  text: string;
  textColor: string;
  fontSize: number;
  bold: boolean;
  align: TextAlign;
  /** A soft shadow under the shape (or WordArt text). */
  shadow?: boolean;
  /** Lines and arrows only: the direction across the box (left to right when absent). */
  dir?: LineDir;
}

export interface ChartSeries { name: string; values: number[] }
export interface ChartDrawing {
  kind: 'chart';
  chart: ChartKind;
  title: string;
  categories: string[];
  series: ChartSeries[];
}

export type Drawing = ShapeDrawing | ChartDrawing | SmartArtDrawing;

export const SHAPE_KINDS: Array<{ shape: ShapeKind; label: string }> = [
  { shape: 'textbox', label: 'Text Box' },
  { shape: 'wordart', label: 'WordArt' },
  { shape: 'line', label: 'Line' },
  { shape: 'arrow', label: 'Arrow' },
  { shape: 'doubleArrow', label: 'Double Arrow' },
  { shape: 'rect', label: 'Rectangle' },
  { shape: 'roundRect', label: 'Rounded Rectangle' },
  { shape: 'ellipse', label: 'Oval' },
  { shape: 'triangle', label: 'Triangle' },
  { shape: 'rightTriangle', label: 'Right Triangle' },
  { shape: 'diamond', label: 'Diamond' },
  { shape: 'parallelogram', label: 'Parallelogram' },
  { shape: 'trapezoid', label: 'Trapezoid' },
  { shape: 'pentagon', label: 'Pentagon' },
  { shape: 'hexagon', label: 'Hexagon' },
  { shape: 'octagon', label: 'Octagon' },
  { shape: 'cross', label: 'Cross' },
  { shape: 'heart', label: 'Heart' },
  { shape: 'lightning', label: 'Lightning Bolt' },
  { shape: 'can', label: 'Can' },
  { shape: 'rightArrow', label: 'Right Arrow' },
  { shape: 'leftArrow', label: 'Left Arrow' },
  { shape: 'upArrow', label: 'Up Arrow' },
  { shape: 'downArrow', label: 'Down Arrow' },
  { shape: 'leftRightArrow', label: 'Left-Right Arrow' },
  { shape: 'chevron', label: 'Chevron' },
  { shape: 'homePlate', label: 'Pentagon Arrow' },
  { shape: 'flowTerminator', label: 'Flowchart: Terminator' },
  { shape: 'flowPredefined', label: 'Flowchart: Predefined Process' },
  { shape: 'flowDocument', label: 'Flowchart: Document' },
  { shape: 'flowManualInput', label: 'Flowchart: Manual Input' },
  { shape: 'flowOffPage', label: 'Flowchart: Off-page Connector' },
  { shape: 'flowMerge', label: 'Flowchart: Merge' },
  { shape: 'star4', label: '4-Point Star' },
  { shape: 'star5', label: '5-Point Star' },
  { shape: 'star6', label: '6-Point Star' },
  { shape: 'star8', label: '8-Point Star' },
  { shape: 'calloutRect', label: 'Speech Bubble: Rectangle' },
  { shape: 'calloutRound', label: 'Speech Bubble: Rounded' },
  { shape: 'calloutOval', label: 'Speech Bubble: Oval' },
];

/** The Shapes gallery, grouped as in Word. A shape may appear in more than one group. */
export const SHAPE_CATEGORIES: Array<{ name: string; shapes: ShapeKind[] }> = [
  { name: 'Lines', shapes: ['line', 'arrow', 'doubleArrow'] },
  { name: 'Rectangles', shapes: ['rect', 'roundRect'] },
  { name: 'Basic Shapes', shapes: ['textbox', 'ellipse', 'triangle', 'rightTriangle', 'diamond', 'parallelogram', 'trapezoid', 'pentagon', 'hexagon', 'octagon', 'cross', 'heart', 'lightning', 'can'] },
  { name: 'Block Arrows', shapes: ['rightArrow', 'leftArrow', 'upArrow', 'downArrow', 'leftRightArrow', 'chevron', 'homePlate'] },
  { name: 'Flowchart', shapes: ['rect', 'roundRect', 'diamond', 'parallelogram', 'flowPredefined', 'flowDocument', 'flowTerminator', 'flowManualInput', 'ellipse', 'flowOffPage', 'flowMerge', 'can'] },
  { name: 'Stars', shapes: ['star4', 'star5', 'star6', 'star8'] },
  { name: 'Callouts', shapes: ['calloutRect', 'calloutRound', 'calloutOval'] },
];

/** Shapes drawn as a line (no fill, no text). */
export const isLineShape = (shape: ShapeKind) => shape === 'line' || shape === 'arrow' || shape === 'doubleArrow';

/** WordArt styles: text fill, outline and shadow. */
export const WORDART_STYLES: Array<{ label: string; textColor: string; stroke: string | null; shadow: boolean }> = [
  { label: 'Fill: Blue', textColor: '#4472C4', stroke: null, shadow: false },
  { label: 'Fill: Black, shadow', textColor: '#262626', stroke: null, shadow: true },
  { label: 'Fill: White, outline: Blue', textColor: '#FFFFFF', stroke: '#4472C4', shadow: true },
  { label: 'Fill: Orange, outline: Dark orange', textColor: '#ED7D31', stroke: '#843C0C', shadow: false },
  { label: 'Fill: Gold, outline: Brown', textColor: '#FFC000', stroke: '#7F6000', shadow: true },
  { label: 'Outline: Black', textColor: '#FFFFFF', stroke: '#000000', shadow: false },
];

export const CHART_KINDS: Array<{ chart: ChartKind; label: string }> = [
  { chart: 'column', label: 'Column' },
  { chart: 'bar', label: 'Bar' },
  { chart: 'line', label: 'Line' },
  { chart: 'pie', label: 'Pie' },
];

/** Office's default chart colours. */
export const CHART_COLORS = ['#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47'];

const COLOR = /^#[0-9a-fA-F]{6}$/;
const color = (v: unknown, fallback: string | null): string | null => (v === null ? null : typeof v === 'string' && COLOR.test(v) ? v : fallback);
const clamp = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export function defaultShape(shape: ShapeKind): ShapeDrawing {
  const lineLike = isLineShape(shape);
  if (shape === 'wordart') {
    const style = WORDART_STYLES[0];
    return { kind: 'shape', shape, fill: null, stroke: style.stroke, strokeWidth: 1, text: 'Your text here', textColor: style.textColor, fontSize: 40, bold: true, align: 'center', shadow: style.shadow };
  }
  return {
    kind: 'shape',
    shape,
    fill: shape === 'textbox' ? '#FFFFFF' : lineLike ? null : '#4472C4',
    stroke: shape === 'textbox' ? '#000000' : lineLike ? '#4472C4' : '#2F528F',
    strokeWidth: shape === 'textbox' ? 1 : lineLike ? 2 : 1.5,
    text: '',
    textColor: shape === 'textbox' ? '#000000' : '#FFFFFF',
    fontSize: 14,
    bold: false,
    align: shape === 'textbox' ? 'left' : 'center',
  };
}

export function defaultShapeSize(shape: ShapeKind): { width: number; height: number } {
  if (isLineShape(shape)) return { width: 200, height: 24 };
  if (shape === 'textbox') return { width: 240, height: 96 };
  if (shape === 'wordart') return { width: 360, height: 72 };
  if (shape.startsWith('star') || shape === 'heart' || shape === 'cross' || shape === 'octagon' || shape === 'pentagon') return { width: 120, height: 120 };
  if (shape === 'upArrow' || shape === 'downArrow' || shape === 'can' || shape === 'lightning') return { width: 90, height: 140 };
  if (shape.startsWith('callout')) return { width: 200, height: 120 };
  return { width: 160, height: shape === 'ellipse' || shape === 'triangle' || shape === 'diamond' ? 120 : 100 };
}

export function defaultChart(chart: ChartKind = 'column'): ChartDrawing {
  return {
    kind: 'chart',
    chart,
    title: 'Chart Title',
    categories: ['Category 1', 'Category 2', 'Category 3', 'Category 4'],
    series: [
      { name: 'Series 1', values: [4.3, 2.5, 3.5, 4.5] },
      { name: 'Series 2', values: [2.4, 4.4, 1.8, 2.8] },
      { name: 'Series 3', values: [2, 2, 3, 5] },
    ],
  };
}

/** A saved drawing, checked (anything unknown or out of range is replaced). */
export function normalizeDrawing(v: unknown): Drawing | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  if (d.kind === 'shape') {
    const shape = SHAPE_KINDS.some((k) => k.shape === d.shape) ? (d.shape as ShapeKind) : 'rect';
    const base = defaultShape(shape);
    return {
      kind: 'shape',
      shape,
      fill: color(d.fill, base.fill),
      stroke: color(d.stroke, base.stroke),
      strokeWidth: clamp(d.strokeWidth, 0, 20, base.strokeWidth),
      text: str(d.text, 2000),
      textColor: color(d.textColor, base.textColor) ?? base.textColor,
      fontSize: clamp(d.fontSize, 6, shape === 'wordart' ? 144 : 72, base.fontSize),
      bold: d.bold === true,
      align: d.align === 'left' || d.align === 'right' || d.align === 'center' ? d.align : base.align,
      ...(d.shadow === true ? { shadow: true } : {}),
      ...(isLineShape(shape) && LINE_DIRS.includes(d.dir as LineDir) && d.dir !== 'ltr' ? { dir: d.dir as LineDir } : {}),
    };
  }
  if (d.kind === 'smartart') return normalizeSmartArt(d);
  if (d.kind === 'chart') {
    const chart = CHART_KINDS.some((k) => k.chart === d.chart) ? (d.chart as ChartKind) : 'column';
    const categories = Array.isArray(d.categories) ? d.categories.slice(0, 24).map((c) => str(c, 60)) : [];
    const series = Array.isArray(d.series) ? d.series.slice(0, 6).flatMap((s) => {
      if (!s || typeof s !== 'object') return [];
      const r = s as Record<string, unknown>;
      const values = Array.isArray(r.values) ? r.values.slice(0, categories.length).map((x) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)) : [];
      while (values.length < categories.length) values.push(0);
      return [{ name: str(r.name, 60), values }];
    }) : [];
    if (!categories.length || !series.length) return defaultChart(chart);
    return { kind: 'chart', chart, title: str(d.title, 120), categories, series };
  }
  return null;
}

/** Words for screen readers, and the picture's alt text in Word and PDF. */
export function drawingAltText(d: Drawing): string {
  if (d.kind === 'smartart') return smartArtAltText(d);
  if (d.kind === 'chart') {
    const label = CHART_KINDS.find((k) => k.chart === d.chart)?.label ?? 'Chart';
    return `${label} chart${d.title ? `: ${d.title}` : ''}. ${d.series.map((s) => `${s.name}: ${d.categories.map((c, i) => `${c} ${s.values[i]}`).join(', ')}`).join('; ')}`.slice(0, 900);
  }
  const label = SHAPE_KINDS.find((k) => k.shape === d.shape)?.label ?? 'Shape';
  return d.text ? `${label}: ${d.text}`.slice(0, 900) : label;
}

// ── Drawing ─────────────────────────────────────────────────────────────

export { measureText, wrapLines, type Measure } from './drawingText';
function textBlock(d: ShapeDrawing, x: number, y: number, w: number, h: number, measure: Measure, top: boolean): string {
  if (!d.text.trim()) return '';
  const lines = wrapLines(d.text, Math.max(10, w), d.fontSize, d.bold, measure);
  const lineH = d.fontSize * 1.2;
  const total = lines.length * lineH;
  const startY = top ? y + d.fontSize : y + (h - total) / 2 + d.fontSize * 0.95;
  const anchor = d.align === 'left' ? 'start' : d.align === 'right' ? 'end' : 'middle';
  const tx = d.align === 'left' ? x : d.align === 'right' ? x + w : x + w / 2;
  const spans = lines.map((l, i) => `<tspan x="${tx.toFixed(1)}" y="${(startY + i * lineH).toFixed(1)}">${esc(l) || ' '}</tspan>`).join('');
  return `<text font-family="${FONT}" font-size="${d.fontSize}" ${d.bold ? 'font-weight="bold" ' : ''}fill="${d.textColor}" text-anchor="${anchor}" xml:space="preserve">${spans}</text>`;
}

const SHADOW = '<defs><filter id="kw-shadow" x="-10%" y="-10%" width="130%" height="140%"><feDropShadow dx="2" dy="3" stdDeviation="2" flood-color="#000000" flood-opacity="0.35"/></filter></defs>';

function shapeBody(d: ShapeDrawing, w: number, h: number, measure: Measure): string {
  const body = shapeOutline(d, w, h, measure);
  return d.shadow ? `${SHADOW}<g filter="url(#kw-shadow)">${body}</g>` : body;
}

/** A line's start and end points in its box, inset by half the line width. */
function linePoints(dir: LineDir, w: number, h: number, i: number): [number, number, number, number] {
  const L = i, R = w - i, T = i, B = h - i, X = w / 2, Y = h / 2;
  switch (dir) {
    case 'rtl': return [R, Y, L, Y];
    case 'ttb': return [X, T, X, B];
    case 'btt': return [X, B, X, T];
    case 'tl-br': return [L, T, R, B];
    case 'br-tl': return [R, B, L, T];
    case 'bl-tr': return [L, B, R, T];
    case 'tr-bl': return [R, T, L, B];
    default: return [L, Y, R, Y];
  }
}

function shapeOutline(d: ShapeDrawing, w: number, h: number, measure: Measure): string {
  const sw = d.stroke ? d.strokeWidth : 0;
  const i = sw / 2;
  const paint = `fill="${d.fill ?? 'none'}" stroke="${d.stroke ?? 'none'}" stroke-width="${sw}"`;
  const geometry = shapeGeometry(d.shape, w, h, sw);
  if (geometry) {
    const [tx, ty, tw, th] = geometry.text;
    const extra = geometry.extra && d.stroke ? `<path d="${geometry.extra}" fill="none" stroke="${d.stroke}" stroke-width="${sw}"/>` : '';
    return `<path d="${geometry.d}" ${paint} stroke-linejoin="round"/>${extra}${tw > 0 ? textBlock(d, tx, ty, tw, th, measure, false) : ''}`;
  }
  switch (d.shape) {
    case 'line':
    case 'arrow':
    case 'doubleArrow': {
      const head = Math.max(6, sw * 4);
      const color = d.stroke ?? '#000000';
      const [x1, y1, x2, y2] = linePoints(d.dir ?? 'ltr', w, h, i);
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      const n = (v: number) => Math.round(v * 100) / 100;
      const tip = (x: number, y: number, dx: number, dy: number) => `<polygon points="${n(x)},${n(y)} ${n(x - dx * head - dy * head / 2)},${n(y - dy * head + dx * head / 2)} ${n(x - dx * head + dy * head / 2)},${n(y - dy * head - dx * head / 2)}" fill="${color}"/>`;
      const endCut = d.shape === 'line' ? 0 : head, startCut = d.shape === 'doubleArrow' ? head : 0;
      const right = d.shape !== 'line' ? tip(x2, y2, ux, uy) : '';
      const left = d.shape === 'doubleArrow' ? tip(x1, y1, -ux, -uy) : '';
      return `<line x1="${n(x1 + ux * startCut)}" y1="${n(y1 + uy * startCut)}" x2="${n(x2 - ux * endCut)}" y2="${n(y2 - uy * endCut)}" stroke="${color}" stroke-width="${Math.max(sw, 0.5)}"/>${right}${left}`;
    }
    case 'wordart':
      return wordArtText(d, w, h, measure);
    case 'ellipse':
      return `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${Math.max(0, w / 2 - i)}" ry="${Math.max(0, h / 2 - i)}" ${paint}/>${textBlock(d, w * 0.15, h * 0.15, w * 0.7, h * 0.7, measure, false)}`;
    case 'triangle':
      return `<polygon points="${w / 2},${i} ${w - i},${h - i} ${i},${h - i}" ${paint}/>${textBlock(d, w * 0.25, h * 0.4, w * 0.5, h * 0.55, measure, false)}`;
    case 'roundRect':
      return `<rect x="${i}" y="${i}" width="${Math.max(0, w - sw)}" height="${Math.max(0, h - sw)}" rx="${Math.min(w, h) * 0.15}" ${paint}/>${textBlock(d, 10, 6, w - 20, h - 12, measure, false)}`;
    case 'textbox':
      return `<rect x="${i}" y="${i}" width="${Math.max(0, w - sw)}" height="${Math.max(0, h - sw)}" ${paint}/>${textBlock(d, 10, 5, w - 20, h - 10, measure, true)}`;
    default:
      return `<rect x="${i}" y="${i}" width="${Math.max(0, w - sw)}" height="${Math.max(0, h - sw)}" ${paint}/>${textBlock(d, 8, 6, w - 16, h - 12, measure, false)}`;
  }
}

/** WordArt: large text with a fill and outline, shrunk to fit its box. */
function wordArtText(d: ShapeDrawing, w: number, h: number, measure: Measure): string {
  const text = d.text.trim() ? d.text : ' ';
  let size = d.fontSize;
  let lines = wrapLines(text, w - 8, size, d.bold, measure);
  while (size > 8 && (lines.length * size * 1.15 > h || lines.some((l) => measure(l, size, d.bold) > w - 4))) {
    size = Math.max(8, Math.floor(size * 0.9));
    lines = wrapLines(text, w - 8, size, d.bold, measure);
  }
  const lineH = size * 1.15;
  const startY = (h - lines.length * lineH) / 2 + size * 0.92;
  const anchor = d.align === 'left' ? 'start' : d.align === 'right' ? 'end' : 'middle';
  const tx = d.align === 'left' ? 4 : d.align === 'right' ? w - 4 : w / 2;
  const outline = d.stroke ? ` stroke="${d.stroke}" stroke-width="${Math.max(0.5, d.strokeWidth)}" stroke-linejoin="round" paint-order="stroke"` : '';
  const spans = lines.map((l, k) => `<tspan x="${tx.toFixed(1)}" y="${(startY + k * lineH).toFixed(1)}">${esc(l) || ' '}</tspan>`).join('');
  return `<text font-family="${FONT}" font-size="${size}" ${d.bold ? 'font-weight="bold" ' : ''}fill="${d.textColor}"${outline} text-anchor="${anchor}" xml:space="preserve">${spans}</text>`;
}

/** A "nice" axis: 0 (or the lowest value) to a round maximum, in about five steps. */
export function niceScale(min: number, max: number): { min: number; max: number; step: number } {
  const lo = Math.min(0, min);
  const hi = max > lo ? max : lo + 1;
  const raw = (hi - lo) / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  return { min: Math.floor(lo / step) * step, max: Math.ceil(hi / step) * step, step };
}

const fmt = (n: number) => (Math.abs(n) >= 1000 ? n.toLocaleString('en-US') : String(Math.round(n * 100) / 100));

function chartBody(d: ChartDrawing, w: number, h: number): string {
  const parts: string[] = [`<rect width="${w}" height="${h}" fill="#FFFFFF"/>`];
  const titleH = d.title ? 28 : 8;
  if (d.title) parts.push(`<text x="${w / 2}" y="20" font-family="${FONT}" font-size="15" fill="#595959" text-anchor="middle">${esc(d.title)}</text>`);
  const legendH = d.chart === 'pie' || d.series.length > 1 ? 24 : 0;
  const legendItems = d.chart === 'pie' ? d.categories : d.series.map((s) => s.name);
  if (legendH) {
    const itemW = Math.min(110, (w - 20) / Math.max(1, legendItems.length));
    const startX = (w - itemW * legendItems.length) / 2;
    legendItems.forEach((name, k) => {
      const x = startX + k * itemW;
      parts.push(`<rect x="${x}" y="${h - 16}" width="9" height="9" fill="${CHART_COLORS[k % CHART_COLORS.length]}"/><text x="${x + 13}" y="${h - 8}" font-family="${FONT}" font-size="11" fill="#595959">${esc(name.slice(0, 16))}</text>`);
    });
  }
  const top = titleH + 6;
  const bottom = h - legendH - 6;

  if (d.chart === 'pie') {
    const values = d.series[0].values.map((v) => Math.max(0, v));
    const total = values.reduce((a, b) => a + b, 0) || 1;
    const r = Math.max(10, Math.min(w / 2 - 20, (bottom - top) / 2));
    const cx = w / 2;
    const cy = top + (bottom - top) / 2;
    let angle = -Math.PI / 2;
    values.forEach((v, k) => {
      const a = (v / total) * Math.PI * 2;
      const color = CHART_COLORS[k % CHART_COLORS.length];
      if (a >= Math.PI * 2 - 1e-6) parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" stroke="#FFFFFF"/>`);
      else if (a > 0) {
        const x1 = cx + r * Math.cos(angle);
        const y1 = cy + r * Math.sin(angle);
        const x2 = cx + r * Math.cos(angle + a);
        const y2 = cy + r * Math.sin(angle + a);
        parts.push(`<path d="M${cx},${cy} L${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 ${a > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)},${y2.toFixed(2)} Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.5"/>`);
      }
      if (v > 0) {
        const mid = angle + a / 2;
        parts.push(`<text x="${(cx + r * 0.62 * Math.cos(mid)).toFixed(1)}" y="${(cy + r * 0.62 * Math.sin(mid) + 4).toFixed(1)}" font-family="${FONT}" font-size="11" fill="#FFFFFF" text-anchor="middle">${Math.round((v / total) * 100)}%</text>`);
      }
      angle += a;
    });
    return parts.join('');
  }

  const all = d.series.flatMap((s) => s.values);
  const scale = niceScale(Math.min(...all), Math.max(...all));
  const horizontal = d.chart === 'bar';
  const labelW = horizontal ? Math.min(90, Math.max(...d.categories.map((c) => c.length)) * 6 + 8) : 34;
  const left = labelW + 6;
  const right = w - 12;
  const plotBottom = horizontal ? bottom - 16 : bottom - 18;
  const span = scale.max - scale.min || 1;
  const valuePos = (v: number) => (horizontal ? left + ((v - scale.min) / span) * (right - left) : plotBottom - ((v - scale.min) / span) * (plotBottom - top));
  // Grid lines and value labels.
  for (let v = scale.min; v <= scale.max + scale.step / 2; v += scale.step) {
    const p = valuePos(v);
    if (horizontal) parts.push(`<line x1="${p}" y1="${top}" x2="${p}" y2="${plotBottom}" stroke="#D9D9D9"/><text x="${p}" y="${plotBottom + 13}" font-family="${FONT}" font-size="10" fill="#595959" text-anchor="middle">${fmt(v)}</text>`);
    else parts.push(`<line x1="${left}" y1="${p}" x2="${right}" y2="${p}" stroke="#D9D9D9"/><text x="${left - 5}" y="${p + 3.5}" font-family="${FONT}" font-size="10" fill="#595959" text-anchor="end">${fmt(v)}</text>`);
  }
  const n = d.categories.length;
  const band = ((horizontal ? plotBottom - top : right - left) / n);
  const zero = valuePos(Math.max(scale.min, 0));
  d.categories.forEach((c, i) => {
    const mid = (horizontal ? top : left) + band * (i + 0.5);
    if (horizontal) parts.push(`<text x="${left - 5}" y="${mid + 3.5}" font-family="${FONT}" font-size="10" fill="#595959" text-anchor="end">${esc(c.slice(0, 14))}</text>`);
    else parts.push(`<text x="${mid}" y="${plotBottom + 13}" font-family="${FONT}" font-size="10" fill="#595959" text-anchor="middle">${esc(c.slice(0, 14))}</text>`);
  });
  if (d.chart === 'line') {
    d.series.forEach((s, k) => {
      const color = CHART_COLORS[k % CHART_COLORS.length];
      const pts = s.values.map((v, i) => `${(left + band * (i + 0.5)).toFixed(1)},${valuePos(v).toFixed(1)}`);
      parts.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2.25" stroke-linejoin="round"/>`);
      pts.forEach((p) => { const [x, y] = p.split(','); parts.push(`<circle cx="${x}" cy="${y}" r="3" fill="${color}"/>`); });
    });
  } else {
    const groupW = band * 0.7;
    const barW = groupW / d.series.length;
    d.series.forEach((s, k) => {
      const color = CHART_COLORS[k % CHART_COLORS.length];
      s.values.forEach((v, i) => {
        const start = (horizontal ? top : left) + band * i + (band - groupW) / 2 + barW * k;
        const p = valuePos(v);
        if (horizontal) parts.push(`<rect x="${Math.min(zero, p).toFixed(1)}" y="${start.toFixed(1)}" width="${Math.abs(p - zero).toFixed(1)}" height="${(barW * 0.92).toFixed(1)}" fill="${color}"/>`);
        else parts.push(`<rect x="${start.toFixed(1)}" y="${Math.min(zero, p).toFixed(1)}" width="${(barW * 0.92).toFixed(1)}" height="${Math.abs(p - zero).toFixed(1)}" fill="${color}"/>`);
      });
    });
  }
  // Axis line at zero.
  parts.push(horizontal ? `<line x1="${zero}" y1="${top}" x2="${zero}" y2="${plotBottom}" stroke="#BFBFBF"/>` : `<line x1="${left}" y1="${zero}" x2="${right}" y2="${zero}" stroke="#BFBFBF"/>`);
  return parts.join('');
}

/** The drawing as SVG at a size in px; drawn at twice that resolution for Word and PDF. */
export function drawingSvg(d: Drawing, width: number, height: number, measure: Measure = measureText): string {
  const w = Math.max(4, Math.round(width));
  const h = Math.max(4, Math.round(height));
  const body = d.kind === 'chart' ? chartBody(d, w, h) : d.kind === 'smartart' ? smartArtBody(d, w, h, measure) : shapeBody(d, w, h, measure);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}

export function drawingDataUrl(d: Drawing, width: number, height: number, measure?: Measure): string {
  const svg = drawingSvg(d, width, height, measure);
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}
