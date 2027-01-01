/**
 * Finding a page's four corners in a photo, and flattening it, like a
 * phone scanner app: the page is found by its four straight edges (not by
 * being brighter than the desk), so a white card on a white worktop, a
 * tilted page or a page seen at an angle are found too. Pure functions on
 * RGBA pixels, so they can be tested without a browser.
 */
import type { Pixels } from './documentScan';

export interface Point { x: number; y: number }
/** Corners as fractions of the picture: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

export const FULL_QUAD: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

interface Line { theta: number; rho: number; votes: number }

const BINS = 16; // edge directions, 22.5° each, over the full circle (so the light side is known)

/** Smooths one channel with a 5×5 Gaussian. */
function blur(src: Float32Array, w: number, h: number): Float32Array {
  const k = [1, 4, 6, 4, 1];
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0; for (let i = -2; i <= 2; i++) s += k[i + 2] * src[y * w + Math.min(w - 1, Math.max(0, x + i))];
    tmp[y * w + x] = s / 16;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0; for (let i = -2; i <= 2; i++) s += k[i + 2] * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x];
    out[y * w + x] = s / 16;
  }
  return out;
}

/**
 * Edges: gradient strength and direction, taken from whichever colour
 * channel changes most, so a pink card on a cream worktop counts even when
 * both are as bright. Thinned to one pixel and kept where clearly stronger
 * than the picture's texture.
 */
export function edges(px: Pixels) {
  const { data, width: w, height: h } = px;
  const ch = [0, 1, 2].map((c) => { const a = new Float32Array(w * h); for (let p = 0; p < w * h; p++) a[p] = data[p * 4 + c]; return blur(a, w, h); });
  const mag = new Float32Array(w * h), gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    let best = -1, bx = 0, by = 0;
    for (const a of ch) {
      const i = y * w + x;
      const sx = (a[i - w + 1] + 2 * a[i + 1] + a[i + w + 1]) - (a[i - w - 1] + 2 * a[i - 1] + a[i + w - 1]);
      const sy = (a[i + w - 1] + 2 * a[i + w] + a[i + w + 1]) - (a[i - w - 1] + 2 * a[i - w] + a[i - w + 1]);
      const m = sx * sx + sy * sy;
      if (m > best) { best = m; bx = sx; by = sy; }
    }
    const i = y * w + x;
    mag[i] = Math.sqrt(best); gx[i] = bx; gy[i] = by;
  }
  // Thin: keep a pixel only where it is the strongest across the edge.
  const thin = new Float32Array(w * h);
  const values: number[] = [];
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, m = mag[i];
    if (m < 4) continue;
    const dx = gx[i] / m, dy = gy[i] / m;
    const ox = Math.round(dx), oy = Math.round(dy);
    if (m >= mag[i + oy * w + ox] && m > mag[i - oy * w - ox]) { thin[i] = m; values.push(m); }
  }
  values.sort((a, b) => a - b);
  // Keep the stronger part of the edges: enough for a faint card edge, not every speck of texture.
  const floor = Math.max(10, values[Math.floor(values.length * 0.55)] ?? 0);
  const on = new Uint8Array(w * h);
  const dir = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (thin[i] < floor) continue;
    on[i] = 1;
    const a = Math.atan2(gy[i], gx[i]); // points from dark to light
    dir[i] = ((Math.round((a / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS;
  }
  return { on, dir, gx, gy, mag };
}

/** Straight lines through the edges (Hough transform), strongest first. */
export function lines(on: Uint8Array, gx: Float32Array, gy: Float32Array, w: number, h: number, max = 40): Line[] {
  const T = 180, diag = Math.ceil(Math.hypot(w, h)), R = 2 * diag + 1;
  const acc = new Uint16Array(T * R);
  const cos = new Float32Array(T), sin = new Float32Array(T);
  for (let t = 0; t < T; t++) { cos[t] = Math.cos((t * Math.PI) / T); sin[t] = Math.sin((t * Math.PI) / T); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!on[i]) continue;
    // Vote only for lines running along this edge (±8°), which keeps texture quiet.
    let t0 = Math.round((Math.atan2(gy[i], gx[i]) * T) / Math.PI);
    t0 = ((t0 % T) + T) % T;
    for (let d = -8; d <= 8; d++) {
      const t = (t0 + d + T) % T;
      const r = Math.round(x * cos[t] + y * sin[t]) + diag;
      acc[t * R + r]++;
    }
  }
  const peaks: Line[] = [];
  const minVotes = Math.max(12, Math.round(Math.min(w, h) * 0.06));
  for (let t = 0; t < T; t++) for (let r = 0; r < R; r++) {
    const v = acc[t * R + r];
    if (v < minVotes) continue;
    let top = true;
    for (let dt = -1; dt <= 1 && top; dt++) for (let dr = -2; dr <= 2; dr++) {
      if (!dt && !dr) continue;
      let tt = t + dt, rr = r + dr;
      if (tt < 0) { tt += T; rr = R - 1 - rr; } else if (tt >= T) { tt -= T; rr = R - 1 - rr; }
      if (rr < 0 || rr >= R) continue;
      const o = acc[tt * R + rr];
      if (o > v || (o === v && (dt < 0 || (dt === 0 && dr < 0)))) { top = false; break; }
    }
    if (top) peaks.push({ theta: (t * Math.PI) / T, rho: r - diag, votes: v });
  }
  peaks.sort((a, b) => b.votes - a.votes);
  return peaks.slice(0, max);
}

const meet = (a: Line, b: Line): Point | null => {
  const c1 = Math.cos(a.theta), s1 = Math.sin(a.theta), c2 = Math.cos(b.theta), s2 = Math.sin(b.theta);
  const det = c1 * s2 - s1 * c2;
  if (Math.abs(det) < 1e-6) return null;
  return { x: (a.rho * s2 - b.rho * s1) / det, y: (c1 * b.rho - c2 * a.rho) / det };
};

/** Puts four corners in order: top-left, top-right, bottom-right, bottom-left. */
export function orderCorners(points: Point[]): Quad {
  const cx = points.reduce((s, p) => s + p.x, 0) / 4, cy = points.reduce((s, p) => s + p.y, 0) / 4;
  const around = [...points].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  // Start from the corner nearest the top-left.
  let start = 0;
  around.forEach((p, i) => { if (p.x + p.y < around[start].x + around[start].y) start = i; });
  return [0, 1, 2, 3].map((k) => around[(start + k) % 4]) as Quad;
}

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** True when the corners make a proper four-sided shape (no crossed or folded sides). */
export function isConvex(q: Quad): boolean {
  const signs = [0, 1, 2, 3].map((i) => Math.sign(cross(q[i], q[(i + 1) % 4], q[(i + 2) % 4])));
  return signs.every((s) => s !== 0 && s === signs[0]);
}

export function quadArea(q: Quad): number {
  let a = 0;
  for (let i = 0; i < 4; i++) { const p = q[i], n = q[(i + 1) % 4]; a += p.x * n.y - n.x * p.y; }
  return Math.abs(a) / 2;
}

/**
 * How much of each line is backed by real edge, as running totals along the
 * line, so any stretch of it can be checked at once. Kept separately for each
 * light side (dark-to-light pointing along the line's normal, or against it).
 */
interface Profile { line: Line; diag: number; plus: Int32Array; minus: Int32Array }

function profile(line: Line, on: Uint8Array, dir: Uint8Array, w: number, h: number): Profile {
  const diag = Math.ceil(Math.hypot(w, h));
  const c = Math.cos(line.theta), s = Math.sin(line.theta);
  const nb = ((Math.round((line.theta / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS, ob = (nb + BINS / 2) % BINS;
  const near = (d: number, t: number) => { const diff = Math.abs(d - t) % BINS; return Math.min(diff, BINS - diff) <= 1; };
  const plus = new Int32Array(2 * diag + 2), minus = new Int32Array(2 * diag + 2);
  for (let t = -diag; t <= diag; t++) {
    const x = Math.round(line.rho * c - t * s), y = Math.round(line.rho * s + t * c);
    let p = 0, m = 0;
    if (x >= -2 && y >= -2 && x < w + 2 && y < h + 2) {
      for (let dy = -2; dy <= 2 && !(p && m); dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const i = yy * w + xx;
        if (!on[i]) continue;
        if (!p && near(dir[i], nb)) p = 1;
        else if (!m && near(dir[i], ob)) m = 1;
      }
    }
    const k = t + diag + 1;
    plus[k] = plus[k - 1] + p; minus[k] = minus[k - 1] + m;
  }
  return { line, diag, plus, minus };
}

/** Position of a point along a line (the same measure the profile uses). */
const along = (l: Line, p: Point) => -p.x * Math.sin(l.theta) + p.y * Math.cos(l.theta);

/**
 * How well the side from `a` to `b` on this line is backed by edge: share of
 * its length (and of each third of it) on edge, and which way it is lighter.
 */
function sideSupport(pr: Profile, a: Point, b: Point, inside: Point) {
  let t1 = along(pr.line, a), t2 = along(pr.line, b);
  if (t1 > t2) [t1, t2] = [t2, t1];
  const len = t2 - t1;
  // Corners are often rounded or shaded, so their ends are not counted.
  const from = Math.round(t1 + len * 0.06), to = Math.round(t2 - len * 0.06);
  const inPlus = inside.x * Math.cos(pr.line.theta) + inside.y * Math.sin(pr.line.theta) > pr.line.rho;
  const count = (lo: number, hi: number) => {
    const L = Math.max(-pr.diag, lo) + pr.diag, H = Math.min(pr.diag, hi) + pr.diag + 1;
    if (H <= L) return { light: 0, dark: 0, n: Math.max(1, hi - lo + 1) };
    const p = pr.plus[H] - pr.plus[L], m = pr.minus[H] - pr.minus[L];
    // Light inside: dark-to-light points into the page.
    return inPlus ? { light: p, dark: m, n: hi - lo + 1 } : { light: m, dark: p, n: hi - lo + 1 };
  };
  const all = count(from, to);
  const third = Math.max(1, Math.round((to - from) / 3));
  const parts = [count(from, from + third - 1), count(from + third, to - third), count(to - third + 1, to)];
  const hits = (c: { light: number; dark: number }) => Math.max(c.light, c.dark);
  return {
    ratio: Math.min(1, hits(all) / all.n),
    lighter: all.light + all.dark ? all.light / (all.light + all.dark) : 0.5,
    thirds: Math.min(...parts.map((c) => Math.min(1, hits(c) / c.n))),
    length: len,
  };
}

/** Moves each side onto the edge points along it (least squares), for sharper corners. */
function refine(q: Point[], on: Uint8Array, w: number, h: number): Point[] {
  const fitted: Line[] = [];
  for (let k = 0; k < 4; k++) {
    const a = q[k], b = q[(k + 1) % 4];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = (b.y - a.y) / len, ny = -(b.x - a.x) / len;
    const pts: Point[] = [];
    for (let s = 0; s <= len; s++) {
      const f = s / len;
      if (f < 0.08 || f > 0.92) continue;
      const x0 = a.x + (b.x - a.x) * f, y0 = a.y + (b.y - a.y) * f;
      let best: Point | null = null, bd = 3.5;
      for (let d = -3; d <= 3; d++) {
        const x = Math.round(x0 + nx * d), y = Math.round(y0 + ny * d);
        if (x < 0 || y < 0 || x >= w || y >= h || !on[y * w + x]) continue;
        if (Math.abs(d) < bd) { bd = Math.abs(d); best = { x, y }; }
      }
      if (best) pts.push(best);
    }
    if (pts.length < 8) return q;
    const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length, my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const p of pts) { sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; sxy += (p.x - mx) * (p.y - my); }
    const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy); // direction of the line
    const theta = angle + Math.PI / 2; // its normal
    fitted.push({ theta, rho: mx * Math.cos(theta) + my * Math.sin(theta), votes: 0 });
  }
  const out: Point[] = [];
  for (let k = 0; k < 4; k++) { const p = meet(fitted[(k + 3) % 4], fitted[k]); if (!p) return q; out.push(p); }
  // Keep the refinement only if it stays close (it should move corners a pixel or two).
  return out.every((p, i) => Math.hypot(p.x - q[i].x, p.y - q[i].y) < Math.max(6, Math.min(w, h) * 0.03)) ? out : q;
}

/**
 * Snaps the corners exactly onto the page's edges in a bigger copy of the
 * photo (the first search runs on a small copy, so it can be a few pixels
 * off, which leaves a sliver of desk along the scan's edge). For each side,
 * looks across the edge at many points for the step from page to desk,
 * fits a straight line through the strongest steps (dropping stray ones,
 * such as a shadow or a finger) and meets the lines again. Sides it can't
 * follow keep their place. Corners are fractions of the picture.
 */
export function sharpenCorners(px: Pixels, quad: Quad): Quad {
  const { data, width: w, height: h } = px;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  const at = (x: number, y: number) => {
    if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return NaN;
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = x - x0, fy = y - y0;
    return (lum[y0 * w + x0] * (1 - fx) + lum[y0 * w + x1] * fx) * (1 - fy) + (lum[y1 * w + x0] * (1 - fx) + lum[y1 * w + x1] * fx) * fy;
  };
  const q = quad.map((p) => ({ x: p.x * (w - 1), y: p.y * (h - 1) }));
  const cx = q.reduce((s, p) => s + p.x, 0) / 4, cy = q.reduce((s, p) => s + p.y, 0) / 4;
  const reach = Math.max(4, Math.hypot(w, h) * 0.012);
  const inset = Math.max(1, Math.hypot(w, h) * 0.0012);
  const lines: (Line | null)[] = [];
  for (let k = 0; k < 4; k++) {
    const a = q[k], b = q[(k + 1) % 4];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 20) { lines.push(null); continue; }
    let nx = (b.y - a.y) / len, ny = -(b.x - a.x) / len; // normal
    const mxs = (a.x + b.x) / 2, mys = (a.y + b.y) / 2;
    if ((mxs - cx) * nx + (mys - cy) * ny < 0) { nx = -nx; ny = -ny; } // point outward
    const n = Math.max(12, Math.min(80, Math.round(len / 6)));
    const step = 0.5, span = Math.ceil(reach / step);
    // For each point along the side: the strongest step from lighter to darker
    // (and darker to lighter) going outward, averaged over a few pixels each
    // side and a few pixels along the edge, so desk texture doesn't win.
    const light: { x: number; y: number; v: number }[] = [], dark: { x: number; y: number; v: number }[] = [];
    for (let i = 0; i < n; i++) {
      const f = 0.1 + 0.8 * (i / (n - 1));
      const x0 = a.x + (b.x - a.x) * f, y0 = a.y + (b.y - a.y) * f;
      const prof: number[] = [];
      for (let j = -span - 4; j <= span + 4; j++) {
        const d = j * step;
        let v = 0, c = 0;
        for (const t of [-3, -1.5, 0, 1.5, 3]) { const s2 = at(x0 + nx * d - ny * t, y0 + ny * d + nx * t); if (!Number.isNaN(s2)) { v += s2; c++; } }
        prof.push(c ? v / c : NaN);
      }
      let hi = 0, hiD = 0, lo = 0, loD = 0;
      for (let j = 4; j < prof.length - 4; j++) {
        const inner = (prof[j - 1] + prof[j - 2] + prof[j - 3] + prof[j - 4]) / 4, outer = (prof[j + 1] + prof[j + 2] + prof[j + 3] + prof[j + 4]) / 4;
        const v = inner - outer;
        if (Number.isNaN(v)) continue;
        const d = (j - span - 4) * step;
        if (v > hi) { hi = v; hiD = d; }
        if (-v > lo) { lo = -v; loD = d; }
      }
      // A pixel inside the step, so the soft edge itself (half page, half desk) stays out of the scan.
      if (hi > 6) light.push({ x: x0 + nx * (hiD - inset), y: y0 + ny * (hiD - inset), v: hi });
      if (lo > 6) dark.push({ x: x0 + nx * (loD - inset), y: y0 + ny * (loD - inset), v: lo });
    }
    // The page is lighter than the desk on this side, or darker: go with whichever is stronger.
    const sum = (arr: { v: number }[]) => arr.reduce((t, p) => t + p.v, 0);
    const found = sum(light) >= sum(dark) ? light : dark;
    if (found.length < Math.max(6, n * 0.4)) { lines.push(null); continue; }
    // Fit, drop the worst quarter, fit again.
    const fit = (pts: { x: number; y: number }[]): Line => {
      const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length, my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      let sxx = 0, syy = 0, sxy = 0;
      for (const p of pts) { sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; sxy += (p.x - mx) * (p.y - my); }
      const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy) + Math.PI / 2;
      return { theta, rho: mx * Math.cos(theta) + my * Math.sin(theta), votes: pts.length };
    };
    let line = fit(found);
    const off = (l: Line, p: Point) => Math.abs(p.x * Math.cos(l.theta) + p.y * Math.sin(l.theta) - l.rho);
    const kept = [...found].sort((p1, p2) => off(line, p1) - off(line, p2)).slice(0, Math.ceil(found.length * 0.75));
    line = fit(kept);
    // Only trust it if most points sit on it.
    const close = found.filter((p) => off(line, p) < 1.5).length;
    lines.push(close >= found.length * 0.5 ? line : null);
  }
  if (lines.every((l) => !l)) return quad;
  const orig: Line[] = q.map((a, k) => {
    const b = q[(k + 1) % 4];
    const theta = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
    return { theta, rho: a.x * Math.cos(theta) + a.y * Math.sin(theta), votes: 0 };
  });
  const use = lines.map((l, k) => l ?? orig[k]);
  const out: Point[] = [];
  for (let k = 0; k < 4; k++) {
    const p = meet(use[(k + 3) % 4], use[k]);
    if (!p || Math.hypot(p.x - q[k].x, p.y - q[k].y) > reach * 2) out.push(q[k]); else out.push(p);
  }
  const result = out.map((p) => ({ x: Math.min(1, Math.max(0, p.x / (w - 1))), y: Math.min(1, Math.max(0, p.y / (h - 1))) })) as Quad;
  return isConvex(result) ? result : quad;
}

export interface PageFound { quad: Quad; confidence: number }

/**
 * Finds the page in a photo: the four-sided shape whose sides are best backed
 * by real straight edges. Prefers paper (lighter than what it lies on) and
 * the middle of the picture, like a scanner app. Null when nothing looks like
 * a page; the caller then offers the whole photo for the corners to be
 * placed by hand.
 */
export function findPageCorners(px: Pixels): PageFound | null {
  const { width: w, height: h } = px;
  if (w < 24 || h < 24) return null;
  const { on, dir, gx, gy } = edges(px);
  const found = lines(on, gx, gy, w, h, 220);
  // Brightness, to tell paper from a dark screen with a darker frame round it.
  const lumAt = (x: number, y: number) => {
    const i = (Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))) * 4;
    return (px.data[i] * 299 + px.data[i + 1] * 587 + px.data[i + 2] * 114) / 1000;
  };
  const sampled: number[] = [];
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) sampled.push(lumAt(x, y));
  sampled.sort((a, b) => a - b);
  const median = sampled[Math.floor(sampled.length / 2)];
  const middle = (v: number[]) => { v.sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : median; };
  // Typical brightness (the median, so a logo or lines of writing don't count).
  const meanInside = (q: Point[]) => {
    const vals: number[] = [];
    for (let v = 0.15; v <= 0.86; v += 0.14) for (let u = 0.15; u <= 0.86; u += 0.14) {
      const tx = q[0].x + (q[1].x - q[0].x) * u, ty = q[0].y + (q[1].y - q[0].y) * u;
      const bx = q[3].x + (q[2].x - q[3].x) * u, by = q[3].y + (q[2].y - q[3].y) * u;
      vals.push(lumAt(tx + (bx - tx) * v, ty + (by - ty) * v));
    }
    return middle(vals);
  };
  // Brightness just outside the shape, all the way round.
  // Sides where it is lighter just inside than a little way outside, each side compared in its own light.
  const lighterSides = (q: Point[], inside: Point) => {
    const near = Math.max(3, minSide * 0.03), far = Math.max(5, minSide * 0.06);
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4], len = Math.hypot(b.x - a.x, b.y - a.y);
      let nx = (b.y - a.y) / len, ny = -(b.x - a.x) / len;
      if ((inside.x - (a.x + b.x) / 2) * nx + (inside.y - (a.y + b.y) / 2) * ny > 0) { nx = -nx; ny = -ny; }
      const ins: number[] = [], outs: number[] = [];
      for (let u = 0.2; u <= 0.81; u += 0.15) {
        const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u;
        ins.push(lumAt(x - nx * near, y - ny * near));
        const ox = x + nx * far, oy = y + ny * far;
        if (ox >= 0 && oy >= 0 && ox <= w - 1 && oy <= h - 1) outs.push(lumAt(ox, oy));
      }
      if (!outs.length || middle(ins) >= middle(outs) + 3) n++;
    }
    return n;
  };


  const minSide = Math.min(w, h);
  const n = found.length;
  const P = found.map((l) => profile(l, on, dir, w, h));
  // Corners: two lines crossing well inside the picture, each with edge running
  // away from the crossing. Checking these first rules out almost every
  // combination of lines before the slower whole-side checks.
  const corner: (Point | null)[] = new Array(n * n).fill(null);
  const reach = Math.max(6, Math.round(minSide * 0.12)), skip = Math.max(2, Math.round(minSide * 0.03));
  const leaves = (pr: Profile, t: number) => {
    const hits = (lo: number, hi: number) => {
      const L = Math.max(-pr.diag, lo) + pr.diag, H = Math.min(pr.diag, hi) + pr.diag + 1;
      return H <= L ? 0 : Math.max(pr.plus[H] - pr.plus[L], pr.minus[H] - pr.minus[L]) / (hi - lo + 1);
    };
    const r = Math.round(t);
    return hits(r + skip, r + reach) >= 0.5 || hits(r - reach, r - skip) >= 0.5;
  };
  const margin = minSide * 0.01;
  const adj: number[][] = found.map(() => []);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = Math.abs(found[i].theta - found[j].theta);
    if (Math.min(d, Math.PI - d) < (45 * Math.PI) / 180) continue;
    const c = meet(found[i], found[j]);
    if (!c || c.x < -margin || c.y < -margin || c.x > w - 1 + margin || c.y > h - 1 + margin) continue;
    if (!leaves(P[i], along(found[i], c)) || !leaves(P[j], along(found[j], c))) continue;
    corner[i * n + j] = corner[j * n + i] = c;
    adj[i].push(j); adj[j].push(i);
  }
  const parallel = (a: number, b: number) => { const d = Math.abs(found[a].theta - found[b].theta); return Math.min(d, Math.PI - d) < (32 * Math.PI) / 180; };
  // Paper wins over a dark shape (a phone, a laptop) whenever there is any; a dark sheet is kept only if nothing else is found.
  type Candidate = { quad: Point[]; score: number; confidence: number };
  let best = null as Candidate | null;
  let bestDark = null as Candidate | null;
  const centre = { x: w / 2, y: h / 2 };
  const cosLimit = Math.cos((50 * Math.PI) / 180);
  // Four lines a1, b1, a2, b2 round the page, each meeting the next at a corner.
  for (let i1 = 0; i1 < n; i1++) for (const j1 of adj[i1]) {
    if (j1 < i1) continue;
    for (const i2 of adj[j1]) {
      if (i2 <= i1 || !parallel(i1, i2)) continue;
      for (const j2 of adj[i2]) {
        if (j2 <= j1 || !parallel(j1, j2) || !corner[j2 * n + i1]) continue;
        const pa = P[i1], pb = P[j1], pa2 = P[i2], pb2 = P[j2];
        const c = [corner[i1 * n + j1], corner[j1 * n + i2], corner[i2 * n + j2], corner[j2 * n + i1]];
        const pts = c as Point[];
        // Sides in order round the shape: a1 (c3→c0), b1 (c0→c1), a2 (c1→c2), b2 (c2→c3).
        const ring: Quad = [pts[0], pts[1], pts[2], pts[3]];
        if (!isConvex(ring)) continue;
        const area = quadArea(ring) / (w * h);
        if (area < 0.02 || area > 0.98) continue;
        let angles = true;
        for (let k = 0; k < 4 && angles; k++) {
          const p = ring[k], nx = ring[(k + 1) % 4], m = ring[(k + 3) % 4];
          const v1x = nx.x - p.x, v1y = nx.y - p.y, v2x = m.x - p.x, v2y = m.y - p.y;
          if (Math.abs((v1x * v2x + v1y * v2y) / (Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y))) > cosLimit) angles = false;
        }
        if (!angles) continue;
        const inside = { x: (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4, y: (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4 };
        const sides = [
          sideSupport(pa, pts[3], pts[0], inside), sideSupport(pb, pts[0], pts[1], inside),
          sideSupport(pa2, pts[1], pts[2], inside), sideSupport(pb2, pts[2], pts[3], inside),
        ];
        const weakest = Math.min(...sides.map((s) => s.ratio));
        if (weakest < 0.5 || sides.some((s) => s.thirds < 0.25)) continue;
        // All four sides should agree which side is lighter (a real sheet, not a crossing of unrelated lines).
        const lighter = sides.every((s) => s.lighter >= 0.6), darker = sides.every((s) => s.lighter <= 0.4);
        if (!lighter && !darker) continue;
        // Paper is lighter than what it lies on, all round; a dark sheet clearly darker.
        // (Rules out a strip of worktop between two veins, or a screen inside its frame.)
        const paper = lighter && lighterSides(pts, inside) >= 2 && meanInside(pts) >= median - 25;
        if (!paper && !(darker && meanInside(pts) <= median - 30)) continue;
        const supported = sides.reduce((s, d) => s + d.ratio * d.length, 0);
        const off = Math.hypot(inside.x - centre.x, inside.y - centre.y) / Math.hypot(w / 2, h / 2);
        const score = supported * weakest * weakest * (1 - 0.45 * off);
        if (paper) { if (!best || score > best.score) best = { quad: orderCorners(pts), score, confidence: weakest }; }
        else if (!bestDark || score > bestDark.score) bestDark = { quad: orderCorners(pts), score, confidence: weakest };
      }
    }
  }
  best ??= bestDark;
  if (!best) return null;
  const q = refine(best.quad, on, w, h);
  const fx = (p: Point): Point => ({ x: Math.min(1, Math.max(0, p.x / (w - 1))), y: Math.min(1, Math.max(0, p.y / (h - 1))) });
  return { quad: q.map(fx) as Quad, confidence: Math.round(best.confidence * 100) / 100 };
}

// ---------------------------------------------------------------------------
// Flattening the page

/** Solves the 3×3 projective map that sends unit-square corners to the quad (pixels). */
function squareToQuad(q: Point[]): number[] {
  const [p0, p1, p2, p3] = q;
  const sx = p0.x - p1.x + p2.x - p3.x, sy = p0.y - p1.y + p2.y - p3.y;
  if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) {
    return [p1.x - p0.x, p2.x - p1.x, p0.x, p1.y - p0.y, p2.y - p1.y, p0.y, 0, 0, 1];
  }
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, hh = (dx1 * sy - sx * dy1) / det;
  return [p1.x - p0.x + g * p1.x, p3.x - p0.x + hh * p3.x, p0.x, p1.y - p0.y + g * p1.y, p3.y - p0.y + hh * p3.y, p0.y, g, hh, 1];
}

/**
 * The page's real width ÷ height, allowing for the camera's angle (the near
 * edge looks longer than the far one). Uses the method from Zhang & He's
 * whiteboard scanning; falls back to the side lengths when the photo was taken
 * straight on.
 */
export function pageAspect(q: Quad, width: number, height: number): number {
  const P = q.map((p) => ({ x: p.x * width, y: p.y * height }));
  const sides = () => {
    const w = (Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y) + Math.hypot(P[2].x - P[3].x, P[2].y - P[3].y)) / 2;
    const h = (Math.hypot(P[3].x - P[0].x, P[3].y - P[0].y) + Math.hypot(P[2].x - P[1].x, P[2].y - P[1].y)) / 2;
    return w / h;
  };
  const u0 = width / 2, v0 = height / 2;
  // m1 top-left, m2 top-right, m3 bottom-left, m4 bottom-right, with the picture centre as origin.
  const m = [P[0], P[1], P[3], P[2]].map((p) => [p.x - u0, p.y - v0, 1]);
  const crossV = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k2 = dot(crossV(m[0], m[3]), m[2]) / dot(crossV(m[1], m[3]), m[2]);
  const k3 = dot(crossV(m[0], m[3]), m[1]) / dot(crossV(m[2], m[3]), m[1]);
  const n2 = m[1].map((v, i) => k2 * v - m[0][i]), n3 = m[2].map((v, i) => k3 * v - m[0][i]);
  const fallback = sides();
  const diag = Math.hypot(width, height);
  // The lens's focal length, worked out from the photo when the page is tilted
  // both ways; otherwise a typical phone or webcam lens (about 70° across).
  let f2 = (0.75 * Math.max(width, height)) ** 2;
  if (Math.abs(n2[2]) > 1e-4 && Math.abs(n3[2]) > 1e-4) {
    const est = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
    if (est > 0 && Math.sqrt(est) > diag * 0.3 && Math.sqrt(est) < diag * 4) f2 = est;
  }
  const r = Math.sqrt((n2[0] ** 2 + n2[1] ** 2 + f2 * n2[2] ** 2) / (n3[0] ** 2 + n3[1] ** 2 + f2 * n3[2] ** 2));
  return Number.isFinite(r) && r > 0.05 && r < 20 ? r : fallback;
}

/** The flattened page's size in pixels: as sharp as the photo allows, at most `maxEdge`. */
export function pageSize(q: Quad, width: number, height: number, maxEdge = 2400): { width: number; height: number } {
  const P = q.map((p) => ({ x: p.x * width, y: p.y * height }));
  const long = Math.max(
    Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y), Math.hypot(P[2].x - P[3].x, P[2].y - P[3].y),
    Math.hypot(P[3].x - P[0].x, P[3].y - P[0].y), Math.hypot(P[2].x - P[1].x, P[2].y - P[1].y),
  );
  const ratio = pageAspect(q, width, height);
  const edge = Math.min(maxEdge, Math.max(16, Math.round(long)));
  return ratio >= 1
    ? { width: edge, height: Math.max(1, Math.round(edge / ratio)) }
    : { width: Math.max(1, Math.round(edge * ratio)), height: edge };
}

/** Flattens the page inside `q` into a straight-on picture of `out` size. */
export function flattenPage(src: Pixels, q: Quad, out: { width: number; height: number }): Pixels {
  const { data, width: sw, height: sh } = src;
  const H = squareToQuad(q.map((p) => ({ x: p.x * (sw - 1), y: p.y * (sh - 1) })));
  const { width: ow, height: oh } = out;
  const res = new Uint8ClampedArray(ow * oh * 4);
  for (let y = 0; y < oh; y++) {
    const v = oh > 1 ? y / (oh - 1) : 0;
    for (let x = 0; x < ow; x++) {
      const u = ow > 1 ? x / (ow - 1) : 0;
      const z = H[6] * u + H[7] * v + H[8];
      let fx = (H[0] * u + H[1] * v + H[2]) / z, fy = (H[3] * u + H[4] * v + H[5]) / z;
      fx = Math.min(sw - 1, Math.max(0, fx)); fy = Math.min(sh - 1, Math.max(0, fy));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1);
      const ax = fx - x0, ay = fy - y0;
      const o = (y * ow + x) * 4;
      const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
      for (let c = 0; c < 3; c++) {
        res[o + c] = (data[i00 + c] * (1 - ax) + data[i10 + c] * ax) * (1 - ay) + (data[i01 + c] * (1 - ax) + data[i11 + c] * ax) * ay;
      }
      res[o + 3] = 255;
    }
  }
  return { data: res, width: ow, height: oh };
}

/** Turns a cleaned page to pure black and white (for faxes, forms and plain text). */
export function blackAndWhite(px: Pixels, threshold = 185): void {
  const { data } = px;
  for (let i = 0; i < data.length; i += 4) {
    const v = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000 < threshold ? 0 : 255;
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
}

/** Turns pixels a quarter turn (clockwise when `turns` is 1). */
export function rotatePixels(px: Pixels, turns: number): Pixels {
  const t = ((turns % 4) + 4) % 4;
  if (!t) return px;
  const { data, width: w, height: h } = px;
  const ow = t % 2 ? h : w, oh = t % 2 ? w : h;
  const res = new Uint8ClampedArray(ow * oh * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [nx, ny] = t === 1 ? [h - 1 - y, x] : t === 2 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x];
    const i = (y * w + x) * 4, o = (ny * ow + nx) * 4;
    res[o] = data[i]; res[o + 1] = data[i + 1]; res[o + 2] = data[i + 2]; res[o + 3] = data[i + 3];
  }
  return { data: res, width: ow, height: oh };
}
