/**
 * Organise pages: rotate, delete, reorder (buttons or drag), add pages from
 * other PDFs, and save the result — or just the selected pages — as a new PDF.
 * Works on the device; the original file is never changed.
 */
import { useEffect, useRef, useState } from 'react';
import type * as pdfjs from 'pdfjs-dist';
import { loadPdfRuntime } from '../../lib/pdfRuntime';
import { buildPdf, movePages, turn, type PagePlan } from '../../lib/pdfOrganise';
import { ocrSummaryText } from '../../../packages/kaidocs-engine/src/ocr/policy';
import { makeSearchable, makeSmaller, savePictures } from '../../lib/pdfStudio';
import { downloadBlob } from '../../lib/exportPlainText';
import { useReaderDialogFocus } from './useReaderDialogFocus';
import { PdfPageLayout } from './PdfPageLayout';
import { producePdf } from '../../lib/pdfProductionClient';
import { hasPageLayout, validatePageLayout, PRODUCTION_MAX_PAGES, type PageLayoutOptions } from '../../../packages/kaidocs-engine/src/page-production/layout';
import { resolvePageSize } from '../../../packages/kaidocs-engine/src/page-production/units';
import './pdfPageLayout.css';

interface Source { name: string; bytes: ArrayBuffer; doc: pdfjs.PDFDocumentProxy }
interface Item extends PagePlan { key: string }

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
  const [layout,setLayout]=useState<PageLayoutOptions>({});
  const [layoutOpen,setLayoutOpen]=useState(false);
  const [savedDraft,setSavedDraft]=useState(()=>JSON.stringify({pages:items,layout:{}}));
  const advanced=hasPageLayout(layout)||items.some(i=>i.blank);
  const snapshot=JSON.stringify({pages:items,layout});
  const close=()=>{
    if(busy)return;
    if(snapshot!==savedDraft&&!window.confirm('Discard the unsaved page changes?'))return;
    onClose();
  };
  const root = useReaderDialogFocus(close, true);
  const picker = useRef<HTMLInputElement>(null);
  const working = useRef<AbortController | null>(null);
  const [cancellable, setCancellable] = useState(false);
  let layoutError='';
  try{validatePageLayout(layout);}catch(e){layoutError=e instanceof Error?e.message:'Invalid page setup.';}
  const applyLayout=(next:PageLayoutOptions)=>{setLayout(next);setMessage('');};
  const addBlank=()=>{
    if(items.length>=PRODUCTION_MAX_PAGES)return;
    const size=resolvePageSize('a4','portrait');
    const item:Item={key:`p${nextKey++}`,source:-1,index:0,rotation:0,blank:size};
    const last=items.map(i=>selected.has(i.key)).lastIndexOf(true);
    const at=last<0?items.length:last+1;
    setItems([...items.slice(0,at),item,...items.slice(at)]);
    setSelected(new Set([item.key]));setMessage('Inserted a blank A4 page.');
  };
  useEffect(()=>()=>working.current?.abort(),[]);

  useEffect(() => {
    let off = false;
    void file.arrayBuffer().then((bytes) => { if (!off) setSources([{ name: file.name, bytes, doc: pdf }]); }).catch(()=>{if(!off)setMessage('The original PDF bytes could not be read. Saving is disabled.');});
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
      const { inspectFile, safetySummary } = await import('../../lib/fileSafety');
      const safety = await inspectFile(added);
      if (safety.level === 'blocked' || safety.detected !== 'PDF') { setMessage(`${added.name} was not added. ${safety.level === 'blocked' ? safetySummary(safety) : `It is really a ${safety.detected}, not a PDF.`}`); return; }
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
    if (!sources || busy || working.current || layoutError) return;
    const plan = (only ? items.filter(isSel) : items).map(({ source, index, rotation, blank }) => ({ source, index, rotation, blank }));
    const useProduction=hasPageLayout(layout)||plan.some(p=>p.blank);
    const controller=new AbortController(); working.current=controller;
    setCancellable(useProduction);
    setBusy(only ? 'Saving the selected pages…' : 'Saving the new PDF…');
    setMessage('');
    try {
      const base = file.name.replace(/\.pdf$/i, '');
      const bytes = useProduction
        ? await producePdf({sources:sources.map(s=>s.bytes),plan,title:base,layout},controller.signal)
        : await buildPdf(sources.map(s=>s.bytes),plan,base);
      controller.signal.throwIfAborted();
      setCancellable(false);setBusy('Saving PDF copy…');
      const name = `${base} (${only ? 'selected pages' : 'organised'}).pdf`;
      const saved = await downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name);
      if (saved !== false) {
        if(!only||plan.length===items.length)setSavedDraft(snapshot);
        setMessage(`Sent ${name} with ${plan.length} ${plan.length === 1 ? 'page' : 'pages'} to your save/download location. The original is unchanged.`);
      } else setMessage('Save cancelled. Your page changes are unchanged.');
    } catch (e) {
      setMessage(controller.signal.aborted||(e instanceof DOMException&&e.name==='AbortError')?'Cancelled. Nothing was saved.':e instanceof Error ? e.message : 'Could not save the PDF.');
    } finally {
      if(working.current===controller)working.current=null;
      setCancellable(false);setBusy('');
    }
  };

  /** Builds the PDF as it is now organised, then applies one of the PDF Studio tools to it. */
  const tool = async (kind: 'pictures' | 'searchable' | 'smaller') => {
    if (!sources || busy || advanced || working.current) return;
    const controller = new AbortController();
    working.current = controller;
    setCancellable(true);
    setMessage('');
    setBusy('Preparing the pages…');
    const base = file.name.replace(/\.pdf$/i, '');
    try {
      const plan = items.map(({ source, index, rotation }) => ({ source, index, rotation }));
      const unchanged = kind === 'searchable' && sources.length === 1 && items.length === sources[0].doc.numPages && plan.every((p, i) => p.source === 0 && p.index === i && p.rotation === 0);
      const pdfBytes = unchanged ? new Uint8Array(sources[0].bytes) : await buildPdf(sources.map((s) => s.bytes), plan, base, {}, kind === 'searchable');
      if (controller.signal.aborted) throw new DOMException('Cancelled.', 'AbortError');
      if (kind === 'pictures') {
        const r = await savePictures(pdfBytes, setBusy, controller.signal);
        if (!r.count) { setMessage(`No pictures were found in the ${r.pages} ${r.pages === 1 ? 'page' : 'pages'}.`); return; }
        const name = `${base} (pictures).zip`;
        if ((await downloadBlob(r.zip, name)) !== false) setMessage(`Saved ${r.count} ${r.count === 1 ? 'picture' : 'pictures'} as PNG files in ${name}.${r.limited ? ` That is the most KaiWriter saves at once: select fewer pages for the rest.` : ''}`);
      } else if (kind === 'searchable') {
        const r = await makeSearchable(pdfBytes, setBusy, controller.signal);
        if (!r.recognised) { setMessage(r.blank ? 'No new text could be recognised. ' + ocrSummaryText(r) : 'Every page already has text you can search, so nothing needed changing.'); return; }
        if (controller.signal.aborted) throw new DOMException('Cancelled.', 'AbortError');
        const name = `${base} (searchable).pdf`;
        if ((await downloadBlob(new Blob([r.bytes as BlobPart], { type: 'application/pdf' }), name)) !== false)
          setMessage(`Saved ${name}. ${ocrSummaryText(r)}. Pages with any existing text are not OCRed; mixed text/image pages may still contain unread image text. Check names and figures.`);
      } else {
        const r = await makeSmaller(pdfBytes, setBusy, controller.signal);
        if (r.after >= r.before) { setMessage('This PDF has no large photos to make smaller, so it is already as compact as KaiWriter can make it.'); return; }
        const name = `${base} (smaller).pdf`;
        const kb = (n: number) => `${Math.max(1, Math.round(n / 1024)).toLocaleString('en-GB')} KB`;
        if ((await downloadBlob(new Blob([r.bytes as BlobPart], { type: 'application/pdf' }), name)) !== false) setMessage(`Saved ${name}: ${kb(r.after)} instead of ${kb(r.before)}. ${r.photos} ${r.photos === 1 ? 'photo was' : 'photos were'} saved at a slightly lower quality; text and drawings are unchanged.`);
      }
    } catch (e) {
      setMessage(e instanceof DOMException && e.name === 'AbortError' ? 'Cancelled. Nothing was saved.' : e instanceof Error ? e.message : 'That did not work. The original is unchanged.');
    } finally {
      if (working.current === controller) { working.current = null; setCancellable(false); }
      setBusy('');
    }
  };

  return (
    <div ref={root} className="kw-pdf-organise" data-kw-help="pdf-studio" role="dialog" aria-modal="true" aria-label="Organise pages"
      onKeyDown={(e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && anySel && !busy && !(e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable=true]'))) { e.preventDefault(); remove(); } }}>
      <header>
        <div><strong>Organise pages</strong><small>{items.length} {items.length === 1 ? 'page' : 'pages'} · {selected.size} selected · the original file is not changed</small></div>
        <button type="button" disabled={!!busy || !sources || !!layoutError || (advanced&&items.length>PRODUCTION_MAX_PAGES)} onClick={() => void save(false)}>Save as new PDF</button>
        <button type="button" disabled={!!busy || !anySel || !sources || !!layoutError || (advanced&&selected.size>PRODUCTION_MAX_PAGES)} onClick={() => void save(true)}>Save selected pages</button>
        <button type="button" disabled={!!busy} onClick={close}>Close</button>
      </header>
      <nav aria-label="Page tools">
        <button type="button" disabled={!!busy} onClick={() => setSelected(selected.size === items.length ? new Set() : new Set(items.map((i) => i.key)))}>{selected.size === items.length ? 'Select none' : 'Select all'}</button>
        <button type="button" disabled={!anySel || !!busy} onClick={() => rotate(-90)}>Rotate left</button>
        <button type="button" disabled={!anySel || !!busy} onClick={() => rotate(90)}>Rotate right</button>
        <button type="button" disabled={!anySel || !!busy} onClick={() => move(-1)}>Move earlier</button>
        <button type="button" disabled={!anySel || !!busy} onClick={() => move(1)}>Move later</button>
        <button type="button" disabled={!anySel || !!busy} onClick={remove}>Delete</button>
        <button type="button" disabled={!!busy || !sources} onClick={() => picker.current?.click()}>Add pages from a PDF…</button>
        <button type="button" disabled={!!busy || items.length>=PRODUCTION_MAX_PAGES} onClick={addBlank}>Insert blank A4</button>
        <button type="button" disabled={!!busy} aria-expanded={layoutOpen} onClick={()=>setLayoutOpen(!layoutOpen)}>Page setup{advanced?' · on':''}</button>
        <button type="button" disabled={!!busy || !sources || advanced} onClick={() => void tool('searchable')} title="Recognise the text on scanned pages so the PDF can be searched and copied">Make searchable</button>
        <button type="button" disabled={!!busy || !sources || advanced} onClick={() => void tool('pictures')}>Save pictures</button>
        <button type="button" disabled={!!busy || !sources || advanced} onClick={() => void tool('smaller')}>Make smaller</button>
        {busy && cancellable && <button type="button" onClick={() => working.current?.abort()}>Cancel</button>}
        <input ref={picker} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addPdf(f); }} />
      </nav>
      {layoutOpen&&<PdfPageLayout value={layout} onChange={applyLayout} disabled={!!busy}/>}
      {layoutError&&<p role="alert" className="kw-pdf-organise-status">{layoutError}</p>}
      {advanced&&<p className="kw-pdf-organise-status">Page setup and blank sheets are applied to the saved copy. Reopen that copy before using OCR, image extraction or compression.</p>}
      {(busy || message) && <p role="status" className="kw-pdf-organise-status">{busy || message}</p>}
      <ol className="kw-pdf-organise-grid">
        {items.map((it, n) => {
          const src = sources?.[it.source];
          return (
            <li key={it.key} draggable={!busy} onDragStart={() => !busy&&setDragging(it.key)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if(!busy)dropOn(it.key); }} onDragEnd={() => setDragging(null)}>
              <button type="button" aria-pressed={isSel(it)} aria-label={`Page ${n + 1}${it.blank?", blank A4":it.source>0?`, from ${src?.name ?? 'added PDF'}`: ''}${it.rotation ? `, turned ${it.rotation}°` : ''}`} disabled={!!busy}
                onClick={(e) => toggle(it.key, e.shiftKey)}>
                {src ? <PageThumb doc={src.doc} index={it.index} rotation={it.rotation} /> : <canvas width={it.blank&&it.rotation%180?150:110} height={it.blank&&it.rotation%180?110:150} aria-hidden="true" />}
                <span>{n + 1}{it.blank?' · blank':it.source>0?' · added':''}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <footer>Click pages to select them (Shift+click selects a range), then use the tools above. Drag pages to reorder. Delete removes the selected pages. New page copies may not preserve document-level bookmarks or metadata.</footer>
    </div>
  );
}
