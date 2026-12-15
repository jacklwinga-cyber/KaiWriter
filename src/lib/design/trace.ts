/**
 * Image tools that run entirely on this device (no network): tracing a picture into editable
 * vector paths, and removing a plain background. Both work on raw RGBA pixels so they can be
 * tested without a browser canvas.
 *
 * Tracing reduces the picture to a few colours, then follows the edges of each colour's area to
 * make one compound path per colour. The result is an approximation of the picture, labelled
 * "Traced vector" so it is never mistaken for hand-made artwork.
 */
import { pathFromRings, simplifyRing, smoothThrough } from './geometry';
import type { Box, GroupNode, PathNode } from './model';
import { withGroupBounds } from './model';

export interface Pixels { width: number; height: number; data: Uint8ClampedArray }
export interface TraceOptions { colours: number; detail: number; smooth: boolean; maxSide?: number }
export const TRACE_DEFAULTS: TraceOptions = { colours: 6, detail: 0.6, smooth: true, maxSide: 200 };

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** Nearest-neighbour downscale so the longest side is at most maxSide. */
export function downscale(p: Pixels, maxSide: number): Pixels {
  const k = Math.max(p.width, p.height) / maxSide;
  if (k <= 1) return p;
  const width = Math.max(1, Math.round(p.width / k)), height = Math.max(1, Math.round(p.height / k));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sx = Math.min(p.width - 1, Math.floor(x * k)), sy = Math.min(p.height - 1, Math.floor(y * k));
    data.set(p.data.subarray((sy * p.width + sx) * 4, (sy * p.width + sx) * 4 + 4), (y * width + x) * 4);
  }
  return { width, height, data };
}

/** k-means colour reduction. Returns the palette and each pixel's palette index (−1 = transparent). */
export function quantize(p: Pixels, k: number): { palette: Array<[number, number, number]>; index: Int16Array } {
  const n = p.width * p.height;
  const index = new Int16Array(n).fill(-1);
  const opaque: number[] = [];
  for (let i = 0; i < n; i++) if (p.data[i * 4 + 3] >= 128) opaque.push(i);
  if (!opaque.length) return { palette: [], index };
  k = Math.max(1, Math.min(16, Math.round(k)));
  // Seed with evenly spread pixels by brightness so the result is the same every time.
  const byLum = [...opaque].sort((a, b) => lum(p, a) - lum(p, b));
  let centres: Array<[number, number, number]> = Array.from({ length: k }, (_, j) => {
    const i = byLum[Math.min(byLum.length - 1, Math.floor(((j + 0.5) / k) * byLum.length))];
    return [p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]];
  });
  for (let iter = 0; iter < 8; iter++) {
    const sum = centres.map(() => [0, 0, 0, 0]);
    for (const i of opaque) {
      const c = nearest(centres, p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]);
      index[i] = c;
      const s = sum[c]; s[0] += p.data[i * 4]; s[1] += p.data[i * 4 + 1]; s[2] += p.data[i * 4 + 2]; s[3]++;
    }
    centres = centres.map((c, j) => (sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : c));
  }
  for (const i of opaque) index[i] = nearest(centres, p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]);
  return { palette: centres, index };
}
const lum = (p: Pixels, i: number) => p.data[i * 4] * 0.299 + p.data[i * 4 + 1] * 0.587 + p.data[i * 4 + 2] * 0.114;
function nearest(cs: Array<[number, number, number]>, r: number, g: number, b: number): number {
  let best = 0, bd = Infinity;
  cs.forEach((c, j) => { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < bd) { bd = d; best = j; } });
  return best;
}

/** Outlines of the cells where mask is true, as closed rings of pixel-corner points. */
export function maskRings(mask: Uint8Array, width: number, height: number): Array<Array<{ x: number; y: number }>> {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1;
  // Directed boundary edges, keeping the filled cell on the right; keyed by start corner.
  const out = new Map<number, number[]>();
  const W = width + 1;
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    const s = y0 * W + x0, e = y1 * W + x1;
    const l = out.get(s); if (l) l.push(e); else out.set(s, [e]);
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!at(x, y)) continue;
    if (!at(x, y - 1)) add(x, y, x + 1, y);
    if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!at(x - 1, y)) add(x, y + 1, x, y);
  }
  const rings: Array<Array<{ x: number; y: number }>> = [];
  for (const [start] of out) {
    while (out.get(start)?.length) {
      const ring: number[] = [start];
      let cur = start;
      for (let guard = 0; guard < 4 * (width + 1) * (height + 1); guard++) {
        const l = out.get(cur);
        if (!l || !l.length) break;
        const next = l.pop()!;
        if (!l.length) out.delete(cur);
        if (next === start) break;
        ring.push(next); cur = next;
      }
      if (ring.length >= 4) rings.push(dropStraight(ring.map((v) => ({ x: v % W, y: Math.floor(v / W) }))));
    }
  }
  return rings;
}
/** Removes corners that sit on a straight line. */
function dropStraight(r: Array<{ x: number; y: number }>) {
  return r.filter((p, i) => {
    const a = r[(i - 1 + r.length) % r.length], b = r[(i + 1) % r.length];
    return (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x) !== 0;
  });
}

/**
 * Traces pixels into one compound path per colour, stacked largest area first, placed in box.
 * detail 0–1: higher keeps more corners. Throws if the picture has no visible pixels.
 */
export function traceToGroup(src: Pixels, box: Box, o: Partial<TraceOptions> = {}, name = 'Picture'): GroupNode {
  const opt = { ...TRACE_DEFAULTS, ...o };
  const p = downscale(src, opt.maxSide ?? 200);
  const { palette, index } = quantize(p, opt.colours);
  if (!palette.length) throw new Error('This picture has no visible pixels to trace.');
  const sx = box.w / p.width, sy = box.h / p.height;
  const eps = Math.max(0.3, (1 - Math.min(1, Math.max(0, opt.detail))) * 2.5);
  const counts = palette.map((_, j) => index.reduce((s, v) => s + (v === j ? 1 : 0), 0));
  const order = palette.map((_, j) => j).filter((j) => counts[j] > 0).sort((a, b) => counts[b] - counts[a]);
  const paths: PathNode[] = [];
  order.forEach((j, rank) => {
    // Larger areas sit underneath and are filled solid where later colours cover them, so
    // there are no hairline gaps between neighbouring colours.
    const mask = new Uint8Array(p.width * p.height);
    for (let i = 0; i < mask.length; i++) mask[i] = index[i] === j || (rank === 0 && index[i] >= 0) ? 1 : 0;
    const rings = maskRings(mask, p.width, p.height)
      .map((r) => simplifyRing(r, eps))
      .filter((r) => r.length >= 3 && Math.abs(area(r)) >= 1.5)
      .map((r) => r.map((q) => ({ x: box.x + q.x * sx, y: box.y + q.y * sy })))
      .map((r) => ({ points: opt.smooth ? smoothThrough(r, true, 0.5) : r, closed: true }));
    const c = palette[j];
    const node = pathFromRings(rings, { fill: hex(c[0], c[1], c[2]), stroke: null, strokeWidth: 0 }, `Colour ${rank + 1} ${hex(c[0], c[1], c[2])}`);
    if (node) paths.push(node);
  });
  if (!paths.length) throw new Error('Nothing large enough to trace. Try more detail.');
  return withGroupBounds({ id: crypto.randomUUID(), type: 'group', name: `Traced vector (from ${name})`, x: 0, y: 0, w: 0, h: 0, rotation: 0, opacity: 1, children: paths, collapsed: true });
}
const area = (r: Array<{ x: number; y: number }>) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

/**
 * Makes the background transparent: pixels joined to the picture's edge whose colour is within
 * tolerance (0–100) of the edge colour are cleared. Returns new pixels and how many were cleared.
 */
export function removeBackground(p: Pixels, tolerance = 18): { pixels: Pixels; cleared: number } {
  const { width: w, height: h } = p;
  const data = new Uint8ClampedArray(p.data);
  // The background colour: the most common colour round the edge (coarsely binned).
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  const edge = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 128) return;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const e = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += data[i]; e.g += data[i + 1]; e.b += data[i + 2]; bins.set(key, e);
  };
  for (let x = 0; x < w; x++) { edge(x, 0); edge(x, h - 1); }
  for (let y = 0; y < h; y++) { edge(0, y); edge(w - 1, y); }
  const top = [...bins.values()].sort((a, b) => b.n - a.n)[0];
  if (!top) return { pixels: { width: w, height: h, data }, cleared: 0 };
  const bg = [top.r / top.n, top.g / top.n, top.b / top.n];
  const limit = (Math.max(0, Math.min(100, tolerance)) / 100) * 441.7;
  const near = (i: number) => data[i * 4 + 3] >= 1 && Math.hypot(data[i * 4] - bg[0], data[i * 4 + 1] - bg[1], data[i * 4 + 2] - bg[2]) <= limit;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (i: number) => { if (!seen[i] && near(i)) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  let cleared = 0;
  while (stack.length) {
    const i = stack.pop()!;
    data[i * 4 + 3] = 0; cleared++;
    const x = i % w, y = (i - x) / w;
    if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w);
  }
  return { pixels: { width: w, height: h, data }, cleared };
}
