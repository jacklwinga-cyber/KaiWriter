/**
 * KaiAcademy learning centre (brief §3): search, continue learning, quick
 * guides, the course plan by level, keyboard shortcuts, and KaiQuality feature
 * health. Everything is bundled and works offline; no AI service is called.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FEATURES, FEATURE_MODULES, type FeatureStatus } from '../../lib/academy/featureRegistry';
import { COURSES, LESSONS, LEVELS, courseById, lessonById, lessonsOfCourse, type Lesson, type Level } from '../../lib/academy/courses';
import { searchAcademy } from '../../lib/academy/academySearch';
import { completeLesson, courseProgress, coverageReport, featureHealth, nextLesson, readProgress, resetLesson, type Progress } from '../../lib/academy/progress';
import { SHORTCUTS, shortcutKeysFor } from '../editor/shortcuts/shortcutList';
import { isApplePlatform } from '../../lib/platform';
import { createPracticeDocument, practiceName, type PracticeSpec } from '../../lib/academy/practice';
import { PROJECTS, defectReport, projectById, projectLessons, type Project } from '../../lib/academy/projects';
import { downloadBlob } from '../../lib/exportPlainText';
import './academy.css';

type Tab = 'learn' | 'courses' | 'projects' | 'shortcuts' | 'health';
const APP_VERSION = `${import.meta.env.VITE_APP_VERSION ?? 'development'}${import.meta.env.VITE_BUILD_ID ? ` (${import.meta.env.VITE_BUILD_ID})` : ''}`;
const STATUS_LABEL: Record<FeatureStatus, string> = { available: 'Available', experimental: 'Experimental', planned: 'Planned' };

export function AcademyCentre() {
  const [tab, setTab] = useState<Tab>('learn');
  const [query, setQuery] = useState('');
  // ?lesson=<id> opens a guide directly, for help links elsewhere in KaiWriter.
  const [open, setOpen] = useState<string | null>(() => { const id = new URLSearchParams(window.location.search).get('lesson'); return id && lessonById(id) ? id : null; });
  const [progress, setProgress] = useState<Progress>(() => readProgress());
  const results = useMemo(() => searchAcademy(query), [query]);
  const lesson = open ? lessonById(open) : undefined;
  const [openProject, setOpenProject] = useState<string | null>(() => { const id = new URLSearchParams(window.location.search).get('project'); return id && projectById(id) ? id : null; });
  const project = !lesson && openProject ? projectById(openProject) : undefined;

  if (project) return <ProjectView project={project} progress={progress} onOpen={setOpen} onBack={() => setOpenProject(null)} />;
  if (lesson) return <LessonView lesson={lesson} progress={progress} onDone={(c, t) => setProgress(completeLesson(lesson.id, c, t))} onReset={() => setProgress(resetLesson(lesson.id))} onOpen={setOpen} onBack={() => setOpen(null)} />;

  const next = nextLesson(progress);
  const done = LESSONS.filter((l) => progress[l.id]?.done).length;
  const openResult = (kind: string, id: string) => {
    if (kind === 'lesson') { setOpen(id); return; }
    if (kind === 'shortcut') { setTab('shortcuts'); setQuery(''); return; }
    setTab('health'); setQuery('');
    requestAnimationFrame(() => document.getElementById(`kw-ac-f-${id}`)?.scrollIntoView({ block: 'center' }));
  };

  return (
    <div className="kw-ac">
      <section className="kw-ac-hero" aria-label="KaiAcademy">
        <div>
          <p>Learn KaiWriter step by step. Everything here works on this device, with no internet connection and no AI service.</p>
        </div>
        <label className="kw-ac-search">
          <span className="kw-ac-sr">Search KaiAcademy</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="What do you want to do? For example: get rid of a table" aria-label="Search KaiAcademy" />
        </label>
      </section>

      {query.trim() ? (
        <section aria-label="Search results">
          <p role="status" className="kw-ac-muted">{results.length ? `${results.length} result${results.length === 1 ? '' : 's'}, best first` : 'Nothing found. Try other words, or fewer of them.'}</p>
          <ul className="kw-ac-results">
            {results.map((r) => (
              <li key={`${r.kind}:${r.id}`}>
                <button type="button" onClick={() => openResult(r.kind, r.id)}>
                  <span className={`kw-ac-kind is-${r.kind}`}>{r.kind === 'lesson' ? 'Guide' : r.kind === 'feature' ? 'Feature' : 'Shortcut'}</span>
                  <strong>{r.title}</strong>
                  <small>{r.detail}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
          <div className="kw-ac-tabs" role="tablist" aria-label="KaiAcademy sections">
            {([['learn', 'Learn'], ['courses', 'All courses'], ['projects', 'Projects'], ['shortcuts', 'Keyboard shortcuts'], ['health', 'Feature health']] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          {tab === 'learn' && (
            <div className="kw-ac-learn" role="tabpanel" aria-label="Learn">
              <section className="kw-ac-card kw-ac-continue" aria-label={done ? 'Continue learning' : 'Getting started'}>
                <h3>{done ? 'Continue learning' : 'Getting started'}</h3>
                <p className="kw-ac-muted">{done} of {LESSONS.length} guides finished on this device.</p>
                {next ? <button type="button" className="kw-ac-primary" onClick={() => setOpen(next)}>{done ? 'Next' : 'Start'}: {lessonById(next)?.title}</button> : <p>You have finished every guide written so far.</p>}
              </section>
              <section aria-label="Essential courses">
                <h3>Essential courses</h3>
                <ul className="kw-ac-courses">
                  {COURSES.filter((c) => c.milestone === 2).map((c) => {
                    const ls = lessonsOfCourse(c.id), cp = courseProgress(c.id, progress);
                    return (
                      <li key={c.id} className="kw-ac-card">
                        <strong>{c.title}</strong>
                        <small className="kw-ac-muted">{ls.length} guides · {cp.done} finished</small>
                        <div className="kw-ac-chips">{ls.map((l) => <button key={l.id} type="button" onClick={() => setOpen(l.id)}>{progress[l.id]?.done ? '✓ ' : ''}{l.title}</button>)}</div>
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section aria-label="Quick guides">
                <h3>Quick guides</h3>
                <ul className="kw-ac-grid">
                  {LESSONS.filter((l) => l.kind === 'quick guide').map((l) => (
                    <li key={l.id}>
                      <button type="button" className="kw-ac-card" onClick={() => setOpen(l.id)} aria-label={`${l.title}${progress[l.id]?.done ? ' (finished)' : ''}`}>
                        <strong>{l.title}</strong>
                        <small>{courseById(l.courseId)?.title} · {LEVELS[l.level].name} · {l.minutes} min</small>
                        {progress[l.id]?.done && <span className="kw-ac-done" aria-hidden>✓ Finished</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="kw-ac-card" aria-label="Still to come">
                <h3>Still to come</h3>
                <p className="kw-ac-muted">Guided tutorials that point at the real buttons as you go, Help buttons on each tool, learning paths and the optional Kai AI tutor are planned. They are not in KaiWriter yet, so no guide teaches them.</p>
              </section>
            </div>
          )}
          {tab === 'courses' && <CourseList progress={progress} onOpen={setOpen} />}
          {tab === 'projects' && <ProjectList progress={progress} onOpen={setOpenProject} />}
          {tab === 'shortcuts' && <ShortcutList />}
          {tab === 'health' && <FeatureHealth />}
        </>
      )}
    </div>
  );
}

function CourseList({ progress, onOpen }: { progress: Progress; onOpen: (id: string) => void }) {
  return (
    <div role="tabpanel" aria-label="All courses" className="kw-ac-levels">
      {([1, 2, 3, 4] as Level[]).map((lv) => (
        <section key={lv} aria-label={`Level ${lv}: ${LEVELS[lv].name}`}>
          <h3>Level {lv} · {LEVELS[lv].name}</h3>
          <p className="kw-ac-muted">{LEVELS[lv].aim}</p>
          <ul className="kw-ac-courses">
            {COURSES.filter((c) => c.level === lv).map((c) => {
              const ls = lessonsOfCourse(c.id), cp = courseProgress(c.id, progress);
              return (
                <li key={c.id} className="kw-ac-card">
                  <strong>Course {c.number}: {c.title}</strong>
                  <p>{c.summary}</p>
                  <small className="kw-ac-muted">{ls.length ? `${ls.length} guide${ls.length === 1 ? '' : 's'} (${cp.done} finished).` : 'The guides for this course are still to be written.'}</small>
                  {ls.length > 0 && <div className="kw-ac-chips">{ls.map((l) => <button key={l.id} type="button" onClick={() => onOpen(l.id)}>{l.title}</button>)}</div>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ShortcutList() {
  const mac = isApplePlatform();
  const groups = [...new Set(SHORTCUTS.map((s) => s.group))];
  return (
    <div role="tabpanel" aria-label="Keyboard shortcuts" className="kw-ac-keys">
      <p className="kw-ac-muted">Shortcuts in a document. {mac ? 'Shown for a Mac.' : 'On a Mac, Ctrl is Cmd (⌘) and Alt is Option (⌥).'} Some browsers keep a few of these for themselves (marked *).</p>
      {groups.map((g) => (
        <section key={g} aria-label={g}>
          <h3>{g}</h3>
          <table><tbody>
            {SHORTCUTS.filter((s) => s.group === g).map((s) => <tr key={s.keys}><th scope="row"><kbd>{shortcutKeysFor(s, mac)}</kbd>{s.browserMayKeep ? ' *' : ''}</th><td>{s.label}</td></tr>)}
          </tbody></table>
        </section>
      ))}
    </div>
  );
}

function FeatureHealth() {
  const [module, setModule] = useState('');
  const [status, setStatus] = useState('');
  const cov = coverageReport();
  const list = FEATURES.filter((f) => (!module || f.module === module) && (!status || f.status === status));
  const counts = { available: FEATURES.filter((f) => f.status === 'available').length, experimental: FEATURES.filter((f) => f.status === 'experimental').length, planned: FEATURES.filter((f) => f.status === 'planned').length };
  return (
    <div role="tabpanel" aria-label="Feature health" className="kw-ac-health">
      <p className="kw-ac-muted">Every feature KaiAcademy knows about, with real status only. <b>Tested</b> means automated tests check it; <b>Documented</b> means a KaiAcademy guide teaches it. Checked screenshots are not tracked yet.</p>
      <ul className="kw-ac-stats" aria-label="Summary">
        <li><strong>{counts.available}</strong> available</li>
        <li><strong>{counts.experimental}</strong> experimental</li>
        <li><strong>{counts.planned}</strong> planned</li>
        <li><strong>{cov.covered.length}</strong> of {cov.covered.length + cov.notCovered.length} with a guide</li>
      </ul>
      <div className="kw-ac-filters">
        <select aria-label="Filter features by area" value={module} onChange={(e) => setModule(e.target.value)}><option value="">All areas</option>{FEATURE_MODULES.map((m) => <option key={m}>{m}</option>)}</select>
        <select aria-label="Filter features by status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option>{(['available', 'experimental', 'planned'] as const).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
      </div>
      <table className="kw-ac-table">
        <thead><tr><th scope="col">Feature</th><th scope="col">Status</th><th scope="col">Tested</th><th scope="col">Documented</th><th scope="col">Where</th></tr></thead>
        <tbody>
          {list.map((f) => {
            const h = featureHealth(f);
            return (
              <tr key={f.id} id={`kw-ac-f-${f.id}`}>
                <th scope="row">{f.name}<small>{f.summary}{f.limits ? ` ${f.limits}` : ''}</small></th>
                <td><span className={`kw-ac-status is-${f.status}`}>{STATUS_LABEL[f.status]}</span></td>
                <td>{h.tested ? `Yes (${h.testCount} test file${h.testCount === 1 ? '' : 's'})` : 'No'}</td>
                <td>{h.documented ? 'Yes' : 'Not yet'}</td>
                <td>{f.where}{f.shortcut ? ` · ${f.shortcut}` : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function LessonView({ lesson: l, progress, onDone, onReset, onOpen, onBack }: { lesson: Lesson; progress: Progress; onDone: (correct: number, total: number) => void; onReset: () => void; onOpen: (id: string) => void; onBack: () => void }) {
  const mac = isApplePlatform();
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const checked = Object.keys(answers).length === l.check.length;
  const correct = l.check.filter((q, i) => answers[i] === q.answer).length;
  const finished = progress[l.id]?.done;
  const feats = l.featureIds.map((id) => FEATURES.find((f) => f.id === id)).filter(Boolean);
  return (
    <article className="kw-ac kw-ac-lesson" aria-labelledby="kw-ac-lesson-title">
      <button type="button" className="kw-ac-back" onClick={onBack}>← KaiAcademy</button>
      <header>
        <p className="kw-ac-muted">{courseById(l.courseId)?.title} · {LEVELS[l.level].name} · about {l.minutes} minutes</p>
        <h2 id="kw-ac-lesson-title">{l.title}</h2>
        <p><b>You will be able to:</b> {l.objective}</p>
        {l.prerequisites.length > 0 && <p><b>Before you start:</b> {l.prerequisites.map((p) => <button key={p} type="button" className="kw-ac-link" onClick={() => onOpen(p)}>{lessonById(p)?.title}</button>)}</p>}
        {l.needs.length > 0 && <p className="kw-ac-note"><b>You will need:</b> {l.needs.join(' ')}</p>}
        {feats.some((f) => f!.status === 'experimental') && <p className="kw-ac-note">This uses an experimental feature: {feats.filter((f) => f!.status === 'experimental').map((f) => `${f!.name}. ${f!.limits}`).join(' ')}</p>}
      </header>
      <section aria-label="What it does"><h3>What it does</h3><p>{l.explanation}</p></section>
      <section aria-label="Steps"><h3>Steps</h3><ol className="kw-ac-steps">{l.steps.map((s, i) => <li key={i}>{mac && s.mac ? s.mac : s.text}</li>)}</ol></section>
      <section aria-label="Example"><h3>Example</h3><p>{l.example} <i>(example data)</i></p></section>
      <section aria-label="Try it"><h3>Try it</h3><p>{l.exercise}</p><p><b>What you should see:</b> {l.expected}</p>{l.practice ? <PracticeButton item={l} /> : <p className="kw-ac-muted">Practise in a new document, not in an important file.</p>}</section>
      <section aria-label="Common mistakes"><h3>Common mistakes</h3><ul>{l.mistakes.map((m) => <li key={m}>{m}</li>)}</ul></section>
      <section aria-label="If something goes wrong"><h3>If something goes wrong</h3><ul>{l.troubleshooting.map((m) => <li key={m}>{m}</li>)}</ul></section>
      {l.shortcuts.length > 0 && <section aria-label="Shortcuts"><h3>Shortcuts</h3><ul>{l.shortcuts.map((s) => <li key={s}><kbd>{mac ? s.replace(/^Ctrl/, 'Cmd').replace(/^Alt/, 'Option') : s}</kbd></li>)}</ul></section>}
      <section aria-label="Check your understanding">
        <h3>Check your understanding</h3>
        {l.check.map((q, i) => (
          <fieldset key={i} className="kw-ac-q">
            <legend>{q.question}</legend>
            {q.options.map((o, oi) => (
              <label key={o}><input type="radio" name={`q${i}`} checked={answers[i] === oi} onChange={() => setAnswers({ ...answers, [i]: oi })} /> {o}</label>
            ))}
            {answers[i] !== undefined && <p role="status" className={answers[i] === q.answer ? 'kw-ac-right' : 'kw-ac-wrong'}>{answers[i] === q.answer ? 'Correct. ' : 'Not quite. '}{q.why}</p>}
          </fieldset>
        ))}
      </section>
      <footer className="kw-ac-finish">
        {finished
          ? <><p role="status">✓ Finished on this device.</p><button type="button" onClick={onReset}>Mark as not finished</button></>
          : <button type="button" className="kw-ac-primary" onClick={() => onDone(correct, l.check.length)}>Mark as finished{checked ? ` (${correct} of ${l.check.length} correct)` : ''}</button>}
        {l.next.length > 0 && <p>Next: {l.next.map((n) => <button key={n} type="button" className="kw-ac-link" onClick={() => onOpen(n)}>{lessonById(n)?.title}</button>)}</p>}
        <p className="kw-ac-muted">Checked against KaiWriter {l.checkedOn.version} on {l.checkedOn.date.split('-').reverse().join('/')}. Guide version {l.version}.{l.ui?.length ? ` Every button, tab and menu named in these steps is found in the app by an automated test (${l.ui.length} checked).` : ''}</p>
        <ReportProblem kind="guide" id={l.id} steps={l.steps.map((x) => x.text)} />
      </footer>
    </article>
  );
}

/** Makes a separate "Practice: …" document for the guide and opens it. */
function PracticeButton({ item }: { item: { id: string; title: string; practice?: PracticeSpec } }) {
  const lesson = item;
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = async () => {
    setBusy(true);
    setError('');
    try {
      navigate(`/doc/${await createPracticeDocument(lesson)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The practice document could not be made.');
      setBusy(false);
    }
  };
  return (
    <div className="kw-ac-practice">
      <button type="button" className="kw-ac-primary" disabled={busy} onClick={() => void start()}>Open a practice document</button>
      <p className="kw-ac-muted">It opens as a new document called “{practiceName(lesson)}”, with example text. Your own documents are not changed. Open it again any time for a fresh copy.</p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function ProjectList({ progress, onOpen }: { progress: Progress; onOpen: (id: string) => void }) {
  return (
    <div role="tabpanel" aria-label="Projects" className="kw-ac-learn">
      <p className="kw-ac-muted">Whole jobs, made from several guides. Each one is carried out in the real app by an automated test, so the steps are known to work in this version of KaiWriter. Example data is fictional.</p>
      <ul className="kw-ac-grid">
        {PROJECTS.map((p) => {
          const ls = projectLessons(p), done = ls.filter((l) => progress[l.id]?.done).length;
          return (
            <li key={p.id}>
              <button type="button" className="kw-ac-card" onClick={() => onOpen(p.id)}>
                <strong>{p.title}</strong>
                <small>{LEVELS[p.level].name} · {ls.length} guides · {done} finished</small>
                <small>{p.outcome}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ProjectView({ project: p, progress, onOpen, onBack }: { project: Project; progress: Progress; onOpen: (id: string) => void; onBack: () => void }) {
  const ls = projectLessons(p);
  return (
    <article className="kw-ac kw-ac-lesson" aria-labelledby="kw-ac-project-title">
      <button type="button" className="kw-ac-back" onClick={onBack}>← KaiAcademy</button>
      <header>
        <p className="kw-ac-muted">Project · {LEVELS[p.level].name}</p>
        <h2 id="kw-ac-project-title">{p.title}</h2>
        <p><b>At the end you will have:</b> {p.outcome}</p>
        {p.needs?.length ? <p className="kw-ac-note"><b>You will need:</b> {p.needs.join(' ')}</p> : null}
      </header>
      <section aria-label="Guides to follow"><h3>Guides to follow</h3>
        <ol className="kw-ac-steps">{ls.map((l) => <li key={l.id}><button type="button" className="kw-ac-link" onClick={() => onOpen(l.id)}>{progress[l.id]?.done ? '✓ ' : ''}{l.title}</button></li>)}</ol>
      </section>
      <section aria-label="Putting it together"><h3>Putting it together</h3><ol className="kw-ac-steps">{p.steps.map((s) => <li key={s}>{s}</li>)}</ol></section>
      <section aria-label="How to tell it worked"><h3>How to tell it worked</h3><ul>{p.check.map((c) => <li key={c}>{c}</li>)}</ul></section>
      <section aria-label="Try it"><h3>Try it</h3>{p.practice ? <PracticeButton item={p} /> : <p className="kw-ac-muted">Practise in a new document, not in an important file.</p>}</section>
      <footer className="kw-ac-finish">
        <p className="kw-ac-muted">Checked: the automated test{p.verifiedBy.length === 1 ? '' : 's'} {p.verifiedBy.map((t) => `“${t}…”`).join(' and ')} carr{p.verifiedBy.length === 1 ? 'ies' : 'y'} out this job in KaiWriter {import.meta.env.VITE_APP_VERSION ?? 'development'} and open{p.verifiedBy.length === 1 ? 's' : ''} the files it makes.</p>
        <ReportProblem kind="project" id={p.id} steps={p.steps} />
      </footer>
    </article>
  );
}

/** A problem report someone else can follow: kept on this device, copied or downloaded; nothing is sent anywhere. */
function ReportProblem({ kind, id, steps }: { kind: 'guide' | 'project'; id: string; steps: string[] }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('');
  const [happened, setHappened] = useState('');
  const [status, setStatus] = useState('');
  const report = () => defectReport({ kind, id, appVersion: APP_VERSION, step, happened, device: navigator.userAgent });
  if (!open) return <button type="button" onClick={() => setOpen(true)}>Report a problem with this {kind}</button>;
  return (
    <section className="kw-ac-card kw-ac-report" aria-label="Report a problem">
      <h3>Report a problem</h3>
      <p className="kw-ac-muted">This makes a short report with the {kind}, the KaiWriter version and what happened, so the problem can be repeated and fixed. Nothing is sent anywhere: copy it or save it, then send it yourself.</p>
      <label>Which step?
        <select value={step} onChange={(e) => setStep(e.target.value)}>
          <option value="">Not sure</option>
          {steps.map((s, i) => <option key={i} value={`${i + 1}. ${s}`}>{i + 1}. {s.slice(0, 70)}</option>)}
        </select>
      </label>
      <label>What happened?
        <textarea value={happened} onChange={(e) => setHappened(e.target.value)} rows={3} placeholder="For example: there was no Make searchable button" />
      </label>
      <div className="kw-ac-chips">
        <button type="button" disabled={!happened.trim()} onClick={() => { void navigator.clipboard?.writeText(report()).then(() => setStatus('Copied the report.'), () => setStatus('Could not copy; use Save the report instead.')); }}>Copy the report</button>
        <button type="button" disabled={!happened.trim()} onClick={() => { void downloadBlob(new Blob([report()], { type: 'text/plain;charset=utf-8' }), `KaiAcademy problem - ${id}.txt`).then((ok) => setStatus(ok ? 'Saved the report to your downloads.' : 'The report was not saved.')); }}>Save the report</button>
        <button type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {status && <p role="status">{status}</p>}
    </section>
  );
}
