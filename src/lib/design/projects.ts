/**
 * KaiStudio project management: search and folders, version history and crash recovery.
 * Everything stays on this device, in the current workspace's own database.
 */
import { newId } from '../brand/brandProfile';
import { getStorageOwner } from '../idb';
import { spillDelete, spillGet, spillPut } from '../recoverySpill';
import { deleteVersionRecords, listVersionRecords, saveVersionRecord, type VersionRecord } from '../brand/brandStore';
import { normalizeDesign } from './designStore';
import type { Design } from './model';

/* ---------- Search and folders ---------- */

export const UNFILED = '';
/** Folder names in use, sorted. */
export function projectFolders(designs: Design[]): string[] {
  return [...new Set(designs.map((d) => d.folder ?? UNFILED).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
/** Designs matching a search (name, folder or artboard names) and a folder ('*' for all, '' for unfiled). */
export function searchProjects(designs: Design[], query: string, folder = '*'): Design[] {
  const q = query.trim().toLowerCase();
  return designs.filter((d) => {
    if (folder !== '*' && (d.folder ?? UNFILED) !== folder) return false;
    if (!q) return true;
    return [d.name, d.folder ?? '', ...d.artboards.map((a) => a.name)].some((s) => s.toLowerCase().includes(q));
  }).sort((a, b) => b.updatedAt - a.updatedAt);
}
export function moveToFolder(d: Design, folder: string): Design {
  const f = folder.trim().slice(0, 60);
  const next: Design = { ...d };
  if (f) next.folder = f; else delete next.folder;
  return next;
}
/** A copy with a new id, the same folder and "copy" in the name. Nothing is overwritten. */
export function duplicateProject(d: Design): Design {
  return normalizeDesign(JSON.parse(JSON.stringify({ ...d, id: newId(), name: `${d.name} copy`.slice(0, 120), createdAt: Date.now(), updatedAt: Date.now() })))!;
}

/* ---------- Version history ---------- */

export const MAX_VERSIONS = 30;
/** Automatic versions are taken at most this often while a design is being edited. */
export const AUTO_VERSION_MS = 10 * 60 * 1000;
const MAX_VERSION_BYTES = 25_000_000;
export type DesignVersion = VersionRecord<Design>;

export async function listVersions(designId: string): Promise<DesignVersion[]> {
  return (await listVersionRecords<Design>(designId)).filter((v) => normalizeDesign(v.design));
}
/** Saves a snapshot of the design. Keeps the newest {@link MAX_VERSIONS}; named versions are kept before automatic ones. */
let lastVersionAt = 0;
export async function saveVersion(d: Design, label: string, auto = false): Promise<DesignVersion | null> {
  const copy = JSON.parse(JSON.stringify(d)) as Design;
  delete copy.thumb;
  if (JSON.stringify(copy).length > MAX_VERSION_BYTES) {
    if (auto) return null;
    throw new Error('This design is too large to keep a version of. Remove or shrink some images.');
  }
  // Strictly increasing, so two versions saved in the same millisecond still list in order.
  lastVersionAt = Math.max(Date.now(), lastVersionAt + 1);
  const v: DesignVersion = { id: newId(), designId: d.id, at: lastVersionAt, label: label.trim().slice(0, 80) || (auto ? 'Automatic' : 'Saved version'), auto, design: copy };
  await saveVersionRecord(v);
  const all = await listVersionRecords<Design>(d.id);
  if (all.length > MAX_VERSIONS) {
    const keep = [...all.filter((x) => !x.auto), ...all.filter((x) => x.auto)].slice(0, MAX_VERSIONS);
    const ids = new Set(keep.map((x) => x.id));
    await deleteVersionRecords(all.filter((x) => !ids.has(x.id)).map((x) => x.id));
  }
  return v;
}
/** Whether an automatic version is due, given the newest version's time. */
export function autoVersionDue(latestAt: number | undefined, now = Date.now()): boolean {
  return latestAt === undefined || now - latestAt >= AUTO_VERSION_MS;
}
/** The design as it was in a version, keeping the current id, name and folder so it replaces the current state. */
export function restoredFrom(current: Design, v: DesignVersion): Design {
  const d = normalizeDesign(JSON.parse(JSON.stringify(v.design)))!;
  return { ...d, id: current.id, name: current.name, ...(current.folder ? { folder: current.folder } : {}), createdAt: current.createdAt, updatedAt: Date.now() };
}
/** A version opened as a separate new design. */
export function versionAsCopy(v: DesignVersion): Design {
  const d = normalizeDesign(JSON.parse(JSON.stringify(v.design)))!;
  return { ...d, id: newId(), name: `${d.name} (${new Date(v.at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })})`.slice(0, 120), createdAt: Date.now(), updatedAt: Date.now() };
}

/* ---------- Crash recovery ---------- */

const MAX_DRAFT = 3_000_000;
const draftKey = () => `kaiwriter-kaistudio-recovery:${getStorageOwner()}`;
export interface RecoveryDraft { savedAt: number; design: Design }

/** Keeps the latest unsaved state, so it can be recovered if the page closes before autosave finishes. */
export function writeRecoveryDraft(d: Design, now = Date.now()): boolean {
  const key = draftKey();
  let json: string;
  try { json = JSON.stringify({ savedAt: now, design: { ...d, thumb: undefined } }); } catch { return false; }
  try {
    if (json.length <= MAX_DRAFT) {
      localStorage.setItem(key, json);
      void spillDelete(key);
      return true;
    }
  } catch { /* full: use the overflow store below */ }
  // Large illustrations (or a full localStorage) keep their draft in IndexedDB instead of losing it.
  try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
  void spillPut(key, json);
  return true;
}
function parseDraft(raw: string | null): RecoveryDraft | null {
  try {
    if (!raw) return null;
    const v = JSON.parse(raw) as { savedAt?: unknown; design?: unknown };
    const design = normalizeDesign(v.design);
    return design && typeof v.savedAt === 'number' ? { savedAt: v.savedAt, design } : null;
  } catch {
    return null;
  }
}
export function readRecoveryDraft(): RecoveryDraft | null {
  try { return parseDraft(localStorage.getItem(draftKey())); } catch { return null; }
}
/** The draft from localStorage or, for large designs, from the IndexedDB overflow store. */
export async function readRecoveryDraftAsync(): Promise<RecoveryDraft | null> {
  return readRecoveryDraft() ?? parseDraft(await spillGet(draftKey()));
}
/** Clears the draft once a save that started at or after it has finished. */
export function clearRecoveryDraft(savedFrom?: number): void {
  try {
    if (savedFrom !== undefined) {
      const d = readRecoveryDraft();
      if (d && d.savedAt > savedFrom) return;
    }
    localStorage.removeItem(draftKey());
  } catch { /* storage unavailable */ }
  const key = draftKey();
  void spillGet(key).then((raw) => {
    const d = parseDraft(raw);
    if (raw !== null && (savedFrom === undefined || !d || d.savedAt <= savedFrom)) void spillDelete(key);
  });
}
/**
 * A draft is worth offering when its content differs from what was saved for that design (or the
 * design was never saved). A draft is only left behind when the page closed before a save finished.
 */
export function draftNeedsRecovery(draft: RecoveryDraft | null, saved: Design[]): boolean {
  if (!draft) return false;
  const s = saved.find((d) => d.id === draft.design.id);
  if (!s) return true;
  const bare = (d: Design) => JSON.stringify({ ...d, updatedAt: 0, thumb: undefined });
  return bare(draft.design) !== bare(s);
}
