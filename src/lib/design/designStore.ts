/** Saving, loading and checking designs. */
import { newId } from '../brand/brandProfile';
import { deleteDesignRecord, listDesigns, saveDesignRecord } from '../brand/brandStore';
import { newDesign, withGroupBounds, type Artboard, type Design, type DesignNode, type PathPoint, type SubPath, type TextNode, type TextPathSpec, type Unit } from './model';
import { normaliseRuns } from './richText';
import { normalizeDataBlock, type DataBlock } from './dataBlock';
import { BLEND_MODES, LABEL_HEX, normalizeEffects, normalizePaint, type LabelColour } from './style';

const MAX_NODES = 50000;
/**
 * The most artboards (or slides) a file may hold. Files used to be cut to 50 when they were opened,
 * silently losing the rest; editors now refuse to add more than this instead.
 */
export const MAX_ARTBOARDS = 500;
const MAX_IMAGE = 12_000_000;
const num = (v: unknown, min: number, max: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const str = (v: unknown, max: number, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const hex = (v: unknown): string | null => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : null);
const THUMB = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$|^data:image\/svg\+xml;charset=utf-8,[^<>"]*$/i;

function point(v: unknown): PathPoint | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as PathPoint;
  const xy = (q: unknown) => (q && typeof q === 'object' ? { x: num((q as PathPoint).x, -10, 11, 0), y: num((q as PathPoint).y, -10, 11, 0) } : undefined);
  return { x: num(p.x, -10, 11, 0), y: num(p.y, -10, 11, 0), ...(p.in ? { in: xy(p.in) } : {}), ...(p.out ? { out: xy(p.out) } : {}) };
}

function textPathOf(v: unknown): TextPathSpec | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const t = v as Record<string, unknown>;
  const kind = (['arc', 'circle', 'custom'] as const).find((k) => k === t.kind);
  if (!kind) return undefined;
  const pts = kind === 'custom' && Array.isArray(t.points) ? t.points.slice(0, 2000).map(point).filter((p): p is PathPoint => Boolean(p)) : [];
  if (kind === 'custom' && pts.length < 2) return undefined;
  return { kind, bend: num(t.bend, -360, 360, kind === 'arc' ? 40 : 0), ...(kind === 'custom' ? { points: pts, closed: t.closed === true } : {}) };
}

function node(v: unknown, budget: { left: number }, depth = 0): DesignNode | null {
  if (!v || typeof v !== 'object' || budget.left-- <= 0 || depth > 20) return null;
  const n = v as Record<string, unknown>;
  const common = {
    id: typeof n.id === 'string' && /^[\w-]{1,64}$/.test(n.id) ? n.id : newId(),
    name: str(n.name, 120, 'Layer'),
    x: num(n.x, -1e5, 1e5, 0), y: num(n.y, -1e5, 1e5, 0), w: num(n.w, 0.1, 1e5, 10), h: num(n.h, 0.1, 1e5, 10),
    rotation: num(n.rotation, -360, 360, 0), opacity: num(n.opacity, 0, 1, 1),
    ...(n.hidden === true ? { hidden: true } : {}), ...(n.locked === true ? { locked: true } : {}),
    ...(BLEND_MODES.some(([m]) => m === n.blend) && n.blend !== 'normal' ? { blend: n.blend as Design['artboards'][number]['children'][number]['blend'] } : {}),
    ...(normalizeEffects(n.effects) ? { effects: normalizeEffects(n.effects) } : {}),
    ...(typeof n.label === 'string' && n.label in LABEL_HEX && n.label !== 'none' ? { label: n.label as LabelColour } : {}),
  };
  const fillPaint = normalizePaint(n.fillPaint), strokePaint = normalizePaint(n.strokePaint);
  const dash = Array.isArray(n.dash) ? n.dash.slice(0, 12).map((v) => num(v, 0, 1000, 0)).filter((v) => v > 0) : [];
  const stroke = {
    fill: hex(n.fill), stroke: hex(n.stroke), strokeWidth: num(n.strokeWidth, 0, 500, 0),
    ...(fillPaint ? { fillPaint } : {}), ...(strokePaint ? { strokePaint } : {}),
    ...((['butt', 'round', 'square'] as const).find((v) => v === n.strokeCap) ? { strokeCap: n.strokeCap as 'butt' } : {}),
    ...((['miter', 'round', 'bevel'] as const).find((v) => v === n.strokeJoin) ? { strokeJoin: n.strokeJoin as 'miter' } : {}),
    ...((['inside', 'outside'] as const).find((v) => v === n.strokeAlign) ? { strokeAlign: n.strokeAlign as 'inside' } : {}),
    ...(dash.length ? { dash } : {}),
  };
  switch (n.type) {
    case 'rect': case 'ellipse': case 'polygon': case 'star': case 'line':
      return { ...common, type: n.type, ...stroke,
        ...(n.type === 'rect' ? { radius: num(n.radius, 0, 1e5, 0) } : {}),
        ...(n.type === 'polygon' || n.type === 'star' ? { sides: Math.round(num(n.sides, 3, 64, n.type === 'star' ? 5 : 6)) } : {}),
        ...(n.type === 'star' ? { innerRatio: num(n.innerRatio, 0.05, 1, 0.45) } : {}) };
    case 'path': {
      const pts = (Array.isArray(n.points) ? n.points.slice(0, 2000) : []).map(point).filter((p): p is PathPoint => Boolean(p));
      const subpaths = (Array.isArray(n.subpaths) ? n.subpaths.slice(0, 500) : []).map((sp: Record<string, unknown>) => ({
        points: (Array.isArray(sp?.points) ? sp.points.slice(0, 4000) : []).map(point).filter((p): p is PathPoint => Boolean(p)), closed: sp?.closed === true,
      })).filter((sp: SubPath) => sp.points.length >= 2);
      return pts.length >= 2 ? { ...common, type: 'path', points: pts, closed: n.closed === true, ...stroke,
        ...(subpaths.length ? { subpaths } : {}), ...(n.fillRule === 'evenodd' ? { fillRule: 'evenodd' as const } : {}) } : null;
    }
    case 'text': {
      const t: TextNode = { ...common, type: 'text', text: str(n.text, 20000), fontFamily: str(n.fontFamily, 80, 'Inter').replace(/[^\w .'-]/g, '') || 'Inter',
        fontSize: num(n.fontSize, 1, 2000, 24), fontWeight: Math.round(num(n.fontWeight, 100, 900, 400) / 100) * 100, italic: n.italic === true, underline: n.underline === true,
        letterSpacing: num(n.letterSpacing, -50, 200, 0), lineHeight: num(n.lineHeight, 0.5, 5, 1.25),
        align: (['left', 'center', 'right', 'justify'] as const).find((a) => a === n.align) ?? 'left', colour: hex(n.colour) ?? '#111111', transform: n.transform === 'uppercase' ? 'uppercase' : 'none',
        ...(fillPaint ? { fillPaint } : {}), ...(textPathOf(n.textPath) ? { textPath: textPathOf(n.textPath) } : {}),
        ...(n.vertical === true ? { vertical: true } : {}), ...(n.autoFit === true ? { autoFit: true } : {}),
        ...(n.list === 'bullet' || n.list === 'number' ? { list: n.list } : {}) };
      const runs = normaliseRuns(t, n.runs);
      return runs ? { ...t, runs } : t;
    }
    case 'image':
      if (typeof n.src !== 'string' || n.src.length > MAX_IMAGE || !IMG.test(n.src)) return null;
      return { ...common, type: 'image', src: n.src, naturalWidth: num(n.naturalWidth, 1, 50000, 100), naturalHeight: num(n.naturalHeight, 1, 50000, 100), fit: (['fill', 'contain', 'cover'] as const).find((f) => f === n.fit) ?? 'contain',
        ...(typeof n.alt === 'string' && n.alt.trim() ? { alt: n.alt.slice(0, 1000) } : {}), ...(n.decorative === true ? { decorative: true } : {}) };
    case 'group': {
      const children = (Array.isArray(n.children) ? n.children : []).map((c) => node(c, budget, depth + 1)).filter((c): c is DesignNode => Boolean(c));
      return children.length ? withGroupBounds({ ...common, type: 'group', children,
        ...(n.clip === 'clip' || n.clip === 'mask' ? { clip: n.clip } : {}), ...(n.collapsed === true ? { collapsed: true } : {}), ...(n.layer === true ? { layer: true } : {}), ...componentOf(n.component), ...dataOf(n.data) }) : null;
    }
    default: return null;
  }
}

function dataOf(v: unknown): { data?: DataBlock } {
  const d = normalizeDataBlock(v);
  return d ? { data: d } : {};
}

function componentOf(c: unknown): { component?: { id: string; name: string; master: boolean; hash?: string } } {
  if (!c || typeof c !== 'object') return {};
  const v = c as Record<string, unknown>;
  if (typeof v.id !== 'string' || !/^[\w-]{1,64}$/.test(v.id)) return {};
  return { component: { id: v.id, name: typeof v.name === 'string' ? v.name.slice(0, 120) : 'Component', master: v.master === true, ...(typeof v.hash === 'string' ? { hash: v.hash.slice(0, 32) } : {}) } };
}
/** Checks a stored or imported design; returns null when it is not one. */
export function normalizeDesign(v: unknown): Design | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  if (d.format !== 'kaiwriter-design' || !Array.isArray(d.artboards)) return null;
  const budget = { left: MAX_NODES };
  // Array.from fills gaps in a damaged list (map would keep them as holes and later code would trip on them).
  const artboards: Artboard[] = Array.from(d.artboards.slice(0, MAX_ARTBOARDS) as Array<Record<string, unknown> | undefined>, (a) => ({
    id: typeof a?.id === 'string' && /^[\w-]{1,64}$/.test(a.id) ? a.id : newId(),
    name: str(a?.name, 120, 'Artboard'),
    x: num(a?.x, -1e6, 1e6, 0), y: num(a?.y, -1e6, 1e6, 0), w: num(a?.w, 1, 20000, 595), h: num(a?.h, 1, 20000, 842),
    background: hex(a?.background), unit: (['mm', 'px', 'in', 'pt'] as Unit[]).find((u) => u === a?.unit) ?? 'mm',
    bleed: num(a?.bleed, 0, 100, 0), safe: num(a?.safe, 0, 500, 0),
    ...(Array.isArray(a?.guides) && a.guides.length ? { guides: (a.guides as Array<Record<string, unknown>>).slice(0, 200).filter((g) => (g?.axis === 'x' || g?.axis === 'y') && Number.isFinite(g?.at)).map((g) => ({ axis: g.axis as 'x' | 'y', at: num(g.at, -1e5, 1e5, 0) })) } : {}),
    children: (Array.isArray(a?.children) ? a.children : []).map((c: unknown) => node(c, budget)).filter((c: DesignNode | null): c is DesignNode => Boolean(c)),
  }));
  if (!artboards.length) return null;
  const base = newDesign();
  // Schema 1 (Design canvas) files need no changes to become schema 2: every new field is optional.
  return {
    format: 'kaiwriter-design', version: 2,
    id: typeof d.id === 'string' && /^[\w-]{1,64}$/.test(d.id) ? d.id : base.id,
    name: str(d.name, 120, 'Untitled design') || 'Untitled design',
    brandId: typeof d.brandId === 'string' ? d.brandId.slice(0, 64) : null,
    createdAt: num(d.createdAt, 0, 1e14, base.createdAt), updatedAt: num(d.updatedAt, 0, 1e14, base.updatedAt),
    artboards,
    ...(typeof d.folder === 'string' && d.folder.trim() ? { folder: d.folder.trim().slice(0, 60) } : {}),
    ...(typeof d.thumb === 'string' && THUMB.test(d.thumb) && d.thumb.length < 300_000 ? { thumb: d.thumb } : {}),
  };
}

export async function listSavedDesigns(): Promise<Design[]> {
  return (await listDesigns<Design>()).map(normalizeDesign).filter((d): d is Design => Boolean(d));
}
export async function saveDesign(d: Design): Promise<void> {
  const size = JSON.stringify(d).length;
  if (size > 80_000_000) throw new Error('This design is too large to save. Remove or shrink some images.');
  await saveDesignRecord({ ...d, updatedAt: Date.now() });
}
export const deleteDesign = deleteDesignRecord;
