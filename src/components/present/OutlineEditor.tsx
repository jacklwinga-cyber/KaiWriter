/** Review and change a planned outline before any slides are made from it. */
import { blankSlide, MAX_OUTLINE_SLIDES, OUTLINE_KINDS, type Outline, type OutlineKind, type OutlineSlide } from '../../lib/present/outline';

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
const tsv = (rows: string[][]) => rows.map((r) => r.join('\t')).join('\n');
const fromTsv = (s: string) => s.split('\n').filter((l) => l.trim()).map((l) => l.split('\t').map((c) => c.trim()).slice(0, 8)).slice(0, 21);

export function OutlineEditor({ outline, change }: { outline: Outline; change: (o: Outline) => void }) {
  const set = (i: number, patch: Partial<OutlineSlide>) => change({ ...outline, slides: outline.slides.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= outline.slides.length) return;
    const slides = outline.slides.slice();
    [slides[i], slides[j]] = [slides[j], slides[i]];
    change({ ...outline, slides });
  };
  const remove = (i: number) => change({ ...outline, slides: outline.slides.filter((_, k) => k !== i) });
  const add = (i: number) => {
    if (outline.slides.length >= MAX_OUTLINE_SLIDES) return;
    const slides = outline.slides.slice();
    slides.splice(i + 1, 0, { ...blankSlide('content', 'New slide'), points: ['[Add a point]'] });
    change({ ...outline, slides });
  };
  return (
    <div className="kw-kp-outline">
      <label className="kw-kp-outline-title">Presentation title<input value={outline.title} maxLength={120} onChange={(e) => change({ ...outline, title: e.target.value })} /></label>
      {outline.notes.length > 0 && <ul className="kw-kp-outline-notes">{outline.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      <ol>
        {outline.slides.map((s, i) => (
          <li key={s.id} className="kw-kp-outline-slide">
            <div className="kw-kp-outline-head">
              <span className="kw-kp-outline-n">{i + 1}</span>
              <select aria-label={`Slide ${i + 1} kind`} value={s.kind} onChange={(e) => set(i, { kind: e.target.value as OutlineKind })}>
                {OUTLINE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
              <input aria-label={`Slide ${i + 1} title`} value={s.title} maxLength={120} onChange={(e) => set(i, { title: e.target.value })} />
              <button type="button" aria-label={`Move slide ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" aria-label={`Move slide ${i + 1} down`} disabled={i === outline.slides.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button type="button" aria-label={`Add a slide after slide ${i + 1}`} disabled={outline.slides.length >= MAX_OUTLINE_SLIDES} onClick={() => add(i)}>+</button>
              <button type="button" aria-label={`Remove slide ${i + 1}`} disabled={outline.slides.length <= 1} onClick={() => remove(i)}>×</button>
            </div>
            {(s.kind === 'title' || s.kind === 'quote' || s.kind === 'conclusion' || s.kind === 'table' || s.kind === 'chart') && (
              <input className="kw-kp-outline-msg" aria-label={`Slide ${i + 1} ${s.kind === 'title' ? 'subtitle' : s.kind === 'quote' ? 'quotation' : s.kind === 'conclusion' ? 'closing line' : 'note under the table'}`}
                placeholder={s.kind === 'title' ? 'Subtitle' : s.kind === 'quote' ? 'Quotation' : s.kind === 'conclusion' ? 'Closing line' : 'A line under it (optional)'} value={s.message} maxLength={240} onChange={(e) => set(i, { message: e.target.value })} />
            )}
            {s.kind === 'comparison' && (
              <div className="kw-kp-outline-two">
                <input aria-label={`Slide ${i + 1} first heading`} value={s.labels[0] ?? ''} onChange={(e) => set(i, { labels: [e.target.value, s.labels[1] ?? ''] })} />
                <input aria-label={`Slide ${i + 1} second heading`} value={s.labels[1] ?? ''} onChange={(e) => set(i, { labels: [s.labels[0] ?? '', e.target.value] })} />
              </div>
            )}
            {s.kind === 'table' || s.kind === 'chart' ? (
              <textarea aria-label={`Slide ${i + 1} ${s.kind} rows`} rows={Math.min(8, Math.max(3, s.table.length))} value={tsv(s.table)} spellCheck={false}
                onChange={(e) => set(i, { table: fromTsv(e.target.value) })} title="One row per line; separate cells with a tab. The first row is the headings." />
            ) : s.kind !== 'title' && s.kind !== 'section' && s.kind !== 'quote' && (
              <div className={s.kind === 'comparison' || s.kind === 'statistics' ? 'kw-kp-outline-two' : undefined}>
                <textarea aria-label={`Slide ${i + 1} ${s.kind === 'statistics' ? 'figures' : 'points'}`} rows={Math.min(6, Math.max(2, s.points.length))} value={s.points.join('\n')} onChange={(e) => set(i, { points: lines(e.target.value).slice(0, 10) })} />
                {(s.kind === 'comparison' || s.kind === 'statistics') && (
                  <textarea aria-label={`Slide ${i + 1} ${s.kind === 'statistics' ? 'what the figures mean' : 'second column'}`} rows={Math.min(6, Math.max(2, s.points2.length))} value={s.points2.join('\n')} onChange={(e) => set(i, { points2: lines(e.target.value).slice(0, 10) })} />
                )}
              </div>
            )}
            {s.image && <figure className="kw-kp-outline-img"><img src={s.image.src} alt={s.image.alt} /><figcaption>{s.image.alt || 'Picture from the document'}</figcaption></figure>}
            <details>
              <summary>Speaker notes{s.sources.length ? ' and source' : ''}</summary>
              <textarea aria-label={`Slide ${i + 1} speaker notes`} rows={3} value={s.notes} maxLength={4000} onChange={(e) => set(i, { notes: e.target.value })} />
              {s.sources.length > 0 && <p className="kw-ds-hint">From: {s.sources.join('; ')}</p>}
            </details>
          </li>
        ))}
      </ol>
      <p className="kw-ds-hint">{outline.slides.length} of at most {MAX_OUTLINE_SLIDES} slides. Points are one per line. Lines in [square brackets] are placeholders for you to replace.</p>
    </div>
  );
}
