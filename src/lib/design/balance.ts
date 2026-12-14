/**
 * Visual balance and contrast checks for one artboard: where the visual weight sits,
 * how much breathing space there is, and whether each text box is readable against
 * what sits behind it (WCAG 2 contrast).
 */
import { contrastRatio } from '../brand/brandProfile';
import { nodeBounds, type Artboard, type Box, type DesignNode, type TextNode } from './model';

export interface BalanceIssue { level: 'problem' | 'warning' | 'info'; nodeId?: string; message: string }
export interface BalanceReport {
  /** Centre of visual weight, as a fraction of the artboard (0.5, 0.5 is the centre). */
  centroid: { x: number; y: number };
  /** Share of the visual weight in each quarter: top-left, top-right, bottom-left, bottom-right. */
  quadrants: [number, number, number, number];
  /** Fraction of the artboard (inside the safe area) left empty. */
  whitespace: number;
  verdict: string;
  score: number;
  issues: BalanceIssue[];
  texts: Array<{ nodeId: string; text: string; ratio: number | null; needed: number; against: string }>;
}

interface Flat { node: DesignNode; box: Box; index: number }
function flatten(nodes: DesignNode[], out: Flat[] = []): Flat[] {
  for (const n of nodes) {
    if (n.hidden) continue;
    if (n.type === 'group') flatten(n.children, out);
    else out.push({ node: n, box: nodeBounds(n), index: out.length });
  }
  return out;
}

const HEX = /^#[0-9a-f]{6}$/i;
const solid = (c: string | null | undefined): c is string => !!c && HEX.test(c);
const inside = (p: { x: number; y: number }, b: Box) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

function weightOf(f: Flat, bg: string): number {
  const area = Math.max(0, f.box.w * f.box.h);
  const n = f.node;
  const op = n.opacity ?? 1;
  if (n.type === 'image') return area * 0.55 * op;
  if (n.type === 'text') {
    const c = solid(n.colour) ? (contrastRatio(n.colour, bg) - 1) / 20 : 0.5;
    return area * (0.25 + 0.35 * (n.fontWeight / 900)) * (0.4 + c) * op;
  }
  const fill = 'fill' in n ? n.fill : null;
  const stroke = 'stroke' in n ? n.stroke : null;
  if (solid(fill)) return area * (0.15 + (contrastRatio(fill, bg) - 1) / 20) * op;
  if (solid(stroke)) return area * 0.08 * op;
  return 0;
}

/** The colour directly behind the middle of a text box, or null when it is a picture. */
function backdropOf(flat: Flat[], t: Flat, artBg: string): { colour: string | null; label: string } {
  const c = { x: t.box.x + t.box.w / 2, y: t.box.y + t.box.h / 2 };
  for (let i = t.index - 1; i >= 0; i--) {
    const f = flat[i]; const n = f.node;
    if (!inside(c, f.box) || n.type === 'text') continue;
    if (n.type === 'image') return { colour: null, label: 'a picture' };
    if (n.type === 'rect' || n.type === 'ellipse' || n.type === 'polygon' || n.type === 'star' || n.type === 'path') {
      if (solid(n.fill) && (n.opacity ?? 1) >= 0.9) return { colour: n.fill, label: `${n.name} (${n.fill.toUpperCase()})` };
    }
  }
  return { colour: artBg, label: `the background (${artBg.toUpperCase()})` };
}

const isLarge = (t: TextNode) => t.fontSize >= 18 || (t.fontSize >= 14 && t.fontWeight >= 700);

export function analyseBalance(a: Artboard): BalanceReport {
  const bg = solid(a.background) ? a.background : '#FFFFFF';
  const flat = flatten(a.children);
  const issues: BalanceIssue[] = [];
  let total = 0; let sx = 0; let sy = 0; const q: [number, number, number, number] = [0, 0, 0, 0];
  for (const f of flat) {
    const w = weightOf(f, bg);
    if (w <= 0) continue;
    // Clip to the artboard so bleed artwork doesn't skew the result.
    const x0 = Math.max(0, f.box.x); const y0 = Math.max(0, f.box.y);
    const x1 = Math.min(a.w, f.box.x + f.box.w); const y1 = Math.min(a.h, f.box.y + f.box.h);
    if (x1 <= x0 || y1 <= y0) continue;
    const k = ((x1 - x0) * (y1 - y0)) / Math.max(1, f.box.w * f.box.h);
    const ww = w * k; const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
    total += ww; sx += cx * ww; sy += cy * ww;
    // Split the weight between quarters by overlap area.
    const quads: Box[] = [{ x: 0, y: 0, w: a.w / 2, h: a.h / 2 }, { x: a.w / 2, y: 0, w: a.w / 2, h: a.h / 2 }, { x: 0, y: a.h / 2, w: a.w / 2, h: a.h / 2 }, { x: a.w / 2, y: a.h / 2, w: a.w / 2, h: a.h / 2 }];
    quads.forEach((qb, i) => {
      const ox = Math.max(0, Math.min(x1, qb.x + qb.w) - Math.max(x0, qb.x)); const oy = Math.max(0, Math.min(y1, qb.y + qb.h) - Math.max(y0, qb.y));
      q[i] += ww * ((ox * oy) / Math.max(1e-9, (x1 - x0) * (y1 - y0)));
    });
  }
  const centroid = total > 0 ? { x: sx / total / a.w, y: sy / total / a.h } : { x: 0.5, y: 0.5 };
  const quadrants = (total > 0 ? q.map((v) => v / total) : [0.25, 0.25, 0.25, 0.25]) as BalanceReport['quadrants'];

  // Whitespace: sample the safe area on a grid. Full-bleed background panels don't count as content.
  const safe = a.safe || 0; const N = 48; let used = 0; let samples = 0;
  const content = flat.filter((f) => !(f.box.w >= a.w * 0.95 && f.box.h >= a.h * 0.95));
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const p = { x: safe + ((a.w - 2 * safe) * (i + 0.5)) / N, y: safe + ((a.h - 2 * safe) * (j + 0.5)) / N };
    samples++; if (content.some((f) => inside(p, f.box))) used++;
  }
  const whitespace = samples ? 1 - used / samples : 1;

  const dx = centroid.x - 0.5; const dy = centroid.y - 0.5;
  const off = Math.hypot(dx, dy);
  const side = [Math.abs(dx) > 0.06 ? (dx < 0 ? 'left' : 'right') : '', Math.abs(dy) > 0.06 ? (dy < 0 ? 'top' : 'bottom') : ''].filter(Boolean).join(' and ');
  let verdict: string;
  if (!flat.length) verdict = 'The artboard is empty.';
  else if (off < 0.07) verdict = 'Well balanced: the visual weight sits close to the centre.';
  else if (off < 0.16) verdict = `Slightly heavy to the ${side}. That can be deliberate; otherwise move or enlarge something on the opposite side.`;
  else verdict = `Heavy to the ${side}. Balance it with a larger or darker element on the opposite side, or centre the main group.`;
  if (flat.length && off >= 0.16) issues.push({ level: 'warning', message: verdict });
  if (flat.length && whitespace < 0.2) issues.push({ level: 'warning', message: `Crowded: only ${Math.round(whitespace * 100)}% of the safe area is empty. Remove or shrink something to give the content room.` });
  else if (flat.length && whitespace > 0.85) issues.push({ level: 'info', message: `Very open: ${Math.round(whitespace * 100)}% of the safe area is empty. Fine for a minimal look; otherwise enlarge the main element.` });

  const texts: BalanceReport['texts'] = [];
  for (const f of flat) {
    if (f.node.type !== 'text' || !f.node.text.trim()) continue;
    const t = f.node; const needed = isLarge(t) ? 3 : 4.5;
    const back = backdropOf(flat, f, bg);
    const ratio = back.colour && solid(t.colour) ? contrastRatio(t.colour, back.colour) : null;
    const short = t.text.replace(/\s+/g, ' ').slice(0, 40);
    texts.push({ nodeId: t.id, text: short, ratio, needed, against: back.label });
    if (ratio === null) issues.push({ level: 'info', nodeId: t.id, message: `“${short}” is over ${back.label}; check it is readable by eye, or put a solid panel behind it.` });
    else if (ratio < needed) issues.push({ level: ratio < needed - 1.5 ? 'problem' : 'warning', nodeId: t.id, message: `“${short}” has contrast ${ratio.toFixed(1)}:1 against ${back.label}; ${isLarge(t) ? 'large' : 'body'} text needs at least ${needed}:1.` });
    if (t.fontSize < 6) issues.push({ level: 'warning', nodeId: t.id, message: `“${short}” is ${t.fontSize} pt, which is hard to read in print.` });
  }
  for (const f of flat) {
    if (f.node.type === 'text' && f.node.text.trim() && safe > 0 && (f.box.x < safe || f.box.y < safe || f.box.x + f.box.w > a.w - safe || f.box.y + f.box.h > a.h - safe) && f.box.x < a.w && f.box.y < a.h) {
      issues.push({ level: 'warning', nodeId: f.node.id, message: `“${f.node.text.slice(0, 30)}” runs outside the safe area and could be trimmed.` });
    }
  }
  const problems = issues.filter((i) => i.level === 'problem').length; const warnings = issues.filter((i) => i.level === 'warning').length;
  const score = Math.max(0, Math.round(100 - off * 160 - problems * 15 - warnings * 6 - (whitespace < 0.2 ? 10 : 0)));
  return { centroid, quadrants, whitespace, verdict, score, issues, texts };
}
