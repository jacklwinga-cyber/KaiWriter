/**
 * KaiAcademy 2.0 guided tutorials (Module 2): highlights the real control for each step,
 * explains it, waits for the person to do it, and checks the result in the app itself.
 *
 * The highlight and the dimming never catch clicks, so the highlighted control and the rest
 * of KaiWriter keep working normally. A tutorial with a practice document only runs while
 * that document is open, so it never acts on the person's own documents.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { findTarget, targetById } from '../../lib/academy/targets';
import { stepDone, takeSnapshot, tutorialById, type Snapshot } from '../../lib/academy/tutorials';
import { TOUR_EVENT, logProblem, readTour, writeTour, type TourState } from '../../lib/academy/tour';
import { recordTutorial } from '../../lib/academy/learner';
import { startTutorial } from '../../lib/academy/startTutorial';
import { prefersReducedMotion } from '../../lib/ui/motion';
import './guidedTour.css';

const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? 'development';
/** How long a control may stay missing before it is treated as a possible defect. */
const MISSING_MS = 4000;

export function GuidedTour() {
  const [tour, setTour] = useState<TourState | null>(() => readTour());
  useEffect(() => { const on = () => setTour(readTour()); window.addEventListener(TOUR_EVENT, on); return () => window.removeEventListener(TOUR_EVENT, on); }, []);
  const tutorial = tour ? tutorialById(tour.tutorial) : undefined;
  // Alt+Shift+G moves the keyboard between the guide card and KaiWriter, and back to where it was.
  const back = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyG')) return;
      const card = document.querySelector<HTMLElement>('.kw-tour-card, .kw-tour-pill');
      if (!card) return;
      e.preventDefault();
      const active = document.activeElement as HTMLElement | null;
      if (active && card.contains(active)) { if (back.current?.isConnected && back.current !== document.body) back.current.focus(); else active.blur(); return; }
      back.current = active;
      card.querySelector<HTMLElement>('button:not([disabled])')?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  if (!tour || !tutorial) return null;
  const step = tutorial.steps[Math.min(tour.step, tutorial.steps.length - 1)];
  // One live region that stays mounted, so screen readers announce each new step.
  const announce = tour.finished ? `Guided tutorial finished: ${tutorial.title}.`
    : tour.paused ? `Tutorial paused at step ${tour.step + 1} of ${tutorial.steps.length}.`
    : `Guided tutorial, step ${tour.step + 1} of ${tutorial.steps.length}: ${step.title}. ${step.instruction}`;
  return (
    <>
      <p className="kw-tour-sr" aria-live="polite" data-testid="tour-announce">{announce}</p>
      <TourRunner key={`${tour.tutorial}:${tour.docId ?? ''}:${tour.step}`} tour={tour} />
    </>
  );
}

/** Records how the tutorial went (carried-out and skipped steps kept apart) and shows the summary. */
function finishTour(tour: TourState, results: TourState['results']) {
  const t = tutorialById(tour.tutorial)!;
  const vals = Object.values(results);
  recordTutorial(t.id, vals.filter((v) => v === 'done').length, vals.filter((v) => v === 'skipped').length, t.steps.length);
  writeTour({ ...tour, results, finished: true });
}

type Where = { rect: DOMRect | null; note: string; missing: boolean };

function TourRunner({ tour }: { tour: TourState }) {
  const t = tutorialById(tour.tutorial)!;
  const navigate = useNavigate();
  const location = useLocation();
  const step = t.steps[Math.min(tour.step, t.steps.length - 1)];
  const target = targetById(step.target)!;
  const [where, setWhere] = useState<Where>({ rect: null, note: '', missing: false });
  const [done, setDone] = useState(false);
  const [explain, setExplain] = useState(false);
  const [pulse, setPulse] = useState(0);
  const baseline = useRef<Snapshot | null>(null);
  const missingSince = useRef<number | null>(null);
  const advanced = useRef(false);
  const update = (patch: Partial<TourState>) => writeTour({ ...tour, ...patch });

  const onRightScreen = target.workspace === 'dashboard' ? location.pathname === '/app' : !tour.docId || location.pathname === `/doc/${tour.docId}`;

  // Each step is a fresh mount (see the key above), so its state starts clean.
  const restartStep = useCallback(() => { baseline.current = null; advanced.current = false; setDone(false); missingSince.current = null; }, []);

  // Find the control, recover when it is hidden, and check whether the step has been done.
  useEffect(() => {
    if (tour.paused || tour.finished || !onRightScreen) return;
    const tick = () => {
      let el = findTarget(target.id);
      let note = '';
      if (!el) {
        // Safe recovery: a hidden control's tab can be opened for the person; anything else is pointed at instead.
        // Openers can themselves be hidden (on a phone, a ribbon tab is inside More ▾), so look one level further.
        const openers = (target.opens ?? []).flatMap((id) => [{ id, tab: target.tab }, ...(targetById(id)?.opens ?? []).map((sub) => ({ id: sub, tab: targetById(id)?.tab }))]);
        for (const { id: opener, tab: forTab } of openers) {
          const o = targetById(opener);
          const oel = findTarget(opener);
          // More ▾ only helps when the tab is really listed in it (a table tab does not exist until there is a table).
          if (opener === 'editor.tab.more' && !(forTab && (oel?.getAttribute('title') ?? '').split(/[:,]\s*/).includes(forTab))) continue;
          if (o && oel) {
            if (o.tab && !oel.hasAttribute('data-kw-active') && oel.getAttribute('role') !== 'menuitem') { oel.click(); note = `Opened the ${o.name} so you can see ${target.name}.`; }
            else { el = oel; note = `First select ${o.name}.`; }
            break;
          }
        }
      }
      if (el) { missingSince.current = null; el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      else missingSince.current ??= Date.now();
      const missing = !el && missingSince.current !== null && Date.now() - missingSince.current > MISSING_MS;
      if (missing) logProblem({ tutorial: t.id, step: step.id, target: target.id, reason: `${target.name} was not found on this screen.`, appVersion: APP_VERSION });
      setWhere({ rect: el ? el.getBoundingClientRect() : null, note, missing });
      const now = takeSnapshot();
      baseline.current ??= now;
      if (!advanced.current && stepDone(step.expect, baseline.current, now)) {
        advanced.current = true;
        setDone(true);
        const results = { ...tour.results, [step.id]: 'done' as const };
        window.setTimeout(() => {
          if (tour.step + 1 < t.steps.length) writeTour({ ...tour, results, step: tour.step + 1 });
          else finishTour(tour, results);
        }, 900);
      }
    };
    tick();
    const timer = window.setInterval(tick, 250);
    window.addEventListener('resize', tick);
    return () => { window.clearInterval(timer); window.removeEventListener('resize', tick); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour, onRightScreen, target.id, pulse]);

  const finish = (results: TourState['results']) => finishTour(tour, results);
  const skip = () => {
    const results = { ...tour.results, [step.id]: 'skipped' as const };
    if (tour.step + 1 < t.steps.length) writeTour({ ...tour, results, step: tour.step + 1 }); else finish(results);
  };
  const exit = () => writeTour(null);
  const resetExercise = async () => { writeTour(null); await startTutorial(t.id, navigate); };

  if (tour.finished) {
    const vals = Object.values(tour.results);
    const n = vals.filter((v) => v === 'done').length, s = vals.filter((v) => v === 'skipped').length;
    return (
      <section className="kw-tour-card is-corner" role="dialog" aria-modal="false" aria-label="Guided tutorial finished">
        <h2>{s ? 'Tutorial finished' : 'Well done: tutorial complete'}</h2>
        <p>{t.title}: {n} of {t.steps.length} steps carried out in KaiWriter{s ? `, ${s} skipped. Skipped steps are not counted as done; you can run the tutorial again.` : '.'}</p>
        {tour.docId && <p className="kw-tour-muted">Your practice document is kept as a separate document. Rename it to keep it, or delete it from the dashboard. Your own documents were not changed.</p>}
        <div className="kw-tour-actions">
          <button type="button" className="kw-tour-primary" onClick={() => { exit(); navigate(`/app?view=academy&lesson=${t.lessonId}`); }}>Back to the guide</button>
          {tour.docId && <button type="button" onClick={() => void resetExercise()}>Practise again with a fresh document</button>}
          <button type="button" onClick={exit}>Close</button>
        </div>
      </section>
    );
  }

  if (tour.paused) {
    return (
      <section className="kw-tour-pill" aria-label="Guided tutorial paused">
        <span>Tutorial paused: {t.title}, step {tour.step + 1} of {t.steps.length}</span>
        <button type="button" className="kw-tour-primary" onClick={() => update({ paused: false })}>Resume tutorial</button>
        <button type="button" onClick={exit}>Exit tutorial</button>
      </section>
    );
  }

  const rect = onRightScreen ? where.rect : null;
  const pad = 6;
  const below = rect ? rect.bottom + 12 + 240 < window.innerHeight : true;
  const cardStyle: React.CSSProperties | undefined = rect && rect.width < window.innerWidth * 0.6 && rect.height < window.innerHeight * 0.5
    ? { top: below ? rect.bottom + 14 : Math.max(8, rect.top - 14 - 260), left: Math.max(8, Math.min(rect.left, window.innerWidth - 8 - 360)) }
    : undefined;
  // On a phone the card sits across the bottom; when the control is in the lower part of the screen, it moves to the top so it never covers it.
  const atTop = !!rect && window.innerWidth <= 600 && rect.top + rect.height / 2 > window.innerHeight * 0.45;
  const reduced = prefersReducedMotion();
  return (
    <>
      {rect && <div key={pulse} className={`kw-tour-spot${reduced ? '' : ' is-animated'}`} aria-hidden style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />}
      <section className={`kw-tour-card${cardStyle ? '' : ' is-corner'}${atTop ? ' is-top' : ''}`} style={cardStyle} role="dialog" aria-modal="false" aria-labelledby="kw-tour-title">
        {cardStyle && <span className={`kw-tour-arrow ${below ? 'is-up' : 'is-down'}`} aria-hidden style={{ left: Math.max(12, Math.min(rect!.left + rect!.width / 2 - (cardStyle.left as number), 340)) }} />}
        <p className="kw-tour-muted">Guided tutorial · Step {tour.step + 1} of {t.steps.length}</p>
        <div className="kw-tour-progress" role="progressbar" aria-label="Tutorial progress" aria-valuemin={0} aria-valuemax={t.steps.length} aria-valuenow={Object.keys(tour.results).length}><span style={{ width: `${(Object.keys(tour.results).length / t.steps.length) * 100}%` }} /></div>
        <h2 id="kw-tour-title">{step.title}</h2>
        {!onRightScreen ? (
          <>
            <p>This step happens {target.workspace === 'dashboard' ? 'on the dashboard' : 'in the practice document'}.</p>
            <button type="button" className="kw-tour-primary" onClick={() => navigate(target.workspace === 'dashboard' ? '/app' : `/doc/${tour.docId}`)}>{target.workspace === 'dashboard' ? 'Go to the dashboard' : 'Back to the practice document'}</button>
          </>
        ) : (
          <>
            <p>{step.instruction}</p>
            {step.keyboard && <p className="kw-tour-muted"><b>Keyboard:</b> {step.keyboard} Alt+Shift+G moves between this guide and KaiWriter.</p>}
            {explain && <p className="kw-tour-note"><b>{target.name}:</b> {target.purpose}</p>}
            {where.note && <p className="kw-tour-muted">{where.note}</p>}
            <p role="status" className={done ? 'kw-tour-ok' : 'kw-tour-muted'}>
              {done ? '✓ Done. Moving to the next step…' : where.missing ? `KaiWriter cannot find ${target.name} on this screen. ${step.recovery} This has been noted in KaiAcademy ▸ Feature health as a possible problem in KaiWriter. You can skip this step.` : 'Waiting for you to do this…'}
            </p>
          </>
        )}
        <div className="kw-tour-actions">
          <button type="button" disabled={tour.step === 0} onClick={() => update({ step: tour.step - 1 })}>Previous step</button>
          {tour.results[step.id] === 'done'
            ? <button type="button" className="kw-tour-primary" onClick={() => (tour.step + 1 < t.steps.length ? update({ step: tour.step + 1 }) : finish(tour.results))}>Next step</button>
            : <button type="button" onClick={skip}>Skip step</button>}
          <button type="button" onClick={() => setPulse((n) => n + 1)}>Show me again</button>
          <button type="button" onClick={restartStep}>Restart step</button>
          <button type="button" aria-pressed={explain} onClick={() => setExplain((e) => !e)}>Explain this tool</button>
          <button type="button" onClick={() => update({ paused: true })}>Pause tutorial</button>
          <button type="button" onClick={exit}>Exit tutorial</button>
        </div>
      </section>
    </>
  );
}
