/**
 * Organise pages: rotate, delete, reorder (buttons or drag), add pages from
 * other PDFs, and save the result — or just the selected pages — as a new PDF.
 * Works on the device; the original file is never changed.
 */
import { useEffect, useRef, useState } from 'react';
import type * as pdfjs from 'pdfjs-dist';
import { loadPdfRuntime } from '../../lib/pdfRuntime';
import { buildPdf, movePages, turn } from '../../lib/pdfOrganise';
import { downloadBlob } from '../../lib/exportPlainText';
import { useReaderDialogFocus } from './useReaderDialogFocus';

interface Source { name: string; bytes: ArrayBuffer; doc: pdfjs.PDFDocumentProxy }
interface Item { key: string; source: number; index: number; rotation: number }

let nextKey = 0;
const itemsFor = (source: number, count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({ key: `p${nextKey++}`, source, index, rotation: 0 }));

function PageThumb({ doc, index, rotation }: { doc: pdfjs.PDFDocumentProxy; index: number; rotation: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    let task: pdfjs.RenderTask | undefined;
    void (async () => {
      try {
        const page = await doc.getPage(index + 1);
        if (cancelled || !ref.current) return;
        const angle = (page.rotate + rotation) % 360;
        const v = page.getViewport({ scale: 1, rotation: angle });
        const viewport = page.getViewport({ scale: 150 / Math.max(v.width, v.height), rotation: angle });
        ref.current.width = viewport.width;
        ref.current.height = viewport.height;
        task = page.render({ canvas: ref.current, viewport });
        await task.promise;
      } catch { /* leave the thumbnail blank */ }
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, index, rotation]);
  return <canvas ref={ref} width={110} height={150} aria-hidden="true" />;
}

export function PdfOrganiser({ file, pdf, onClose }: { file: File; pdf: pdfjs.PDFDocumentProxy; onClose: () => void }) {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [items, setItems] = useState<Item[]>(() => itemsFor(0, pdf.numPages));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [dragging, setDragging] = useState<string | null>(null);
  const root = useReaderDialogFocus(onClose, true);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let off = false;
    void file.arrayBuffer().then((bytes) => { if (!off) setSources([{ name: file.name, bytes, doc: pdf }]); });
    return () => { off = true; };
  }, [file, pdf]);

  const isSel = (i: Item) => selected.has(i.key);
  const anySel = selected.size > 0;
  const toggle = (key: string, range: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (range && prev.size) {
        const keys = items.map((i) => i.key);
        const last = keys.findIndex((k) => prev.has(k));
        const at = keys.indexOf(key);
        for (let k = Math.min(last, at); k <= Math.max(last, at); k++) next.add(keys[k]);
      } else if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const rotate = (by: 90 | -90) => setItems((list) => list.map((i) => (isSel(i) ? { ...i, rotation: turn(i.rotation, by) } : i)));
  const remove = () => {
    if (items.every(isSel)) { setMessage('A PDF needs at least one page. Keep at least one page.'); return; }
    setItems((list) => list.filter((i) => !isSel(i)));
    setSelected(new Set());
  };
  const move = (dir: -1 | 1) => setItems((list) => movePages(list, isSel, dir));
  const dropOn = (target: string) => {
    if (!dragging || dragging === target) return;
    setItems((list) => {
      const moving = selected.has(dragging) ? list.filter(isSel) : list.filter((i) => i.key === dragging);
      const rest = list.filter((i) => !moving.includes(i));
      const at = rest.findIndex((i) => i.key === target);
      return at < 0 ? list : [...rest.slice(0, at), ...moving, ...rest.slice(at)];
    });
    setDragging(null);
  };

  const addPdf = async (added: File) => {
    if (!sources) return;
    setBusy('Adding pages…');
    setMessage('');
    try {
      const bytes = await added.arrayBuffer();
      const runtime = await loadPdfRuntime();
      const doc = await runtime.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
      const source = sources.length;
      setSources([...sources, { name: added.name, bytes, doc }]);
      const fresh = itemsFor(source, doc.numPages);
      setItems((list) => {
        const lastSel = list.map(isSel).lastIndexOf(true);
        const at = lastSel < 0 ? list.length : lastSel + 1;
        return [...list.slice(0, at), ...fresh, ...list.slice(at)];
      });
      setSelected(new Set(fresh.map((i) => i.key)));
      setMessage(`Added ${doc.numPages} ${doc.numPages === 1 ? 'page' : 'pages'} from ${added.name}.`);
    } catch (e) {
      setMessage(e instanceof Error && /password/i.test(e.message) ? 'That PDF is password-protected, so its pages cannot be added.' : 'That file could not be read as a PDF.');
    } finally {
      setBusy('');
    }
  };

  const save = async (only: boolean) => {
    if (!sources) return;
    const plan = (only ? items.filter(isSel) : items).map(({ source, index, rotation }) => ({ source, index, rotation }));
    setBusy(only ? 'Saving the selected pages…' : 'Saving the new PDF…');
    setMessage('');
    try {
      const base = file.name.replace(/\.pdf$/i, '');
      const bytes = await buildPdf(sources.map((s) => s.bytes), plan, base);
      const name = `${base} (${only ? 'selected pages' : 'organised'}).pdf`;
      const saved = await downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name);
      if (saved !== false) setMessage(`Saved ${name} with ${plan.length} ${plan.length === 1 ? 'page' : 'pages'}. The original is unchanged.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save the PDF.');
    } finally {
      setBusy('');
    }
  };

  return (
    <div ref={root} className="kw-pdf-organise" role="dialog" aria-modal="true" aria-label="Organise pages"
      onKeyDown={(e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && anySel && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); remove(); } }}>
      <header>
        <div><strong>Organise pages</strong><small>{items.length} {items.length === 1 ? 'page' : 'pages'} · {selected.size} selected · the original file is not changed</small></div>
        <button type="button" disabled={!!busy || !sources} onClick={() => void save(false)}>Save as new PDF</button>
        <button type="button" disabled={!!busy || !anySel || !sources} onClick={() => void save(true)}>Save selected pages</button>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <nav aria-label="Page tools">
        <button type="button" onClick={() => setSelected(selected.size === items.length ? new Set() : new Set(items.map((i) => i.key)))}>{selected.size === items.length ? 'Select none' : 'Select all'}</button>
        <button type="button" disabled={!anySel} onClick={() => rotate(-90)}>Rotate left</button>
        <button type="button" disabled={!anySel} onClick={() => rotate(90)}>Rotate right</button>
        <button type="button" disabled={!anySel} onClick={() => move(-1)}>Move earlier</button>
        <button type="button" disabled={!anySel} onClick={() => move(1)}>Move later</button>
        <button type="button" disabled={!anySel} onClick={remove}>Delete</button>
        <button type="button" disabled={!!busy || !sources} onClick={() => picker.current?.click()}>Add pages from a PDF…</button>
        <input ref={picker} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addPdf(f); }} />
      </nav>
      {(busy || message) && <p role="status" className="kw-pdf-organise-status">{busy || message}</p>}
      <ol className="kw-pdf-organise-grid">
        {items.map((it, n) => {
          const src = sources?.[it.source];
          return (
            <li key={it.key} draggable onDragStart={() => setDragging(it.key)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); dropOn(it.key); }} onDragEnd={() => setDragging(null)}>
              <button type="button" aria-pressed={isSel(it)} aria-label={`Page ${n + 1}${it.source ? `, from ${src?.name ?? 'added PDF'}` : ''}${it.rotation ? `, turned ${it.rotation}°` : ''}`}
                onClick={(e) => toggle(it.key, e.shiftKey)}>
                {src ? <PageThumb doc={src.doc} index={it.index} rotation={it.rotation} /> : <canvas width={110} height={150} aria-hidden="true" />}
                <span>{n + 1}{it.source ? ' · added' : ''}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <footer>Click pages to select them (Shift+click selects a range), then use the tools above. Drag pages to reorder. Delete removes the selected pages.</footer>
    </div>
  );
}
