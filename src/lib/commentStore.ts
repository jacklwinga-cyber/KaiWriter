import { getStorageOwner, openDb } from './idb';

const STORE_NAME = 'comments';

export interface DocumentComment {
  id: string;
  documentId: string;
  authorName: string;
  body: string;
  resolved: boolean;
  createdAt: number;
  /** A reply: the id of the comment that starts its thread. Absent or null for a thread's first comment. */
  parentId?: string | null;
  /** The text the comment was made on. A thread is anchored to the text by marks whose id is its first comment's id. */
  quote?: string;
}


export async function listComments(documentId: string, scope = getStorageOwner()): Promise<DocumentComment[]> {
  const db = await openDb(scope);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const index = tx.objectStore(STORE_NAME).index('documentId');
    const request = index.getAll(documentId);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const comments = (request.result as DocumentComment[]) ?? [];
      resolve(comments.sort((a, b) => b.createdAt - a.createdAt));
    };
  });
}

export async function addComment(
  documentId: string,
  authorName: string,
  body: string,
  scope = getStorageOwner(),
  extra: { id?: string; parentId?: string | null; quote?: string } = {},
): Promise<DocumentComment> {
  const comment: DocumentComment = {
    id: extra.id ?? crypto.randomUUID(),
    documentId,
    authorName,
    body: body.trim(),
    resolved: false,
    createdAt: Date.now(),
    ...(extra.parentId ? { parentId: extra.parentId } : {}),
    ...(extra.quote ? { quote: extra.quote.slice(0, 500) } : {}),
  };
  const db = await openDb(scope);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(comment);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return comment;
}

export async function updateComment(comment: DocumentComment, scope = getStorageOwner()): Promise<void> {
  const db = await openDb(scope);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(comment);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteComments(ids: string[], scope = getStorageOwner()): Promise<void> {
  if (!ids.length) return;
  const db = await openDb(scope);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const id of ids) store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCommentsForDocument(documentId: string, scope = getStorageOwner()): Promise<void> {
  const comments = await listComments(documentId,scope);
  if (comments.length === 0) return;
  const db = await openDb(scope);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const c of comments) store.delete(c.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function replaceCommentsForDocument(
  documentId: string,
  comments: DocumentComment[],
  scope = getStorageOwner(),
): Promise<void> {
  await deleteCommentsForDocument(documentId,scope);
  if (comments.length === 0) return;
  const db = await openDb(scope);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const c of comments) store.put(c);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Comments brought in with an imported document (from Word), saved in one go on this device. */
export async function saveImportedComments(
  documentId: string,
  comments: Array<Omit<DocumentComment, 'documentId'>>,
  scope = getStorageOwner(),
): Promise<void> {
  if (!comments.length) return;
  const db = await openDb(scope);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const c of comments) {
      store.put({
        id: c.id, documentId, authorName: c.authorName.slice(0, 200) || 'Word user', body: c.body.trim().slice(0, 10000),
        resolved: Boolean(c.resolved), createdAt: Number.isFinite(c.createdAt) ? c.createdAt : Date.now(),
        ...(c.parentId ? { parentId: c.parentId } : {}), ...(c.quote ? { quote: c.quote.slice(0, 500) } : {}),
      } satisfies DocumentComment);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
