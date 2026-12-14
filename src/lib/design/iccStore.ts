/** Printer (ICC) profiles the user has loaded, kept on this device in their own database. */
import { getStorageOwner } from '../idb';
import { parseIcc } from './icc';

export interface StoredProfile { id: string; name: string; bytes: Uint8Array; addedAt: number }
export const MAX_ICC_BYTES = 8_000_000;
const MAX_PROFILES = 12;

function open(): Promise<IDBDatabase> {
  const owner = getStorageOwner();
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(owner === 'guest' ? 'kaiwriter-icc' : `kaiwriter-icc:${owner}`, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('profiles')) r.result.createObjectStore('profiles', { keyPath: 'id' }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const t = d.transaction('profiles', mode); const req = fn(t.objectStore('profiles'));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error ?? new Error('Device storage failed.'));
      t.onabort = () => reject(t.error ?? new Error('Device storage is full.'));
    });
  } finally { d.close(); }
}
export async function listIccProfiles(): Promise<StoredProfile[]> {
  const rows = (await tx<StoredProfile[]>('readonly', (s) => s.getAll() as IDBRequest<StoredProfile[]>)) ?? [];
  return rows.sort((a, b) => b.addedAt - a.addedAt);
}
/** Checks and saves a profile file; throws a plain-English error if it can't be used. */
export async function addIccProfile(file: File): Promise<StoredProfile> {
  if (file.size > MAX_ICC_BYTES) throw new Error('That profile is larger than 8 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const p = parseIcc(bytes);
  const existing = await listIccProfiles();
  if (existing.length >= MAX_PROFILES) throw new Error(`You can keep up to ${MAX_PROFILES} profiles. Remove one first.`);
  const row: StoredProfile = { id: globalThis.crypto.randomUUID(), name: p.description, bytes, addedAt: Date.now() };
  await tx('readwrite', (s) => s.put(row));
  return row;
}
export async function removeIccProfile(id: string): Promise<void> { await tx('readwrite', (s) => s.delete(id)); }
