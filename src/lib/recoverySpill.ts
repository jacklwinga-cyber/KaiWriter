/**
 * Overflow store for crash-recovery copies that are too large for localStorage (about 5 MB per
 * site). Its own small IndexedDB database, so the main workspace schema is untouched. Writes are
 * asynchronous: the periodic snapshots (every 30 s for documents, after each change for designs)
 * land here even when a final write during page close cannot finish.
 */
const DB = 'kaiwriter-recovery-spill';
const STORE = 'kv';
let dbp: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
      req.onsuccess = () => { const d = req.result; d.onversionchange = () => { d.close(); dbp = null; }; resolve(d); };
      req.onerror = () => reject(req.error);
    });
    dbp.catch(() => { dbp = null; });
  }
  return dbp;
}

// Safari keeps a page you leave alive for the Back button, connection and all, and a write it
// started can then hold this store so that the next page's reads never finish. Let go of the
// connection when the page is hidden; the next use opens a fresh one.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { const open = dbp; dbp = null; void open?.then((d) => d.close(), () => undefined); });
}

/** A recovery read must never stop a document or presentation from opening. */
export const SPILL_READ_TIMEOUT_MS = 3000;

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const work = db().then((d) => new Promise<T>((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Recovery write cancelled'));
  }));
  if (mode !== 'readonly') return work;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Recovery store busy')), SPILL_READ_TIMEOUT_MS); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

// The keys that are in the store, read once. Most saves fit in localStorage and ask to clear an
// overflow copy that was never written; skipping those writes keeps the store free, and a write
// caught half-way when Safari keeps a page for the Back button is what blocks the next page.
let present: Promise<Set<string>> | null = null;
function presentKeys(): Promise<Set<string>> {
  present ??= run('readonly', (s) => s.getAllKeys())
    .then((keys) => new Set((keys as IDBValidKey[]).filter((k): k is string => typeof k === 'string')))
    .catch(() => { present = null; return new Set<string>(); });
  return present;
}

export async function spillPut(key: string, value: string): Promise<boolean> {
  try { await run('readwrite', (s) => s.put(value, key)); (await presentKeys()).add(key); return true; } catch { return false; }
}
export async function spillGet(key: string): Promise<string | null> {
  try { const v = await run('readonly', (s) => s.get(key)); return typeof v === 'string' ? v : null; } catch { return null; }
}
export async function spillDelete(key: string): Promise<void> {
  const keys = await presentKeys();
  if (!keys.has(key)) return;
  try { await run('readwrite', (s) => s.delete(key)); keys.delete(key); } catch { /* nothing to clear */ }
}

/** Delete every entry whose key matches; returns how many went. */
export async function spillDeleteWhere(match: (key: string) => boolean): Promise<number> {
  try {
    const keys = (await run('readonly', (s) => s.getAllKeys())) as IDBValidKey[];
    const doomed = keys.filter((k): k is string => typeof k === 'string' && match(k));
    for (const k of doomed) await run('readwrite', (s) => s.delete(k));
    present = null;
    return doomed.length;
  } catch { return 0; }
}
