/**
 * SmartArt (Insert ▸ SmartArt): a list of items, one per line, drawn as a
 * diagram. Indent a line (two spaces or a tab) to make it a sub-item:
 * a child box in a Hierarchy, a bullet under its box in the other layouts.
 * Kept as a description and drawn as SVG, like shapes and charts.
 */
import { FONT, esc, wrapLines, type Measure } from './drawingText';

export type SmartArtLayout = 'list' | 'process' | 'cycle' | 'hierarchy' | 'relationship' | 'matrix' | 'pyramid' | 'timeline';

export interface SmartArtDrawing {
  kind: 'smartart';
  layout: SmartArtLayout;
  /** One item per line; leading spaces (two per level) or tabs make sub-items. */
  items: string[];
  /** The main colour; boxes use it and lighter shades of it. */
  color: string;
}

export const SMART_ART_LAYOUTS: Array<{ layout: SmartArtLayout; label: string; hint: string; sample: string[] }> = [
  { layout: 'list', label: 'List', hint: 'Blocks of information, one under another', sample: ['First point', '  Detail', 'Second point', '  Detail', 'Third point'] },
  { layout: 'process', label: 'Process', hint: 'Steps in order, left to right', sample: ['Plan', 'Build', 'Test', 'Launch'] },
  { layout: 'cycle', label: 'Cycle', hint: 'Stages that repeat', sample: ['Plan', 'Do', 'Check', 'Act'] },
  { layout: 'hierarchy', label: 'Hierarchy', hint: 'An organisation chart or decision tree', sample: ['Director', '  Manager', '    Team A', '    Team B', '  Manager', '    Team C'] },
  { layout: 'relationship', label: 'Relationship', hint: 'Overlapping ideas (Venn)', sample: ['People', 'Process', 'Technology'] },
  { layout: 'matrix', label: 'Matrix', hint: 'Four parts of a whole', sample: ['Strengths', 'Weaknesses', 'Opportunities', 'Threats'] },
  { layout: 'pyramid', label: 'Pyramid', hint: 'Levels that build on each other', sample: ['Vision', 'Strategy', 'Operations'] },
  { layout: 'timeline', label: 'Timeline', hint: 'Events in time order', sample: ['Jan 2026', '  Kick-off', 'Apr 2026', '  Beta', 'Sep 2026', '  Launch'] },
];

const COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_ITEMS = 24;

export function defaultSmartArt(layout: SmartArtLayout = 'list'): SmartArtDrawing {
  const entry = SMART_ART_LAYOUTS.find((l) => l.layout === layout) ?? SMART_ART_LAYOUTS[0];
  return { kind: 'smartart', layout: entry.layout, items: [...entry.sample], color: '#4472C4' };
}

export function normalizeSmartArt(d: Record<string, unknown>): SmartArtDrawing {
  const layout = SMART_ART_LAYOUTS.some((l) => l.layout === d.layout) ? (d.layout as SmartArtLayout) : 'list';
  const items = Array.isArray(d.items)
    ? d.items.filter((x): x is string => typeof x === 'string').slice(0, MAX_ITEMS).map((x) => x.replace(/[\r\n]/g, ' ').slice(0, 200))
    : [];
  return {
    kind: 'smartart',
    layout,
    items: items.some((x) => x.trim()) ? items : defaultSmartArt(layout).items,
    color: typeof d.color === 'string' && COLOR.test(d.color) ? d.color : '#4472C4',
  };
}

export interface Item { text: string; level: number }

/** Lines with their indent level; blank lines are dropped. */
export function parseItems(items: string[]): Item[] {
  return items.flatMap((line) => {
    if (!line.trim()) return [];
    const lead = /^[ \t]*/.exec(line)![0];
    const level = [...lead].reduce((n, c) => n + (c === '\t' ? 2 : 1), 0) >> 1;
    return [{ text: line.trim(), level }];
  });
}

/** Top-level items with the sub-items under each. */
export function groupItems(items: string[]): Array<{ text: string; children: string[] }> {
  const groups: Array<{ text: string; children: string[] }> = [];
  for (const it of parseItems(items)) {
    if (it.level === 0 || !groups.length) groups.push({ text: it.text, children: [] });
    else groups[groups.length - 1].children.push(it.text);
  }
  return groups;
}

export interface TreeNode { text: string; children: TreeNode[] }

/** The items as a tree (Hierarchy). A line indented deeper than the one before is its child. */
export function itemTree(items: string[]): TreeNode[] {
  const roots: TreeNode[] = [];
  const stack: Array<{ node: TreeNode; level: number }> = [];
  for (const it of parseItems(items)) {
    const node: TreeNode = { text: it.text, children: [] };
    while (stack.length && stack[stack.length - 1].level >= it.level) stack.pop();
    if (stack.length) stack[stack.length - 1].node.children.push(node);
    else roots.push(node);
    stack.push({ node, level: it.level });
  }
  return roots;
}

export function smartArtAltText(d: SmartArtDrawing): string {
  const label = SMART_ART_LAYOUTS.find((l) => l.layout === d.layout)?.label ?? 'SmartArt';
  const groups = groupItems(d.items);
  return `${label} diagram: ${groups.map((g) => (g.children.length ? `${g.text} (${g.children.join(', ')})` : g.text)).join('; ')}`.slice(0, 900);
}

// ── Drawing ─────────────────────────────────────────────────────────────

/** Mix a colour with white (amount 0..1). */
export function tint(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount).toString(16).padStart(2, '0');
  return `#${mix((n >> 16) & 255)}${mix((n >> 8) & 255)}${mix(n & 255)}`.toUpperCase();
}

const r1 = (n: number) => n.toFixed(1);

/** Text fitted into a box: wrapped, and shrunk until it fits. */
function fitText(lines: string[], x: number, y: number, w: number, h: number, color: string, measure: Measure, opts: { size?: number; bold?: boolean; align?: 'middle' | 'start' } = {}): string {
  if (w < 4 || h < 4) return '';
  const bold = opts.bold ?? true;
  let size = opts.size ?? 16;
  let wrapped: string[] = [];
  for (; size >= 7; size -= 1) {
    wrapped = lines.flatMap((l) => wrapLines(l, w, size, bold, measure));
    if (wrapped.length * size * 1.2 <= h && wrapped.every((l) => measure(l, size, bold) <= w + 1)) break;
  }
  size = Math.max(7, size);
  const lineH = size * 1.2;
  const startY = y + (h - wrapped.length * lineH) / 2 + size * 0.95;
  const anchor = opts.align ?? 'middle';
  const tx = anchor === 'start' ? x : x + w / 2;
  const spans = wrapped.map((l, k) => `<tspan x="${r1(tx)}" y="${r1(startY + k * lineH)}">${esc(l) || ' '}</tspan>`).join('');
  return `<text font-family="${FONT}" font-size="${size}" ${bold ? 'font-weight="bold" ' : ''}fill="${color}" text-anchor="${anchor}" xml:space="preserve">${spans}</text>`;
}

const box = (x: number, y: number, w: number, h: number, fill: string, stroke = '#FFFFFF', rx = 6) =>
  `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(0, w))}" height="${r1(Math.max(0, h))}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`;

function list(d: SmartArtDrawing, w: number, h: number, m: Measure): string {
  const groups = groupItems(d.items);
  const units = groups.reduce((n, g) => n + 1 + (g.children.length ? 0.35 + g.children.length * 0.55 : 0), 0);
  const gap = 6;
  const unit = Math.max(8, (h - gap * (groups.length - 1)) / Math.max(1, units));
  let y = 0;
  const out: string[] = [];
  for (const g of groups) {
    out.push(box(2, y, w - 4, unit, d.color), fitText([g.text], 14, y + 2, w - 28, unit - 4, '#FFFFFF', m, { size: 18, align: 'start' }));
    y += unit;
    if (g.children.length) {
      const ch = unit * (0.35 + g.children.length * 0.55);
      out.push(`<rect x="${r1(14)}" y="${r1(y - 2)}" width="${r1(w - 28)}" height="${r1(ch)}" fill="${tint(d.color, 0.82)}" stroke="${tint(d.color, 0.5)}"/>`);
      out.push(fitText(g.children.map((c) => `• ${c}`), 26, y + 2, w - 52, ch - 6, '#262626', m, { size: 14, bold: false, align: 'start' }));
      y += ch;
    }
    y += gap;
  }
  return out.join('');
}

function process(d: SmartArtDrawing, w: number, h: number, m: Measure): string {
  const groups = groupItems(d.items);
  const n = Math.max(1, groups.length);
  const arrow = Math.min(28, w / n * 0.22);
  const bw = (w - arrow * (n - 1) - 4) / n;
  const bh = Math.min(h - 4, bw * 0.9);
  const y = (h - bh) / 2;
  return groups.map((g, k) => {
    const x = 2 + k * (bw + arrow);
    const shape = box(x, y, bw, bh, k % 2 ? tint(d.color, 0.15) : d.color);
    const text = fitText(g.children.length ? [g.text, ...g.children.map((c) => `• ${c}`)] : [g.text], x + 6, y + 4, bw - 12, bh - 8, '#FFFFFF', m, { size: 18 });
    const ax = x + bw + arrow * 0.18;
    const aw = arrow * 0.64;
    const cy = h / 2;
    const next = k < n - 1 ? `<path d="M${r1(ax)},${r1(cy - aw * 0.35)} H${r1(ax + aw * 0.5)} V${r1(cy - aw * 0.7)} L${r1(ax + aw)},${r1(cy)} L${r1(ax + aw * 0.5)},${r1(cy + aw * 0.7)} V${r1(cy + aw * 0.35)} H${r1(ax)} Z" fill="${tint(d.color, 0.55)}"/>` : '';
    return shape + text + next;
  }).join('');
}

function cycle(d: SmartArtDrawing, w: number, h: number, m: Measure): string {
  const groups = groupItems(d.items);
  const n = Math.max(1, groups.length);
  const size = Math.min(w, h);
  const r = Math.max(14, Math.min(size * 0.17, (Math.PI * size * 0.35) / n * 0.42));
  const R = size / 2 - r - 4;
  const cx = w / 2;
  const cy = h / 2;
  const angle = (k: number) => -Math.PI / 2 + (k * 2 * Math.PI) / n;
  const out: string[] = [`<defs><marker id="kw-cyc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 Z" fill="${tint(d.color, 0.45)}"/></marker></defs>`];
  if (n > 1) {
    // Arcs between the circles, along the big circle.
    const gapA = Math.asin(Math.min(1, (r + 6) / R));
    for (let k = 0; k < n; k++) {
      const a0 = angle(k) + gapA;
      const a1 = angle(k + 1) - gapA;
      if (a1 <= a0) continue;
      out.push(`<path d="M${r1(cx + R * Math.cos(a0))},${r1(cy + R * Math.sin(a0))} A${r1(R)},${r1(R)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${r1(cx + R * Math.cos(a1))},${r1(cy + R * Math.sin(a1))}" fill="none" stroke="${tint(d.color, 0.45)}" stroke-width="3" marker-end="url(#kw-cyc)"/>`);
    }
  }
  groups.forEach((g, k) => {
    const x = n === 1 ? cx : cx + R * Math.cos(angle(k));
    const y = n === 1 ? cy : cy + R * Math.sin(angle(k));
    out.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${d.color}" stroke="#FFFFFF" stroke-width="1.5"/>`);
    out.push(fitText([g.text], x - r * 0.72, y - r * 0.6, r * 1.44, r * 1.2, '#FFFFFF', m, { size: 16 }));
  });
  return out.join('');
}

function hierarchy(d: SmartArtDrawing, w: number, h: number, m: Measure): string {
  const roots = itemTree(d.items);
  const leaves = (n: TreeNode): number => (n.children.length ? n.children.reduce((s, c) => s + leaves(c), 0) : 1);
  const depth = (n: TreeNode): number => 1 + Math.max(0, ...n.children.map(depth));
  const total = roots.reduce((s, r) => s + leaves(r), 0) || 1;
  const levels = Math.max(1, ...roots.map(depth));
  const slotW = w / total;
  const rowH = h / levels;
  const bw = Math.min(slotW * 0.88, 180);
  const bh = Math.min(rowH * 0.62, 70);
  const out: string[] = [];
  const lines: string[] = [];
  const place = (node: TreeNode, firstLeaf: number, level: number): number => {
    const span = leaves(node);
    const x = (firstLeaf + span / 2) * slotW;
    const y = level * rowH + (rowH - bh) / 2;
    out.push(box(x - bw / 2, y, bw, bh, level === 0 ? d.color : tint(d.color, Math.min(0.6, level * 0.2))));
    out.push(fitText([node.text], x - bw / 2 + 4, y + 3, bw - 8, bh - 6, level >= 3 ? '#262626' : '#FFFFFF', m, { size: 16 }));
    let next = firstLeaf;
    const midY = y + bh + (rowH - bh) / 2;
    for (const child of node.children) {
      const childX = (next + leaves(child) / 2) * slotW;
      const childTop = (level + 1) * rowH + (rowH - bh) / 2;
      lines.push(`M${r1(x)},${r1(y + bh)} V${r1(midY)} H${r1(childX)} V${r1(childTop)}`);
      next += leaves(child);
    }
    next = firstLeaf;
    for (const child of node.children) next += place(child, next, level + 1);
    return span;
  };
  let first = 0;
  for (const root of roots) first += place(root, first, 0);
  return `<path d="${lines.join(' ')}" fill="none" stroke="${tint(d.color, 0.3)}" stroke-width="1.5"/>${out.join('')}`;
}

function relationship(d: SmartArtDrawing, w: number, h: number, m: Measure): string {
  const groups = groupItems(d.items).slice(0, 6);
  const n = Math.max(1, groups.length);
  // Circles in a row, each overlapping the next by a third.
  const r = Math.min(h / 2 - 2, (w - 4) / (2 + (n - 1) * 1.35));
  const totalW = 2 * r + (n - 1) * r * 1.35;
  const startX = (w - totalW) / 2 + r;
  return groups.map((g, k) => {
    const x = startX + k * r * 1.35;
    const color = k % 2 ? tint(d.color, 0.35) : d.color;
    return `<circle cx="${r1(x)}" cy="${r1(h / 2)}" r="${r1(r)}" fill="${color}" fill-opacity="0.6" stroke="#FFFFFF" stroke-width="1.5"/>`
      + fitText([g.text], x - r * 0.5, h / 2 - r * 0.45, r, r * 0.9, '#262626', m, { size: 16 });
  }).join('');
}

function matrix(d: SmartArtDrawing, w: number, h: number, m: Measure): string {
  const groups = groupItems(d.items).slice(0, 4);
  while (groups.length < 4) groups.push({ text: '', children: [] });
  const gap = 4;
  const cw = (w - gap) / 2;
  const ch = (h - gap) / 2;
  return groups.map((g, k) => {
    const x = (k % 2) * (cw + gap);
    const y = Math.floor(k / 2) * (ch + gap);
    const fill = [d.color, tint(d.color, 0.2), tint(d.color, 0.35), tint(d.color, 0.5)][k];
    const lines = g.children.length ? [g.text, ...g.children.map((c) => `• ${c}`)] : [g.text];
    return box(x, y, cw, ch, fill) + fitText(lines, x + 8, y + 6, cw - 16, ch - 12, '#FFFFFF', m, { size: 18 });
  }).join('');
}

function pyramid(d: SmartArtDrawing, w: number, h: number, m: Measure): string {
  const groups = groupItems(d.items);
  const n = Math.max(1, groups.length);
  const gap = 3;
  const bandH = (h - gap * (n - 1)) / n;
  const halfAt = (y: number) => (w / 2) * (y / h);
  return groups.map((g, k) => {
    const top = k * (bandH + gap);
    const bottom = top + bandH;
    const cx = w / 2;
    const pts = k === 0
      ? `${r1(cx)},${r1(top)} ${r1(cx + halfAt(bottom))},${r1(bottom)} ${r1(cx - halfAt(bottom))},${r1(bottom)}`
      : `${r1(cx - halfAt(top))},${r1(top)} ${r1(cx + halfAt(top))},${r1(top)} ${r1(cx + halfAt(bottom))},${r1(bottom)} ${r1(cx - halfAt(bottom))},${r1(bottom)}`;
    const inner = halfAt(top + bandH * (k === 0 ? 0.75 : 0.5)) * 1.3;
    return `<polygon points="${pts}" fill="${tint(d.color, Math.min(0.6, k * (0.6 / n)))}" stroke="#FFFFFF" stroke-width="1.5"/>`
      + fitText([g.text], cx - inner / 2, top + (k === 0 ? bandH * 0.45 : 3), inner, k === 0 ? bandH * 0.5 : bandH - 6, '#FFFFFF', m, { size: 16 });
  }).join('');
}

function timeline(d: SmartArtDrawing, w: number, h: number, m: Measure): string {
  const groups = groupItems(d.items);
  const n = Math.max(1, groups.length);
  const y = h / 2;
  const slot = (w - 8) / n;
  const out = [`<line x1="4" y1="${r1(y)}" x2="${r1(w - 4)}" y2="${r1(y)}" stroke="${tint(d.color, 0.4)}" stroke-width="4" stroke-linecap="round"/>`];
  groups.forEach((g, k) => {
    const x = 4 + slot * (k + 0.5);
    const above = k % 2 === 0;
    out.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="7" fill="${d.color}" stroke="#FFFFFF" stroke-width="2"/>`);
    const th = y - 14;
    const ty = above ? 4 : y + 10;
    out.push(fitText([g.text], x - slot * 0.48, above ? ty : ty, slot * 0.96, Math.min(24, th / 2), d.color, m, { size: 15 }));
    if (g.children.length) out.push(fitText(g.children, x - slot * 0.48, above ? ty + Math.min(24, th / 2) : ty + Math.min(24, th / 2), slot * 0.96, th - Math.min(24, th / 2), '#404040', m, { size: 13, bold: false }));
  });
  return out.join('');
}

export function smartArtBody(d: SmartArtDrawing, w: number, h: number, measure: Measure): string {
  switch (d.layout) {
    case 'process': return process(d, w, h, measure);
    case 'cycle': return cycle(d, w, h, measure);
    case 'hierarchy': return hierarchy(d, w, h, measure);
    case 'relationship': return relationship(d, w, h, measure);
    case 'matrix': return matrix(d, w, h, measure);
    case 'pyramid': return pyramid(d, w, h, measure);
    case 'timeline': return timeline(d, w, h, measure);
    default: return list(d, w, h, measure);
  }
}
