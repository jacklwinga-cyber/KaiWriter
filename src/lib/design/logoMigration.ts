/**
 * Moves a Logo designer logo into KaiStudio as a new, fully editable design: the symbol becomes
 * vector shapes and paths, the name and tagline stay live text, and imported artwork stays an
 * image (and is named as one). The original logo is not changed.
 */
import { normalizeLogo, type LogoDesign } from '../logoStudio';
import { ringsFromSvgD, pathFromRings } from './geometry';
import { makeImage, makeShape, makeText, newArtboard, newDesign, PT_PER_PX, withGroupBounds, type Design, type DesignNode } from './model';
import { newId } from '../brand/brandProfile';

const S = PT_PER_PX; // logo units are pixels on a 1000 × 600 canvas

/** Symbol outlines, centred on 0,0 within about ±90 units (absolute commands only). */
const MARK_PATHS: Record<'diamond' | 'star' | 'leaf', Array<{ d: string; light?: boolean; line?: boolean }>> = {
  diamond: [{ d: 'M0 -80L80 0L0 80L-80 0Z' }, { d: 'M0 -42L42 0L0 42L-42 0Z', light: true }],
  star: [{ d: 'M0 -84L24 -31L82 -25L39 15L52 73L0 44L-52 73L-39 15L-82 -25L-24 -31Z' }],
  leaf: [{ d: 'M-65 65C-95 -20 -25 -90 72 -72C90 25 20 95 -65 65Z' }, { d: 'M-50 50L45 -45', line: true }],
};

export function logoToDesign(input: LogoDesign): Design {
  const d = normalizeLogo(input);
  const design = newDesign(`${d.name || 'Logo'} logo`);
  const ab = { ...newArtboard({ id: 'logo', label: 'Logo', w: 1000 * S, h: 600 * S, unit: 'px', group: 'Logo' }, 'Logo'), background: d.transparent ? null : d.background };
  const stacked = d.layout === 'stacked' || d.layout === 'badge';
  const markX = stacked ? 500 : 155, markY = stacked ? 170 : 300;
  const textX = stacked || d.layout === 'wordmark' ? 500 : 295, textY = stacked ? 355 : 300;
  const anchor = stacked || d.layout === 'wordmark' ? 'center' : 'left';
  const available = d.layout === 'badge' ? 520 : anchor === 'center' ? 820 : 640;
  const size = Math.min(d.size, available / Math.max(1, d.name.length * 0.62 + Math.max(0, d.tracking) * d.name.length / d.size));
  const tagSize = Math.min(20, available / Math.max(1, d.tagline.length * 0.65));
  const nodes: DesignNode[] = [];

  if (d.layout === 'badge') nodes.push({ ...makeShape('rect', { x: 200 * S, y: 50 * S, w: 600 * S, h: 490 * S }, null, d.accent), name: 'Badge frame', radius: 48 * S, strokeWidth: 4 * S });

  if (d.layout !== 'wordmark' || d.artwork) {
    const cx = d.layout === 'wordmark' ? 500 : markX, cy = d.layout === 'wordmark' ? 300 : markY;
    const at = (x: number, y: number) => ({ x: (cx + x) * S, y: (cy + y) * S });
    const parts: DesignNode[] = [];
    if (d.artwork) {
      const half = 90 * d.artworkScale;
      parts.push(makeImage(d.artwork, { ...at(d.artworkX - half, d.artworkY - half), w: 2 * half * S, h: 2 * half * S }, 180, 180, 'Your image'));
    } else if (d.mark === 'circle' || d.mark === 'monogram') {
      const r = d.mark === 'circle' ? 76 : 82;
      parts.push({ ...makeShape('ellipse', { ...at(-r, -r), w: 2 * r * S, h: 2 * r * S }, d.accent), name: 'Symbol circle' });
      if (d.mark === 'circle') parts.push({ ...makeShape('ellipse', { ...at(-46, -46), w: 92 * S, h: 92 * S }, '#FFFFFF'), name: 'Symbol highlight', opacity: 0.3 });
      else {
        const initials = d.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();
        parts.push({ ...makeText(initials, { ...at(-82, -50), w: 164 * S, h: 90 * S }), name: 'Monogram', fontFamily: d.font, fontSize: 72 * S, align: 'center', colour: d.background.toUpperCase() });
      }
    } else {
      for (const [i, part] of MARK_PATHS[d.mark].entries()) {
        const rings = ringsFromSvgD(part.d).map((r) => ({ ...r, points: r.points.map((p) => ({ ...at(p.x, p.y), ...(p.in ? { in: at(p.in.x, p.in.y) } : {}), ...(p.out ? { out: at(p.out.x, p.out.y) } : {}) })) }));
        const node = part.line
          ? pathFromRings(rings, { fill: null, stroke: '#FFFFFF', strokeWidth: 7 * S, opacity: 0.6 }, 'Symbol vein')
          : pathFromRings(rings, { fill: part.light ? '#FFFFFF' : d.accent, stroke: null, strokeWidth: 0, ...(part.light ? { opacity: 0.35 } : {}) }, i === 0 ? 'Symbol' : 'Symbol highlight');
        if (node) parts.push(node);
      }
    }
    const g = withGroupBounds({ id: newId(), name: 'Symbol', type: 'group', rotation: 0, opacity: 1, x: 0, y: 0, w: 1, h: 1, children: parts });
    nodes.push({ ...g, rotation: d.rotation });
  }

  const textW = available * S;
  const left = anchor === 'center' ? (textX - available / 2) * S : textX * S;
  nodes.push({ ...makeText(d.name, { x: left, y: (textY - size * 0.85) * S, w: textW, h: size * 1.2 * S }), name: 'Brand name', fontFamily: d.font, fontSize: size * S, fontWeight: 700, letterSpacing: d.tracking * S, align: anchor, colour: d.ink.toUpperCase(), lineHeight: 1.1 });
  if (d.tagline) nodes.push({ ...makeText(d.tagline, { x: left, y: (textY + 45 - tagSize * 0.85) * S, w: textW, h: tagSize * 1.4 * S }), name: 'Tagline', fontFamily: d.font, fontSize: tagSize * S, letterSpacing: 2 * S, align: anchor, colour: d.ink.toUpperCase(), lineHeight: 1.1 });

  ab.children = nodes;
  return { ...design, artboards: [ab] };
}
