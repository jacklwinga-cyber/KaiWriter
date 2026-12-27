/**
 * Data blocks: tables and charts that stay editable. A data block is a group whose `data` holds the
 * numbers and settings; its children (rectangles, paths and text) are drawn from that data, so the
 * canvas, PDF, pictures and every other output keep working without knowing about tables or charts.
 * Whenever the data or the group's box changes the children are drawn again (`refreshDataBlocks`).
 * PowerPoint export writes data blocks as native tables and charts, so their data stays editable there.
 *
 * Nothing here invents figures: a new chart or table starts with plainly labelled example values
 * (“Item 1”, 10, 20…) for the user to replace, never realistic-looking business data.
 */
import { diagramChildren, normalizeDiagram, type DiagramData } from './diagrams';
import { makeShape, makeText, type Box, type DesignNode, type GroupNode, type PathNode, type PathPoint, type TextNode } from './model';

export type ChartKind = 'column' | 'bar' | 'line' | 'area' | 'pie' | 'doughnut';
export const CHART_KINDS: Array<{ id: ChartKind; label: string }> = [
  { id: 'column', label: 'Column' }, { id: 'bar', label: 'Bar' }, { id: 'line', label: 'Line' },
  { id: 'area', label: 'Area' }, { id: 'pie', label: 'Pie' }, { id: 'doughnut', label: 'Doughnut' },
];
export type NumberFormat = 'plain' | 'decimal' | 'gbp' | 'usd' | 'eur' | 'percent';
export const NUMBER_FORMATS: Array<{ id: NumberFormat; label: string }> = [
  { id: 'plain', label: '1,234' }, { id: 'decimal', label: '1,234.50' }, { id: 'gbp', label: '£1,234' },
  { id: 'usd', label: '$1,234' }, { id: 'eur', label: '€1,234' }, { id: 'percent', label: '12%' },
];

export interface TableData {
  kind: 'table';
  /** Rows of cell text; every row has the same number of cells. */
  rows: string[][];
  header: boolean;
  banded: boolean;
  /** Header colour; banded rows use a light tint of it. */
  accent: string;
  /** Column widths as shares of the table width (they add up to 1). */
  cols: number[];
  fontFamily: string;
  fontSize: number;
  colour: string;
  /** Per-column alignment; numbers are right-aligned by default. */
  align?: Array<'left' | 'center' | 'right'>;
  /** The box the children were last drawn for. */
  box?: Box;
}
export interface ChartSeries { name: string; values: number[]; colour: string }
export interface ChartData {
  kind: 'chart';
  chart: ChartKind;
  title: string;
  categories: string[];
  series: ChartSeries[];
  legend: boolean;
  dataLabels: boolean;
  gridlines: boolean;
  format: NumberFormat;
  fontFamily: string;
  colour: string;
  box?: Box;
}
export type DataBlock = TableData | ChartData | DiagramData;
export type { DiagramData } from './diagrams';

export const PALETTE = ['#2F6FDE', '#E4572E', '#2BA84A', '#F2A541', '#7D5BA6', '#1B998B', '#C2185B', '#5D6D7E'];
const MAX_ROWS = 60, MAX_COLS = 20, MAX_SERIES = 12, MAX_POINTS = 200;

/* ---------- Formatting ---------- */
export function formatNumber(v: number, f: NumberFormat): string {
  if (!Number.isFinite(v)) return '';
  const whole = (n: number, d = 0) => n.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
  const short = Math.abs(v) >= 1000 || Number.isInteger(v) ? 0 : 1;
  switch (f) {
    case 'decimal': return whole(v, 2);
    case 'gbp': return `${v < 0 ? '−' : ''}£${whole(Math.abs(v), short)}`;
    case 'usd': return `${v < 0 ? '−' : ''}$${whole(Math.abs(v), short)}`;
    case 'eur': return `${v < 0 ? '−' : ''}€${whole(Math.abs(v), short)}`;
    case 'percent': return `${whole(v, Number.isInteger(v) ? 0 : 1)}%`;
    default: return whole(v, short);
  }
}
/** PowerPoint / Excel number format code for the same format. */
export function formatCode(f: NumberFormat): string {
  return ({ plain: '#,##0', decimal: '#,##0.00', gbp: '"£"#,##0', usd: '"$"#,##0', eur: '"€"#,##0', percent: '0"%"' } as Record<NumberFormat, string>)[f];
}
/** Reads a typed or pasted number: “£1,200”, “12%”, “(300)”, “−4.5”. Returns null for anything else. */
export function parseNumber(s: string): number | null {
  let t = s.trim().replace(/[£$€,\s]/g, '').replace(/%$/, '').replace(/^−/, '-');
  if (/^\(.+\)$/.test(t)) t = `-${t.slice(1, -1)}`;
  if (!/^-?\d*\.?\d+(e-?\d+)?$/i.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/* ---------- Pasted / imported tables ---------- */
/** Splits CSV or tab-separated text (as pasted from a spreadsheet) into rows of cells. Quotes are handled. */
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!src.trim()) return [];
  const firstLine = src.split('\n')[0];
  const sep = firstLine.includes('\t') ? '\t' : (firstLine.split(';').length > firstLine.split(',').length ? ';' : ',');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; if (rows.length >= MAX_ROWS) break; }
    else cell += ch;
  }
  if (rows.length < MAX_ROWS) { row.push(cell); rows.push(row); }
  const width = Math.min(MAX_COLS, Math.max(...rows.map((r) => r.length)));
  return rows.map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? '').trim().slice(0, 500)));
}
/** Turns a grid (first row: series names; first column: categories) into chart data. Non-numbers become 0 and are counted. */
export function chartFromGrid(grid: string[][], base: ChartData): { data: ChartData; skipped: number } {
  let skipped = 0;
  const head = grid[0] ?? [];
  const body = grid.slice(1).filter((r) => r.some((c) => c.trim()));
  const series = head.slice(1).slice(0, MAX_SERIES).map((name, si) => ({
    name: name.trim() || `Series ${si + 1}`,
    colour: base.series[si]?.colour ?? PALETTE[si % PALETTE.length],
    values: body.slice(0, MAX_POINTS).map((r) => { const v = parseNumber(r[si + 1] ?? ''); if (v === null) { skipped++; return 0; } return v; }),
  }));
  return { data: { ...base, categories: body.slice(0, MAX_POINTS).map((r, i) => r[0]?.trim() || `Item ${i + 1}`), series: series.length ? series : base.series }, skipped };
}
export function gridFromChart(c: ChartData): string[][] {
  return [['', ...c.series.map((s) => s.name)], ...c.categories.map((cat, i) => [cat, ...c.series.map((s) => String(s.values[i] ?? 0))])];
}

/* ---------- New blocks ---------- */
export function newTable(rows = 4, cols = 3, accent = PALETTE[0], fontFamily = 'Inter'): TableData {
  return {
    kind: 'table', header: true, banded: true, accent, fontFamily, fontSize: 14, colour: '#1F2933',
    rows: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (r === 0 ? `Heading ${c + 1}` : ''))),
    cols: Array.from({ length: cols }, () => 1 / cols),
  };
}
export function newChart(chart: ChartKind = 'column', fontFamily = 'Inter', palette: string[] = PALETTE): ChartData {
  const pie = chart === 'pie' || chart === 'doughnut';
  return {
    kind: 'chart', chart, title: '', legend: true, dataLabels: pie, gridlines: !pie, format: 'plain', fontFamily, colour: '#3E4C59',
    categories: ['Item 1', 'Item 2', 'Item 3', 'Item 4'],
    series: pie ? [{ name: 'Series 1', values: [40, 30, 20, 10], colour: palette[0] }]
      : [{ name: 'Series 1', values: [10, 20, 30, 40], colour: palette[0] }, { name: 'Series 2', values: [15, 25, 20, 30], colour: palette[1] ?? PALETTE[1] }],
  };
}

/* ---------- Checking stored data ---------- */
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : d);
const n = (v: unknown, min: number, max: number, d: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : d; };
const s = (v: unknown, max: number, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const boxOf = (v: unknown): Box | undefined => {
  if (!v || typeof v !== 'object') return undefined;
  const b = v as Record<string, unknown>;
  return { x: n(b.x, -1e6, 1e6, 0), y: n(b.y, -1e6, 1e6, 0), w: n(b.w, 0, 1e6, 0), h: n(b.h, 0, 1e6, 0) };
};
export function normalizeDataBlock(v: unknown): DataBlock | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const d = v as Record<string, unknown>;
  if (d.kind === 'table') {
    const raw = Array.isArray(d.rows) ? d.rows.slice(0, MAX_ROWS) : [];
    const width = Math.max(1, Math.min(MAX_COLS, Math.max(0, ...raw.map((r) => (Array.isArray(r) ? r.length : 0)))));
    const rows = raw.map((r) => Array.from({ length: width }, (_, i) => s(Array.isArray(r) ? r[i] : '', 2000)));
    if (!rows.length) return undefined;
    let cols = (Array.isArray(d.cols) ? d.cols : []).slice(0, width).map((c) => n(c, 0.01, 1, 1 / width));
    if (cols.length !== width) cols = Array.from({ length: width }, () => 1 / width);
    const sum = cols.reduce((a, b) => a + b, 0);
    const align = Array.isArray(d.align) ? d.align.slice(0, width).map((a) => (a === 'center' || a === 'right' ? a : 'left') as 'left' | 'center' | 'right') : undefined;
    return { kind: 'table', rows, header: d.header !== false, banded: d.banded !== false, accent: hex(d.accent, PALETTE[0]), cols: cols.map((c) => c / sum),
      fontFamily: s(d.fontFamily, 80, 'Inter') || 'Inter', fontSize: n(d.fontSize, 4, 96, 14), colour: hex(d.colour, '#1F2933'), ...(align ? { align } : {}), box: boxOf(d.box) };
  }
  if (d.kind === 'chart') {
    const chart = CHART_KINDS.find((k) => k.id === d.chart)?.id ?? 'column';
    const categories = (Array.isArray(d.categories) ? d.categories : []).slice(0, MAX_POINTS).map((c) => s(c, 200));
    const series = (Array.isArray(d.series) ? d.series : []).slice(0, MAX_SERIES).map((x, i) => {
      const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      return { name: s(r.name, 200, `Series ${i + 1}`), colour: hex(r.colour, PALETTE[i % PALETTE.length]),
        values: categories.map((_, j) => n(Array.isArray(r.values) ? r.values[j] : 0, -1e15, 1e15, 0)) };
    });
    if (!categories.length || !series.length) return undefined;
    return { kind: 'chart', chart, title: s(d.title, 300), categories, series, legend: d.legend !== false, dataLabels: d.dataLabels === true, gridlines: d.gridlines !== false,
      format: NUMBER_FORMATS.find((f) => f.id === d.format)?.id ?? 'plain', fontFamily: s(d.fontFamily, 80, 'Inter') || 'Inter', colour: hex(d.colour, '#3E4C59'), box: boxOf(d.box) };
  }
  if (d.kind === 'diagram') return normalizeDiagram(d, boxOf(d.box));
  return undefined;
}

/* ---------- Drawing ---------- */
const mix = (a: string, b: string, t: number) => {
  const p = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(p(a, i) * (1 - t) + p(b, i) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
};
/** A colour mixed towards white by `t` (0–1). */
export const tint = (c: string, t: number) => mix(c, '#FFFFFF', t);
const luminance = (h: string) => { const p = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255; return 0.2126 * p(1) + 0.7152 * p(3) + 0.0722 * p(5); };
export const isLight = (bg: string) => luminance(bg) > 0.55;
const textOn = (bg: string) => (isLight(bg) ? '#111111' : '#FFFFFF');
const isNum = (t: string) => parseNumber(t) !== null;

function text(id: string, t: string, box: Box, style: Partial<TextNode>): TextNode {
  return { ...makeText(t, box, { lineHeight: 1.2, ...style }), id, name: t.slice(0, 30) || 'Text', locked: true };
}

export function tableChildren(d: TableData, box: Box, gid: string): DesignNode[] {
  const out: DesignNode[] = [];
  const rows = d.rows.length, rh = box.h / Math.max(1, rows);
  const pad = Math.min(8, d.fontSize * 0.5);
  const fs = Math.max(4, Math.min(d.fontSize, rh * 0.62));
  const band = mix(d.accent, '#FFFFFF', 0.86), band2 = mix(d.accent, '#FFFFFF', 0.94);
  let y = box.y;
  d.rows.forEach((r, ri) => {
    let x = box.x;
    const head = d.header && ri === 0;
    const fill = head ? d.accent : d.banded ? ((ri - (d.header ? 1 : 0)) % 2 === 0 ? band : band2) : '#FFFFFF';
    r.forEach((cell, ci) => {
      const w = box.w * d.cols[ci];
      const rect = { ...makeShape('rect', { x, y, w, h: rh }, fill, head ? d.accent : mix(d.accent, '#FFFFFF', 0.6)), id: `${gid}-r${ri}c${ci}`, name: `Cell ${ri + 1}:${ci + 1}`, strokeWidth: 0.75, locked: true };
      out.push(rect);
      if (cell.trim()) {
        const align = d.align?.[ci] ?? (!head && isNum(cell) ? 'right' : 'left');
        out.push(text(`${gid}-t${ri}c${ci}`, cell, { x: x + pad, y: y + Math.max(0, (rh - fs * 1.2) / 2), w: Math.max(4, w - pad * 2), h: fs * 1.2 }, {
          fontFamily: d.fontFamily, fontSize: fs, fontWeight: head ? 700 : 400, colour: head ? textOn(d.accent) : d.colour, align,
        }));
      }
      x += w;
    });
    y += rh;
  });
  return out;
}

/** A nice round top for an axis, and its step. */
function niceScale(min: number, max: number): { lo: number; hi: number; step: number } {
  const lo0 = Math.min(0, min), hi0 = Math.max(0, max);
  const span = hi0 - lo0 || 1;
  const raw = span / 5, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) ?? 10 * mag;
  return { lo: Math.floor(lo0 / step) * step, hi: Math.ceil(hi0 / step) * step || step, step };
}

/** A pie or doughnut slice as a closed path in its own 0–1 box. */
function slicePath(a0: number, a1: number, inner: number): PathPoint[] {
  const pts: PathPoint[] = [];
  const at = (r: number, a: number) => ({ x: 0.5 + 0.5 * r * Math.cos(a), y: 0.5 + 0.5 * r * Math.sin(a) });
  const arc = (r: number, from: number, to: number, first: boolean) => {
    const segs = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 2)));
    const da = (to - from) / segs, k = (4 / 3) * Math.tan(da / 4);
    for (let i = 0; i < segs; i++) {
      const s0 = from + da * i, s1 = s0 + da;
      const p0 = at(r, s0), p1 = at(r, s1);
      const c1 = { x: p0.x - k * 0.5 * r * Math.sin(s0), y: p0.y + k * 0.5 * r * Math.cos(s0) };
      const c2 = { x: p1.x + k * 0.5 * r * Math.sin(s1), y: p1.y - k * 0.5 * r * Math.cos(s1) };
      if (i === 0 && first) pts.push({ ...p0, out: c1 });
      else if (i === 0) { pts.push({ ...p0, out: c1 }); }
      else pts[pts.length - 1].out = c1;
      pts.push({ ...p1, in: c2 });
    }
  };
  arc(1, a0, a1, true);
  if (inner > 0) arc(inner, a1, a0, false);
  else pts.push({ x: 0.5, y: 0.5 });
  return pts;
}

/** Pie and doughnut slices: the first series' colour, then the palette in turn. */
export function sliceColours(c: ChartData): string[] {
  const first = c.series[0]?.colour ?? PALETTE[0];
  const start = Math.max(0, PALETTE.indexOf(first));
  return c.categories.map((_, i) => (i === 0 ? first : PALETTE[(start + i) % PALETTE.length]));
}

export function chartChildren(c: ChartData, box: Box, gid: string): DesignNode[] {
  const out: DesignNode[] = [];
  const fs = Math.max(7, Math.min(16, Math.min(box.w, box.h) / 22));
  // Labels are kept inside the chart's box.
  const label = (key: string, t: string, b: Box, st: Partial<TextNode> = {}) => {
    const w = Math.min(b.w, box.w), x = Math.max(box.x, Math.min(b.x, box.x + box.w - w));
    out.push(text(`${gid}-${key}`, t, { ...b, x, w }, { fontFamily: c.fontFamily, fontSize: fs, colour: c.colour, ...st }));
  };
  let top = box.y, bottom = box.y + box.h;
  if (c.title.trim()) { label('title', c.title, { x: box.x, y: top, w: box.w, h: fs * 1.6 }, { fontSize: fs * 1.25, fontWeight: 700, align: 'center' }); top += fs * 2; }
  const pie = c.chart === 'pie' || c.chart === 'doughnut';
  const slices = sliceColours(c);
  const entries = pie ? c.categories.map((name, i) => ({ name, colour: slices[i] })) : c.series.map((x) => ({ name: x.name, colour: x.colour }));
  if (c.legend && entries.length) {
    const lh = fs * 1.5, itemW = Math.min(box.w / entries.length, fs * 10);
    const startX = box.x + (box.w - itemW * entries.length) / 2;
    entries.forEach((e, i) => {
      const x = startX + itemW * i;
      out.push({ ...makeShape('rect', { x, y: bottom - lh + fs * 0.3, w: fs * 0.8, h: fs * 0.8 }, e.colour), id: `${gid}-lk${i}`, name: `Legend ${e.name}`, strokeWidth: 0, locked: true });
      label(`lt${i}`, e.name, { x: x + fs * 1.1, y: bottom - lh, w: itemW - fs * 1.3, h: lh }, { fontSize: fs * 0.9 });
    });
    bottom -= lh + fs * 0.4;
  }
  const area = { x: box.x, y: top, w: box.w, h: Math.max(10, bottom - top) };

  if (pie) {
    const vals = c.series[0].values.map((v) => Math.max(0, v));
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const d = Math.min(area.w, area.h);
    const pb = { x: area.x + (area.w - d) / 2, y: area.y + (area.h - d) / 2, w: d, h: d };
    let a = -Math.PI / 2;
    vals.forEach((v, i) => {
      if (v <= 0) return;
      const a1 = a + (v / total) * Math.PI * 2 - (vals.filter((x) => x > 0).length === 1 ? 1e-4 : 0);
      const path: PathNode = { id: `${gid}-s${i}`, name: c.categories[i] || `Slice ${i + 1}`, type: 'path', ...pb, rotation: 0, opacity: 1, points: slicePath(a, a1, c.chart === 'doughnut' ? 0.55 : 0), closed: true, fill: entries[i].colour, stroke: '#FFFFFF', strokeWidth: 1.5, locked: true };
      out.push(path);
      if (c.dataLabels) {
        const mid = (a + a1) / 2, r = c.chart === 'doughnut' ? 0.78 : 0.62;
        const cx = pb.x + d / 2 + (d / 2) * r * Math.cos(mid), cy = pb.y + d / 2 + (d / 2) * r * Math.sin(mid);
        const t = c.format === 'percent' ? formatNumber((v / total) * 100, 'percent') : formatNumber(v, c.format);
        label(`dl${i}`, t, { x: cx - fs * 3, y: cy - fs * 0.6, w: fs * 6, h: fs * 1.2 }, { align: 'center', fontWeight: 700, colour: textOn(entries[i].colour) });
      }
      a = a1;
    });
    return out;
  }

  const all = c.series.flatMap((x) => x.values);
  const sc = niceScale(Math.min(...all), Math.max(...all));
  const horizontal = c.chart === 'bar';
  const valueW = fs * (formatNumber(sc.hi, c.format).length * 0.62 + 1);
  const catW = horizontal ? Math.min(area.w * 0.3, fs * 0.6 * Math.max(...c.categories.map((x) => x.length), 3) + fs) : 0;
  const plot = horizontal
    ? { x: area.x + catW, y: area.y, w: Math.max(10, area.w - catW - fs), h: Math.max(10, area.h - fs * 1.6) }
    : { x: area.x + valueW, y: area.y + fs * 0.6, w: Math.max(10, area.w - valueW - fs * 0.5), h: Math.max(10, area.h - fs * 2.2) };
  const toV = (v: number) => (v - sc.lo) / (sc.hi - sc.lo);
  // Gridlines and value labels.
  for (let v = sc.lo, i = 0; v <= sc.hi + sc.step / 1e6 && i < 20; v += sc.step, i++) {
    const t = toV(v);
    if (horizontal) {
      const x = plot.x + plot.w * t;
      if (c.gridlines) out.push({ ...makeShape('rect', { x: x - 0.25, y: plot.y, w: 0.5, h: plot.h }, v === 0 ? '#9AA5B1' : '#D9DEE4'), id: `${gid}-g${i}`, name: 'Gridline', strokeWidth: 0, locked: true });
      label(`v${i}`, formatNumber(v, c.format), { x: x - fs * 3, y: plot.y + plot.h + fs * 0.2, w: fs * 6, h: fs * 1.2 }, { align: 'center', fontSize: fs * 0.85 });
    } else {
      const y = plot.y + plot.h * (1 - t);
      if (c.gridlines || v === 0) out.push({ ...makeShape('rect', { x: plot.x, y: y - 0.25, w: plot.w, h: 0.5 }, v === 0 ? '#9AA5B1' : '#D9DEE4'), id: `${gid}-g${i}`, name: 'Gridline', strokeWidth: 0, locked: true });
      label(`v${i}`, formatNumber(v, c.format), { x: area.x, y: y - fs * 0.6, w: valueW - fs * 0.4, h: fs * 1.2 }, { align: 'right', fontSize: fs * 0.85 });
    }
  }
  const nCat = Math.max(1, c.categories.length);
  const slot = (horizontal ? plot.h : plot.w) / nCat;
  c.categories.forEach((cat, i) => {
    if (horizontal) label(`c${i}`, cat, { x: area.x, y: plot.y + slot * i + slot / 2 - fs * 0.6, w: catW - fs * 0.4, h: fs * 1.2 }, { align: 'right', fontSize: fs * 0.9 });
    else label(`c${i}`, cat, { x: plot.x + slot * i, y: plot.y + plot.h + fs * 0.3, w: slot, h: fs * 1.2 }, { align: 'center', fontSize: fs * 0.9 });
  });
  const zero = toV(0);
  if (c.chart === 'column' || c.chart === 'bar') {
    const groupW = slot * 0.75, barW = groupW / Math.max(1, c.series.length);
    c.series.forEach((se, si) => se.values.forEach((v, i) => {
      const t = toV(v), a0 = Math.min(t, zero), a1 = Math.max(t, zero);
      const off = slot * i + (slot - groupW) / 2 + barW * si;
      const b = horizontal
        ? { x: plot.x + plot.w * a0, y: plot.y + off, w: Math.max(0.5, plot.w * (a1 - a0)), h: barW * 0.92 }
        : { x: plot.x + off, y: plot.y + plot.h * (1 - a1), w: barW * 0.92, h: Math.max(0.5, plot.h * (a1 - a0)) };
      out.push({ ...makeShape('rect', b, se.colour), id: `${gid}-b${si}-${i}`, name: `${se.name}: ${c.categories[i] ?? ''}`, strokeWidth: 0, locked: true });
      if (c.dataLabels) {
        const t2 = formatNumber(v, c.format);
        if (horizontal) label(`d${si}-${i}`, t2, { x: b.x + b.w + fs * 0.2, y: b.y + b.h / 2 - fs * 0.55, w: fs * 6, h: fs * 1.1 }, { fontSize: fs * 0.8 });
        else label(`d${si}-${i}`, t2, { x: b.x + b.w / 2 - fs * 3, y: b.y - fs * 1.2, w: fs * 6, h: fs * 1.1 }, { fontSize: fs * 0.8, align: 'center' });
      }
    }));
  } else {
    c.series.forEach((se, si) => {
      const pts = se.values.map((v, i) => ({ x: (slot * i + slot / 2) / plot.w, y: 1 - toV(v) }));
      if (!pts.length) return;
      if (c.chart === 'area') {
        const fill: PathNode = { id: `${gid}-a${si}`, name: `${se.name} area`, type: 'path', ...plot, rotation: 0, opacity: 0.35, closed: true, fill: se.colour, stroke: null, strokeWidth: 0, locked: true,
          points: [{ x: pts[0].x, y: 1 - zero }, ...pts, { x: pts[pts.length - 1].x, y: 1 - zero }] };
        out.push(fill);
      }
      out.push({ id: `${gid}-l${si}`, name: `${se.name} line`, type: 'path', ...plot, rotation: 0, opacity: 1, closed: false, fill: null, stroke: se.colour, strokeWidth: Math.max(1.5, fs * 0.18), points: pts, locked: true } as PathNode);
      pts.forEach((p, i) => {
        const cx = plot.x + p.x * plot.w, cy = plot.y + p.y * plot.h, r = Math.max(2, fs * 0.28);
        out.push({ ...makeShape('ellipse', { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, se.colour, '#FFFFFF'), id: `${gid}-m${si}-${i}`, name: 'Marker', strokeWidth: 1, locked: true });
        if (c.dataLabels) label(`d${si}-${i}`, formatNumber(se.values[i], c.format), { x: cx - fs * 3, y: cy - fs * 1.6, w: fs * 6, h: fs * 1.1 }, { fontSize: fs * 0.8, align: 'center' });
      });
    });
  }
  return out;
}

export const isDataBlock = (n: { type: string; data?: unknown }): n is GroupNode & { data: DataBlock } => n.type === 'group' && Boolean(n.data);

/** Draws a data block's children for its box. */
export function drawDataBlock(g: GroupNode & { data: DataBlock }, box: Box = g): GroupNode {
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const b = { x: r2(box.x), y: r2(box.y), w: r2(Math.max(20, box.w)), h: r2(Math.max(20, box.h)) };
  // An invisible frame keeps the group's box exactly the box it was drawn for (a chart's marks can fall short of it).
  const frame = { ...makeShape('rect', b, null, null), id: `${g.id}-frame`, name: 'Frame', strokeWidth: 0, locked: true };
  const children = g.data.kind === 'table' ? tableChildren(g.data, b, g.id) : g.data.kind === 'diagram' ? diagramChildren(g.data, b, g.id) : chartChildren(g.data, b, g.id);
  return { ...g, ...b, rotation: 0, children: [frame, ...children], data: { ...g.data, box: b } };
}
export function makeDataBlock(data: DataBlock, box: Box, name = data.kind === 'table' ? 'Table' : data.kind === 'diagram' ? 'Diagram' : 'Chart'): GroupNode {
  return drawDataBlock({ id: crypto.randomUUID(), name, type: 'group', x: box.x, y: box.y, w: box.w, h: box.h, rotation: 0, opacity: 1, children: [], data }, box);
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
/** Draws again any data block whose box has changed (it was moved or resized) or that has no children. */
export function refreshDataBlocks(nodes: DesignNode[]): DesignNode[] {
  let changed = false;
  const out = nodes.map((nd) => {
    if (nd.type !== 'group') return nd;
    if (!nd.data) {
      const kids = refreshDataBlocks(nd.children);
      if (kids === nd.children) return nd;
      changed = true; return { ...nd, children: kids };
    }
    const b = nd.data.box;
    if (b && near(b.x, nd.x) && near(b.y, nd.y) && near(b.w, nd.w) && near(b.h, nd.h) && nd.children.length) return nd;
    changed = true;
    return drawDataBlock(nd as GroupNode & { data: DataBlock });
  });
  return changed ? out : nodes;
}
