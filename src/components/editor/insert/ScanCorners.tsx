import { useEffect, useRef, useState } from 'react';
import { isConvex, type Point, type Quad } from '../../../lib/pageCorners';

const NAMES = ['Top-left', 'Top-right', 'Bottom-right', 'Bottom-left'];
const SIDES = ['Top', 'Right', 'Bottom', 'Left'];

/**
 * The photo with the page's outline on it: four corner handles and four side
 * handles to drag onto the edges of the page, like a phone scanner app. A
 * magnifier shows what is under your finger while you drag. Arrow keys move a
 * focused handle (Shift for bigger steps).
 */
export function ScanCorners({ src, width, height, quad, onChange }: {
  src: string;
  width: number;
  height: number;
  quad: Quad;
  onChange: (q: Quad) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [drag, setDrag] = useState<{ kind: 'corner' | 'side'; index: number; start: Point; from: Quad } | null>(null);
  const [finger, setFinger] = useState<Point | null>(null);

  // How many screen pixels one photo pixel takes, so handles stay finger-sized.
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => { const r = el.getBoundingClientRect(); if (r.width && r.height) setView({ w: r.width, h: r.height }); };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  const toPhoto = (clientX: number, clientY: number): Point | null => {
    const el = svg.current, m = el?.getScreenCTM();
    if (!el || !m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: Math.min(1, Math.max(0, p.x / width)), y: Math.min(1, Math.max(0, p.y / height)) };
  };

  const apply = (next: Quad) => { if (isConvex(next)) onChange(next); };

  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const p = toPhoto(e.clientX, e.clientY);
    if (!p) return;
    const next = drag.from.map((c) => ({ ...c })) as Quad;
    if (drag.kind === 'corner') next[drag.index] = p;
    else {
      const dx = p.x - drag.start.x, dy = p.y - drag.start.y;
      for (const k of [drag.index, (drag.index + 1) % 4]) {
        next[k] = { x: Math.min(1, Math.max(0, drag.from[k].x + dx)), y: Math.min(1, Math.max(0, drag.from[k].y + dy)) };
      }
    }
    apply(next);
    setFinger(drag.kind === 'corner' ? p : null);
  };

  const begin = (kind: 'corner' | 'side', index: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = toPhoto(e.clientX, e.clientY);
    if (!p) return;
    setDrag({ kind, index, start: p, from: quad });
    if (kind === 'corner') setFinger(quad[index]);
  };
  const end = () => { setDrag(null); setFinger(null); };

  const nudge = (kind: 'corner' | 'side', index: number) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.02 : 0.005;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const next = quad.map((c) => ({ ...c })) as Quad;
    for (const k of kind === 'corner' ? [index] : [index, (index + 1) % 4]) {
      next[k] = { x: Math.min(1, Math.max(0, next[k].x + d[0])), y: Math.min(1, Math.max(0, next[k].y + d[1])) };
    }
    apply(next);
  };

  const scale = view.w ? Math.min(view.w / width, view.h / height) : 1;
  const P = quad.map((p) => ({ x: p.x * width, y: p.y * height }));
  const points = P.map((p) => `${p.x},${p.y}`).join(' ');
  const r = 11 / scale, hit = 26 / scale, line = 2.5 / scale;
  // Magnifier: 2.5× the photo under the finger, shown above it.
  const zoom = 2.5, lens = 110;
  const offX = (view.w - width * scale) / 2, offY = (view.h - height * scale) / 2;

  return (
    <div ref={box} style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none', userSelect: 'none' }}>
      <svg ref={svg} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="group"
        aria-label="Photo with the page outline. Drag the corners onto the corners of the page."
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <image href={src} x={0} y={0} width={width} height={height} />
        <path d={`M0 0H${width}V${height}H0Z M${points.replace(/ /g, ' L')}Z`} fill="rgba(0,0,0,0.45)" fillRule="evenodd" pointerEvents="none" />
        <polygon points={points} fill="rgba(59,130,246,0.08)" stroke="#3b82f6" strokeWidth={line} pointerEvents="none" />
        {P.map((a, i) => {
          const b = P[(i + 1) % 4], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
          return (
            <g key={`s${i}`} transform={`translate(${mx} ${my}) rotate(${angle})`} style={{ cursor: 'move' }}
              tabIndex={0} role="button" aria-label={`${SIDES[i]} edge. Drag, or use the arrow keys, to move it.`}
              onPointerDown={begin('side', i)} onKeyDown={nudge('side', i)}>
              <rect x={-hit} y={-hit / 1.6} width={hit * 2} height={hit * 1.25} fill="transparent" />
              <rect x={-r * 1.6} y={-r / 2.4} width={r * 3.2} height={r / 1.2} rx={r / 2.4} fill="#fff" stroke="#3b82f6" strokeWidth={line * 0.8} />
            </g>
          );
        })}
        {P.map((p, i) => (
          <g key={`c${i}`} style={{ cursor: 'grab' }} tabIndex={0} role="button"
            aria-label={`${NAMES[i]} corner. Drag, or use the arrow keys, to move it.`}
            onPointerDown={begin('corner', i)} onKeyDown={nudge('corner', i)}>
            <circle cx={p.x} cy={p.y} r={hit} fill="transparent" />
            <circle cx={p.x} cy={p.y} r={r} fill="#fff" stroke="#3b82f6" strokeWidth={line} />
          </g>
        ))}
      </svg>
      {finger && (
        <div aria-hidden style={{
          position: 'absolute', width: lens, height: lens, borderRadius: '50%', border: '3px solid #fff', boxShadow: '0 2px 10px rgba(0,0,0,0.5)',
          left: Math.min(view.w - lens, Math.max(0, offX + finger.x * width * scale - lens / 2)),
          top: Math.max(0, offY + finger.y * height * scale - lens - 40),
          backgroundImage: `url(${src})`, backgroundRepeat: 'no-repeat',
          backgroundSize: `${width * scale * zoom}px ${height * scale * zoom}px`,
          backgroundPosition: `${lens / 2 - finger.x * width * scale * zoom}px ${lens / 2 - finger.y * height * scale * zoom}px`,
          pointerEvents: 'none',
        }}>
          <div style={{ position: 'absolute', left: '50%', top: '50%', width: 18, height: 18, marginLeft: -9, marginTop: -9, border: '2px solid #3b82f6', borderRadius: '50%' }} />
        </div>
      )}
    </div>
  );
}
