/**
 * KaiStudio path engine: flattening curves, boolean operations (union, subtract, intersect,
 * exclude), outlining strokes, simplifying, splitting, joining and reversing paths, and
 * smooth/corner anchors. Booleans run on flattened outlines (polygon-clipping) and the
 * result is a new, fully editable compound path.
 */
import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping';
import { centre, makePath, polygonPoints, rotatePoint, shapeToPathPoints, type Box, type DesignNode, type PathNode, type PathPoint, type ShapeNode, type SubPath } from './model';

type XY = { x: number; y: number };
export type BooleanOp = 'union' | 'subtract' | 'intersect' | 'exclude';
export const BOOLEAN_LABELS: Record<BooleanOp, string> = { union: 'Unite', subtract: 'Subtract front', intersect: 'Intersect', exclude: 'Exclude overlap' };

/* ---------- Flattening ---------- */

function cubic(a: XY, c1: XY, c2: XY, b: XY, t: number): XY {
  const u = 1 - t;
  return { x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y };
}
/** Points along one outline (absolute coordinates), curves split finely enough for `tolerance`. */
export function flattenPoints(points: PathPoint[], closed: boolean, tolerance = 0.25): XY[] {
  const out: XY[] = [];
  if (!points.length) return out;
  out.push({ x: points[0].x, y: points[0].y });
  const seg = (a: PathPoint, b: PathPoint) => {
    if (!a.out && !b.in) { out.push({ x: b.x, y: b.y }); return; }
    const c1 = a.out ?? a, c2 = b.in ?? b;
    const len = Math.hypot(c1.x - a.x, c1.y - a.y) + Math.hypot(c2.x - c1.x, c2.y - c1.y) + Math.hypot(b.x - c2.x, b.y - c2.y);
    const steps = Math.max(2, Math.min(200, Math.ceil(Math.sqrt(len / Math.max(0.01, tolerance)))));
    for (let i = 1; i <= steps; i++) out.push(cubic(a, c1, c2, b, i / steps));
  };
  for (let i = 1; i < points.length; i++) seg(points[i - 1], points[i]);
  if (closed && points.length > 2) seg(points[points.length - 1], points[0]);
  return out;
}

const toAbs = (n: Box, p: XY) => ({ x: n.x + p.x * n.w, y: n.y + p.y * n.h });
function absPoint(n: Box, p: PathPoint): PathPoint {
  return { ...toAbs(n, p), ...(p.in ? { in: toAbs(n, p.in) } : {}), ...(p.out ? { out: toAbs(n, p.out) } : {}) };
}
/** Every outline of a shape or path in artboard coordinates, rotation applied. */
export function nodeOutlines(n: DesignNode): Array<{ points: PathPoint[]; closed: boolean }> {
  if (n.type === 'group') return n.children.flatMap(nodeOutlines);
  if (n.type === 'text' || n.type === 'image') {
    const c = [{ x: n.x, y: n.y }, { x: n.x + n.w, y: n.y }, { x: n.x + n.w, y: n.y + n.h }, { x: n.x, y: n.y + n.h }];
    return [{ points: rotateAll(c, n), closed: true }];
  }
  let subs: SubPath[];
  if (n.type === 'path') subs = [{ points: n.points, closed: n.closed }, ...(n.subpaths ?? [])];
  else subs = [shapeToPathPoints(n)];
  return subs.map((sp) => ({ points: rotateAll(sp.points.map((p) => absPoint(n, p)), n), closed: sp.closed }));
}
function rotateAll<T extends XY>(pts: T[], n: Box & { rotation: number }): T[] {
  if (!n.rotation) return pts;
  const c = centre(n);
  const r = (p: XY) => rotatePoint(p, c, n.rotation);
  return pts.map((p) => {
    const q = p as unknown as PathPoint;
    return { ...r(q), ...(q.in ? { in: r(q.in) } : {}), ...(q.out ? { out: r(q.out) } : {}) } as unknown as T;
  });
}

/* ---------- Booleans ---------- */

const ring = (pts: XY[]): Ring => {
  const r = pts.map((p) => [p.x, p.y] as [number, number]);
  if (r.length && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1])) r.push([r[0][0], r[0][1]]);
  return r;
};
/** A node's filled area as a multipolygon (closed outlines only; open paths have no area). */
export function nodeArea(n: DesignNode, tolerance = 0.25): MultiPolygon {
  const rings = nodeOutlines(n).filter((o) => o.closed || n.type === 'rect' || n.type === 'ellipse').map((o) => ring(flattenPoints(o.points, true, tolerance))).filter((r) => r.length >= 4);
  if (!rings.length) return [];
  // Even-odd between this node's own outlines (holes in compound paths), then merged.
  return rings.slice(1).reduce<MultiPolygon>((acc, r) => polygonClipping.xor(acc, [r]), [[rings[0]]]);
}
export function booleanArea(nodes: DesignNode[], op: BooleanOp): MultiPolygon {
  const areas = nodes.map((n) => nodeArea(n)).filter((a) => a.length);
  if (!areas.length) return [];
  const [first, ...rest] = areas;
  if (!rest.length) return first;
  switch (op) {
    case 'union': return polygonClipping.union(first, ...rest);
    case 'intersect': return polygonClipping.intersection(first, ...rest);
    case 'exclude': return polygonClipping.xor(first, ...rest);
    // Subtract: everything in front is cut out of the bottom-most object.
    case 'subtract': return polygonClipping.difference(first, ...rest);
  }
}

/** Builds an editable compound path from polygons (absolute coordinates). */
export function pathFromPolygons(mp: MultiPolygon, style: Pick<PathNode, 'fill' | 'stroke' | 'strokeWidth'> & Partial<PathNode>, name = 'Path'): PathNode | null {
  const rings: XY[][] = [];
  for (const poly of mp as Polygon[]) for (const r of poly) {
    const pts = r.map(([x, y]) => ({ x, y }));
    if (pts.length > 1 && pts[0].x === pts[pts.length - 1].x && pts[0].y === pts[pts.length - 1].y) pts.pop();
    if (pts.length >= 3) rings.push(simplifyRing(pts, 0.05));
  }
  return pathFromRings(rings.map((r) => ({ points: r, closed: true })), style, name);
}
export function pathFromRings(rings: Array<{ points: PathPoint[]; closed: boolean }>, style: Pick<PathNode, 'fill' | 'stroke' | 'strokeWidth'> & Partial<PathNode>, name = 'Path'): PathNode | null {
  const good = rings.filter((r) => r.points.length >= 2);
  if (!good.length) return null;
  const all = good.flatMap((r) => r.points.flatMap((p) => [p, ...(p.in ? [p.in] : []), ...(p.out ? [p.out] : [])]));
  const minX = Math.min(...all.map((p) => p.x)), minY = Math.min(...all.map((p) => p.y));
  const w = Math.max(0.5, Math.max(...all.map((p) => p.x)) - minX), h = Math.max(0.5, Math.max(...all.map((p) => p.y)) - minY);
  const rel = (p: XY) => ({ x: (p.x - minX) / w, y: (p.y - minY) / h });
  const conv = (p: PathPoint): PathPoint => ({ ...rel(p), ...(p.in ? { in: rel(p.in) } : {}), ...(p.out ? { out: rel(p.out) } : {}) });
  const [first, ...rest] = good;
  const node = makePath(first.points.map(conv), first.closed, { x: minX, y: minY, w, h }, style.fill, style.stroke, style.strokeWidth);
  const { fill: _f, stroke: _s, strokeWidth: _w, ...extra } = style; // eslint-disable-line @typescript-eslint/no-unused-vars
  return {
    ...node, ...extra, id: node.id, name, type: 'path', x: minX, y: minY, w, h, rotation: 0,
    points: node.points, closed: first.closed,
    ...(rest.length ? { subpaths: rest.map((r) => ({ points: r.points.map(conv), closed: r.closed })), fillRule: 'evenodd' as const } : { subpaths: undefined }),
  };
}

/** The paint of the bottom node, kept by boolean results. */
function styleOf(n: DesignNode): Pick<PathNode, 'fill' | 'stroke' | 'strokeWidth'> & Partial<PathNode> {
  if (n.type === 'group') return n.children.length ? styleOf(n.children[0]) : { fill: '#4472C4', stroke: null, strokeWidth: 0 };
  if (n.type === 'text') return { fill: n.colour, stroke: null, strokeWidth: 0 };
  if (n.type === 'image') return { fill: '#9CA3AF', stroke: null, strokeWidth: 0 };
  const { fill, stroke, strokeWidth, fillPaint, strokePaint, strokeCap, strokeJoin, strokeAlign, dash, effects, blend, opacity } = n;
  return { fill: fill ?? (n.type === 'line' ? n.stroke : null), stroke, strokeWidth, fillPaint, strokePaint, strokeCap, strokeJoin, strokeAlign, dash, effects, blend, opacity };
}
export function booleanNodes(nodes: DesignNode[], op: BooleanOp): PathNode | null {
  if (nodes.length < 2) return null;
  const area = booleanArea(nodes, op);
  if (!area.length) return null;
  return pathFromPolygons(area, styleOf(nodes[0]), BOOLEAN_LABELS[op]);
}

/* ---------- Outline stroke ---------- */

function circle(c: XY, r: number, steps = 16): Ring {
  const out: Ring = [];
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI * 2; out.push([c.x + r * Math.cos(a), c.y + r * Math.sin(a)]); }
  return out;
}
/** Turns a node's stroke into a filled shape of the same look (Expand stroke). */
export function outlineStroke(n: ShapeNode | PathNode): PathNode | null {
  const width = n.strokeWidth;
  if (!(n.stroke || n.strokePaint) || width <= 0) return null;
  const r = width / 2;
  const round = (n.strokeJoin ?? 'round') === 'round';
  const roundCap = (n.strokeCap ?? 'round') === 'round';
  const squareCap = n.strokeCap === 'square';
  const polys: Polygon[] = [];
  for (const o of nodeOutlines(n)) {
    const pts = flattenPoints(o.points, o.closed || n.type !== 'path' && n.type !== 'line', 0.2);
    const closed = o.closed || (n.type !== 'path' && n.type !== 'line');
    const list = closed ? [...pts, pts[0]] : pts;
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-6) continue;
      let nx = -(b.y - a.y) / len * r, ny = (b.x - a.x) / len * r;
      let ax = a.x, ay = a.y, bx = b.x, by = b.y;
      const ext = squareCap && !closed;
      if (ext && i === 1) { ax -= (b.x - a.x) / len * r; ay -= (b.y - a.y) / len * r; }
      if (ext && i === list.length - 1) { bx += (b.x - a.x) / len * r; by += (b.y - a.y) / len * r; }
      if (!Number.isFinite(nx)) { nx = 0; ny = 0; }
      polys.push([[[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny], [ax + nx, ay + ny]]]);
      // Joins between flattened pieces: discs keep the outline continuous.
      if (closed || i < list.length - 1) polys.push([circle(b, r, round ? 16 : 8)]);
    }
    if (!closed && roundCap && list.length) { polys.push([circle(list[0], r)]); polys.push([circle(list[list.length - 1], r)]); }
  }
  if (!polys.length) return null;
  const merged = polygonClipping.union(polys[0], ...polys.slice(1));
  const paint = n.strokePaint;
  return pathFromPolygons(merged, { fill: n.stroke ?? '#000000', stroke: null, strokeWidth: 0, ...(paint ? { fillPaint: paint } : {}), opacity: n.opacity, blend: n.blend }, `${n.name} outline`);
}

/* ---------- Simplify, smooth, split, join, reverse ---------- */

function rdp(pts: XY[], eps: number): XY[] {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length - 1];
  let idx = -1, max = 0;
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b.y - a.y) * pts[i].x - (b.x - a.x) * pts[i].y + b.x * a.y - b.y * a.x) / L;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps) return [a, b];
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
}
export function simplifyRing(pts: XY[], eps: number): XY[] {
  if (pts.length < 4) return pts;
  const out = rdp([...pts, pts[0]], eps);
  out.pop();
  return out.length >= 3 ? out : pts;
}
/** Smooth curve through points (Catmull–Rom turned into Bézier handles). */
export function smoothThrough(pts: XY[], closed: boolean, tension = 1): PathPoint[] {
  const n = pts.length;
  return pts.map((p, i) => {
    const prev = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    if (!closed && (i === 0 || i === n - 1)) {
      const o = i === 0 ? next : prev;
      const h = { x: p.x + (o.x - p.x) / 3 * tension, y: p.y + (o.y - p.y) / 3 * tension };
      return i === 0 ? { x: p.x, y: p.y, out: h } : { x: p.x, y: p.y, in: h };
    }
    const t = { x: ((next.x - prev.x) / 6) * tension, y: ((next.y - prev.y) / 6) * tension };
    return { x: p.x, y: p.y, in: { x: p.x - t.x, y: p.y - t.y }, out: { x: p.x + t.x, y: p.y + t.y } };
  });
}
/** Fewer anchor points with the same shape: flatten, drop points within tolerance, re-smooth. */
export function simplifyPath(n: PathNode, tolerance = 1.5, smooth = true): PathNode {
  const outs = nodeOutlinesUnrotated(n).map((o) => {
    const flat = flattenPoints(o.points, o.closed, 0.2);
    const pts = o.closed ? simplifyRing(flat, tolerance) : rdp(flat, tolerance);
    const hadCurves = o.points.some((p) => p.in || p.out);
    return { points: smooth && hadCurves && pts.length > 2 ? smoothThrough(pts, o.closed) : pts.map((p) => ({ x: p.x, y: p.y })), closed: o.closed };
  });
  const out = pathFromRings(outs, n, n.name);
  return out ? keepIdentity(out, n) : n;
}
/** Outlines in artboard coordinates without rotation (the node keeps its rotation). */
function nodeOutlinesUnrotated(n: PathNode) {
  return [{ points: n.points, closed: n.closed }, ...(n.subpaths ?? [])].map((sp) => ({ points: sp.points.map((p) => absPoint(n, p)), closed: sp.closed }));
}
function keepIdentity(out: PathNode, n: PathNode): PathNode {
  return { ...out, id: n.id, name: n.name, rotation: n.rotation, ...(n.fillRule && !out.subpaths ? {} : {}), fillRule: out.subpaths ? n.fillRule ?? out.fillRule : undefined };
}

/** Pencil / freehand: raw pointer points to a smooth, light path. */
export function freehandPoints(raw: XY[], tolerance = 1.5, closed = false): PathPoint[] {
  if (raw.length < 3) return raw.map((p) => ({ ...p }));
  const kept = rdp(raw, tolerance);
  return kept.length > 2 ? smoothThrough(kept, closed, 1) : kept.map((p) => ({ ...p }));
}

/** Reverses the drawing direction of every outline. */
export function reversePath(n: PathNode): PathNode {
  const rev = (pts: PathPoint[]) => [...pts].reverse().map((p) => ({ x: p.x, y: p.y, ...(p.out ? { in: p.out } : {}), ...(p.in ? { out: p.in } : {}) }));
  return { ...n, points: rev(n.points), ...(n.subpaths ? { subpaths: n.subpaths.map((sp) => ({ ...sp, points: rev(sp.points) })) } : {}) };
}

/**
 * Cuts the main outline at an anchor. A closed outline opens there; an open one becomes two
 * paths. Returns the resulting nodes (the first keeps the original id).
 */
export function splitPathAt(n: PathNode, index: number): PathNode[] {
  const pts = n.points;
  if (index < 0 || index >= pts.length) return [n];
  if (n.closed) {
    const rot = [...pts.slice(index), ...pts.slice(0, index), { ...pts[index] }];
    const first = rot[0], last = rot[rot.length - 1];
    rot[0] = { x: first.x, y: first.y, ...(first.out ? { out: first.out } : {}) };
    rot[rot.length - 1] = { x: last.x, y: last.y, ...(last.in ? { in: last.in } : {}) };
    return [{ ...n, points: rot, closed: false }];
  }
  if (index === 0 || index === pts.length - 1) return [n];
  const absPts = absolutePointsOf(n);
  const a = absPts.slice(0, index + 1), b = absPts.slice(index);
  const cut = (p: PathPoint, keep: 'in' | 'out'): PathPoint => ({ x: p.x, y: p.y, ...(p[keep] ? { [keep]: p[keep] } : {}) });
  a[a.length - 1] = cut(a[a.length - 1], 'in');
  b[0] = cut(b[0], 'out');
  const style = { ...n } as PathNode;
  const one = pathFromRings([{ points: a, closed: false }], style, n.name);
  const two = pathFromRings([{ points: b, closed: false }], style, `${n.name} 2`);
  return [one ? { ...one, id: n.id, rotation: 0 } : n, ...(two ? [{ ...two, rotation: 0 }] : [])];
}
function absolutePointsOf(n: PathNode): PathPoint[] { return rotateAll(n.points.map((p) => absPoint(n, p)), n); }

/** Joins two open paths into one, connecting the closest ends. */
export function joinPaths(a: PathNode, b: PathNode): PathNode | null {
  if (a.closed || b.closed) return null;
  let p = absolutePointsOf(a), q = absolutePointsOf(b);
  const d = (u: XY, v: XY) => Math.hypot(u.x - v.x, u.y - v.y);
  const options: Array<[number, () => void]> = [
    [d(p[p.length - 1], q[0]), () => {}],
    [d(p[p.length - 1], q[q.length - 1]), () => { q = reverseAbs(q); }],
    [d(p[0], q[0]), () => { p = reverseAbs(p); }],
    [d(p[0], q[q.length - 1]), () => { p = reverseAbs(p); q = reverseAbs(q); }],
  ];
  options.sort((x, y) => x[0] - y[0])[0][1]();
  const close = d(p[p.length - 1], q[0]) < 0.5;
  const merged = close ? [...p.slice(0, -1), { ...q[0], ...(p[p.length - 1].in ? { in: p[p.length - 1].in } : {}) }, ...q.slice(1)] : [...p, ...q];
  const out = pathFromRings([{ points: merged, closed: false }], a, a.name);
  return out ? { ...out, id: a.id, rotation: 0 } : null;
}
function reverseAbs(pts: PathPoint[]): PathPoint[] {
  return [...pts].reverse().map((p) => ({ x: p.x, y: p.y, ...(p.out ? { in: p.out } : {}), ...(p.in ? { out: p.in } : {}) }));
}

/** Makes an anchor smooth (handles in a line) or a corner (no handles). */
export function setAnchorKind(n: PathNode, index: number, kind: 'smooth' | 'corner'): PathNode {
  const pts = n.points;
  const p = pts[index];
  if (!p) return n;
  let next: PathPoint;
  if (kind === 'corner') next = { x: p.x, y: p.y };
  else {
    const len = pts.length;
    const prev = pts[n.closed ? (index - 1 + len) % len : Math.max(0, index - 1)];
    const nxt = pts[n.closed ? (index + 1) % len : Math.min(len - 1, index + 1)];
    const t = { x: (nxt.x - prev.x) / 6, y: (nxt.y - prev.y) / 6 };
    next = { x: p.x, y: p.y, in: { x: p.x - t.x, y: p.y - t.y }, out: { x: p.x + t.x, y: p.y + t.y } };
  }
  return { ...n, points: pts.map((q, i) => (i === index ? next : q)) };
}
/** Adds an anchor halfway along the segment after `index`. */
export function insertAnchor(n: PathNode, index: number): PathNode {
  const pts = n.points;
  const a = pts[index], b = pts[(index + 1) % pts.length];
  if (!a || !b || (!n.closed && index >= pts.length - 1)) return n;
  let mid: PathPoint;
  if (a.out || b.in) {
    // De Casteljau split at t = 0.5 keeps the curve exactly the same.
    const c1 = a.out ?? a, c2 = b.in ?? b;
    const m = (u: XY, v: XY) => ({ x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 });
    const p01 = m(a, c1), p12 = m(c1, c2), p23 = m(c2, b), p012 = m(p01, p12), p123 = m(p12, p23), mm = m(p012, p123);
    mid = { ...mm, in: p012, out: p123 };
    const na = { ...a, out: p01 }, nb = { ...b, in: p23 };
    const out = [...pts];
    out[index] = na;
    out[(index + 1) % pts.length] = nb;
    out.splice(index + 1, 0, mid);
    return { ...n, points: out };
  }
  mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const out = [...pts];
  out.splice(index + 1, 0, mid);
  return { ...n, points: out };
}
export function deleteAnchor(n: PathNode, index: number): PathNode | null {
  if (n.points.length <= 2) return null;
  return { ...n, points: n.points.filter((_, i) => i !== index) };
}

/* ---------- Shapes ---------- */

/** A regular polygon or star as an editable path (for custom shapes). */
export function polygonPath(box: Box, sides: number, innerRatio?: number): PathPoint[] {
  return polygonPoints(sides, innerRatio).map((p) => ({ x: box.x + p.x * box.w, y: box.y + p.y * box.h }));
}
export type { MultiPolygon };

/**
 * Outlines from SVG path data with absolute M, L, H, V, Q, C and Z commands (as made for
 * outlined text), as editable rings of points.
 */
export function ringsFromSvgD(d: string): Array<{ points: PathPoint[]; closed: boolean }> {
  const rings: Array<{ points: PathPoint[]; closed: boolean }> = [];
  const tokens = d.match(/[MLHVQCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  let i = 0, cmd = '';
  let ring: PathPoint[] | null = null;
  let cur: XY = { x: 0, y: 0 };
  const num = () => Number(tokens[i++]);
  const close = (closed: boolean) => {
    if (!ring || ring.length < 2) { ring = null; return; }
    const first = ring[0], last = ring[ring.length - 1];
    if (closed && ring.length > 2 && Math.abs(first.x - last.x) < 1e-6 && Math.abs(first.y - last.y) < 1e-6) {
      ring.pop();
      if (last.in) ring[0] = { ...first, in: last.in };
    }
    rings.push({ points: ring, closed });
    ring = null;
  };
  while (i < tokens.length) {
    if (/^[a-z]$/i.test(tokens[i])) cmd = tokens[i++].toUpperCase();
    switch (cmd) {
      case 'M': close(false); cur = { x: num(), y: num() }; ring = [{ ...cur }]; cmd = 'L'; break;
      case 'L': cur = { x: num(), y: num() }; ring?.push({ ...cur }); break;
      case 'H': cur = { x: num(), y: cur.y }; ring?.push({ ...cur }); break;
      case 'V': cur = { x: cur.x, y: num() }; ring?.push({ ...cur }); break;
      case 'C': {
        const c1 = { x: num(), y: num() }, c2 = { x: num(), y: num() }, p = { x: num(), y: num() };
        if (ring?.length) ring[ring.length - 1] = { ...ring[ring.length - 1], out: c1 };
        ring?.push({ ...p, in: c2 }); cur = p; break;
      }
      case 'Q': {
        const q = { x: num(), y: num() }, p = { x: num(), y: num() };
        const c1 = { x: cur.x + (2 / 3) * (q.x - cur.x), y: cur.y + (2 / 3) * (q.y - cur.y) }, c2 = { x: p.x + (2 / 3) * (q.x - p.x), y: p.y + (2 / 3) * (q.y - p.y) };
        if (ring?.length) ring[ring.length - 1] = { ...ring[ring.length - 1], out: c1 };
        ring?.push({ ...p, in: c2 }); cur = p; break;
      }
      case 'Z': close(true); i += 0; cmd = ''; break;
      default: i++;
    }
  }
  close(false);
  return rings;
}
