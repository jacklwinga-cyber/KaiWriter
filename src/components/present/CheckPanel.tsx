/**
 * Check a presentation on this device: the slide review (placeholders, cut-off text, overlaps,
 * contrast and more), KaiProofread on slide text and speaker notes, and the thesaurus. Nothing is
 * sent anywhere. Every fix is a normal edit, so Undo reverses it; suggestions can be dismissed.
 */
import { useMemo, useState } from 'react';
import type { Artboard, TextNode } from '../../lib/design/model';
import { remapRuns } from '../../lib/design/richText';
import { offlineDocumentIssues } from '../../lib/offlineDocument';
import { drawDataBlock, isDataBlock } from '../../lib/design/dataBlock';
import { metaOf, updateSlideMeta, type Presentation } from '../../lib/present/model';
import { REVIEW_LABEL, reviewPresentation, type ReviewIssue } from '../../lib/present/review';
import { lookUp, matchCase, POS_LABELS, type ThesaurusEntry } from '../../lib/thesaurus';
import { loadWritingPreferences, saveWritingPreferences } from '../../lib/writingPreferences';
import type { WritingIssue } from '../../lib/writingAssist';

type Scope = 'selected' | 'slide' | 'notes' | 'all';
interface Segment { slideId: string; nodeId: string | null; start: number; text: string }
interface Found { key: string; seg: Segment; offset: number; length: number; original: string; message: string; kind: string; suggestions: string[] }

const isText = (n: { type: string }): n is TextNode => n.type === 'text';
const slideTexts = (a: Artboard) => a.children.filter(isText).filter((n) => !/-kpm-/.test(n.id) && n.text.trim());

/** Replaces part of a text box's text, keeping its styled runs in step. */
function replaceInText(n: TextNode, offset: number, length: number, original: string, next: string): TextNode | null {
  if (n.text.slice(offset, offset + length) !== original) return null;
  const text = n.text.slice(0, offset) + next + n.text.slice(offset + length);
  return { ...n, text, ...(n.runs ? { runs: remapRuns(n.text, text, n.runs, n) } : {}) };
}

export function CheckPanel({ p, slide, selection, change, goTo, select, status }: {
  p: Presentation; slide: Artboard; selection: string[];
  change: (fn: (p: Presentation) => Presentation) => void;
  goTo: (slideId: string) => void; select: (ids: string[]) => void; status: (s: string) => void;
}) {
  const [ignored, setIgnored] = useState<Set<string>>(new Set());
  const issues = useMemo(() => reviewPresentation(p), [p]);
  const shown = issues.filter((i) => !ignored.has(`${i.kind}|${i.slideId}|${i.nodeIds.join(',')}|${i.message}`));
  const [scope, setScope] = useState<Scope>('slide');
  const [lang, setLang] = useState<'en-GB' | 'en-US'>('en-GB');
  const [found, setFound] = useState<Found[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [word, setWord] = useState('');
  const [entry, setEntry] = useState<ThesaurusEntry | null | 'none'>(null);

  const issueKey = (i: ReviewIssue) => `${i.kind}|${i.slideId}|${i.nodeIds.join(',')}|${i.message}`;
  const show = (i: ReviewIssue) => { goTo(i.slideId); if (i.nodeIds.length) window.setTimeout(() => select(i.nodeIds), 0); };
  const markChecked = (i: ReviewIssue) => change((pp) => {
    const meta = metaOf(pp, i.slideId);
    const figure = /“([^”]+)”/.exec(i.message)?.[1];
    return updateSlideMeta(pp, [i.slideId], { check: (meta.check ?? []).filter((f) => f !== figure) });
  });

  const proofread = async () => {
    const segs: Segment[] = [];
    let at = 0;
    const push = (slideId: string, nodeId: string | null, text: string) => { segs.push({ slideId, nodeId, start: at, text }); at += text.length + 2; };
    const slides = scope === 'all' ? p.deck.artboards : [slide];
    for (const a of slides) {
      if (scope !== 'notes') for (const t of slideTexts(a)) if (scope !== 'selected' || selection.includes(t.id)) push(a.id, t.id, t.text);
      if (scope === 'notes' || scope === 'all') { const n = metaOf(p, a.id).notes; if (n.trim()) push(a.id, null, n); }
    }
    if (!segs.length) { setFound([]); status(scope === 'selected' ? 'Select a text box first.' : 'There is no text to check.'); return; }
    setBusy(true);
    try {
      const all: WritingIssue[] = await offlineDocumentIssues(segs.map((s) => s.text).join('\n\n'), lang);
      const out: Found[] = [];
      for (const w of all) {
        const seg = segs.find((s) => w.offset >= s.start && w.offset + w.length <= s.start + s.text.length);
        if (!seg) continue;
        out.push({ key: `${seg.slideId}|${seg.nodeId}|${w.offset}|${w.id}`, seg, offset: w.offset - seg.start, length: w.length, original: w.original, message: w.message, kind: w.kind, suggestions: w.suggestions.slice(0, 4) });
      }
      setFound(out);
      status(out.length ? `${out.length} suggestion${out.length === 1 ? '' : 's'} to look at.` : 'No problems found.');
    } catch (e) { status(e instanceof Error ? e.message : 'The check could not run.'); } finally { setBusy(false); }
  };

  const apply = (f: Found, next: string) => {
    let ok = true;
    change((pp) => {
      if (f.seg.nodeId === null) {
        const notes = metaOf(pp, f.seg.slideId).notes;
        if (notes.slice(f.offset, f.offset + f.length) !== f.original) { ok = false; return pp; }
        return updateSlideMeta(pp, [f.seg.slideId], { notes: notes.slice(0, f.offset) + next + notes.slice(f.offset + f.length) });
      }
      const artboards = pp.deck.artboards.map((a) => (a.id !== f.seg.slideId ? a : {
        ...a, children: a.children.map((n) => {
          if (n.id !== f.seg.nodeId || !isText(n)) return n;
          const r = replaceInText(n, f.offset, f.length, f.original, next);
          if (!r) { ok = false; return n; }
          return r;
        }),
      }));
      return ok ? { ...pp, deck: { ...pp.deck, artboards } } : pp;
    });
    if (!ok) { status('That text has changed since the check. Run the check again.'); return; }
    const delta = next.length - f.length;
    setFound((list) => (list ?? []).filter((x) => x.key !== f.key).map((x) => (x.seg.slideId === f.seg.slideId && x.seg.nodeId === f.seg.nodeId && x.offset > f.offset ? { ...x, offset: x.offset + delta } : x)));
    status(`Changed “${f.original}” to “${next}”. Undo (Ctrl+Z) reverses it.`);
  };
  const dismiss = (f: Found) => setFound((list) => (list ?? []).filter((x) => x.key !== f.key));
  const addWord = (f: Found) => {
    const prefs = loadWritingPreferences();
    if (!prefs.words.includes(f.original)) saveWritingPreferences({ ...prefs, words: [...prefs.words, f.original] });
    setFound((list) => (list ?? []).filter((x) => x.original !== f.original || x.kind !== f.kind));
    status(`Added “${f.original}” to your dictionary.`);
  };

  const single = selection.length === 1 ? slide.children.find((n) => n.id === selection[0] && isText(n)) as TextNode | undefined : undefined;
  const look = async () => {
    const w = word.trim();
    if (!w) return;
    try { setEntry((await lookUp(w)) ?? 'none'); } catch (e) { status(e instanceof Error ? e.message : 'The thesaurus could not be loaded.'); }
  };
  const replaceWord = (syn: string) => {
    if (!single) return;
    const re = new RegExp(`\\b${word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const m = re.exec(single.text);
    if (!m) { status(`“${word}” isn’t in the selected text box.`); return; }
    const next = matchCase(m[0], syn);
    change((pp) => ({ ...pp, deck: { ...pp.deck, artboards: pp.deck.artboards.map((a) => (a.id !== slide.id ? a : { ...a, children: a.children.map((n) => (n.id === single.id && isText(n) ? replaceInText(n, m.index, m[0].length, m[0], next) ?? n : n)) })) } }));
    status(`Replaced “${m[0]}” with “${next}”. Undo (Ctrl+Z) reverses it.`);
  };

  /** Safe one-click fixes for some accessibility issues; each is an ordinary edit that Undo reverses. */
  const onSlide = (slideId: string, fn: (a: Artboard) => Artboard) => change((pp) => ({ ...pp, deck: { ...pp.deck, artboards: pp.deck.artboards.map((a) => (a.id === slideId ? fn(a) : a)) } }));
  const quickFix = (i: ReviewIssue): { label: string; run: () => void } | null => {
    const id = i.nodeIds[0];
    if (!id) return null;
    if (i.kind === 'reading-order') return { label: 'Put the title first', run: () => {
      // Moves the title before the other text in the reading order, without changing what is drawn over what.
      onSlide(i.slideId, (a) => {
        const t = a.children.find((n) => n.id === id);
        const firstText = a.children.findIndex((n) => n.type === 'text' && !/-kpm-/.test(n.id));
        if (!t || firstText < 0) return a;
        const rest = a.children.filter((n) => n.id !== id);
        const covers = (n: Artboard['children'][number]) => n.x < t.x + t.w && n.x + n.w > t.x && n.y < t.y + t.h && n.y + n.h > t.y;
        // Only safe when nothing between its new and old place overlaps it.
        const between = a.children.slice(firstText, a.children.indexOf(t)).filter((n) => n.id !== id && covers(n));
        if (between.length) { status('The title can’t move first without changing how the slide looks: a shape overlaps it. Use the Layers tab to reorder.'); return a; }
        return { ...a, children: [...rest.slice(0, firstText), t, ...rest.slice(firstText)] };
      });
      status('The title is now read first. Undo (Ctrl+Z) reverses it.');
    } };
    if (i.kind === 'alt-text') return { label: 'Mark as decoration', run: () => {
      onSlide(i.slideId, (a) => ({ ...a, children: a.children.map((n) => (n.id === id && n.type === 'image' ? { ...n, decorative: true } : n)) }));
      status('Marked as decoration: screen readers will skip it. To describe it instead, select it and fill in Description.');
    } };
    if (i.kind === 'table-header') return { label: 'Turn on the header row', run: () => {
      onSlide(i.slideId, (a) => ({ ...a, children: a.children.map((n) => (n.id === id && isDataBlock(n) && n.data.kind === 'table' ? drawDataBlock({ ...n, data: { ...n.data, header: true } }) : n)) }));
      status('The first row is now the header row.');
    } };
    return null;
  };

  const fixes = shown.filter((i) => i.severity === 'fix').length;
  return (
    <div className="kw-kp-check">
      <section aria-labelledby="kp-review-h">
        <h3 id="kp-review-h">Review slides</h3>
        <p className="kw-ds-hint">{shown.length ? `${fixes} to fix and ${shown.length - fixes} to check, across ${new Set(shown.map((i) => i.slideId)).size} slide${new Set(shown.map((i) => i.slideId)).size === 1 ? '' : 's'}.` : 'Nothing to fix: no placeholders, cut-off text, overlaps or hard-to-read text found.'}</p>
        <ul className="kw-kp-issues">
          {shown.slice(0, 80).map((i) => (
            <li key={issueKey(i)} className={i.severity === 'fix' ? 'kw-kp-issue-fix' : 'kw-kp-issue-check'}>
              <button type="button" className="kw-kp-issue-go" onClick={() => show(i)}>
                <b>Slide {i.slideNumber} · {REVIEW_LABEL[i.kind]}</b><span>{i.message}</span>
              </button>
              {(() => { const f = quickFix(i); return f ? <button type="button" onClick={f.run}>{f.label}</button> : null; })()}
              {i.kind === 'figure'
                ? <button type="button" onClick={() => markChecked(i)}>I’ve checked it</button>
                : <button type="button" onClick={() => setIgnored(new Set([...ignored, issueKey(i)]))}>Ignore</button>}
            </li>
          ))}
        </ul>
        {shown.length > 80 && <p className="kw-ds-hint">And {shown.length - 80} more.</p>}
      </section>

      <section aria-labelledby="kp-proof-h">
        <h3 id="kp-proof-h">Proofread</h3>
        <label>Check<select aria-label="What to proofread" value={scope} onChange={(e) => { setScope(e.target.value as Scope); setFound(null); }}>
          <option value="selected">The selected text boxes</option><option value="slide">This slide</option>
          <option value="notes">This slide’s speaker notes</option><option value="all">The whole presentation and notes</option>
        </select></label>
        <label>English<select aria-label="English spelling" value={lang} onChange={(e) => { setLang(e.target.value as 'en-GB' | 'en-US'); setFound(null); }}>
          <option value="en-GB">British (UK)</option><option value="en-US">American (US)</option>
        </select></label>
        <button type="button" className="kw-ds-primary" disabled={busy} onClick={() => void proofread()}>{busy ? 'Checking…' : 'Proofread'}</button>
        <p className="kw-ds-hint">Spelling, grammar, punctuation, clarity and style, checked on this device. Suggestions are only applied when you choose one.</p>
        {found && (found.length ? (
          <ul className="kw-kp-proof">
            {found.slice(0, 100).map((f) => (
              <li key={f.key}>
                <button type="button" className="kw-kp-issue-go" onClick={() => { goTo(f.seg.slideId); if (f.seg.nodeId) window.setTimeout(() => select([f.seg.nodeId!]), 0); }}>
                  <b>{f.seg.nodeId ? `Slide ${p.deck.artboards.findIndex((a) => a.id === f.seg.slideId) + 1}` : `Notes, slide ${p.deck.artboards.findIndex((a) => a.id === f.seg.slideId) + 1}`}: “{f.original}”</b>
                  <span>{f.message}</span>
                </button>
                <div className="kw-kp-proof-acts">
                  {f.suggestions.map((s) => <button key={s} type="button" onClick={() => apply(f, s)} aria-label={`Change “${f.original}” to “${s}”`}>{s || '(remove)'}</button>)}
                  {f.kind === 'spelling' && <button type="button" onClick={() => addWord(f)}>Add to dictionary</button>}
                  <button type="button" onClick={() => dismiss(f)}>Dismiss</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="kw-ds-hint" role="status">No problems found.</p>)}
      </section>

      <section aria-labelledby="kp-thes-h">
        <h3 id="kp-thes-h">Thesaurus</h3>
        <form onSubmit={(e) => { e.preventDefault(); void look(); }} className="kw-kp-row">
          <input aria-label="Word to look up" value={word} onChange={(e) => { setWord(e.target.value); setEntry(null); }} placeholder="A word" />
          <button type="submit">Look up</button>
        </form>
        {entry === 'none' && <p className="kw-ds-hint">No entry for “{word}”.</p>}
        {entry && entry !== 'none' && (
          <ul className="kw-kp-thes">
            {entry.senses.slice(0, 8).map((s, i) => (
              <li key={i}>
                <i>{POS_LABELS[s.pos]}</i> {s.gloss}
                <div>{s.synonyms.slice(0, 10).map((syn) => <button key={syn} type="button" disabled={!single} onClick={() => replaceWord(syn)} title={single ? `Use “${syn}” in the selected text box` : 'Select a text box to use a word'}>{syn}</button>)}</div>
              </li>
            ))}
          </ul>
        )}
        <p className="kw-ds-hint">{single ? 'Choose a word to use it in the selected text box. Check that it still fits the meaning.' : 'Select a text box to replace a word in it.'}</p>
      </section>
    </div>
  );
}
