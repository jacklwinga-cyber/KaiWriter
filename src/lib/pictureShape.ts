/**
 * Word's Crop to Shape: masks a picture with a shape. The part outside the
 * shape becomes transparent, so the result looks the same in the editor, in
 * Word and in PDF. The original picture is kept so the shape can be changed
 * or removed later without losing anything.
 */

export type PictureShape =
  | 'roundRect' | 'oval' | 'triangle' | 'rightTriangle' | 'diamond' | 'parallelogram' | 'trapezoid'
  | 'pentagon' | 'hexagon' | 'octagon' | 'star5' | 'heart' | 'rightArrow' | 'speech';

export const PICTURE_SHAPES: ReadonlyArray<{ id: PictureShape; label: string }> = [
  { id: 'roundRect', label: 'Rounded Rectangle' },
  { id: 'oval', label: 'Oval' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'rightTriangle', label: 'Right Triangle' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'parallelogram', label: 'Parallelogram' },
  { id: 'trapezoid', label: 'Trapezoid' },
  { id: 'pentagon', label: 'Pentagon' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'octagon', label: 'Octagon' },
  { id: 'star5', label: 'Star' },
  { id: 'heart', label: 'Heart' },
  { id: 'rightArrow', label: 'Arrow' },
  { id: 'speech', label: 'Speech Bubble' },
];

export function isPictureShape(value: unknown): value is PictureShape {
  return typeof value === 'string' && PICTURE_SHAPES.some((s) => s.id === value);
}

const regular = (n: number, rotate = -Math.PI / 2): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = rotate + (i * 2 * Math.PI) / n;
    return [0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)];
  });

/** Outline of a polygon shape as points in a 1×1 box, or null for curved shapes. */
export function shapePolygon(shape: PictureShape): [number, number][] | null {
  switch (shape) {
    case 'triangle': return [[0.5, 0], [1, 1], [0, 1]];
    case 'rightTriangle': return [[0, 0], [1, 1], [0, 1]];
    case 'diamond': return [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
    case 'parallelogram': return [[0.25, 0], [1, 0], [0.75, 1], [0, 1]];
    case 'trapezoid': return [[0.2, 0], [0.8, 0], [1, 1], [0, 1]];
    case 'pentagon': return fit(regular(5));
    case 'hexagon': return [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]];
    case 'octagon': return [[0.29, 0], [0.71, 0], [1, 0.29], [1, 0.71], [0.71, 1], [0.29, 1], [0, 0.71], [0, 0.29]];
    case 'star5': return fit(Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.19 : 0.5;
      return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)] as [number, number];
    }));
    case 'rightArrow': return [[0, 0.25], [0.6, 0.25], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.75], [0, 0.75]];
    default: return null;
  }
}

/** Stretches points so they touch all four edges of the box, as Word's shapes do. */
function fit(points: [number, number][]): [number, number][] {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  return points.map(([x, y]) => [(x - x0) / w, (y - y0) / h]);
}

/** Traces the shape into a w×h box on a canvas path. */
export function traceShape(ctx: CanvasRenderingContext2D | Path2D, shape: PictureShape, w: number, h: number): void {
  const poly = shapePolygon(shape);
  if (poly) {
    poly.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.closePath();
    return;
  }
  if (shape === 'oval') { ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); return; }
  if (shape === 'roundRect') {
    const r = Math.min(w, h) * 0.16;
    ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, h, r); ctx.arcTo(w, h, 0, h, r); ctx.arcTo(0, h, 0, 0, r); ctx.arcTo(0, 0, w, 0, r);
    ctx.closePath();
    return;
  }
  if (shape === 'heart') {
    ctx.moveTo(w / 2, h * 0.28);
    ctx.bezierCurveTo(w * 0.5, h * 0.05, w * 0.1, 0, w * 0.02, h * 0.25);
    ctx.bezierCurveTo(-w * 0.04, h * 0.5, w * 0.3, h * 0.72, w / 2, h);
    ctx.bezierCurveTo(w * 0.7, h * 0.72, w * 1.04, h * 0.5, w * 0.98, h * 0.25);
    ctx.bezierCurveTo(w * 0.9, 0, w * 0.5, h * 0.05, w / 2, h * 0.28);
    ctx.closePath();
    return;
  }
  // Speech bubble: rounded body with a tail at the lower left.
  const bh = h * 0.8, r = Math.min(w, bh) * 0.2;
  ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, bh, r); ctx.arcTo(w, bh, 0, bh, r);
  ctx.lineTo(w * 0.38, bh); ctx.lineTo(w * 0.18, h); ctx.lineTo(w * 0.22, bh);
  ctx.arcTo(0, bh, 0, 0, r); ctx.arcTo(0, 0, w, 0, r);
  ctx.closePath();
}

/** Short text that changes whenever a border would draw differently. */
export function borderSignature(border: { width: number; color: string } | null | undefined): string {
  return border && border.width > 0 ? `${border.width}:${border.color}` : '';
}

const MAX_EDGE = 2400;

/**
 * Draws the picture inside the shape (transparent outside) and returns a PNG.
 * `border` is in on-screen pixels at `displayWidth`, and is drawn along the shape.
 */
export async function cropToShape(source: string, shape: PictureShape, border?: { width: number; color: string } | null, displayWidth?: number): Promise<string> {
  const img = new Image();
  img.src = source;
  await img.decode();
  const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot reshape pictures.');
  ctx.beginPath();
  traceShape(ctx, shape, w, h);
  ctx.save();
  ctx.clip();
  ctx.drawImage(img, 0, 0, w, h);
  if (border && border.width > 0) {
    // Drawn twice as wide and clipped, so the whole line sits inside the shape.
    ctx.lineWidth = 2 * border.width * (w / (displayWidth && displayWidth > 0 ? displayWidth : w));
    ctx.lineJoin = 'round';
    ctx.strokeStyle = border.color;
    ctx.stroke();
  }
  ctx.restore();
  return canvas.toDataURL('image/png');
}
