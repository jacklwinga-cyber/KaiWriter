/** KaiPresent's start page: new presentation (blank, any size) and the presentations in this workspace. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SLIDE_SIZES, customSize, newPresentation, type Presentation, type SlideSize } from '../../lib/present/model';
import { deletePresentation, duplicatePresentation, fromTemplate, listPresentations, savePresentation, searchPresentations } from '../../lib/present/store';
import { getStorageOwner } from '../../lib/idb';
import { layoutSlide } from '../../lib/present/layouts';
import { PRESENTATION_TEMPLATES, presentationFromTemplate } from '../../lib/present/templates';
import { canvasMeasure } from '../../lib/design/render';
import { fitText } from '../design/fitText';
import { SlideThumb } from './SlideThumb';
import { PlanPanel } from './PlanPanel';
import './present.css';

/** Re-encodes a picture the editor can't keep as it is (a GIF, or one that is very large) as a JPEG of at most 3000 px. */
const shrinkImage = (url: string) => new Promise<string | null>((resolve) => {
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    if (!g) { resolve(null); return; }
    g.drawImage(img, 0, 0, c.width, c.height);
    const out = c.toDataURL(url.startsWith('data:image/png') || url.startsWith('data:image/gif') ? 'image/png' : 'image/jpeg', 0.88);
    resolve(out.length < 12_000_000 ? out : c.toDataURL('image/jpeg', 0.8));
  };
  img.onerror = () => resolve(null);
  img.src = url;
});

const when = (t: number) => new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function PresentationsHome() {
  const navigate = useNavigate();
  // “Convert to presentation” in the document editor opens this page with the document chosen.
  const [params] = useSearchParams();
  const convertDocId = params.get('convert');
  const [list, setList] = useState<Presentation[] | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'recent' | 'name'>('recent');
  const [sizeId, setSizeId] = useState(SLIDE_SIZES[0].id);
  const [custom, setCustom] = useState({ w: 1280, h: 720 });
  const [status, setStatus] = useState('');
  const refresh = useCallback(async () => {
    try { setList(await listPresentations()); } catch { setList([]); setStatus('Could not read presentations from this device’s storage.'); }
  }, []);
  // Reload when the signed-in workspace changes, so one account's presentations never show in another's.
  const owner = getStorageOwner();
  useEffect(() => {
    let live = true;
    listPresentations().then((l) => { if (live) setList(l); }, () => { if (live) { setList([]); setStatus('Could not read presentations from this device’s storage.'); } });
    return () => { live = false; };
  }, [owner]);

  const size: SlideSize = sizeId === 'custom' ? customSize(custom.w, custom.h) : SLIDE_SIZES.find((s) => s.id === sizeId)!;
  const open = async (p: Presentation) => {
    try { await savePresentation(p); navigate(`/present/${p.id}`); } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not create the presentation.'); }
  };
  // A blank presentation starts with a title slide, as most talks do.
  const create = () => {
    const base = newPresentation('Untitled presentation', size);
    const s = layoutSlide(base, 'title', 'Slide 1');
    return open({ ...base, deck: { ...base.deck, artboards: [s.artboard] }, slides: { [s.artboard.id]: s.meta } });
  };
  const [importNote, setImportNote] = useState<{ ok: boolean; text: string; list: string[]; id?: string } | null>(null);
  // A file always becomes a new presentation; nothing on the device is replaced.
  const openFile = async (f: File) => {
    setImportNote({ ok: true, text: `Reading “${f.name}”…`, list: [] });
    try {
      const isPptx = /\.pptx$/i.test(f.name) || f.type.includes('presentationml');
      const r = isPptx
        ? await (await import('../../lib/present/pptxImport')).readPptxNamed(f, { shrinkImage })
        : await (await import('../../lib/present/nativeFile')).readNativeFile(f);
      const saved = await savePresentation(r.presentation);
      await refresh();
      const n = saved.deck.artboards.length;
      if (!r.warnings.length) { navigate(`/present/${saved.id}`); return; }
      setImportNote({ ok: true, text: `Opened “${f.name}” as a new presentation with ${n} slide${n === 1 ? '' : 's'}. Please check these:`, list: r.warnings, id: saved.id });
    } catch (e) {
      setImportNote({ ok: false, text: e instanceof Error ? e.message : 'That file could not be opened.', list: [] });
    }
  };
  const measure = useMemo(() => canvasMeasure(), []);
  const fit = useCallback((n: Parameters<typeof fitText>[0]) => fitText(n, measure), [measure]);
  // The templates at the chosen size, for their previews; a fresh copy is made when one is used.
  const previews = useMemo(() => PRESENTATION_TEMPLATES.map((t) => ({ t, p: presentationFromTemplate(t.id, size, fit) })), [size, fit]);
  const startFromTemplate = (id: string, name: string) => { const p = presentationFromTemplate(id, size, fit); if (p) void open({ ...p, name }); };
  const act = async (fn: () => Promise<unknown>, done: string) => {
    try { await fn(); setStatus(done); await refresh(); } catch (e) { setStatus(e instanceof Error ? e.message : 'That did not work.'); }
  };
  const decks = list ? list.filter((p) => !p.template) : [];
  const mine = list ? list.filter((p) => p.template).sort((a, b) => a.template!.category.localeCompare(b.template!.category) || a.name.localeCompare(b.name)) : [];
  const shown = searchPresentations(decks, query, sort);
  return (
    <section className="kw-kp-home" aria-label="Presentations">
      <div className="kw-kp-new">
        <h2>New presentation</h2>
        <div className="kw-kp-sizes" role="radiogroup" aria-label="Slide size">
          {[...SLIDE_SIZES, { id: 'custom', label: 'Custom size', w: 0, h: 0 }].map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={sizeId === s.id} onClick={() => setSizeId(s.id)}>
              <span className="kw-kp-size-shape" aria-hidden style={s.w ? { aspectRatio: `${s.w} / ${s.h}` } : undefined} />
              {s.label}
            </button>
          ))}
        </div>
        {sizeId === 'custom' && (
          <div className="kw-kp-custom">
            <label>Width (px)<input type="number" min={100} max={5000} value={custom.w} onChange={(e) => setCustom({ ...custom, w: Number(e.target.value) })} /></label>
            <label>Height (px)<input type="number" min={100} max={5000} value={custom.h} onChange={(e) => setCustom({ ...custom, h: Number(e.target.value) })} /></label>
          </div>
        )}
        <div className="kw-kp-row">
          <button type="button" className="kw-kp-create" onClick={() => void create()}>Create blank presentation</button>
          <label className="kw-ds-filebtn">Open a file…
            <input type="file" accept=".kaipresent,.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" aria-label="Open a KaiPresent or PowerPoint file"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void openFile(f); }} />
          </label>
        </div>
        <p className="kw-ds-hint">Opening a file makes a new presentation on this device; the file itself is not changed.</p>
        {importNote && (
          <div className={importNote.ok ? 'kw-kp-ok' : 'kw-kp-warn'} role={importNote.ok ? 'status' : 'alert'}>
            {importNote.text}
            {importNote.list.length > 0 && <ul>{importNote.list.map((l, i) => <li key={i}>{l}</li>)}</ul>}
            {importNote.id && <button type="button" className="kw-ds-primary" onClick={() => navigate(`/present/${importNote.id}`)}>Open it</button>}
          </div>
        )}
        <PlanPanel key={convertDocId ?? ''} size={size} fit={fit} convertDocId={convertDocId} onCreate={(p) => void open(p)} />
        <div className="kw-kp-tpl">
          <h3>Start from a template</h3>
          <p className="kw-ds-hint">Original layouts with example text to replace. Everything stays editable and works offline.</p>
          <ul>
            {previews.map(({ t, p }) => (
              <li key={t.id}>
                <button type="button" onClick={() => startFromTemplate(t.id, t.name)} aria-label={`Use the ${t.name} template (${t.category})`}>
                  {p ? <SlideThumb slide={p.deck.artboards[0]} label="" /> : <span className="kw-kp-tplthumb" />}
                  <span className="kw-kp-cat">{t.category}</span>
                  <b>{t.name}</b>
                  <small>{t.description} · {t.slides.length} slides</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {mine.length > 0 && (
        <div className="kw-kp-tpl kw-kp-mytpl" aria-label="Your templates" role="region">
          <h2>Your templates</h2>
          <p className="kw-ds-hint">Saved from your own presentations (in a presentation: Brand ▸ Save as a company template). Using one makes a new copy.</p>
          <ul>
            {mine.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => void open(fromTemplate(t))} aria-label={`Use your template ${t.name}`}>
                  <span className="kw-kp-card-thumb" style={{ aspectRatio: `${t.size.w} / ${t.size.h}` }}>{t.thumb ? <img src={t.thumb} alt="" /> : <SlideThumb slide={t.deck.artboards[0]} label="" />}</span>
                  <span className="kw-kp-cat">{t.template!.category}</span>
                  <b>{t.name}</b>
                  <small>{t.deck.artboards.length} slide{t.deck.artboards.length === 1 ? '' : 's'}</small>
                </button>
                <div className="kw-kp-card-actions">
                  <button type="button" onClick={() => { const name = window.prompt('Rename template', t.name); if (name?.trim()) void act(() => savePresentation({ ...t, name: name.trim().slice(0, 120) }), 'Renamed.'); }}>Rename</button>
                  <button type="button" onClick={() => { if (window.confirm(`Delete the template “${t.name}” from this device? Presentations made from it are not affected.`)) void act(() => deletePresentation(t.id), `Deleted the template ${t.name}.`); }}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="kw-kp-saved">
        <div className="kw-kp-saved-head">
          <h2>Your presentations</h2>
          <input type="search" placeholder="Search presentations" aria-label="Search presentations" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'recent' | 'name')}>
            <option value="recent">Most recent</option><option value="name">Name</option>
          </select>
        </div>
        {status && <p className="kw-kp-status" role="status">{status}</p>}
        {list === null ? <p role="status">Loading…</p> : !shown.length ? <p className="kw-kp-none">{decks.length ? 'No presentations match that search.' : 'No presentations yet. Create one above.'}</p> : (
          <ul className="kw-kp-cards">
            {shown.map((p) => (
              <li key={p.id}>
                <button type="button" className="kw-kp-card-open" onClick={() => navigate(`/present/${p.id}`)} aria-label={`Open ${p.name}`}>
                  <span className="kw-kp-card-thumb" style={{ aspectRatio: `${p.size.w} / ${p.size.h}` }}>{p.thumb && <img src={p.thumb} alt="" />}</span>
                  <strong>{p.favourite ? '★ ' : ''}{p.name}</strong>
                  <small>{p.deck.artboards.length} slide{p.deck.artboards.length === 1 ? '' : 's'}{p.folder ? ` · ${p.folder}` : ''} · {when(p.updatedAt)}</small>
                </button>
                <div className="kw-kp-card-actions">
                  <button type="button" aria-pressed={Boolean(p.favourite)} onClick={() => void act(() => savePresentation({ ...p, favourite: !p.favourite || undefined }), p.favourite ? 'Removed from favourites.' : 'Added to favourites.')}>{p.favourite ? 'Unfavourite' : 'Favourite'}</button>
                  <button type="button" onClick={() => { const name = window.prompt('Rename presentation', p.name); if (name?.trim()) void act(() => savePresentation({ ...p, name: name.trim().slice(0, 120) }), 'Renamed.'); }}>Rename</button>
                  <button type="button" onClick={() => { const folder = window.prompt('Folder (leave empty for none)', p.folder ?? ''); if (folder !== null) void act(() => savePresentation({ ...p, folder: folder.trim().slice(0, 60) || undefined }), folder.trim() ? `Moved to ${folder.trim()}.` : 'Removed from its folder.'); }}>Folder</button>
                  <button type="button" onClick={() => void act(() => savePresentation(duplicatePresentation(p)), `Made a copy of ${p.name}.`)}>Duplicate</button>
                  <button type="button" onClick={() => { if (window.confirm(`Delete “${p.name}” from this device? This cannot be undone.`)) void act(() => deletePresentation(p.id), `Deleted ${p.name}.`); }}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
