import type { FormWorkerRequest } from './kaiDocsForms.worker';
import { FORM_MAX_BYTES, FORM_WORKER_TIMEOUT_MS } from '../../packages/kaidocs-engine/src/forms/limits';
import type { FormApplyResult, FormDiscoverResult, FormFillPlan, AuthoringDocument, AuthorApplyResult, AuthoringSource } from '../../packages/kaidocs-engine/src';

type Response = { ok: true; result: FormDiscoverResult | FormApplyResult | AuthoringSource | AuthorApplyResult } | { ok: false; message: string };
async function run<T>(file: File, signal: AbortSignal, build: (bytes: Uint8Array) => FormWorkerRequest): Promise<T> {
  if (file.size === 0 || file.size > FORM_MAX_BYTES) throw new Error('Choose a PDF up to 25 MiB.');
  const buffer = await file.arrayBuffer();
  signal.throwIfAborted();
  const worker = new Worker(new URL('./kaiDocsForms.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<T>((resolve, reject) => {
    let done = false;
    const finish = (error?: Error, result?: T) => {
      if (done) return;
      done = true;
      clearTimeout(deadline);
      signal.removeEventListener('abort', cancel);
      worker.terminate();
      if (error) reject(error); else resolve(result as T);
    };
    const cancel = () => finish(new DOMException('Cancelled', 'AbortError'));
    const deadline = setTimeout(() => finish(new Error('Form processing timed out. Nothing was saved.')), FORM_WORKER_TIMEOUT_MS);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = (e: MessageEvent<Response>) => e.data.ok ? finish(undefined, e.data.result as T) : finish(new Error(e.data.message));
    worker.onerror = () => finish(new Error('The PDF form could not be processed. Nothing was saved.'));
    worker.onmessageerror = () => finish(new Error('The PDF form result could not be read. Nothing was saved.'));
    try { worker.postMessage(build(new Uint8Array(buffer)), [buffer]); } catch { finish(new Error('Unable to start local PDF processing. Nothing was saved.')); }
  });
}
export const discoverPdfForm = (file: File, signal: AbortSignal) => run<FormDiscoverResult>(file, signal, bytes => ({ kind: 'discover', bytes }));
export const fillPdfForm = (file: File, plan: FormFillPlan, signal: AbortSignal) => run<FormApplyResult>(file, signal, bytes => ({ kind: 'fill', bytes, plan }));

export const discoverPdfDesign = (file: File, signal: AbortSignal) => run<AuthoringSource>(file, signal, bytes => ({ kind: 'design', bytes }));
export const authorPdfForm = (file: File, document: AuthoringDocument, signal: AbortSignal) => run<AuthorApplyResult>(file, signal, bytes => ({ kind: 'author', bytes, document }));
