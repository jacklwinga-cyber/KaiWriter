/**
 * KaiAcademy learning centre (brief §3): search, continue learning, quick
 * guides, the course plan by level, keyboard shortcuts, and KaiQuality feature
 * health. Everything is bundled and works offline; no AI service is called.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FEATURES, FEATURE_MODULES, type FeatureStatus } from '../../lib/academy/featureRegistry';
import { CENTRES, COURSES, LESSONS, LEVELS, courseById, courseDetails, lessonById, lessonsOfCourse, type Lesson, type Level } from '../../lib/academy/courses';
import { searchAcademy } from '../../lib/academy/academySearch';
import { completeLesson, completedCourses, courseProgress, coverageReport, featureHealth, nextLesson, readProgress, recommendations, resetLesson, type Progress } from '../../lib/academy/progress';
import { clearHistory, readLearner, recordHistory, savePrefs, toggleBookmark, type Learner } from '../../lib/academy/learner';
import { LESSON_STATUSES, LESSON_STATUS_LABEL, lessonStatus } from '../../lib/academy/lessonStatus';
import { SHORTCUTS, shortcutKeysFor } from '../editor/shortcuts/shortcutList';
import { isApplePlatform } from '../../lib/platform';
import { createPracticeDocument, practiceName, type PracticeSpec } from '../../lib/academy/practice';
import { PROJECTS, defectReport, projectById, projectLessons, type Project } from '../../lib/academy/projects';
import { downloadBlob } from '../../lib/exportPlainText';
import { TUTORIALS, tutorialsForLesson, type Tutorial } from '../../lib/academy/tutorials';
import { startTutorial } from '../../lib/academy/startTutorial';
import { openHelp } from '../../lib/academy/help';
import { clearProblems, readProblems } from '../../lib/academy/tour';
import { targetById } from '../../lib/academy/targets';
import { CompletionSummary, LearningPaths } from './LearningPaths';
import { TutorPanel } from './TutorPanel';
import { PATHS, pathRecommendations } from '../../lib/academy/paths';
import './academy.css';

type Tab = 'learn' | 'ask' | 'paths' | 'courses' | 'projects' | 'history' | 'shortcuts' | 'health';
const APP_VERSION = `${import.meta.env.VITE_APP_VERSION ?? 'development'}${import.meta.env.VITE_BUILD_ID ? ` (${import.meta.env.VITE_BUILD_ID})` : ''}`;
const STATUS_LABEL: Record<FeatureStatus, string> = { available: 'Available', experimental: 'Experimental', planned: 'Planned' };

export function AcademyCentre() {
  const navigate = useNavigate();
  // ?ask=<question> opens Ask Kai with the question answered (from Help).
  const [askQ] = useState(() => new URLSearchParams(window.location.search).get('ask')?.slice(0, 600) ?? '');
  const [tab, setTab] = useState<Tab>(askQ ? 'ask' : 'learn');
  const [query, setQuery] = useState('');
  // ?lesson=<id> opens a guide directly, for help links elsewhere in KaiWriter.
  const [open, setOpen] = useState<string | null>(() => { const id = new URLSearchParams(window.location.search).get('lesson'); return id && lessonById(id) ? id : null; });
  const [progress, setProgress] = useState<Progress>(() => readProgress());
  const [learner, setLearner] = useState<Learner>(() => readLearner());
  const results = useMemo(() => searchAcademy(query), [query]);
  const lesson = open ? lessonById(open) : undefined;
  const [openProject, setOpenProject] = useState<string | null>(() => { const id = new URLSearchParams(window.location.search).get('project'); return id && projectById(id) ? id : null; });
  const project = !lesson && openProject ? projectById(openProject) : undefined;

  if (project) return <ProjectView project={project} progress={progress} onOpen={setOpen} onBack={() => setOpenProject(null)} />;
  if (lesson) return <LessonView lesson={lesson} progress={progress} learner={learner} onLearner={setLearner} onDone={(c, t) => { setProgress(completeLesson(lesson.id, c, t)); setLearner(recordHistory(lesson.id, 'finished')); }} onReset={() => setProgress(resetLesson(lesson.id))} onOpen={setOpen} onBack={() => setOpen(null)} />;

  const next = nextLesson(progress);
  const done = LESSONS.filter((l) => progress[l.id]?.done).length;
  const pathRecs = pathRecommendations(progress, learner);
  const recs = recommendations(progress, learner.prefs.length, 4).filter((r) => r.lesson !== next && !pathRecs.some((x) => x.lesson === r.lesson)).slice(0, 3);
  const finishedCourses = completedCourses(progress);
  const lastOpened = learner.history.find((h) => h.event === 'opened' && !progress[h.lesson]?.done)?.lesson;
  const openResult = (kind: string, id: string) => {
    if (kind === 'lesson') { setOpen(id); return; }
    if (kind === 'shortcut') { setTab('shortcuts'); setQuery(''); return; }
    if (kind === 'answer') { openHelp({ answer: id }); return; }
    if (kind === 'rule') { openHelp({ ruleFamily: Number(id.slice(5)) }); return; }
    if (kind === 'tutorial') { startTutorial(id, navigate).catch(() => openHelp({ query: id })); return; }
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
                  <span className={`kw-ac-kind is-${r.kind}`}>{{ lesson: 'Guide', feature: 'Feature', shortcut: 'Shortcut', tutorial: 'Tutorial', answer: 'Answer', rule: 'Proofreading' }[r.kind]}</span>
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
            {([['learn', 'Learn'], ['ask', 'Ask Kai'], ['paths', 'Learning paths'], ['courses', 'All courses'], ['projects', 'Projects'], ['history', 'My learning'], ['shortcuts', 'Keyboard shortcuts'], ['health', 'Feature health']] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          {tab === 'learn' && (
            <div className="kw-ac-learn" role="tabpanel" aria-label="Learn">
              <section className="kw-ac-card kw-ac-continue" aria-label={done ? 'Continue learning' : 'Getting started'}>
                <h3>{done ? 'Continue learning' : 'Getting started'}</h3>
                <p className="kw-ac-muted">{done} of {LESSONS.length} guides finished on this device{finishedCourses.length ? `, and ${finishedCourses.length} whole course${finishedCourses.length === 1 ? '' : 's'}` : ''}.</p>
                {lastOpened && lastOpened !== next && <p><button type="button" className="kw-ac-link" onClick={() => setOpen(lastOpened)}>Back to the guide you last opened: {lessonById(lastOpened)?.title}</button></p>}
                {next ? <button type="button" className="kw-ac-primary" onClick={() => setOpen(next)}>{done ? 'Next' : 'Start'}: {lessonById(next)?.title}</button> : <p>You have finished every guide written so far.</p>}
              </section>
              {pathRecs.length > 0 && (
                <section aria-label="From your learning paths">
                  <h3>From your learning paths</h3>
                  <ul className="kw-ac-grid">
                    {pathRecs.map((r) => (
                      <li key={r.path}><button type="button" className="kw-ac-card" onClick={() => (r.lesson ? setOpen(r.lesson) : setTab('paths'))}><strong>{r.lesson ? lessonById(r.lesson)?.title : PATHS.find((x) => x.id === r.path)?.final?.title}</strong><small>{r.why}</small></button></li>
                    ))}
                  </ul>
                </section>
              )}
              {recs.length > 0 && (
                <section aria-label="Recommended for you">
                  <h3>Recommended for you</h3>
                  <ul className="kw-ac-grid">
                    {recs.map((r) => (
                      <li key={r.lesson}><button type="button" className="kw-ac-card" onClick={() => setOpen(r.lesson)}><strong>{lessonById(r.lesson)?.title}</strong><small>{r.why}</small></button></li>
                    ))}
                  </ul>
                </section>
              )}
              {learner.bookmarks.length > 0 && (
                <section aria-label="Bookmarked guides">
                  <h3>Bookmarked</h3>
                  <div className="kw-ac-chips">{learner.bookmarks.map((id) => <button key={id} type="button" onClick={() => setOpen(id)}>{progress[id]?.done ? '✓ ' : ''}{lessonById(id)?.title}</button>)}</div>
                </section>
              )}
              <section aria-label="Learning centres">
                <h3>Learning centres</h3>
                <ul className="kw-ac-courses">
                  {CENTRES.map((c) => {
                    const ls = c.courses.flatMap((id) => lessonsOfCourse(id)), fin = ls.filter((l) => progress[l.id]?.done).length;
                    return (
                      <li key={c.id} className="kw-ac-card">
                        <strong>{c.title}</strong>
                        <p>{c.summary}</p>
                        <small className="kw-ac-muted">{ls.length} guides in {c.courses.length} courses · {fin} finished</small>
                        <div className="kw-ac-chips">{c.courses.map((id) => { const cp = courseProgress(id, progress); return <button key={id} type="button" disabled={!cp.total} onClick={() => { const first = lessonsOfCourse(id).find((l) => !progress[l.id]?.done) ?? lessonsOfCourse(id)[0]; if (first) setOpen(first.id); }}>{finishedCourses.includes(id) ? '✓ ' : ''}{courseById(id)?.title}{cp.total ? ` (${cp.done}/${cp.total})` : ' (guides to come)'}</button>; })}</div>
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section aria-label="Guided tutorials">
                <h3>Guided tutorials</h3>
                <p className="kw-ac-muted">KaiAcademy points at the real buttons one step at a time and checks that each step worked. Tutorials with a practice document work only in that document, never in yours.</p>
                <ul className="kw-ac-grid">{TUTORIALS.map((t) => <li key={t.id}><TutorialCard tutorial={t} run={learner.tutorials[t.id]} /></li>)}</ul>
              </section>
              <section className="kw-ac-card" aria-label="How you like to learn">
                <h3>How you like to learn</h3>
                <div className="kw-ac-filters">
                  <label>Show first <select value={learner.prefs.style} onChange={(e) => setLearner(savePrefs({ style: e.target.value as Learner['prefs']['style'] }))}><option value="reading">The written steps</option><option value="practice">The hands-on exercise</option></select></label>
                  <label>Suggest <select value={learner.prefs.length} onChange={(e) => setLearner(savePrefs({ length: e.target.value as Learner['prefs']['length'] }))}><option value="any">Short guides and full lessons</option><option value="short">Short quick guides</option><option value="comprehensive">Full lessons</option></select></label>
                </div>
                <p className="kw-ac-muted">Saved on this device. KaiAcademy never starts a tour on its own: it only opens when you choose it.</p>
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
                <p className="kw-ac-muted">More guided tutorials, visual demonstrations, Help buttons on each tool, learning paths, assessments and the optional Kai AI tutor are planned. They are not in KaiWriter yet, so no guide teaches them and there is no setting for them.</p>
              </section>
            </div>
          )}
          {tab === 'ask' && <TutorPanel progress={progress} learner={learner} initialQuestion={askQ} onOpen={setOpen} onPath={() => setTab('paths')} />}
          {tab === 'paths' && <LearningPaths progress={progress} learner={learner} onLearner={setLearner} onOpen={setOpen} />}
          {tab === 'courses' && <CourseList progress={progress} onOpen={setOpen} />}
          {tab === 'projects' && <ProjectList progress={progress} onOpen={setOpenProject} />}
          {tab === 'history' && <History learner={learner} progress={progress} finishedCourses={finishedCourses} onOpen={setOpen} onClear={() => setLearner(clearHistory())} />}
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
                  {ls.length > 0 && <CourseDetails id={c.id} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Starts a guided tutorial. It is withheld when a feature it needs is not available. */
function TutorialCard({ tutorial: t, run, inline }: { tutorial: Tutorial; run?: Learner['tutorials'][string]; inline?: boolean }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const blocked = t.featureIds.map((id) => FEATURES.find((f) => f.id === id)).filter((f) => !f || f.status === 'planned' || f.unavailable);
  const start = () => { setError(''); startTutorial(t.id, navigate).catch((e) => setError(e instanceof Error ? e.message : 'The tutorial could not start.')); };
  return (
    <div className={`kw-ac-card kw-ac-tutorial${inline ? ' is-inline' : ''}`} aria-label={`Guided tutorial: ${t.title}`} role="group">
      <strong>{inline ? 'Guide me in the app' : t.title}</strong>
      <small className="kw-ac-muted">{t.steps.length} steps · {t.practice ? 'in a new practice document' : t.note ?? ''}</small>
      {run && <small>{run.completed ? `✓ Completed ${new Date(run.at).toLocaleDateString('en-GB')}: all ${run.total} steps carried out.` : `Last run: ${run.done} of ${run.total} steps carried out, ${run.skipped} skipped.`}</small>}
      {blocked.length ? <p className="kw-ac-note">Not available: it needs {blocked.map((f) => f?.name ?? 'a feature that is not in KaiWriter').join(', ')}.</p>
        : <button type="button" className="kw-ac-primary" onClick={start}>{inline ? `Start: ${t.title}` : run ? 'Start again' : 'Start'}</button>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function TutorialProblems() {
  const [list, setList] = useState(() => readProblems());
  if (!list.length) return null;
  return (
    <section aria-label="Tutorial problems" className="kw-ac-card">
      <h3>Problems found by guided tutorials ({list.length})</h3>
      <p className="kw-ac-muted">A tutorial could not find a control it needed. Each one may be a problem in KaiWriter. Kept on this device only.</p>
      <ul>{list.map((p) => <li key={`${p.tutorial}-${p.step}-${p.at}`}><b>{TUTORIALS.find((t) => t.id === p.tutorial)?.title ?? p.tutorial}</b>, step “{p.step}”: {p.reason} ({targetById(p.target)?.name ?? p.target}, KaiWriter {p.appVersion}, {new Date(p.at).toLocaleString('en-GB')})</li>)}</ul>
      <button type="button" onClick={() => { clearProblems(); setList([]); }}>Clear this list</button>
    </section>
  );
}

function CourseDetails({ id }: { id: string }) {
  const d = courseDetails(id);
  const fname = (f: string) => FEATURES.find((x) => x.id === f)?.name ?? f;
  return (
    <details className="kw-ac-details">
      <summary>About this course</summary>
      <dl>
        <dt>Time</dt><dd>About {d.minutes} minutes in all</dd>
        <dt>Know first</dt><dd>{d.before.length ? d.before.map((p) => lessonById(p)?.title).join('; ') : 'Nothing: you can start here.'}</dd>
        <dt>You will learn to</dt><dd><ul>{d.objectives.map((o) => <li key={o}>{o}</li>)}</ul></dd>
        <dt>KaiWriter features used</dt><dd>{d.features.map(fname).join(', ')}</dd>
        {d.needs.length > 0 && <><dt>You will need</dt><dd>{d.needs.join(' ')}</dd></>}
        <dt>Checked against</dt><dd>KaiWriter {d.versions.join(', ')}</dd>
        <dt>To finish it</dt><dd>{d.completion}</dd>
      </dl>
    </details>
  );
}

function History({ learner, progress, finishedCourses, onOpen, onClear }: { learner: Learner; progress: Progress; finishedCourses: string[]; onOpen: (id: string) => void; onClear: () => void }) {
  const finished = LESSONS.filter((l) => progress[l.id]?.done).sort((a, b) => progress[b.id]!.at - progress[a.id]!.at);
  const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <div role="tabpanel" aria-label="My learning" className="kw-ac-learn">
      <p className="kw-ac-muted">Only what you did on this device: guides you opened, finished or bookmarked. It is kept in this workspace and included in your backups. Nothing is sent anywhere.</p>
      <section aria-label="My learning paths">
        <h3>Learning paths</h3>
        {Object.keys(learner.paths).length ? <ul>{PATHS.filter((p) => learner.paths[p.id]).map((p) => { const r = learner.paths[p.id]!; const last = r.attempts[r.attempts.length - 1]; return <li key={p.id}>{p.title}{last ? <small className="kw-ac-muted"> · last project check {last.passed} of {last.total}</small> : null}</li>; })}</ul> : <p className="kw-ac-muted">None started. Start one on the Learning paths tab.</p>}
      </section>
      <section aria-label="Completed courses">
        <h3>Completed courses</h3>
        {finishedCourses.length ? <ul>{finishedCourses.map((id) => <li key={id}>{courseById(id)?.title}</li>)}</ul> : <p className="kw-ac-muted">None yet. A course is complete when every guide in it is finished.</p>}
      </section>
      <section aria-label="Finished guides">
        <h3>Finished guides ({finished.length})</h3>
        {finished.length ? <ul>{finished.map((l) => <li key={l.id}><button type="button" className="kw-ac-link" onClick={() => onOpen(l.id)}>{l.title}</button> <small className="kw-ac-muted">{when(progress[l.id]!.at)}{progress[l.id]!.checkTotal ? ` · ${progress[l.id]!.checkCorrect} of ${progress[l.id]!.checkTotal} check questions right` : ''}</small></li>)}</ul> : <p className="kw-ac-muted">None yet.</p>}
      </section>
      <section aria-label="Learning history">
        <h3>Learning history</h3>
        {learner.history.length ? (
          <>
            <ul>{learner.history.slice(0, 50).map((h) => <li key={`${h.lesson}-${h.at}-${h.event}`}><small className="kw-ac-muted">{when(h.at)}</small> {h.event === 'finished' ? 'Finished' : 'Opened'} <button type="button" className="kw-ac-link" onClick={() => onOpen(h.lesson)}>{lessonById(h.lesson)?.title}</button></li>)}</ul>
            <button type="button" onClick={onClear}>Clear learning history</button>
            <p className="kw-ac-muted">Clearing the history keeps your finished guides and bookmarks.</p>
          </>
        ) : <p className="kw-ac-muted">Nothing yet.</p>}
      </section>
      <CompletionSummary progress={progress} learner={learner} />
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
      <GuideStatus />
      <TutorialProblems />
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

function GuideStatus() {
  const all = LESSONS.map((l) => ({ l, ...lessonStatus(l, import.meta.env.VITE_APP_VERSION) }));
  const attention = all.filter((x) => x.status !== 'verified');
  return (
    <section aria-label="Guide status" className="kw-ac-card">
      <h3>Guide status</h3>
      <ul className="kw-ac-stats">{LESSON_STATUSES.map((st) => <li key={st}><strong>{all.filter((x) => x.status === st).length}</strong> {LESSON_STATUS_LABEL[st].toLowerCase()}</li>)}</ul>
      <p className="kw-ac-muted">Worked out from the app, not set by hand. <b>Verified</b>: checked against this version, and every feature it teaches is available and has automated tests. <b>Requires review</b>: checked against another version, or a feature it teaches has no tests.</p>
      {attention.length > 0 && <details><summary>Guides that are not verified ({attention.length})</summary><ul>{attention.map((x) => <li key={x.l.id}><b>{x.l.title}</b> ({LESSON_STATUS_LABEL[x.status]}): {x.reasons.join(' ')}</li>)}</ul></details>}
    </section>
  );
}

function LessonView({ lesson: l, progress, learner, onLearner, onDone, onReset, onOpen, onBack }: { lesson: Lesson; progress: Progress; learner: Learner; onLearner: (l: Learner) => void; onDone: (correct: number, total: number) => void; onReset: () => void; onOpen: (id: string) => void; onBack: () => void }) {
  const mac = isApplePlatform();
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const checked = Object.keys(answers).length === l.check.length;
  const correct = l.check.filter((q, i) => answers[i] === q.answer).length;
  const finished = progress[l.id]?.done;
  const feats = l.featureIds.map((id) => FEATURES.find((f) => f.id === id)).filter(Boolean);
  const st = lessonStatus(l, import.meta.env.VITE_APP_VERSION);
  const marked = learner.bookmarks.includes(l.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onLearner(recordHistory(l.id, 'opened')); }, [l.id]);
  const practiceFirst = learner.prefs.style === 'practice';
  const tryIt = <section aria-label="Try it"><h3>Try it</h3><p>{l.exercise}</p><p><b>What you should see:</b> {l.expected}</p>{l.practice ? <PracticeButton item={l} /> : <p className="kw-ac-muted">Practise in a new document, not in an important file.</p>}</section>;
  return (
    <article className="kw-ac kw-ac-lesson" aria-labelledby="kw-ac-lesson-title">
      <button type="button" className="kw-ac-back" onClick={onBack}>← KaiAcademy</button>
      <header>
        <p className="kw-ac-muted">{courseById(l.courseId)?.title} · {LEVELS[l.level].name} · about {l.minutes} minutes</p>
        <h2 id="kw-ac-lesson-title">{l.title}</h2>
        <p className="kw-ac-lesson-tools">
          <span className={`kw-ac-status is-${st.status}`} title={st.reasons.join(' ')}>{LESSON_STATUS_LABEL[st.status]}</span>
          <button type="button" aria-pressed={marked} onClick={() => onLearner(toggleBookmark(l.id))}>{marked ? '★ Bookmarked' : '☆ Bookmark'}</button>
        </p>
        {st.status !== 'verified' && st.status !== 'experimental' && <p className="kw-ac-note">{st.reasons.join(' ')}</p>}
        <p><b>You will be able to:</b> {l.objective}</p>
        {l.prerequisites.length > 0 && <p><b>Before you start:</b> {l.prerequisites.map((p) => <button key={p} type="button" className="kw-ac-link" onClick={() => onOpen(p)}>{lessonById(p)?.title}</button>)}</p>}
        {l.needs.length > 0 && <p className="kw-ac-note"><b>You will need:</b> {l.needs.join(' ')}</p>}
        {feats.some((f) => f!.status === 'experimental') && <p className="kw-ac-note">This uses an experimental feature: {feats.filter((f) => f!.status === 'experimental').map((f) => `${f!.name}. ${f!.limits}`).join(' ')}</p>}
      </header>
      <section aria-label="What it does"><h3>What it does</h3><p>{l.explanation}</p></section>
      {tutorialsForLesson(l.id).map((t) => <TutorialCard key={t.id} tutorial={t} run={learner.tutorials[t.id]} inline />)}
      {practiceFirst && tryIt}
      <section aria-label="Steps"><h3>Steps</h3><ol className="kw-ac-steps">{l.steps.map((s, i) => <li key={i}>{mac && s.mac ? s.mac : s.text}</li>)}</ol></section>
      <section aria-label="Example"><h3>Example</h3><p>{l.example} <i>(example data)</i></p></section>
      {!practiceFirst && tryIt}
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
