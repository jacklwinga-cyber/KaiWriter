/**
 * Picture clean-up that runs on raw pixels: Word's "Auto Crop" (trim plain
 * borders), finding a sheet of paper in a camera photo, and turning a photo of
 * a page into a clean scan. Pure functions on RGBA pixel data, so they can be
 * tested without a browser.
 */
import type { CropFrame } from '../components/editor/nodes/imageCrop';

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

const FULL: CropFrame = { left: 0, top: 0, right: 1, bottom: 1 };

const lum = (d: Uint8ClampedArray, i: number) => (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;

/**
 * Auto Crop: the frame left after trimming edges that are one plain colour
 * (white margins round a screenshot or a scan, black bars round a photo).
 * Returns the full frame when there is nothing to trim.
 */
export function trimBorders(px: Pixels, tolerance = 28): CropFrame {
  const { data, width, height } = px;
  if (width < 3 || height < 3) return FULL;
  // The border colour is taken from the four corners; they must agree.
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((p) => p * 4);
  const ref = [0, 1, 2, 3].map((c) => corners.reduce((s, i) => s + data[i + c], 0) / 4);
  const far = (i: number) => {
    if (data[i + 3] < 16 && ref[3] < 16) return false; // transparent border
    return Math.abs(data[i] - ref[0]) > tolerance || Math.abs(data[i + 1] - ref[1]) > tolerance || Math.abs(data[i + 2] - ref[2]) > tolerance || Math.abs(data[i + 3] - ref[3]) > tolerance;
  };
  if (corners.some((i) => [0, 1, 2].some((c) => Math.abs(data[i + c] - ref[c]) > tolerance))) return FULL;
  // A line belongs to the content once a few of its pixels differ (dust and JPEG noise are ignored).
  const rowHas = (y: number) => { let n = 0; for (let x = 0; x < width; x++) if (far((y * width + x) * 4) && ++n > Math.max(1, width * 0.004)) return true; return false; };
  const colHas = (x: number, y0: number, y1: number) => { let n = 0; for (let y = y0; y <= y1; y++) if (far((y * width + x) * 4) && ++n > Math.max(1, (y1 - y0) * 0.004)) return true; return false; };
  let top = 0; while (top < height && !rowHas(top)) top++;
  if (top >= height) return FULL; // all one colour
  let bottom = height - 1; while (bottom > top && !rowHas(bottom)) bottom--;
  let left = 0; while (left < width && !colHas(left, top, bottom)) left++;
  let right = width - 1; while (right > left && !colHas(right, top, bottom)) right--;
  // Keep a hair of the border so the trim doesn't touch the content.
  const pad = Math.round(Math.min(width, height) * 0.01);
  left = Math.max(0, left - pad); top = Math.max(0, top - pad);
  right = Math.min(width - 1, right + pad); bottom = Math.min(height - 1, bottom + pad);
  const frame = { left: left / width, top: top / height, right: (right + 1) / width, bottom: (bottom + 1) / height };
  return frame.right - frame.left > 0.98 && frame.bottom - frame.top > 0.98 ? FULL : frame;
}

/** Otsu's threshold on a 256-bin histogram. */
function otsu(hist: number[], total: number): number {
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sumB += t * hist[t];
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
    if (between > best) { best = between; threshold = t; }
  }
  return threshold;
}

/**
 * Finds a sheet of paper (lighter than what it lies on) in a photo and returns
 * its frame, or null when there is no clear sheet (then the whole photo is kept).
 */
export function findPaper(px: Pixels): CropFrame | null {
  const { data, width, height } = px;
  if (width < 16 || height < 16) return null;
  const hist = new Array<number>(256).fill(0);
  const l = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p++) { const v = Math.round(lum(data, p * 4)); l[p] = v; hist[v]++; }
  const t = otsu(hist, width * height);
  const rows = new Float32Array(height), cols = new Float32Array(width);
  for (let y = 0; y < height; y++) { let n = 0; for (let x = 0; x < width; x++) n += l[y * width + x] > t ? 1 : 0; rows[y] = n / width; }
  // The sheet's rows: the longest run of mostly-light rows.
  const run = (raw: Float32Array, min: number): [number, number] | null => {
    // Lines of writing darken a few rows or columns; bridge those short gaps.
    const reach = Math.max(1, Math.ceil(raw.length * 0.02));
    const a = raw.map((_, i) => { let m = 0; for (let j = Math.max(0, i - reach); j <= Math.min(raw.length - 1, i + reach); j++) m = Math.max(m, raw[j]); return m; });
    let best: [number, number] | null = null, start = -1;
    for (let i = 0; i <= a.length; i++) {
      if (i < a.length && a[i] >= min) { if (start < 0) start = i; continue; }
      if (start >= 0 && (!best || i - 1 - start > best[1] - best[0])) best = [start, i - 1];
      start = -1;
    }
    return best;
  };
  const r = run(rows, 0.3); if (!r) return null;
  for (let x = 0; x < width; x++) { let n = 0; for (let y = r[0]; y <= r[1]; y++) n += l[y * width + x] > t ? 1 : 0; cols[x] = n / (r[1] - r[0] + 1); }
  const c = run(cols, 0.5); if (!c) return null;
  // The bridging widened each run by up to `reach` at both ends; take that back.
  const shrink = (span: [number, number], from: Float32Array, min: number): [number, number] => { let [a, b] = span; while (a < b && from[a] < min) a++; while (b > a && from[b] < min) b--; return [a, b]; };
  [r[0], r[1]] = shrink(r, rows, 0.3); [c[0], c[1]] = shrink(c, cols, 0.5);
  const frame = { left: c[0] / width, top: r[0] / height, right: (c[1] + 1) / width, bottom: (r[1] + 1) / height };
  const area = (frame.right - frame.left) * (frame.bottom - frame.top);
  // Too small to be the page, or the page already fills the photo.
  if (area < 0.15 || area > 0.96) return null;
  return frame;
}

/**
 * Turns a photo of a page into a clean scan: evens out shadows and uneven or
 * coloured light so the paper comes out white and the writing dark. `colour`
 * keeps stamps, logos, signatures and highlights in colour (each colour
 * channel is evened out on its own, which also removes the yellow of lamp
 * light); otherwise the page is greyscale. Changes the pixels in place.
 */
export function cleanScan(px: Pixels, colour = false): void {
  const { data, width, height } = px;
  const block = Math.max(8, Math.round(Math.max(width, height) / 40));
  const bw = Math.ceil(width / block), bh = Math.ceil(height / block);
  const channels = colour ? 3 : 1;
  const value = (i: number, c: number) => (colour ? data[i + c] : lum(data, i));
  // The paper's level in each block: a high percentile, so writing and a few glints don't count.
  const levels = Array.from({ length: channels }, () => new Float32Array(bw * bh));
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    for (let c = 0; c < channels; c++) {
      const vals: number[] = [];
      for (let y = by * block; y < Math.min(height, (by + 1) * block); y += 2) for (let x = bx * block; x < Math.min(width, (bx + 1) * block); x += 2) vals.push(value((y * width + x) * 4, c));
      vals.sort((a, b) => a - b);
      levels[c][by * bw + bx] = Math.max(40, vals[Math.floor(vals.length * 0.9)] ?? 255);
    }
  }
  // Blocks that are mostly ink (a logo, a heading) borrow the level of brighter
  // neighbours. A shadow is only gently darker, so it keeps its own level and
  // is lifted to white rather than leaving a band at its edge.
  const paper = levels.map((lv) => {
    const fixed = lv.slice();
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const y = by + dy, x = bx + dx; if (y >= 0 && y < bh && x >= 0 && x < bw) m = Math.max(m, lv[y * bw + x]); }
      if (lv[by * bw + bx] < m * 0.62) fixed[by * bw + bx] = m;
    }
    // Soften block to block, so no grid shows.
    const soft = fixed.slice();
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const y = by + dy, x = bx + dx; if (y >= 0 && y < bh && x >= 0 && x < bw) { sum += fixed[y * bw + x]; n++; } }
      soft[by * bw + bx] = Math.max(fixed[by * bw + bx], sum / n);
    }
    return soft;
  });
  const at = (lv: Float32Array, x: number, y: number) => {
    const fx = Math.min(bw - 1, Math.max(0, x / block - 0.5)), fy = Math.min(bh - 1, Math.max(0, y / block - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1);
    const ax = fx - x0, ay = fy - y0;
    return (lv[y0 * bw + x0] * (1 - ax) + lv[y0 * bw + x1] * ax) * (1 - ay) + (lv[y1 * bw + x0] * (1 - ax) + lv[y1 * bw + x1] * ax) * ay;
  };
  // Light greys go to white, ink gets darker.
  const curve = (v: number) => { const n = Math.min(1, v); return n > 0.88 ? 255 : Math.round(255 * Math.pow(n / 0.88, 1.6)); };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (colour) { for (let c = 0; c < 3; c++) data[i + c] = curve(data[i + c] / at(paper[c], x, y)); }
    else { const v = curve(lum(data, i) / at(paper[0], x, y)); data[i] = data[i + 1] = data[i + 2] = v; }
    data[i + 3] = 255;
  }
}
