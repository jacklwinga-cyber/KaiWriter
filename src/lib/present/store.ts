/**
 * KaiPresent storage: presentations, their version history and crash recovery. Everything stays
 * on this device, in the current workspace's own database, so one account never sees another's.
 */
import { packAssets, unpackAssets } from './assets';
import { newId } from '../brand/brandProfile';
import { getStorageOwner } from '../idb';
import { spillDelete, spillGet, spillPut } from '../recoverySpill';
import {
  deletePresentationRecord, deleteVersionRecords, getPresentationRecord, listPresentationRecords, listVersionRecords,
  savePresentationRecord, saveVersionRecord, type VersionRecord,
} from '../brand/brandStore';
import { copySlides, normalizePresentation, type Presentation } from './model';

const MAX_BYTES = 120_000_000;

export async function listPresentations(): Promise<Presentation[]> {
  return (await listPresentationRecords<Presentation>()).map((r) => normalizePresentation(unpackAssets(r))).filter((p): p is Presentation => Boolean(p));
}
export async function loadPresentation(id: string): Promise<Presentation | null> {
  return normalizePresentation(unpackAssets(await getPresentationRecord(id)));
}
/** Saves a presentation. Refuses (rather than half-saving) when it is too large for the device. */
export async function savePresentation(p: Presentation): Promise<Presentation> {
  const next = { ...p, updatedAt: Date.now() };
  const stored = packAssets(next);
  if (JSON.stringify(stored).length > MAX_BYTES) throw new Error('This presentation is too large to save. Remove or shrink some pictures.');
  await savePresentationRecord(stored as unknown as Presentation);
  return next;
}
export const deletePresentation = deletePresentationRecord;

/** A separate copy with new ids, " copy" in the name, and the same folder. The original is untouched. */
export function duplicatePresentation(p: Presentation): Presentation {
  const now = Date.now();
  const copies = copySlides(p, p.deck.artboards.map((a) => a.id));
  const idMap = new Map(p.deck.artboards.map((a, i) => [a.id, copies[i].artboard.id]));
  return {
    ...p, id: newId(), name: `${p.name} copy`.slice(0, 120), createdAt: now, updatedAt: now, favourite: undefined,
    deck: { ...p.deck, id: newId(), artboards: copies.map((c) => c.artboard) },
    slides: Object.fromEntries(copies.map((c) => [c.artboard.id, c.meta])),
    sections: p.sections.map((s) => ({ ...s, id: newId(), startSlideId: idMap.get(s.startSlideId) ?? s.startSlideId })),
  };
}

/** A presentation saved as a template: a copy, so later changes to the presentation don't alter it. */
export function asTemplate(p: Presentation, name: string, category: string): Presentation {
  const t = duplicatePresentation(p);
  return { ...t, name: name.trim().slice(0, 120) || p.name, folder: undefined, template: { category: category.trim().slice(0, 60) || 'My templates', savedAt: Date.now() } };
}
/** A new presentation from a template; the template itself is not changed. */
export function fromTemplate(t: Presentation, name = t.name): Presentation {
  const { template: _template, ...copy } = duplicatePresentation(t);
  void _template;
  return { ...copy, name: name.slice(0, 120) };
}

/** Presentations matching a search (name, folder, slide names and text), favourites first, newest next. */
export function searchPresentations(list: Presentation[], query: string, sort: 'recent' | 'name' = 'recent'): Presentation[] {
  const q = query.trim().toLowerCase();
  const hit = (p: Presentation) => !q || [p.name, p.folder ?? '', p.description, ...p.deck.artboards.map((a) => a.name)].some((s) => s.toLowerCase().includes(q));
  return list.filter(hit).sort((a, b) => (Number(Boolean(b.favourite)) - Number(Boolean(a.favourite))) || (sort === 'name' ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt));
}

/* ---------- Version history ---------- */

export const MAX_VERSIONS = 30;
export const AUTO_VERSION_MS = 10 * 60 * 1000;
const MAX_VERSION_BYTES = 40_000_000;
export type PresentationVersion = VersionRecord<Presentation>;

export async function listPresentationVersions(id: string): Promise<PresentationVersion[]> {
  return (await listVersionRecords<Presentation>(id)).map((v) => ({ ...v, design: unpackAssets(v.design) as Presentation })).filter((v) => normalizePresentation(v.design));
}
let lastAt = 0;
export async function savePresentationVersion(p: Presentation, label: string, auto = false): Promise<PresentationVersion | null> {
  const copy = packAssets(JSON.parse(JSON.stringify({ ...p, thumb: undefined })) as Presentation);
  if (JSON.stringify(copy).length > MAX_VERSION_BYTES) {
    if (auto) return null;
    throw new Error('This presentation is too large to keep a version of. Remove or shrink some pictures.');
  }
  lastAt = Math.max(Date.now(), lastAt + 1);
  const v: PresentationVersion = { id: newId(), designId: p.id, at: lastAt, label: label.trim().slice(0, 80) || (auto ? 'Automatic' : 'Saved version'), auto, design: copy };
  await saveVersionRecord(v);
  const all = await listVersionRecords<Presentation>(p.id);
  if (all.length > MAX_VERSIONS) {
    const keep = new Set([...all.filter((x) => !x.auto), ...all.filter((x) => x.auto)].slice(0, MAX_VERSIONS).map((x) => x.id));
    await deleteVersionRecords(all.filter((x) => !keep.has(x.id)).map((x) => x.id));
  }
  return { ...v, design: unpackAssets(copy) as Presentation };
}
/** The presentation as it was in a version, keeping the current id, name and folder. */
export function restoredPresentation(current: Presentation, v: PresentationVersion): Presentation {
  const p = normalizePresentation(JSON.parse(JSON.stringify(v.design)))!;
  return { ...p, id: current.id, name: current.name, folder: current.folder, createdAt: current.createdAt, updatedAt: Date.now() };
}

/* ---------- Crash recovery ---------- */

const MAX_DRAFT = 3_000_000;
const draftKey = (id: string) => `kaipresent-recovery:${getStorageOwner()}:${id}`;
export interface PresentationDraft { savedAt: number; presentation: Presentation }

/** Keeps the latest unsaved state, so it can be recovered if the page closes before autosave finishes. */
export function writePresentationDraft(p: Presentation, now = Date.now()): void {
  const key = draftKey(p.id);
  let json: string;
  try { json = JSON.stringify({ savedAt: now, presentation: packAssets({ ...p, thumb: undefined }) }); } catch { return; }
  try {
    if (json.length <= MAX_DRAFT) { localStorage.setItem(key, json); void spillDelete(key); return; }
  } catch { /* full: use the overflow store */ }
  try { localStorage.removeItem(key); } catch { /* unavailable */ }
  void spillPut(key, json);
}
function parse(raw: string | null): PresentationDraft | null {
  try {
    if (!raw) return null;
    const v = JSON.parse(raw) as { savedAt?: unknown; presentation?: unknown };
    const presentation = normalizePresentation(unpackAssets(v.presentation));
    return presentation && typeof v.savedAt === 'number' ? { savedAt: v.savedAt, presentation } : null;
  } catch { return null; }
}
export async function readPresentationDraft(id: string): Promise<PresentationDraft | null> {
  let local: string | null = null;
  try { local = localStorage.getItem(draftKey(id)); } catch { /* unavailable */ }
  return parse(local) ?? parse(await spillGet(draftKey(id)));
}
/** Clears the draft once a save that started at or after it has finished. */
export async function clearPresentationDraft(id: string, savedFrom?: number): Promise<void> {
  const key = draftKey(id);
  const d = await readPresentationDraft(id);
  if (d && savedFrom !== undefined && d.savedAt > savedFrom) return;
  try { localStorage.removeItem(key); } catch { /* unavailable */ }
  await spillDelete(key);
}
/** A draft is worth offering when it differs from what was saved (or nothing was saved). */
export function presentationDraftNeedsRecovery(draft: PresentationDraft | null, saved: Presentation | null): boolean {
  if (!draft) return false;
  if (!saved) return true;
  const bare = (p: Presentation) => JSON.stringify({ ...p, updatedAt: 0, thumb: undefined });
  return bare(draft.presentation) !== bare(saved);
}
