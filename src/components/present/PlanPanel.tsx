/**
 * Start a presentation from an idea or from a document. The plan (outline) is made on this device;
 * optionally an AI service with the person's own key can plan it instead. Either way the outline is
 * shown for review and editing before any slides are made, and the source document is only read.
 */
import { useEffect, useState } from 'react';
import { listDocuments, getDocument, type StoredDocument } from '../../lib/documentStore';
import { AI_MAX_SLIDES, outlineMessage, requestOutline } from '../../lib/present/aiPresent';
import { presentationFromOutline } from '../../lib/present/generate';
import { THEMES } from '../../lib/present/layouts';
import type { Presentation, SlideSize } from '../../lib/present/model';
import { CONVERT_MODES, documentBlocks, outlineFromBrief, outlineFromDocument, readBrief, type ConvertMode, type Outline } from '../../lib/present/outline';
import type { TextNode } from '../../lib/design/model';
import { AiAssist } from '../brand/AiAssist';
import { AiUsageBox } from './AiUsageBox';
import { OutlineEditor } from './OutlineEditor';
import { KaiHubSources } from './KaiHubSources';
import { presentationFromQuote } from '../../lib/present/kaihub';
import { newStory, type Story } from '../../lib/present/story';
import { presentationFromStory } from '../../lib/present/storySync';
import { StoryBoard, StoryForm } from './StoryStudio';

interface Plan { outline: Outline; from: 'idea' | 'ai' | 'document' | 'quote' | 'notes'; source: string; figures?: Record<string, string[]> }

export function PlanPanel({ size, fit, onCreate, convertDocId }: { size: SlideSize; fit: (n: TextNode) => TextNode; onCreate: (p: Presentation) => void; convertDocId?: string | null }) {
  const [tab, setTab] = useState<'story' | 'idea' | 'document' | 'kaihub'>(convertDocId ? 'document' : 'story');
  const [story, setStory] = useState<Story | null>(null);
  const [brief, setBrief] = useState('');
  const [docs, setDocs] = useState<StoredDocument[] | null>(null);
  const [docId, setDocId] = useState(convertDocId ?? '');
  const [file, setFile] = useState<{ name: string; content: string } | null>(null);
  const [mode, setMode] = useState<ConvertMode>('client');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [theme, setTheme] = useState(THEMES[0].id);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (tab !== 'document' || docs) return;
    listDocuments().then((d) => setDocs(d.filter((x) => !x.deletedAt)), () => setDocs([]));
  }, [tab, docs]);

  const planIdea = () => {
    if (!brief.trim()) { setMsg('Describe the presentation first.'); return; }
    setPlan({ outline: outlineFromBrief(brief), from: 'idea', source: brief });
    setMsg('');
  };
  const planDocument = async () => {
    setBusy(true); setMsg('');
    try {
      let name = file?.name ?? '', content = file?.content ?? '';
      if (!file) {
        const d = docId ? await getDocument(docId) : null;
        if (!d) { setMsg('Choose a document or a file first.'); return; }
        name = d.name; content = d.content;
      }
      const blocks = documentBlocks(content);
      if (!blocks.length) { setMsg('That document has no text to turn into slides.'); return; }
      setPlan({ outline: outlineFromDocument(blocks, name, mode), from: 'document', source: name });
    } catch (e) { setMsg(e instanceof Error ? e.message : 'That document could not be read.'); } finally { setBusy(false); }
  };
  const readFile = async (f: File) => {
    setBusy(true); setMsg(`Reading ${f.name}…`);
    try {
      const { importDocumentFile } = await import('../../lib/importDocument');
      const r = await importDocumentFile(f);
      setFile({ name: f.name, content: r.content }); setDocId(''); setMsg(`Read ${f.name}. The file itself is not changed.`);
    } catch (e) { setMsg(e instanceof Error ? e.message : 'That file could not be read.'); } finally { setBusy(false); }
  };
  const create = () => {
    if (!plan) return;
    const th = THEMES.find((t) => t.id === theme) ?? THEMES[0];
    if (plan.figures) { onCreate(presentationFromQuote(plan.outline, plan.figures, plan.source, size, { fit, theme: th })); return; }
    onCreate(presentationFromOutline(plan.outline, size, { fit, theme: th, name: plan.outline.title, ...(plan.from === 'ai' ? { checkAgainst: plan.source } : {}) }));
  };
  const wanted = readBrief(brief).slideCount || 8;

  return (
    <div className="kw-kp-plan">
      <h3>Plan a presentation</h3>
      <div className="kw-ds-tabs" role="tablist" aria-label="Plan from">
        <button type="button" role="tab" aria-selected={tab === 'story'} onClick={() => setTab('story')}>Story Studio</button>
        <button type="button" role="tab" aria-selected={tab === 'idea'} onClick={() => setTab('idea')}>From an idea</button>
        <button type="button" role="tab" aria-selected={tab === 'document'} onClick={() => setTab('document')}>From a document</button>
        <button type="button" role="tab" aria-selected={tab === 'kaihub'} onClick={() => setTab('kaihub')}>From KaiHub apps</button>
      </div>
      {tab === 'story' ? (
        <div className="kw-kp-plan-body">
          {!story ? (
            <>
              <p className="kw-ds-hint">Plan the message first: who it is for, what they should remember and do. KaiPresent suggests a storyline for that kind of talk, on this device.</p>
              <StoryForm onBuild={(a) => setStory(newStory(a))} />
            </>
          ) : (
            <>
              <div className="kw-kp-row">
                <label>Theme<select value={theme} onChange={(e) => setTheme(e.target.value)}>{THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
                <button type="button" onClick={() => setStory(null)}>Start over</button>
              </div>
              <StoryBoard story={story} change={setStory} actionLabel={`Make ${story.cards.length} slides`}
                action={() => onCreate(presentationFromStory(story, size, { fit, theme: THEMES.find((t) => t.id === theme) ?? THEMES[0] }))} />
            </>
          )}
        </div>
      ) : tab === 'kaihub' ? (
        <KaiHubSources status={setMsg} onPlan={(outline, from, source, figures) => setPlan({ outline, from, source, figures })} />
      ) : tab === 'idea' ? (
        <div className="kw-kp-plan-body">
          <label>Describe the presentation
            <textarea rows={3} maxLength={2000} value={brief} onChange={(e) => setBrief(e.target.value)}
              placeholder="For example: an eight-slide client presentation for a bathroom renovation, showing the existing bathroom, proposed design, materials, scope of work, timeline and quotation." />
          </label>
          <div className="kw-kp-row">
            <button type="button" className="kw-ds-primary" onClick={planIdea}>Plan the slides</button>
          </div>
          <p className="kw-ds-hint">Planned on this device from your words: slide titles from what you list, and [bracketed] placeholders where your own details go. KaiPresent never makes up prices, dates or results.</p>
          <AiAssist summary="Or plan it with AI, using your own key (optional)"
            intro="An AI service can write a fuller first draft from your description. Only the text under “What will be sent” is sent, and only when you press the button."
            sent={[['What will be sent', brief.trim() ? outlineMessage(brief, wanted) : '(nothing yet: describe the presentation above)']]}
            actionLabel={(a) => `Plan with ${a}`}
            blocked={!brief.trim() ? 'Describe the presentation first.' : ''}
            run={async (provider, signal) => {
              try {
                const o = await requestOutline(provider, brief, Math.min(AI_MAX_SLIDES, wanted), { signal });
                setPlan({ outline: o, from: 'ai', source: brief });
                return `${o.fromCache ? 'Reused the earlier answer: ' : ''}planned ${o.slides.length} slides. Review them below; figures the AI added that weren’t in your description will be listed for checking.`;
              } finally { setTick((t) => t + 1); }
            }}>
            <AiUsageBox tick={tick} />
          </AiAssist>
        </div>
      ) : (
        <div className="kw-kp-plan-body">
          <label>Document
            <select value={file ? '' : docId} onChange={(e) => { setDocId(e.target.value); setFile(null); }}>
              <option value="">{docs === null ? 'Loading…' : docs.length ? 'Choose a document' : 'No documents yet'}</option>
              {(docs ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <label className="kw-ds-filebtn">Or choose a file…
            <input type="file" aria-label="Choose a document file to convert" accept=".docx,.doc,.odt,.rtf,.pdf,.md,.markdown,.txt,.html,.htm,.csv,.xlsx,.xls,.ods"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readFile(f); }} />
          </label>
          {file && <p className="kw-ds-hint">Using {file.name}.</p>}
          <label>Kind of presentation
            <select value={mode} onChange={(e) => setMode(e.target.value as ConvertMode)}>
              {CONVERT_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <p className="kw-ds-hint">{CONVERT_MODES.find((m) => m.id === mode)?.hint}. Points come from the document’s own headings, lists and first sentences; its tables, pictures and full text (in the speaker notes) come along. The document is not changed.</p>
          <button type="button" className="kw-ds-primary" disabled={busy} onClick={() => void planDocument()}>Plan the slides</button>
        </div>
      )}
      {msg && <p className="kw-kp-status" role="status">{msg}</p>}
      {plan && tab !== 'story' && (
        <div className="kw-kp-plan-review" aria-label="Review the plan">
          <h3>Review the plan</h3>
          <p className="kw-ds-hint">{plan.from === 'ai' ? 'Planned by AI. Check every fact before presenting.' : plan.from === 'quote' ? `Planned from ${plan.source}. Prices are the quotation’s own figures; if you change one, the Check tab will list it.` : plan.from === 'notes' ? `Planned from ${plan.source}.` : plan.from === 'document' ? `Planned from ${plan.source}.` : 'Planned on this device.'} Change anything, then make the slides. Every slide stays editable.</p>
          <OutlineEditor outline={plan.outline} change={(o) => setPlan({ ...plan, outline: o })} />
          <div className="kw-kp-row">
            <label>Theme<select value={theme} onChange={(e) => setTheme(e.target.value)}>{THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
            <button type="button" className="kw-kp-create" onClick={create}>Make {plan.outline.slides.length} slides</button>
            <button type="button" onClick={() => setPlan(null)}>Discard plan</button>
          </div>
        </div>
      )}
    </div>
  );
}
