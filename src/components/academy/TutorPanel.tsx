/**
 * KaiAcademy 2.0, Milestone 6: Ask Kai, the tutor.
 *
 * Every answer comes first from KaiAcademy on this device. The optional AI part is off until
 * the person turns it on and turns off "KaiAcademy only"; then each request still needs their
 * own key and a tick, and shows exactly what will be sent.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { lessonById } from '../../lib/academy/courses';
import { tutorialById } from '../../lib/academy/tutorials';
import { startTutorial } from '../../lib/academy/startTutorial';
import { PATHS, pathState } from '../../lib/academy/paths';
import type { Learner } from '../../lib/academy/learner';
import type { Progress } from '../../lib/academy/progress';
import {
  TUTOR_GOALS, TUTOR_MODES, MAX_QUESTION, MAX_OWN_TEXT, coachDesign, deleteConversation, describeDesign, explainWriting, localAnswer, pathsForGoals,
  readTutor, recordTurn, requestTutor, saveTutor, summariseDesign, tutorMessage, type DesignSummary, type TutorAnswer, type TutorMode, type TutorRequest, type WritingExplanation,
} from '../../lib/academy/tutor';
import { listSavedDesigns } from '../../lib/design/designStore';
import { AiAssist } from '../brand/AiAssist';
import { AiUsageBox } from '../present/AiUsageBox';
import { answerWord, parseWordQuestion, type WordHelp } from '../../lib/academy/wordHelp';
import { offlineDocumentIssues } from '../../lib/offlineDocument';
import { lookUp } from '../../lib/thesaurus';
import { loadEditorPreferences } from '../../lib/editorPreferences';

/** Spelling, meanings and other words for one word, on this device. */
async function wordHelpFor(q: string): Promise<WordHelp | null> {
  const parsed = parseWordQuestion(q);
  if (!parsed) return null;
  const language = loadEditorPreferences().localeId.startsWith('en-US') ? 'en-US' : 'en-GB';
  return answerWord(parsed, { language, lookUp, check: (text, lang) => offlineDocumentIssues(text, lang, { includeSuggestions: true }) });
}

const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const flatten = (a: TutorAnswer) => [...a.answer, ...a.steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');

export function TutorPanel({ progress, learner, initialQuestion, onOpen, onPath }: { progress: Progress; learner: Learner; initialQuestion?: string; onOpen: (lesson: string) => void; onPath: () => void }) {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(() => readTutor());
  const [mode, setMode] = useState<TutorMode>('personal');
  const [question, setQuestion] = useState(initialQuestion ?? '');
  const [local, setLocal] = useState<TutorAnswer | null>(() => (initialQuestion?.trim() ? localAnswer(initialQuestion, 'personal', readTutor().level) : null));
  const [ai, setAi] = useState<TutorAnswer | null>(null);
  const [withContext, setWithContext] = useState(false);
  const [ownText, setOwnText] = useState('');
  const [writing, setWriting] = useState<WritingExplanation[] | null>(null);
  const [designs, setDesigns] = useState<{ id: string; name: string }[] | null>(null);
  const [designId, setDesignId] = useState('');
  const [design, setDesign] = useState<DesignSummary | null>(null);
  const [tick, setTick] = useState(0);
  const [word, setWord] = useState<WordHelp | null>(null);
  const [wordError, setWordError] = useState('');

  const ask = (q = question) => {
    if (!q.trim()) return;
    const a = localAnswer(q, mode, settings.level);
    setLocal(a); setAi(null); setWord(null); setWordError('');
    void wordHelpFor(q).then(setWord).catch(() => setWordError('The dictionary on this device could not be opened just now. Try again in a moment.'));
    setSettings(recordTurn({ mode, question: q, answer: flatten(a), source: 'kaiacademy' }));
  };
  // A question passed in from Help is answered straight away, on this device, and kept in the history once.
  const recorded = useRef(false);
  useEffect(() => {
    if (recorded.current || !initialQuestion?.trim() || !local) return;
    recorded.current = true;
    recordTurn({ mode: 'personal', question: initialQuestion, answer: flatten(local), source: 'kaiacademy' });
  }, [initialQuestion, local]);
  useEffect(() => {
    if (mode !== 'creative' || designs) return;
    listSavedDesigns().then((d) => setDesigns(d.map((x) => ({ id: x.id, name: x.name })))).catch(() => setDesigns([]));
  }, [mode, designs]);

  const last = learner.history[0] ? lessonById(learner.history[0].lesson) : undefined;
  const started = PATHS.filter((p) => learner.paths[p.id]);
  const context = [
    last ? `last guide opened: “${last.title}”` : '',
    started.length ? `learning paths: ${started.map((p) => { const s = pathState(p, progress, learner); return `${p.title} (${s.done} of ${s.total} guides)`; }).join(', ')}` : '',
    settings.goals.length ? `chosen goals: ${settings.goals.map((g) => TUTOR_GOALS.find((x) => x.id === g)!.label).join(', ')}` : '',
    design ? `design being reviewed: ${describeDesign(design)}` : '',
  ].filter(Boolean).join('; ');
  const req: TutorRequest = { question: question.trim(), mode, level: settings.level, context: withContext && context ? context : undefined, ownText: ownText.trim() || undefined };
  const online = settings.aiEnabled && !settings.localOnly;
  const goalPaths = pathsForGoals(settings.goals);

  return (
    <div role="tabpanel" aria-label="Ask Kai" className="kw-ac-learn">
      <p className="kw-ac-muted">Ask about anything in KaiWriter. Answers come from KaiAcademy’s checked guides on this device{online ? '; you can also ask an AI service, with your own key, one question at a time' : ', with no internet connection and no AI service'}.</p>
      <p role="note" className={`kw-ac-online ${online ? 'is-on' : 'is-off'}`} aria-label="Online processing">{online ? 'AI tutor on: a question is sent only when you tick the box and press Ask.' : 'On this device only: nothing is sent anywhere.'}</p>

      <div className="kw-ac-row">
        <label>Mode
          <select value={mode} onChange={(e) => { setMode(e.target.value as TutorMode); setLocal(null); setAi(null); }} aria-label="Tutor mode">
            {TUTOR_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
        <label>Explain for
          <select value={settings.level} onChange={(e) => setSettings(saveTutor({ level: e.target.value as 'beginner' | 'confident' }))} aria-label="Explain for">
            <option value="beginner">A beginner: fuller explanations</option>
            <option value="confident">A confident user: just the steps</option>
          </select>
        </label>
      </div>
      <p className="kw-ac-muted">{TUTOR_MODES.find((m) => m.id === mode)!.about}</p>

      <form className="kw-ac-row" onSubmit={(e) => { e.preventDefault(); ask(); }}>
        <input type="text" value={question} maxLength={MAX_QUESTION} onChange={(e) => setQuestion(e.target.value)} placeholder="For example: how do I make a gold gradient?" aria-label="Your question" style={{ flex: 1, minWidth: 220 }} />
        <button type="submit" className="kw-ac-primary" disabled={!question.trim()}>Ask Kai</button>
      </form>

      {word && (
        <section aria-label="Word help" className="kw-ac-card" aria-live="polite">
          <h4 style={{ margin: '0 0 4px' }}>“{word.question.word}”</h4>
          {word.lines.map((l, i) => <p key={i} style={{ margin: '2px 0' }}>{l}</p>)}
          <p className="kw-ac-muted" style={{ margin: '4px 0 0' }}>From {word.source}. Nothing was sent anywhere.</p>
        </section>
      )}
      {wordError && <p className="kw-ac-note" role="alert">{wordError}</p>}
      {local && <AnswerView a={local} heading="From KaiAcademy" onOpen={onOpen} onTutorial={(id) => void startTutorial(id, navigate)} />}

      {mode === 'writing' && (
        <section aria-label="Explain my writing" className="kw-ac-card">
          <h4>Explain a sentence</h4>
          <p className="kw-ac-muted">Paste a sentence and KaiProofread, on this device, says what it would change and why.</p>
          <textarea value={ownText} maxLength={MAX_OWN_TEXT} rows={3} onChange={(e) => setOwnText(e.target.value)} aria-label="Sentence to explain" />
          <button type="button" disabled={!ownText.trim()} onClick={() => void explainWriting(ownText).then(setWriting)}>Explain</button>
          {writing && (writing.length ? (
            <ul className="kw-ac-checks">{writing.map((w, i) => (
              <li key={i}><strong>“{w.original}”</strong>{w.suggestions.length ? ` → ${w.suggestions.join(' / ')}` : ''}<p>{w.name}: {w.rule} {w.necessity === 'style' ? '(a style suggestion: your choice)' : '(a correction)'}{' '}<button type="button" className="kw-ac-link" onClick={() => onOpen(w.lesson)}>Guide: {lessonById(w.lesson)?.title}</button></p></li>
            ))}</ul>
          ) : <p role="status">KaiProofread found nothing to change in this text.</p>)}
        </section>
      )}

      {mode === 'creative' && (
        <section aria-label="Review a design" className="kw-ac-card">
          <h4>Review a design</h4>
          <p className="kw-ac-muted">Looks at how a KaiStudio design is built: colours, typefaces, layers and groups. The design is only read, never changed.</p>
          <label className="kw-ac-row">Design
            <select value={designId} onChange={(e) => setDesignId(e.target.value)} aria-label="Design to review">
              <option value="">{designs === null ? 'Loading…' : designs.length ? 'Choose…' : 'None saved yet'}</option>
              {(designs ?? []).map((d) => <option key={d.id} value={d.id}>{d.name || 'Untitled'}</option>)}
            </select>
          </label>
          <button type="button" disabled={!designId} onClick={() => void listSavedDesigns().then((all) => { const d = all.find((x) => x.id === designId); if (d) setDesign(summariseDesign(d)); })}>Review</button>
          {design && <>
            <p className="kw-ac-muted">{describeDesign(design)}</p>
            <ul className="kw-ac-checks">{coachDesign(design).map((c) => <li key={c.point}>{c.point} <button type="button" className="kw-ac-link" onClick={() => onOpen(c.lesson)}>Guide: {lessonById(c.lesson)?.title}</button></li>)}</ul>
            <p className="kw-ac-muted">Whether it is beautiful, and whether it says what you want, is for you to judge.</p>
          </>}
        </section>
      )}

      {online && question.trim() && (
        <AiAssist summary="Ask an AI service as well"
          intro="Your question goes, with the KaiAcademy guides that match it, to the service you choose, only when you press the button. The answer is checked: it can only point to guides and tutorials that exist."
          sent={[['What will be sent', tutorMessage(req)]]}
          actionLabel={(a) => `Ask ${a}`}
          blocked={!req.question ? 'Type a question first.' : ''}
          run={async (provider, signal) => {
            try {
              const a = await requestTutor(provider, req, { signal });
              setAi(a);
              setSettings(recordTurn({ mode, question: req.question, answer: flatten(a), source: 'ai', provider }));
              return `${a.fromCache ? 'Reused the earlier answer. ' : ''}The answer is below.`;
            } finally { setTick((t) => t + 1); }
          }}>
          {context && <label className="kw-brand-check"><input type="checkbox" checked={withContext} onChange={(e) => setWithContext(e.target.checked)} />Include my learning context ({context.length > 120 ? `${context.slice(0, 120)}…` : context})</label>}
          {mode !== 'writing' && <label>Text of your own to include (optional)<textarea value={ownText} maxLength={MAX_OWN_TEXT} rows={2} onChange={(e) => setOwnText(e.target.value)} aria-label="Text of your own to include" /></label>}
          <p className="kw-ds-hint">Nothing from your documents, designs or photos is sent unless you put it in this box yourself.</p>
          <details><summary>See everything that will be sent</summary><pre className="kw-ac-sent" aria-label="Everything that will be sent">{tutorMessage(req)}</pre></details>
        </AiAssist>
      )}
      {ai && <AnswerView a={ai} heading="From the AI service (check it against the guides)" onOpen={onOpen} onTutorial={(id) => void startTutorial(id, navigate)} />}

      <section aria-label="My goals" className="kw-ac-card">
        <h4>My goals</h4>
        <p className="kw-ac-muted">Choose what you want to learn and Kai suggests learning paths. Only what you tick is used.</p>
        <div className="kw-ac-row">
          {TUTOR_GOALS.map((g) => (
            <label key={g.id} className="kw-brand-check"><input type="checkbox" checked={settings.goals.includes(g.id)} onChange={(e) => setSettings(saveTutor({ goals: e.target.checked ? [...settings.goals, g.id] : settings.goals.filter((x) => x !== g.id) }))} />{g.label}</label>
          ))}
        </div>
        {goalPaths.length > 0 && <p>Suggested paths: {goalPaths.map((id) => PATHS.find((p) => p.id === id)!.title).join(', ')}. <button type="button" className="kw-ac-link" onClick={onPath}>Open learning paths</button></p>}
        {settings.goals.includes('pdf') && <p className="kw-ac-muted">There is no PDF learning path yet; the PDF guides are in the Reading course.</p>}
      </section>

      <section aria-label="Tutor settings" className="kw-ac-card">
        <h4>Tutor settings</h4>
        <label className="kw-brand-check"><input type="checkbox" checked={settings.aiEnabled} onChange={(e) => setSettings(saveTutor({ aiEnabled: e.target.checked }))} />Use the AI tutor as well (optional)</label>
        <label className="kw-brand-check"><input type="checkbox" checked={settings.localOnly} disabled={!settings.aiEnabled} onChange={(e) => setSettings(saveTutor({ localOnly: e.target.checked }))} />KaiAcademy only: never offer to send a question</label>
        {settings.aiEnabled && <p className="kw-ac-muted">The AI tutor uses your own Anthropic or OpenAI key, added for this tab only, and the same daily limit as KaiWriter’s other AI help.</p>}
        {settings.aiEnabled && <AiUsageBox tick={tick} />}
        <label className="kw-brand-check"><input type="checkbox" checked={settings.keepHistory} onChange={(e) => setSettings(saveTutor({ keepHistory: e.target.checked }))} />Keep my questions and answers on this device</label>
        {settings.history.length > 0 && (
          <details>
            <summary>Conversation ({settings.history.length})</summary>
            <ul>{settings.history.map((t) => <li key={t.at}><small className="kw-ac-muted">{when(t.at)} · {t.source === 'ai' ? 'AI service' : 'KaiAcademy'}</small> <strong>{t.question}</strong></li>)}</ul>
          </details>
        )}
        <button type="button" disabled={!settings.history.length} onClick={() => setSettings(deleteConversation())}>Delete conversation</button>
      </section>
    </div>
  );
}

function AnswerView({ a, heading, onOpen, onTutorial }: { a: TutorAnswer; heading: string; onOpen: (id: string) => void; onTutorial: (id: string) => void }) {
  const t = a.tutorial ? tutorialById(a.tutorial) : undefined;
  return (
    <section aria-label={heading} className="kw-ac-card" role="region">
      <h4>{heading}</h4>
      {a.answer.map((p) => <p key={p}>{p}</p>)}
      {a.steps.length > 0 && <ol>{a.steps.map((s, i) => <li key={`${i}-${s}`}>{s}</li>)}</ol>}
      {a.warnings.map((w) => <p key={w} role="alert">{w}</p>)}
      {a.uncertain && a.source === 'ai' && <p className="kw-ac-muted">The AI was not sure. Check the guides below.</p>}
      {t && <p><button type="button" className="kw-ac-primary" onClick={() => onTutorial(t.id)}>Guide me: {t.title}</button></p>}
      {a.lessons.length > 0 && <p>Guides: {a.lessons.map((id, i) => <span key={id}>{i ? ' · ' : ''}<button type="button" className="kw-ac-link" onClick={() => onOpen(id)}>{lessonById(id)?.title}</button></span>)}</p>}
    </section>
  );
}
