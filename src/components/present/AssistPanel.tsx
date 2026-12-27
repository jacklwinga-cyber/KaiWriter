/**
 * Kai AI help for the current slide, in three clearly separate layers:
 * 1. On this device (always available): notes from the slide, a layout suggestion, splitting a
 *    crowded slide, a summary slide.
 * 2. Kai AI's own service: not available for KaiPresent yet, and said so plainly.
 * 3. An AI service with the person's own key (optional): rewrite, shorten, translate and more.
 * Every change is previewed first; accepting it is one undoable edit.
 */
import { useState } from 'react';
import type { Artboard, TextNode } from '../../lib/design/model';
import { remapRuns } from '../../lib/design/richText';
import { AUDIENCES, audienceById } from '../../lib/present/story';
import { requestSlideHelp, SLIDE_ACTIONS, slideMessage, type SlideAction, type SlideReply, type SlideRequest } from '../../lib/present/aiPresent';
import { unverifiedFigures } from '../../lib/present/aiUsage';
import { changeLayout, LAYOUTS } from '../../lib/present/layouts';
import { metaOf, SlideLimitError, updateSlideMeta, type Presentation } from '../../lib/present/model';
import { conclusionFromSlides, notesFromSlide, splitSlide, suggestLayout } from '../../lib/present/slideTools';
import { AiAssist } from '../brand/AiAssist';
import { AiUsageBox } from './AiUsageBox';

const isText = (n: { type: string }): n is TextNode => n.type === 'text';
type Offline = { kind: 'notes'; text: string } | { kind: 'layout'; layout: string; reason: string } | { kind: 'split' } | { kind: 'summary' };

export function AssistPanel({ p, slide, selection, change, goTo, status, fit }: {
  p: Presentation; slide: Artboard; selection: string[];
  change: (fn: (p: Presentation) => Presentation) => void;
  goTo: (id: string) => void; status: (s: string) => void; fit: (n: TextNode) => TextNode;
}) {
  const [offline, setOffline] = useState<Offline | null>(null);
  const [action, setAction] = useState<SlideAction>('improve');
  const [tone, setTone] = useState('friendly and professional');
  const [language, setLanguage] = useState('French');
  const [audienceId, setAudienceId] = useState(p.story?.audience ?? 'customers');
  const [preview, setPreview] = useState<{ req: SlideRequest; reply: SlideReply; sent: string } | null>(null);
  const [tick, setTick] = useState(0);
  const meta = metaOf(p, slide.id);
  const roles = meta.roles ?? {};

  const boxes = slide.children.filter(isText).filter((n) => !/-kpm-/.test(n.id) && n.text.trim() && roles[n.id] !== 'footer' && roles[n.id] !== 'number');
  const chosen = boxes.filter((n) => selection.includes(n.id));
  const using = chosen.length ? chosen : boxes;
  const titleBox = boxes.find((n) => roles[n.id] === 'title');
  const req: SlideRequest = {
    action, title: titleBox?.text ?? '', notes: meta.notes,
    boxes: using.map((n) => ({ id: n.id, role: roles[n.id] ?? 'text', text: n.text })),
    ...(action === 'tone' ? { tone } : {}), ...(action === 'translate' ? { language } : {}),
    ...(action === 'audience' ? { audience: `${audienceById(audienceId).label}, who want ${audienceById(audienceId).expects.toLowerCase()}` } : {}),
  };

  const applyOffline = () => {
    if (!offline) return;
    try {
      if (offline.kind === 'notes') { change((pp) => updateSlideMeta(pp, [slide.id], { notes: offline.text })); status('Added the speaker notes. Undo (Ctrl+Z) reverses it.'); }
      if (offline.kind === 'layout') { change((pp) => changeLayout(pp, slide.id, offline.layout)); status(`Changed to the ${LAYOUTS.find((l) => l.id === offline.layout)?.label ?? offline.layout} layout. Undo reverses it.`); }
      if (offline.kind === 'split') { const r = splitSlide(p, slide.id); if (r) { change(() => r.presentation); goTo(r.id); status('Split the slide in two. Undo reverses it.'); } }
      if (offline.kind === 'summary') { const r = conclusionFromSlides(p); if (r) { change(() => r.presentation); goTo(r.id); status('Added a summary slide at the end. Undo reverses it.'); } }
    } catch (e) { status(e instanceof SlideLimitError ? e.message : e instanceof Error ? e.message : 'That did not work.'); }
    setOffline(null);
  };

  const accept = () => {
    if (!preview) return;
    const { reply, sent } = preview;
    const newText = new Map(reply.boxes.map((b) => [b.id, b.text]));
    const unverified = unverifiedFigures([...reply.boxes.map((b) => b.text), reply.notes].join('\n'), sent);
    change((pp) => {
      const m = metaOf(pp, slide.id);
      const artboards = pp.deck.artboards.map((a) => (a.id !== slide.id ? a : {
        ...a, children: a.children.map((n) => {
          const t = isText(n) ? newText.get(n.id) : undefined;
          if (!isText(n) || t === undefined || t === n.text) return n;
          return fit({ ...n, text: t, ...(n.runs ? { runs: remapRuns(n.text, t, n.runs, n) } : {}) });
        }),
      }));
      const next = { ...pp, deck: { ...pp.deck, artboards } };
      return updateSlideMeta(next, [slide.id], {
        ...(reply.notes && reply.notes !== m.notes ? { notes: reply.notes } : {}),
        ...(unverified.length ? { check: [...new Set([...(m.check ?? []), ...unverified])].slice(0, 30) } : {}),
      });
    });
    status(unverified.length ? `Applied. Check ${unverified.join(', ')}: the AI added ${unverified.length === 1 ? 'it' : 'them'}. The review lists ${unverified.length === 1 ? 'it' : 'them'} until checked.` : 'Applied the changes. Undo (Ctrl+Z) reverses them.');
    setPreview(null);
  };

  const changed = preview ? preview.reply.boxes.filter((b) => b.text !== preview.req.boxes.find((x) => x.id === b.id)?.text) : [];
  const previewFigures = preview ? unverifiedFigures([...preview.reply.boxes.map((b) => b.text), preview.reply.notes].join('\n'), preview.sent) : [];

  return (
    <div className="kw-kp-assist">
      <section aria-labelledby="kp-local-h">
        <h3 id="kp-local-h">On this device</h3>
        <p className="kw-ds-hint">These work offline and use only what is already on your slides.</p>
        <div className="kw-kp-assist-btns">
          <button type="button" onClick={() => { const t = notesFromSlide(p, slide.id); setOffline(t ? { kind: 'notes', text: t } : null); if (!t) status('This slide has no text to make notes from.'); }}>Speaker notes from this slide</button>
          <button type="button" onClick={() => { const s = suggestLayout(p, slide.id); if (s) setOffline({ kind: 'layout', ...s }); else status('The current layout suits this slide.'); }}>Suggest a layout</button>
          <button type="button" onClick={() => { if (splitSlide(p, slide.id)) setOffline({ kind: 'split' }); else status('There is no list of four or more points to split.'); }}>Split into two slides</button>
          <button type="button" onClick={() => { if (conclusionFromSlides(p)) setOffline({ kind: 'summary' }); else status('Add slides with titles first.'); }}>Add a summary slide</button>
        </div>
        {offline && (
          <div className="kw-kp-preview" role="region" aria-label="Preview">
            <h4>Preview</h4>
            {offline.kind === 'notes' && <><pre>{offline.text}</pre>{meta.notes.trim() && <p className="kw-ds-hint">This replaces the slide’s current notes.</p>}</>}
            {offline.kind === 'layout' && <p>Use the <b>{LAYOUTS.find((l) => l.id === offline.layout)?.label}</b> layout. {offline.reason} Your text moves across.</p>}
            {offline.kind === 'split' && <p>The second half of the longest list moves to a new slide after this one, with the same title marked “(continued)”.</p>}
            {offline.kind === 'summary' && <p>A “Summary” slide at the end listing your slide titles.</p>}
            <div className="kw-kp-row"><button type="button" className="kw-ds-primary" onClick={applyOffline}>Apply</button><button type="button" onClick={() => setOffline(null)}>Cancel</button></div>
          </div>
        )}
      </section>

      <section aria-labelledby="kp-kai-h">
        <h3 id="kp-kai-h">Kai AI service</h3>
        <p className="kw-ds-hint">Not available for KaiPresent yet. Nothing is sent to Kai AI. The offline model that was tested is not used, because it changed correct text too often.</p>
      </section>

      <section aria-labelledby="kp-ext-h">
        <h3 id="kp-ext-h">Your own AI key (optional)</h3>
        <label>What to do<select value={action} onChange={(e) => { setAction(e.target.value as SlideAction); setPreview(null); }}>
          {SLIDE_ACTIONS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select></label>
        {action === 'tone' && <label>Tone<input value={tone} maxLength={60} onChange={(e) => setTone(e.target.value)} /></label>}
        {action === 'audience' && <label>For<select aria-label="Audience to adapt for" value={audienceId} onChange={(e) => setAudienceId(e.target.value)}>{AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>}
        {action === 'translate' && <label>Into<input value={language} maxLength={40} onChange={(e) => setLanguage(e.target.value)} /></label>}
        <p className="kw-ds-hint">{chosen.length ? `Uses the ${chosen.length} selected text box${chosen.length === 1 ? '' : 'es'}.` : 'Uses every text box on this slide. Select boxes to send fewer.'}</p>
        <AiAssist summary="Ask an AI service about this slide"
          intro="Your text goes to the service you choose, only when you press the button. You see the changes before anything on the slide changes."
          sent={[['What will be sent', req.boxes.length || req.notes ? slideMessage(req) : '(nothing: this slide has no text)']]}
          actionLabel={(a) => `Ask ${a}`}
          blocked={!req.boxes.length && !req.notes ? 'This slide has no text to work on.' : ''}
          run={async (provider, signal) => {
            try {
              const sent = slideMessage(req);
              const reply = await requestSlideHelp(provider, req, { signal });
              setPreview({ req, reply, sent });
              return `${reply.fromCache ? 'Reused the earlier answer. ' : ''}${reply.summary || 'Here are the suggested changes.'} Review them below.`;
            } finally { setTick((t) => t + 1); }
          }}>
          <AiUsageBox tick={tick} />
        </AiAssist>
        {preview && (
          <div className="kw-kp-preview" role="region" aria-label="Suggested changes">
            <h4>Suggested changes</h4>
            {!changed.length && (!preview.reply.notes || preview.reply.notes === meta.notes) && <p>No changes suggested.</p>}
            {changed.map((b) => {
              const before = preview.req.boxes.find((x) => x.id === b.id)?.text ?? '';
              return <div key={b.id} className="kw-kp-diff"><div><small>Now</small><pre>{before}</pre></div><div><small>Suggested</small><pre>{b.text}</pre></div></div>;
            })}
            {preview.reply.notes && preview.reply.notes !== meta.notes && <div className="kw-kp-diff"><div><small>Notes now</small><pre>{meta.notes || '(none)'}</pre></div><div><small>Suggested notes</small><pre>{preview.reply.notes}</pre></div></div>}
            {previewFigures.length > 0 && <p className="kw-kp-warn" role="alert">Check before accepting: {previewFigures.join(', ')} {previewFigures.length === 1 ? 'was' : 'were'} not in your text.</p>}
            <div className="kw-kp-row"><button type="button" className="kw-ds-primary" onClick={accept}>Accept</button><button type="button" onClick={() => setPreview(null)}>Reject</button></div>
          </div>
        )}
      </section>
    </div>
  );
}
