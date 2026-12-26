/**
 * A slide's small preview. It is drawn only when it scrolls into view and only after the slide
 * stops changing for a moment, and each picture is cached per slide state, so a long
 * presentation never draws every slide at once.
 */
import { useEffect, useRef, useState } from 'react';
import type { Artboard } from '../../lib/design/model';
import { artboardCanvas } from '../../lib/design/designExport';

const cache = new WeakMap<Artboard, string>();
const WIDTH = 176;
let queue: Promise<unknown> = Promise.resolve();
/** One preview at a time, so opening a long presentation doesn't block typing. */
const drawLater = (a: Artboard) => {
  const job = queue.then(async () => {
    const hit = cache.get(a);
    if (hit) return hit;
    const k = (WIDTH * 2) / a.w;
    const c = await artboardCanvas(a, { w: Math.max(1, Math.round(a.w * k)), h: Math.max(1, Math.round(a.h * k)) });
    let url = c.toDataURL('image/webp', 0.75);
    if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/png');
    cache.set(a, url);
    return url;
  });
  queue = job.catch(() => null);
  return job;
};

export function SlideThumb({ slide, label }: { slide: Artboard; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [drawn, setDrawn] = useState<{ slide: Artboard; url: string } | null>(null);
  // The cached picture for this exact slide state, else the last one drawn (until the new one is ready).
  const url = cache.get(slide) ?? drawn?.url ?? null;
  useEffect(() => {
    const el = box.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') { const t = window.setTimeout(() => setSeen(true), 0); return () => window.clearTimeout(t); }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  useEffect(() => {
    if (!seen) return;
    if (cache.get(slide)) return;
    let live = true;
    const t = window.setTimeout(() => { void drawLater(slide).then((u) => { if (live) setDrawn({ slide, url: u }); }).catch(() => { /* keep the last picture */ }); }, 350);
    return () => { live = false; window.clearTimeout(t); };
  }, [slide, seen]);
  return (
    <div ref={box} className="kw-kp-thumb" style={{ aspectRatio: `${slide.w} / ${slide.h}`, background: slide.background ?? '#fff' }}>
      {url && <img src={url} alt={label} draggable={false} />}
    </div>
  );
}
