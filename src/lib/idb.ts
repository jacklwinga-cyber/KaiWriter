/**
 * Single canonical IndexedDB opener for the `kaiwriter` database.
 *
 * IMPORTANT: All persistence modules (documentStore, versionStore, commentStore)
 * must import openDb from here. Having multiple independent openDb() functions
 * that each manage their own onupgradeneeded handler creates a race condition:
 * whichever module opens the DB first defines the schema for the entire session,
 * silently omitting stores created by other modules' handlers.
 *
 * Schema history:
 *   v1 – documents store
 *   v2 – versions store (documentId index, createdAt index)
 *   v3 – comments store (documentId index)
 *   v4 – folders store; folderId index on documents
 *
 * Adding fields to stored objects (e.g. deletedAt, pinned, branding) does NOT
 * require a version bump — IDB stores plain objects and returns them as stored.
 * Only structural changes (new stores, new indexes) require bumping DB_VERSION.
 */

export const DB_NAME = 'kaiwriter';
export const DB_VERSION = 5;

let owner = 'guest';
const connections = new Map<string, Promise<IDBDatabase>>();
export function getStorageOwner(): string { return owner; }
export function setStorageOwner(next: string): void { owner = next; }
export function storageKey(key: string, scope = owner): string {
  return scope === 'guest' ? key : `${key}:${scope}`;
}


export function openDb(scope = owner): Promise<IDBDatabase> {
  let dbPromise = connections.get(scope);
  // Return a shared promise — avoids opening multiple connections simultaneously
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(scope === 'guest' ? DB_NAME : `${DB_NAME}:${scope}`, DB_VERSION);
    let blocked=false;
    request.onblocked=()=>{blocked=true;connections.delete(scope);reject(new Error('Close other KaiWriter windows, then try again. A database update is waiting for another window.'));};

    request.onerror = () => {
      connections.delete(scope); // allow retry on next call
      reject(request.error);
    };

    request.onsuccess = () => {
      if(blocked){request.result.close();return;}
      request.result.onversionchange = () => { request.result.close(); connections.delete(scope); };
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion; // 0 = fresh install

      // v1 → documents store
      if (!db.objectStoreNames.contains('documents')) {
        db.createObjectStore('documents', { keyPath: 'id' });
      }

      // v2 → versions store
      if (!db.objectStoreNames.contains('versions')) {
        const vs = db.createObjectStore('versions', { keyPath: 'id' });
        vs.createIndex('documentId', 'documentId', { unique: false });
        vs.createIndex('createdAt',  'createdAt',  { unique: false });
      }

      // v3 → comments store
      if (!db.objectStoreNames.contains('comments')) {
        const cs = db.createObjectStore('comments', { keyPath: 'id' });
        cs.createIndex('documentId', 'documentId', { unique: false });
      }

      // v4 → folders store + folderId index on documents
      if (!db.objectStoreNames.contains('folders')) {
        db.createObjectStore('folders', { keyPath: 'id' });
      }
      // Add folderId index to documents store (only possible during upgrade)
      if (db.objectStoreNames.contains('documents')) {
        // getObjectStore requires the transaction from the upgrade event
        const upgradeTx = (event as IDBVersionChangeEvent & { target: { transaction: IDBTransaction } })
          .target.transaction;
        if (upgradeTx) {
          const docStore = upgradeTx.objectStore('documents');
          if (!docStore.indexNames.contains('folderId')) {
            docStore.createIndex('folderId', 'folderId', { unique: false });
          }
        }
      }

      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'id' });
      void oldVersion; // referenced to suppress unused-var lint warning
    };
  });

  const pending=dbPromise;
  connections.set(scope,pending);
  // Synchronous failures (for example blocked storage access) do not emit request.onerror.
  void pending.catch(()=>{if(connections.get(scope)===pending)connections.delete(scope);});
  return pending;
}



export async function resetDatabaseForTests(): Promise<void> {
  const scopes = new Set(['guest', ...connections.keys()]);
  for (const scope of scopes) {
    // A connection still opening (left by a test that ended mid-way) must not hold up the reset.
    const db = await Promise.race([connections.get(scope)?.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 1000))]);
    db?.close();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase(scope === 'guest' ? DB_NAME : `${DB_NAME}:${scope}`);
      req.onsuccess = () => resolve(); req.onerror = () => reject(req.error);
    });
  }
  connections.clear(); owner = 'guest';
}
