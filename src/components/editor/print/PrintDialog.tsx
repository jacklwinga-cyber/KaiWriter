/**
 * Print and Export as PDF, with a preview of the very PDF that is printed or
 * saved: all pages, the current page or a range ("1-3, 5"), and whether to
 * show tracked changes and list the comments.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, FileDown } from 'lucide-react';
import { parsePageRange, describePages } from '../../../lib/pageRange';
import type { RenderedPage } from '../../../lib/pdfPreview';

type PdfPreviewModule = typeof import('../../../lib/pdfPreview');
type PdfDoc = Awaited<ReturnType<PdfPreviewModule['openPdf']>>;

export interface PrintOptions {
  markup: boolean;
  comments: boolean;
}

interface Props {
  mode: 'print' | 'export';
  /** Makes the whole document's PDF with these options. */
  makePdf: (options: PrintOptions) => Promise<Blob>;
  /** The page the caret is on (editor page). */
  currentPage: number;
  hasMarkup: boolean;
  commentCount: number;
  onExport: (pdf: Blob) => void;
  onClose: () => void;
}

const PREVIEW_WIDTH = 440;

export function PrintDialog({ mode, makePdf, currentPage, hasMarkup, commentCount, onExport, onClose }: Props) {
  const [which, setWhich] = useState<'all' | 'current' | 'range'>('all');
  const [range, setRange] = useState('');
  const [options, setOptions] = useState<PrintOptions>({ markup: hasMarkup, comments: false });
  const [pdf, setPdf] = useState<{ blob: Blob; doc: PdfDoc; lib: PdfPreviewModule } | null>(null);
  const [drawnPages, setDrawnPages] = useState<{ source: unknown; items: RenderedPage[] }>({ source: null, items: [] });
  const [busy, setBusy] = useState<string | null>('Preparing preview…');
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<PdfDoc | null>(null);

  // Make the PDF again when the options change.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [lib, blob] = await Promise.all([import('../../../lib/pdfPreview'), makePdf(options)]);
        const doc = await lib.openPdf(blob);
        if (cancelled) { void doc.destroy(); return; }
        void docRef.current?.destroy();
        docRef.current = doc;
        setPdf({ blob, doc, lib });
        setBusy(null);
      } catch (err) {
        console.error('[KaiWriter] Print preview failed:', err);
        if (!cancelled) { setBusy(null); setError('The preview could not be made.'); }
      }
    })();
    return () => { cancelled = true; };
  }, [makePdf, options]);

  useEffect(() => () => { void docRef.current?.destroy(); }, []);

  const total = pdf?.doc.numPages ?? 0;
  const selection = useMemo((): { pages: number[] } | { error: string } => {
    if (!total) return { pages: [] };
    if (which === 'all') return { pages: Array.from({ length: total }, (_, i) => i + 1) };
    if (which === 'current') return { pages: [Math.min(total, Math.max(1, currentPage))] };
    return parsePageRange(range, total);
  }, [which, range, total, currentPage]);
  const pages = 'pages' in selection ? selection.pages : [];
  const pagesKey = pages.join(',');
  const previews = drawnPages.source === pdf ? drawnPages.items.filter((p) => pages.includes(p.page)) : [];
  const changeOptions = (patch: Partial<PrintOptions>) => {
    setBusy('Preparing preview…');
    setError(null);
    setOptions((o) => ({ ...o, ...patch }));
  };

  // Draw the chosen pages, one after another.
  useEffect(() => {
    if (!pdf || !pages.length) return;
    let cancelled = false;
    const drawn: RenderedPage[] = [];
    void (async () => {
      for (const page of pages) {
        if (cancelled) break;
        const p = await pdf.doc.getPage(page);
        const scale = (PREVIEW_WIDTH / p.getViewport({ scale: 1 }).width) * Math.min(2, window.devicePixelRatio || 1);
        const r = await pdf.lib.renderPage(pdf.doc, page, scale);
        if (cancelled) { URL.revokeObjectURL(r.url); break; }
        drawn.push(r);
        setDrawnPages({ source: pdf, items: [...drawn] });
      }
    })();
    return () => {
      cancelled = true;
      // These pictures stay on screen until the next ones are drawn: free them a little later.
      setTimeout(() => drawn.forEach((r) => URL.revokeObjectURL(r.url)), 10_000);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, pagesKey]);

  useEffect(() => { dialogRef.current?.focus(); }, []);

  const go = async () => {
    if (!pdf || !pages.length) return;
    try {
      if (mode === 'print') {
        setBusy(`Preparing ${pages.length} page${pages.length === 1 ? '' : 's'} for printing…`);
        await pdf.lib.printPdfPages(pdf.doc, pages, (done) => setBusy(`Preparing page ${done} of ${pages.length}…`));
        setBusy(null);
      } else {
        setBusy('Saving…');
        onExport(await pdf.lib.selectPdfPages(pdf.blob, pages));
        setBusy(null);
        onClose();
      }
    } catch (err) {
      console.error('[KaiWriter] Print failed:', err);
      setBusy(null);
      setError(mode === 'print' ? 'The pages could not be printed.' : 'The PDF could not be saved.');
    }
  };

  const field: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 };
  const radio: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, cursor: 'pointer' };
  const title = mode === 'print' ? 'Print' : 'Export as PDF';

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 12, boxShadow: '0 12px 40px rgba(0,0,0,0.3)', display: 'flex', flexWrap: 'wrap', maxWidth: 'min(860px, 100%)', maxHeight: '100%', overflow: 'hidden', outline: 'none' }}
      >
        <div style={{ width: 300, maxWidth: '100%', padding: 20, display: 'flex', flexDirection: 'column', gap: 14, boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" style={{ marginLeft: 'auto', background: 'none', border: 0, color: 'inherit', cursor: 'pointer' }}><X size={18} /></button>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <legend style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Pages</legend>
            <label style={radio}><input type="radio" name="kw-pages" checked={which === 'all'} onChange={() => setWhich('all')} /> All pages{total ? ` (${total})` : ''}</label>
            <label style={radio}><input type="radio" name="kw-pages" checked={which === 'current'} onChange={() => setWhich('current')} /> Current page ({Math.min(total || currentPage, currentPage)})</label>
            <label style={radio}><input type="radio" name="kw-pages" checked={which === 'range'} onChange={() => setWhich('range')} /> Pages:</label>
            <input
              type="text"
              aria-label="Page range"
              placeholder="e.g. 1-3, 5, 8-"
              value={range}
              onFocus={() => setWhich('range')}
              onChange={(e) => { setRange(e.target.value); setWhich('range'); }}
              style={{ ...field, marginLeft: 24 }}
            />
            {which === 'range' && 'error' in selection && range.trim() !== '' && <div role="alert" style={{ color: '#b42318', fontSize: 12, marginLeft: 24 }}>{selection.error}</div>}
          </fieldset>
          {(hasMarkup || commentCount > 0) && <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <legend style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Include</legend>
            <label style={radio} title={hasMarkup ? '' : 'This document has no tracked changes'}>
              <input type="checkbox" checked={options.markup} disabled={!hasMarkup} onChange={(e) => changeOptions({ markup: e.target.checked })} />
              Tracked changes (markup)
            </label>
            <label style={radio} title={commentCount ? '' : 'This document has no comments'}>
              <input type="checkbox" checked={options.comments} disabled={!commentCount} onChange={(e) => changeOptions({ comments: e.target.checked })} />
              Comments{commentCount ? ` (${commentCount}, listed at the end)` : ''}
            </label>
          </fieldset>}
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }} aria-live="polite">
            {busy ?? (pages.length ? `${pages.length === total ? 'All' : describePages(pages)} · ${pages.length} page${pages.length === 1 ? '' : 's'}` : '')}
          </div>
          {error && <div role="alert" style={{ color: '#b42318', fontSize: 13 }}>{error}</div>}
          <div style={{ marginTop: 'auto', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} style={{ ...field, cursor: 'pointer' }}>Cancel</button>
            <button
              type="button"
              onClick={() => void go()}
              disabled={!pdf || !pages.length || Boolean(busy)}
              style={{ ...field, cursor: 'pointer', background: 'var(--brand-primary)', color: '#fff', border: 0, display: 'flex', gap: 6, alignItems: 'center', opacity: !pdf || !pages.length || busy ? 0.6 : 1 }}
            >
              {mode === 'print' ? <Printer size={15} /> : <FileDown size={15} />}
              {mode === 'print' ? 'Print' : 'Save PDF'}
            </button>
          </div>
        </div>
        <div
          aria-label="Preview"
          role="region"
          style={{ width: PREVIEW_WIDTH + 40, maxWidth: '100%', maxHeight: '80vh', overflowY: 'auto', background: 'var(--bg-primary)', padding: 20, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}
        >
          {previews.map((p) => (
            <figure key={p.page} style={{ margin: 0, width: '100%', maxWidth: PREVIEW_WIDTH }}>
              <img src={p.url} alt={`Page ${p.page}`} data-preview-page={p.page} style={{ width: '100%', display: 'block', boxShadow: '0 1px 6px rgba(0,0,0,0.25)', background: '#fff' }} />
              <figcaption style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>Page {p.page} of {total}</figcaption>
            </figure>
          ))}
          {!previews.length && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 40 }}>{busy ?? (pages.length ? '' : 'No pages chosen.')}</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
