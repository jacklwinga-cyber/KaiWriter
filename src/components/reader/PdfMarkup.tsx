/**
 * Highlight text and add notes while reading a PDF. Marks are shown straight away and
 * saved into a new copy of the PDF as standard annotations ("Save with notes").
 */
import { useState } from 'react';
import type * as pdfjs from 'pdfjs-dist';
import { addMarks, HIGHLIGHT_COLOURS, type MarkBox, type PdfMark } from '../../lib/pdfAnnotate';
import { downloadBlob } from '../../lib/exportPlainText';

type Viewport = pdfjs.PageViewport;
const css = (c: [number, number, number], a = 1) => `rgba(${c.map((n) => Math.round(n * 255)).join(',')},${a})`;

export function usePdfMarkup(file: File, setError: (m: string) => void) {
  const [marks, setMarks] = useState<PdfMark[]>([]);
  const [colour, setColour] = useState('Yellow');
  const [placing, setPlacing] = useState(false);
  const [draft, setDraft] = useState<{ page: number; x: number; y: number; left: number; top: number } | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [viewport, setViewport] = useState<Viewport | null>(null);

  /** Turns the text selected on the page into a highlight. */
  const highlight = (page: number) => {
    setSaved('');
    const sel = window.getSelection();
    const layer = document.querySelector('.kw-reader .kw-pdf-text');
    const canvas = document.querySelector('.kw-reader .kw-pdf-page canvas');
    if (!sel || sel.isCollapsed || !layer || !canvas || !viewport || !layer.contains(sel.anchorNode)) { setError('Select some text on the page first, then choose Highlight.'); return; }
    const origin = canvas.getBoundingClientRect();
    const boxes: MarkBox[] = [];
    for (let i = 0; i < sel.rangeCount; i++) {
      for (const r of Array.from(sel.getRangeAt(i).getClientRects())) {
        if (r.width < 1 || r.height < 1) continue;
        const [x1, y1] = viewport.convertToPdfPoint(r.left - origin.left, r.top - origin.top);
        const [x2, y2] = viewport.convertToPdfPoint(r.right - origin.left, r.bottom - origin.top);
        boxes.push({ x1, y1, x2, y2 });
      }
    }
    if (!boxes.length) { setError('Select some text on the page first, then choose Highlight.'); return; }
    setError('');
    setMarks((m) => [...m, { kind: 'highlight', page, boxes, color: HIGHLIGHT_COLOURS[colour] }]);
    sel.removeAllRanges();
  };

  const placeNote = (page: number, e: React.MouseEvent<HTMLDivElement>) => {
    if (!placing || !viewport) return;
    const box = e.currentTarget.getBoundingClientRect();
    const left = e.clientX - box.left, top = e.clientY - box.top;
    const [x, y] = viewport.convertToPdfPoint(left, top);
    setPlacing(false);
    setDraft({ page, x, y, left, top });
    setNote('');
  };

  const save = async () => {
    if (!marks.length || saving) return;
    setSaving(true); setError(''); setSaved('');
    try {
      const out = await addMarks(new Uint8Array(await file.arrayBuffer()), marks);
      const name = `${file.name.replace(/\.pdf$/i, '')} (with notes).pdf`;
      if ((await downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), name)) !== false) {
        const h = marks.filter((m) => m.kind === 'highlight').length, n = marks.length - h;
        setSaved(`Saved ${name} with ${[h && `${h} ${h === 1 ? 'highlight' : 'highlights'}`, n && `${n} ${n === 1 ? 'note' : 'notes'}`].filter(Boolean).join(' and ')}. They open in Acrobat, Preview and web browsers too.`);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'The notes could not be saved. The original is unchanged.'); } finally { setSaving(false); }
  };

  const toolbar = (page: number) => (
    <span className="kw-pdf-markup" role="group" aria-label="Highlights and notes">
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => highlight(page)}>Highlight</button>
      <select aria-label="Highlight colour" value={colour} onChange={(e) => setColour(e.target.value)}>{Object.keys(HIGHLIGHT_COLOURS).map((c) => <option key={c}>{c}</option>)}</select>
      <button type="button" aria-pressed={placing} onClick={() => { setPlacing((p) => !p); setDraft(null); }}>{placing ? 'Click the page…' : 'Add note'}</button>
      <button type="button" disabled={!marks.length} onClick={() => { setMarks((m) => m.slice(0, -1)); setSaved(''); }}>Undo mark</button>
      <button type="button" disabled={!marks.length || saving} onClick={() => void save()}>{saving ? 'Saving…' : `Save with notes${marks.length ? ` (${marks.length})` : ''}`}</button>
    </span>
  );

  const overlay = (page: number) => (
    <div className={`kw-pdf-marks${placing ? ' placing' : ''}`} onClick={(e) => placeNote(page, e)} aria-hidden={!placing && !draft}>
      {viewport && marks.map((m, i) => m.page !== page ? null : m.kind === 'highlight'
        ? m.boxes.map((b, j) => { const [a, c] = viewport.convertToViewportPoint(b.x1, b.y1); const [d, e] = viewport.convertToViewportPoint(b.x2, b.y2); return <span key={`${i}-${j}`} className="kw-pdf-hl" style={{ left: Math.min(a, d), top: Math.min(c, e), width: Math.abs(d - a), height: Math.abs(e - c), background: css(m.color, 0.45) }} />; })
        : (() => { const [l, t] = viewport.convertToViewportPoint(m.x, m.y); return <span key={i} className="kw-pdf-note" title={m.text} style={{ left: l, top: t, background: css(m.color) }}>✎</span>; })())}
      {draft && draft.page === page && (
        <form className="kw-pdf-note-form" style={{ left: draft.left, top: draft.top }} onClick={(e) => e.stopPropagation()}
          onSubmit={(e) => { e.preventDefault(); if (note.trim()) setMarks((m) => [...m, { kind: 'note', page, x: draft.x, y: draft.y, text: note.trim(), color: HIGHLIGHT_COLOURS[colour] }]); setDraft(null); setSaved(''); }}>
          <textarea autoFocus aria-label="Note text" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
          <div><button type="submit" disabled={!note.trim()}>Add note</button><button type="button" onClick={() => setDraft(null)}>Cancel</button></div>
        </form>
      )}
    </div>
  );

  return { marks, saved, toolbar, overlay, setViewport };
}
