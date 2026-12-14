import { LOCAL_ONLY } from './deploymentMode';
import type { DocumentBranding } from './branding';
import { openDb, getStorageOwner } from './idb';
import type { PageLayout } from './pageLayout';

let cloudSyncUserId: string | null = null;

export function setCloudSyncUserId(userId: string | null) {
  cloudSyncUserId = LOCAL_ONLY ? null : userId;
}

/**
 * Callback invoked whenever a cloud-sync push changes state.
 * Registered by DocumentSavePlugin so the UI can reflect sync status
 * independently of local IDB save status (P0-C3).
 */
type SyncStatusCallback = (status: 'syncing' | 'synced' | 'sync_failed' | 'offline') => void;
let _onSyncStatusChange: SyncStatusCallback | null = null;

/** Register (or clear) the cloud-sync status callback. */
export function setOnSyncStatusChange(cb: SyncStatusCallback | null): void {
  _onSyncStatusChange = cb;
}

const STORE_NAME = 'documents';

export interface StoredDocument {
  importWarnings?:string[];
  id: string;
  name: string;
  lastModified: number;
  content: string;
  templateId?: string;
  pinned?: boolean;
  branding?: DocumentBranding;
  /** Set when document is soft-deleted (moved to Trash). Unix ms timestamp. */
  deletedAt?: number;
  /**
   * Folder the document belongs to. Undefined = root / unfiled.
   * References StoredFolder.id in the `folders` IDB store.
   */
  folderId?: string;
  /**
   * Monotonically increasing revision counter.
   * Incremented on every write so stale async saves can be detected and
   * rejected before they overwrite newer content (P0-C2).
   * Documents created before this field was added have revision = undefined,
   * treated as revision 0.
   */
  revision?: number;
  cloudVersion?: number;
  purgedAt?: number;
  pageLayout?: PageLayout;
  clientId?: string;
  clientName?: string;
}


/** Migrate legacy localStorage documents into IndexedDB (one-time). */
export async function migrateFromLocalStorage(): Promise<void> {
  if (getStorageOwner() !== 'guest') return;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith('kaiwriter-doc-')) keys.push(key);
  }
  if (keys.length === 0) return;

  for (const key of keys) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const id = key.replace('kaiwriter-doc-', '');
      const existing = await getDocument(id,'guest');
      if (!existing) {
        await saveDocument({
          id,
          name: parsed.name || 'Untitled Document',
          lastModified: parsed.lastModified || Date.now(),
          content: parsed.content || '',
        }, 'guest');
      }
      localStorage.removeItem(key);
    } catch {
      // skip corrupt entries
    }
  }
}

export async function getDocument(id: string, scope = getStorageOwner()): Promise<StoredDocument | null> {
  const db = await openDb(scope);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result?.purgedAt ? null : (request.result as StoredDocument) ?? null);
  });
}

/** Field patches and pending cloud writes commit in the same transaction. */
export async function patchDocument(id: string, patch: Partial<StoredDocument>, increment = true, scope = getStorageOwner()): Promise<void> {
  const userId = scope.startsWith('cloud:') ? scope.slice(6) : cloudSyncUserId;
  const db = await openDb(scope);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['documents', 'outbox','versions','comments'], 'readwrite');
    const store = tx.objectStore('documents'); const r = store.get(id);
    r.onsuccess = () => {
      const previous = r.result as StoredDocument | undefined;
      if (previous?.purgedAt && !patch.purgedAt) return;
      const doc: StoredDocument = {
        name: 'Untitled Document', content: '', lastModified: Date.now(), ...previous, ...patch, id,
        revision: (previous?.revision ?? 0) + (increment ? 1 : 0),
        cloudVersion: previous?.cloudVersion ?? 0,
      };
      store.put(doc);
      if(doc.purgedAt) for(const kind of ['versions','comments']) {
        const entries=tx.objectStore(kind).index('documentId').openCursor(IDBKeyRange.only(id));
        entries.onsuccess=()=>{const cursor=entries.result;if(cursor){cursor.delete();cursor.continue();}};
      }
      if (userId && scope === `cloud:${userId}`) tx.objectStore('outbox').put({id, revision: doc.revision});
    };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Save aborted'));
  });
  if (!LOCAL_ONLY && userId && scope === `cloud:${userId}`) {
    reportSyncStatus('syncing', scope);
    void import('./cloudSync').then(m => m.flushSyncQueue(userId)).catch(() => reportSyncStatus('sync_failed', scope));
  }
}
export async function saveDocument(doc: StoredDocument, scope = getStorageOwner()): Promise<void> {
  await patchDocument(doc.id, doc, true, scope);
}
export function reportSyncStatus(status: 'syncing' | 'synced' | 'sync_failed' | 'offline', scope: string) {
  if (scope === getStorageOwner()) _onSyncStatusChange?.(status);
}

export async function saveDocumentLocal(doc: StoredDocument): Promise<boolean> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    let written = false;
    tx.oncomplete = () => resolve(written);
    tx.onabort = () => reject(tx.error ?? new Error('Save aborted'));
    const readReq = store.get(doc.id);
    readReq.onerror = () => reject(readReq.error);
    readReq.onsuccess = () => {
      const existing = readReq.result as StoredDocument | undefined;
      const storedRev = existing?.revision ?? 0;
      const incomingRev = doc.revision ?? 0;

      // Reject stale writes: incoming revision must be >= stored revision.
      // (Internal ops — trash/restore — pass the same revision, so they
      //  satisfy incomingRev === storedRev and are NOT rejected here.)
      if (existing && incomingRev < storedRev) {
        return;
      }

      const writeReq = store.put({ ...existing, ...doc, lastModified: doc.lastModified || Date.now() });
      writeReq.onerror = () => reject(writeReq.error);
      writeReq.onsuccess = () => { written = true; };
    };
  });
}

export async function listDocuments(scope = getStorageOwner()): Promise<StoredDocument[]> {
  const db = await openDb(scope);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const docs = (request.result as StoredDocument[]) ?? [];
      resolve(
        docs
          .filter((d) => !d.deletedAt && !d.purgedAt) // exclude trashed documents
          .sort((a, b) => {
            if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
            return b.lastModified - a.lastModified;
          }),
      );
    };
  });
}

/** Move a document to Trash (soft-delete). Recoverable via restoreDocument(). */
export async function trashDocument(id: string): Promise<void> {
  const scope=getStorageOwner();
  const doc = await getDocument(id,scope);
  if (!doc) return;
  await patchDocument(id, {deletedAt: Date.now(), lastModified: Date.now()}, false, scope);
}

/** Restore a trashed document back to the active library. */
export async function restoreDocument(id: string): Promise<void> {
  const scope=getStorageOwner();
  const db = await openDb(scope);
  const doc = await new Promise<StoredDocument | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).get(id);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result?.purgedAt ? null : (request.result as StoredDocument) ?? null);
  });
  if (!doc) return;
  await patchDocument(id, {deletedAt: undefined, lastModified: Date.now()},true,scope);
}

/** List documents currently in Trash (soft-deleted). */
export async function listTrashedDocuments(scope = getStorageOwner()): Promise<StoredDocument[]> {
  const db = await openDb(scope);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const docs = (request.result as StoredDocument[]) ?? [];
      resolve(
        docs
          .filter((d) => Boolean(d.deletedAt) && !d.purgedAt)
          .sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0)),
      );
    };
  });
}

/** Permanently delete a document. Only call from Trash UI with explicit user confirmation. */
export async function permanentlyDeleteDocument(id: string): Promise<void> {
  const scope=getStorageOwner();
  await patchDocument(id, {purgedAt:Date.now(),deletedAt:Date.now(),content:'',branding:undefined,lastModified:Date.now()},true,scope);
  const {clearRecoverySnapshot}=await import('./recoveryStore');clearRecoverySnapshot(id,scope);
  await import('./importCache').then(m=>m.clearImportCache()).catch(()=>{});
}

/** @deprecated Use trashDocument() instead. Kept for any legacy callers. */
export async function deleteDocument(id: string): Promise<void> {
  return trashDocument(id);
}

export async function updateDocumentName(id: string, name: string): Promise<void> {
  await patchDocument(id, {name, lastModified: Date.now()});
}

export async function toggleDocumentPin(id: string): Promise<void> {
  const scope=getStorageOwner();
  const doc = await getDocument(id,scope);
  if (!doc) return;
  await patchDocument(id, {pinned: !doc.pinned},true,scope);
}

export async function countDocuments(): Promise<number> {
  const docs = await listDocuments();
  return docs.length;
}

export async function allDocuments(scope = getStorageOwner()): Promise<StoredDocument[]> {
  const db = await openDb(scope);
  return new Promise((resolve, reject) => {
    const r = db.transaction('documents').objectStore('documents').getAll();
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
  });
}
export async function importDeviceDocuments(): Promise<number> {
  const scope=getStorageOwner();
  if (scope === 'guest') return 0;
  const docs = (await allDocuments('guest')).filter(d => !d.deletedAt && !d.purgedAt);
  for (const doc of docs) await saveDocument({...doc, id: crypto.randomUUID(), cloudVersion: 0, folderId: undefined, name: `${doc.name} (device copy)`},scope);
  return docs.length;
}
