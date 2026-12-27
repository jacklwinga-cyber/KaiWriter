/**
 * Rehearse: practise the talk and review how long it took, slide by slide and section by section,
 * against the time you have. Everything here works on this device; nothing listens to a microphone.
 */
import { useMemo, useState } from 'react';
import type { Presentation } from '../../lib/present/model';
import { clock, keepTimings, practicePlan, practiceQuestions, rehearsalReport } from '../../lib/present/rehearse';
import { AUDIENCES } from '../../lib/present/story';

export function RehearseDialog({ p, change, status, goTo, onStart, onClose }: {
  p: Presentation;
  change: (fn: (p: Presentation) => Presentation) => void;
  status: (s: string) => void;
  goTo: (id: string) => void;
  onStart: () => void;
  onClose: () => void;
}) {
  const [minutes, setMinutes] = useState(p.story?.minutes || 10);
  const [practise, setPractise] = useState<number | null>(null);
  const [audienceId, setAudienceId] = useState(p.story?.audience ?? 'general');
  const run = p.rehearsal ?? null;
  const report = useMemo(() => rehearsalReport(p, run, minutes), [p, run, minutes]);
  const plan = useMemo(() => (practise ? practicePlan(p, practise, run) : null), [p, practise, run]);
  const questions = useMemo(() => practiceQuestions(p, audienceId), [p, audienceId]);
  const [done, setDone] = useState('');
  const apply = (seconds: Record<string, number>, what: string) => {
    change((pp) => keepTimings(pp, seconds));
    const msg = `${what} The slideshow now moves on by itself after each slide’s time; Ctrl+Z undoes this.`;
    setDone(msg); status(msg);
  };

  return (
    <div className="kw-kp-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="kw-kp-dialog kw-kp-rehearse" role="dialog" aria-modal="true" aria-labelledby="kw-kp-rehearse-title">
        <h2 id="kw-kp-rehearse-title">Rehearse</h2>
        <p className="kw-ds-hint">Practise the talk in presenter view with your notes. KaiPresent times each slide; nothing is recorded but the times, and nothing listens to a microphone.</p>
        <div className="kw-kp-row">
          <button type="button" className="kw-ds-primary" onClick={onStart}>{run ? 'Rehearse again' : 'Start rehearsing'}</button>
          <label>Minutes you have<input type="number" aria-label="Minutes you have" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || 1)))} /></label>
        </div>

        <section aria-label="Timing">
          <p role="status">
            {run
              ? <>Last run, {new Date(run.at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}: <b>{clock(report.total)}</b> for {report.slides.length} slides. Estimated speaking time: {clock(report.estimate)}.</>
              : <>Not rehearsed yet. Estimated speaking time: <b>{clock(report.estimate)}</b> for {report.slides.length} slides, from notes written out in full, otherwise the usual time per slide for your audience.</>}
          </p>
          {report.findings.length > 0 && <ul className="kw-kp-refresh-findings">{report.findings.map((f) => <li key={f}>{f}</li>)}</ul>}
          <table className="kw-kp-rehearse-table">
            <thead><tr><th scope="col">Slide</th><th scope="col">Section</th>{run && <th scope="col">Your time</th>}<th scope="col">Estimate</th>{plan && <th scope="col">Practice plan</th>}</tr></thead>
            <tbody>
              {report.slides.map((s) => (
                <tr key={s.slideId}>
                  <td><button type="button" className="kw-kp-link" onClick={() => goTo(s.slideId)}>{s.number}. {s.title}</button></td>
                  <td>{s.section || '—'}</td>
                  {run && <td>{clock(s.seconds)}</td>}
                  <td>{clock(s.estimate)}</td>
                  {plan && <td>{clock(plan[s.slideId] ?? 0)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {report.sections.length > 1 && (
            <p>Sections: {report.sections.map((s) => `${s.name || 'Before the first section'} ${clock(s.seconds)}`).join(' · ')}</p>
          )}
          {run && <button type="button" onClick={() => apply(run.seconds, 'Used your rehearsal times for automatic advance.')}>Use these times for automatic advance</button>}
        </section>

        <section aria-label="Practise a different length">
          <h3>Practise a different length</h3>
          <div className="kw-kp-row">
            {[5, 10, 15, 20].map((m) => <button key={m} type="button" aria-pressed={practise === m} onClick={() => setPractise(m)}>{m} minutes</button>)}
          </div>
          {plan && practise && (
            <>
              <p className="kw-ds-hint">The practice plan column shares {practise} minutes across the slides by {run ? 'how long you spent on each' : 'how much each one has to say'}.</p>
              <button type="button" onClick={() => apply(plan, `Used the ${practise}-minute plan for automatic advance.`)}>Use the plan for automatic advance</button>
            </>
          )}
        </section>

        <section aria-label="Questions to prepare for">
          <h3>Questions to prepare for</h3>
          <label>Audience<select aria-label="Audience for the questions" value={audienceId} onChange={(e) => setAudienceId(e.target.value)}>{AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
          <p className="kw-ds-hint">Suggested from what is on your slides. They are not real audience feedback, and the answers are yours to give.</p>
          <ul className="kw-kp-refresh-findings">
            {questions.map((q) => <li key={q.question}>{q.slideNumber ? <span className="kw-ds-hint">Slide {q.slideNumber}: </span> : null}{q.question}</li>)}
          </ul>
        </section>

        {done && <p role="status">{done}</p>}
        <div className="kw-kp-row"><button type="button" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
