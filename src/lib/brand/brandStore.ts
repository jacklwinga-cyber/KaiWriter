/** Brand profiles and designs, kept in their own on-device database. */
import { getStorageOwner } from '../idb';
import { normalizeBrandProfile, LIMITS, type BrandProfile } from './brandProfile';

const connections = new Map<string, Promise<IDBDatabase>>();
function db(): Promise<IDBDatabase> {
  const owner = getStorageOwner();
  let c = connections.get(owner);
  if (c) return c;
  c = new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(owner === 'guest' ? 'kaiwriter-brand' : `kaiwriter-brand:${owner}`, 3);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('profiles')) r.result.createObjectStore('profiles', { keyPath: 'id' });
      if (!r.result.objectStoreNames.contains('designs')) r.result.createObjectStore('designs', { keyPath: 'id' });
      // Version 2 (KaiStudio): design version history. Adding a store keeps every existing record.
      if (!r.result.objectStoreNames.contains('versions')) r.result.createObjectStore('versions', { keyPath: 'id' }).createIndex('designId', 'designId');
      // Version 3 (KaiPresent): presentations. Versions of a presentation share the versions store, keyed by its id.
      if (!r.result.objectStoreNames.contains('presentations')) r.result.createObjectStore('presentations', { keyPath: 'id' });
    };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); connections.delete(owner); }; resolve(r.result); };
    r.onerror = () => { connections.delete(owner); reject(r.error); };
  });
  connections.set(owner, c);
  return c;
}
function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then((d) => new Promise<T | undefined>((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error ?? new Error('Device storage failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('Device storage is full. Remove some images or profiles, then try again.'));
  }));
}

export async function listBrandProfiles(): Promise<BrandProfile[]> {
  const rows = (await run<unknown[]>('profiles', 'readonly', (s) => s.getAll())) ?? [];
  return rows.map(normalizeBrandProfile).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function saveBrandProfile(p: BrandProfile): Promise<BrandProfile> {
  const clean = normalizeBrandProfile({ ...p, updatedAt: Date.now() });
  const existing = await listBrandProfiles();
  if (!existing.some((e) => e.id === clean.id) && existing.length >= LIMITS.profiles) throw new Error(`You can keep up to ${LIMITS.profiles} brand profiles.`);
  await run('profiles', 'readwrite', (s) => s.put(clean));
  return clean;
}
export async function deleteBrandProfile(id: string): Promise<void> {
  await run('profiles', 'readwrite', (s) => s.delete(id));
}

/** Designs from the design canvas: stored as plain objects, validated by the canvas. */
export async function listDesigns<T extends { id: string; updatedAt: number }>(): Promise<T[]> {
  const rows = ((await run<T[]>('designs', 'readonly', (s) => s.getAll())) ?? []);
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function saveDesignRecord<T extends { id: string }>(d: T): Promise<void> {
  await run('designs', 'readwrite', (s) => s.put(d));
}
export async function deleteDesignRecord(id: string): Promise<void> {
  await run('designs', 'readwrite', (s) => s.delete(id));
}
/** KaiPresent presentations: stored as plain objects, validated by KaiPresent. */
export async function listPresentationRecords<T extends { id: string; updatedAt: number }>(): Promise<T[]> {
  const rows = ((await run<T[]>('presentations', 'readonly', (s) => s.getAll())) ?? []);
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function getPresentationRecord<T>(id: string): Promise<T | undefined> {
  return run<T>('presentations', 'readonly', (s) => s.get(id));
}
export async function savePresentationRecord<T extends { id: string }>(p: T): Promise<void> {
  await run('presentations', 'readwrite', (s) => s.put(p));
}
export async function deletePresentationRecord(id: string): Promise<void> {
  await run('presentations', 'readwrite', (s) => s.delete(id));
}
/** KaiStudio version history: snapshots of a design, newest first. */
export interface VersionRecord<T> { id: string; designId: string; at: number; label: string; auto: boolean; design: T }
export async function listVersionRecords<T>(designId: string): Promise<VersionRecord<T>[]> {
  const rows = (await run<VersionRecord<T>[]>('versions', 'readonly', (s) => s.index('designId').getAll(designId))) ?? [];
  return rows.sort((a, b) => b.at - a.at);
}
export async function saveVersionRecord<T>(v: VersionRecord<T>): Promise<void> {
  await run('versions', 'readwrite', (s) => s.put(v));
}
export async function deleteVersionRecords(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await run('versions', 'readwrite', (s) => { for (const id of ids) s.delete(id); });
}
/** Test helper: forget open connections after the fake database is reset. */
export function resetBrandStoreForTests(): void { connections.clear(); }
