/**
 * KaiPresent's editor: the slide list, the slide canvas (KaiStudio's), object properties and
 * speaker notes. The whole presentation is one undoable document; the canvas edits one slide.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  addNodes, alignNodes, cloneNode, distributeNodes, findNode, groupNodes, moveNode, nodeBounds, removeNodes, reorder, ungroup, unionBounds, updateArtboard, updateNodes, walk,
  type AlignMode, type Artboard, type Design, type DesignNode, type GroupNode, type OrderMove,
} from '../../lib/design/model';
import { canvasMeasure } from '../../lib/design/render';
import { listBrandProfiles } from '../../lib/brand/brandStore';
import type { BrandProfile } from '../../lib/brand/brandProfile';
import {
  MAX_SLIDES, SlideLimitError, addSection, copySlides, deleteSlides, duplicateSlides, insertSlides, mergeSlideView, metaOf, moveSlides,
  removeSection, renameSection, slideView, toggleSection, updateSlideMeta, type Presentation, type SlideMeta,
} from '../../lib/present/model';
import {
  AUTO_VERSION_MS, clearPresentationDraft, listPresentationVersions, loadPresentation, presentationDraftNeedsRecovery, readPresentationDraft,
  savePresentation, savePresentationVersion, writePresentationDraft, type PresentationDraft,
} from '../../lib/present/store';
import { CanvasView } from '../design/CanvasView';
import { NodeProperties } from '../design/DesignPanels';
import { SelectionOps } from '../design/PathOpsPanel';
import { DRAG_TYPE, LibraryPanel, type LibraryItem } from '../design/LibraryPanel';
import { LayersPanel } from '../design/LayersPanel';
import { useDesignHistory } from '../design/useDesignHistory';
import { TOOL_LIST, usePrefs } from '../design/studioPrefs';
import type { EditorApi, Tool, View } from '../design/editorTypes';
import { designThumbnail } from '../design/thumbnail';
import { SlidePanel, type SlideCommands } from './SlidePanel';
import { StoryDialog } from './StoryStudio';
import { RefreshDialog } from './RefreshStudio';
import { SlideLibraryDialog } from './SlideLibraryDialog';
import { addLibrarySlide } from '../../lib/present/templates';
import { OverflowWarning, SlideSettings } from './SlideSettings';
import { Slideshow } from './Slideshow';
import { RehearseDialog } from './RehearseDialog';
import { CommentsPanel } from './CommentsPanel';
import { openCount } from '../../lib/present/comments';
import { ExportDialog } from './ExportDialog';
import { DataBlockEditor, DataInsert } from './DataBlockPanel';
import { DiagramEditor, DiagramInsert } from './DiagramPanel';
import { StudioInsert } from './StudioInsert';
import { CheckPanel } from './CheckPanel';
import { AssistPanel } from './AssistPanel';
import { AnimatePanel } from './AnimatePanel';
import { drawDataBlock, isDataBlock, type ChartData, type DiagramData, type TableData } from '../../lib/design/dataBlock';
import { nodeForItem, nodesForFiles, readPicture } from './insertItems';
import { PLACEHOLDER as PROMPTS, addLayoutSlide, applyMaster, fillPicture } from '../../lib/present/layouts';
import { fitText } from '../design/fitText';
import '../design/design.css';
import './present.css';

const PLACEHOLDER: Design = { format: 'kaiwriter-design', version: 2, id: 'none', name: '', brandId: null, createdAt: 0, updatedAt: 0, artboards: [] };
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

export function PresentStudio({ presentationId }: { presentationId: string }) {
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const history = useDesignHistory<Presentation | null>(null);
  const p = history.design;
  const [activeId, setActiveId] = useState('');
  const [selectedSlides, setSelectedSlides] = useState<string[]>([]);
  const [area, setArea] = useState<'slides' | 'canvas'>('canvas');
  const [selection, setSelection] = useState<string[]>([]);
  const [tool, setTool] = useState<Tool>('select');
  const [view, setView] = useState<View>({ zoom: 0.5, x: 40, y: 40 });
  const [snapping, setSnapping] = useState(true);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingPathId, setEditingPathId] = useState<string | null>(null);
  const [side, setSide] = useState<'insert' | 'layers' | 'animate' | 'check' | 'assist' | 'comments'>('insert');
  const [status, setStatus] = useState('');
  const [storyOpen, setStoryOpen] = useState(false);
  const [refreshOpen, setRefreshOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [brands, setBrands] = useState<BrandProfile[]>([]);
  const [recovery, setRecovery] = useState<PresentationDraft | null>(null);
  const [show, setShow] = useState<{ startId?: string; presenter: boolean; rehearse?: boolean } | null>(null);
  const [rehearseOpen, setRehearseOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [studioPrefs] = usePrefs();
  // The minimap helps on KaiStudio's large canvas; a slide always fits, so it would only cover the slide.
  const prefs = useMemo(() => ({ ...studioPrefs, minimap: false }), [studioPrefs]);
  const root = useRef<HTMLDivElement>(null);
  const clipboard = useRef<{ kind: 'objects'; nodes: DesignNode[] } | { kind: 'slides'; slides: Array<{ artboard: Artboard; meta: SlideMeta }> } | null>(null);
  const lastVersionAt = useRef<number | null>(null);
  const measure = useMemo(() => canvasMeasure(), []);
  const activeRef = useRef(activeId);
  useLayoutEffect(() => { activeRef.current = activeId; }, [activeId]);

  // ---- Open ----
  useEffect(() => {
    let live = true;
    void (async () => {
      const [saved, draft, bs] = await Promise.all([loadPresentation(presentationId).catch(() => null), readPresentationDraft(presentationId).catch(() => null), listBrandProfiles().catch(() => [])]);
      if (!live) return;
      setBrands(bs);
      const start = saved ?? draft?.presentation ?? null;
      if (!start) { setLoadState('missing'); return; }
      history.reset(start);
      setActiveId(start.deck.artboards[0].id);
      setSelectedSlides([start.deck.artboards[0].id]);
      if (saved && presentationDraftNeedsRecovery(draft, saved)) setRecovery(draft);
      else if (!saved && draft) setStatus('Recovered this presentation from the copy kept while you were editing.');
      setLoadState('ready');
    })();
    return () => { live = false; };
    // history.reset is stable; open once per presentation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentationId]);

  // Every change keeps the repeated footer, numbers and logo in step (numbers follow reordering).
  const rawCommit = history.commit as (next: Presentation | ((p: Presentation) => Presentation)) => void;
  const commitP = useCallback((next: Presentation | ((p: Presentation) => Presentation)) => rawCommit((pp) => applyMaster(typeof next === 'function' ? next(pp) : next)), [rawCommit]);
  const change = useCallback((fn: (p: Presentation) => Presentation) => commitP(fn), [commitP]);

  const slide = p?.deck.artboards.find((a) => a.id === activeId) ?? p?.deck.artboards[0] ?? null;

  // ---- Autosave, with a crash-recovery copy and automatic versions ----
  const first = useRef(true);
  useEffect(() => {
    if (!p || loadState !== 'ready' || recovery) return;
    if (first.current) { first.current = false; return; }
    setSaveState('unsaved');
    const changedAt = Date.now();
    const d = window.setTimeout(() => writePresentationDraft(p, changedAt), 150);
    const t = window.setTimeout(() => {
      setSaveState('saving');
      void (async () => {
        const thumb = await designThumbnail({ ...p.deck, artboards: p.deck.artboards.slice(0, 1) }) ?? p.thumb;
        await savePresentation({ ...p, ...(thumb ? { thumb } : {}) });
        await clearPresentationDraft(p.id, changedAt);
        if (lastVersionAt.current === null) lastVersionAt.current = (await listPresentationVersions(p.id).catch(() => []))[0]?.at ?? 0;
        if (Date.now() - lastVersionAt.current >= AUTO_VERSION_MS) { lastVersionAt.current = Date.now(); await savePresentationVersion(p, 'Automatic', true).catch(() => null); }
        setSaveState('saved');
      })().catch((e: unknown) => { setSaveState('error'); setStatus(e instanceof Error ? e.message : 'Could not save this presentation. Your changes are kept in this window.'); });
    }, 800);
    return () => { window.clearTimeout(d); window.clearTimeout(t); };
  }, [p, loadState, recovery]);

  // Warn before leaving while a save is still pending.
  useEffect(() => {
    const f = (e: BeforeUnloadEvent) => { if (saveState === 'unsaved' || saveState === 'saving') { if (p) writePresentationDraft(p); e.preventDefault(); } };
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [saveState, p]);

  // ---- The canvas edits the current slide through a one-slide view of the deck ----
  const viewDesign = useMemo(() => (p ? slideView(p, activeId) : null), [p, activeId]);
  const commitView = useCallback((next: Design | ((d: Design) => Design)) => {
    commitP((pp) => {
      const v = slideView(pp, activeRef.current);
      const nv = typeof next === 'function' ? next(v) : next;
      return nv === v ? pp : { ...mergeSlideView(pp, nv), name: nv.name !== v.name ? nv.name : pp.name };
    });
  }, [commitP]);
  const brand = brands.find((b) => b.id === p?.brandId) ?? null;
  const liveSelection = useMemo(() => (viewDesign ? selection.filter((id) => findNode(viewDesign, id)) : []), [selection, viewDesign]);
  const addToArtboard = useCallback((nodes: DesignNode[]) => {
    commitView((d) => addNodes(d, d.artboards[0].id, nodes));
    setSelection(nodes.map((n) => n.id));
  }, [commitView]);
  const historyGestureStart = history.gestureStart;
  const gestureStart = useCallback((): Design => { const g = historyGestureStart(); return g ? slideView(g, activeRef.current) : viewDesign ?? PLACEHOLDER; }, [historyGestureStart, viewDesign]);
  const api: EditorApi = {
    // Before the presentation opens, the placeholder below is never shown (the loading screen is).
    design: viewDesign ?? PLACEHOLDER, commit: commitView, begin: history.begin, end: history.end,
    gestureStart,
    selection: liveSelection, select: setSelection, activeArtboardId: slide?.id ?? '', setActiveArtboard: () => { /* one slide at a time */ },
    tool, setTool, measure, brand, addToArtboard: (nodes) => addToArtboard(nodes), status: setStatus,
  };

  const fit = useCallback((a: Artboard | null = slide) => {
    if (!a) return;
    const el = root.current?.querySelector('.kw-ds-canvas-wrap');
    const w = el?.clientWidth || 900, h = el?.clientHeight || 500;
    const zoom = Math.max(0.05, Math.min(4, Math.min((w - 60) / a.w, (h - 60) / a.h)));
    setView({ zoom, x: (w - a.w * zoom) / 2, y: (h - a.h * zoom) / 2 });
  }, [slide]);
  useEffect(() => { if (loadState === 'ready') requestAnimationFrame(() => fit()); }, [loadState, activeId, fit]);
  useEffect(() => {
    const el = root.current?.querySelector('.kw-ds-canvas-wrap');
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => fit());
    ro.observe(el);
    return () => ro.disconnect();
  }, [loadState, fit]);

  // ---- Slides ----
  const order = p?.deck.artboards.map((a) => a.id) ?? [];
  const goTo = (id: string) => { setActiveId(id); setSelection([]); setEditingTextId(null); setEditingPathId(null); };
  const selectSlide = (id: string, how: 'one' | 'toggle' | 'range') => {
    setArea('slides');
    if (how === 'toggle') setSelectedSlides((s) => (s.includes(id) ? (s.length > 1 ? s.filter((x) => x !== id) : s) : [...s, id]));
    else if (how === 'range') { const a = order.indexOf(activeId), b = order.indexOf(id); setSelectedSlides(order.slice(Math.min(a, b), Math.max(a, b) + 1)); }
    else setSelectedSlides([id]);
    goTo(id);
  };
  const slideSel = selectedSlides.filter((id) => order.includes(id)).length ? selectedSlides.filter((id) => order.includes(id)) : [activeId];
  const guard = (fn: () => void) => { try { fn(); } catch (e) { setStatus(e instanceof SlideLimitError ? e.message : e instanceof Error ? e.message : 'That did not work.'); } };
  const cmd: SlideCommands = {
    // A new slide takes the current slide's layout; after a title or section slide, title and content.
    add: () => guard(() => { if (!p) return; const l = metaOf(p, activeId).layout; const r = addLayoutSlide(p, !l || l === 'title' || l === 'section' ? 'title-content' : l, activeId); commitP(r.presentation); setSelectedSlides([r.id]); goTo(r.id); }),
    addLayout: (layout) => guard(() => { if (!p) return; const r = addLayoutSlide(p, layout, activeId); commitP(r.presentation); setSelectedSlides([r.id]); goTo(r.id); }),
    openLibrary: () => setLibraryOpen(true),
    duplicate: () => guard(() => { if (!p) return; const r = duplicateSlides(p, slideSel); commitP(r.presentation); setSelectedSlides(r.ids); goTo(r.ids[0]); setStatus(`Duplicated ${r.ids.length} slide${r.ids.length === 1 ? '' : 's'}.`); }),
    remove: () => {
      if (!p || slideSel.length >= order.length) { setStatus('A presentation keeps at least one slide.'); return; }
      const next = deleteSlides(p, slideSel);
      const at = Math.min(order.indexOf(slideSel[0]), next.deck.artboards.length - 1);
      commitP(next);
      const id = next.deck.artboards[Math.max(0, at)].id;
      setSelectedSlides([id]); goTo(id);
      setStatus(`Deleted ${slideSel.length} slide${slideSel.length === 1 ? '' : 's'}. Ctrl+Z brings ${slideSel.length === 1 ? 'it' : 'them'} back.`);
    },
    toggleHidden: () => { if (!p) return; const hide = !slideSel.every((id) => metaOf(p, id).hidden); change((pp) => updateSlideMeta(pp, slideSel, { hidden: hide })); },
    addSection: () => { const name = window.prompt('Section name', 'New section'); if (name !== null) change((pp) => addSection(pp, activeId, name)); },
    renameSection: (id) => { const s = p?.sections.find((x) => x.id === id); const name = s && window.prompt('Section name', s.name); if (name) change((pp) => renameSection(pp, id, name)); },
    removeSection: (id) => change((pp) => removeSection(pp, id)),
    toggleSection: (id) => change((pp) => toggleSection(pp, id)),
    moveTo: (index) => change((pp) => moveSlides(pp, slideSel, index)),
  };

  // ---- Objects ----
  const sel = liveSelection;
  const delObjects = () => { if (sel.length) { commitView((d) => removeNodes(d, sel)); setSelection([]); } };
  const copyObjects = () => { if (!viewDesign) return; const nodes = sel.map((id) => findNode(viewDesign, id)?.node).filter((n): n is DesignNode => Boolean(n)).map((n) => cloneNode(n)); if (nodes.length) { clipboard.current = { kind: 'objects', nodes }; setStatus(`Copied ${nodes.length} object${nodes.length > 1 ? 's' : ''}.`); } };
  const copySlidesNow = () => { if (p) { clipboard.current = { kind: 'slides', slides: copySlides(p, slideSel) }; setStatus(`Copied ${slideSel.length} slide${slideSel.length > 1 ? 's' : ''}.`); } };
  const paste = () => guard(() => {
    const c = clipboard.current;
    if (!c || !p) return;
    if (c.kind === 'objects') { const nodes = c.nodes.map((n) => moveNode(cloneNode(n), 12, 12)); c.nodes = nodes; addToArtboard(nodes.map((n) => cloneNode(n))); return; }
    const fresh = copySlides({ ...p, deck: { ...p.deck, artboards: c.slides.map((s) => s.artboard) }, slides: Object.fromEntries(c.slides.map((s) => [s.artboard.id, s.meta])) }, c.slides.map((s) => s.artboard.id));
    commitP(insertSlides(p, fresh, activeId));
    setSelectedSlides(fresh.map((f) => f.artboard.id)); goTo(fresh[0].artboard.id);
  });
  const group = () => { if (!viewDesign) return; const r = groupNodes(viewDesign, sel); if (r.id) { commitView(r.design); setSelection([r.id]); } };
  const doUngroup = () => { if (!viewDesign) return; let d = viewDesign; const ids: string[] = []; for (const id of sel) { const r = ungroup(d, id); d = r.design; ids.push(...(r.ids.length ? r.ids : [id])); } if (d !== viewDesign) { commitView(d); setSelection(ids); } };
  const order2 = (m: OrderMove) => { if (sel.length) commitView((d) => sel.reduce((dd, id) => reorder(dd, id, m), d)); };
  const align = (m: AlignMode) => { if (sel.length) commitView((d) => alignNodes(d, sel, m, sel.length === 1)); };
  const distribute = (axis: 'h' | 'v') => { if (sel.length >= 3) commitView((d) => distributeNodes(d, sel, axis)); };
  const nudge = (dx: number, dy: number) => { if (sel.length) commitView((d) => updateNodes(d, sel, (n) => (n.locked ? n : moveNode(n, dx, dy)))); };
  const selectAll = () => { if (slide) setSelection(slide.children.filter((n) => !n.locked && !n.hidden).map((n) => n.id)); };

  const addItem = async (item: LibraryItem, at?: { x: number; y: number }) => {
    if (!slide) return;
    if (item.kind === 'colour') {
      if (!sel.length) { setStatus('Select an object first, then choose a colour.'); return; }
      commitView((d) => updateNodes(d, sel, (n) => n.type === 'text' ? { ...n, colour: item.hex } : n.type === 'image' || n.type === 'group' ? n : n.type === 'line' ? { ...n, stroke: item.hex } : { ...n, fill: item.hex }));
      return;
    }
    const node = await nodeForItem(item, slide, brand, at);
    if (node) addToArtboard([node]);
  };
  const addFiles = async (files: File[], at?: { x: number; y: number }) => {
    if (!slide) return;
    const { nodes, problems } = await nodesForFiles(files, slide, at);
    if (nodes.length) addToArtboard(nodes);
    setStatus(problems.length ? problems.join(' ') : nodes.length ? `Added ${nodes.length} picture${nodes.length > 1 ? 's' : ''}.` : '');
  };
  const onDropData = (dt: DataTransfer, _artboardId: string, at: { x: number; y: number }) => {
    const raw = dt.getData(DRAG_TYPE);
    if (raw) { try { void addItem(JSON.parse(raw) as LibraryItem, at); } catch { /* not ours */ } return; }
    if (dt.files?.length) void addFiles([...dt.files], at);
  };

  // Paste pictures from the clipboard onto the slide.
  useEffect(() => {
    const f = (e: ClipboardEvent) => {
      if (isTyping(e.target) || editingTextId) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith('image/'));
      if (files.length) { e.preventDefault(); void addFiles(files); }
    };
    window.addEventListener('paste', f);
    return () => window.removeEventListener('paste', f);
  });

  // ---- Keyboard ----
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  const onKey = (e: KeyboardEvent) => {
    if (!p || recovery || show || exporting || isTyping(e.target) || editingTextId) return;
    if (e.key === 'F5') { e.preventDefault(); setShow({ startId: e.shiftKey ? activeId : undefined, presenter: false }); return; }
    if (e.target instanceof HTMLElement && !root.current?.contains(e.target) && e.target !== document.body) return;
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    const run = (fn: () => void) => { e.preventDefault(); fn(); };
    const onSlides = area === 'slides';
    if (mod && k === 'z') return run(e.shiftKey ? history.redo : history.undo);
    if (mod && k === 'y') return run(history.redo);
    if (mod && k === 'm') return run(cmd.add);
    if (mod && k === 'd') return run(onSlides ? cmd.duplicate : () => { copyObjects(); paste(); });
    if (mod && k === 'c') return run(onSlides ? copySlidesNow : copyObjects);
    if (mod && k === 'x') return run(onSlides ? () => { copySlidesNow(); cmd.remove(); } : () => { copyObjects(); delObjects(); });
    if (mod && k === 'v') return run(paste);
    if (mod && k === 'a') return run(onSlides ? () => setSelectedSlides(order) : selectAll);
    if (mod && k === 'g') return run(e.shiftKey ? doUngroup : group);
    if (mod && k === '0') return run(() => fit());
    if (mod) return;
    if (k === 'delete' || k === 'backspace') {
      if (editingPathId) return;
      return run(onSlides ? cmd.remove : delObjects);
    }
    if (k === 'escape') return run(() => { setSelection([]); setEditingPathId(null); setTool('select'); });
    if (onSlides && (k === 'arrowup' || k === 'arrowdown' || k === 'pageup' || k === 'pagedown')) {
      const i = order.indexOf(activeId) + (k === 'arrowup' || k === 'pageup' ? -1 : 1);
      if (i >= 0 && i < order.length) run(() => selectSlide(order[i], e.shiftKey ? 'range' : 'one'));
      return;
    }
    if (!onSlides && (k === 'pageup' || k === 'pagedown')) {
      const i = order.indexOf(activeId) + (k === 'pageup' ? -1 : 1);
      if (i >= 0 && i < order.length) run(() => { setSelectedSlides([order[i]]); goTo(order[i]); });
      return;
    }
    const step = e.shiftKey ? 10 : 1;
    if (!onSlides && sel.length) {
      if (k === 'arrowleft') return run(() => nudge(-step, 0));
      if (k === 'arrowright') return run(() => nudge(step, 0));
      if (k === 'arrowup') return run(() => nudge(0, -step));
      if (k === 'arrowdown') return run(() => nudge(0, step));
    }
  };
  useEffect(() => { keys.current = onKey; });
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  const recover = (use: boolean) => {
    if (use && recovery) { history.reset(recovery.presentation); setActiveId(recovery.presentation.deck.artboards[0].id); setStatus('Recovered the changes that had not been saved.'); }
    else if (p) void clearPresentationDraft(p.id);
    setRecovery(null);
  };
  const saveVersionNow = async () => {
    if (!p) return;
    const label = window.prompt('Name this version', `Version ${new Date().toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}`);
    if (label === null) return;
    try { await savePresentationVersion(p, label); lastVersionAt.current = Date.now(); setStatus(`Saved the version “${label}”.`); } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not save a version.'); }
  };

  if (loadState === 'loading') return <div className="kw-kp-empty" role="status">Opening presentation…</div>;
  if (loadState === 'missing' || !p || !slide || !viewDesign) {
    return <div className="kw-kp-empty" role="alert"><h1>Presentation not found</h1><p>This presentation isn’t in this workspace on this device.</p><Link to="/app?view=present">Back to presentations</Link></div>;
  }

  const selNodes = sel.map((id) => findNode(viewDesign, id)).filter(Boolean);
  const single = selNodes.length === 1 ? selNodes[0]! : null;
  const selBox = unionBounds(selNodes.map((h) => nodeBounds(h!.node)));
  let objectCount = 0; walk(slide.children, () => { objectCount++; });
  const meta = metaOf(p, slide.id);
  const index = order.indexOf(slide.id);
  const saveText = saveState === 'saved' ? 'Saved on this device' : saveState === 'saving' ? 'Saving…' : saveState === 'unsaved' ? 'Unsaved changes' : 'Not saved';

  /** Puts a new table, chart or diagram in the slide's empty body box if there is one, else in the middle. */
  const insertBlock = (g: GroupNode) => {
    // An empty body box on the slide (“Click twice to add text”) gives the table, chart or diagram its place.
    const roles = metaOf(p, slide.id).roles ?? {};
    const box = slide.children.find((n) => roles[n.id] === 'body' && n.type === 'text' && n.text === PROMPTS.body);
    if (box && isDataBlock(g)) {
      const placed = drawDataBlock(g, { x: box.x, y: box.y, w: box.w, h: Math.min(box.h, p.size.h - box.y) });
      commitView((d) => addNodes(removeNodes(d, [box.id]), d.artboards[0].id, [placed]));
      setSelection([placed.id]);
    } else addToArtboard([g]);
    setStatus(`Added a ${g.name.toLowerCase()}. Edit it on the right.`);
  };

  return (
    <div className="kw-ds kw-kp" ref={root} data-studio-theme={prefs.theme === 'auto' ? undefined : prefs.theme}>
      <div className="kw-ds-top" role="toolbar" aria-label="Presentation">
        <Link to="/app?view=present" className="kw-kp-back" aria-label="Back to presentations">←</Link>
        <input className="kw-ds-name" aria-label="Presentation name" value={p.name} maxLength={120} onChange={(e) => change((pp) => ({ ...pp, name: e.target.value.slice(0, 120), deck: { ...pp.deck, name: e.target.value.slice(0, 120) } }))} />
        <label className="kw-ds-text">Brand
          <select value={p.brandId ?? ''} onChange={(e) => change((pp) => ({ ...pp, brandId: e.target.value || null, deck: { ...pp.deck, brandId: e.target.value || null } }))}>
            <option value="">None</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <span className="kw-ds-spacer" />
        <span className={`kw-kp-save is-${saveState}`} role="status" aria-live="polite">{saveText}</span>
        <button type="button" onClick={() => void saveVersionNow()}>Save version</button>
        <button type="button" onClick={() => setStoryOpen(true)} title="Plan the story: audience, key message and the order of the sections">Storyboard</button>
        <button type="button" onClick={() => setRefreshOpen(true)} title="Improve this presentation without starting again: a report by slide, new designs, layouts, diagrams, charts and versions">Refresh</button>
        <button type="button" onClick={() => setExporting(true)} title="PowerPoint, PDF, pictures, outline or a KaiPresent file">Export / share</button>
        <span className="kw-kp-play" role="group" aria-label="Slideshow">
          <button type="button" className="kw-ds-primary" onClick={() => setShow({ presenter: false })} title="Play from the first slide (F5)">▶ Play</button>
          <button type="button" onClick={() => setShow({ startId: slide.id, presenter: false })} title="Play from this slide (Shift+F5)">From this slide</button>
          <button type="button" onClick={() => setShow({ startId: slide.id, presenter: true })} title="Your view: the next slide, notes and a timer">Presenter view</button>
          <button type="button" onClick={() => setRehearseOpen(true)} title="Practise the talk and see how long each slide takes">Rehearse</button>
        </span>
      </div>
      {libraryOpen && <SlideLibraryDialog p={p} fit={(n) => fitText(n, measure)} onClose={() => setLibraryOpen(false)}
        onAdd={(id) => guard(() => { const r = addLibrarySlide(p, id, slide.id, (n) => fitText(n, measure)); if (!r) return; setLibraryOpen(false); commitP(r.presentation); setSelectedSlides([r.id]); goTo(r.id); setStatus('Added the slide after the current one. Ctrl+Z undoes this.'); })} />}
      {storyOpen && <StoryDialog p={p} change={change} fit={(n) => fitText(n, measure)} status={setStatus} onClose={() => setStoryOpen(false)} />}
      {refreshOpen && <RefreshDialog p={p} change={change} brands={brands} status={setStatus} onClose={() => setRefreshOpen(false)}
        goTo={(id) => { setRefreshOpen(false); setSelectedSlides([id]); goTo(id); }} />}
      {exporting && <ExportDialog p={p} currentId={slide.id} onClose={() => setExporting(false)} />}
      {show && <Slideshow p={p} startId={show.startId} presenter={show.presenter} rehearse={show.rehearse}
        onExit={(last, seconds) => {
          setShow(null);
          if (seconds && Object.keys(seconds).length) { change((pp) => ({ ...pp, rehearsal: { at: Date.now(), seconds } })); setRehearseOpen(true); return; }
          if (show.rehearse) { setRehearseOpen(true); return; }
          if (last) { setSelectedSlides([last]); goTo(last); }
        }} />}
      {rehearseOpen && !show && <RehearseDialog p={p} change={change} status={setStatus} onClose={() => setRehearseOpen(false)}
        onStart={() => setShow({ presenter: true, rehearse: true })}
        goTo={(id) => { setRehearseOpen(false); setSelectedSlides([id]); goTo(id); }} />}
      {recovery && (
        <div className="kw-ds-recover" role="alert">
          <span>Changes made {new Date(recovery.savedAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })} weren’t saved before KaiWriter closed.</span>
          <button type="button" className="kw-ds-primary" onClick={() => recover(true)}>Recover changes</button>
          <button type="button" onClick={() => recover(false)}>Keep the saved copy</button>
        </div>
      )}
      <div className="kw-ds-bar" role="toolbar" aria-label="Edit and arrange">
        <button type="button" onClick={history.undo} disabled={!history.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">↶</button>
        <button type="button" onClick={history.redo} disabled={!history.canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">↷</button>
        <span className="kw-ds-sep" />
        <button type="button" onClick={group} disabled={sel.length < 2} title="Group (Ctrl+G)">Group</button>
        <button type="button" onClick={doUngroup} disabled={!selNodes.some((h) => h!.node.type === 'group')} title="Ungroup (Ctrl+Shift+G)">Ungroup</button>
        <span className="kw-ds-sep" />
        {([['left', '⇤', 'Align left'], ['hcenter', '↔', 'Align centre'], ['right', '⇥', 'Align right'], ['top', '⤒', 'Align top'], ['vcenter', '↕', 'Align middle'], ['bottom', '⤓', 'Align bottom']] as Array<[AlignMode, string, string]>).map(([m, icon, label]) =>
          <button key={m} type="button" disabled={!sel.length} onClick={() => align(m)} title={`${label}${sel.length === 1 ? ' (to the slide)' : ''}`} aria-label={label}>{icon}</button>)}
        <button type="button" disabled={sel.length < 3} onClick={() => distribute('h')} title="Distribute horizontally: equal gaps between three or more objects" aria-label="Distribute horizontally">⇹</button>
        <button type="button" disabled={sel.length < 3} onClick={() => distribute('v')} title="Distribute vertically: equal gaps between three or more objects" aria-label="Distribute vertically">⇳</button>
        <span className="kw-ds-sep" />
        <button type="button" disabled={!sel.length} onClick={() => order2('front')} title="Bring to front" aria-label="Bring to front">⇈</button>
        <button type="button" disabled={!sel.length} onClick={() => order2('back')} title="Send to back" aria-label="Send to back">⇊</button>
        <span className="kw-ds-sep" />
        <label className="kw-ds-check"><input type="checkbox" checked={snapping} onChange={(e) => setSnapping(e.target.checked)} />Snap</label>
        <span className="kw-ds-spacer" />
        <button type="button" onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.05, v.zoom * 0.8) }))} aria-label="Zoom out">−</button>
        <button type="button" onClick={() => fit()} title="Fit the slide (Ctrl+0)">{Math.round(view.zoom * 100)}%</button>
        <button type="button" onClick={() => setView((v) => ({ ...v, zoom: Math.min(8, v.zoom * 1.25) }))} aria-label="Zoom in">+</button>
      </div>
      <div className="kw-kp-main">
        <SlidePanel p={p} activeId={slide.id} selected={slideSel} onSelect={selectSlide} cmd={cmd} onFocus={() => setArea('slides')} />
        <aside className="kw-ds-side kw-kp-insert" aria-label="Insert, layers, animate, check, assist and comments" onMouseDown={() => setArea('canvas')}>
          <div className="kw-ds-tabs" role="tablist">
            {([['insert', 'Insert'], ['layers', 'Layers'], ['animate', 'Animate'], ['check', 'Check'], ['assist', 'Assist'], ['comments', openCount(p) ? `Comments (${openCount(p)})` : 'Comments']] as const).map(([id, label]) =>
              <button key={id} type="button" role="tab" aria-selected={side === id} onClick={() => setSide(id)}>{label}</button>)}
          </div>
          {side === 'insert' ? (
            <>
              <LibraryPanel api={api} onAdd={(i) => void addItem(i)} onFiles={(f) => void addFiles(f)} />
              <DataInsert accent={p.theme?.accent ?? '#2F6FDE'} font={p.theme?.bodyFont ?? 'Inter'} size={p.size} add={insertBlock} />
              <DiagramInsert accent={p.theme?.accent ?? '#2F6FDE'} font={p.theme?.bodyFont ?? 'Inter'} size={p.size} add={insertBlock} />
              <StudioInsert size={p.size} add={(g) => { addToArtboard([g]); setSelection([g.id]); }} status={setStatus} />
            </>
          ) : side === 'layers' ? <LayersPanel api={api} isolateId={null} setIsolate={() => {}} />
            : side === 'animate' ? <AnimatePanel p={p} slide={slide} selection={liveSelection} change={change} select={setSelection} status={setStatus} />
            : side === 'check' ? <CheckPanel p={p} slide={slide} selection={liveSelection} change={change} status={setStatus}
              goTo={(id) => { setSelectedSlides([id]); goTo(id); }} select={setSelection} />
              : side === 'comments' ? <CommentsPanel p={p} slide={slide} selection={liveSelection} change={change} status={setStatus}
                goTo={(id) => { setSelectedSlides([id]); goTo(id); }} select={setSelection} />
              : <AssistPanel p={p} slide={slide} selection={liveSelection} change={change} status={setStatus} fit={(n) => fitText(n, measure)}
                goTo={(id) => { setSelectedSlides([id]); goTo(id); }} />}
        </aside>
        <nav className="kw-ks-rail" aria-label="Drawing tools" onMouseDown={() => setArea('canvas')}>
          <div role="radiogroup" aria-label="Tools">
            {TOOL_LIST.map((t) => <button key={t.id} type="button" role="radio" aria-checked={tool === t.id} title={t.label} aria-label={t.label} onClick={() => setTool(t.id)}>{t.icon}</button>)}
          </div>
        </nav>
        <div className="kw-kp-stage" onMouseDown={() => setArea('canvas')}>
          <CanvasView api={api} view={view} setView={setView} snapping={snapping} editingTextId={editingTextId} setEditingTextId={setEditingTextId}
            editingPathId={editingPathId} setEditingPathId={setEditingPathId} onDropData={onDropData} prefs={prefs} />
          <label className="kw-kp-notes">
            <span>Speaker notes · slide {index + 1}</span>
            <textarea value={meta.notes} maxLength={20000} placeholder="Add notes for this slide. Only you see them when presenting."
              onChange={(e) => { const notes = e.target.value; change((pp) => updateSlideMeta(pp, [slide.id], { notes })); }} />
          </label>
        </div>
        <aside className="kw-ds-propbar" aria-label="Properties" onMouseDown={() => setArea('canvas')}>
          <OverflowWarning p={p} slide={slide} change={change} fit={(n) => fitText(n, measure)} status={setStatus} goTo={(id) => { setSelectedSlides([id]); goTo(id); }} select={setSelection} />
          {single && meta.roles?.[single.node.id] === 'picture' && single.node.type !== 'image' && (
            <div className="kw-ds-props kw-kp-props">
              <h3>Picture placeholder</h3>
              <label className="kw-ds-filebtn kw-ds-primary">Add picture…<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = '';
                if (!f) return;
                try {
                  const pic = await readPicture(f);
                  const id = single.node.id;
                  commitP((pp) => fillPicture(pp, slide.id, id, pic.url, pic.w, pic.h, f.name.replace(/\.[^.]+$/, '').slice(0, 60)));
                  setSelection([]); setStatus('Added the picture, filling its frame. Drag the corners to resize it.');
                } catch (err) { setStatus(err instanceof Error ? err.message : 'That picture could not be read.'); }
              }} /></label>
              <p className="kw-ds-hint">The picture fills this frame and is cropped to fit. You can also delete the placeholder and insert a picture anywhere.</p>
            </div>
          )}
          {single && isDataBlock(single.node) && single.node.data.kind === 'diagram' && (
            <DiagramEditor key={`diagram-${single.node.id}`} g={single.node as GroupNode & { data: DiagramData }}
              update={(g) => commitView((d) => updateNodes(d, [g.id], () => g))} />
          )}
          {single && isDataBlock(single.node) && single.node.data.kind !== 'diagram' && (
            <DataBlockEditor key={`data-${single.node.id}`} g={single.node as GroupNode & { data: TableData | ChartData }} status={setStatus}
              update={(g) => commitView((d) => updateNodes(d, [g.id], () => g))} />
          )}
          {single ? <NodeProperties key={single.node.id} api={api} n={single.node} a={single.artboard} editPoints={() => setEditingPathId(single.node.id)} />
            : sel.length > 1 && selBox ? <SelectionOps api={api} />
              : <SlideSettings key={slide.id} p={p} slide={slide} index={index} brand={brand} change={change}
                onBackground={(c) => commitView((d) => updateArtboard(d, d.artboards[0].id, { background: c }))}
                onRename={(name) => commitView((d) => updateArtboard(d, d.artboards[0].id, { name: name.slice(0, 120) }))}
                fit={(n) => fitText(n, measure)} status={setStatus} goTo={(id) => { setSelectedSlides([id]); goTo(id); }} select={setSelection} />}
        </aside>
      </div>
      <div className="kw-ds-status" role="status" aria-live="polite">
        <span>Slide {index + 1} of {order.length}{meta.hidden ? ' (hidden)' : ''} · {objectCount} object{objectCount === 1 ? '' : 's'}{brand ? ` · ${brand.name}` : ''}{order.length >= MAX_SLIDES ? ` · slide limit (${MAX_SLIDES}) reached` : ''}</span>
        <span>{status || (area === 'slides' ? 'Slides: Delete removes the selected slides, Ctrl+D duplicates, drag to reorder.' : tool === 'pen' ? 'Pen: click to add points, drag for curves, Enter to finish.' : 'Double-click text to edit it.')}</span>
      </div>
    </div>
  );
}
