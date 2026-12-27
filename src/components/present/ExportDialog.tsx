/**
 * Export and share a presentation: PDF slides, a handout with notes, slide pictures, an outline,
 * the KaiPresent file and PowerPoint. Each file is made, checked, then saved or shared, and the
 * dialog says exactly what was produced (or why not).
 */
import { useEffect, useRef, useState } from 'react';
import type { Presentation } from '../../lib/present/model';
import { downloadBlob } from '../../lib/exportPlainText';

export type ExportFormat = 'pdf' | 'handout' | 'png' | 'jpeg' | 'outline' | 'kaipresent' | 'pptx';
const FORMATS: Array<{ id: ExportFormat; label: string; hint: string; scoped: boolean }> = [
  { id: 'pptx', label: 'PowerPoint (.pptx)', hint: 'Editable slides in the PowerPoint format. Effects PowerPoint can’t draw become pictures, and are listed.', scoped: false },
  { id: 'pdf', label: 'PDF slides', hint: 'One page per slide, with selectable text.', scoped: true },
  { id: 'handout', label: 'PDF handout with notes', hint: 'One A4 page per slide: the slide, then its speaker notes.', scoped: true },
  { id: 'png', label: 'PNG pictures', hint: '1920 pixels wide. Several slides come as a ZIP.', scoped: true },
  { id: 'jpeg', label: 'JPEG pictures', hint: 'Smaller files, 1920 pixels wide. Several slides come as a ZIP.', scoped: true },
  { id: 'outline', label: 'Outline (text)', hint: 'Slide titles and their text, as Markdown.', scoped: true },
  { id: 'kaipresent', label: 'KaiPresent file (.kaipresent)', hint: 'The whole presentation, to open again in KaiWriter on any device.', scoped: false },
];

const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function ExportDialog({ p, currentId, onClose }: { p: Presentation; currentId: string; onClose: () => void }) {
  const [format, setFormat] = useState<ExportFormat>('pptx');
  const [scope, setScope] = useState<'all' | 'shown' | 'current'>('all');
  const [notes, setNotes] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; report?: string[] } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const def = FORMATS.find((f) => f.id === format)!;
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('input,button')?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [busy, onClose]);

  const make = async (): Promise<{ name: string; blob: Blob; note?: string; report?: string[] }> => {
    const ex = await import('../../lib/present/exportPresentation');
    const slides = ex.slidesIn(p, def.scoped ? scope : 'all', currentId);
    if (format === 'pdf') return ex.slidesPdf(p, slides);
    if (format === 'handout') return ex.handoutPdf(p, slides);
    if (format === 'png' || format === 'jpeg') return ex.slidePictures(p, slides, format);
    if (format === 'outline') return { name: ex.fileName(p, 'md', ' (outline)'), blob: new Blob([ex.presentationOutline(p, slides, notes)], { type: 'text/markdown;charset=utf-8' }) };
    if (format === 'kaipresent') {
      const { writeNativeFile, readNativeFile, NATIVE_EXT } = await import('../../lib/present/nativeFile');
      const blob = await writeNativeFile(p);
      // Read it straight back: the file is only handed over if it opens with every slide.
      const back = await readNativeFile(blob);
      if (back.presentation.deck.artboards.length !== p.deck.artboards.length) throw new Error('The file did not read back with every slide, so it was not saved.');
      return { name: ex.fileName(p, NATIVE_EXT), blob };
    }
    const { presentationPptx } = await import('../../lib/present/pptxExport');
    return presentationPptx(p);
  };

  const run = async (how: 'save' | 'share') => {
    setBusy(true); setResult(null);
    try {
      const f = await make();
      if (!f.blob.size) throw new Error('The file came out empty, so it was not saved.');
      if (how === 'share') {
        const file = new File([f.blob], f.name, { type: f.blob.type });
        if (!navigator.canShare?.({ files: [file] })) throw new Error('This device can’t share files from the browser. Save the file instead, then attach it.');
        try { await navigator.share({ files: [file], title: p.name }); } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') { setResult({ ok: false, text: 'Sharing was cancelled. Nothing was sent.' }); return; } throw e; }
        setResult({ ok: true, text: `Handed “${f.name}” (${size(f.blob.size)}) to the share sheet.`, report: f.report });
        return;
      }
      const saved = await downloadBlob(f.blob, f.name);
      setResult(saved ? { ok: true, text: `Saved “${f.name}” (${size(f.blob.size)}).${f.note ? ` ${f.note}` : ''}`, report: f.report } : { ok: false, text: 'Saving was cancelled.' });
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : 'The export did not finish.' });
    } finally { setBusy(false); }
  };

  return (
    <div className="kw-kp-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="kw-kp-dialog" role="dialog" aria-modal="true" aria-labelledby="kw-kp-export-title" ref={box}>
        <h2 id="kw-kp-export-title">Export or share</h2>
        <fieldset>
          <legend>Format</legend>
          {FORMATS.map((f) => (
            <label key={f.id} className="kw-kp-choice">
              <input type="radio" name="kp-format" checked={format === f.id} onChange={() => { setFormat(f.id); setResult(null); }} />
              <span><b>{f.label}</b><small>{f.hint}</small></span>
            </label>
          ))}
        </fieldset>
        {def.scoped && (
          <fieldset>
            <legend>Slides</legend>
            <label className="kw-ds-check"><input type="radio" name="kp-scope" checked={scope === 'all'} onChange={() => setScope('all')} />All {p.deck.artboards.length} slides</label>
            <label className="kw-ds-check"><input type="radio" name="kp-scope" checked={scope === 'shown'} onChange={() => setScope('shown')} />Only slides shown in the slideshow</label>
            <label className="kw-ds-check"><input type="radio" name="kp-scope" checked={scope === 'current'} onChange={() => setScope('current')} />This slide</label>
          </fieldset>
        )}
        {format === 'outline' && <label className="kw-ds-check"><input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} />Include speaker notes</label>}
        {result && (
          <div className={result.ok ? 'kw-kp-ok' : 'kw-kp-warn'} role={result.ok ? 'status' : 'alert'}>
            {result.text}
            {result.report && result.report.length > 0 && <details open><summary>What changed in the PowerPoint file ({result.report.length})</summary><ul>{result.report.map((r, i) => <li key={i}>{r}</li>)}</ul></details>}
          </div>
        )}
        <div className="kw-kp-dialog-buttons">
          <button type="button" className="kw-ds-primary" disabled={busy} onClick={() => void run('save')}>{busy ? 'Making the file…' : 'Save file'}</button>
          <button type="button" disabled={busy} onClick={() => void run('share')}>Share…</button>
          <button type="button" disabled={busy} onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
