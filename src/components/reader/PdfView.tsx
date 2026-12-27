/**
 * PDF reading tools for the local reader: a page with selectable text (and
 * search highlights), a sidebar of page thumbnails and the PDF's bookmarks,
 * and search across every page. Everything stays on the device.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type * as pdfjs from 'pdfjs-dist';
import { loadPdfRuntime } from '../../lib/pdfRuntime';
import { markMatches } from '../../lib/pdfSearch';

type Pdf = pdfjs.PDFDocumentProxy;

/** One page: drawn sharp for the screen, with a text layer you can select, copy and search. */
export function PdfPage({ pdf, page, zoom, rotation, query, onRendering, onText, onError, onSize, onViewport, children }: {
  pdf: Pdf; page: number; zoom: number; rotation: number; query: string;
  onRendering: (busy: boolean) => void; onText: (text: string) => void; onError: (message: string) => void;
  onSize?: (size: { width: number; height: number }) => void;
  /** The page as drawn on screen, for turning screen positions into PDF positions (highlights and notes). */
  onViewport?: (viewport: pdfjs.PageViewport) => void;
  children?: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(0);
  const cb = useRef({ onRendering, onText, onError, onSize, onViewport });
  useEffect(() => { cb.current = { onRendering, onText, onError, onSize, onViewport }; });
  useEffect(() => {
    if (!canvas.current || !layer.current) return;
    cb.current.onRendering(true);
    let cancelled = false;
    let render: pdfjs.RenderTask | undefined;
    let text: { cancel: () => void } | undefined;
    void (async () => {
      try {
        const runtime = await loadPdfRuntime();
        const p = await pdf.getPage(page);
        if (cancelled) return;
        const angle = (p.rotate + rotation) % 360;
        const base = p.getViewport({ scale: 1, rotation: angle });
        cb.current.onSize?.({ width: base.width, height: base.height });
        const scale = zoom * 1.3;
        const viewport = p.getViewport({ scale, rotation: angle });
        if (viewport.width * viewport.height > 24_000_000) throw new Error('Page is too large at this zoom. Reduce zoom.');
        // Draw at the screen's pixel density so text stays sharp on phones and high-resolution displays.
        const ratio = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(24_000_000 / (viewport.width * viewport.height)));
        const target = canvas.current!;
        target.width = Math.floor(viewport.width * ratio);
        target.height = Math.floor(viewport.height * ratio);
        target.style.width = `${Math.floor(viewport.width)}px`;
        target.style.height = `${Math.floor(viewport.height)}px`;
        render = p.render({ canvas: target, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined });
        await render.promise;
        if (cancelled) return;
        cb.current.onRendering(false);
        cb.current.onViewport?.(viewport);
        const content = await p.getTextContent();
        if (cancelled) return;
        cb.current.onText(content.items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : '')).join('').replace(/ +\n/g, '\n').trim());
        const box = layer.current!;
        box.replaceChildren();
        box.style.setProperty('--total-scale-factor', String(scale));
        box.style.setProperty('--scale-round-x', '1px');
        box.style.setProperty('--scale-round-y', '1px');
        const tl = new runtime.TextLayer({ textContentSource: content, container: box, viewport });
        text = tl;
        await tl.render();
        if (!cancelled) setDrawn((n) => n + 1);
      } catch (e) {
        if (cancelled || (e instanceof Error && /cancel/i.test(e.name + e.message))) return;
        cb.current.onRendering(false);
        cb.current.onError(e instanceof Error ? e.message : 'Could not render this page.');
      }
    })();
    return () => { cancelled = true; render?.cancel(); text?.cancel(); };
  }, [pdf, page, zoom, rotation]);
  useEffect(() => {
    if (!layer.current || !drawn) return;
    markMatches(layer.current, query);
    layer.current.querySelector('mark.kw-pdf-hit')?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [query, drawn]);
  return (
    <div className="kw-pdf-page">
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={layer} className="kw-pdf-text textLayer" aria-label={`PDF page ${page} text`} />
      {children}
    </div>
  );
}

type OutlineItem = { title: string; page: number | null; items: OutlineItem[] };

async function readOutline(pdf: Pdf): Promise<OutlineItem[]> {
  const raw = await pdf.getOutline();
  if (!raw) return [];
  const walk = async (items: typeof raw): Promise<OutlineItem[]> =>
    Promise.all(items.map(async (it) => {
      let page: number | null = null;
      try {
        const dest = typeof it.dest === 'string' ? await pdf.getDestination(it.dest) : it.dest;
        if (Array.isArray(dest) && dest[0]) page = typeof dest[0] === 'number' ? dest[0] + 1 : (await pdf.getPageIndex(dest[0])) + 1;
      } catch { page = null; }
      return { title: it.title || 'Untitled', page, items: await walk(it.items ?? []) };
    }));
  return walk(raw);
}

function Thumb({ pdf, page, current, onPage }: { pdf: Pdf; page: number; current: boolean; onPage: (n: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setSeen(true); }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  useEffect(() => {
    if (!seen || !ref.current) return;
    let cancelled = false;
    let task: pdfjs.RenderTask | undefined;
    void (async () => {
      try {
        const p = await pdf.getPage(page);
        if (cancelled) return;
        const v = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({ scale: 220 / v.width });
        ref.current!.width = viewport.width;
        ref.current!.height = viewport.height;
        task = p.render({ canvas: ref.current!, viewport });
        await task.promise;
      } catch { /* a thumbnail that cannot be drawn stays blank */ }
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [seen, pdf, page]);
  useEffect(() => { if (current) ref.current?.parentElement?.scrollIntoView({ block: 'nearest' }); }, [current]);
  return (
    <button type="button" className="kw-pdf-thumb" aria-current={current ? 'page' : undefined} aria-label={`Page ${page}`} onClick={() => onPage(page)}>
      <canvas ref={ref} width={110} height={142} aria-hidden="true" />
      <span>{page}</span>
    </button>
  );
}

function Outline({ items, onPage }: { items: OutlineItem[]; onPage: (n: number) => void }) {
  return (
    <ul>
      {items.map((it, i) => (
        <li key={i}>
          <button type="button" disabled={!it.page} onClick={() => it.page && onPage(it.page)}>{it.title}</button>
          {it.items.length > 0 && <Outline items={it.items} onPage={onPage} />}
        </li>
      ))}
    </ul>
  );
}

/** Page thumbnails and the PDF's own bookmarks (outline). */
export function PdfSidebar({ pdf, page, onPage, hits }: { pdf: Pdf; page: number; onPage: (n: number) => void; hits: { page: number; count: number }[] | null }) {
  const [tab, setTab] = useState<'pages' | 'bookmarks' | 'results'>('pages');
  const [outline, setOutline] = useState<OutlineItem[] | null>(null);
  useEffect(() => { let off = false; void readOutline(pdf).then((o) => { if (!off) setOutline(o); }).catch(() => setOutline([])); return () => { off = true; }; }, [pdf]);
  // New search results open the Results tab.
  const [shownHits, setShownHits] = useState(hits);
  if (hits !== shownHits) { setShownHits(hits); if (hits) setTab('results'); }
  const pages = Array.from({ length: pdf.numPages }, (_, i) => i + 1);
  return (
    <aside className="kw-pdf-side" aria-label="Pages and bookmarks">
      <div role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'pages'} onClick={() => setTab('pages')}>Pages</button>
        <button type="button" role="tab" aria-selected={tab === 'bookmarks'} onClick={() => setTab('bookmarks')}>Bookmarks</button>
        {hits && <button type="button" role="tab" aria-selected={tab === 'results'} onClick={() => setTab('results')}>Results</button>}
      </div>
      {tab === 'pages' && <div className="kw-pdf-thumbs">{pages.map((n) => <Thumb key={n} pdf={pdf} page={n} current={n === page} onPage={onPage} />)}</div>}
      {tab === 'bookmarks' && (outline === null ? <p>Reading bookmarks…</p> : outline.length ? <nav className="kw-pdf-outline"><Outline items={outline} onPage={onPage} /></nav> : <p>This PDF has no bookmarks.</p>)}
      {tab === 'results' && hits && (hits.length ? (
        <ul className="kw-pdf-results">
          {hits.map((h) => <li key={h.page}><button type="button" aria-current={h.page === page ? 'page' : undefined} onClick={() => onPage(h.page)}>Page {h.page} · {h.count} {h.count === 1 ? 'match' : 'matches'}</button></li>)}
        </ul>
      ) : <p>No matches. Scanned pages have no text: use Edit / OCR.</p>)}
    </aside>
  );
}
