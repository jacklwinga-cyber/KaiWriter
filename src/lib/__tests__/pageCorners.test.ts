import { describe, expect, it } from 'vitest';
import { blackAndWhite, findPageCorners, flattenPage, sharpenCorners, isConvex, orderCorners, pageAspect, pageSize, rotatePixels, type Point, type Quad } from '../pageCorners';
import type { Pixels } from '../documentScan';

/** A repeatable pseudo-random number in 0..1 for a pixel (texture and noise). */
const hash = (x: number, y: number, seed = 1) => { const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };

const inside = (q: Point[], x: number, y: number) => {
  let c = false;
  for (let i = 0, j = 3; i < 4; j = i++) {
    const a = q[i], b = q[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

/** Draws a photo: a background, then shapes on top (corners in pixels), smoothed at the edges. */
function photo(width: number, height: number, background: (x: number, y: number) => [number, number, number],
  shapes: { corners: Point[]; colour: (x: number, y: number) => [number, number, number] }[],
  shade: (x: number, y: number) => number = () => 1): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const acc = [0, 0, 0];
    for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      let c = background(x, y);
      for (const s of shapes) if (inside(s.corners, x + sx, y + sy)) c = s.colour(x, y);
      for (let k = 0; k < 3; k++) acc[k] += c[k] / 4;
    }
    const f = shade(x, y), n = (hash(x, y, 9) - 0.5) * 6, i = (y * width + x) * 4;
    for (let k = 0; k < 3; k++) data[i + k] = acc[k] * f + n;
    data[i + 3] = 255;
  }
  return { data, width, height };
}

/** Smooth random noise, for irregular marble veins. */
const smooth = (x: number, y: number, seed: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const f = (t: number) => t * t * (3 - 2 * t);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return (a * (1 - f(fx)) + b * f(fx)) * (1 - f(fy)) + (c * (1 - f(fx)) + d * f(fx)) * f(fy);
};
const fbm = (x: number, y: number) => smooth(x / 90, y / 90, 3) * 0.55 + smooth(x / 35, y / 35, 4) * 0.3 + smooth(x / 12, y / 12, 5) * 0.15;
/** Cream marble worktop: as bright as paper, with irregular grey veins. */
const marble = (x: number, y: number): [number, number, number] => {
  const vein = Math.abs(fbm(x, y) - 0.5) < 0.012 ? 70 : 0;
  const t = (hash(Math.floor(x / 3), Math.floor(y / 3)) - 0.5) * 10;
  return [236 - vein + t, 226 - vein + t, 206 - vein + t];
};
const card = (): [number, number, number] => [246, 238, 240];

const rotated = (cx: number, cy: number, w: number, h: number, deg: number): Point[] => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c }));
};

/** Furthest any found corner is from the true one, as a share of the picture's longer side. */
function cornerError(found: Quad, truth: Point[], w: number, h: number) {
  const t = orderCorners(truth.map((p) => ({ x: p.x / (w - 1), y: p.y / (h - 1) })));
  return Math.max(...found.map((p, i) => Math.hypot((p.x - t[i].x) * w, (p.y - t[i].y) * h))) / Math.max(w, h);
}

describe('finding a page by its edges', () => {
  it('finds a white card on a white marble worktop (the photo that failed before)', () => {
    const w = 300, h = 400, corners = rotated(150, 210, 150, 104, -4);
    const shadow = (x: number, y: number) => (x + y * 0.4 < 190 ? 0.78 : 1); // a hand's shadow across the card
    const px = photo(w, h, marble, [{ corners, colour: card }], shadow);
    const found = findPageCorners(px);
    expect(found).not.toBeNull();
    expect(cornerError(found!.quad, corners, w, h)).toBeLessThan(0.02);
  });

  it('finds a page photographed at an angle (narrower at the far end)', () => {
    const w = 400, h = 300;
    const corners = [{ x: 130, y: 40 }, { x: 280, y: 44 }, { x: 330, y: 260 }, { x: 70, y: 252 }];
    const px = photo(w, h, (x, y) => [92 + hash(x, y) * 8, 70, 52], [{ corners, colour: (x, y) => (y % 18 < 2 && x > 150 && x < 290 ? [40, 40, 40] : [235, 235, 228]) }]);
    const found = findPageCorners(px)!;
    expect(cornerError(found.quad, corners, w, h)).toBeLessThan(0.02);
  });

  it('prefers the paper to a phone lying next to it', () => {
    const w = 400, h = 400;
    const phone = rotated(300, 150, 110, 210, 2), page = rotated(150, 280, 140, 100, -3);
    const px = photo(w, h, marble, [{ corners: phone, colour: () => [24, 26, 30] }, { corners: page, colour: card }]);
    const found = findPageCorners(px)!;
    expect(cornerError(found.quad, page, w, h)).toBeLessThan(0.02);
  });

  it('finds nothing in a photo with no page, rather than guessing', () => {
    expect(findPageCorners(photo(300, 300, marble, []))).toBeNull();
  });
});

describe('flattening the page', () => {
  it('straightens a page seen at an angle: corners to corners, and the crossing of the diagonals to the middle', () => {
    const W = 300, H = 300;
    const q: Point[] = [{ x: 60, y: 45 }, { x: 225, y: 30 }, { x: 255, y: 270 }, { x: 30, y: 240 }];
    // Where the diagonals cross (a true perspective flattening sends this to the centre).
    const d1 = [q[0], q[2]], d2 = [q[1], q[3]];
    const den = (d1[0].x - d1[1].x) * (d2[0].y - d2[1].y) - (d1[0].y - d1[1].y) * (d2[0].x - d2[1].x);
    const t = ((d1[0].x - d2[0].x) * (d2[0].y - d2[1].y) - (d1[0].y - d2[0].y) * (d2[0].x - d2[1].x)) / den;
    const mid = { x: d1[0].x + t * (d1[1].x - d1[0].x), y: d1[0].y + t * (d1[1].y - d1[0].y) };
    const dots: [Point, [number, number, number]][] = [[q[0], [255, 0, 0]], [q[1], [0, 255, 0]], [q[2], [0, 0, 255]], [q[3], [255, 255, 0]], [mid, [255, 0, 255]]];
    const px = photo(W, H, (x, y) => {
      for (const [p, c] of dots) if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < 5) return c;
      return [128, 128, 128];
    }, []);
    const out = flattenPage(px, q.map((p) => ({ x: p.x / (W - 1), y: p.y / (H - 1) })) as Quad, { width: 101, height: 81 });
    const at = (x: number, y: number) => Array.from(out.data.slice((y * 101 + x) * 4, (y * 101 + x) * 4 + 3));
    const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 60);
    expect(near(at(0, 0), [255, 0, 0])).toBe(true);
    expect(near(at(100, 0), [0, 255, 0])).toBe(true);
    expect(near(at(100, 80), [0, 0, 255])).toBe(true);
    expect(near(at(0, 80), [255, 255, 0])).toBe(true);
    expect(near(at(50, 40), [255, 0, 255])).toBe(true);
  });

  /** Photographs an A4 sheet (210 × 297 mm) with a camera turned `pitch` and `yaw`, focal length `f` pixels. */
  const a4Photo = (f: number, pitch: number, yaw: number): Quad => {
    const W = 1000, H = 1000, p = (pitch * Math.PI) / 180, q = (yaw * Math.PI) / 180;
    const project = (X: number, Y: number) => {
      const y = Y * Math.cos(p), z1 = 900 + Y * Math.sin(p);
      const x = X * Math.cos(q) + z1 * Math.sin(q) - 900 * Math.sin(q), z = -X * Math.sin(q) + z1 * Math.cos(q) + 900 * (1 - Math.cos(q));
      return { x: (W / 2 + (f * x) / z) / W, y: (H / 2 + (f * y) / z) / H };
    };
    return [project(-105, -148.5), project(105, -148.5), project(105, 148.5), project(-105, 148.5)];
  };

  it('works out an A4 page’s true shape when the photo is taken at an angle both ways (lens worked out)', () => {
    const q = a4Photo(1200, 28, 18);
    expect(pageAspect(q, 1000, 1000)).toBeCloseTo(210 / 297, 2);
    const size = pageSize(q, 1000, 1000);
    expect(size.width / size.height).toBeCloseTo(210 / 297, 2);
  });

  it('works out an A4 page’s shape when tilted one way only (typical phone lens assumed)', () => {
    const q = a4Photo(750, 30, 0);
    expect(Math.abs(pageAspect(q, 1000, 1000) - 210 / 297)).toBeLessThan(0.02);
    // Side lengths alone would have made the page look much squatter.
    const top = Math.hypot((q[1].x - q[0].x) * 1000, (q[1].y - q[0].y) * 1000), left = Math.hypot((q[3].x - q[0].x) * 1000, (q[3].y - q[0].y) * 1000);
    expect(top / left).toBeGreaterThan(0.76);
  });

  it('uses the side lengths for a page taken straight on', () => {
    const q: Quad = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.9, y: 0.6 }, { x: 0.1, y: 0.6 }];
    expect(pageAspect(q, 1000, 1000)).toBeCloseTo(800 / 500, 2);
    expect(pageSize(q, 1000, 1000)).toEqual({ width: 800, height: 500 });
  });
});

describe('page helpers', () => {
  it('puts corners in order and spots a crossed shape', () => {
    const q = orderCorners([{ x: 9, y: 9 }, { x: 0, y: 0 }, { x: 0, y: 9 }, { x: 9, y: 0 }]);
    expect(q).toEqual([{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }, { x: 0, y: 9 }]);
    expect(isConvex(q)).toBe(true);
    expect(isConvex([q[0], q[2], q[1], q[3]])).toBe(false);
  });

  it('turns a picture a quarter turn', () => {
    const px = photo(3, 2, (x, y) => [x * 50 + y * 100, 0, 0], []);
    const r = rotatePixels(px, 1);
    expect([r.width, r.height]).toEqual([2, 3]);
    // The top-left pixel ends up top-right.
    expect(Math.abs(r.data[(0 * 2 + 1) * 4] - px.data[0])).toBeLessThan(1);
  });

  it('makes a black and white page', () => {
    const px = photo(4, 1, (x) => [x * 80, x * 80, x * 80], []);
    blackAndWhite(px);
    expect([0, 1, 2, 3].map((x) => px.data[x * 4])).toEqual([0, 0, 0, 255]);
  });
});

describe('snapping the corners exactly onto the page', () => {
  const w = 800, h = 600, truth = rotated(400, 310, 460, 330, 5);
  const px = photo(w, h, marble, [{ corners: truth, colour: card }]);
  const exact = orderCorners(truth.map((p) => ({ x: p.x / (w - 1), y: p.y / (h - 1) })));
  // The first search runs on a small copy, so it can be off by about 1%.
  const rough = exact.map((p, i) => ({ x: p.x + [0.011, -0.008, 0.009, -0.012][i], y: p.y + [-0.009, 0.012, -0.007, 0.01][i] })) as Quad;

  it('moves rough corners onto the real corners', () => {
    expect(cornerError(rough, truth, w, h)).toBeGreaterThan(0.008);
    expect(cornerError(sharpenCorners(px, rough), truth, w, h)).toBeLessThan(0.003);
  });

  it('leaves no desk along the edges of the flattened page', () => {
    const q = sharpenCorners(px, rough);
    const page = flattenPage(px, q, pageSize(q, w, h));
    const edgeLum = (x0: number, y0: number, dx: number, dy: number, n: number) => {
      let min = 255;
      for (let i = 0; i < n; i++) {
        const j = ((y0 + dy * i) * page.width + (x0 + dx * i)) * 4;
        min = Math.min(min, 0.299 * page.data[j] + 0.587 * page.data[j + 1] + 0.114 * page.data[j + 2]);
      }
      return min;
    };
    // Every pixel of the outermost rows and columns is card, not the marble's veins or grey.
    for (const v of [edgeLum(0, 1, 1, 0, page.width), edgeLum(0, page.height - 2, 1, 0, page.width), edgeLum(1, 0, 0, 1, page.height), edgeLum(page.width - 2, 0, 0, 1, page.height)]) expect(v).toBeGreaterThan(215);
  });

  it('keeps corners as they are when there is no edge to follow', () => {
    const plain = photo(400, 300, () => [240, 240, 240], []);
    const q: Quad = [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }];
    expect(sharpenCorners(plain, q)).toEqual(q);
  });
});
