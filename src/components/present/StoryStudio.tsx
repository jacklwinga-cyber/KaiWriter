/**
 * Story Studio: plan the message, then the slides.
 *
 * StoryForm asks who the talk is for and what it should achieve; StoryBoard shows the storyline as
 * cards that can be dragged into a new order, edited, started again, added and removed, with the
 * story check beside them. In a new presentation the storyboard makes the slides; inside an
 * existing one, StoryDialog keeps the storyboard and the slides together without overwriting
 * slides that were changed by hand. Everything runs on this device.
 */
import { useMemo, useRef, useState } from 'react';
import {
  AUDIENCES, BLUEPRINTS, KNOWLEDGE, audienceById, blankCard, blueprintById, checkStory, emptyAnswers, estimateMinutes, moveCard, newStory, regenerateCard,
  type Knowledge, type Story, type StoryAnswers, type StoryCard,
} from '../../lib/present/story';
import { storyFromPresentation, syncStory } from '../../lib/present/storySync';
import { MAX_OUTLINE_SLIDES, OUTLINE_KINDS, type OutlineKind } from '../../lib/present/outline';
import type { Presentation } from '../../lib/present/model';
import type { TextNode } from '../../lib/design/model';

const toLines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
const groups = [...new Set(BLUEPRINTS.map((b) => b.group))];

export function StoryForm({ initial, onBuild, buildLabel = 'Build the storyboard' }: { initial?: Partial<StoryAnswers>; onBuild: (a: StoryAnswers) => void; buildLabel?: string }) {
  const [a, setA] = useState<StoryAnswers>({ ...emptyAnswers(), ...initial });
  const set = (patch: Partial<StoryAnswers>) => setA((x) => ({ ...x, ...patch }));
  const aud = audienceById(a.audience);
  const bp = blueprintById(a.blueprint);
  return (
    <form className="kw-kp-story-form" onSubmit={(e) => { e.preventDefault(); onBuild(a); }}>
      <div className="kw-kp-row">
        <label>Kind of presentation
          <select aria-label="Kind of presentation" value={a.blueprint} onChange={(e) => set({ blueprint: e.target.value })}>
            {groups.map((g) => <optgroup key={g} label={g}>{BLUEPRINTS.filter((b) => b.group === g).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</optgroup>)}
          </select>
        </label>
        <label>Audience
          <select aria-label="Audience" value={a.audience} onChange={(e) => { const next = audienceById(e.target.value); set({ audience: next.id, knowledge: next.knows }); }}>
            {AUDIENCES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
        <label>What they know
          <select aria-label="What the audience knows" value={a.knowledge} onChange={(e) => set({ knowledge: e.target.value as Knowledge })}>
            {KNOWLEDGE.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </label>
        <label>Minutes
          <input type="number" aria-label="Minutes" min={1} max={240} value={a.minutes} onChange={(e) => set({ minutes: Number(e.target.value) || 1 })} />
        </label>
      </div>
      <p className="kw-ds-hint">{bp.hint}. {aud.label} usually want: {aud.expects.toLowerCase()}.</p>
      <label>Subject or title<input value={a.subject} maxLength={120} placeholder="For example: A new kitchen for the Patel family" onChange={(e) => set({ subject: e.target.value })} /></label>
      <label>Key message: the one thing they should remember<input value={a.keyMessage} maxLength={240} onChange={(e) => set({ keyMessage: e.target.value })} /></label>
      <label>What should they do afterwards?<input value={a.response} maxLength={240} placeholder="For example: Approve the design by Friday" onChange={(e) => set({ response: e.target.value })} /></label>
      <details>
        <summary>More about the audience and aim</summary>
        <label>Objective<input value={a.objective} maxLength={240} placeholder="What the presentation should achieve" onChange={(e) => set({ objective: e.target.value })} /></label>
        <label>What they expect<input value={a.expectations} maxLength={240} placeholder={aud.expects} onChange={(e) => set({ expectations: e.target.value })} /></label>
        <label>Tone<input value={a.tone} maxLength={40} placeholder="For example: friendly, formal, persuasive" onChange={(e) => set({ tone: e.target.value })} /></label>
      </details>
      <label>Your evidence: figures, results, examples or quotations, one per line
        <textarea rows={3} value={a.evidence.join('\n')} onChange={(e) => set({ evidence: e.target.value.split('\n') })} placeholder="Only what you can stand behind. KaiPresent never makes up figures." />
      </label>
      <button type="submit" className="kw-ds-primary">{buildLabel}</button>
    </form>
  );
}

function CardEditor({ card, n, total, change, remove, regenerate, add, findings, linked }: {
  card: StoryCard; n: number; total: number; change: (c: StoryCard) => void; remove: () => void; regenerate: () => void; add: () => void;
  findings: string[]; linked: boolean;
}) {
  const set = (patch: Partial<StoryCard>) => change({ ...card, ...patch });
  const label = `section ${n + 1}`;
  return (
    <>
      <div className="kw-kp-card-head">
        <span className="kw-kp-card-n" aria-hidden="true">{n + 1}</span>
        <select aria-label={`Kind of slide for ${label}`} value={card.kind} onChange={(e) => set({ kind: e.target.value as OutlineKind })}>
          {OUTLINE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
        {linked && <span className="kw-kp-card-linked" title="This section has a slide">Slide {n + 1}</span>}
      </div>
      <input className="kw-kp-card-title" aria-label={`Title of ${label}`} value={card.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} />
      <input aria-label={`Key message of ${label}`} placeholder="Key message for this part" value={card.message} maxLength={240} onChange={(e) => set({ message: e.target.value })} />
      <textarea aria-label={`Points of ${label}`} rows={Math.min(5, Math.max(2, card.points.length))} placeholder="Points, one per line" value={card.points.join('\n')} onChange={(e) => set({ points: toLines(e.target.value).slice(0, 10) })} />
      <details>
        <summary>Evidence, visual, notes{card.evidence.length ? ` (${card.evidence.length} evidence)` : ''}</summary>
        <label>Evidence or statistics, one per line<textarea aria-label={`Evidence for ${label}`} rows={2} value={card.evidence.join('\n')} onChange={(e) => set({ evidence: toLines(e.target.value).slice(0, 10) })} /></label>
        <label>Visual idea<input aria-label={`Visual idea for ${label}`} value={card.visual} maxLength={240} onChange={(e) => set({ visual: e.target.value })} /></label>
        <label>Speaker notes<textarea aria-label={`Speaker notes for ${label}`} rows={3} value={card.notes} maxLength={2000} onChange={(e) => set({ notes: e.target.value })} /></label>
        <label>Reference material (file names or links, one per line; never opened)<textarea aria-label={`References for ${label}`} rows={2} value={card.references.join('\n')} onChange={(e) => set({ references: toLines(e.target.value).slice(0, 6) })} /></label>
      </details>
      {findings.length > 0 && <ul className="kw-kp-card-findings" aria-label={`Story check for ${label}`}>{findings.map((f, i) => <li key={i}>{f}</li>)}</ul>}
      <div className="kw-kp-card-tools">
        <button type="button" onClick={regenerate} title="Start this section again from the storyline, leaving the others as they are">Start again</button>
        <button type="button" onClick={add} disabled={total >= MAX_OUTLINE_SLIDES} aria-label={`Add a section after ${label}`}>+ Section</button>
        <button type="button" onClick={remove} disabled={total <= 1} aria-label={`Remove ${label}`}>Remove</button>
      </div>
    </>
  );
}

/** The storyboard: cards in order, the story check, and the action that makes or updates slides. */
export function StoryBoard({ story, change, action, actionLabel, linkedIds }: {
  story: Story; change: (s: Story) => void; action: () => void; actionLabel: string; linkedIds?: Set<string>;
}) {
  const drag = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const findings = useMemo(() => checkStory(story), [story]);
  const general = findings.filter((f) => !f.cardId);
  const aud = audienceById(story.audience);
  const setCard = (i: number, c: StoryCard) => change({ ...story, cards: story.cards.map((x, k) => (k === i ? c : x)) });
  const add = (i: number) => { const cards = story.cards.slice(); cards.splice(i + 1, 0, blankCard()); change({ ...story, cards }); };
  return (
    <div className="kw-kp-story">
      <div className="kw-kp-story-summary">
        <b>{blueprintById(story.blueprint).label}</b> for {aud.label.toLowerCase()} · {story.cards.length} sections · about {estimateMinutes(story)} of {story.minutes} minutes
      </div>
      <section className="kw-kp-story-check" aria-label="Story check">
        <h4>Story check {findings.length ? `· ${findings.length} to look at` : '· nothing found'}</h4>
        <p className="kw-ds-hint">Found by fixed rules on this device, not by AI.</p>
        {general.length > 0 && <ul>{general.map((f, i) => <li key={i}>{f.message}</li>)}</ul>}
      </section>
      <ol className="kw-kp-story-cards" aria-label="Storyboard">
        {story.cards.map((c, i) => (
          <li key={c.id} className={`kw-kp-story-card${over === i ? ' is-over' : ''}`} draggable
            onDragStart={(e) => { drag.current = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }}
            onDragOver={(e) => { if (drag.current !== null) { e.preventDefault(); setOver(i); } }}
            onDragLeave={() => setOver((o) => (o === i ? null : o))}
            onDrop={(e) => { e.preventDefault(); if (drag.current !== null) change(moveCard(story, drag.current, i)); drag.current = null; setOver(null); }}
            onDragEnd={() => { drag.current = null; setOver(null); }}>
            <div className="kw-kp-card-move">
              <button type="button" aria-label={`Move section ${i + 1} earlier`} disabled={i === 0} onClick={() => change(moveCard(story, i, i - 1))}>←</button>
              <button type="button" aria-label={`Move section ${i + 1} later`} disabled={i === story.cards.length - 1} onClick={() => change(moveCard(story, i, i + 1))}>→</button>
            </div>
            <CardEditor card={c} n={i} total={story.cards.length} change={(x) => setCard(i, x)} linked={!!(c.link && linkedIds?.has(c.link.slideId))}
              remove={() => change({ ...story, cards: story.cards.filter((_, k) => k !== i) })}
              regenerate={() => change(regenerateCard(story, c.id))} add={() => add(i)}
              findings={findings.filter((f) => f.cardId === c.id).map((f) => f.message)} />
          </li>
        ))}
      </ol>
      <div className="kw-kp-row">
        <button type="button" className="kw-ds-primary" onClick={action}>{actionLabel}</button>
      </div>
    </div>
  );
}

/** The storyboard of an open presentation, in a dialog. Saving keeps it with the presentation. */
export function StoryDialog({ p, change, fit, status, onClose }: {
  p: Presentation; change: (fn: (p: Presentation) => Presentation) => void; fit: (n: TextNode) => TextNode; status: (s: string) => void; onClose: () => void;
}) {
  const [story, setStory] = useState<Story | null>(p.story ?? null);
  const [report, setReport] = useState<string[] | null>(null);
  const linkedIds = useMemo(() => new Set(p.deck.artboards.map((a) => a.id)), [p]);
  const save = (s: Story) => { setStory(s); change((pp) => ({ ...pp, story: s })); };
  const update = () => {
    if (!story) return;
    const r = syncStory(p, story, { fit });
    change(() => r.presentation);
    setStory(r.story);
    const lines = [
      r.report.updated.length ? `Updated ${r.report.updated.length} slide${r.report.updated.length === 1 ? '' : 's'} from the storyboard.` : 'No slide needed redrawing.',
      ...(r.report.added.length ? [`Added ${r.report.added.length}: ${r.report.added.join(', ')}.`] : []),
      ...(r.report.kept.length ? [`Kept your own changes on ${r.report.kept.length} slide${r.report.kept.length === 1 ? '' : 's'} (${r.report.kept.join(', ')}); edit those slides directly.`] : []),
      ...(r.report.notInStory.length ? [`Left ${r.report.notInStory.length} slide${r.report.notInStory.length === 1 ? '' : 's'} that ${r.report.notInStory.length === 1 ? 'is' : 'are'} not on the storyboard (${r.report.notInStory.join(', ')}). Delete ${r.report.notInStory.length === 1 ? 'it' : 'them'} yourself if you no longer want ${r.report.notInStory.length === 1 ? 'it' : 'them'}.`] : []),
      'Ctrl+Z undoes this.',
    ];
    setReport(lines);
    status(lines[0] + ' Ctrl+Z undoes it.');
  };
  return (
    <div className="kw-kp-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="kw-kp-dialog kw-kp-story-dialog" role="dialog" aria-modal="true" aria-labelledby="kw-kp-story-title">
        <h2 id="kw-kp-story-title">Storyboard</h2>
        {!story ? (
          <>
            <p>Plan the story behind these slides. Nothing on the slides changes until you choose “Update the slides”.</p>
            <div className="kw-kp-row">
              <button type="button" className="kw-ds-primary" onClick={() => save(storyFromPresentation(p))}>Plan from these slides</button>
            </div>
            <h3>Or start from a storyline</h3>
            <StoryForm initial={{ subject: p.name }} buildLabel="Build a storyboard" onBuild={(a) => save(newStory(a))} />
          </>
        ) : (
          <StoryBoard story={story} change={save} linkedIds={linkedIds} action={update} actionLabel="Update the slides" />
        )}
        {report && <div className="kw-kp-ok" role="status"><ul>{report.map((l, i) => <li key={i}>{l}</li>)}</ul></div>}
        <div className="kw-kp-dialog-buttons"><button type="button" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
