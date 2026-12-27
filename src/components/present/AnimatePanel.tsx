/** The Animate tab: object animations on the current slide, their order and timing, and a preview. */
import { useEffect, useMemo, useState } from 'react';
import { newId } from '../../lib/brand/brandProfile';
import { PT_PER_PX, type Artboard } from '../../lib/design/model';
import { buildSteps, EFFECT_IDS, EFFECTS, liveAnimations, MAX_ANIMATIONS, stepLength, type AnimDirection, type AnimEffect, type AnimStart, type Animation } from '../../lib/present/animation';
import { metaOf, updateSlideMeta, type Presentation } from '../../lib/present/model';
import { SlideStage } from './SlideStage';

const KIND_LABEL = { entrance: 'Entrance', emphasis: 'Emphasis', motion: 'Motion', exit: 'Exit' } as const;
const START_LABEL: Record<AnimStart, string> = { click: 'On click', with: 'With previous', after: 'After previous' };

/** Plays the slide's animations in a window, one click after another, as the slideshow would. */
function Preview({ slide, anims, onClose }: { slide: Artboard; anims: Animation[]; onClose: () => void }) {
  const steps = useMemo(() => buildSteps(anims), [anims]);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (!done || step >= steps.length - 1) return;
    const t = window.setTimeout(() => { setDone(false); setStep((s) => s + 1); }, 700);
    return () => window.clearTimeout(t);
  }, [done, step, steps.length]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const finished = done && step >= steps.length - 1;
  return (
    <div className="kw-kp-modal" role="dialog" aria-modal="true" aria-label="Animation preview" onClick={onClose}>
      <div className="kw-kp-dialog kw-kp-anim-preview" onClick={(e) => e.stopPropagation()}>
        <h3>Preview: {slide.name}</h3>
        <SlideStage slide={slide} anims={anims} step={step} instant={false} width={Math.round(720 * devicePixelRatio)} label={slide.name} reduced={reduced}
          transition="none" from={null} onStepDone={() => setDone(true)} className="kw-kp-anim-stage" />
        <p className="kw-ds-hint" role="status">{finished ? 'Finished.' : step === 0 ? 'Playing what happens as the slide appears…' : `Click ${step} of ${steps.length - 1}…`}{reduced ? ' Reduced motion is on, so movement is shown as a short fade.' : ''}</p>
        <div className="kw-kp-row">
          <button type="button" className="kw-ds-primary" onClick={() => { setDone(false); setStep(-1); window.setTimeout(() => setStep(0), 30); }}>Play again</button>
          <button type="button" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

export function AnimatePanel({ p, slide, selection, change, select, status }: {
  p: Presentation; slide: Artboard; selection: string[];
  change: (fn: (p: Presentation) => Presentation) => void; select: (ids: string[]) => void; status: (s: string) => void;
}) {
  const [effect, setEffect] = useState<AnimEffect>('fade');
  const [preview, setPreview] = useState(false);
  const anims = liveAnimations(metaOf(p, slide.id).animations, slide);
  const names = new Map(slide.children.map((n) => [n.id, n.name]));
  const top = new Set(slide.children.map((n) => n.id));
  const chosen = selection.filter((id) => top.has(id) && !/-kpm-/.test(id));
  const steps = buildSteps(anims);
  const clickOf = new Map<string, number>();
  steps.forEach((s, i) => s.forEach((it) => clickOf.set(it.anim.id, i)));

  const set = (next: Animation[]) => change((pp) => updateSlideMeta(pp, [slide.id], { animations: next.length ? next : undefined }));
  const patch = (id: string, v: Partial<Animation>) => set(anims.map((a) => (a.id === id ? { ...a, ...v } : a)));
  const add = () => {
    if (!chosen.length) { status('Select an object on the slide first.'); return; }
    if (anims.length + chosen.length > MAX_ANIMATIONS) { status(`A slide can have up to ${MAX_ANIMATIONS} animations.`); return; }
    const e = EFFECTS[effect];
    const made = chosen.map((nodeId, i): Animation => ({
      id: newId(), nodeId, effect, start: i === 0 ? 'click' : 'with', duration: e.seconds, delay: 0,
      ...(e.direction ? { direction: 'left' as AnimDirection } : {}), ...(effect === 'move' ? { dx: 100 * PT_PER_PX, dy: 0 } : {}),
    }));
    set([...anims, ...made]);
    status(`Added ${e.label.toLowerCase()} to ${chosen.length === 1 ? `“${names.get(chosen[0])}”` : `${chosen.length} objects`}.`);
  };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= anims.length) return; const a = anims.slice(); [a[i], a[j]] = [a[j], a[i]]; set(a); };
  const total = steps.reduce((t, s) => t + stepLength(s), 0);

  return (
    <div className="kw-kp-animate">
      <h3>Animations on this slide</h3>
      <div className="kw-kp-row">
        <select aria-label="Animation to add" value={effect} onChange={(e) => setEffect(e.target.value as AnimEffect)}>
          {(['entrance', 'emphasis', 'motion', 'exit'] as const).map((k) => (
            <optgroup key={k} label={KIND_LABEL[k]}>{EFFECT_IDS.filter((id) => EFFECTS[id].kind === k).map((id) => <option key={id} value={id}>{EFFECTS[id].label}</option>)}</optgroup>
          ))}
        </select>
        <button type="button" className="kw-ds-primary" onClick={add} disabled={!chosen.length}>Add to selected</button>
      </div>
      <p className="kw-ds-hint">{chosen.length ? `${chosen.length} object${chosen.length === 1 ? '' : 's'} selected.` : 'Select one or more objects on the slide to animate them.'}</p>
      {anims.length === 0 ? <p className="kw-ds-hint">No animations yet. Objects appear with the slide.</p> : (
        <>
          <ol className="kw-kp-anims">
            {anims.map((a, i) => {
              const e = EFFECTS[a.effect];
              return (
                <li key={a.id} className={`kw-kp-anim kw-kp-anim-${e.kind}`}>
                  <div className="kw-kp-anim-head">
                    <span className="kw-kp-anim-click" title={clickOf.get(a.id) ? `Click ${clickOf.get(a.id)}` : 'As the slide appears'}>{clickOf.get(a.id) || '▶'}</span>
                    <button type="button" className="kw-kp-anim-name" onClick={() => select([a.nodeId])} title="Select this object">{names.get(a.nodeId) ?? 'Object'}</button>
                    <button type="button" aria-label={`Move animation ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                    <button type="button" aria-label={`Move animation ${i + 1} later`} disabled={i === anims.length - 1} onClick={() => move(i, 1)}>↓</button>
                    <button type="button" aria-label={`Remove animation ${i + 1}`} onClick={() => set(anims.filter((x) => x.id !== a.id))}>×</button>
                  </div>
                  <div className="kw-kp-anim-grid">
                    <label>Effect<select value={a.effect} onChange={(ev) => { const eff = ev.target.value as AnimEffect; patch(a.id, { effect: eff, duration: EFFECTS[eff].seconds, ...(EFFECTS[eff].direction && !a.direction ? { direction: 'left' as AnimDirection } : {}), ...(eff === 'move' && a.dx === undefined ? { dx: 100 * PT_PER_PX, dy: 0 } : {}) }); }}>
                      {EFFECT_IDS.map((id) => <option key={id} value={id}>{EFFECTS[id].label}</option>)}
                    </select></label>
                    <label>Start<select value={a.start} onChange={(ev) => patch(a.id, { start: ev.target.value as AnimStart })}>
                      {(Object.keys(START_LABEL) as AnimStart[]).map((s) => <option key={s} value={s}>{START_LABEL[s]}</option>)}
                    </select></label>
                    <label>Seconds<input type="number" min={0.1} max={20} step={0.1} value={a.duration} disabled={a.effect === 'appear' || a.effect === 'disappear'} onChange={(ev) => patch(a.id, { duration: Math.min(20, Math.max(0.1, Number(ev.target.value) || 0.1)) })} /></label>
                    <label>Delay<input type="number" min={0} max={60} step={0.1} value={a.delay} onChange={(ev) => patch(a.id, { delay: Math.min(60, Math.max(0, Number(ev.target.value) || 0)) })} /></label>
                    {e.direction && <label>From<select value={a.direction ?? 'left'} onChange={(ev) => patch(a.id, { direction: ev.target.value as AnimDirection })}>
                      <option value="left">Left</option><option value="right">Right</option><option value="up">Top</option><option value="down">Bottom</option>
                    </select></label>}
                    {a.effect === 'move' && <>
                      <label>Across (px)<input type="number" step={10} value={Math.round((a.dx ?? 0) / PT_PER_PX)} onChange={(ev) => patch(a.id, { dx: (Number(ev.target.value) || 0) * PT_PER_PX })} /></label>
                      <label>Down (px)<input type="number" step={10} value={Math.round((a.dy ?? 0) / PT_PER_PX)} onChange={(ev) => patch(a.id, { dy: (Number(ev.target.value) || 0) * PT_PER_PX })} /></label>
                    </>}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="kw-ds-hint">{steps.length - 1} click{steps.length - 1 === 1 ? '' : 's'}, about {(total / 1000).toFixed(1)} s of animation. With reduced motion turned on, movement plays as a short fade.</p>
          <div className="kw-kp-row">
            <button type="button" className="kw-ds-primary" onClick={() => setPreview(true)}>Preview</button>
            <button type="button" onClick={() => { set([]); status('Removed all animations from this slide. Undo (Ctrl+Z) brings them back.'); }}>Remove all</button>
          </div>
          <p className="kw-ds-hint">Animations play in KaiPresent’s slideshow and preview. PowerPoint (.pptx) files don’t include them yet; the export lists each slide that loses them.</p>
        </>
      )}
      {preview && <Preview slide={slide} anims={anims} onClose={() => setPreview(false)} />}
    </div>
  );
}
