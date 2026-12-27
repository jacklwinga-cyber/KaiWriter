/**
 * The slideshow: full screen, keyboard and mouse navigation, hidden slides left out, automatic
 * advance, black and white screens, a slide picker and a presenter view with the next slide,
 * speaker notes and a timer. It draws from the same slides the editor edits and needs no
 * connection.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Artboard } from '../../lib/design/model';
import { metaOf, visibleSlides, type Presentation } from '../../lib/present/model';
import { buildSteps, liveAnimations } from '../../lib/present/animation';
import { SlideStage } from './SlideStage';
import { slidePicture } from '../../lib/present/slidePictures';

function SlideImage({ slide, width, label, className }: { slide: Artboard | undefined; width: number; label: string; className?: string }) {
  const [shown, setShown] = useState<{ slide: Artboard; w: number; url: string } | null>(null);
  const [failed, setFailed] = useState<Artboard | null>(null);
  useEffect(() => {
    if (!slide || width < 1) return;
    let live = true;
    slidePicture(slide, width).then((url) => { if (live) setShown({ slide, w: width, url }); }, () => { if (live) setFailed(slide); });
    return () => { live = false; };
  }, [slide, width]);
  if (!slide) return <div className={`kw-kp-show-blank ${className ?? ''}`}>End of slideshow</div>;
  const url = shown?.slide === slide ? shown.url : null;
  if (failed === slide) return <div className={`kw-kp-show-blank ${className ?? ''}`} role="alert">This slide could not be drawn.</div>;
  return url
    ? <img className={className} src={url} alt={label} draggable={false} style={{ aspectRatio: `${slide.w} / ${slide.h}` }} />
    : <div className={`kw-kp-show-wait ${className ?? ''}`} style={{ aspectRatio: `${slide.w} / ${slide.h}`, background: slide.background ?? '#fff' }} role="status" aria-label="Drawing the slide" />;
}

const time = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function Slideshow({ p, startId, presenter: startPresenter = false, rehearse = false, onExit }: {
  p: Presentation; startId?: string; presenter?: boolean;
  /** A practice run: the time on each slide is recorded and automatic advance is off. */
  rehearse?: boolean;
  onExit: (lastId: string | null, seconds?: Record<string, number>) => void;
}) {
  const slides = useMemo(() => visibleSlides(p), [p]);
  const first = Math.max(0, startId ? slides.findIndex((s) => s.id === startId) : 0);
  const [i, setI] = useState(first);
  const [screen, setScreen] = useState<'slide' | 'black' | 'white'>('slide');
  const [presenter, setPresenter] = useState(startPresenter);
  const [picker, setPicker] = useState(false);
  const [paused, setPaused] = useState(false);
  const [typed, setTyped] = useState('');
  const [chrome, setChrome] = useState(true);
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const root = useRef<HTMLDivElement>(null);
  const hideTimer = useRef(0);
  const reduced = useMemo(() => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const slide = slides[i] as Artboard | undefined;
  const ended = i >= slides.length;
  // Object animations: step 0 plays as the slide appears, each later step on a click.
  const anims = useMemo(() => (slide ? liveAnimations(metaOf(p, slide.id).animations, slide) : []), [p, slide]);
  const steps = useMemo(() => buildSteps(anims), [anims]);
  const [step, setStep] = useState(0);
  const [instant, setInstant] = useState(false);
  const [stepDone, setStepDone] = useState(false);
  const [shown, setShown] = useState(0); // how many slides have been shown, so the first one has no transition
  // Rehearsal: time spent on each slide, added up when the slide is left.
  const [enteredAt, setEnteredAt] = useState(() => Date.now());
  const spent = useRef<Record<string, number>>({});
  const leaveSlide = useCallback(() => {
    const id = slides[i]?.id;
    const t = Date.now();
    if (rehearse && id) spent.current[id] = (spent.current[id] ?? 0) + (t - enteredAt);
    setEnteredAt(t);
  }, [enteredAt, i, rehearse, slides]);

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    leaveSlide();
    onExit(slides[Math.min(i, slides.length - 1)]?.id ?? null, rehearse ? Object.fromEntries(Object.entries(spent.current).map(([id, ms]) => [id, Math.round(ms / 100) / 10])) : undefined);
  }, [i, onExit, slides, leaveSlide, rehearse]);
  /** Goes to a slide, at its start, or with all its animations played (going back). */
  const go = useCallback((n: number, atEnd = false) => {
    setScreen('slide'); setPicker(false);
    const to = Math.max(0, Math.min(slides.length, n));
    const target = slides[to];
    const last = target ? buildSteps(liveAnimations(metaOf(p, target.id).animations, target)).length - 1 : 0;
    setStep(atEnd ? last : 0); setInstant(atEnd); setStepDone(false); setShown((c) => c + 1);
    if (to !== i) leaveSlide();
    setI(to);
  }, [slides, p, i, leaveSlide]);
  const next = useCallback(() => {
    if (screen !== 'slide') { setScreen('slide'); return; }
    if (ended) { exit(); return; }
    if (step < steps.length - 1) { setStep(step + 1); setInstant(false); setStepDone(false); return; }
    go(i + 1);
  }, [ended, exit, go, i, screen, step, steps.length]);
  const prev = useCallback(() => {
    if (screen !== 'slide') { setScreen('slide'); return; }
    if (!ended && step > 0) { setStep(step - 1); setInstant(true); return; }
    if (i > 0) go(i - 1, true);
  }, [ended, go, i, screen, step]);

  const exitRef = useRef(exit);
  useEffect(() => { exitRef.current = exit; });
  useEffect(() => {
    const el = root.current;
    el?.focus();
    if (el?.requestFullscreen && !document.fullscreenElement) void el.requestFullscreen().catch(() => { /* a window still works */ });
    // In full screen the browser keeps Esc for itself and leaves full screen; that ends the slideshow, as Esc would.
    let wasFull = false;
    const onFs = () => { if (document.fullscreenElement) wasFull = true; else if (wasFull) exitRef.current(); };
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('resize', onResize);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { document.removeEventListener('fullscreenchange', onFs); window.removeEventListener('resize', onResize); window.clearInterval(tick); };
  }, []);

  // Automatic advance: the slide's own timing, paused while a black or white screen or the picker shows.
  const after = slide && !rehearse ? metaOf(p, slide.id).advanceAfter : 0;
  useEffect(() => {
    if (!after || paused || screen !== 'slide' || picker || ended || step < steps.length - 1 || !(stepDone || instant)) return;
    const t = window.setTimeout(() => go(i + 1), after * 1000);
    return () => window.clearTimeout(t);
  }, [after, paused, screen, picker, ended, go, i, step, steps.length, stepDone, instant]);

  // Draw the next slide ahead of time.
  const slideW = presenter ? Math.round(size.w * 0.62 * devicePixelRatio) : Math.round(Math.min(size.w, (size.h * (slide?.w ?? 16)) / (slide?.h ?? 9)) * devicePixelRatio);
  useEffect(() => { const n = slides[i + 1]; if (n) void slidePicture(n, slideW).catch(() => {}); }, [i, slides, slideW]);

  const onKey = (e: KeyboardEvent) => {
    const k = e.key;
    if (/^[0-9]$/.test(k)) { setTyped((t) => (t + k).slice(-4)); return; }
    if (k === 'Enter' && typed) { go(Number(typed) - 1); setTyped(''); e.preventDefault(); return; }
    setTyped('');
    if (k === 'Escape') { if (picker) setPicker(false); else exit(); e.preventDefault(); return; }
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N'].includes(k)) { next(); e.preventDefault(); return; }
    if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P'].includes(k)) { prev(); e.preventDefault(); return; }
    if (k === 'Home') { go(0); e.preventDefault(); return; }
    if (k === 'End') { go(slides.length - 1); e.preventDefault(); return; }
    if (k === 'b' || k === 'B' || k === '.') { setScreen((s) => (s === 'black' ? 'slide' : 'black')); return; }
    if (k === 'w' || k === 'W' || k === ',') { setScreen((s) => (s === 'white' ? 'slide' : 'white')); return; }
    if (k === 'g' || k === 'G') { setPicker((v) => !v); return; }
    if (k === 's' || k === 'S') { setPresenter((v) => !v); return; }
    if (k === 'a' || k === 'A') setPaused((v) => !v);
  };
  // Keys are read from the whole window, so they keep working after a button that had focus goes away.
  const keyRef = useRef(onKey);
  useEffect(() => { keyRef.current = onKey; });
  useEffect(() => { const f = (e: KeyboardEvent) => keyRef.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);
  const showChrome = () => { setChrome(true); window.clearTimeout(hideTimer.current); hideTimer.current = window.setTimeout(() => setChrome(false), 2500); };
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);

  if (!slides.length) {
    return (
      <div className="kw-kp-show" ref={root} tabIndex={-1} role="dialog" aria-label="Slideshow">
        <div className="kw-kp-show-blank" role="alert">Every slide is hidden, so there is nothing to show. <button type="button" onClick={exit}>Back to editing</button></div>
      </div>
    );
  }

  const label = slide ? `Slide ${i + 1} of ${slides.length}: ${slide.name}` : 'End of slideshow';
  const counter = ended ? `End · ${slides.length} slides` : `${i + 1} / ${slides.length}${steps.length > 1 ? ` · ${steps.length - 1 - step} click${steps.length - 1 - step === 1 ? '' : 's'} left` : ''}`;
  const controls = (
    <div className={`kw-kp-show-bar${chrome || presenter ? '' : ' is-hidden'}`} role="toolbar" aria-label="Slideshow controls" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={prev} aria-label="Previous" disabled={i === 0 && step === 0 && screen === 'slide'}>‹</button>
      <span aria-live="polite">{counter}</span>
      <button type="button" onClick={next} aria-label={ended ? 'End the slideshow' : 'Next'}>›</button>
      <button type="button" onClick={() => setPicker((v) => !v)} aria-expanded={picker} title="All slides (G)">Slides</button>
      <button type="button" onClick={() => setScreen((s) => (s === 'black' ? 'slide' : 'black'))} aria-pressed={screen === 'black'} title="Black screen (B)">Black</button>
      <button type="button" onClick={() => setScreen((s) => (s === 'white' ? 'slide' : 'white'))} aria-pressed={screen === 'white'} title="White screen (W)">White</button>
      {after > 0 && <button type="button" onClick={() => setPaused((v) => !v)} aria-pressed={paused} title="Pause automatic advance (A)">{paused ? 'Resume' : 'Pause'}</button>}
      <button type="button" onClick={() => setPresenter((v) => !v)} aria-pressed={presenter} title="Presenter view (S)">Presenter view</button>
      {rehearse && !ended && <span className="kw-kp-show-rehearse" aria-label="Rehearsing: time on this slide">Rehearsing · this slide {time(Math.max(0, now - enteredAt))}</span>}
      <span className="kw-kp-show-time" title="Time since the slideshow started">{time(now - started)}</span>
      <button type="button" onClick={exit} title="End the slideshow (Esc)">End</button>
    </div>
  );
  const stage = screen !== 'slide'
    ? <div className={`kw-kp-show-${screen}`} role="img" aria-label={screen === 'black' ? 'Black screen' : 'White screen'} />
    : slide
      ? <SlideStage slide={slide} anims={anims} step={step} instant={instant} width={slideW} label={label} reduced={reduced}
          transition={metaOf(p, slide.id).transition} from={shown > 0 ? slide : null} onStepDone={() => setStepDone(true)} className="kw-kp-show-slide" />
      : <SlideImage slide={undefined} width={slideW} label={label} className="kw-kp-show-slide" />;

  return (
    <div className={`kw-kp-show${presenter ? ' is-presenter' : ''}`} ref={root} tabIndex={-1} role="dialog" aria-label="Slideshow" aria-roledescription="slideshow"
      onMouseMove={showChrome}
      onClick={(e) => { if (!presenter && e.button === 0) next(); }} onContextMenu={(e) => { e.preventDefault(); prev(); }}>
      {presenter ? (
        <div className="kw-kp-presenter">
          <div className="kw-kp-pres-now">{stage}</div>
          <aside className="kw-kp-pres-side" aria-label="Presenter view">
            <div className="kw-kp-pres-clock">{rehearse && !ended && <span>This slide <b>{time(Math.max(0, now - enteredAt))}</b></span>}<span>Elapsed <b>{time(now - started)}</b></span><span>{new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></div>
            <h2>Next</h2>
            <SlideImage slide={slides[i + 1]} width={Math.round(size.w * 0.3 * devicePixelRatio)} label={slides[i + 1] ? `Next: ${slides[i + 1].name}` : 'End of slideshow'} className="kw-kp-pres-next" />
            <h2>Notes</h2>
            <div className="kw-kp-pres-notes" tabIndex={0} aria-label="Speaker notes">{slide ? metaOf(p, slide.id).notes || <i>No notes for this slide.</i> : null}</div>
          </aside>
        </div>
      ) : stage}
      {controls}
      {picker && (
        <div className="kw-kp-show-picker" role="listbox" aria-label="Go to a slide" onClick={(e) => e.stopPropagation()}>
          {slides.map((s, n) => (
            <button key={s.id} type="button" role="option" aria-selected={n === i} onClick={() => go(n)}>
              <SlideImage slide={s} width={320} label={`Slide ${n + 1}: ${s.name}`} />
              <span>{n + 1}. {s.name}</span>
            </button>
          ))}
        </div>
      )}
      {typed && <div className="kw-kp-show-typed" aria-live="polite">Go to slide {typed}…</div>}
    </div>
  );
}
