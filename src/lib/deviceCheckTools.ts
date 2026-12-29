/** The device check's tools in the browser: KaiWriter's real storage, proofreading and backup. */
import type { CheckTools } from './deviceCheck';
import type { WritingIssue } from './writingAssist';
import { loadProofContext } from './offlineProofreading';
import { languageRequest, languageWorkerAvailable } from './languageClient';
import { openDb } from './idb';
import { createWorkspaceBackupFile, parseBackupText } from './workspaceBackup';
import { canShareFiles } from './sendExport/shareFiles';

async function check(text: string, accepted: string[]): Promise<WritingIssue[]> {
  // The person's own settings, but a fixed word list, so the result does not depend on (and
  // never changes) their personal dictionary.
  const ctx = { ...loadProofContext('en-GB', true), addons: [], accepted };
  const out: WritingIssue[] = [];
  if (!languageWorkerAvailable()) {
    const { handleLanguageRequest } = await import('./languageService');
    await handleLanguageRequest({ id: 1, op: 'document', text, ctx }, (r) => { if ('issues' in r) out.push(...r.issues); });
    return out;
  }
  await languageRequest({ op: 'document', text, ctx }, (reply) => { if ('issues' in reply) out.push(...reply.issues); return 'done' in reply; });
  return out;
}

async function storage(): Promise<boolean> {
  // A separate scope, so the test never touches the person's documents.
  const db = await openDb('device-check');
  const id = `device-check-${Date.now()}`;
  const tx = (mode: IDBTransactionMode) => db.transaction('documents', mode).objectStore('documents');
  const done = (r: IDBRequest) => new Promise<unknown>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  await done(tx('readwrite').put({ id, content: 'device check' }));
  const back = (await done(tx('readonly').get(id))) as { content?: string } | undefined;
  await done(tx('readwrite').delete(id));
  return back?.content === 'device check';
}

async function persistence() {
  const s = navigator.storage;
  const persisted = s?.persisted ? await s.persisted() : null;
  const est = s?.estimate ? await s.estimate() : null;
  const freeMb = est?.quota !== undefined ? Math.max(0, Math.round(((est.quota ?? 0) - (est.usage ?? 0)) / 1_048_576)) : null;
  return { persisted, freeMb };
}

async function offline() {
  const worker = !!navigator.serviceWorker?.controller;
  const appFiles = typeof caches !== 'undefined' && !!(await caches.match('/index.html', { ignoreVary: true }).catch(() => undefined));
  return { worker, appFiles };
}

async function photo() {
  // A small photograph drawn on this device, encoded as a JPEG, then decoded and saved again.
  const c = document.createElement('canvas'); c.width = 640; c.height = 480;
  const g = c.getContext('2d')!; const grad = g.createLinearGradient(0, 0, 640, 480); grad.addColorStop(0, '#2b6cb0'); grad.addColorStop(1, '#f6ad55'); g.fillStyle = grad; g.fillRect(0, 0, 640, 480);
  const jpeg = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This device could not make a JPEG.'))), 'image/jpeg', 0.85));
  const bitmap = await createImageBitmap(jpeg);
  try {
    const out = document.createElement('canvas'); out.width = bitmap.width; out.height = bitmap.height; out.getContext('2d')!.drawImage(bitmap, 0, 0);
    const again = await new Promise<Blob | null>((ok) => out.toBlob(ok, 'image/jpeg', 0.85));
    return { width: bitmap.width, height: bitmap.height, bytes: again?.size ?? 0 };
  } finally { bitmap.close(); }
}

async function backup() {
  const { file } = await createWorkspaceBackupFile();
  const parsed = parseBackupText(await file.text());
  return { documents: Array.isArray(parsed.documents) ? parsed.documents.length : 0, bytes: file.size };
}

export const browserCheckTools: CheckTools = {
  check, storage, persistence, offline, photo, backup,
  canShare: () => { try { return canShareFiles([new File(['x'], 'check.pdf', { type: 'application/pdf' })]); } catch { return false; } },
};
