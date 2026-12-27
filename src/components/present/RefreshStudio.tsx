/**
 * Refresh Studio: improve an existing presentation without rebuilding it.
 *
 * “Slides” reports what could be better on each slide and lets the person give each slide a plan
 * and lock the ones that are approved. “Transform” offers a new design direction, better layouts,
 * diagrams from short lists and charts from listed figures; each shows the slides before and after
 * and changes nothing until it is applied. Applying first keeps a version, so “Versions” can bring
 * the earlier slides back; Ctrl+Z also undoes it. Everything runs on this device.
 */
import { useEffect, useMemo, useState } from 'react';
import type { BrandProfile } from '../../lib/brand/brandProfile';
import type { DiagramLayout } from '../../lib/design/diagrams';
import { themeFromBrand } from '../../lib/present/layouts';
import { metaOf, REFRESH_PLANS, type Presentation, type RefreshPlan } from '../../lib/present/model';
import {
  analyseForRefresh, applyMakeover, applyPlan, figuresToCharts, improveLayouts, listsToDiagrams, MAKEOVERS, REFRESH_CATEGORY_LABEL, REFRESH_PLAN_LABEL, setLocked, setPlan,
  type RefreshResult,
} from '../../lib/present/refresh';
import { listPresentationVersions, restoredPresentation, savePresentationVersion, type PresentationVersion } from '../../lib/present/store';
import { SlideThumb } from './SlideThumb';
import { decisionFirst, notesForAudience, reviewForAudience, splitForAudience } from '../../lib/present/adapt';
import { AUDIENCES } from '../../lib/present/story';

type Tab = 'slides' | 'transform' | 'audience' | 'versions';
interface Preview { label: string; result: RefreshResult; todo?: Array<{ slideNumber: number; title: string; plan: RefreshPlan }> }
const DIAGRAMS: Array<{ id: DiagramLayout; label: string }> = [
  { id: 'process', label: 'Process (left to right)' }, { id: 'steps', label: 'Steps (top to bottom)' }, { id: 'cycle', label: 'Cycle' }, { id: 'pyramid', label: 'Pyramid' },
];
const SHOWN = 12;
const when = (t: number) => new Date(t).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });

export function RefreshDialog({ p, change, brands, status, goTo, onClose }: {
  p: Presentation; change: (fn: (p: Presentation) => Presentation) => void; brands: BrandProfile[]; status: (s: string) => void;
  goTo: (slideId: string) => void; onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('slides');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<string[] | null>(null);
  const [diagram, setDiagram] = useState<DiagramLayout>('process');
  const [versions, setVersions] = useState<PresentationVersion[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [audienceId, setAudienceId] = useState(p.story?.audience ?? 'general');
  const [minutes, setMinutes] = useState(p.story?.minutes ?? 10);
  const audienceReview = useMemo(() => (tab === 'audience' ? reviewForAudience(p, audienceId, minutes) : null), [tab, p, audienceId, minutes]);
  const reports = useMemo(() => analyseForRefresh(p), [p]);
  const withFindings = reports.filter((r) => r.findings.length).length;
  const locked = reports.filter((r) => r.locked).length;

  useEffect(() => {
    if (tab !== 'versions') return;
    let live = true;
    void listPresentationVersions(p.id).then((v) => { if (live) setVersions(v); }).catch(() => { if (live) setVersions([]); });
    return () => { live = false; };
  }, [tab, p.id, busy]);

  const show = (label: string, r: RefreshResult, todo?: Preview['todo']) => { setDone(null); setPreview({ label, result: r, todo }); };
  /** Keeps a version, then makes the change (one Ctrl+Z undoes it). */
  const apply = async () => {
    if (!preview) return;
    setBusy(true);
    let kept = true;
    try { await savePresentationVersion(p, `Before refresh: ${preview.label}`.slice(0, 80)); } catch { kept = false; }
    const next = preview.result.presentation;
    change(() => next);
    const lines = [preview.result.message, kept ? 'The slides as they were are kept under Versions.' : 'A version could not be kept (the presentation is too large); Ctrl+Z still undoes this.',
      ...(preview.todo?.length ? [`Still to do by hand: ${preview.todo.map((t) => `slide ${t.slideNumber} (${REFRESH_PLAN_LABEL[t.plan].toLowerCase()})`).join(', ')}.`] : [])];
    setDone(lines);
    status(`${preview.result.message} Ctrl+Z undoes it.`);
    setPreview(null);
    setBusy(false);
  };
  const restore = async (v: PresentationVersion) => {
    setBusy(true);
    try { await savePresentationVersion(p, 'Before restoring an earlier version'); } catch { /* too large to keep: Ctrl+Z still undoes the restore */ }
    change(() => restoredPresentation(p, v));
    setConfirm(null);
    setDone([`Restored the version “${v.label}” from ${when(v.at)}. The slides you had are kept as a version; Ctrl+Z also undoes this.`]);
    status('Restored an earlier version. Ctrl+Z undoes it.');
    setBusy(false);
  };
  const sections = p.sections;
  const before = new Map(p.deck.artboards.map((a) => [a.id, a]));

  return (
    <div className="kw-kp-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="kw-kp-dialog kw-kp-refresh" role="dialog" aria-modal="true" aria-labelledby="kw-kp-refresh-title">
        <h2 id="kw-kp-refresh-title">Refresh Studio</h2>
        <p className="kw-ds-hint">Improve this presentation without starting again. Nothing changes until you apply a change, and locked slides are always left as they are.</p>
        <div className="kw-ds-tabs" role="tablist" aria-label="Refresh Studio">
          {([['slides', 'Slides'], ['transform', 'Transform'], ['audience', 'Audience'], ['versions', 'Versions']] as const).map(([id, label]) =>
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setPreview(null); }}>{label}</button>)}
        </div>

        {preview ? (
          <section aria-label="Preview">
            <h3>Preview: {preview.label}</h3>
            <p role="status">{preview.result.changed.length
              ? `${preview.result.changed.length} slide${preview.result.changed.length === 1 ? '' : 's'} would change. Before and after:`
              : preview.result.message}{preview.result.skippedLocked ? ` ${preview.result.skippedLocked} locked slide${preview.result.skippedLocked === 1 ? ' stays' : 's stay'} as ${preview.result.skippedLocked === 1 ? 'it is' : 'they are'}.` : ''}</p>
            {preview.result.changed.length > 0 && (
              <ul className="kw-kp-refresh-pairs">
                {preview.result.changed.slice(0, SHOWN).map((id) => {
                  const n = preview.result.presentation.deck.artboards.findIndex((a) => a.id === id) + 1;
                  const old = before.get(id);
                  const now = preview.result.presentation.deck.artboards.find((a) => a.id === id)!;
                  return (
                    <li key={id}>
                      <span>Slide {n}{metaOf(preview.result.presentation, id).hidden ? ' (hidden)' : ''}</span>
                      <div className="kw-kp-refresh-pair">
                        {old ? <SlideThumb slide={old} label={`Slide ${n} before`} /> : <span>New</span>}
                        <span aria-hidden="true">→</span>
                        <SlideThumb slide={now} label={`Slide ${n} after`} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {preview.result.changed.length > SHOWN && <p>And {preview.result.changed.length - SHOWN} more slides.</p>}
            {preview.todo && preview.todo.length > 0 && (
              <p>These need new words, so they are left for you: {preview.todo.map((t) => `slide ${t.slideNumber} (${REFRESH_PLAN_LABEL[t.plan].toLowerCase()})`).join(', ')}. The Assist tab can help.</p>
            )}
            <div className="kw-kp-dialog-buttons">
              <button type="button" className="kw-ds-primary" disabled={busy || !preview.result.changed.length} onClick={() => void apply()}>Apply this change</button>
              <button type="button" disabled={busy} onClick={() => setPreview(null)}>Cancel</button>
            </div>
          </section>
        ) : tab === 'slides' ? (
          <section aria-label="Slides">
            <p>{reports.length} slide{reports.length === 1 ? '' : 's'}: {withFindings} with suggestions, {locked} locked.</p>
            <div className="kw-kp-row">
              <button type="button" onClick={() => change((pp) => reports.filter((r) => !r.locked && !r.plan).reduce((q, r) => setPlan(q, [r.slideId], r.suggested), pp))}>Use the suggested plans</button>
              <button type="button" onClick={() => change((pp) => setLocked(pp, reports.filter((r) => !r.findings.length).map((r) => r.slideId), true))}>Lock slides with no suggestions</button>
              <button type="button" className="kw-ds-primary" onClick={() => { const r = applyPlan(p); show('Carry out the slide plan', r, r.todo); }}>Carry out the plan…</button>
            </div>
            <ol className="kw-kp-refresh-slides">
              {reports.map((r) => (
                <li key={r.slideId} className={r.locked ? 'is-locked' : ''}>
                  <div className="kw-kp-refresh-head">
                    <button type="button" className="kw-kp-link" onClick={() => goTo(r.slideId)} title="Show this slide">Slide {r.slideNumber}: {r.title || 'Untitled'}</button>
                    <label className="kw-ds-check"><input type="checkbox" checked={r.locked} onChange={(e) => change((pp) => setLocked(pp, [r.slideId], e.target.checked))} />Locked</label>
                    <label>Plan
                      <select aria-label={`Plan for slide ${r.slideNumber}`} value={r.plan ?? ''} disabled={r.locked}
                        onChange={(e) => change((pp) => setPlan(pp, [r.slideId], (e.target.value || null) as RefreshPlan | null, sections[0]?.id))}>
                        <option value="">No plan (suggested: {REFRESH_PLAN_LABEL[r.suggested].toLowerCase()})</option>
                        {REFRESH_PLANS.map((x) => <option key={x} value={x} disabled={x === 'move' && !sections.length}>{REFRESH_PLAN_LABEL[x]}{x === 'move' && !sections.length ? ' (add sections first)' : ''}</option>)}
                      </select>
                    </label>
                    {r.plan === 'move' && sections.length > 0 && (
                      <label>To
                        <select aria-label={`Section for slide ${r.slideNumber}`} value={metaOf(p, r.slideId).moveTo ?? ''} onChange={(e) => change((pp) => setPlan(pp, [r.slideId], 'move', e.target.value))}>
                          {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                  {r.findings.length ? (
                    <ul>{r.findings.map((f, i) => <li key={i}><strong>{REFRESH_CATEGORY_LABEL[f.category]}:</strong> {f.message}</li>)}</ul>
                  ) : <p className="kw-ds-hint">No suggestions.</p>}
                </li>
              ))}
            </ol>
          </section>
        ) : tab === 'transform' ? (
          <section aria-label="Transform">
            <h3>New design direction</h3>
            <p className="kw-ds-hint">Changes colours and fonts on every unlocked slide. The words, pictures and figures stay as they are.</p>
            <ul className="kw-kp-refresh-styles">
              {[...brands.map((b) => ({ id: `brand-${b.id}`, name: `${b.name} (your brand)`, hint: 'The colours and fonts from your Brand Studio profile.', theme: themeFromBrand(b) })), ...MAKEOVERS].map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => show(m.name, applyMakeover(p, m))}>
                    <span className="kw-kp-refresh-swatch" style={{ background: m.theme.background, color: m.theme.heading, fontFamily: m.theme.headingFont }} aria-hidden="true">
                      Aa<i style={{ background: m.theme.accent }} />
                    </span>
                    <strong>{m.name}</strong>
                    <span>{m.hint}</span>
                  </button>
                </li>
              ))}
            </ul>
            <h3>Rearrange the content</h3>
            <div className="kw-kp-refresh-ops">
              <div><button type="button" onClick={() => show('Better layouts', improveLayouts(p))}>Improve layouts…</button>
                <span className="kw-ds-hint">Moves each slide’s text into the layout that suits it: columns for long lists, big numbers for a few figures.</span></div>
              <div><button type="button" onClick={() => show('Lists as diagrams', listsToDiagrams(p, diagram))}>Turn short lists into diagrams…</button>
                <label>Diagram<select aria-label="Diagram style" value={diagram} onChange={(e) => setDiagram(e.target.value as DiagramLayout)}>{DIAGRAMS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
                <span className="kw-ds-hint">Slides with only 3 to 6 short points. The diagram uses the same words.</span></div>
              <div><button type="button" onClick={() => show('Figures as charts', figuresToCharts(p))}>Turn figures into charts…</button>
                <span className="kw-ds-hint">Slides where every point is “label: number”. The chart uses exactly those figures; nothing is estimated.</span></div>
            </div>
            <p className="kw-ds-hint">To shorten, expand, change the tone or adapt the slides for a new audience, give slides a plan on the Slides tab, use the Assist tab beside the slide (it asks before using AI), or plan again with the Storyboard.</p>
          </section>
        ) : tab === 'audience' && audienceReview ? (
          <section aria-label="Adapt for an audience">
            <div className="kw-kp-row">
              <label>Audience<select aria-label="Audience" value={audienceId} onChange={(e) => setAudienceId(e.target.value)}>{AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
              <label>Minutes<input type="number" aria-label="Minutes you have" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || 1)))} /></label>
            </div>
            <p className="kw-ds-hint">{audienceReview.audience.label} usually want: {audienceReview.audience.expects.toLowerCase()}. {audienceReview.audience.tip}</p>
            <p role="status">{audienceReview.slides} slides shown take about {Math.round(audienceReview.seconds / 6) / 10} minutes for {audienceReview.audience.label.toLowerCase()}; you have {minutes}.</p>
            <h3>Storytelling check</h3>
            {audienceReview.findings.length ? (
              <ul className="kw-kp-refresh-findings">{audienceReview.findings.map((f, i) => <li key={i}>{f.slideId ? <button type="button" className="kw-kp-link" onClick={() => goTo(f.slideId!)}>Slide {f.slideNumber}</button> : null} {f.message}</li>)}</ul>
            ) : <p>Nothing to change for this audience.</p>}
            <h3>Adapt the slides</h3>
            <div className="kw-kp-refresh-ops">
              <div><button type="button" onClick={() => show('Put the decision first', decisionFirst(p))}>Put the decision first…</button>
                <span className="kw-ds-hint">Moves the recommendation, decision or summary slide to just after the title. Managers and investors usually want it there.</span></div>
              <div><button type="button" onClick={() => show(`Split for ${audienceReview.audience.label.toLowerCase()}`, splitForAudience(p, audienceId))}>Split slides with more than {audienceReview.audience.maxPoints} points…</button>
                <span className="kw-ds-hint">The extra points move to a “(continued)” slide; nothing is cut.</span></div>
              <div><button type="button" onClick={() => show(`Speaker notes for ${audienceReview.audience.label.toLowerCase()}`, notesForAudience(p, audienceId))}>Write speaker notes for slides without them…</button>
                <span className="kw-ds-hint">From each slide’s own text, with advice for this audience. Notes you have written are never replaced.</span></div>
            </div>
            <p className="kw-ds-hint">To reword a slide for these listeners, choose “Adapt for an audience” on the Assist tab beside the slide. It uses AI only if you have set it up, shows exactly what will be sent, and asks first; any figure that wasn’t on the slide is flagged for checking.</p>
          </section>
        ) : (
          <section aria-label="Versions">
            <p className="kw-ds-hint">Versions are kept on this device: every refresh change keeps one first, “Save version” keeps one, and KaiPresent keeps one automatically every few minutes while you work.</p>
            {versions === null ? <p role="status">Loading versions…</p> : !versions.length ? <p>No versions yet.</p> : (
              <ul className="kw-kp-refresh-versions">
                {versions.map((v) => (
                  <li key={v.id}>
                    <span><strong>{v.label}</strong> · {when(v.at)} · {v.design.deck.artboards.length} slide{v.design.deck.artboards.length === 1 ? '' : 's'}</span>
                    {confirm === v.id ? (
                      <span className="kw-kp-row">
                        <span>Restore this version? The current slides are kept as a version first.</span>
                        <button type="button" className="kw-ds-primary" disabled={busy} onClick={() => void restore(v)}>Restore</button>
                        <button type="button" onClick={() => setConfirm(null)}>Cancel</button>
                      </span>
                    ) : <button type="button" onClick={() => setConfirm(v.id)}>Restore…</button>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {done && <div className="kw-kp-ok" role="status"><ul>{done.map((l, i) => <li key={i}>{l}</li>)}</ul></div>}
        <div className="kw-kp-dialog-buttons"><button type="button" disabled={busy} onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
