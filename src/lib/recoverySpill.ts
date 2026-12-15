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
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbp.catch(() => { dbp = null; });
  }
  return dbp;
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then((d) => new Promise<T>((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Recovery write cancelled'));
  }));
}

export async function spillPut(key: string, value: string): Promise<boolean> {
  try { await run('readwrite', (s) => s.put(value, key)); return true; } catch { return false; }
}
export async function spillGet(key: string): Promise<string | null> {
  try { const v = await run('readonly', (s) => s.get(key)); return typeof v === 'string' ? v : null; } catch { return null; }
}
export async function spillDelete(key: string): Promise<void> {
  try { await run('readwrite', (s) => s.delete(key)); } catch { /* nothing to clear */ }
}

/** Delete every entry whose key matches; returns how many went. */
export async function spillDeleteWhere(match: (key: string) => boolean): Promise<number> {
  try {
    const keys = (await run('readonly', (s) => s.getAllKeys())) as IDBValidKey[];
    const doomed = keys.filter((k): k is string => typeof k === 'string' && match(k));
    for (const k of doomed) await run('readwrite', (s) => s.delete(k));
    return doomed.length;
  } catch { return 0; }
}
