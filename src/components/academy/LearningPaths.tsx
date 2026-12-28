/**
 * KaiAcademy 2.0, Milestone 5: learning paths, final projects with objective checks,
 * and a printable completion summary.
 *
 * Checking a project only reads the saved document, design or presentation on this
 * device. Nothing is changed and nothing is sent anywhere.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LESSONS, lessonById } from '../../lib/academy/courses';
import { PATHS, ASSESS_SOURCE, pathById, pathState, type LearningPath } from '../../lib/academy/paths';
import { assessLetter, assessPitch, assessPoster, assessProofread, assessProposal, type Assessment } from '../../lib/academy/assess';
import { recordPathAttempt, setPathProject, startPath, type Learner } from '../../lib/academy/learner';
import type { Progress } from '../../lib/academy/progress';
import { createPracticeDocument } from '../../lib/academy/practice';
import { getDocument, listDocuments } from '../../lib/documentStore';
import { listSavedDesigns } from '../../lib/design/designStore';
import { listPresentations } from '../../lib/present/store';
import { startTutorial } from '../../lib/academy/startTutorial';
import { TUTORIALS } from '../../lib/academy/tutorials';

const when = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function LearningPaths({ progress, learner, onLearner, onOpen }: { progress: Progress; learner: Learner; onLearner: (l: Learner) => void; onOpen: (lesson: string) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const path = openId ? pathById(openId) : undefined;
  if (path) return <PathView path={path} progress={progress} learner={learner} onLearner={onLearner} onOpen={onOpen} onBack={() => setOpenId(null)} />;
  return (
    <div role="tabpanel" aria-label="Learning paths" className="kw-ac-learn">
      <p className="kw-ac-muted">Each path is a set of guides in a sensible order, ending with a project whose results KaiWriter checks for you. Start any path; you can follow several at once.</p>
      <ul className="kw-ac-paths">
        {PATHS.map((p) => {
          const s = pathState(p, progress, learner);
          const started = !!learner.paths[p.id];
          return (
            <li key={p.id}>
              <button type="button" className="kw-ac-card" onClick={() => setOpenId(p.id)} aria-label={`${p.title} path`}>
                <strong>{p.title}</strong>
                <small>{p.audience}</small>
                <progress max={s.total} value={s.done} aria-label={`${p.title}: ${s.done} of ${s.total} guides done`} />
                <small>{s.complete ? 'Complete' : `${s.done} of ${s.total} guides done${started ? '' : ' · not started'}${p.final ? (s.finalPassed ? ' · project passed' : '') : ''}`}</small>
              </button>
            </li>
          );
        })}
      </ul>
      <CompletionSummary progress={progress} learner={learner} />
    </div>
  );
}

function PathView({ path: p, progress, learner, onLearner, onOpen, onBack }: { path: LearningPath; progress: Progress; learner: Learner; onLearner: (l: Learner) => void; onOpen: (id: string) => void; onBack: () => void }) {
  const s = pathState(p, progress, learner);
  const rec = learner.paths[p.id];
  return (
    <div className="kw-ac-learn" role="region" aria-label={`${p.title} path`}>
      <button type="button" className="kw-ac-back" onClick={onBack}>← All learning paths</button>
      <h3>{p.title} path</h3>
      <p className="kw-ac-muted">{p.audience}</p>
      <p role="status">{s.complete ? `Complete: every guide finished${p.final ? ' and the final project passed' : ''}.` : `${s.done} of ${s.total} guides done.`}</p>
      {!rec && <button type="button" className="kw-ac-primary" onClick={() => onLearner(startPath(p.id))}>Start this path</button>}
      {rec && <p className="kw-ac-muted">Started {when(rec.startedAt)}. It is listed under My learning and included in your backups.</p>}
      {s.next && <p><button type="button" className="kw-ac-link" onClick={() => { if (!rec) onLearner(startPath(p.id)); onOpen(s.next!); }}>Next: {lessonById(s.next)?.title}</button></p>}
      <section aria-label="Guides in this path">
        <h4>Guides</h4>
        <ol>
          {p.steps.map((st, i) => {
            const l = lessonById(st.lesson);
            const done = !!progress[st.lesson]?.done;
            return (
              <li key={`${st.lesson}-${i}`}>
                <span>{st.topic}: </span>
                <button type="button" className="kw-ac-link" onClick={() => onOpen(st.lesson)}>{l?.title}</button>
                {done && <span className="kw-ac-done" aria-label="finished"> ✓</span>}
              </li>
            );
          })}
        </ol>
      </section>
      {p.notYet.length > 0 && (
        <section aria-label="Not covered yet">
          <h4>Not covered yet</h4>
          <p className="kw-ac-muted">The brief asks for these topics. KaiAcademy has no guide for them yet, so they are not counted.</p>
          <ul>{p.notYet.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
      )}
      {p.final && <FinalProject path={p} learner={learner} onLearner={onLearner} onOpen={onOpen} />}
    </div>
  );
}

type Choice = { id: string; name: string };

function FinalProject({ path: p, learner, onLearner, onOpen }: { path: LearningPath; learner: Learner; onLearner: (l: Learner) => void; onOpen: (id: string) => void }) {
  const f = p.final!;
  const source = ASSESS_SOURCE[f.assess];
  const navigate = useNavigate();
  const rec = learner.paths[p.id];
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [result, setResult] = useState<Assessment | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const load = async (): Promise<Choice[]> => {
      if (source === 'document') return (await listDocuments()).map((d) => ({ id: d.id, name: d.name }));
      if (source === 'design') return (await listSavedDesigns()).map((d) => ({ id: d.id, name: d.name }));
      if (source === 'presentation') return (await listPresentations()).map((d) => ({ id: d.id, name: d.name }));
      return [];
    };
    load().then((c) => { if (live) setChoices(c); }).catch(() => { if (live) setChoices([]); });
    return () => { live = false; };
  }, [source]);

  const start = async () => {
    setBusy(true); setError('');
    try {
      const id = await createPracticeDocument({ id: p.id, title: f.title, practice: f.practice });
      onLearner(setPathProject(p.id, id));
      navigate(`/doc/${id}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'The practice document could not be made.'); setBusy(false); }
  };

  const check = async () => {
    setBusy(true); setError(''); setResult(null);
    try {
      let a: Assessment | null = null;
      if (source === 'practice') {
        const doc = rec?.projectDoc ? await getDocument(rec.projectDoc) : null;
        if (!doc) throw new Error('Start the project first: its practice document was not found.');
        a = f.assess === 'letter' ? assessLetter(doc.content) : assessProofread(doc.content);
      } else if (source === 'document') {
        const doc = chosen ? await getDocument(chosen) : null;
        if (!doc) throw new Error('Choose the document to check.');
        a = assessProposal(doc.content, !!doc.branding);
      } else if (source === 'design') {
        const d = (await listSavedDesigns()).find((x) => x.id === chosen);
        if (!d) throw new Error('Choose the design to check.');
        a = assessPoster(d);
      } else if (source === 'presentation') {
        const d = (await listPresentations()).find((x) => x.id === chosen);
        if (!d) throw new Error('Choose the presentation to check.');
        a = assessPitch(d);
      } else {
        const run = learner.tutorials['tut-backup'];
        a = { results: [{ id: 'backup', label: 'A protected backup was made and checked with the guided tutorial', passed: !!run?.completed, found: run ? (run.completed ? `done on ${when(run.at)}` : `${run.done} of ${run.total} steps carried out`) : 'not done yet', hint: 'Start the backup tutorial below.', lesson: 'gs-backup' }], passed: 0, total: 1,
          reflect: ['Did you restore the backup in a private browser window and open your documents?', 'Were the pictures still in the documents?'] };
        a.passed = a.results.filter((r) => r.passed).length;
      }
      setResult(a);
      if (!rec) onLearner(startPath(p.id));
      onLearner(recordPathAttempt(p.id, a.passed, a.total));
    } catch (e) { setError(e instanceof Error ? e.message : 'The work could not be checked.'); }
    setBusy(false);
  };

  const best = rec?.attempts.reduce<{ passed: number; total: number } | null>((b, x) => (!b || x.passed / Math.max(1, x.total) > b.passed / Math.max(1, b.total) ? x : b), null);
  return (
    <section aria-label="Final project" className="kw-ac-card">
      <h4>Final project: {f.title}</h4>
      <p>{f.brief}</p>
      {source === 'practice' && (
        <div className="kw-ac-row">
          <button type="button" className="kw-ac-primary" disabled={busy} onClick={() => void start()}>{rec?.projectDoc ? 'Start again with a fresh copy' : 'Start the project'}</button>
          {rec?.projectDoc && <button type="button" onClick={() => navigate(`/doc/${rec.projectDoc}`)}>Open my project</button>}
          {rec?.projectDoc && <span className="kw-ac-muted">A fresh copy is a new document; your earlier one is kept.</span>}
        </div>
      )}
      {(source === 'document' || source === 'design' || source === 'presentation') && (
        <label className="kw-ac-row">{source === 'document' ? 'Document to check' : source === 'design' ? 'Design to check' : 'Presentation to check'}
          <select value={chosen} onChange={(e) => setChosen(e.target.value)} aria-label={source === 'document' ? 'Document to check' : source === 'design' ? 'Design to check' : 'Presentation to check'}>
            <option value="">{choices === null ? 'Loading…' : choices.length ? 'Choose…' : 'None saved yet'}</option>
            {(choices ?? []).map((c) => <option key={c.id} value={c.id}>{c.name || 'Untitled'}</option>)}
          </select>
        </label>
      )}
      {source === 'tutorial' && TUTORIALS.some((t) => t.id === 'tut-backup') && <button type="button" onClick={() => void startTutorial('tut-backup', navigate)}>Start the backup tutorial</button>}
      <div className="kw-ac-row">
        <button type="button" className="kw-ac-primary" disabled={busy || ((source === 'document' || source === 'design' || source === 'presentation') && !chosen)} onClick={() => void check()}>Check my work</button>
        {best && <span className="kw-ac-muted">{rec!.attempts.length} check{rec!.attempts.length === 1 ? '' : 's'} so far · best {best.passed} of {best.total}</span>}
      </div>
      <p className="kw-ac-muted">Checking reads your work on this device only. It is not changed and nothing is sent anywhere.</p>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div aria-label="Check results" role="region">
          <p role="status"><strong>{result.passed === result.total ? `All ${result.total} checks passed.` : `${result.passed} of ${result.total} checks passed.`}</strong> {result.passed < result.total && 'Fix the ones below and check again as often as you like.'}</p>
          <ul className="kw-ac-checks">
            {result.results.map((r) => (
              <li key={r.id} className={r.passed ? 'is-pass' : 'is-fail'}>
                <span aria-hidden>{r.passed ? '✓' : '✗'}</span> <strong>{r.label}</strong> <small>({r.found})</small>
                {!r.passed && r.hint && <p>{r.hint} {r.lesson && lessonById(r.lesson) && <button type="button" className="kw-ac-link" onClick={() => onOpen(r.lesson!)}>Guide: {lessonById(r.lesson)!.title}</button>}</p>}
              </li>
            ))}
          </ul>
          {result.reflect.length > 0 && (
            <section aria-label="Only you can judge">
              <h5>Only you can judge</h5>
              <p className="kw-ac-muted">These are not scored: original work is never marked down for looking different from an example.</p>
              <ul>{result.reflect.map((q) => <li key={q}>{q}</li>)}</ul>
            </section>
          )}
        </div>
      )}
    </section>
  );
}

/** A printable summary of what was actually done on this device. */
export function CompletionSummary({ progress, learner }: { progress: Progress; learner: Learner }) {
  const print = () => {
    const finished = LESSONS.filter((l) => progress[l.id]?.done);
    const paths = PATHS.filter((p) => learner.paths[p.id]).map((p) => ({ p, s: pathState(p, progress, learner) }));
    const tutorials = Object.entries(learner.tutorials).filter(([, r]) => r.completed);
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>KaiAcademy completion summary</title>
<style>body{font:14px/1.5 system-ui,sans-serif;margin:32px;color:#111}h1{font-size:22px}h2{font-size:16px;margin-top:20px}small{color:#555}.note{border:1px solid #bbb;padding:8px 12px;border-radius:6px}</style></head><body>
<h1>KaiAcademy completion summary</h1><p><small>Printed ${esc(when(Date.now()))}. Only what was done in KaiWriter on this device.</small></p>
<p class="note">This is a record of KaiAcademy guides and projects completed in KaiWriter. It is not an accredited professional qualification.</p>
<h2>Learning paths</h2>${paths.length ? `<ul>${paths.map(({ p, s }) => `<li>${esc(p.title)}: ${s.complete ? 'complete' : `${s.done} of ${s.total} guides`}${p.final ? (s.finalPassed ? ', final project passed' : ', final project not yet passed') : ''}</li>`).join('')}</ul>` : '<p>None started.</p>'}
<h2>Guides finished (${finished.length})</h2>${finished.length ? `<ul>${finished.map((l) => `<li>${esc(l.title)} <small>${esc(when(progress[l.id]!.at))}</small></li>`).join('')}</ul>` : '<p>None yet.</p>'}
<h2>Guided tutorials completed</h2>${tutorials.length ? `<ul>${tutorials.map(([id, r]) => `<li>${esc(TUTORIALS.find((t) => t.id === id)?.title ?? id)} <small>${esc(when(r.at))}</small></li>`).join('')}</ul>` : '<p>None yet.</p>'}
<script>window.onload=()=>window.print()</script></body></html>`;
    const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
    if (!w) alert('Allow pop-ups for KaiWriter to print the summary.');
  };
  return (
    <section aria-label="Completion summary" className="kw-ac-card">
      <h4>Completion summary</h4>
      <p className="kw-ac-muted">A printable list of the paths, guides and tutorials you completed on this device. It is a personal record, not an accredited qualification.</p>
      <button type="button" onClick={print}>Print completion summary</button>
    </section>
  );
}
