import { fitText } from './fitText';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  absolutePoints, centre, findNode, makeShape, makeText, moveNode, nodeBounds, normaliseAngle, pathFromAbsolute, resizeNode, rotateNode, rotatePoint,
  snapBox, unionBounds, updateNode, removeNodes, addNodes, UNIT_PT, type Artboard, type Box, type DesignNode, type Guide, type PathNode, type TextNode,
} from '../../lib/design/model';
import { layoutText, nodeSvg, cssFont, type Measure } from '../../lib/design/render';
import type { EditorApi, PenState, View } from './editorTypes';
import { freehandPoints, insertAnchor, setAnchorKind, splitPathAt, deleteAnchor } from '../../lib/design/geometry';
import { Minimap, PointToolbar, Rulers } from './CanvasOverlays';
import { gridPt, RULER, type StudioPrefs } from './studioPrefs';
import { ancestorsOf } from '../../lib/design/components';
import { CULL_MIN_OBJECTS, countObjects, cullBox, nodeVisible } from '../../lib/design/cull';
import { dragGradient, gradientHandles, type GradPart } from '../../lib/design/gradientHandles';

const HANDLES: Array<[number, number]> = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const CURSORS: Record<string, string> = { '-1,-1': 'nwse-resize', '1,1': 'nwse-resize', '1,-1': 'nesw-resize', '-1,1': 'nesw-resize', '0,-1': 'ns-resize', '0,1': 'ns-resize', '-1,0': 'ew-resize', '1,0': 'ew-resize' };


type Gesture =
  | { kind: 'move'; start: { x: number; y: number }; ids: string[]; artboardId: string; startBox: Box; moved: boolean; duplicate: boolean }
  | { kind: 'resize'; handle: [number, number]; ids: string[]; artboardId: string; frame: Frame; startNodes: DesignNode[] }
  | { kind: 'rotate'; ids: string[]; artboardId: string; frame: Frame; startAngle: number; startNodes: DesignNode[] }
  | { kind: 'marquee'; start: { x: number; y: number }; now: { x: number; y: number }; additive: boolean }
  | { kind: 'pan'; client: { x: number; y: number }; view: View }
  | { kind: 'create'; artboardId: string; start: { x: number; y: number }; id: string; type: string }
  | { kind: 'pen'; index: number; artboardId: string }
  | { kind: 'pencil'; artboardId: string; points: Array<{ x: number; y: number }> }
  | { kind: 'pinch'; dist: number; mid: { x: number; y: number }; view: View }
  | { kind: 'grad'; id: string; part: GradPart; startNode: DesignNode }
  | { kind: 'point'; id: string; index: number; part: 'anchor' | 'in' | 'out'; start: { x: number; y: number }; startNode: PathNode };
interface Frame { x: number; y: number; w: number; h: number; rotation: number }

export interface CanvasViewProps {
  api: EditorApi;
  view: View;
  setView: (v: View | ((v: View) => View)) => void;
  snapping: boolean;
  editingTextId: string | null;
  setEditingTextId: (id: string | null) => void;
  editingPathId: string | null;
  setEditingPathId: (id: string | null) => void;
  onDropData: (data: DataTransfer, artboardId: string, at: { x: number; y: number }) => void;
  prefs: StudioPrefs;
  /** Isolation mode: only this node (and its contents) can be picked; the rest is dimmed. */
  isolateId?: string | null;
  setIsolate?: (id: string | null) => void;
}
interface Iso { path: Set<string>; id: string }
/** Viewport culling: the visible box in world points and the artboard's offset. */
interface Cull { vis: Box; ox: number; oy: number }

/** Drawn markup per object, reused while the object is unchanged (objects are replaced, never mutated, on edit). */
const svgCache = new WeakMap<DesignNode, { lite: boolean; measure: Measure; html: string }>();
function cachedSvg(n: DesignNode, measure: Measure, lite?: boolean): string {
  const c = svgCache.get(n);
  if (c && c.lite === Boolean(lite) && c.measure === measure) return c.html;
  const html = nodeSvg(n, { measure, showHidden: true, lite });
  svgCache.set(n, { lite: Boolean(lite), measure, html });
  return html;
}
const NodeView = memo(function NodeView({ n, measure, lite, iso, cull }: { n: DesignNode; measure: Measure; lite?: boolean; iso?: Iso; cull?: Cull }) {
  if (cull && !nodeVisible(n, cull.vis, cull.ox, cull.oy)) return null;
  if (iso && n.id !== iso.id) {
    // Isolation: groups on the way to the isolated object open up; everything else is dimmed and inert.
    if (n.type === 'group' && iso.path.has(n.id)) return <g data-node={n.id}>{n.children.map((c) => <NodeView key={c.id} n={c} measure={measure} lite={lite} iso={iso} />)}</g>;
    return <g className="kw-ks-dimmed" dangerouslySetInnerHTML={{ __html: nodeSvg(n, { measure, showHidden: true, lite }) }} />;
  }
  // Plain groups draw their children one by one (each stays clickable); clipped, masked or styled groups draw as one.
  if (n.type === 'group' && (iso || (!n.clip && !n.effects?.some((e) => e.on) && (!n.blend || n.blend === 'normal')))) {
    return <g data-node={n.id} opacity={n.hidden ? 0.25 : n.opacity < 1 ? n.opacity : undefined}>{n.children.map((c) => <NodeView key={c.id} n={c} measure={measure} lite={lite} cull={cull} />)}</g>;
  }
  return <g data-node={n.id} dangerouslySetInnerHTML={{ __html: cachedSvg(n, measure, lite) }} />;
});

export function CanvasView({ api, view, setView, snapping, editingTextId, setEditingTextId, editingPathId, setEditingPathId, onDropData, prefs, isolateId = null, setIsolate }: CanvasViewProps) {
  const { design, selection, tool } = api;
  const svgRef = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [guides, setGuides] = useState<{ artboardId: string; list: Guide[] } | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [pen, setPen] = useState<PenState | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [space, setSpace] = useState(false);
  const [pointSel, setPointSel] = useState<number | null>(null);
  const [pencil, setPencil] = useState<{ artboardId: string; points: Array<{ x: number; y: number }> } | null>(null);
  const [guideDrag, setGuideDrag] = useState<{ artboardId: string; axis: 'x' | 'y'; index: number | null; at: number; remove: boolean } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 900, h: 600 });
  const touches = useRef(new Map<number, { x: number; y: number }>());
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 900, h: el.clientHeight || 600 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const iso = useMemo<Iso | undefined>(() => {
    if (!isolateId) return undefined;
    const path = ancestorsOf(design, isolateId);
    return path.length ? { path: new Set(path.slice(0, -1)), id: isolateId } : undefined;
  }, [isolateId, design]);
  const gridFor = useCallback((a: Artboard) => (prefs.snapGrid ? gridPt(prefs, a.unit) : 0), [prefs]);
  // Large designs draw only what is near the visible part of the canvas.
  const objectCount = useMemo(() => design.artboards.reduce((s, a) => s + countObjects(a.children), 0), [design]);
  // Only when zoomed well in: at overview zoom nearly everything is on screen anyway.
  const designArea = design.artboards.reduce((s, a) => s + a.w * a.h, 0);
  const shownArea = (size.w / view.zoom) * (size.h / view.zoom);
  const visBox = objectCount >= CULL_MIN_OBJECTS && shownArea < designArea * 0.25 ? cullBox(view, size) : null;
  const visKey = visBox ? `${visBox.x}|${visBox.y}|${visBox.w}|${visBox.h}` : '';
  // Artboard positions only, so ordinary edits keep the same cull objects (and memoised nodes).
  const boardsKey = design.artboards.map((a) => `${a.id}:${a.x}:${a.y}`).join(',');
  const culls = useMemo(() => {
    const m = new Map<string, Cull>();
    if (!visKey) return m;
    const [x, y, w, h] = visKey.split('|').map(Number);
    for (const part of boardsKey.split(',')) { const [id, ax, ay] = part.split(':'); m.set(id, { vis: { x, y, w, h }, ox: Number(ax), oy: Number(ay) }); }
    return m;
  }, [visKey, boardsKey]);

  const world = useCallback((e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.x) / view.zoom, y: (e.clientY - r.top - view.y) / view.zoom };
  }, [view]);
  const artboardAt = useCallback((p: { x: number; y: number }): Artboard => {
    return design.artboards.find((a) => p.x >= a.x - a.bleed && p.x <= a.x + a.w + a.bleed && p.y >= a.y - a.bleed && p.y <= a.y + a.h + a.bleed)
      ?? design.artboards.find((a) => a.id === api.activeArtboardId) ?? design.artboards[0];
  }, [design.artboards, api.activeArtboardId]);

  const selected = useMemo(() => selection.map((id) => findNode(design, id)).filter((h): h is NonNullable<typeof h> => Boolean(h)), [selection, design]);
  const selArtboard = selected[0]?.artboard ?? null;
  const frame: Frame | null = useMemo(() => {
    if (!selected.length) return null;
    if (selected.length === 1 && selected[0].node.type !== 'group') { const n = selected[0].node; return { x: n.x, y: n.y, w: n.w, h: n.h, rotation: n.rotation }; }
    const b = unionBounds(selected.map((h) => nodeBounds(h.node)))!;
    return { ...b, rotation: 0 };
  }, [selected]);

  // Space bar pans while held.
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space' && !(e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')) { setSpace(true); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') setSpace(false); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  // Wheel: scroll pans, Ctrl/⌘ + wheel (or pinch) zooms at the pointer.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        setView((v) => {
          const z = Math.min(32, Math.max(0.05, v.zoom * Math.exp(-e.deltaY * 0.0025)));
          const px = e.clientX - r.left, py = e.clientY - r.top;
          return { zoom: z, x: px - ((px - v.x) / v.zoom) * z, y: py - ((py - v.y) / v.zoom) * z };
        });
      } else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [setView]);

  const finishPen = useCallback((closed: boolean) => {
    setPen((p) => {
      if (p && p.points.length >= 2) {
        const node = pathFromAbsolute(p.points, closed, { fill: closed ? api.brand?.colours.find((c) => c.role === 'primary')?.hex ?? '#4472C4' : null, stroke: '#1F2937', strokeWidth: 2 });
        if (node) api.addToArtboard([node], p.artboardId);
      }
      return null;
    });
  }, [api]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!pen) return;
      if (e.key === 'Enter') { e.preventDefault(); finishPen(false); }
      if (e.key === 'Escape') { e.preventDefault(); finishPen(false); }
      if (e.key === 'Backspace') { e.preventDefault(); setPen((p) => (p ? { ...p, points: p.points.slice(0, -1) } : p)); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [pen, finishPen]);
  // The tool belongs to the studio; switching away from the pen finishes the path being drawn.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (tool !== 'pen' && pen) finishPen(false); }, [tool, pen, finishPen]);

  /** The id to select for a clicked element: the outermost node, or the innermost with Ctrl/⌘. */
  const hitId = (target: EventTarget | null, deep: boolean): string | null => {
    let el = (target as Element | null)?.closest?.('[data-node]') ?? null;
    if (!el) return null;
    if (iso) {
      // Inside an isolated group, pick its direct child (or deeper with Ctrl/⌘).
      if (deep) return el.getAttribute('data-node');
      let cur: Element | null = el;
      while (cur) {
        const parent: Element | null = cur.parentElement?.closest('[data-node]') ?? null;
        if (parent?.getAttribute('data-node') === iso.id || cur.getAttribute('data-node') === iso.id) return cur.getAttribute('data-node');
        cur = parent;
      }
      return null;
    }
    if (deep) return el.getAttribute('data-node');
    let top = el;
    while (el) { top = el; el = el.parentElement?.closest('[data-node]') ?? null; }
    return top.getAttribute('data-node');
  };

  /** Drags a new guide out of a ruler, or moves one; dropping it on a ruler removes it. */
  const startGuideDrag = (ab: Artboard, axis: 'x' | 'y', index: number | null, cx: number, cy: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const step = prefs.snapGrid ? gridPt(prefs, ab.unit) : 0;
    const calc = (x: number, y: number) => {
      const wx = (x - r.left - view.x) / view.zoom, wy = (y - r.top - view.y) / view.zoom;
      let at = axis === 'x' ? wx - ab.x : wy - ab.y;
      if (step) at = Math.round(at / step) * step;
      return { artboardId: ab.id, axis, index, at, remove: axis === 'x' ? x - r.left < RULER : y - r.top < RULER };
    };
    let cur = calc(cx, cy);
    setGuideDrag(cur);
    const move = (ev: PointerEvent) => { cur = calc(ev.clientX, ev.clientY); setGuideDrag(cur); };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      setGuideDrag(null);
      if (index === null && cur.remove) return;
      api.commit((d) => ({
        ...d, artboards: d.artboards.map((a) => {
          if (a.id !== ab.id) return a;
          const list = [...(a.guides ?? [])];
          if (index !== null) list.splice(index, 1);
          if (!cur.remove) list.push({ axis, at: Math.round(cur.at * 100) / 100 });
          return { ...a, guides: list.length ? list : undefined };
        }),
      }));
      api.status(cur.remove ? 'Guide removed.' : index === null ? 'Guide added. Drag it back onto the ruler to remove it.' : 'Guide moved.');
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };

  const pointAction = (act: 'smooth' | 'corner' | 'add' | 'delete' | 'split' | 'close' | 'done') => {
    const hit = editingPathId ? findNode(design, editingPathId) : null;
    if (!hit || hit.node.type !== 'path') return;
    const n = hit.node; const i = pointSel;
    if (act === 'done') { setEditingPathId(null); setPointSel(null); return; }
    if (act === 'close') { api.commit((d) => updateNode(d, n.id, (m) => ({ ...(m as PathNode), closed: !n.closed }))); return; }
    if (i === null) return;
    if (act === 'smooth' || act === 'corner') api.commit((d) => updateNode(d, n.id, () => setAnchorKind(n, i, act)));
    else if (act === 'add') { api.commit((d) => updateNode(d, n.id, () => insertAnchor(n, i))); setPointSel(i + 1); }
    else if (act === 'delete') { const r = deleteAnchor(n, i); if (r) { api.commit((d) => updateNode(d, n.id, () => r)); setPointSel(null); } }
    else if (act === 'split') {
      const parts = splitPathAt(n, i);
      api.commit((d) => { let dd = updateNode(d, n.id, () => parts[0]); if (parts[1]) dd = addNodes(dd, hit.artboard.id, [parts[1]]); return dd; });
      setPointSel(null);
      api.status(parts.length > 1 ? 'Cut into two paths.' : 'The outline is now open at that point.');
    }
  };

  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (editingTextId) return;
    const p = world(e);
    try { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); } catch { /* the pointer already ended */ }
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size === 2) {
        // A second finger: undo whatever the first one started, then pinch to zoom and pan.
        const g = gesture.current;
        if (g && g.kind !== 'pan' && g.kind !== 'marquee' && g.kind !== 'pen' && g.kind !== 'pencil' && g.kind !== 'pinch') { api.commit(api.gestureStart()); api.end(); }
        setMarquee(null); setPencil(null); setGuides(null);
        const [a1, b1] = [...touches.current.values()];
        gesture.current = { kind: 'pinch', dist: Math.hypot(a1.x - b1.x, a1.y - b1.y) || 1, mid: { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 }, view };
        return;
      }
      if (touches.current.size > 2) return;
    }
    if (e.button === 1 || space || tool === 'hand') { gesture.current = { kind: 'pan', client: { x: e.clientX, y: e.clientY }, view }; return; }
    if (e.button !== 0) return;
    const target = e.target as Element;
    const a = artboardAt(p);
    const local = { x: p.x - a.x, y: p.y - a.y };

    // Point editing of a path.
    const pt = target.closest('[data-point]');
    if (pt && editingPathId) {
      const [idx, part] = pt.getAttribute('data-point')!.split(':');
      const hit = findNode(design, editingPathId);
      if (hit && hit.node.type === 'path') {
        if (e.altKey && part === 'anchor') {
          // Alt-click toggles a smooth or corner point.
          const n = hit.node; const i = Number(idx); const q = n.points[i];
          const pts = [...n.points];
          if (q.in || q.out) pts[i] = { x: q.x, y: q.y };
          else { const prev = n.points[(i - 1 + n.points.length) % n.points.length], next = n.points[(i + 1) % n.points.length]; const dx = (next.x - prev.x) / 6, dy = (next.y - prev.y) / 6; pts[i] = { ...q, in: { x: q.x - dx, y: q.y - dy }, out: { x: q.x + dx, y: q.y + dy } }; }
          api.commit((d) => updateNode(d, n.id, (m) => ({ ...(m as PathNode), points: pts })));
          return;
        }
        setPointSel(Number(idx));
        api.begin();
        gesture.current = { kind: 'point', id: editingPathId, index: Number(idx), part: part as 'anchor', start: p, startNode: hit.node };
      }
      return;
    }
    // A ruler guide: drag to move it, drag it back onto a ruler to remove it.
    const gd = target.closest('[data-guide]')?.getAttribute('data-guide');
    if (gd && tool === 'select') {
      const [abId, idx] = gd.split(':');
      const ab = design.artboards.find((x) => x.id === abId);
      const g0 = ab?.guides?.[Number(idx)];
      if (ab && g0) { startGuideDrag(ab, g0.axis, Number(idx), e.clientX, e.clientY); return; }
    }
    // Gradient handles (on-canvas gradient editing).
    const gp = target.closest('[data-grad]')?.getAttribute('data-grad') as GradPart | null;
    if (gp && selected.length === 1) {
      api.begin();
      gesture.current = { kind: 'grad', id: selected[0].node.id, part: gp, startNode: selected[0].node };
      return;
    }
    // Handles of the selection.
    const handle = target.closest('[data-handle]')?.getAttribute('data-handle');
    if (handle && frame && selArtboard && tool === 'select') {
      api.begin();
      const startNodes = selected.map((h) => h.node);
      if (handle === 'rotate') {
        const c = { x: selArtboard.x + frame.x + frame.w / 2, y: selArtboard.y + frame.y + frame.h / 2 };
        gesture.current = { kind: 'rotate', ids: selection, artboardId: selArtboard.id, frame, startAngle: Math.atan2(p.y - c.y, p.x - c.x), startNodes };
      } else {
        gesture.current = { kind: 'resize', handle: handle.split(',').map(Number) as [number, number], ids: selection, artboardId: selArtboard.id, frame, startNodes };
      }
      return;
    }
    if (tool === 'pen') {
      setPen((cur) => {
        const base = cur && cur.artboardId ? cur : { artboardId: a.id, points: [] };
        const ab = design.artboards.find((x) => x.id === base.artboardId) ?? a;
        const lp = { x: p.x - ab.x, y: p.y - ab.y };
        if (base.points.length >= 3) {
          const first = base.points[0];
          if (Math.hypot(first.x - lp.x, first.y - lp.y) < 8 / view.zoom) { setTimeout(() => finishPen(true)); return base; }
        }
        gesture.current = { kind: 'pen', index: base.points.length, artboardId: base.artboardId };
        return { ...base, points: [...base.points, { x: lp.x, y: lp.y }] };
      });
      return;
    }
    if (tool === 'pencil') {
      gesture.current = { kind: 'pencil', artboardId: a.id, points: [local] };
      setPencil({ artboardId: a.id, points: [local] });
      return;
    }
    if (tool !== 'select') {
      // Drawing a new shape or text box.
      const brandFill = api.brand?.colours.find((c) => c.role === 'primary')?.hex ?? '#4472C4';
      let node: DesignNode;
      if (tool === 'text') {
        const style = api.brand?.typography.body;
        node = makeText('', { x: local.x, y: local.y, w: 10, h: 10 }, style ? { fontFamily: style.family, fontSize: Math.max(12, style.sizePt * 2), fontWeight: style.weight, lineHeight: style.lineHeight, colour: api.brand?.colours.find((c) => c.role === 'text')?.hex ?? '#111111' } : {});
      } else node = makeShape(tool as 'rect', { x: local.x, y: local.y, w: 1, h: 1 }, tool === 'line' ? null : brandFill);
      api.begin();
      api.commit((d) => addNodes(d, a.id, [node]));
      api.select([node.id]);
      api.setActiveArtboard(a.id);
      gesture.current = { kind: 'create', artboardId: a.id, start: local, id: node.id, type: tool };
      return;
    }
    const id = hitId(target, e.ctrlKey || e.metaKey);
    if (id) {
      const hit = findNode(design, id);
      if (!hit) return;
      if (hit.node.locked) { api.select([]); return; }
      let ids = selection;
      if (e.shiftKey) ids = selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id];
      else if (!selection.includes(id)) ids = [id];
      // Only one artboard at a time.
      ids = ids.filter((x) => findNode(design, x)?.artboard.id === hit.artboard.id);
      api.select(ids);
      api.setActiveArtboard(hit.artboard.id);
      if (ids.includes(id)) {
        const startBox = unionBounds(ids.map((x) => nodeBounds(findNode(design, x)!.node)))!;
        gesture.current = { kind: 'move', start: p, ids, artboardId: hit.artboard.id, startBox, moved: false, duplicate: e.altKey };
        api.begin();
      }
      return;
    }
    api.setActiveArtboard(a.id);
    if (!e.shiftKey) api.select([]);
    if (editingPathId) setEditingPathId(null);
    gesture.current = { kind: 'marquee', start: p, now: p, additive: e.shiftKey };
  };

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    const p = world(e);
    if (pen || prefs.rulers) setHover(p);
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'pinch') {
      if (touches.current.size < 2) return;
      const [a1, b1] = [...touches.current.values()];
      const r = svgRef.current!.getBoundingClientRect();
      const dist = Math.hypot(a1.x - b1.x, a1.y - b1.y) || 1;
      const mid = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
      const z = Math.min(32, Math.max(0.05, g.view.zoom * (dist / g.dist)));
      const sx = g.mid.x - r.left, sy = g.mid.y - r.top;
      const wx = (sx - g.view.x) / g.view.zoom, wy = (sy - g.view.y) / g.view.zoom;
      setView({ zoom: z, x: mid.x - r.left - wx * z, y: mid.y - r.top - wy * z });
      return;
    }
    if (g.kind === 'pencil') {
      const ab = design.artboards.find((x) => x.id === g.artboardId);
      if (!ab) return;
      const q = { x: p.x - ab.x, y: p.y - ab.y };
      const last = g.points[g.points.length - 1];
      if (Math.hypot(q.x - last.x, q.y - last.y) * view.zoom < 2) return;
      g.points.push(q);
      setPencil({ artboardId: g.artboardId, points: [...g.points] });
      return;
    }
    if (g.kind === 'pan') { setView({ ...g.view, x: g.view.x + e.clientX - g.client.x, y: g.view.y + e.clientY - g.client.y }); return; }
    if (g.kind === 'marquee') {
      g.now = p;
      setMarquee({ x: Math.min(g.start.x, p.x), y: Math.min(g.start.y, p.y), w: Math.abs(p.x - g.start.x), h: Math.abs(p.y - g.start.y) });
      return;
    }
    if (g.kind === 'grad') {
      const hit = findNode(design, g.id);
      const n = g.startNode;
      const paint = n.type !== 'group' && n.type !== 'image' ? n.fillPaint : undefined;
      if (!hit || !paint || paint.kind === 'field') return;
      const local = rotatePoint({ x: p.x - hit.artboard.x, y: p.y - hit.artboard.y }, centre(n), -n.rotation);
      const next = dragGradient(paint, g.part, (local.x - n.x) / (n.w || 1), (local.y - n.y) / (n.h || 1), e.shiftKey);
      api.commit(() => updateNode(apiStart(api), n.id, (m) => ({ ...m, fillPaint: next }) as DesignNode));
      return;
    }
    const a = design.artboards.find((x) => x.id === ('artboardId' in g ? g.artboardId : '')) ?? null;
    if (!a) return;
    const local = { x: p.x - a.x, y: p.y - a.y };
    if (g.kind === 'pen') {
      setPen((cur) => {
        if (!cur) return cur;
        const pts = [...cur.points];
        const q = pts[g.index];
        if (!q || Math.hypot(local.x - q.x, local.y - q.y) < 2 / view.zoom) return cur;
        pts[g.index] = { x: q.x, y: q.y, out: { x: local.x, y: local.y }, in: { x: 2 * q.x - local.x, y: 2 * q.y - local.y } };
        return { ...cur, points: pts };
      });
      return;
    }
    if (g.kind === 'create') {
      let x = Math.min(g.start.x, local.x), y = Math.min(g.start.y, local.y);
      let w = Math.abs(local.x - g.start.x), h = Math.abs(local.y - g.start.y);
      if (g.type === 'line') {
        const len = Math.hypot(local.x - g.start.x, local.y - g.start.y);
        let ang = (Math.atan2(local.y - g.start.y, local.x - g.start.x) * 180) / Math.PI;
        if (e.shiftKey) ang = Math.round(ang / 45) * 45;
        const mid = { x: g.start.x + (Math.cos((ang * Math.PI) / 180) * len) / 2, y: g.start.y + (Math.sin((ang * Math.PI) / 180) * len) / 2 };
        api.commit((d) => updateNode(d, g.id, (n) => ({ ...n, x: mid.x - len / 2, y: mid.y - 1, w: Math.max(1, len), h: 2, rotation: normaliseAngle(ang) })));
        return;
      }
      if (e.shiftKey) { const s = Math.max(w, h); w = s; h = s; x = local.x < g.start.x ? g.start.x - s : g.start.x; y = local.y < g.start.y ? g.start.y - s : g.start.y; }
      api.commit((d) => updateNode(d, g.id, (n) => (n.type === 'text' ? { ...n, x, y, w: Math.max(10, w) } : { ...n, x, y, w: Math.max(1, w), h: Math.max(1, h) })));
      return;
    }
    if (g.kind === 'move') {
      let dx = p.x - g.start.x, dy = p.y - g.start.y;
      if (!g.moved && Math.hypot(dx, dy) * view.zoom < 3) return;
      if (!g.moved && g.duplicate) {
        // Alt-drag leaves a copy behind.
        api.commit((d) => {
          const copies = g.ids.map((id) => findNode(d, id)!.node).map((n) => JSON.parse(JSON.stringify(n)) as DesignNode);
          const fresh = copies.map((n) => ({ ...n, id: crypto.randomUUID() }));
          return addNodes(d, g.artboardId, fresh.map((n) => (n.type === 'group' ? { ...n, children: n.children.map((c) => ({ ...c, id: crypto.randomUUID() })) } : n)));
        });
      }
      g.moved = true;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      let gl: Guide[] = [];
      if (snapping && !e.altKey) {
        const moved = { ...g.startBox, x: g.startBox.x + dx, y: g.startBox.y + dy };
        const others = a.children.filter((n) => !g.ids.includes(n.id) && !n.hidden).map(nodeBounds);
        const s = snapBox(moved, others, a, 6 / view.zoom, gridFor(a));
        dx += s.dx; dy += s.dy; gl = s.guides;
      }
      setGuides(gl.length ? { artboardId: a.id, list: gl } : null);
      api.commit(() => {
        const base = apiStart(api);
        return g.ids.reduce((d, id) => updateNode(d, id, (n) => moveNode(n, dx, dy)), base);
      });
      return;
    }
    if (g.kind === 'resize') {
      const f = g.frame;
      const c0 = { x: f.x + f.w / 2, y: f.y + f.h / 2 };
      const pl = rotatePoint(local, c0, -f.rotation);
      const [hx, hy] = g.handle;
      const fromCentre = e.altKey;
      const anchor = fromCentre ? c0 : { x: c0.x - (hx * f.w) / 2, y: c0.y - (hy * f.h) / 2 };
      let w = hx ? Math.max(1, (pl.x - anchor.x) * hx * (fromCentre ? 2 : 1)) : f.w;
      let h = hy ? Math.max(1, (pl.y - anchor.y) * hy * (fromCentre ? 2 : 1)) : f.h;
      const single = g.startNodes.length === 1 ? g.startNodes[0] : null;
      const keep = e.shiftKey !== Boolean(single && single.type === 'image' && hx && hy) && hx && hy;
      if (keep || (single?.type === 'text' && !single.autoFit && !single.textPath && hx && hy)) { const s = Math.max(w / f.w, h / f.h); w = f.w * s; h = f.h * s; }
      const cl = fromCentre ? c0 : { x: anchor.x + (hx * w) / 2, y: anchor.y + (hy * h) / 2 };
      const cw = rotatePoint({ x: hx ? cl.x : c0.x, y: hy ? cl.y : c0.y }, c0, f.rotation);
      const box = { x: cw.x - w / 2, y: cw.y - h / 2, w, h };
      api.commit(() => {
        let d = apiStart(api);
        if (single && single.type !== 'group') {
          d = updateNode(d, single.id, (n) => {
            if (n.type === 'text') {
              if (n.autoFit || n.textPath) return fitText({ ...n, ...box, w: Math.max(10, box.w), h: Math.max(4, box.h) }, api.measure);
              if (hx && hy) return fitText(resizeNode(n, box, true) as TextNode, api.measure);
              return fitText({ ...n, x: box.x, w: Math.max(10, box.w), y: n.y }, api.measure);
            }
            return resizeNode(n, box);
          });
        } else {
          const ub = unionBounds(g.startNodes.map(nodeBounds))!;
          const group = resizeNode({ id: 'tmp', name: '', type: 'group', rotation: 0, opacity: 1, ...ub, children: g.startNodes }, box) as Extract<DesignNode, { type: 'group' }>;
          group.children.forEach((child) => { d = updateNode(d, child.id, () => (child.type === 'text' ? fitText(child, api.measure) : child)); });
        }
        return d;
      });
      return;
    }
    if (g.kind === 'rotate') {
      const f = g.frame;
      const c = { x: a.x + f.x + f.w / 2, y: a.y + f.y + f.h / 2 };
      let delta = ((Math.atan2(p.y - c.y, p.x - c.x) - g.startAngle) * 180) / Math.PI;
      if (e.shiftKey) delta = Math.round((f.rotation + delta) / 15) * 15 - f.rotation;
      const about = { x: f.x + f.w / 2, y: f.y + f.h / 2 };
      api.commit(() => g.startNodes.reduce((d, n) => updateNode(d, n.id, () => rotateNode(n, delta, about)), apiStart(api)));
      return;
    }
    if (g.kind === 'point') {
      const n = g.startNode;
      const c0 = centre(n);
      const toLocal = (q: { x: number; y: number }) => rotatePoint({ x: q.x - a.x, y: q.y - a.y }, c0, -n.rotation);
      const s = toLocal(g.start), now = toLocal(p);
      const ddx = (now.x - s.x) / n.w, ddy = (now.y - s.y) / n.h;
      const pts = n.points.map((q, i) => {
        if (i !== g.index) return q;
        const sh = (v?: { x: number; y: number }) => (v ? { x: v.x + ddx, y: v.y + ddy } : v);
        if (g.part === 'anchor') return { x: q.x + ddx, y: q.y + ddy, ...(q.in ? { in: sh(q.in) } : {}), ...(q.out ? { out: sh(q.out) } : {}) };
        const moved = sh(q[g.part])!;
        const mirror = { x: 2 * q.x - moved.x, y: 2 * q.y - moved.y };
        return g.part === 'out' ? { ...q, out: moved, ...(q.in && !e.altKey ? { in: mirror } : {}) } : { ...q, in: moved, ...(q.out && !e.altKey ? { out: mirror } : {}) };
      });
      api.commit(() => updateNode(apiStart(api), n.id, (m) => ({ ...(m as PathNode), points: pts })));
    }
  };

  const onPointerUp = (e?: RPointerEvent<SVGSVGElement>) => {
    if (e?.pointerType === 'touch') {
      touches.current.delete(e.pointerId);
      if (gesture.current?.kind === 'pinch') { if (touches.current.size < 2) gesture.current = null; return; }
    }
    const g = gesture.current;
    gesture.current = null;
    setGuides(null);
    if (!g) return;
    if (g.kind === 'pencil') {
      setPencil(null);
      const ab = design.artboards.find((x) => x.id === g.artboardId);
      if (!ab || g.points.length < 2) return;
      const first = g.points[0], last = g.points[g.points.length - 1];
      // Ending near the start closes the shape.
      const closed = g.points.length > 8 && Math.hypot(first.x - last.x, first.y - last.y) * view.zoom < 12;
      const pts = freehandPoints(closed ? g.points.slice(0, -1) : g.points, 1.2 / view.zoom, closed);
      const ink = api.brand?.colours.find((c) => c.role === 'text')?.hex ?? '#1F2937';
      const node = pathFromAbsolute(pts, closed, { fill: closed ? api.brand?.colours.find((c) => c.role === 'primary')?.hex ?? '#4472C4' : null, stroke: ink, strokeWidth: 2 });
      if (node) api.addToArtboard([{ ...node, name: closed ? 'Freehand shape' : 'Freehand line', strokeCap: 'round', strokeJoin: 'round' } as DesignNode], ab.id);
      return;
    }
    if (g.kind === 'marquee') {
      setMarquee(null);
      const box = { x: Math.min(g.start.x, g.now.x), y: Math.min(g.start.y, g.now.y), w: Math.abs(g.now.x - g.start.x), h: Math.abs(g.now.y - g.start.y) };
      if (box.w * view.zoom < 3 && box.h * view.zoom < 3) return;
      const a = artboardAt({ x: box.x + box.w / 2, y: box.y + box.h / 2 });
      const isoNode = iso ? findNode(design, iso.id)?.node : null;
      const pool = isoNode?.type === 'group' ? isoNode.children : a.children;
      const hits = pool.filter((n) => !n.locked && !n.hidden).filter((n) => {
        const b = nodeBounds(n);
        return b.x + a.x < box.x + box.w && b.x + b.w + a.x > box.x && b.y + a.y < box.y + box.h && b.y + b.h + a.y > box.y;
      }).map((n) => n.id);
      api.setActiveArtboard(a.id);
      api.select(g.additive ? [...new Set([...api.selection, ...hits])] : hits);
      return;
    }
    if (g.kind === 'create') {
      api.commit((d) => updateNode(d, g.id, (n) => {
        if (n.type === 'text') return fitText({ ...n, w: n.w < 20 ? 240 : n.w }, api.measure);
        if (n.w < 3 && n.h < 3) return n.type === 'line' ? { ...n, w: 120 } : { ...n, w: 120, h: n.type === 'rect' ? 80 : 120 };
        return n;
      }));
      api.end();
      if (g.type === 'text') setEditingTextId(g.id);
      api.setTool('select');
      return;
    }
    if (g.kind === 'move' && g.moved) {
      // Dropped onto another artboard: move the objects there.
      const d = api.design;
      const ids = g.ids.filter((id) => findNode(d, id));
      const nodes = ids.map((id) => findNode(d, id)!.node);
      const b = unionBounds(nodes.map(nodeBounds));
      const from = d.artboards.find((x) => x.id === g.artboardId);
      if (b && from) {
        const c = { x: from.x + b.x + b.w / 2, y: from.y + b.y + b.h / 2 };
        const to = d.artboards.find((x) => x.id !== from.id && c.x >= x.x && c.x <= x.x + x.w && c.y >= x.y && c.y <= x.y + x.h);
        if (to && ids.every((id) => from.children.some((n) => n.id === id))) {
          api.commit((dd) => addNodes(removeNodes(dd, ids), to.id, nodes.map((n) => moveNode(n, from.x - to.x, from.y - to.y))));
          api.setActiveArtboard(to.id);
          api.status(`Moved to ${to.name}.`);
        }
      }
    }
    if (g.kind !== 'pan' && g.kind !== 'pen') api.end();
  };

  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool === 'pen') { finishPen(false); return; }
    // Pointer capture makes the canvas the event target, so look up what is under the pointer.
    const under = document.elementFromPoint?.(e.clientX, e.clientY) ?? e.target;
    const id = hitId(under, true);
    const hit = id ? findNode(design, id) : null;
    if (!hit) return;
    // Double-click a group to work inside it (isolation), as in other vector editors.
    const outer = hitId(under, false);
    const outerNode = outer ? findNode(design, outer)?.node : null;
    if (setIsolate && outerNode?.type === 'group' && !outerNode.locked && outer !== isolateId && !(hit.node.type === 'text' && iso)) { setIsolate(outer); api.select([]); api.status(`Working inside ${outerNode.name}. Press Esc or click Exit to leave.`); return; }
    if (hit.node.type === 'text' && !hit.node.locked) { api.select([hit.node.id]); setEditingTextId(hit.node.id); }
    else if (hit.node.type === 'path' && !hit.node.locked) { api.select([hit.node.id]); setEditingPathId(hit.node.id); setPointSel(null); }
    else api.select([hit.node.id]);
  };

  // Delete a selected path point.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!editingPathId || pointSel === null || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
      const hit = findNode(api.design, editingPathId);
      if (!hit || hit.node.type !== 'path' || hit.node.points.length <= 2) return;
      e.preventDefault(); e.stopPropagation();
      const n = hit.node;
      api.commit((d) => updateNode(d, n.id, (m) => ({ ...(m as PathNode), points: n.points.filter((_, i) => i !== pointSel) })));
      setPointSel(null);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [editingPathId, pointSel, api]);

  const z = view.zoom;
  const editingText = editingTextId ? findNode(design, editingTextId) : null;
  const editingPath = editingPathId ? findNode(design, editingPathId) : null;
  const cursor = space || tool === 'hand' ? 'grab' : tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair';
  const activeAb = design.artboards.find((a) => a.id === api.activeArtboardId) ?? design.artboards[0];
  const gridStep = (a: Artboard) => { let s = gridPt(prefs, a.unit); while (s * z < 6) s *= 5; return s; };

  return (
    <div ref={wrapRef} className={`kw-ds-canvas-wrap${prefs.rulers ? ' has-rulers' : ''}`} onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
      onDrop={(e) => { e.preventDefault(); const p = world(e); const a = artboardAt(p); onDropData(e.dataTransfer, a.id, { x: p.x - a.x, y: p.y - a.y }); }}>
      {editingTextId && /^[\w-]+$/.test(editingTextId) && <style>{`.kw-ds-canvas [data-node="${editingTextId}"]{visibility:hidden}`}</style>}
      <svg ref={svgRef} className="kw-ds-canvas" style={{ cursor }} role="application" aria-label="Design canvas"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onDoubleClick={onDoubleClick}
        onPointerLeave={() => setHover(null)}>
        <g transform={`translate(${view.x} ${view.y}) scale(${z})`}>
          {design.artboards.map((a) => (
            <g key={a.id} transform={`translate(${a.x} ${a.y})`} data-artboard={a.id}>
              <text x={0} y={-8 / z} fontSize={12 / z} fill={a.id === api.activeArtboardId ? '#2563EB' : '#6B7280'} className="kw-ds-artboard-label" onPointerDown={(e) => { e.stopPropagation(); api.setActiveArtboard(a.id); api.select([]); }}>{a.name}</text>
              {a.bleed > 0 && <rect x={-a.bleed} y={-a.bleed} width={a.w + 2 * a.bleed} height={a.h + 2 * a.bleed} fill={a.background ?? 'none'} opacity={0.35} stroke="#E11D48" strokeWidth={0.75 / z} strokeDasharray={`${4 / z} ${3 / z}`} pointerEvents="none" />}
              <rect width={a.w} height={a.h} fill={a.background ?? 'url(#kw-ds-checker)'} className="kw-ds-page" pointerEvents="none" />
              {prefs.grid && <>
                <defs><pattern id={`kw-ks-grid-${a.id}`} width={gridStep(a)} height={gridStep(a)} patternUnits="userSpaceOnUse"><path d={`M${gridStep(a)} 0H0V${gridStep(a)}`} fill="none" stroke="#64748b" strokeOpacity={0.35} strokeWidth={0.75 / z} /></pattern></defs>
              </>}
              <g className="kw-ds-nodes">{a.children.map((n) => <NodeView key={n.id} n={n} measure={api.measure} lite={prefs.liteEffects} iso={iso} cull={culls.get(a.id)} />)}</g>
              {prefs.grid && <rect width={a.w} height={a.h} fill={`url(#kw-ks-grid-${a.id})`} pointerEvents="none" />}
              <rect width={a.w} height={a.h} fill="none" stroke={a.id === api.activeArtboardId ? '#2563EB' : '#9CA3AF'} strokeWidth={1 / z} pointerEvents="none" />
              {a.safe > 0 && <rect x={a.safe} y={a.safe} width={Math.max(0, a.w - 2 * a.safe)} height={Math.max(0, a.h - 2 * a.safe)} fill="none" stroke="#0EA5E9" strokeWidth={0.75 / z} strokeDasharray={`${2 / z} ${3 / z}`} pointerEvents="none" />}
              {prefs.rulers && (a.guides ?? []).map((gd, i) => guideDrag?.artboardId === a.id && guideDrag.index === i ? null : (
                <g key={`rg${i}`} className="kw-ks-guide">
                  {gd.axis === 'x' ? <line x1={gd.at} x2={gd.at} y1={-1e5} y2={1e5} strokeWidth={1 / z} /> : <line y1={gd.at} y2={gd.at} x1={-1e5} x2={1e5} strokeWidth={1 / z} />}
                  {gd.axis === 'x'
                    ? <line data-guide={`${a.id}:${i}`} className="kw-ks-guide-hit" x1={gd.at} x2={gd.at} y1={-1e5} y2={1e5} strokeWidth={7 / z} pointerEvents={tool === 'select' ? 'stroke' : 'none'} style={{ cursor: 'ew-resize' }} />
                    : <line data-guide={`${a.id}:${i}`} className="kw-ks-guide-hit" y1={gd.at} y2={gd.at} x1={-1e5} x2={1e5} strokeWidth={7 / z} pointerEvents={tool === 'select' ? 'stroke' : 'none'} style={{ cursor: 'ns-resize' }} />}
                </g>))}
              {guideDrag?.artboardId === a.id && !guideDrag.remove && (guideDrag.axis === 'x'
                ? <line className="kw-ks-guide is-dragging" x1={guideDrag.at} x2={guideDrag.at} y1={-1e5} y2={1e5} strokeWidth={1 / z} pointerEvents="none" />
                : <line className="kw-ks-guide is-dragging" y1={guideDrag.at} y2={guideDrag.at} x1={-1e5} x2={1e5} strokeWidth={1 / z} pointerEvents="none" />)}
              {guides?.artboardId === a.id && guides.list.map((gd, i) => gd.axis === 'x'
                ? <line key={i} x1={gd.at} x2={gd.at} y1={gd.from - 10 / z} y2={gd.to + 10 / z} stroke="#EC4899" strokeWidth={1 / z} pointerEvents="none" />
                : <line key={i} y1={gd.at} y2={gd.at} x1={gd.from - 10 / z} x2={gd.to + 10 / z} stroke="#EC4899" strokeWidth={1 / z} pointerEvents="none" />)}
            </g>
          ))}
          {frame && selArtboard && !editingTextId && (
            <g transform={`translate(${selArtboard.x} ${selArtboard.y}) rotate(${frame.rotation} ${frame.x + frame.w / 2} ${frame.y + frame.h / 2})`} className="kw-ds-selection">
              <rect x={frame.x} y={frame.y} width={frame.w} height={frame.h} fill="none" stroke="#2563EB" strokeWidth={1 / z} pointerEvents="none" />
              {selected.length > 1 && selected.map((h) => { const b = nodeBounds(h.node); return <rect key={h.node.id} x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#60A5FA" strokeDasharray={`${3 / z}`} strokeWidth={1 / z} pointerEvents="none" />; })}
              {tool === 'select' && !editingPathId && !selected.some((h) => h.node.locked) && <>
                <line x1={frame.x + frame.w / 2} x2={frame.x + frame.w / 2} y1={frame.y} y2={frame.y - 24 / z} stroke="#2563EB" strokeWidth={1 / z} pointerEvents="none" />
                <circle data-handle="rotate" cx={frame.x + frame.w / 2} cy={frame.y - 24 / z} r={5 / z} fill="#fff" stroke="#2563EB" strokeWidth={1.25 / z} style={{ cursor: 'grab' }}><title>Rotate (Shift: 15° steps)</title></circle>
                {HANDLES.filter(([hx, hy]) => !(selected.length === 1 && selected[0].node.type === 'text' && !selected[0].node.autoFit && !selected[0].node.textPath && hy && !hx) && !(selected.length === 1 && selected[0].node.type === 'line' && hy)).map(([hx, hy]) => (
                  <rect key={`${hx},${hy}`} data-handle={`${hx},${hy}`} x={frame.x + ((hx + 1) / 2) * frame.w - 4 / z} y={frame.y + ((hy + 1) / 2) * frame.h - 4 / z} width={8 / z} height={8 / z} fill="#fff" stroke="#2563EB" strokeWidth={1.25 / z} style={{ cursor: CURSORS[`${hx},${hy}`] }} />
                ))}
              </>}
            </g>
          )}
          {selected.length === 1 && tool === 'select' && !editingPathId && !editingTextId && !selected[0].node.locked && <GradientHandles n={selected[0].node} ax={selected[0].artboard.x} ay={selected[0].artboard.y} z={z} />}
          {editingPath && editingPath.node.type === 'path' && <PointEditor n={editingPath.node} a={editingPath.artboard} z={z} selected={pointSel} />}
          {pen && <PenPreview pen={pen} hover={hover} design={design.artboards} z={z} />}
          {pencil && (() => { const ab = design.artboards.find((x) => x.id === pencil.artboardId); return ab ? <polyline transform={`translate(${ab.x} ${ab.y})`} points={pencil.points.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="#2563EB" strokeWidth={2 / z} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" /> : null; })()}
          {marquee && <rect x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} fill="#2563EB22" stroke="#2563EB" strokeWidth={1 / z} pointerEvents="none" />}
        </g>
        <defs><pattern id="kw-ds-checker" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#fff" /><rect width="8" height="8" fill="#E5E7EB" /><rect x="8" y="8" width="8" height="8" fill="#E5E7EB" /></pattern></defs>
      </svg>
      {prefs.rulers && activeAb && <Rulers view={view} size={size} artboard={activeAb} pointer={hover}
        onStartGuide={(axis, e) => { e.preventDefault(); startGuideDrag(activeAb, axis, null, e.clientX, e.clientY); }} />}
      {guideDrag && <div className="kw-ks-guide-tip" role="status">{guideDrag.remove ? (guideDrag.index === null ? 'Drag onto the artboard' : 'Release to remove') : `${guideDrag.axis === 'x' ? 'X' : 'Y'} ${(guideDrag.at / UNIT_PT[activeAb.unit]).toFixed(activeAb.unit === 'in' ? 3 : 1)} ${activeAb.unit}`}</div>}
      {iso && setIsolate && <div className="kw-ks-isobar" role="status">Inside {findNode(design, iso.id)?.node.name ?? 'group'} <button type="button" onClick={() => { setIsolate(null); api.select([iso.id]); }}>Exit</button></div>}
      {prefs.minimap && <Minimap artboards={design.artboards} view={view} size={size} setView={setView} />}
      {editingPath && editingPath.node.type === 'path' && <PointToolbar n={editingPath.node} index={pointSel} onAction={pointAction} />}
      {editingText && editingText.node.type === 'text' && <TextEditor key={editingText.node.id} n={editingText.node} a={editingText.artboard} view={view} api={api} done={() => setEditingTextId(null)} />}
    </div>
  );
}

/** The design as it was when the current gesture began. */
function apiStart(api: EditorApi) { return api.gestureStart(); }

function PointEditor({ n, a, z, selected }: { n: PathNode; a: Artboard; z: number; selected: number | null }) {
  const c = centre(n);
  const abs = absolutePoints(n);
  return (
    <g transform={`translate(${a.x} ${a.y}) rotate(${n.rotation} ${c.x} ${c.y})`}>
      {abs.map((p, i) => (
        <g key={i}>
          {p.in && <><line x1={p.x} y1={p.y} x2={p.in.x} y2={p.in.y} stroke="#2563EB" strokeWidth={1 / z} /><circle data-point={`${i}:in`} cx={p.in.x} cy={p.in.y} r={4 / z} fill="#fff" stroke="#2563EB" strokeWidth={1 / z} /></>}
          {p.out && <><line x1={p.x} y1={p.y} x2={p.out.x} y2={p.out.y} stroke="#2563EB" strokeWidth={1 / z} /><circle data-point={`${i}:out`} cx={p.out.x} cy={p.out.y} r={4 / z} fill="#fff" stroke="#2563EB" strokeWidth={1 / z} /></>}
          <rect data-point={`${i}:anchor`} x={p.x - 4 / z} y={p.y - 4 / z} width={8 / z} height={8 / z} fill={selected === i ? '#2563EB' : '#fff'} stroke="#2563EB" strokeWidth={1.25 / z}><title>Drag to move · Alt-click: smooth or corner · Delete removes the selected point</title></rect>
        </g>
      ))}
    </g>
  );
}

function PenPreview({ pen, hover, design, z }: { pen: PenState; hover: { x: number; y: number } | null; design: Artboard[]; z: number }) {
  const a = design.find((x) => x.id === pen.artboardId);
  if (!a) return null;
  const pts = pen.points;
  let d = '';
  pts.forEach((p, i) => {
    if (!i) { d = `M${p.x} ${p.y}`; return; }
    const q = pts[i - 1];
    d += q.out || p.in ? `C${(q.out ?? q).x} ${(q.out ?? q).y} ${(p.in ?? p).x} ${(p.in ?? p).y} ${p.x} ${p.y}` : `L${p.x} ${p.y}`;
  });
  const last = pts[pts.length - 1];
  return (
    <g transform={`translate(${a.x} ${a.y})`} pointerEvents="none">
      <path d={d} fill="none" stroke="#2563EB" strokeWidth={1.5 / z} />
      {hover && last && <line x1={last.x} y1={last.y} x2={hover.x - a.x} y2={hover.y - a.y} stroke="#2563EB" strokeDasharray={`${4 / z}`} strokeWidth={1 / z} />}
      {pts.map((p, i) => <rect key={i} x={p.x - 3 / z} y={p.y - 3 / z} width={6 / z} height={6 / z} fill={i === 0 ? '#2563EB' : '#fff'} stroke="#2563EB" strokeWidth={1 / z} />)}
    </g>
  );
}

function TextEditor({ n, a, view, api, done }: { n: TextNode; a: Artboard; view: View; api: EditorApi; done: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(n.text);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  const finish = () => {
    if (!value.trim()) api.commit((d) => removeNodes(d, [n.id]));
    else api.commit((d) => updateNode(d, n.id, (m) => fitText({ ...(m as TextNode), text: value, name: value.split('\n')[0].slice(0, 30) }, api.measure)));
    done();
  };
  const lines = Math.max(1, layoutText({ ...n, text: value || ' ' }, api.measure).lines.length);
  return (
    <textarea ref={ref} className="kw-ds-text-editor" aria-label="Edit text" value={value} spellCheck
      onChange={(e) => setValue(e.target.value)} onBlur={finish}
      onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); finish(); } e.stopPropagation(); }}
      style={{
        left: (a.x + n.x) * view.zoom + view.x, top: (a.y + n.y) * view.zoom + view.y, width: n.w * view.zoom, height: lines * n.fontSize * n.lineHeight * view.zoom + 4,
        font: cssFont({ ...n, fontSize: n.fontSize * view.zoom }), lineHeight: n.lineHeight, letterSpacing: `${n.letterSpacing * view.zoom}px`, color: n.colour,
        textAlign: n.align === 'justify' ? 'justify' : n.align, textTransform: n.transform, transform: n.rotation ? `rotate(${n.rotation}deg)` : undefined,
      }} />
  );
}

function GradientHandles({ n, ax, ay, z }: { n: DesignNode; ax: number; ay: number; z: number }) {
  const paint = n.type !== 'group' && n.type !== 'image' ? n.fillPaint : undefined;
  if (!paint || paint.kind === 'field') return null;
  const hs = gradientHandles(paint);
  const pt = (h: { u: number; v: number }) => ({ x: n.x + h.u * n.w, y: n.y + h.v * n.h });
  const [a, b] = hs.map(pt);
  const c = centre(n);
  const label: Record<GradPart, string> = { a: 'Gradient start', b: 'Gradient end', c: 'Gradient centre', r: paint.kind === 'conic' ? 'Gradient angle' : 'Gradient size' };
  return (
    <g transform={`translate(${ax} ${ay}) rotate(${n.rotation} ${c.x} ${c.y})`} className="kw-ks-gradh">
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeWidth={3 / z} pointerEvents="none" />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#111827" strokeWidth={1 / z} strokeDasharray={`${4 / z} ${3 / z}`} pointerEvents="none" />
      {hs.map((h, i) => { const q = pt(h); const col = paint.stops[i === 0 ? 0 : paint.stops.length - 1]?.colour ?? '#fff'; return (
        <circle key={h.part} data-grad={h.part} cx={q.x} cy={q.y} r={6 / z} fill={h.part === 'c' ? '#fff' : col} stroke="#111827" strokeWidth={1.5 / z} style={{ cursor: 'move' }}><title>{label[h.part]} (Shift: 15° steps)</title></circle>
      ); })}
    </g>
  );
}
