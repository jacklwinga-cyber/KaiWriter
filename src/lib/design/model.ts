/**
 * The design canvas document: artboards holding shapes, paths, text, images and groups.
 * All lengths are in points (1/72 inch). Positions are relative to their artboard; a
 * node rotates about its own centre. Group children keep artboard coordinates.
 */
import { newId } from '../brand/brandProfile';
import type { BlendMode, Effect, LabelColour, Paint, StrokeAlign, StrokeCap, StrokeJoin } from './style';
import { scaleRunSizes } from './richText';

export const PT_PER_MM = 72 / 25.4;
export const PT_PER_IN = 72;
export const PT_PER_PX = 0.75;
export type Unit = 'mm' | 'px' | 'in' | 'pt';
export const UNIT_PT: Record<Unit, number> = { mm: PT_PER_MM, px: PT_PER_PX, in: PT_PER_IN, pt: 1 };

export interface Box { x: number; y: number; w: number; h: number }
export interface PathPoint { x: number; y: number; in?: { x: number; y: number }; out?: { x: number; y: number } }
interface NodeBase extends Box {
  id: string;
  name: string;
  rotation: number;
  opacity: number;
  hidden?: boolean;
  locked?: boolean;
  /** KaiStudio (schema 2): blend mode, non-destructive effects and a layer colour label. */
  blend?: BlendMode;
  effects?: Effect[];
  label?: LabelColour;
}
/** Paint and stroke style shared by shapes and paths (schema 2 fields are optional). */
interface Painted {
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  /** A gradient or colour field drawn instead of the flat fill / stroke colour. */
  fillPaint?: Paint;
  strokePaint?: Paint;
  strokeCap?: StrokeCap;
  strokeJoin?: StrokeJoin;
  strokeAlign?: StrokeAlign;
  dash?: number[];
}
export interface SubPath { points: PathPoint[]; closed: boolean }
export interface ShapeNode extends NodeBase, Painted {
  type: 'rect' | 'ellipse' | 'polygon' | 'star' | 'line';
  radius?: number;
  sides?: number;
  innerRatio?: number;
}
export interface PathNode extends NodeBase, Painted {
  type: 'path';
  /** Points in 0–1 of the node's box, so resizing only changes w and h. */
  points: PathPoint[];
  closed: boolean;
  /** Further outlines of a compound path (holes, separate parts), in the same 0–1 space. */
  subpaths?: SubPath[];
  fillRule?: 'nonzero' | 'evenodd';
}
export type TextAlign = 'left' | 'center' | 'right' | 'justify';
export interface TextNode extends NodeBase {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  underline: boolean;
  letterSpacing: number;
  lineHeight: number;
  align: TextAlign;
  colour: string;
  transform: 'none' | 'uppercase';
  /** KaiStudio: gradient text, text along a curve, vertical text and fitting the font size to the box. */
  fillPaint?: Paint;
  textPath?: TextPathSpec;
  vertical?: boolean;
  autoFit?: boolean;
  /** Mixed styles: character ranges in bold, italic, underline or another colour (see richText.ts). */
  runs?: import('./richText').TextRun[];
  /** Every paragraph is a list item; leading tabs nest it (up to 4 levels). */
  list?: 'bullet' | 'number';
}
/** Text along a curve: an arc (bend −100…100), round a circle (start angle in degrees) or a custom path (0–1 of the box). */
export interface TextPathSpec { kind: 'arc' | 'circle' | 'custom'; bend: number; points?: PathPoint[]; closed?: boolean }
export interface ImageNode extends NodeBase {
  type: 'image';
  /** A PNG/JPEG/WebP data URL, or an SVG data URL made from a cleaned SVG. */
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  fit: 'fill' | 'contain' | 'cover';
  /** A description for screen readers and exported files. */
  alt?: string;
  /** Decoration only: screen readers skip it, and the accessibility check does not ask for a description. */
  decorative?: boolean;
}
export interface GroupNode extends NodeBase {
  type: 'group';
  children: DesignNode[];
  /** 'clip': the top child's outline clips the rest; 'mask': its brightness masks them. */
  clip?: 'clip' | 'mask';
  /** Layers panel: shown open or closed. */
  collapsed?: boolean;
  /** A top-level layer (Sky, Mountains…) rather than an ordinary group. */
  layer?: boolean;
  /** A table or chart: the children are drawn from this data (see dataBlock.ts). */
  data?: import('./dataBlock').DataBlock;
  /**
   * A reusable component: the master holds the artwork; linked instances are redrawn from it
   * whenever it changes (hash is the master content the instance was last drawn from).
   */
  component?: { id: string; name: string; master: boolean; hash?: string };
}
export type DesignNode = ShapeNode | PathNode | TextNode | ImageNode | GroupNode;
export type NodeType = DesignNode['type'];

export interface Artboard {
  id: string;
  name: string;
  /** Position on the canvas, for showing several artboards side by side. */
  x: number;
  y: number;
  w: number;
  h: number;
  background: string | null;
  unit: Unit;
  bleed: number;
  safe: number;
  /** Ruler guides the person dragged out, in points from the artboard's top-left. */
  guides?: RulerGuide[];
  children: DesignNode[];
}
/** A guide dragged out of a ruler: x is a vertical line, y a horizontal one. */
export interface RulerGuide { axis: 'x' | 'y'; at: number }
export interface Design {
  format: 'kaiwriter-design';
  /** 1: Design canvas. 2: KaiStudio (gradients, effects, masks, compound paths). Older files are upgraded on open. */
  version: 1 | 2;
  id: string;
  name: string;
  brandId: string | null;
  createdAt: number;
  updatedAt: number;
  artboards: Artboard[];
  /** KaiStudio projects: an optional folder name and a small preview picture. */
  folder?: string;
  thumb?: string;
}

export interface ArtboardPreset { id: string; label: string; w: number; h: number; unit: Unit; bleed?: number; group: string }
const mm = (n: number) => n * PT_PER_MM;
const px = (n: number) => n * PT_PER_PX;
export const ARTBOARD_PRESETS: ArtboardPreset[] = [
  { id: 'a4', label: 'A4 portrait', w: mm(210), h: mm(297), unit: 'mm', bleed: mm(3), group: 'Print' },
  { id: 'a4l', label: 'A4 landscape', w: mm(297), h: mm(210), unit: 'mm', bleed: mm(3), group: 'Print' },
  { id: 'a5', label: 'A5 flyer', w: mm(148), h: mm(210), unit: 'mm', bleed: mm(3), group: 'Print' },
  { id: 'a3', label: 'A3 poster', w: mm(297), h: mm(420), unit: 'mm', bleed: mm(3), group: 'Print' },
  { id: 'letter', label: 'US Letter', w: 612, h: 792, unit: 'in', bleed: 9, group: 'Print' },
  { id: 'card', label: 'Business card (85 × 55 mm)', w: mm(85), h: mm(55), unit: 'mm', bleed: mm(3), group: 'Print' },
  { id: 'card-us', label: 'Business card (3.5 × 2 in)', w: 252, h: 144, unit: 'in', bleed: 9, group: 'Print' },
  { id: 'dl', label: 'DL compliments slip', w: mm(210), h: mm(99), unit: 'mm', bleed: mm(3), group: 'Print' },
  { id: 'env-dl', label: 'DL envelope', w: mm(220), h: mm(110), unit: 'mm', group: 'Print' },
  { id: 'ig', label: 'Instagram post (1080 × 1080)', w: px(1080), h: px(1080), unit: 'px', group: 'Social' },
  { id: 'ig-p', label: 'Instagram portrait (1080 × 1350)', w: px(1080), h: px(1350), unit: 'px', group: 'Social' },
  { id: 'story', label: 'Story / Reel (1080 × 1920)', w: px(1080), h: px(1920), unit: 'px', group: 'Social' },
  { id: 'li', label: 'LinkedIn post (1200 × 627)', w: px(1200), h: px(627), unit: 'px', group: 'Social' },
  { id: 'li-cover', label: 'LinkedIn cover (1584 × 396)', w: px(1584), h: px(396), unit: 'px', group: 'Social' },
  { id: 'x', label: 'X post (1600 × 900)', w: px(1600), h: px(900), unit: 'px', group: 'Social' },
  { id: 'fb-cover', label: 'Facebook cover (851 × 315)', w: px(851), h: px(315), unit: 'px', group: 'Social' },
  { id: 'yt', label: 'YouTube thumbnail (1280 × 720)', w: px(1280), h: px(720), unit: 'px', group: 'Social' },
  { id: 'profile', label: 'Profile image (800 × 800)', w: px(800), h: px(800), unit: 'px', group: 'Social' },
  { id: 'banner', label: 'Web banner (728 × 90)', w: px(728), h: px(90), unit: 'px', group: 'Web' },
  { id: 'mrec', label: 'Web banner (300 × 250)', w: px(300), h: px(250), unit: 'px', group: 'Web' },
  { id: 'email', label: 'E-mail header (600 × 200)', w: px(600), h: px(200), unit: 'px', group: 'Web' },
  { id: 'slide', label: 'Presentation (1920 × 1080)', w: px(1920), h: px(1080), unit: 'px', group: 'Web' },
  { id: 'icon', label: 'App icon (1024 × 1024)', w: px(1024), h: px(1024), unit: 'px', group: 'Web' },
];

export function newArtboard(preset: ArtboardPreset = ARTBOARD_PRESETS[0], name = preset.label, x = 0): Artboard {
  return { id: newId(), name, x, y: 0, w: preset.w, h: preset.h, background: '#FFFFFF', unit: preset.unit, bleed: preset.bleed ?? 0, safe: preset.unit === 'px' ? 0 : mm(5), children: [] };
}
export function newDesign(name = 'Untitled design', brandId: string | null = null, preset?: ArtboardPreset): Design {
  const now = Date.now();
  return { format: 'kaiwriter-design', version: 2, id: newId(), name, brandId, createdAt: now, updatedAt: now, artboards: [newArtboard(preset)] };
}
/** The x position for a new artboard to the right of the others. */
export function nextArtboardX(d: Design): number {
  return d.artboards.reduce((m, a) => Math.max(m, a.x + a.w + 60), 0);
}

const base = (name: string, box: Box): Omit<NodeBase, never> => ({ id: newId(), name, rotation: 0, opacity: 1, ...box });
export function makeShape(type: ShapeNode['type'], box: Box, fill: string | null = '#4472C4', stroke: string | null = null): ShapeNode {
  const names: Record<ShapeNode['type'], string> = { rect: 'Rectangle', ellipse: 'Ellipse', polygon: 'Polygon', star: 'Star', line: 'Line' };
  return {
    ...base(names[type], box), type,
    fill: type === 'line' ? null : fill, stroke: type === 'line' ? stroke ?? '#1F2937' : stroke, strokeWidth: type === 'line' ? 2 : stroke ? 1 : 0,
    ...(type === 'rect' ? { radius: 0 } : {}), ...(type === 'polygon' ? { sides: 6 } : {}), ...(type === 'star' ? { sides: 5, innerRatio: 0.45 } : {}),
  };
}
export function makeText(text: string, box: Box, style: Partial<TextNode> = {}): TextNode {
  return {
    ...base(text.split('\n')[0].slice(0, 30) || 'Text', box), type: 'text', text,
    fontFamily: 'Inter', fontSize: 24, fontWeight: 400, italic: false, underline: false, letterSpacing: 0, lineHeight: 1.25, align: 'left', colour: '#111111', transform: 'none',
    ...style,
  };
}
export function makeImage(src: string, box: Box, naturalWidth: number, naturalHeight: number, name = 'Image'): ImageNode {
  return { ...base(name, box), type: 'image', src, naturalWidth, naturalHeight, fit: 'contain' };
}
export function makePath(points: PathPoint[], closed: boolean, box: Box, fill: string | null, stroke: string | null, strokeWidth = 2): PathNode {
  return { ...base('Path', box), type: 'path', points, closed, fill, stroke, strokeWidth };
}

/* ---------- Tree helpers ---------- */

export function walk(nodes: DesignNode[], fn: (n: DesignNode, parent: GroupNode | null) => void, parent: GroupNode | null = null): void {
  for (const n of nodes) { fn(n, parent); if (n.type === 'group') walk(n.children, fn, n); }
}
export function findNode(d: Design, id: string): { node: DesignNode; artboard: Artboard; parent: GroupNode | null } | null {
  for (const a of d.artboards) {
    let hit: { node: DesignNode; artboard: Artboard; parent: GroupNode | null } | null = null;
    walk(a.children, (n, parent) => { if (!hit && n.id === id) hit = { node: n, artboard: a, parent }; });
    if (hit) return hit;
  }
  return null;
}
export function artboardOf(d: Design, id: string): Artboard | null {
  return d.artboards.find((a) => a.id === id) ?? findNode(d, id)?.artboard ?? null;
}
/** Applies fn to the node's sibling list (artboard children or group children), copying the path to it. */
function mapSiblings(d: Design, id: string, fn: (list: DesignNode[], index: number) => DesignNode[]): Design {
  const inList = (list: DesignNode[]): DesignNode[] | null => {
    const i = list.findIndex((n) => n.id === id);
    if (i >= 0) return fn(list, i);
    for (let k = 0; k < list.length; k++) {
      const n = list[k];
      if (n.type !== 'group') continue;
      const next = inList(n.children);
      if (next) { const copy = [...list]; copy[k] = withGroupBounds({ ...n, children: next }); return copy; }
    }
    return null;
  };
  return { ...d, artboards: d.artboards.map((a) => { const next = inList(a.children); return next ? { ...a, children: next } : a; }) };
}
export function updateNode(d: Design, id: string, fn: (n: DesignNode) => DesignNode): Design {
  return mapSiblings(d, id, (list, i) => { const copy = [...list]; copy[i] = fn(list[i]); return copy; });
}
export function updateNodes(d: Design, ids: string[], fn: (n: DesignNode) => DesignNode): Design {
  return ids.reduce((acc, id) => updateNode(acc, id, fn), d);
}
export function removeNodes(d: Design, ids: string[]): Design {
  return ids.reduce((acc, id) => (findNode(acc, id) ? mapSiblings(acc, id, (list, i) => list.filter((_, k) => k !== i)) : acc), d);
}
export function addNodes(d: Design, artboardId: string, nodes: DesignNode[]): Design {
  return { ...d, artboards: d.artboards.map((a) => (a.id === artboardId ? { ...a, children: [...a.children, ...nodes] } : a)) };
}
export function updateArtboard(d: Design, id: string, patch: Partial<Artboard>): Design {
  return { ...d, artboards: d.artboards.map((a) => (a.id === id ? { ...a, ...patch } : a)) };
}

/** A deep copy with new ids, for duplicate and paste. */
export function cloneNode<T extends DesignNode>(n: T): T {
  if (n.type === 'group') return { ...n, id: newId(), children: n.children.map(cloneNode) } as T;
  return { ...structuredCloneSafe(n), id: newId() };
}
function structuredCloneSafe<T>(v: T): T { return JSON.parse(JSON.stringify(v)) as T; }

/* ---------- Geometry ---------- */

export const centre = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export function rotatePoint(p: { x: number; y: number }, c: { x: number; y: number }, deg: number) {
  const r = (deg * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
  const dx = p.x - c.x, dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}
/** The four corners of a node after rotation. */
export function corners(n: Box & { rotation: number }) {
  const c = centre(n);
  return [{ x: n.x, y: n.y }, { x: n.x + n.w, y: n.y }, { x: n.x + n.w, y: n.y + n.h }, { x: n.x, y: n.y + n.h }].map((p) => rotatePoint(p, c, n.rotation));
}
/** The axis-aligned box around a node as it is drawn (rotation included). */
export function nodeBounds(n: DesignNode): Box {
  if (n.type === 'group') return unionBounds(n.children.map(nodeBounds)) ?? { x: n.x, y: n.y, w: n.w, h: n.h };
  if (!n.rotation) return { x: n.x, y: n.y, w: n.w, h: n.h };
  const ps = corners(n);
  const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}
export function unionBounds(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w)), bt = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: bt - y };
}
export function withGroupBounds(g: GroupNode): GroupNode {
  const b = unionBounds(g.children.map(nodeBounds));
  return b ? { ...g, ...b, rotation: 0 } : g;
}

/** Moves nodes (and every child of a group). */
export function moveNode(n: DesignNode, dx: number, dy: number): DesignNode {
  if (n.type === 'group') return withGroupBounds({ ...n, children: n.children.map((c) => moveNode(c, dx, dy)) });
  return { ...n, x: n.x + dx, y: n.y + dy };
}
/**
 * Fits a node into a new box. Groups scale their children; text keeps its font size unless
 * scaleText is set (as when scaling a whole group).
 */
export function resizeNode(n: DesignNode, to: Box, scaleText = false): DesignNode {
  const from = n.type === 'group' ? nodeBounds(n) : n;
  const sx = from.w ? to.w / from.w : 1, sy = from.h ? to.h / from.h : 1;
  if (n.type === 'group') {
    return withGroupBounds({
      ...n,
      children: n.children.map((c) => {
        const cc = centre(c);
        const nx = to.x + (cc.x - from.x) * sx, ny = to.y + (cc.y - from.y) * sy;
        const w = c.type === 'group' ? nodeBounds(c).w * sx : c.w * sx, h = c.type === 'group' ? nodeBounds(c).h * sy : c.h * sy;
        return resizeNode(c, { x: nx - w / 2, y: ny - h / 2, w, h }, true);
      }),
    });
  }
  const out = { ...n, x: to.x, y: to.y, w: Math.max(0.5, to.w), h: Math.max(0.5, to.h) } as DesignNode;
  if (scaleText && out.type === 'text') { const k = Math.sqrt(Math.abs(sx * sy)); return { ...out, fontSize: Math.max(1, out.fontSize * k), letterSpacing: out.letterSpacing * k, ...(out.runs ? { runs: scaleRunSizes(out.runs, k) } : {}) }; }
  if ((out.type === 'rect' || out.type === 'ellipse' || out.type === 'polygon' || out.type === 'star' || out.type === 'line' || out.type === 'path') && scaleText) {
    const k = Math.sqrt(Math.abs(sx * sy));
    return { ...out, strokeWidth: out.strokeWidth * k, ...(out.type === 'rect' && out.radius ? { radius: out.radius * k } : {}) } as DesignNode;
  }
  return out;
}
/** Turns a node about a point (its own centre for a single node). Groups turn each child. */
export function rotateNode(n: DesignNode, deg: number, about = centre(n.type === 'group' ? nodeBounds(n) : n)): DesignNode {
  if (n.type === 'group') return withGroupBounds({ ...n, children: n.children.map((c) => rotateNode(c, deg, about)) });
  const c = rotatePoint(centre(n), about, deg);
  return { ...n, x: c.x - n.w / 2, y: c.y - n.h / 2, rotation: normaliseAngle(n.rotation + deg) };
}
export const normaliseAngle = (a: number) => { const r = ((a % 360) + 540) % 360 - 180; return Math.abs(r) < 1e-9 ? 0 : Math.round(r * 1000) / 1000; };

/* ---------- Order, grouping ---------- */

export type OrderMove = 'front' | 'forward' | 'backward' | 'back';
export function reorder(d: Design, id: string, move: OrderMove): Design {
  return mapSiblings(d, id, (list, i) => {
    const copy = [...list];
    const [n] = copy.splice(i, 1);
    const to = move === 'front' ? copy.length : move === 'back' ? 0 : move === 'forward' ? Math.min(copy.length, i + 1) : Math.max(0, i - 1);
    copy.splice(to, 0, n);
    return copy;
  });
}
/** Moves a node to a new index among its siblings (layers panel drag). */
export function moveToIndex(d: Design, id: string, index: number): Design {
  return mapSiblings(d, id, (list, i) => {
    const copy = [...list];
    const [n] = copy.splice(i, 1);
    copy.splice(Math.max(0, Math.min(copy.length, index)), 0, n);
    return copy;
  });
}
/** Groups top-level nodes of one artboard. Returns the design and the new group's id. */
export function groupNodes(d: Design, ids: string[]): { design: Design; id: string | null } {
  const hits = ids.map((id) => findNode(d, id)).filter((h): h is NonNullable<typeof h> => Boolean(h));
  if (hits.length < 2) return { design: d, id: null };
  const a = hits[0].artboard;
  const parentId = hits[0].parent?.id ?? null;
  if (hits.some((h) => h.artboard.id !== a.id || (h.parent?.id ?? null) !== parentId)) return { design: d, id: null };
  const siblings = hits[0].parent ? hits[0].parent.children : a.children;
  const chosen = siblings.filter((n) => ids.includes(n.id));
  const top = Math.max(...chosen.map((n) => siblings.indexOf(n)));
  const group = withGroupBounds({ ...base('Group', { x: 0, y: 0, w: 0, h: 0 }), type: 'group', children: chosen });
  const anchorId = siblings[top].id;
  let next = mapSiblings(d, anchorId, (list) => {
    const out: DesignNode[] = [];
    for (const n of list) { if (n.id === anchorId) out.push(group); else if (!ids.includes(n.id)) out.push(n); }
    return out;
  });
  next = { ...next };
  return { design: next, id: group.id };
}
export function ungroup(d: Design, id: string): { design: Design; ids: string[] } {
  const hit = findNode(d, id);
  if (!hit || hit.node.type !== 'group') return { design: d, ids: [] };
  const children = hit.node.children;
  return { design: mapSiblings(d, id, (list, i) => [...list.slice(0, i), ...children, ...list.slice(i + 1)]), ids: children.map((c) => c.id) };
}

/* ---------- Align and distribute ---------- */

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';
/** Aligns nodes to their combined box, or to the artboard when only one is chosen or toArtboard is set. */
export function alignNodes(d: Design, ids: string[], mode: AlignMode, toArtboard = false): Design {
  const hits = ids.map((id) => findNode(d, id)).filter((h): h is NonNullable<typeof h> => Boolean(h));
  if (!hits.length) return d;
  const a = hits[0].artboard;
  const target = toArtboard || hits.length === 1 ? { x: 0, y: 0, w: a.w, h: a.h } : unionBounds(hits.map((h) => nodeBounds(h.node)))!;
  return ids.reduce((acc, id) => updateNode(acc, id, (n) => {
    const b = nodeBounds(n);
    const dx = mode === 'left' ? target.x - b.x : mode === 'right' ? target.x + target.w - (b.x + b.w) : mode === 'hcenter' ? target.x + target.w / 2 - (b.x + b.w / 2) : 0;
    const dy = mode === 'top' ? target.y - b.y : mode === 'bottom' ? target.y + target.h - (b.y + b.h) : mode === 'vcenter' ? target.y + target.h / 2 - (b.y + b.h / 2) : 0;
    return moveNode(n, dx, dy);
  }), d);
}
/** Spaces three or more nodes evenly between the outermost two. */
export function distributeNodes(d: Design, ids: string[], axis: 'h' | 'v'): Design {
  const hits = ids.map((id) => findNode(d, id)).filter((h): h is NonNullable<typeof h> => Boolean(h));
  if (hits.length < 3) return d;
  const items = hits.map((h) => ({ id: h.node.id, b: nodeBounds(h.node) })).sort((p, q) => (axis === 'h' ? p.b.x - q.b.x : p.b.y - q.b.y));
  const start = axis === 'h' ? items[0].b.x : items[0].b.y;
  const last = items[items.length - 1].b;
  const end = axis === 'h' ? last.x + last.w : last.y + last.h;
  const total = items.reduce((s, it) => s + (axis === 'h' ? it.b.w : it.b.h), 0);
  const gap = (end - start - total) / (items.length - 1);
  let pos = start;
  let acc = d;
  for (const it of items) {
    const delta = pos - (axis === 'h' ? it.b.x : it.b.y);
    acc = updateNode(acc, it.id, (n) => moveNode(n, axis === 'h' ? delta : 0, axis === 'h' ? 0 : delta));
    pos += (axis === 'h' ? it.b.w : it.b.h) + gap;
  }
  return acc;
}

/* ---------- Snapping ---------- */

export interface Guide { axis: 'x' | 'y'; at: number; from: number; to: number }
export interface SnapResult { dx: number; dy: number; guides: Guide[] }
/**
 * Snaps a moving box's edges and centre to the artboard (edges, centre, safe area) and to
 * other objects' edges and centres within threshold. Returns the correction and the guides to draw.
 */
export function snapBox(box: Box, targets: Box[], artboard: Pick<Artboard, 'w' | 'h' | 'safe'> & { guides?: RulerGuide[] }, threshold: number, grid = 0): SnapResult {
  const xs = [box.x, box.x + box.w / 2, box.x + box.w];
  const ys = [box.y, box.y + box.h / 2, box.y + box.h];
  const candX: Array<{ at: number; from: number; to: number }> = [
    { at: 0, from: 0, to: artboard.h }, { at: artboard.w / 2, from: 0, to: artboard.h }, { at: artboard.w, from: 0, to: artboard.h },
  ];
  const candY: Array<{ at: number; from: number; to: number }> = [
    { at: 0, from: 0, to: artboard.w }, { at: artboard.h / 2, from: 0, to: artboard.w }, { at: artboard.h, from: 0, to: artboard.w },
  ];
  if (artboard.safe > 0) {
    candX.push({ at: artboard.safe, from: 0, to: artboard.h }, { at: artboard.w - artboard.safe, from: 0, to: artboard.h });
    candY.push({ at: artboard.safe, from: 0, to: artboard.w }, { at: artboard.h - artboard.safe, from: 0, to: artboard.w });
  }
  for (const g of artboard.guides ?? []) (g.axis === 'x' ? candX : candY).push({ at: g.at, from: 0, to: g.axis === 'x' ? artboard.h : artboard.w });
  for (const t of targets) {
    for (const at of [t.x, t.x + t.w / 2, t.x + t.w]) candX.push({ at, from: Math.min(t.y, box.y), to: Math.max(t.y + t.h, box.y + box.h) });
    for (const at of [t.y, t.y + t.h / 2, t.y + t.h]) candY.push({ at, from: Math.min(t.x, box.x), to: Math.max(t.x + t.w, box.x + box.w) });
  }
  const best = (vals: number[], cands: typeof candX) => {
    let delta = Infinity;
    for (const v of vals) for (const c of cands) { const d = c.at - v; if (Math.abs(d) <= threshold && Math.abs(d) < Math.abs(delta)) delta = d; }
    return Number.isFinite(delta) ? delta : 0;
  };
  let dx = best(xs, candX), dy = best(ys, candY);
  // Grid: the box's top-left corner snaps to the nearest grid line when nothing closer does.
  if (grid > 0) {
    const gx = Math.round(box.x / grid) * grid - box.x, gy = Math.round(box.y / grid) * grid - box.y;
    if (dx === 0 && Math.abs(gx) <= Math.max(threshold, grid / 2)) dx = gx;
    if (dy === 0 && Math.abs(gy) <= Math.max(threshold, grid / 2)) dy = gy;
  }
  const guides: Guide[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
  for (const c of candX) if (xs.some((v) => near(v + dx, c.at)) && (dx !== 0 || xs.some((v) => near(v, c.at)))) guides.push({ axis: 'x', at: c.at, from: Math.min(c.from, box.y + dy), to: Math.max(c.to, box.y + dy + box.h) });
  for (const c of candY) if (ys.some((v) => near(v + dy, c.at)) && (dy !== 0 || ys.some((v) => near(v, c.at)))) guides.push({ axis: 'y', at: c.at, from: Math.min(c.from, box.x + dx), to: Math.max(c.to, box.x + dx + box.w) });
  return { dx, dy, guides: dedupeGuides(guides) };
}
function dedupeGuides(gs: Guide[]): Guide[] {
  const out = new Map<string, Guide>();
  for (const g of gs) {
    const k = `${g.axis}:${g.at.toFixed(2)}`;
    const o = out.get(k);
    out.set(k, o ? { ...o, from: Math.min(o.from, g.from), to: Math.max(o.to, g.to) } : g);
  }
  return [...out.values()];
}

/* ---------- Shapes as points and paths ---------- */

/** Corner points of a regular polygon or star in 0–1 box space. */
export function polygonPoints(sides: number, innerRatio?: number): Array<{ x: number; y: number }> {
  const n = Math.max(3, Math.min(64, Math.round(sides)));
  const pts: Array<{ x: number; y: number }> = [];
  const count = innerRatio !== undefined ? n * 2 : n;
  for (let i = 0; i < count; i++) {
    const r = innerRatio !== undefined && i % 2 === 1 ? Math.max(0.05, Math.min(1, innerRatio)) : 1;
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    pts.push({ x: 0.5 + 0.5 * r * Math.cos(a), y: 0.5 + 0.5 * r * Math.sin(a) });
  }
  return pts;
}
const KAPPA = 0.5522847498;
/** Path points (0–1 box space) for a shape, for "Convert to path". */
export function shapeToPathPoints(n: ShapeNode): { points: PathPoint[]; closed: boolean } {
  switch (n.type) {
    case 'line': return { points: [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }], closed: false };
    case 'ellipse': {
      const k = KAPPA / 2;
      return { closed: true, points: [
        { x: 0.5, y: 0, in: { x: 0.5 - k, y: 0 }, out: { x: 0.5 + k, y: 0 } },
        { x: 1, y: 0.5, in: { x: 1, y: 0.5 - k }, out: { x: 1, y: 0.5 + k } },
        { x: 0.5, y: 1, in: { x: 0.5 + k, y: 1 }, out: { x: 0.5 - k, y: 1 } },
        { x: 0, y: 0.5, in: { x: 0, y: 0.5 + k }, out: { x: 0, y: 0.5 - k } },
      ] };
    }
    case 'polygon': return { points: polygonPoints(n.sides ?? 6), closed: true };
    case 'star': return { points: polygonPoints(n.sides ?? 5, n.innerRatio ?? 0.45), closed: true };
    default: return { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], closed: true };
  }
}
/** SVG path data for path points scaled to a w × h box at x, y. */
export function pathData(points: PathPoint[], closed: boolean, x: number, y: number, w: number, h: number): string {
  if (!points.length) return '';
  const P = (p: { x: number; y: number }) => `${r2(x + p.x * w)} ${r2(y + p.y * h)}`;
  let d = `M${P(points[0])}`;
  const seg = (a: PathPoint, b: PathPoint) => (a.out || b.in ? `C${P(a.out ?? a)} ${P(b.in ?? b)} ${P(b)}` : `L${P(b)}`);
  for (let i = 1; i < points.length; i++) d += seg(points[i - 1], points[i]);
  if (closed && points.length > 2) d += `${seg(points[points.length - 1], points[0])}Z`;
  return d;
}
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Builds a path node from points drawn in artboard coordinates: works out the box and
 * stores the points as 0–1 fractions of it.
 */
export function pathFromAbsolute(points: PathPoint[], closed: boolean, style: { fill: string | null; stroke: string | null; strokeWidth: number }): PathNode | null {
  if (points.length < 2) return null;
  const all = points.flatMap((p) => [p, ...(p.in ? [p.in] : []), ...(p.out ? [p.out] : [])]);
  const minX = Math.min(...all.map((p) => p.x)), minY = Math.min(...all.map((p) => p.y));
  const w = Math.max(1, Math.max(...all.map((p) => p.x)) - minX), h = Math.max(1, Math.max(...all.map((p) => p.y)) - minY);
  const rel = (p: { x: number; y: number }) => ({ x: (p.x - minX) / w, y: (p.y - minY) / h });
  return makePath(points.map((p) => ({ ...rel(p), ...(p.in ? { in: rel(p.in) } : {}), ...(p.out ? { out: rel(p.out) } : {}) })), closed, { x: minX, y: minY, w, h }, style.fill, style.stroke, style.strokeWidth);
}
/** A path node's points in artboard coordinates (rotation not applied). */
export function absolutePoints(n: PathNode): PathPoint[] {
  const abs = (p: { x: number; y: number }) => ({ x: n.x + p.x * n.w, y: n.y + p.y * n.h });
  return n.points.map((p) => ({ ...abs(p), ...(p.in ? { in: abs(p.in) } : {}), ...(p.out ? { out: abs(p.out) } : {}) }));
}
