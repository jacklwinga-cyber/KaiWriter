/**
 * Optional on-device model downloads. Nothing here runs by itself: a download starts only from an
 * explicit user action, only for an approved catalogue entry, and every file is checked against its
 * published SHA-256 before it is kept. Files live in Cache Storage under one cache, so removing a
 * model frees its space, and a failed or cancelled download leaves nothing behind.
 */
import { isApproved, type ModelCandidate } from './modelCatalog';

export const MODEL_CACHE = 'kaiwriter-local-models-v1';
const BASE = 'https://huggingface.co/';

export interface StoreDeps {
  fetch?: typeof fetch;
  caches?: CacheStorage;
  digest?: (bytes: ArrayBuffer) => Promise<ArrayBuffer>;
}

const fileUrl = (m: ModelCandidate, path: string) => `${BASE}${m.source}/resolve/main/${path}`;
const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

export async function downloadModel(m: ModelCandidate, { onProgress, signal, ...deps }: StoreDeps & { onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {}): Promise<void> {
  if (!isApproved(m)) throw new Error('This model has not passed KaiWriter’s quality and licence checks, so it cannot be downloaded.');
  const doFetch = deps.fetch ?? fetch, storage = deps.caches ?? caches;
  const digest = deps.digest ?? ((bytes: ArrayBuffer) => crypto.subtle.digest('SHA-256', bytes));
  const cache = await storage.open(MODEL_CACHE);
  const total = m.files.reduce((sum, f) => sum + f.bytes, 0);
  let done = 0;
  const kept: string[] = [];
  try {
    for (const file of m.files) {
      const url = fileUrl(m, file.path);
      const response = await doFetch(url, { signal, redirect: 'follow' });
      if (!response.ok) throw new Error(`The download failed (${response.status}). Nothing was kept.`);
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== file.bytes) throw new Error('The downloaded file has the wrong size. Nothing was kept.');
      if (hex(await digest(bytes)) !== file.sha256) throw new Error('The downloaded file did not match its checksum. Nothing was kept.');
      await cache.put(url, new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.byteLength) } }));
      kept.push(url);
      done += file.bytes;
      onProgress?.(done, total);
    }
  } catch (error) {
    for (const url of kept) await cache.delete(url);
    if (signal?.aborted) throw new Error('Download cancelled. Nothing was kept.', { cause: error });
    throw error instanceof Error ? error : new Error('The download failed. Nothing was kept.', { cause: error });
  }
}

/** True only when every file of the model is stored. */
export async function isInstalled(m: ModelCandidate, deps: StoreDeps = {}): Promise<boolean> {
  if (m.files.length === 0) return false;
  try {
    const cache = await (deps.caches ?? caches).open(MODEL_CACHE);
    for (const file of m.files) if (!(await cache.match(fileUrl(m, file.path)))) return false;
    return true;
  } catch { return false; }
}

export async function removeModel(m: ModelCandidate, deps: StoreDeps = {}): Promise<void> {
  const cache = await (deps.caches ?? caches).open(MODEL_CACHE);
  for (const file of m.files) await cache.delete(fileUrl(m, file.path));
}
