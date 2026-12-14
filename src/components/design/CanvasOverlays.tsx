/** Rulers, the minimap and the path-point toolbar drawn over KaiStudio's canvas. */
import { useRef, type PointerEvent as RPointerEvent } from 'react';
import { nodeBounds, UNIT_PT, type Artboard, type PathNode } from '../../lib/design/model';
import type { View } from './editorTypes';
import { RULER, rulerStep } from './studioPrefs';

const fmt = (v: number) => (Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v)) : String(Number(v.toFixed(2))));

export function Rulers({ view, size, artboard, onStartGuide, pointer }: {
  view: View; size: { w: number; h: number }; artboard: Artboard;
  onStartGuide: (axis: 'x' | 'y', e: RPointerEvent<HTMLDivElement>) => void;
  /** The pointer on the canvas in world coordinates, for the position marks. */
  pointer: { x: number; y: number } | null;
}) {
  const ppu = UNIT_PT[artboard.unit];
  const step = rulerStep(ppu, view.zoom);
  const ticks = (axis: 'x' | 'y') => {
    const len = axis === 'x' ? size.w : size.h;
    const origin = axis === 'x' ? view.x + artboard.x * view.zoom : view.y + artboard.y * view.zoom;
    const px = step * ppu * view.zoom;
    const first = Math.floor(-origin / px) - 1, last = Math.ceil((len - origin) / px) + 1;
    const out: Array<{ at: number; label?: string; major: boolean }> = [];
    if (last - first > 400) return out;
    for (let i = first; i <= last; i++) {
      const at = origin + i * px;
      out.push({ at, label: fmt(i * step), major: true });
      for (let j = 1; j < 5; j++) out.push({ at: at + (j * px) / 5, major: false });
    }
    return out;
  };
  const mark = (axis: 'x' | 'y') => (pointer ? (axis === 'x' ? view.x + pointer.x * view.zoom : view.y + pointer.y * view.zoom) : null);
  const mx = mark('x'), my = mark('y');
  return <>
    <div className="kw-ks-ruler kw-ks-ruler-x" style={{ height: RULER }} onPointerDown={(e) => onStartGuide('y', e)} title={`Drag down to add a horizontal guide · ${artboard.unit}`} aria-hidden="true">
      <svg width={size.w} height={RULER}>
        {ticks('x').map((t, i) => <g key={i}><line x1={t.at} x2={t.at} y1={t.major ? 4 : 13} y2={RULER} />{t.label && <text x={t.at + 3} y={10}>{t.label}</text>}</g>)}
        {mx !== null && <line className="kw-ks-ruler-mark" x1={mx} x2={mx} y1={0} y2={RULER} />}
      </svg>
    </div>
    <div className="kw-ks-ruler kw-ks-ruler-y" style={{ width: RULER }} onPointerDown={(e) => onStartGuide('x', e)} title={`Drag right to add a vertical guide · ${artboard.unit}`} aria-hidden="true">
      <svg width={RULER} height={size.h}>
        {ticks('y').map((t, i) => <g key={i}><line y1={t.at} y2={t.at} x1={t.major ? 4 : 13} x2={RULER} />{t.label && <text transform={`translate(10 ${t.at + 3}) rotate(-90)`}>{t.label}</text>}</g>)}
        {my !== null && <line className="kw-ks-ruler-mark" y1={my} y2={my} x1={0} x2={RULER} />}
      </svg>
    </div>
    <div className="kw-ks-ruler-corner" style={{ width: RULER, height: RULER }} title={`Rulers in ${artboard.unit}, measured from ${artboard.name}`}>{artboard.unit}</div>
  </>;
}

const MINI_W = 168, MINI_H = 112, MAX_MINI_NODES = 1500;

/** An overview of every artboard with the visible area; click or drag to move there. */
export function Minimap({ artboards, view, size, setView }: {
  artboards: Artboard[]; view: View; size: { w: number; h: number };
  setView: (v: View | ((v: View) => View)) => void;
}) {
  const dragging = useRef(false);
  const vp = { x: -view.x / view.zoom, y: -view.y / view.zoom, w: size.w / view.zoom, h: size.h / view.zoom };
  const xs = [...artboards.flatMap((a) => [a.x, a.x + a.w]), vp.x, vp.x + vp.w];
  const ys = [...artboards.flatMap((a) => [a.y, a.y + a.h]), vp.y, vp.y + vp.h];
  const minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...xs), maxY = Math.max(...ys);
  const k = Math.min((MINI_W - 8) / Math.max(1, maxX - minX), (MINI_H - 8) / Math.max(1, maxY - minY));
  const ox = (MINI_W - (maxX - minX) * k) / 2 - minX * k, oy = (MINI_H - (maxY - minY) * k) / 2 - minY * k;
  const go = (e: RPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const wx = (e.clientX - r.left - ox) / k, wy = (e.clientY - r.top - oy) / k;
    setView((v) => ({ ...v, x: size.w / 2 - wx * v.zoom, y: size.h / 2 - wy * v.zoom }));
  };
  let budget = MAX_MINI_NODES;
  return (
    <div className="kw-ks-minimap" aria-label="Minimap">
      <svg width={MINI_W} height={MINI_H} role="img" aria-label="Overview of the artboards. Click to move the view there."
        onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); go(e); e.stopPropagation(); }}
        onPointerMove={(e) => { if (dragging.current) go(e); }} onPointerUp={() => { dragging.current = false; }}>
        <g transform={`translate(${ox} ${oy}) scale(${k})`}>
          {artboards.map((a) => (
            <g key={a.id} transform={`translate(${a.x} ${a.y})`}>
              <rect width={a.w} height={a.h} fill={a.background ?? '#fff'} stroke="#94a3b8" strokeWidth={1 / k} />
              {a.children.map((n) => {
                if (budget-- <= 0 || n.hidden) return null;
                const b = nodeBounds(n);
                const fill = 'fill' in n && typeof n.fill === 'string' ? n.fill : n.type === 'text' ? n.colour : '#94a3b8';
                return <rect key={n.id} x={b.x} y={b.y} width={Math.max(b.w, 1 / k)} height={Math.max(b.h, 1 / k)} fill={fill} opacity={0.75} />;
              })}
            </g>
          ))}
          <rect className="kw-ks-minimap-view" x={vp.x} y={vp.y} width={vp.w} height={vp.h} strokeWidth={1.5 / k} />
        </g>
      </svg>
    </div>
  );
}

export function PointToolbar({ n, index, onAction }: {
  n: PathNode; index: number | null;
  onAction: (a: 'smooth' | 'corner' | 'add' | 'delete' | 'split' | 'close' | 'done') => void;
}) {
  const has = index !== null && index < n.points.length;
  const p = has ? n.points[index!] : null;
  const canAdd = has && (n.closed || index! < n.points.length - 1);
  return (
    <div className="kw-ks-pointbar" role="toolbar" aria-label="Path points">
      <span>{has ? `Point ${index! + 1} of ${n.points.length}` : 'Click a point to edit it'}</span>
      <button type="button" disabled={!has || Boolean(p?.in || p?.out)} onClick={() => onAction('smooth')} title="Give the point curve handles">Smooth</button>
      <button type="button" disabled={!has || !(p?.in || p?.out)} onClick={() => onAction('corner')} title="Remove the point's handles">Corner</button>
      <button type="button" disabled={!canAdd} onClick={() => onAction('add')} title="Add a point halfway to the next one">Add point</button>
      <button type="button" disabled={!has || n.points.length <= 2} onClick={() => onAction('delete')}>Delete point</button>
      <button type="button" disabled={!has || (!n.closed && (index === 0 || index === n.points.length - 1))} onClick={() => onAction('split')} title={n.closed ? 'Open the outline at this point' : 'Cut the path in two here'}>{n.closed ? 'Open here' : 'Cut here'}</button>
      <button type="button" disabled={n.points.length < 3} onClick={() => onAction('close')}>{n.closed ? 'Open path' : 'Close path'}</button>
      <button type="button" className="kw-ds-primary" onClick={() => onAction('done')}>Done</button>
    </div>
  );
}
