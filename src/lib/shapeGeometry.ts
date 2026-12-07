/**
 * Outlines for Insert ▸ Shapes beyond the basic rectangle, oval and triangle:
 * polygons, block arrows, flowchart symbols, stars and callouts.
 * Each returns an SVG path inside the box (inset by half the outline width),
 * any extra lines drawn without fill, and where its text goes.
 */

export interface Geometry {
  /** The filled and outlined path. */
  d: string;
  /** Extra outline-only path (a can's rim, a predefined process's side bars). */
  extra?: string;
  /** The text area: x, y, width, height. */
  text: [number, number, number, number];
}

type Pt = [number, number];
const f = (n: number) => (Math.round(n * 100) / 100).toString();
const poly = (pts: Pt[]) => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z`;

/** Points round an ellipse, starting at `start` degrees (0 = right, 90 = down). */
function ring(cx: number, cy: number, rx: number, ry: number, n: number, start: number): Pt[] {
  return Array.from({ length: n }, (_, k) => {
    const a = ((start + (360 / n) * k) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Pt;
  });
}

function star(cx: number, cy: number, rx: number, ry: number, points: number, inner: number): Pt[] {
  const outer = ring(cx, cy, rx, ry, points, -90);
  const inside = ring(cx, cy, rx * inner, ry * inner, points, -90 + 180 / points);
  return outer.flatMap((p, k) => [p, inside[k]]);
}

/** A block arrow pointing along +u, mapped onto the box by `map`. */
function blockArrow(length: number, breadth: number, map: (u: number, v: number) => Pt): Pt[] {
  const head = Math.min(length * 0.45, breadth * 0.6);
  const a = breadth * 0.25;
  const b = breadth * 0.75;
  return ([[0, a], [length - head, a], [length - head, 0], [length, breadth / 2], [length - head, breadth], [length - head, b], [0, b]] as Pt[])
    .map(([u, v]) => map(u, v));
}

/** Rounded-rectangle path. */
function roundRectPath(x0: number, y0: number, x1: number, y1: number, r: number): string {
  const rr = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  return `M${f(x0 + rr)},${f(y0)} H${f(x1 - rr)} A${f(rr)},${f(rr)} 0 0 1 ${f(x1)},${f(y0 + rr)} V${f(y1 - rr)} A${f(rr)},${f(rr)} 0 0 1 ${f(x1 - rr)},${f(y1)} H${f(x0 + rr)} A${f(rr)},${f(rr)} 0 0 1 ${f(x0)},${f(y1 - rr)} V${f(y0 + rr)} A${f(rr)},${f(rr)} 0 0 1 ${f(x0 + rr)},${f(y0)} Z`;
}

/**
 * The outline of a shape in a `w` × `h` box with an outline `sw` wide,
 * or null for shapes drawn elsewhere (rectangle, oval, triangle, lines, text box, WordArt).
 */
export function shapeGeometry(shape: string, w: number, h: number, sw: number): Geometry | null {
  const i = sw / 2;
  const x0 = i;
  const y0 = i;
  const x1 = Math.max(x0 + 1, w - i);
  const y1 = Math.max(y0 + 1, h - i);
  const W = x1 - x0;
  const H = y1 - y0;
  const cx = x0 + W / 2;
  const cy = y0 + H / 2;
  const inner: Geometry['text'] = [x0 + W * 0.2, y0 + H * 0.2, W * 0.6, H * 0.6];
  switch (shape) {
    case 'rightTriangle':
      return { d: poly([[x0, y0], [x1, y1], [x0, y1]]), text: [x0 + W * 0.06, y0 + H * 0.5, W * 0.5, H * 0.45] };
    case 'diamond':
      return { d: poly([[cx, y0], [x1, cy], [cx, y1], [x0, cy]]), text: [x0 + W * 0.25, y0 + H * 0.25, W * 0.5, H * 0.5] };
    case 'parallelogram': {
      const o = W * 0.22;
      return { d: poly([[x0 + o, y0], [x1, y0], [x1 - o, y1], [x0, y1]]), text: [x0 + o, y0 + 4, W - 2 * o, H - 8] };
    }
    case 'trapezoid': {
      const o = W * 0.2;
      return { d: poly([[x0 + o, y0], [x1 - o, y0], [x1, y1], [x0, y1]]), text: [x0 + o * 0.7, y0 + 4, W - 1.4 * o, H - 8] };
    }
    case 'pentagon':
      return { d: poly(ring(cx, y0 + H * 0.525, W / 2, H * 0.525, 5, -90)), text: [x0 + W * 0.2, y0 + H * 0.3, W * 0.6, H * 0.55] };
    case 'hexagon':
      return { d: poly(ring(cx, cy, W / 2, H / 2, 6, 0)), text: [x0 + W * 0.2, y0 + H * 0.12, W * 0.6, H * 0.76] };
    case 'octagon':
      return { d: poly(ring(cx, cy, W / 2 / Math.cos(Math.PI / 8), H / 2 / Math.cos(Math.PI / 8), 8, 22.5).map(([x, y]) => [Math.min(x1, Math.max(x0, x)), Math.min(y1, Math.max(y0, y))] as Pt)), text: [x0 + W * 0.12, y0 + H * 0.12, W * 0.76, H * 0.76] };
    case 'cross': {
      const a = W / 3;
      const b = H / 3;
      return { d: poly([[x0 + a, y0], [x1 - a, y0], [x1 - a, y0 + b], [x1, y0 + b], [x1, y1 - b], [x1 - a, y1 - b], [x1 - a, y1], [x0 + a, y1], [x0 + a, y1 - b], [x0, y1 - b], [x0, y0 + b], [x0 + a, y0 + b]]), text: [x0 + a, y0 + b, a, b] };
    }
    case 'heart':
      return {
        d: `M${f(cx)},${f(y0 + H * 0.28)} C${f(cx)},${f(y0)} ${f(x0)},${f(y0)} ${f(x0)},${f(y0 + H * 0.3)} C${f(x0)},${f(y0 + H * 0.62)} ${f(cx)},${f(y0 + H * 0.78)} ${f(cx)},${f(y1)} C${f(cx)},${f(y0 + H * 0.78)} ${f(x1)},${f(y0 + H * 0.62)} ${f(x1)},${f(y0 + H * 0.3)} C${f(x1)},${f(y0)} ${f(cx)},${f(y0)} ${f(cx)},${f(y0 + H * 0.28)} Z`,
        text: [x0 + W * 0.22, y0 + H * 0.25, W * 0.56, H * 0.4],
      };
    case 'lightning':
      return { d: poly(([[0.39, 0], [0.62, 0.3], [0.54, 0.34], [0.8, 0.6], [0.72, 0.64], [1, 1], [0.42, 0.7], [0.52, 0.66], [0.2, 0.44], [0.3, 0.4], [0, 0.18]] as Pt[]).map(([u, v]) => [x0 + u * W, y0 + v * H] as Pt)), text: [cx, cy, 0, 0] };
    case 'can': {
      const ry = Math.min(H * 0.15, W * 0.25);
      const rx = W / 2;
      return {
        d: `M${f(x0)},${f(y0 + ry)} A${f(rx)},${f(ry)} 0 0 1 ${f(x1)},${f(y0 + ry)} V${f(y1 - ry)} A${f(rx)},${f(ry)} 0 0 1 ${f(x0)},${f(y1 - ry)} Z`,
        extra: `M${f(x0)},${f(y0 + ry)} A${f(rx)},${f(ry)} 0 0 0 ${f(x1)},${f(y0 + ry)}`,
        text: [x0 + 6, y0 + ry * 2 + 2, W - 12, H - ry * 3 - 4],
      };
    }
    // Block arrows.
    case 'rightArrow':
      return { d: poly(blockArrow(W, H, (u, v) => [x0 + u, y0 + v])), text: [x0 + 4, y0 + H * 0.25, W * 0.75, H * 0.5] };
    case 'leftArrow':
      return { d: poly(blockArrow(W, H, (u, v) => [x1 - u, y0 + v])), text: [x0 + W * 0.25, y0 + H * 0.25, W * 0.72, H * 0.5] };
    case 'downArrow':
      return { d: poly(blockArrow(H, W, (u, v) => [x0 + v, y0 + u])), text: [x0 + W * 0.25, y0 + 4, W * 0.5, H * 0.6] };
    case 'upArrow':
      return { d: poly(blockArrow(H, W, (u, v) => [x0 + v, y1 - u])), text: [x0 + W * 0.25, y0 + H * 0.35, W * 0.5, H * 0.6] };
    case 'leftRightArrow': {
      const hd = Math.min(W * 0.3, H * 0.6);
      const a = y0 + H * 0.25;
      const b = y0 + H * 0.75;
      return { d: poly([[x0, cy], [x0 + hd, y0], [x0 + hd, a], [x1 - hd, a], [x1 - hd, y0], [x1, cy], [x1 - hd, y1], [x1 - hd, b], [x0 + hd, b], [x0 + hd, y1]]), text: [x0 + hd * 0.6, a, W - hd * 1.2, H * 0.5] };
    }
    case 'chevron': {
      const d = Math.min(W * 0.4, H * 0.5);
      return { d: poly([[x0, y0], [x1 - d, y0], [x1, cy], [x1 - d, y1], [x0, y1], [x0 + d, cy]]), text: [x0 + d, y0 + 4, W - 2 * d, H - 8] };
    }
    case 'homePlate': {
      const d = Math.min(W * 0.4, H * 0.5);
      return { d: poly([[x0, y0], [x1 - d, y0], [x1, cy], [x1 - d, y1], [x0, y1]]), text: [x0 + 6, y0 + 4, W - d - 6, H - 8] };
    }
    // Flowchart.
    case 'flowTerminator':
      return { d: roundRectPath(x0, y0, x1, y1, H / 2), text: [x0 + H * 0.3, y0 + 2, W - H * 0.6, H - 4] };
    case 'flowPredefined': {
      const a = W * 0.1;
      return { d: poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), extra: `M${f(x0 + a)},${f(y0)} V${f(y1)} M${f(x1 - a)},${f(y0)} V${f(y1)}`, text: [x0 + a + 4, y0 + 4, W - 2 * a - 8, H - 8] };
    }
    case 'flowDocument':
      return { d: `M${f(x0)},${f(y0)} H${f(x1)} V${f(y0 + H * 0.8)} C${f(x0 + W * 0.7)},${f(y0 + H * 0.6)} ${f(x0 + W * 0.35)},${f(y1)} ${f(x0)},${f(y0 + H * 0.86)} Z`, text: [x0 + 6, y0 + 4, W - 12, H * 0.7] };
    case 'flowManualInput':
      return { d: poly([[x0, y0 + H * 0.2], [x1, y0], [x1, y1], [x0, y1]]), text: [x0 + 6, y0 + H * 0.22, W - 12, H * 0.74] };
    case 'flowOffPage':
      return { d: poly([[x0, y0], [x1, y0], [x1, y0 + H * 0.8], [cx, y1], [x0, y0 + H * 0.8]]), text: [x0 + 4, y0 + 4, W - 8, H * 0.72] };
    case 'flowMerge':
      return { d: poly([[x0, y0], [x1, y0], [cx, y1]]), text: [x0 + W * 0.25, y0 + 4, W * 0.5, H * 0.45] };
    // Stars.
    case 'star4':
      return { d: poly(star(cx, cy, W / 2, H / 2, 4, 0.38)), text: [x0 + W * 0.32, y0 + H * 0.32, W * 0.36, H * 0.36] };
    case 'star5':
      return { d: poly(star(cx, y0 + H * 0.525, W / 2, H * 0.525, 5, 0.4)), text: [x0 + W * 0.3, y0 + H * 0.36, W * 0.4, H * 0.36] };
    case 'star6':
      return { d: poly(star(cx, cy, W / 2, H / 2, 6, 0.55)), text: [x0 + W * 0.25, y0 + H * 0.25, W * 0.5, H * 0.5] };
    case 'star8':
      return { d: poly(star(cx, cy, W / 2, H / 2, 8, 0.7)), text: inner };
    // Callouts: a speech bubble with its tail at the lower left.
    case 'calloutRect':
    case 'calloutRound': {
      const b = y0 + H * 0.75;
      const r = shape === 'calloutRound' ? Math.min(W, H * 0.75) * 0.15 : 0;
      const tail = `L${f(x0 + W * 0.4)},${f(b)} L${f(x0 + W * 0.15)},${f(y1)} L${f(x0 + W * 0.22)},${f(b)}`;
      const d = r
        ? `M${f(x0 + r)},${f(y0)} H${f(x1 - r)} A${f(r)},${f(r)} 0 0 1 ${f(x1)},${f(y0 + r)} V${f(b - r)} A${f(r)},${f(r)} 0 0 1 ${f(x1 - r)},${f(b)} ${tail} H${f(x0 + r)} A${f(r)},${f(r)} 0 0 1 ${f(x0)},${f(b - r)} V${f(y0 + r)} A${f(r)},${f(r)} 0 0 1 ${f(x0 + r)},${f(y0)} Z`
        : `M${f(x0)},${f(y0)} H${f(x1)} V${f(b)} ${tail} H${f(x0)} Z`;
      return { d, text: [x0 + 8, y0 + 4, W - 16, b - y0 - 8] };
    }
    case 'calloutOval': {
      const ey = y0 + H * 0.4;
      const rx = W / 2;
      const ry = H * 0.4;
      const p = (deg: number): Pt => [cx + rx * Math.cos((deg * Math.PI) / 180), ey + ry * Math.sin((deg * Math.PI) / 180)];
      const [ax, ay] = p(128);
      const [bx, by] = p(100);
      return { d: `M${f(ax)},${f(ay)} A${f(rx)},${f(ry)} 0 1 1 ${f(bx)},${f(by)} L${f(x0 + W * 0.15)},${f(y1)} Z`, text: [x0 + W * 0.17, y0 + H * 0.1, W * 0.66, H * 0.6] };
    }
    default:
      return null;
  }
}
