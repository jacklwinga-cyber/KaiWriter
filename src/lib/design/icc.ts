/**
 * A small ICC colour engine for print: reads a CMYK output (printer) profile and converts
 * sRGB colours to that press's CMYK through Lab, as a colour-managed RIP would.
 *
 * Supports ICC v2 and v4 lookup tables (mft1, mft2, mAB, mBA) with 'curv' and 'para'
 * curves. When a profile has RGB→CMYK tables (B2A) they are used directly; when it only
 * describes CMYK→Lab (A2B), the conversion is found by searching that table instead.
 */

export type Intent = 'perceptual' | 'relative' | 'saturation';
type Vec = number[];
interface Lut { inputs: number; outputs: number; eval: (v: Vec) => Vec; pcs: 'lab2' | 'lab4' | 'xyz' }
export interface IccProfile {
  description: string;
  copyright: string;
  /** The characterisation data the profile was made from ('targ' tag), when present. */
  target: string;
  version: string;
  deviceClass: string;
  colourSpace: string;
  pcs: 'Lab' | 'XYZ';
  a2b: Partial<Record<0 | 1 | 2, Lut>>;
  b2a: Partial<Record<0 | 1 | 2, Lut>>;
  bytes: Uint8Array;
}

const sig = (dv: DataView, o: number) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
const s15 = (dv: DataView, o: number) => dv.getInt32(o) / 65536;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---------- Curves ----------
type Curve = (v: number) => number;
const identity: Curve = (v) => v;
function tableCurve(t: number[]): Curve {
  if (t.length === 0) return identity;
  if (t.length === 1) { const g = t[0]; return (v) => Math.pow(clamp01(v), g); }
  const n = t.length - 1;
  return (v) => { const x = clamp01(v) * n; const i = Math.min(n - 1, Math.floor(x)); const f = x - i; return t[i] + (t[i + 1] - t[i]) * f; };
}
/** Reads one curve ('curv' or 'para') and returns it with its size in bytes (4-byte aligned). */
function readCurve(dv: DataView, o: number): [Curve, number] {
  const type = sig(dv, o);
  if (type === 'curv') {
    const n = dv.getUint32(o + 8);
    if (n === 1) { const g = dv.getUint16(o + 12) / 256; return [(v) => Math.pow(clamp01(v), g), (12 + 2 + 3) & ~3]; }
    const t: number[] = []; for (let i = 0; i < n; i++) t.push(dv.getUint16(o + 12 + i * 2) / 65535);
    return [tableCurve(t), (12 + n * 2 + 3) & ~3];
  }
  if (type === 'para') {
    const fn = dv.getUint16(o + 8);
    const counts = [1, 3, 4, 5, 7][fn] ?? 1;
    const p: number[] = []; for (let i = 0; i < counts; i++) p.push(s15(dv, o + 12 + i * 4));
    const [g, a = 1, b = 0, c = 0, d = 0, e = 0, f = 0] = p;
    const curve: Curve = (x) => {
      x = clamp01(x);
      switch (fn) {
        case 0: return Math.pow(x, g);
        case 1: return x >= -b / a ? Math.pow(a * x + b, g) : 0;
        case 2: return x >= -b / a ? Math.pow(a * x + b, g) + c : c;
        case 3: return x >= d ? Math.pow(a * x + b, g) : c * x;
        default: return x >= d ? Math.pow(a * x + b, g) + e : c * x + f;
      }
    };
    return [(x) => clamp01(curve(x)), (12 + counts * 4 + 3) & ~3];
  }
  throw new Error(`Unsupported curve type ${type}.`);
}

// ---------- Multidimensional table ----------
/** Multilinear interpolation in an n-dimensional grid of outputs. */
function clut(grid: number[], inputs: number, outputs: number, data: Float64Array): (v: Vec) => Vec {
  const strides: number[] = new Array(inputs);
  let s = outputs;
  for (let i = inputs - 1; i >= 0; i--) { strides[i] = s; s *= grid[i]; }
  return (v) => {
    const base: number[] = []; const frac: number[] = [];
    for (let i = 0; i < inputs; i++) {
      const g = grid[i] - 1; const x = clamp01(v[i]) * g;
      const k = Math.min(g - 1, Math.floor(x));
      base.push(Math.max(0, k)); frac.push(g === 0 ? 0 : x - Math.max(0, k));
    }
    const out = new Array(outputs).fill(0);
    const corners = 1 << inputs;
    for (let c = 0; c < corners; c++) {
      let w = 1; let off = 0;
      for (let i = 0; i < inputs; i++) {
        const bit = (c >> i) & 1;
        w *= bit ? frac[i] : 1 - frac[i];
        off += (base[i] + (grid[i] > 1 ? bit : 0)) * strides[i];
      }
      if (w === 0) continue;
      for (let o = 0; o < outputs; o++) out[o] += w * data[off + o];
    }
    return out;
  };
}

// ---------- Lookup table tags ----------
function readMft(dv: DataView, o: number, pcsIsLab: boolean): Lut {
  const type = sig(dv, o);
  const bytes = type === 'mft1' ? 1 : 2;
  const inputs = dv.getUint8(o + 8); const outputs = dv.getUint8(o + 9); const g = dv.getUint8(o + 10);
  const m = Array.from({ length: 9 }, (_, i) => s15(dv, o + 12 + i * 4));
  let p = o + 48;
  let inN = 256; let outN = 256;
  if (bytes === 2) { inN = dv.getUint16(o + 48); outN = dv.getUint16(o + 50); p = o + 52; }
  const max = bytes === 1 ? 255 : 65535;
  const rd = (q: number) => (bytes === 1 ? dv.getUint8(q) : dv.getUint16(q)) / max;
  const inCurves: Curve[] = [];
  for (let i = 0; i < inputs; i++) { const t: number[] = []; for (let k = 0; k < inN; k++) t.push(rd(p + (i * inN + k) * bytes)); inCurves.push(tableCurve(t)); }
  p += inputs * inN * bytes;
  const size = Math.pow(g, inputs) * outputs;
  const data = new Float64Array(size); for (let i = 0; i < size; i++) data[i] = rd(p + i * bytes);
  p += size * bytes;
  const outCurves: Curve[] = [];
  for (let i = 0; i < outputs; i++) { const t: number[] = []; for (let k = 0; k < outN; k++) t.push(rd(p + (i * outN + k) * bytes)); outCurves.push(tableCurve(t)); }
  const table = clut(new Array(inputs).fill(g), inputs, outputs, data);
  const isIdentity = m[0] === 1 && m[4] === 1 && m[8] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 0 && m[5] === 0 && m[6] === 0 && m[7] === 0;
  return {
    inputs, outputs, pcs: pcsIsLab ? 'lab2' : 'xyz',
    eval: (v) => {
      let x = v.slice(0, inputs);
      if (inputs === 3 && !pcsIsLab && !isIdentity) x = [m[0] * x[0] + m[1] * x[1] + m[2] * x[2], m[3] * x[0] + m[4] * x[1] + m[5] * x[2], m[6] * x[0] + m[7] * x[1] + m[8] * x[2]];
      x = x.map((xv, i) => inCurves[i](xv));
      return table(x).map((y, i) => outCurves[i](y));
    },
  };
}

function readCurveSet(dv: DataView, o: number, n: number): Curve[] {
  const out: Curve[] = []; let p = o;
  for (let i = 0; i < n; i++) { const [c, len] = readCurve(dv, p); out.push(c); p += len; }
  return out;
}

function readMab(dv: DataView, o: number, pcsIsLab: boolean): Lut {
  const type = sig(dv, o);
  const inputs = dv.getUint8(o + 8); const outputs = dv.getUint8(o + 9);
  const [offB, offMat, offM, offClut, offA] = [12, 16, 20, 24, 28].map((k) => dv.getUint32(o + k));
  const aToB = type === 'mAB';
  // In mAB the order is A → CLUT → M → Matrix → B; in mBA it is B → Matrix → M → CLUT → A.
  const aN = aToB ? inputs : outputs; const bN = aToB ? outputs : inputs;
  const A = offA ? readCurveSet(dv, o + offA, aN) : null;
  const B = offB ? readCurveSet(dv, o + offB, bN) : null;
  const M = offM ? readCurveSet(dv, o + offM, 3) : null;
  const mat = offMat ? Array.from({ length: 12 }, (_, i) => s15(dv, o + offMat + i * 4)) : null;
  let table: ((v: Vec) => Vec) | null = null;
  if (offClut) {
    const q = o + offClut;
    const cin = aToB ? inputs : inputs; const cout = aToB ? outputs : outputs;
    const grid = Array.from({ length: cin }, (_, i) => dv.getUint8(q + i));
    const prec = dv.getUint8(q + 16);
    const size = grid.reduce((a, b) => a * b, 1) * cout;
    const data = new Float64Array(size);
    for (let i = 0; i < size; i++) data[i] = prec === 1 ? dv.getUint8(q + 20 + i) / 255 : dv.getUint16(q + 20 + i * 2) / 65535;
    table = clut(grid, cin, cout, data);
  }
  const matrix = (x: Vec) => (mat ? [0, 1, 2].map((r) => clamp01(mat[r * 3] * x[0] + mat[r * 3 + 1] * x[1] + mat[r * 3 + 2] * x[2] + mat[9 + r])) : x);
  const apply = (cs: Curve[] | null, x: Vec) => (cs ? x.map((v, i) => (cs[i] ?? identity)(v)) : x);
  return {
    inputs, outputs, pcs: pcsIsLab ? 'lab4' : 'xyz',
    eval: aToB
      ? (v) => { let x = apply(A, v.slice(0, inputs)); if (table) x = table(x); x = apply(M, x); x = matrix(x); return apply(B, x); }
      : (v) => { let x = apply(B, v.slice(0, inputs)); x = matrix(x); x = apply(M, x); if (table) x = table(x); return apply(A, x); },
  };
}

function readDesc(dv: DataView, o: number, len: number): string {
  const type = sig(dv, o);
  try {
    if (type === 'desc') { const n = dv.getUint32(o + 8); let s = ''; for (let i = 0; i < Math.min(n, len - 12); i++) { const c = dv.getUint8(o + 12 + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); }
    if (type === 'mluc') {
      const recs = dv.getUint32(o + 8); if (!recs) return '';
      const l = dv.getUint32(o + 20); const off = dv.getUint32(o + 24); let s = '';
      for (let i = 0; i < l / 2; i++) s += String.fromCharCode(dv.getUint16(o + off + i * 2));
      return s.replace(/\0+$/, '').trim();
    }
    if (type === 'text') { let s = ''; for (let i = 8; i < len; i++) { const c = dv.getUint8(o + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); }
  } catch { /* fall through */ }
  return '';
}

/** Reads an ICC profile. Throws a plain-English error for anything that can't be used. */
export function parseIcc(input: Uint8Array): IccProfile {
  const bytes = input.slice();
  if (bytes.length < 132) throw new Error('This file is too small to be an ICC colour profile.');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (sig(dv, 36) !== 'acsp') throw new Error('This file is not an ICC colour profile.');
  const size = dv.getUint32(0);
  if (size > bytes.length) throw new Error('This ICC profile is incomplete.');
  const deviceClass = sig(dv, 12); const colourSpace = sig(dv, 16).trim(); const pcsSig = sig(dv, 20).trim();
  const pcsIsLab = pcsSig === 'Lab';
  const n = dv.getUint32(128);
  if (n > 200) throw new Error('This ICC profile has an unreadable tag table.');
  const p: IccProfile = { description: '', copyright: '', target: '', version: `${dv.getUint8(8)}.${dv.getUint8(9) >> 4}`, deviceClass, colourSpace, pcs: pcsIsLab ? 'Lab' : 'XYZ', a2b: {}, b2a: {}, bytes };
  for (let i = 0; i < n; i++) {
    const t = sig(dv, 132 + i * 12); const off = dv.getUint32(136 + i * 12); const len = dv.getUint32(140 + i * 12);
    if (off + len > bytes.length) continue;
    try {
      const m = /^(A2B|B2A)([012])$/.exec(t);
      if (m) {
        const type = sig(dv, off);
        const lut = type === 'mft1' || type === 'mft2' ? readMft(dv, off, pcsIsLab) : type === 'mAB ' || type === 'mBA ' ? readMab(dv, off, pcsIsLab) : null;
        if (lut) (m[1] === 'A2B' ? p.a2b : p.b2a)[Number(m[2]) as 0 | 1 | 2] = lut;
      } else if (t === 'desc') p.description = readDesc(dv, off, len);
      else if (t === 'cprt') p.copyright = readDesc(dv, off, len);
      else if (t === 'targ') p.target = readDesc(dv, off, len);
    } catch { /* an unreadable tag is skipped; the checks below decide if the profile is usable */ }
  }
  if (colourSpace !== 'CMYK') throw new Error(`This is a ${colourSpace || 'non-CMYK'} profile. Choose your printer's CMYK output profile (for example FOGRA39 or GRACoL).`);
  if (!p.a2b[0] && !p.a2b[1] && !p.b2a[0] && !p.b2a[1]) throw new Error('This CMYK profile has no colour tables KaiWriter can read.');
  if (!p.description) p.description = 'CMYK profile';
  return p;
}

// ---------- Colour maths ----------
const D50 = [0.9642, 1, 0.8249];
const srgbLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** sRGB (0–255) → CIE Lab (D50), via the Bradford-adapted sRGB matrix. */
export function srgbToLab([r, g, b]: [number, number, number]): [number, number, number] {
  const R = srgbLin(r / 255); const G = srgbLin(g / 255); const B = srgbLin(b / 255);
  const X = 0.4360747 * R + 0.3850649 * G + 0.1430804 * B;
  const Y = 0.2225045 * R + 0.7168786 * G + 0.0606169 * B;
  const Z = 0.0139322 * R + 0.0971045 * G + 0.7141733 * B;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(X / D50[0]); const fy = f(Y / D50[1]); const fz = f(Z / D50[2]);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function labToXyz([L, a, b]: Vec): Vec {
  const fy = (L + 16) / 116; const fx = fy + a / 500; const fz = fy - b / 200;
  const inv = (t: number) => (t * t * t > 216 / 24389 ? t * t * t : (116 * t - 16) / (24389 / 27));
  return [inv(fx) * D50[0], inv(fy) * D50[1], inv(fz) * D50[2]];
}
function xyzToLab([X, Y, Z]: Vec): Vec {
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(X / D50[0]); const fy = f(Y / D50[1]); const fz = f(Z / D50[2]);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
/** Lab to and from the encoded 0–1 values a table uses. */
function encodePcs(lab: Vec, pcs: Lut['pcs']): Vec {
  if (pcs === 'lab4') return [lab[0] / 100, (lab[1] + 128) / 255, (lab[2] + 128) / 255].map(clamp01);
  if (pcs === 'lab2') return [lab[0] * 652.8 / 65535, (lab[1] + 128) * 256 / 65535, (lab[2] + 128) * 256 / 65535].map(clamp01);
  return labToXyz(lab).map((v) => clamp01(v * 32768 / 65535));
}
function decodePcs(v: Vec, pcs: Lut['pcs']): Vec {
  if (pcs === 'lab4') return [v[0] * 100, v[1] * 255 - 128, v[2] * 255 - 128];
  if (pcs === 'lab2') return [v[0] * 65535 / 652.8, v[1] * 65535 / 256 - 128, v[2] * 65535 / 256 - 128];
  return xyzToLab(v.map((x) => x * 65535 / 32768));
}
export const deltaE = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const INTENT_TAG: Record<Intent, 0 | 1 | 2> = { perceptual: 0, relative: 1, saturation: 2 };

export interface CmykConverter {
  /** sRGB 0–255 → CMYK 0–100. */
  rgb: (rgb: [number, number, number]) => [number, number, number, number];
  /** CMYK 0–100 → the Lab colour the press prints, for proofing. */
  lab: (cmyk: [number, number, number, number]) => [number, number, number];
  method: 'table' | 'search';
  profile: IccProfile;
  intent: Intent;
}

/**
 * Builds the sRGB→CMYK conversion for a profile and rendering intent. Results are cached;
 * images use a 33-step 3D table built on first use.
 */
export function iccConverter(profile: IccProfile, intent: Intent = 'relative', totalInkLimit = 320): CmykConverter {
  const tag = INTENT_TAG[intent];
  const b2a = profile.b2a[tag] ?? profile.b2a[1] ?? profile.b2a[0];
  const a2b = profile.a2b[tag] ?? profile.a2b[1] ?? profile.a2b[0];
  const toLab = (cmyk: Vec): Vec => {
    if (!a2b) return [0, 0, 0];
    return decodePcs(a2b.eval(cmyk.map((v) => clamp01(v / 100))), a2b.pcs);
  };
  const cache = new Map<number, [number, number, number, number]>();
  const round = (v: Vec) => v.map((x) => Math.round(Math.max(0, Math.min(100, x)) * 10) / 10) as [number, number, number, number];
  const limitInk = (c: Vec): Vec => {
    const sum = c[0] + c[1] + c[2] + c[3];
    if (sum <= totalInkLimit) return c;
    const over = sum - totalInkLimit; const cmy = c[0] + c[1] + c[2];
    return cmy > 0 ? [c[0] - over * c[0] / cmy, c[1] - over * c[1] / cmy, c[2] - over * c[2] / cmy, c[3]] : c;
  };
  const search = (target: Vec): Vec => {
    // Grey component replacement: black takes the neutral part, then C, M and Y are solved
    // for the remaining colour by Gauss–Newton steps on the profile's CMYK→Lab table.
    const L = target[0]; const chroma = Math.hypot(target[1], target[2]);
    let k = Math.max(0, Math.min(95, (68 - L) * 1.45 - chroma * 0.6));
    if (L < 8 && chroma < 6) k = 92;
    let x: Vec = [30, 30, 30];
    let best = { x: [...x, k], e: Infinity };
    for (let pass = 0; pass < 2; pass++) {
      for (let it = 0; it < 24; it++) {
        const cur = toLab([...x, k]); const err = deltaE(cur, target);
        if (err < best.e) best = { x: [...x, k], e: err };
        if (err < 0.25) break;
        const J: number[][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        for (let j = 0; j < 3; j++) {
          const h = x[j] > 98 ? -1.5 : 1.5;
          const y = [...x]; y[j] += h; const l2 = toLab([...y, k]);
          for (let r = 0; r < 3; r++) J[r][j] = (l2[r] - cur[r]) / h;
        }
        const d = [target[0] - cur[0], target[1] - cur[1], target[2] - cur[2]];
        // Solve (JᵀJ + λI) s = Jᵀd for a damped step.
        const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; const bv = [0, 0, 0];
        for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) for (let r = 0; r < 3; r++) A[i][j] += J[r][i] * J[r][j]; for (let r = 0; r < 3; r++) bv[i] += J[r][i] * d[r]; A[i][i] += 0.05; }
        const s = solve3(A, bv);
        if (!s) break;
        x = x.map((v, i) => Math.max(0, Math.min(100, v + Math.max(-25, Math.min(25, s[i])))));
      }
      // If the colour couldn't be reached (too dark), let black take more and try again.
      if (best.e < 2 || pass === 1) break;
      k = Math.min(100, k + 20);
    }
    return limitInk(best.x);
  };
  const viaTable = (lab: Vec): Vec => b2a!.eval(encodePcs(lab, b2a!.pcs)).map((v) => v * 100);
  const fromLab = (lab: Vec) => (b2a ? limitInk(viaTable(lab)) : search(lab));
  const rgb = ([r, g, b]: [number, number, number]) => {
    const key = (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
    const hit = cache.get(key); if (hit) return hit;
    const v = round(fromLab(srgbToLab([r, g, b])));
    if (cache.size > 20000) cache.clear();
    cache.set(key, v);
    return v;
  };
  return { rgb, lab: (c) => toLab(c) as [number, number, number], method: b2a ? 'table' : 'search', profile, intent };
}

function solve3(A: number[][], b: number[]): number[] | null {
  const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(A); if (Math.abs(D) < 1e-12) return null;
  return [0, 1, 2].map((c) => det(A.map((row, r) => row.map((v, j) => (j === c ? b[r] : v)))) / D);
}

/** A fast RGB→CMYK table for images: 33 steps per channel, trilinear in between. */
export function imageTable(conv: CmykConverter, steps = 17): (r: number, g: number, b: number) => [number, number, number, number] {
  const n = steps; const data = new Float32Array(n * n * n * 4);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const v = conv.rgb([(i * 255) / (n - 1), (j * 255) / (n - 1), (k * 255) / (n - 1)]);
    data.set(v, ((i * n + j) * n + k) * 4);
  }
  const look = clut([n, n, n], 3, 4, Float64Array.from(data));
  return (r, g, b) => look([r / 255, g / 255, b / 255]) as [number, number, number, number];
}
