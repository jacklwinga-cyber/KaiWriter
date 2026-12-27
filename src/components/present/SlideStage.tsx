/**
 * Draws one slide for the slideshow and the animation preview: the transition into it from the
 * previous slide, and its object animations step by step. A slide without animations is one
 * picture; with animations, each animated object is drawn on its own transparent layer, stacked
 * in the slide's drawing order, so it can fade, move or spin on its own.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Artboard } from '../../lib/design/model';
import { slidePicture } from '../../lib/present/slidePictures';
import { animationLayers, buildSteps, framesFor, offsetTransform, stateAfter, TRANSITION_MS, type Animation, type Layer, type TransitionKind } from '../../lib/present/animation';

/** A picture that is drawn in the background; null until it is ready. The key says which picture it is. */
function useUrl(key: string, fn: () => Promise<string>): string | null | 'failed' {
  const [got, setGot] = useState<{ key: string; url: string | 'failed' } | null>(null);
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  useEffect(() => {
    let live = true;
    fnRef.current().then((url) => { if (live) setGot({ key, url }); }, () => { if (live) setGot({ key, url: 'failed' }); });
    return () => { live = false; };
  }, [key]);
  return got?.key === key ? got.url : null;
}

/** Each slide object gets a number, so a picture key changes whenever the slide is edited. */
const slideKeys = new WeakMap<Artboard, number>();
let nextKey = 0;
const keyOf = (a: Artboard) => { let k = slideKeys.get(a); if (k === undefined) { k = ++nextKey; slideKeys.set(a, k); } return k; };

function LayerImage({ slide, layer, bottom, width, style, imgRef }: { slide: Artboard; layer: Layer; bottom: boolean; width: number; style?: React.CSSProperties; imgRef?: (el: HTMLImageElement | null) => void }) {
  const url = useUrl(`${keyOf(slide)}:${layer.key}:${bottom}:${width}`, () => slidePicture(slide, width, layer, bottom));
  if (!url || url === 'failed') return null;
  return <img ref={imgRef} className="kw-kp-layer" src={url} alt="" draggable={false} style={style} />;
}

/** The slide, its animations played up to `step` (0: what plays as it appears). `instant` shows that state without playing. */
function SlideBody({ slide, anims, step, instant, width, label, reduced, onStepDone }: {
  slide: Artboard; anims: Animation[]; step: number; instant: boolean; width: number; label: string; reduced: boolean; onStepDone?: () => void;
}) {
  const layers = useMemo(() => animationLayers(slide, anims), [slide, anims]);
  const steps = useMemo(() => buildSteps(anims), [anims]);
  const els = useRef(new Map<string, HTMLImageElement>());
  const running = useRef<globalThis.Animation[]>([]);
  // The state before this step plays (or after it, when shown without playing).
  const base = useMemo(() => stateAfter(anims, instant ? step + 1 : step), [anims, step, instant]);
  const flat = useUrl(`${keyOf(slide)}:${width}`, () => slidePicture(slide, width));
  const doneRef = useRef(onStepDone);
  useEffect(() => { doneRef.current = onStepDone; });

  useEffect(() => {
    for (const a of running.current) a.cancel();
    running.current = [];
    const items = instant ? [] : steps[step] ?? [];
    if (!items.length) { doneRef.current?.(); return; }
    let left = items.length;
    const byNode = new Map(slide.children.map((n) => [n.id, n]));
    const before = stateAfter(anims, step);
    // Objects that animate more than once in a step use the state their earlier animation left.
    const seen = new Map<string, { visible: boolean; dx: number; dy: number }>();
    for (const it of [...items].sort((x, y) => x.at - y.at)) {
      const el = els.current.get(it.anim.nodeId), node = byNode.get(it.anim.nodeId);
      if (!el || !node) { left--; continue; }
      const from = seen.get(node.id) ?? before.get(node.id);
      const f = framesFor(it, node, slide, from, reduced);
      const anim = el.animate(f.keyframes, f.options);
      running.current.push(anim);
      if (it.anim.effect === 'move') seen.set(node.id, { visible: from?.visible ?? true, dx: (from?.dx ?? 0) + (it.anim.dx ?? 0), dy: (from?.dy ?? 0) + (it.anim.dy ?? 0) });
      anim.finished.then(() => { if (--left === 0) doneRef.current?.(); }, () => {});
    }
    if (left === 0) doneRef.current?.();
  }, [step, instant, steps, slide, anims, reduced]);
  useEffect(() => () => { for (const a of running.current) a.cancel(); }, []);

  if (!anims.length) {
    if (flat === 'failed') return <div className="kw-kp-show-blank" role="alert">This slide could not be drawn.</div>;
    return flat ? <img className="kw-kp-layer" src={flat} alt={label} aria-hidden={label ? undefined : true} draggable={false} /> : <div className="kw-kp-layer kw-kp-show-wait" style={{ background: slide.background ?? '#fff' }} role="status" aria-label="Drawing the slide" />;
  }
  return (
    <div className="kw-kp-layers" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <div className="kw-kp-layer" style={{ background: slide.background ?? '#fff' }} />
      {layers.map((l, i) => {
        const s = l.animated ? base.get(l.animated) : undefined;
        return <LayerImage key={l.key} slide={slide} layer={l} bottom={i === 0 && !l.animated} width={width}
          imgRef={l.animated ? (el) => { if (el) els.current.set(l.animated!, el); else els.current.delete(l.animated!); } : undefined}
          style={l.animated ? { opacity: s?.visible === false ? 0 : 1, transform: offsetTransform(s, slide) } : undefined} />;
      })}
    </div>
  );
}

/**
 * A slide on the stage, with the transition from `from` (the slide shown before it) when it changes.
 */
export function SlideStage({ slide, anims, step, instant, width, label, transition, from, reduced, onStepDone, className }: {
  slide: Artboard; anims: Animation[]; step: number; instant: boolean; width: number; label: string;
  transition: TransitionKind; from: Artboard | null; reduced: boolean; onStepDone?: () => void; className?: string;
}) {
  const [leaving, setLeaving] = useState<Artboard | null>(null);
  const last = useRef<Artboard | null>(null);
  useEffect(() => {
    const prev = last.current;
    last.current = slide;
    if (!prev || prev === slide || prev.id === slide.id || transition === 'none' || reduced || from === null) { setLeaving(null); return; }
    setLeaving(prev);
    const t = window.setTimeout(() => setLeaving(null), TRANSITION_MS + 50);
    return () => window.clearTimeout(t);
  }, [slide, transition, reduced, from]);
  const kind = leaving ? transition : 'none';
  return (
    <div className={`kw-kp-slidestage ${className ?? ''}`} role="img" aria-label={label} style={{ aspectRatio: `${slide.w} / ${slide.h}`, ['--kp-ar' as string]: String(slide.w / slide.h) }} data-transition={kind}>
      {leaving && <div className="kw-kp-slidestage-out" aria-hidden><SlideBody slide={leaving} anims={[]} step={0} instant width={width} label="" reduced={reduced} /></div>}
      <div key={slide.id} className={`kw-kp-slidestage-in${leaving ? ' is-entering' : ''}`}>
        <SlideBody slide={slide} anims={anims} step={step} instant={instant} width={width} label="" reduced={reduced} onStepDone={onStepDone} />
      </div>
    </div>
  );
}
