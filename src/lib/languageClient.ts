/**
 * One background language worker for the whole app, started on the first check and kept while it
 * is in use. Each request has an id; replies are routed back to it. A request that stops making
 * progress for 30 s ends the worker (it may be stuck), and a fresh one starts on the next request.
 * After 5 minutes with nothing to do, the worker is closed to free its memory.
 */
import { loadCorrectionMemory } from './correctionMemory';
import type { LanguageReply, LanguageRequest } from './languageService';

type Outgoing = Omit<Extract<LanguageRequest, { op: 'spell' }>, 'id'> | Omit<Extract<LanguageRequest, { op: 'document' }>, 'id'>;
type Pending = { onReply: (reply: LanguageReply) => void; fail: (err: Error) => void; timer: ReturnType<typeof setTimeout> };
const STALL_MS = 30_000, IDLE_MS = 5 * 60_000;
let worker: Worker | null = null;
let nextId = 1;
let idle: ReturnType<typeof setTimeout> | undefined;
const pending = new Map<number, Pending>();

export const languageWorkerAvailable = () => typeof Worker !== 'undefined';

function stop(reason: string) {
  worker?.terminate(); worker = null;
  for (const [id, p] of pending) { clearTimeout(p.timer); pending.delete(id); p.fail(new Error(reason)); }
}

function ensureWorker(): Worker {
  clearTimeout(idle);
  if (!worker) {
    worker = new Worker(new URL('./language.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<LanguageReply>) => pending.get(event.data.id)?.onReply(event.data);
    worker.onerror = () => stop('The offline writing check could not start.');
  }
  return worker;
}

function scheduleIdle() {
  clearTimeout(idle);
  if (!pending.size) idle = setTimeout(() => { if (!pending.size) stop('closed'); }, IDLE_MS);
}

/**
 * Send a request and receive each reply through `onReply` until it returns true (finished).
 * Rejects on an error reply, a stall, or when `signal` aborts (the worker is told to stop).
 */
export function languageRequest(req: Outgoing, onReply: (reply: LanguageReply) => boolean, signal?: AbortSignal): Promise<void> {
  const id = nextId++;
  const w = ensureWorker();
  return new Promise<void>((resolve, reject) => {
    const finish = (err?: Error) => {
      const p = pending.get(id); if (!p) return;
      clearTimeout(p.timer); pending.delete(id); signal?.removeEventListener('abort', abort); scheduleIdle();
      if (err) reject(err); else resolve();
    };
    const stall = () => setTimeout(() => stop('The writing check took too long. Try again, or check a shorter passage.'), STALL_MS);
    const abort = () => { w.postMessage({ id, op: 'cancel' }); finish(new DOMException('The check was cancelled.', 'AbortError')); };
    if (signal?.aborted) { reject(new DOMException('The check was cancelled.', 'AbortError')); scheduleIdle(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    pending.set(id, {
      timer: stall(),
      fail: (err) => { signal?.removeEventListener('abort', abort); reject(err); },
      onReply: (reply) => {
        const p = pending.get(id); if (!p) return;
        if ('error' in reply) { finish(new Error(reply.error)); return; }
        clearTimeout(p.timer); p.timer = stall();
        if (onReply(reply)) finish();
      },
    });
    const memory=loadCorrectionMemory();
    // The snapshot goes only to the local Web Worker, never to online
    // proofreading or an external provider. Respect the current opt-out.
    w.postMessage({ ...req, id, rememberedCorrections: memory.learn?
      memory.choices.map(({typo,word,last})=>({typo,word,last})):[] });
  });
}
