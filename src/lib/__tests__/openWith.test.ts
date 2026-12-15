import { describe, expect, it, vi } from 'vitest';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { File as NodeFile } from 'node:buffer';

type Form = { getAll: (k: string) => unknown[]; get: (k: string) => unknown };
const form = (fields: Record<string, unknown>): Form => ({ getAll: (k) => (k in fields ? [fields[k]] : []), get: (k) => fields[k] ?? null });
import { serviceWorkerSource } from '../../../offlinePlugin';

function worker() {
  const handlers: Record<string, (event: Record<string, unknown>) => void> = {};
  const store = new Map<string, Response>();
  const box = {
    keys: async () => [...store.keys()],
    delete: async (k: string) => store.delete(k),
    put: async (k: string, r: Response) => void store.set(k, r),
    match: async (k: string) => store.get(k),
    addAll: vi.fn(async () => {}),
  };
  const self = { location: { origin: 'https://writer.test' }, addEventListener: (t: string, h: (typeof handlers)[string]) => { handlers[t] = h; }, skipWaiting: vi.fn(), clients: { claim: vi.fn(), matchAll: vi.fn(async () => []) } };
  runInNewContext(serviceWorkerSource('kaiwriter-app-x', ['/index.html']), { self, URL, Response, crypto, setTimeout, clearTimeout, caches: { open: async () => box, keys: async () => [], delete: async () => true, match: async () => undefined } });
  const post = async (body: Form) => {
    let reply: Promise<Response> | undefined;
    handlers.fetch({ request: { method: 'POST', mode: 'navigate', url: 'https://writer.test/share-target', formData: async () => body }, respondWith: (p: Promise<Response>) => { reply = p; } });
    return reply!;
  };
  return { post, store };
}

describe('Open with KaiWriter and the share sheet', () => {
  it('keeps a shared file for the app and opens the dashboard', async () => {
    const w = worker();
    const res = await w.post(form({ files: new NodeFile(['hello'], 'Report.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }) }));
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('https://writer.test/app?shared=1');
    const saved = w.store.get('/shared/file')!;
    expect(decodeURIComponent(saved.headers.get('x-kw-name')!)).toBe('Report.docx');
    expect(await saved.text()).toBe('hello');
  });
  it('turns shared text or a link into a text file', async () => {
    const w = worker();
    await w.post(form({ title: 'Idea', url: 'https://example.com' }));
    const saved = w.store.get('/shared/file')!;
    expect(decodeURIComponent(saved.headers.get('x-kw-name')!)).toBe('Shared text.txt');
    expect(await saved.text()).toBe('Idea\nhttps://example.com');
  });
  it('declares the installed app as a handler for documents and PDFs', () => {
    const m = JSON.parse(readFileSync(resolve('public/manifest.webmanifest'), 'utf8'));
    const exts = m.file_handlers.flatMap((h: { accept: Record<string, string[]> }) => Object.values(h.accept).flat());
    for (const e of ['.docx', '.doc', '.odt', '.rtf', '.txt', '.md', '.pdf', '.epub']) expect(exts).toContain(e);
    expect(m.share_target.action).toBe('/share-target');
    expect(m.share_target.params.files[0].accept).toContain('application/pdf');
    expect(m.launch_handler.client_mode).toContain('focus-existing');
    expect(m.shortcuts.length).toBeGreaterThanOrEqual(4);
  });
});
