/**
 * Brand Studio's design canvas: artboards with objects you drag, resize, rotate, group,
 * align and layer, with snapping, undo, zoom, vector paths and typography — and exports
 * to SVG, PNG and vector PDF. Designs are saved on this device.
 */
import { CalendarDialog, type CalendarChoice } from './CalendarDialog';
import { PLANNER_KINDS, themeFromBrand } from '../../lib/design/calendars';
import { GeneratePanel } from './GeneratePanel';
import { AiStudioPanel } from './AiStudioPanel';
import { FORMAT_EXT, FORMAT_LABELS, exportTargets, pixelSize, uniqueNames, type ExportFormat, type ExportScope } from '../../lib/design/exportPlan';
import { ProjectsDialog, VersionsDialog } from './ProjectDialogs';
import { designThumbnail } from './thumbnail';
import { autoVersionDue, clearRecoveryDraft, draftNeedsRecovery, listVersions, readRecoveryDraftAsync, restoredFrom, saveVersion, versionAsCopy, writeRecoveryDraft, type DesignVersion, type RecoveryDraft } from '../../lib/design/projects';
import { rasteriseNode } from '../../lib/design/designExport';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ARTBOARD_PRESETS, addNodes, alignNodes, cloneNode, distributeNodes, findNode, groupNodes, makeImage, makeShape, makeText, moveNode,
  newDesign, nodeBounds, removeNodes, reorder, ungroup, unionBounds, updateNodes, walk,
  type AlignMode, type Artboard, type Design, type DesignNode, type OrderMove,
} from '../../lib/design/model';
import { canvasMeasure } from '../../lib/design/render';
import { listSavedDesigns, normalizeDesign, saveDesign, deleteDesign } from '../../lib/design/designStore';
import { artboardCanvas, artboardSvgFile, designPdf, exportPixels } from '../../lib/design/designExport';
import { listBrandProfiles, saveBrandProfile } from '../../lib/brand/brandStore';
import { newId, type BrandProfile } from '../../lib/brand/brandProfile';
import { canvasBlob, canvasPng, loadImage, logoToCanvas, resolveLogo, sanitizeSvg, svgDataUrl, svgSize, variantPalette } from '../../lib/brand/logoArt';
import { downloadBlob, exportFilename } from '../../lib/exportPlainText';
import { CanvasView } from './CanvasView';
import { ArtboardProperties, ArtboardsPanel, NodeProperties } from './DesignPanels';
import { ComponentsList, LayersPanel } from './LayersPanel';
import { syncComponents } from '../../lib/design/components';
import { SelectionOps } from './PathOpsPanel';
import { DRAG_TYPE, LibraryPanel, type LibraryItem } from './LibraryPanel';
import { BalancePanel } from './BalancePanel';
import { PrintPanel } from './PrintPanel';
import { useDesignHistory } from './useDesignHistory';
import type { EditorApi, Tool, View } from './editorTypes';
import { comboOf, TOOL_LIST, usePrefs, type ShortcutId, type StudioCommand } from './studioPrefs';
import { ShortcutsDialog } from './ShortcutsDialog';
import './design.css';

export interface OpenDesignRequest { profileId: string | null; designId?: string; nonce: number }

const MAX_IMAGE_BYTES = 15_000_000;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(file); });
}
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function DesignStudio({ request }: { request?: OpenDesignRequest | null }) {
  const history = useDesignHistory(useMemo(() => newDesign('Untitled design'), []));
  const { design, begin, end, undo, redo, reset, canUndo, canRedo } = history;
  // Every change also redraws linked component instances whose master changed.
  const rawCommit = history.commit;
  const commit = useCallback((next: Design | ((d: Design) => Design)) => rawCommit((d) => syncComponents(typeof next === 'function' ? next(d) : next)), [rawCommit]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [brands, setBrands] = useState<BrandProfile[]>([]);
  const [selection, setSelection] = useState<string[]>([]);
  const [activeArtboardId, setActiveArtboardId] = useState(design.artboards[0].id);
  const [tool, setTool] = useState<Tool>('select');
  const [view, setView] = useState<View>({ zoom: 0.8, x: 40, y: 40 });
  const [snapping, setSnapping] = useState(true);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingPathId, setEditingPathId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [side, setSide] = useState<'library' | 'layers' | 'artboards' | 'ai'>('library');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [prefs, updatePrefs] = usePrefs();
  const [focus, setFocus] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [drawer, setDrawer] = useState<'side' | 'props' | null>(null);
  const [isolateId, setIsolateId] = useState<string | null>(null);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState<CalendarChoice | null>(null);
  const [recovery, setRecovery] = useState<RecoveryDraft | null>(null);
  const thumbs = useRef(new Map<string, { at: number; url: string }>());
  const lastVersion = useRef(new Map<string, number>());
  const clipboard = useRef<DesignNode[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const measure = useMemo(() => canvasMeasure(), []);
  const brand = brands.find((b) => b.id === design.brandId) ?? null;
  const templateIds = useMemo(() => new Set(brands.flatMap((b) => b.templates.map((t) => t.designId ?? ''))), [brands]);
  const listed = designs.filter((d) => !templateIds.has(d.id) || d.id === design.id);
  const artboard = design.artboards.find((a) => a.id === activeArtboardId) ?? design.artboards[0];

  const refreshLists = useCallback(async () => {
    const [ds, bs] = await Promise.all([listSavedDesigns(), listBrandProfiles()]);
    setDesigns(ds.sort((a, b) => b.updatedAt - a.updatedAt));
    setBrands(bs);
    return { ds, bs };
  }, []);

  const open = useCallback((d: Design) => {
    reset(d);
    setActiveArtboardId(d.artboards[0].id);
    setSelection([]); setEditingTextId(null); setEditingPathId(null); setTool('select'); setIsolateId(null);
    setView({ zoom: Math.min(1, 700 / Math.max(d.artboards[0].w, d.artboards[0].h)), x: 40, y: 40 });
  }, [reset]);

  // First load: open the most recent design, or start one.
  useEffect(() => {
    let live = true;
    void (async () => {
      let ds: Design[] = []; let bs: BrandProfile[] = [];
      try { ({ ds, bs } = await refreshLists()); } catch { /* storage unavailable: start empty */ }
      if (!live) return;
      const templates = new Set(bs.flatMap((b) => b.templates.map((t) => t.designId ?? '')));
      const own = ds.filter((d) => !templates.has(d.id)).sort((a, b) => b.updatedAt - a.updatedAt);
      if (!request && own.length) open(own[0]);
      const draft = await readRecoveryDraftAsync();
      if (!live) return;
      if (draftNeedsRecovery(draft, ds)) setRecovery(draft); else clearRecoveryDraft();
      setLoaded(true);
    })();
    return () => { live = false; };
  }, [refreshLists, open, request]);

  // Requests from Brand profiles: design with a brand, or start from a template.
  useEffect(() => {
    if (!request) return;
    let live = true;
    void (async () => {
      const { ds, bs } = await refreshLists();
      if (!live) return;
      const b = bs.find((x) => x.id === request.profileId) ?? null;
      if (request.designId?.startsWith('template:')) {
        const t = ds.find((x) => x.id === request.designId!.slice(9));
        if (!t) { setStatus('That template’s design is no longer on this device.'); return; }
        const copy = normalizeDesign(JSON.parse(JSON.stringify({ ...t, id: newId(), name: t.name.replace(/ \(template\)$/, ''), brandId: b?.id ?? t.brandId, createdAt: Date.now() })))!;
        copy.artboards = copy.artboards.map((a) => ({ ...a, id: newId(), children: a.children.map((n) => cloneNode(n)) }));
        open(copy);
        setStatus(`New design from the template “${t.name.replace(/ \(template\)$/, "")}”.`);
      } else if (request.designId) {
        const d = ds.find((x) => x.id === request.designId);
        if (d) open(d);
      } else {
        open(newDesign(b ? `${b.name} design` : 'Untitled design', b?.id ?? null));
        setStatus(b ? `New design using ${b.name}.` : 'New design.');
      }
    })();
    return () => { live = false; };
  }, [request, refreshLists, open]);

  // Autosave, with a crash-recovery draft, a preview picture and automatic versions.
  useEffect(() => {
    if (!loaded || recovery) return;
    const changedAt = Date.now();
    const d0 = window.setTimeout(() => writeRecoveryDraft(design, changedAt), 150);
    const t = window.setTimeout(() => {
      void (async () => {
        const th = thumbs.current.get(design.id);
        let thumb = th?.url ?? design.thumb;
        if (!th || Date.now() - th.at > 20_000) {
          const url = await designThumbnail(design);
          if (url) { thumb = url; thumbs.current.set(design.id, { at: Date.now(), url }); }
        }
        await saveDesign({ ...design, ...(thumb ? { thumb } : {}) });
        clearRecoveryDraft(changedAt);
        setDesigns((ds) => [{ ...design, ...(thumb ? { thumb } : {}), updatedAt: Date.now() }, ...ds.filter((x) => x.id !== design.id)]);
        if (!lastVersion.current.has(design.id)) lastVersion.current.set(design.id, (await listVersions(design.id).catch(() => []))[0]?.at ?? 0);
        if (autoVersionDue(lastVersion.current.get(design.id) || undefined)) {
          lastVersion.current.set(design.id, Date.now());
          await saveVersion(design, 'Automatic', true).catch(() => null);
        }
      })().catch((e: unknown) => setStatus(e instanceof Error ? e.message : 'Could not save this design.'));
    }, 700);
    return () => { window.clearTimeout(t); window.clearTimeout(d0); };
  }, [design, loaded, recovery]);
  /** The selected object (one) or the current artboard as a PNG, for the Brand Kit and documents. */
  const artworkPng = async (): Promise<{ blob: Blob; w: number; h: number; what: string }> => {
    const one = selection.length === 1 ? findNode(design, selection[0]) : null;
    if (one) {
      const { png, box } = await rasteriseNode(one.node, measure, 300);
      const k = Math.min(300 / 72, 6000 / Math.max(box.w, box.h, 1));
      return { blob: new Blob([png as BlobPart], { type: 'image/png' }), w: Math.round(box.w * k), h: Math.round(box.h * k), what: one.node.name };
    }
    const size = exportPixels(artboard, 2);
    const c = await artboardCanvas(artboard, size, !artboard.background);
    return { blob: await canvasBlob(c, 'image/png'), w: size.w, h: size.h, what: artboard.name };
  };
  const addToBrandKit = async () => {
    if (!brand) { setStatus('Choose a brand profile for this design first (Brand, at the top).'); return; }
    setBusy(true);
    try {
      const art = await artworkPng();
      if (art.blob.size > 4_000_000) throw new Error('That artwork is too large for the Brand Kit (4 MB). Select a smaller object.');
      const data = await new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(new Error('Could not read the picture.')); fr.readAsDataURL(art.blob); });
      const fresh = (await listBrandProfiles()).find((b) => b.id === brand.id) ?? brand;
      if (fresh.imagery.length >= 40) throw new Error(`${brand.name}’s imagery is full (40 items). Remove some in Brand profiles first.`);
      const saved = await saveBrandProfile({ ...fresh, imagery: [...fresh.imagery, { id: newId(), name: `${art.what} (KaiStudio)`.slice(0, 120), data, width: art.w, height: art.h, tags: 'kaistudio', kind: 'graphic' }] });
      setBrands((bs) => bs.map((b) => (b.id === saved.id ? saved : b)));
      setStatus(`Added “${art.what}” to ${brand.name}’s Brand Kit imagery as a picture. Business cards, stationery and marketing kits can use it.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not add that to the Brand Kit.'); }
    finally { setBusy(false); }
  };
  const copyPicture = async () => {
    setBusy(true);
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('This browser cannot copy pictures. Export a PNG instead, then use Insert ▸ Picture in your document.');
      const art = await artworkPng();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': art.blob })]);
      setStatus(`Copied “${art.what}” as a picture. Paste it into a document with Ctrl+V.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not copy the picture.'); }
    finally { setBusy(false); }
  };
  const recover = (use: boolean) => {
    if (use && recovery) { open(recovery.design); setStatus(`Recovered your unsaved changes to “${recovery.design.name}”.`); }
    else clearRecoveryDraft();
    setRecovery(null);
  };
  const restoreVersion = async (v: DesignVersion) => {
    try {
      await saveVersion(design, 'Before restore');
      commit(restoredFrom(design, v));
      setVersionsOpen(false);
      setStatus(`Restored the version from ${new Date(v.at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}. Ctrl+Z undoes it; the state before is kept as a version.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not restore that version.'); }
  };

  // Keep selection and active artboard valid after undo, delete and so on.
  const liveSelection = useMemo(() => selection.filter((id) => findNode(design, id)), [selection, design]);

  const select = useCallback((ids: string[]) => {
    setSelection(ids);
    const first = ids.map((id) => findNode(design, id)).find(Boolean);
    if (first) setActiveArtboardId(first.artboard.id);
  }, [design]);
  const addToArtboard = useCallback((nodes: DesignNode[], artboardId?: string) => {
    const id = artboardId ?? artboard.id;
    commit((d) => addNodes(d, id, nodes));
    setActiveArtboardId(id);
    setSelection(nodes.map((n) => n.id));
  }, [commit, artboard.id]);

  const api: EditorApi = {
    design, commit, begin, end, gestureStart: history.gestureStart,
    selection: liveSelection, select, activeArtboardId: artboard.id, setActiveArtboard: setActiveArtboardId,
    tool, setTool, measure, brand, addToArtboard, status: setStatus,
  };

  // ---- Library items, files and drops ----
  const place = (a: Artboard, w: number, h: number, at?: { x: number; y: number }) => {
    const cx = at?.x ?? a.w / 2, cy = at?.y ?? a.h / 2;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  };
  const addItem = async (item: LibraryItem, artboardId?: string, at?: { x: number; y: number }) => {
    const a = design.artboards.find((x) => x.id === (artboardId ?? artboard.id)) ?? artboard;
    const unit = Math.min(a.w, a.h);
    const accent = brand?.colours.find((c) => c.role === 'primary')?.hex ?? brand?.colours[0]?.hex ?? '#4472C4';
    if (item.kind === 'colour') {
      const target = at ? topNodeAt(a, at) : null;
      const ids = target ? [target] : liveSelection;
      if (!ids.length) { setStatus('Select an object first, or drop the colour onto one.'); return; }
      commit((d) => updateNodes(d, ids, (n) => n.type === 'text' ? { ...n, colour: item.hex } : n.type === 'image' || n.type === 'group' ? n : n.type === 'line' ? { ...n, stroke: item.hex } : { ...n, fill: item.hex }));
      setStatus(`Applied ${item.hex}.`);
      return;
    }
    if (item.kind === 'shape') {
      const s = unit * 0.3;
      addToArtboard([makeShape(item.shape, place(a, item.shape === 'line' ? s * 1.5 : s, item.shape === 'line' ? 0 : s, at), accent)], a.id);
      return;
    }
    if (item.kind === 'text') {
      const f = brand?.typography[item.style];
      const size = f?.sizePt ?? (item.style === 'heading' ? 36 : item.style === 'body' ? 14 : 11);
      const text = item.style === 'heading' ? 'Heading' : item.style === 'body' ? 'Body text — click twice to edit.' : 'LABEL';
      const ink = brand?.colours.find((c) => c.role === 'text')?.hex ?? '#111111';
      const node = makeText(text, place(a, Math.min(a.w * 0.8, size * 14), size * 1.3, at), {
        fontSize: size, fontFamily: f?.family ?? 'Inter', fontWeight: f?.weight ?? (item.style === 'heading' ? 700 : 400), italic: f?.style === 'italic',
        lineHeight: f?.lineHeight ?? 1.25, letterSpacing: f?.letterSpacing ?? 0, transform: f?.transform ?? (item.style === 'accent' ? 'uppercase' : 'none'), colour: ink,
        name: `${item.style[0].toUpperCase()}${item.style.slice(1)} text`,
      });
      addToArtboard([node], a.id);
      return;
    }
    if (item.kind === 'image') {
      const img = brand?.imagery.find((x) => x.id === item.id);
      if (!img) return;
      const el = await loadImage(img.data);
      const k = Math.min(1, (unit * 0.5) / Math.max(el.naturalWidth, el.naturalHeight));
      addToArtboard([makeImage(img.data, place(a, el.naturalWidth * k, el.naturalHeight * k, at), el.naturalWidth, el.naturalHeight, img.name)], a.id);
      return;
    }
    if (item.kind === 'logo' && brand) {
      const palette = variantPalette(brand);
      const src = resolveLogo(brand.logos[item.role], item.layout, item.variant, palette);
      if (!src) return;
      let url: string; let w: number; let h: number;
      if (src.kind === 'svg' && !src.needsPixelVariant) { url = svgDataUrl(src.data); const s = svgSize(src.data); w = s.width; h = s.height; }
      else { const c = await logoToCanvas(src, Math.min(2400, Math.max(800, src.width || 400)), palette); url = canvasPng(c); w = c.width; h = c.height; }
      const k = (unit * 0.45) / Math.max(w, h);
      addToArtboard([makeImage(url, place(a, w * k, h * k, at), w, h, `${brand.name} logo`)], a.id);
    }
  };
  const topNodeAt = (a: Artboard, p: { x: number; y: number }): string | null => {
    for (let i = a.children.length - 1; i >= 0; i--) {
      const n = a.children[i]; const b = nodeBounds(n);
      if (!n.hidden && !n.locked && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return n.id;
    }
    return null;
  };
  const addFiles = async (files: File[], artboardId?: string, at?: { x: number; y: number }) => {
    const a = design.artboards.find((x) => x.id === (artboardId ?? artboard.id)) ?? artboard;
    const nodes: DesignNode[] = [];
    for (const f of files) {
      try {
        if (f.size > MAX_IMAGE_BYTES) throw new Error(`${f.name} is larger than 15 MB.`);
        let url: string;
        if (f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)) url = svgDataUrl(sanitizeSvg(await f.text()));
        else if (/^image\/(png|jpeg|webp)$/.test(f.type)) url = await readAsDataUrl(f);
        else throw new Error(`${f.name} is not a PNG, JPEG, WebP or SVG image.`);
        const el = await loadImage(url);
        const unit = Math.min(a.w, a.h);
        const k = Math.min(1, (unit * 0.6) / Math.max(el.naturalWidth, el.naturalHeight));
        const off = nodes.length * 12;
        nodes.push(makeImage(url, place(a, el.naturalWidth * k, el.naturalHeight * k, at ? { x: at.x + off, y: at.y + off } : undefined), el.naturalWidth, el.naturalHeight, f.name.replace(/\.[^.]+$/, '').slice(0, 60)));
      } catch (e) { setStatus(e instanceof Error ? e.message : `Could not add ${f.name}.`); }
    }
    if (nodes.length) addToArtboard(nodes, a.id);
  };
  const onDropData = (dt: DataTransfer, artboardId: string, at: { x: number; y: number }) => {
    const raw = dt.getData(DRAG_TYPE);
    if (raw) { try { void addItem(JSON.parse(raw) as LibraryItem, artboardId, at); } catch { /* not ours */ } return; }
    if (dt.files?.length) void addFiles([...dt.files], artboardId, at);
  };

  // ---- Commands ----
  const sel = liveSelection;
  const del = () => { if (sel.length) { commit((d) => removeNodes(d, sel)); setSelection([]); } };
  const duplicate = () => {
    if (!sel.length) return;
    const copies = sel.map((id) => findNode(design, id)).filter(Boolean).map((h) => ({ a: h!.artboard.id, n: moveNode(cloneNode(h!.node), 10, 10) }));
    commit((d) => copies.reduce((dd, c) => addNodes(dd, c.a, [c.n]), d));
    setSelection(copies.map((c) => c.n.id));
  };
  const copy = () => { clipboard.current = sel.map((id) => findNode(design, id)?.node).filter((n): n is DesignNode => Boolean(n)).map((n) => cloneNode(n)); if (sel.length) setStatus(`Copied ${sel.length} object${sel.length > 1 ? 's' : ''}.`); };
  const paste = () => { if (!clipboard.current.length) return; const nodes = clipboard.current.map((n) => moveNode(cloneNode(n), 10, 10)); clipboard.current = nodes; addToArtboard(nodes.map((n) => cloneNode(n))); };
  const group = () => { const r = groupNodes(design, sel); if (r.id) { commit(r.design); setSelection([r.id]); } else if (sel.length > 1) setStatus('Objects on different artboards or in different groups cannot be grouped together.'); };
  const doUngroup = () => { let d = design; const ids: string[] = []; for (const id of sel) { const r = ungroup(d, id); d = r.design; ids.push(...(r.ids.length ? r.ids : [id])); } if (d !== design) { commit(d); setSelection(ids); } };
  const order = (m: OrderMove) => { if (sel.length) commit((d) => sel.reduce((dd, id) => reorder(dd, id, m), d)); };
  const align = (m: AlignMode) => { if (sel.length) commit((d) => alignNodes(d, sel, m, sel.length === 1)); };
  const distribute = (axis: 'h' | 'v') => { if (sel.length >= 3) commit((d) => distributeNodes(d, sel, axis)); else setStatus('Select three or more objects to distribute them.'); };
  const nudge = (dx: number, dy: number) => { if (sel.length) commit((d) => updateNodes(d, sel, (n) => (n.locked ? n : moveNode(n, dx, dy)))); };
  const isoNode = isolateId ? findNode(design, isolateId)?.node ?? null : null;
  const selectAll = () => setSelection((isoNode?.type === 'group' ? isoNode.children : artboard.children).filter((n) => !n.locked && !n.hidden).map((n) => n.id));
  const zoomTo = useCallback((a: Artboard) => {
    const el = root.current?.querySelector('.kw-ds-canvas-wrap');
    const w = el?.clientWidth || 900, h = el?.clientHeight || 600;
    const zoom = Math.max(0.05, Math.min(8, Math.min((w - 80) / a.w, (h - 80) / a.h)));
    setView({ zoom, x: (w - a.w * zoom) / 2 - a.x * zoom, y: (h - a.h * zoom) / 2 - a.y * zoom });
    setActiveArtboardId(a.id);
  }, []);
  const zoomBy = (k: number) => setView((v) => {
    const el = root.current?.querySelector('.kw-ds-canvas-wrap');
    const cx = (el?.clientWidth || 900) / 2, cy = (el?.clientHeight || 600) / 2;
    const zoom = Math.max(0.05, Math.min(16, v.zoom * k));
    return { zoom, x: cx - ((cx - v.x) / v.zoom) * zoom, y: cy - ((cy - v.y) / v.zoom) * zoom };
  });

  // ---- Workspace ----
  const toggleFocus = useCallback((on?: boolean) => {
    setFocus((cur) => {
      const next = on ?? !cur;
      try {
        if (next && root.current?.requestFullscreen && !document.fullscreenElement) void root.current.requestFullscreen().catch(() => undefined);
        if (!next && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      } catch { /* full screen is not available here: focus mode still hides the panels */ }
      return next;
    });
  }, []);
  useEffect(() => {
    const f = () => { if (!document.fullscreenElement) setFocus(false); };
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const runCommand = (c: StudioCommand) => {
    if (c === 'rulers') updatePrefs((p) => ({ rulers: !p.rulers }));
    else if (c === 'grid') updatePrefs((p) => ({ grid: !p.grid }));
    else if (c === 'snapGrid') updatePrefs((p) => { setStatus(p.snapGrid ? 'Snap to grid off.' : 'Snap to grid on.'); return { snapGrid: !p.snapGrid }; });
    else if (c === 'minimap') updatePrefs((p) => ({ minimap: !p.minimap }));
    else if (c === 'focus') toggleFocus();
    else if (c === 'fit') zoomTo(artboard);
  };

  // ---- Keyboard ----
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  const onKey = (e: KeyboardEvent) => {
    if (!root.current || !root.current.isConnected || isTyping(e.target) || editingTextId || shortcutsOpen) return;
    if (e.target instanceof Node && e.target !== document.body && !root.current.contains(e.target)) return;
    const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
    const run = (f: () => void) => { e.preventDefault(); f(); };
    const combo = comboOf(e)?.toLowerCase();
    const custom = combo ? (Object.entries(prefs.shortcuts) as Array<[ShortcutId, string]>).find(([, v]) => v && v.toLowerCase() === combo)?.[0] : undefined;
    if (custom && !(tool === 'pen' && !mod && (k === 'enter' || k === 'backspace'))) {
      const t = TOOL_LIST.find((x) => x.id === custom);
      return run(() => (t ? setTool(t.id) : runCommand(custom as StudioCommand)));
    }
    if (mod && k === 'z') return run(e.shiftKey ? redo : undo);
    if (mod && k === 'y') return run(redo);
    if (mod && k === 'c') return run(copy);
    if (mod && k === 'x') return run(() => { copy(); del(); });
    if (mod && k === 'v') return run(paste);
    if (mod && k === 'd') return run(duplicate);
    if (mod && k === 'a') return run(selectAll);
    if (mod && k === 'g') return run(e.shiftKey ? doUngroup : group);
    if (mod && (k === '=' || k === '+')) return run(() => zoomBy(1.25));
    if (mod && k === '-') return run(() => zoomBy(0.8));
    if (mod && k === '0') return run(() => zoomTo(artboard));
    if (mod && k === ']') return run(() => order(e.shiftKey ? 'front' : 'forward'));
    if (mod && k === '[') return run(() => order(e.shiftKey ? 'back' : 'backward'));
    if (mod) return;
    if (tool === 'pen' && (k === 'delete' || k === 'backspace' || k === 'enter')) return;
    if (k === 'delete' || k === 'backspace') { if (!editingPathId) run(del); return; }
    if (k === 'escape') return run(() => { if (focus) toggleFocus(false); if (isolateId && !sel.length) setIsolateId(null); setSelection([]); setEditingPathId(null); setTool('select'); });
    const step = e.shiftKey ? 10 : 1;
    if (k === 'arrowleft') return run(() => nudge(-step, 0));
    if (k === 'arrowright') return run(() => nudge(step, 0));
    if (k === 'arrowup') return run(() => nudge(0, -step));
    if (k === 'arrowdown') return run(() => nudge(0, step));
  };
  useEffect(() => { keys.current = onKey; });
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  // ---- Designs ----
  const rename = (name: string) => commit((d) => ({ ...d, name: name.slice(0, 120) }));
  const newOne = (presetId: string) => {
    if (presetId.startsWith('cal:')) { setCalendarOpen(presetId.slice(4) as CalendarChoice); return; }
    if (presetId === 'demo:crimson') {
      void import('../../lib/design/demoCrimsonHorizon').then(({ demoCrimsonHorizon }) => {
        open(demoCrimsonHorizon());
        setStatus('Opened “Beyond the Crimson Horizon” as a new design. Every object is editable; see the Layers tab.');
      });
      return;
    }
    const p = ARTBOARD_PRESETS.find((x) => x.id === presetId) ?? ARTBOARD_PRESETS[0];
    open(newDesign(`${p.label}${brand ? ` · ${brand.name}` : ''}`, design.brandId, p));
    setStatus(`New ${p.label} design.`);
  };
  const duplicateDesign = () => {
    const copy = normalizeDesign(JSON.parse(JSON.stringify({ ...design, id: newId(), name: `${design.name} copy`, createdAt: Date.now() })))!;
    open(copy); setStatus('Design duplicated.');
  };
  const removeDesign = async () => {
    if (!window.confirm(`Delete “${design.name}” from this device? This cannot be undone.`)) return;
    await deleteDesign(design.id);
    const rest = listed.filter((d) => d.id !== design.id);
    setDesigns(rest);
    open(rest[0] ?? newDesign());
    setStatus('Design deleted.');
  };
  const exportSource = () => void downloadBlob(new Blob([JSON.stringify(design)], { type: 'application/json' }), exportFilename(design.name, 'kwdesign'));
  const importSource = async (f: File) => {
    try {
      if (f.size > 80_000_000) throw new Error('Choose a design smaller than 80 MB.');
      const d = normalizeDesign(JSON.parse(await f.text()));
      if (!d) throw new Error('This is not a KaiWriter design.');
      open({ ...d, id: designs.some((x) => x.id === d.id) ? newId() : d.id });
      setStatus(`Opened ${d.name}.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not open that file.'); }
  };
  const saveTemplate = async () => {
    if (!brand) { setStatus('Choose a brand profile for this design first.'); return; }
    const t = normalizeDesign(JSON.parse(JSON.stringify({ ...design, id: newId(), name: `${design.name} (template)` })))!;
    await saveDesign(t);
    const fresh = (await listBrandProfiles()).find((b) => b.id === brand.id) ?? brand;
    const saved = await saveBrandProfile({ ...fresh, templates: [...fresh.templates, { id: newId(), name: design.name, kind: 'design', designId: t.id, updatedAt: Date.now() }] });
    setBrands((bs) => bs.map((b) => (b.id === saved.id ? saved : b)));
    setStatus(`Saved as a template in ${brand.name}. Use it from Brand profiles ▸ Templates.`);
  };

  // ---- Export ----
  const [exportOpen, setExportOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [exp, setExp] = useState({ formats: ['pdf'] as ExportFormat[], scope: 'current' as ExportScope, scale: 2, width: 0, transparent: false, text: 'embed' as 'embed' | 'outline', bleed: false });
  const runExport = async () => {
    setBusy(true); setStatus('Preparing export…');
    try {
      const picked = sel.map((id) => findNode(design, id)?.node).filter((n): n is DesignNode => Boolean(n));
      const targets = exportTargets(design, artboard, exp.scope, picked);
      if (!targets.length) throw new Error(exp.scope === 'layers' ? 'This artboard has no visible layers or objects to export.' : 'Select one or more objects first.');
      if (!exp.formats.length) throw new Error('Choose at least one format.');
      const files: Array<{ name: string; blob: Blob }> = [];
      const notes: string[] = [];
      for (const f of exp.formats) {
        if (f === 'pdf') {
          const pdfDesign = targets.some((t) => t.isObject) ? { ...design, artboards: targets.map((t) => t.artboard) } : design;
          const { bytes, substitutions, appearance } = await designPdf(pdfDesign, { artboardIds: targets.map((t) => t.artboard.id), text: exp.text, includeBleed: exp.bleed && !targets.some((t) => t.isObject) }, { title: design.name, author: brand ? brand.company.tradingName || brand.company.legalName || brand.name : undefined });
          files.push({ name: exportFilename(targets.length === 1 ? targets[0].name : design.name || 'Design', 'pdf'), blob: new Blob([bytes.slice().buffer], { type: 'application/pdf' }) });
          if (substitutions.length) notes.push(`Fonts replaced: ${substitutions.join(', ')}`);
          if (appearance.length) notes.push(`${appearance.length} object${appearance.length === 1 ? '' : 's'} with effects placed in the PDF as images`);
          continue;
        }
        for (const t of targets) {
          if (f === 'svg' || f === 'svg-animated') {
            const svg = await artboardSvgFile(t.artboard, true, f === 'svg-animated' ? { step: 0.35, duration: 0.9 } : undefined);
            files.push({ name: exportFilename(`${t.name}${f === 'svg-animated' ? ' (animated)' : ''}`, 'svg'), blob: new Blob([svg], { type: 'image/svg+xml' }) });
          } else {
            const transparent = (f === 'png' || f === 'webp') && (exp.transparent || t.isObject);
            const c = await artboardCanvas(t.artboard, pixelSize(t.artboard, exp.scale, exp.width || undefined), transparent);
            const type = f === 'png' ? 'image/png' : f === 'webp' ? 'image/webp' : 'image/jpeg';
            const blob = await canvasBlob(c, type, 0.92);
            if (f === 'webp' && blob.type !== 'image/webp') throw new Error('This browser cannot save WebP pictures. Choose PNG or JPEG.');
            files.push({ name: exportFilename(t.name, FORMAT_EXT[f]), blob });
          }
        }
      }
      if (files.length === 1) await downloadBlob(files[0].blob, files[0].name);
      else {
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        const names = uniqueNames(files.map((f) => f.name));
        files.forEach((f, i) => zip.file(names[i], f.blob));
        await downloadBlob(await zip.generateAsync({ type: 'blob' }), exportFilename(`${design.name || 'Design'} exports`, 'zip'));
      }
      setStatus(`Exported ${files.length} file${files.length === 1 ? '' : 's'}${files.length > 1 ? ' in one ZIP' : ''}${notes.length ? `. ${notes.join('. ')}` : ''}.`);
      setExportOpen(false);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Export failed.'); }
    finally { setBusy(false); }
  };

  const selNodes = sel.map((id) => findNode(design, id)).filter(Boolean);
  const single = selNodes.length === 1 ? selNodes[0]! : null;
  const selBox = unionBounds(selNodes.map((h) => nodeBounds(h!.node)));
  let objectCount = 0; walk(artboard.children, () => { objectCount++; });

  return (
    <div className={`kw-ds${focus ? ' is-focus' : ''}`} ref={root} data-studio-theme={prefs.theme === 'auto' ? undefined : prefs.theme}>
      <h2 className="kw-sr-only">KaiStudio</h2>
      {focus && <button type="button" className="kw-ks-focus-exit" onClick={() => toggleFocus(false)} title="Leave focus mode (Esc)">Exit focus mode</button>}
      <div className="kw-ds-top" role="toolbar" aria-label="Design">
        <label className="kw-ds-text">Design
          <select value={design.id} onChange={(e) => { const d = designs.find((x) => x.id === e.target.value); if (d) open(d); }}>
            {!listed.some((d) => d.id === design.id) && <option value={design.id}>{design.name}</option>}
            {listed.map((d) => <option key={d.id} value={d.id}>{d.id === design.id ? design.name : d.name}</option>)}
          </select>
        </label>
        <input className="kw-ds-name" aria-label="Design name" value={design.name} maxLength={120} onChange={(e) => rename(e.target.value)} />
        <label className="kw-ds-text">New
          <select value="" onChange={(e) => e.target.value && newOne(e.target.value)} aria-label="New design" data-kw-target="studio.newDesign">
            <option value="">New design…</option>
            <optgroup label="Examples"><option value="demo:crimson">Beyond the Crimson Horizon (illustration)</option></optgroup>
            <optgroup label="Calendars and planners">
              <option value="cal:calendar">Calendar, a month per page…</option><option value="cal:year">Year on one page…</option>
              {PLANNER_KINDS.map(([k, l]) => <option key={k} value={`cal:${k}`}>{l}…</option>)}
            </optgroup>
            {[...new Set(ARTBOARD_PRESETS.map((p) => p.group))].map((g) => <optgroup key={g} label={g}>{ARTBOARD_PRESETS.filter((p) => p.group === g).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</optgroup>)}
          </select>
        </label>
        <button type="button" onClick={() => setProjectsOpen(true)}>Projects…</button>
        <button type="button" onClick={() => setVersionsOpen(true)}>Versions…</button>
        <button type="button" onClick={duplicateDesign}>Duplicate</button>
        <button type="button" onClick={() => void removeDesign()}>Delete</button>
        <button type="button" onClick={() => importInput.current?.click()}>Open file…</button>
        <input hidden ref={importInput} type="file" accept=".kwdesign,application/json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importSource(f); }} />
        <button type="button" onClick={exportSource} title="Editable source file you can open again later">Save file</button>
        <label className="kw-ds-text">Brand
          <select value={design.brandId ?? ''} onChange={(e) => commit((d) => ({ ...d, brandId: e.target.value || null }))}>
            <option value="">No brand</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => void saveTemplate()} disabled={!brand}>Save as brand template</button>
        <span className="kw-ds-spacer" />
        <button type="button" onClick={() => { setBalanceOpen((o) => !o); setPrintOpen(false); setExportOpen(false); }} aria-expanded={balanceOpen}>Balance &amp; contrast</button>
        <button type="button" onClick={() => { setPrintOpen((o) => !o); setBalanceOpen(false); setExportOpen(false); }} aria-expanded={printOpen}>Print production…</button>
        <button type="button" className="kw-ds-primary" onClick={() => { setExportOpen((o) => !o); setPrintOpen(false); setBalanceOpen(false); }} aria-expanded={exportOpen}>Export…</button>
      </div>

      {recovery && (
        <div className="kw-ks-recovery" role="alert">
          <span>KaiStudio found unsaved changes to “{recovery.design.name}” from {new Date(recovery.savedAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}, kept when the page closed before saving.</span>
          <button type="button" className="kw-ds-primary" onClick={() => recover(true)}>Recover changes</button>
          <button type="button" onClick={() => recover(false)}>Discard</button>
        </div>
      )}
      {projectsOpen && <ProjectsDialog designs={listed} currentId={design.id} onClose={() => setProjectsOpen(false)}
        onOpen={(d) => { open(d); setProjectsOpen(false); setStatus(`Opened ${d.name}.`); }}
        onSave={async (d) => { await saveDesign(d); if (d.id === design.id) commit((x) => ({ ...x, folder: d.folder })); await refreshLists(); }}
        onDelete={async (d) => { await deleteDesign(d.id); await refreshLists(); setStatus(`Deleted ${d.name}.`); }} />}
      {calendarOpen && <CalendarDialog initial={calendarOpen} theme={themeFromBrand(brand)} brandName={brand?.name ?? null} onClose={() => setCalendarOpen(null)}
        onCreate={(d, summary) => { open({ ...d, brandId: design.brandId }); setCalendarOpen(null); setStatus(`${summary} Every date and box can be edited; Export makes a print-ready PDF.`); }} />}
      {versionsOpen && <VersionsDialog design={design} onClose={() => setVersionsOpen(false)} onRestore={(v) => void restoreVersion(v)}
        onOpenCopy={(v) => { open(versionAsCopy(v)); setVersionsOpen(false); setStatus('Opened the version as a new design.'); }} />}
      {balanceOpen && <BalancePanel artboard={artboard} onClose={() => setBalanceOpen(false)} onSelect={(nodeId) => setSelection([nodeId])} />}
      {printOpen && <PrintPanel design={design} artboard={artboard} brand={brand} onClose={() => setPrintOpen(false)}
        onSelect={(abId, nodeId) => { setActiveArtboardId(abId); setSelection(nodeId ? [nodeId] : []); }} />}
      {exportOpen && (
        <div className="kw-ds-export" role="dialog" aria-label="Export design" onKeyDown={(e) => { if (e.key === 'Escape') setExportOpen(false); }}>
          <fieldset className="kw-ks-formats"><legend>Formats</legend>
            {(Object.keys(FORMAT_LABELS) as ExportFormat[]).map((f) => (
              <label key={f} className="kw-ds-check"><input type="checkbox" checked={exp.formats.includes(f)} autoFocus={f === 'pdf'}
                onChange={(e) => setExp({ ...exp, formats: e.target.checked ? [...exp.formats, f] : exp.formats.filter((x) => x !== f) })} />{FORMAT_LABELS[f]}</label>
            ))}
          </fieldset>
          <label className="kw-ds-text">Export<select value={exp.scope} onChange={(e) => setExp({ ...exp, scope: e.target.value as ExportScope })}>
            <option value="current">This artboard ({artboard.name})</option>
            <option value="all">All {design.artboards.length} artboards</option>
            <option value="selection" disabled={!sel.length}>The selected object{sel.length === 1 ? '' : 's'} together</option>
            <option value="each" disabled={sel.length < 2}>Each selected object as its own file</option>
            <option value="layers">Each layer of this artboard as its own file</option>
          </select></label>
          {exp.formats.includes('pdf') && <>
            <label className="kw-ds-text">PDF text<select value={exp.text} onChange={(e) => setExp({ ...exp, text: e.target.value as 'embed' | 'outline' })}>
              <option value="embed">Embed fonts (searchable text)</option><option value="outline">Outline text (shapes, no fonts)</option>
            </select></label>
            {(exp.scope === 'current' || exp.scope === 'all') && <label className="kw-ds-check"><input type="checkbox" checked={exp.bleed} onChange={(e) => setExp({ ...exp, bleed: e.target.checked })} />Include bleed</label>}
          </>}
          {exp.formats.some((f) => f === 'png' || f === 'jpeg' || f === 'webp') && <>
            <label className="kw-ds-text">Size<select value={exp.width ? 'w' : String(exp.scale)} onChange={(e) => e.target.value === 'w' ? setExp({ ...exp, width: pixelSize(artboard, exp.scale).w }) : setExp({ ...exp, scale: Number(e.target.value), width: 0 })}>
              {[1, 2, 3, 4].map((s) => { const px = pixelSize(artboard, s); return <option key={s} value={s}>{s}× · {px.w} × {px.h} px</option>; })}
              <option value="w">Custom width…</option>
            </select></label>
            {exp.width > 0 && <label className="kw-ds-text">Width in pixels<input type="number" min={16} max={20000} value={exp.width} onChange={(e) => setExp({ ...exp, width: Math.max(16, Math.min(20000, Number(e.target.value) || 16)) })} /></label>}
            {(exp.formats.includes('png') || exp.formats.includes('webp')) && (exp.scope === 'current' || exp.scope === 'all') && <label className="kw-ds-check"><input type="checkbox" checked={exp.transparent} onChange={(e) => setExp({ ...exp, transparent: e.target.checked })} />Transparent background</label>}
          </>}
          <p className="kw-ds-hint">{exp.scope === 'selection' || exp.scope === 'each' || exp.scope === 'layers' ? 'Objects and layers are cropped to their edges, on a transparent background where the format allows. ' : ''}Several files download together as one ZIP. SVG text is turned into shapes so it looks the same everywhere; the animated SVG fades each top-level layer in, one after another.</p>
          <div className="kw-ds-row"><button type="button" className="kw-ds-primary" disabled={busy || !exp.formats.length} onClick={() => void runExport()}>{busy ? 'Exporting…' : 'Export'}</button><button type="button" onClick={() => setExportOpen(false)}>Cancel</button></div>
          <p className="kw-ds-hint">Use {selection.length === 1 ? 'the selected object' : 'this artboard'} elsewhere:</p>
          <div className="kw-ds-row">
            <button type="button" disabled={busy || !brand} title={brand ? undefined : 'Choose a brand profile first'} onClick={() => void addToBrandKit()}>Add to Brand Kit</button>
            <button type="button" disabled={busy} onClick={() => void copyPicture()}>Copy as picture</button>
          </div>
        </div>
      )}

      <div className="kw-ds-bar" role="toolbar" aria-label="Tools and arrange">
        <button type="button" className="kw-ks-drawer-btn" aria-expanded={drawer === 'side'} onClick={() => setDrawer((d) => (d === 'side' ? null : 'side'))}>Layers &amp; add</button>
        <button type="button" className="kw-ks-drawer-btn" aria-expanded={drawer === 'props'} onClick={() => setDrawer((d) => (d === 'props' ? null : 'props'))}>Properties</button>
        <button type="button" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">↶</button>
        <button type="button" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">↷</button>
        <span className="kw-ds-sep" />
        <button type="button" onClick={group} disabled={sel.length < 2} title="Group (Ctrl+G)">Group</button>
        <button type="button" onClick={doUngroup} disabled={!selNodes.some((h) => h!.node.type === 'group')} title="Ungroup (Ctrl+Shift+G)">Ungroup</button>
        <span className="kw-ds-sep" />
        {([['left', '⇤', 'Align left'], ['hcenter', '↔', 'Align centre'], ['right', '⇥', 'Align right'], ['top', '⤒', 'Align top'], ['vcenter', '↕', 'Align middle'], ['bottom', '⤓', 'Align bottom']] as Array<[AlignMode, string, string]>).map(([m, icon, label]) =>
          <button key={m} type="button" disabled={!sel.length} onClick={() => align(m)} title={`${label}${sel.length === 1 ? ' (to the artboard)' : ''}`} aria-label={label}>{icon}</button>)}
        <button type="button" disabled={sel.length < 3} onClick={() => distribute('h')} title="Distribute horizontally" aria-label="Distribute horizontally">⋯</button>
        <button type="button" disabled={sel.length < 3} onClick={() => distribute('v')} title="Distribute vertically" aria-label="Distribute vertically">⋮</button>
        <span className="kw-ds-sep" />
        <button type="button" disabled={!sel.length} onClick={() => order('front')} title="Bring to front (Ctrl+Shift+])" aria-label="Bring to front">⇈</button>
        <button type="button" disabled={!sel.length} onClick={() => order('forward')} title="Bring forward (Ctrl+])" aria-label="Bring forward">▲</button>
        <button type="button" disabled={!sel.length} onClick={() => order('backward')} title="Send backward (Ctrl+[)" aria-label="Send backward">▼</button>
        <button type="button" disabled={!sel.length} onClick={() => order('back')} title="Send to back (Ctrl+Shift+[)" aria-label="Send to back">⇊</button>
        <span className="kw-ds-sep" />
        <label className="kw-ds-check"><input type="checkbox" checked={snapping} onChange={(e) => setSnapping(e.target.checked)} />Snap</label>
        <details className="kw-ks-viewmenu">
          <summary>View</summary>
          <div className="kw-ks-viewmenu-body" role="group" aria-label="View options">
            <label className="kw-ds-check"><input type="checkbox" checked={prefs.rulers} onChange={() => runCommand('rulers')} />Rulers &amp; guides <kbd>{prefs.shortcuts.rulers}</kbd></label>
            <label className="kw-ds-check"><input type="checkbox" checked={prefs.grid} onChange={() => runCommand('grid')} />Grid <kbd>{prefs.shortcuts.grid}</kbd></label>
            <label className="kw-ds-check"><input type="checkbox" checked={prefs.snapGrid} onChange={() => runCommand('snapGrid')} />Snap to grid <kbd>{prefs.shortcuts.snapGrid}</kbd></label>
            <label className="kw-ds-text">Grid spacing ({artboard.unit})
              <input type="number" min={0.01} max={1000} step="any" value={prefs.gridStep[artboard.unit]} onChange={(e) => { const v = Number(e.target.value); if (v > 0 && v <= 1000) updatePrefs((p) => ({ gridStep: { ...p.gridStep, [artboard.unit]: v } })); }} />
            </label>
            <label className="kw-ds-check"><input type="checkbox" checked={prefs.minimap} onChange={() => runCommand('minimap')} />Minimap <kbd>{prefs.shortcuts.minimap}</kbd></label>
            <label className="kw-ds-check"><input type="checkbox" checked={prefs.liteEffects} onChange={(e) => updatePrefs({ liteEffects: e.target.checked })} />Lighter effects while editing (slower devices)</label>
            <label className="kw-ds-text">Theme<select value={prefs.theme} onChange={(e) => updatePrefs({ theme: e.target.value as 'auto' | 'light' | 'dark' })}>
              <option value="auto">Same as KaiWriter</option><option value="light">Light</option><option value="dark">Dark</option>
            </select></label>
            <button type="button" onClick={() => runCommand('focus')}>Full-screen focus mode <kbd>{prefs.shortcuts.focus}</kbd></button>
            <button type="button" onClick={() => setShortcutsOpen(true)}>Keyboard shortcuts…</button>
          </div>
        </details>
        <span className="kw-ds-spacer" />
        <button type="button" onClick={() => zoomBy(0.8)} aria-label="Zoom out" title="Zoom out (Ctrl+−)">−</button>
        <button type="button" onClick={() => zoomTo(artboard)} title="Fit the artboard (Ctrl+0)">{Math.round(view.zoom * 100)}%</button>
        <button type="button" onClick={() => zoomBy(1.25)} aria-label="Zoom in" title="Zoom in (Ctrl++)">+</button>
      </div>

      {shortcutsOpen && <ShortcutsDialog shortcuts={prefs.shortcuts} onChange={(s) => updatePrefs({ shortcuts: s })} onClose={() => setShortcutsOpen(false)} />}
      <div className={`kw-ds-main${drawer ? ` drawer-${drawer}` : ''}${prefs.railCollapsed ? ' rail-collapsed' : ''}`}>
        <aside className="kw-ds-side" aria-label="Library, layers and artboards">
          <div className="kw-ds-tabs" role="tablist">
            {([['library', 'Add'], ['layers', 'Layers'], ['artboards', 'Artboards'], ['ai', 'AI']] as const).map(([id, label]) =>
              <button key={id} type="button" role="tab" aria-selected={side === id} onClick={() => setSide(id)}>{label}</button>)}
          </div>
          {side === 'library' && <><LibraryPanel api={api} onAdd={(i) => void addItem(i)} onFiles={(f) => void addFiles(f)} /><ComponentsList api={api} /><GeneratePanel api={api} /></>}
          {side === 'layers' && <LayersPanel api={api} isolateId={isoNode ? isolateId : null} setIsolate={setIsolateId} />}
          {side === 'artboards' && <ArtboardsPanel api={api} zoomTo={zoomTo} />}
          {side === 'ai' && <AiStudioPanel api={api} />}
        </aside>
        <nav className="kw-ks-rail" aria-label="Drawing tools">
          <div role="radiogroup" aria-label="Tools">
            {TOOL_LIST.filter((t) => !prefs.railCollapsed || t.id === tool).map((t) => {
              const key = prefs.shortcuts[t.id];
              return <button key={t.id} type="button" role="radio" aria-checked={tool === t.id} title={`${t.label}${key ? ` (${key})` : ''}`} aria-label={t.label} data-kw-target={t.id === 'rect' ? 'studio.tool.rect' : undefined} onClick={() => setTool(t.id)}>{t.icon}</button>;
            })}
          </div>
          <button type="button" className="kw-ks-rail-toggle" onClick={() => updatePrefs((p) => ({ railCollapsed: !p.railCollapsed }))}
            aria-expanded={!prefs.railCollapsed} title={prefs.railCollapsed ? 'Show all tools' : 'Collapse the toolbar'} aria-label={prefs.railCollapsed ? 'Show all tools' : 'Collapse the toolbar'}>{prefs.railCollapsed ? '»' : '«'}</button>
        </nav>
        <CanvasView api={api} view={view} setView={setView} snapping={snapping} editingTextId={editingTextId} setEditingTextId={setEditingTextId}
          editingPathId={editingPathId} setEditingPathId={setEditingPathId} onDropData={onDropData} prefs={prefs}
          isolateId={isoNode ? isolateId : null} setIsolate={setIsolateId} />
        <aside className="kw-ds-propbar" aria-label="Properties">
          {single ? <NodeProperties key={single.node.id} api={api} n={single.node} a={single.artboard} editPoints={() => setEditingPathId(single.node.id)} />
            : sel.length > 1 && selBox ? <SelectionOps api={api} />
              : <ArtboardProperties key={artboard.id} api={api} a={artboard} />}
        </aside>
      </div>
      <div className="kw-ds-status" role="status" aria-live="polite">
        <span>{artboard.name} · {objectCount} object{objectCount === 1 ? '' : 's'}{brand ? ` · ${brand.name}` : ''}</span>
        <span>{status || (tool === 'pen' ? 'Pen: click to add points, drag for curves, click the first point to close, Enter to finish.' : tool === 'pencil' ? 'Pencil: draw freely; end where you started to close the shape.' : 'Saved on this device.')}</span>
      </div>
    </div>
  );
}

