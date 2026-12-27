/**
 * The bin's clean-up: finds cache, clutter and dead files in this workspace, lists every item,
 * and removes only the items the person ticked. Nothing is removed by scanning.
 *
 * - Cache: things KaiWriter can make again (converted files kept for quick re-opening, offline
 *   copies of older versions of the app, a file left over from sharing). Documents are never in it.
 * - Clutter: blank documents (no text, picture or table) not touched for a day, and documents that
 *   have been in the bin for more than 30 days.
 * - Dead files: saved versions and comments whose document no longer exists, and documents whose
 *   stored contents are damaged and cannot be opened (these go to the bin, not straight away).
 */
import { openDb, getStorageOwner } from './idb';
import type { StoredDocument } from './documentStore';
import { permanentlyDeleteDocument, trashDocument } from './documentStore';
import { clearImportCacheFor, importCacheUsage } from './importCache';

export type CleanupKind = 'cache' | 'clutter' | 'dead';
export interface CleanupItem {
  id: string;
  kind: CleanupKind;
  label: string;
  detail: string;
  bytes: number;
  /** What happens when it is cleaned: removed for good, or moved to the bin. */
  action: 'remove' | 'bin';
}

const DAY = 24 * 60 * 60 * 1000;
export const OLD_BIN_DAYS = 30;
const size = (v: unknown) => { try { return new TextEncoder().encode(typeof v === 'string' ? v : JSON.stringify(v)).byteLength; } catch { return 0; } };

/** True when a document's stored contents hold nothing: no text, picture, table or other object. */
export function isBlankDocument(content: string): boolean {
  if (!content || !content.trim()) return true;
  let state: { root?: { children?: Array<{ type?: string; children?: Array<{ type?: string; text?: string }> }> } };
  try { state = JSON.parse(content); } catch { return false; }
  const blocks = state?.root?.children;
  if (!Array.isArray(blocks)) return false;
  return blocks.every((b) => b?.type === 'paragraph' && (!b.children || b.children.every((c) => c?.type === 'text' && !String(c.text ?? '').trim())));
}

/** True when stored contents look like a saved document but cannot be read. */
export function isDamagedDocument(content: string): boolean {
  if (!content || !content.trim().startsWith('{')) return false;
  try { const s = JSON.parse(content); return !s || typeof s !== 'object' || !('root' in s); } catch { return true; }
}

async function all<T>(scope: string, store: string): Promise<T[]> {
  const db = await openDb(scope);
  return new Promise((resolve, reject) => {
    const r = db.transaction(store, 'readonly').objectStore(store).getAll();
    r.onsuccess = () => resolve((r.result as T[]) ?? []);
    r.onerror = () => reject(r.error);
  });
}

/** Offline copies of older app versions: every KaiWriter app cache except the newest. */
async function oldAppCaches(): Promise<string[]> {
  if (typeof caches === 'undefined') return [];
  const keys = (await caches.keys()).filter((k) => /^kaiwriter-app-\d+$/.test(k)).sort((a, b) => Number(b.slice(14)) - Number(a.slice(14)));
  return keys.slice(1);
}

export async function scanForCleanup(scope = getStorageOwner(), now = Date.now()): Promise<CleanupItem[]> {
  const items: CleanupItem[] = [];
  const imports = await importCacheUsage(scope);
  if (imports.count) items.push({ id: 'cache:imports', kind: 'cache', label: `Converted files kept for quick re-opening (${imports.count})`, detail: 'Made again the next time you open the original file.', bytes: imports.bytes, action: 'remove' });
  for (const name of await oldAppCaches().catch(() => [])) items.push({ id: `cache:app:${name}`, kind: 'cache', label: 'Offline copy of an older KaiWriter version', detail: 'The current version stays available offline.', bytes: 0, action: 'remove' });
  if (typeof caches !== 'undefined') {
    try { const box = await caches.open('kaiwriter-shared'); if ((await box.keys()).length) items.push({ id: 'cache:shared', kind: 'cache', label: 'A file left over from sharing to KaiWriter', detail: 'Already opened or no longer needed.', bytes: 0, action: 'remove' }); } catch { /* no share cache */ }
  }
  const docs = await all<StoredDocument>(scope, 'documents');
  const live = new Set(docs.filter((d) => !d.purgedAt).map((d) => d.id));
  for (const d of docs) {
    if (d.purgedAt) continue;
    const name = d.name || 'Untitled Document';
    if (d.deletedAt && now - d.deletedAt > OLD_BIN_DAYS * DAY) items.push({ id: `clutter:old:${d.id}`, kind: 'clutter', label: name, detail: `In the bin for ${Math.floor((now - d.deletedAt) / DAY)} days.`, bytes: size(d.content), action: 'remove' });
    else if (!d.deletedAt && isDamagedDocument(d.content)) items.push({ id: `dead:damaged:${d.id}`, kind: 'dead', label: name, detail: 'Its saved contents are damaged and it cannot be opened. It goes to the bin, so you can still restore it.', bytes: size(d.content), action: 'bin' });
    else if (!d.deletedAt && isBlankDocument(d.content) && now - (d.lastModified || 0) > DAY) items.push({ id: `clutter:blank:${d.id}`, kind: 'clutter', label: name, detail: 'Blank: no text, pictures or tables. It goes to the bin, so you can still restore it.', bytes: size(d.content), action: 'bin' });
  }
  for (const store of ['versions', 'comments'] as const) {
    const rows = await all<{ id: string; documentId?: string }>(scope, store).catch(() => []);
    const orphans = rows.filter((r) => !r.documentId || !live.has(r.documentId));
    if (orphans.length) items.push({ id: `dead:${store}`, kind: 'dead', label: `${orphans.length} saved ${store === 'versions' ? 'version' : 'comment'}${orphans.length === 1 ? '' : 's'} of documents that no longer exist`, detail: 'Their documents were deleted for good.', bytes: orphans.reduce((n, r) => n + size(r), 0), action: 'remove' });
  }
  return items;
}

async function removeOrphans(scope: string, store: 'versions' | 'comments'): Promise<number> {
  const docs = await all<StoredDocument>(scope, 'documents');
  const live = new Set(docs.filter((d) => !d.purgedAt).map((d) => d.id));
  const db = await openDb(scope);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    let n = 0;
    const r = os.getAll();
    r.onsuccess = () => { for (const row of r.result as Array<{ id: string; documentId?: string }>) if (!row.documentId || !live.has(row.documentId)) { os.delete(row.id); n++; } };
    tx.oncomplete = () => resolve(n);
    tx.onerror = () => reject(tx.error);
  });
}

/** Cleans the items whose ids are given (and only those). Returns how many were cleaned. */
export async function cleanUp(ids: string[], scope = getStorageOwner()): Promise<number> {
  let done = 0;
  for (const id of ids) {
    if (id === 'cache:imports') { await clearImportCacheFor(scope); done++; }
    else if (id.startsWith('cache:app:')) { if (await caches.delete(id.slice(10))) done++; }
    else if (id === 'cache:shared') { if (await caches.delete('kaiwriter-shared')) done++; }
    else if (id.startsWith('clutter:old:')) { await permanentlyDeleteDocument(id.slice(12)); done++; }
    else if (id.startsWith('clutter:blank:')) { await trashDocument(id.slice(14)); done++; }
    else if (id.startsWith('dead:damaged:')) { await trashDocument(id.slice(13)); done++; }
    else if (id === 'dead:versions' || id === 'dead:comments') { if (await removeOrphans(scope, id.slice(5) as 'versions' | 'comments')) done++; }
  }
  return done;
}
