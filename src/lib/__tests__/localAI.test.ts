import { describe, expect, it } from 'vitest';
import { detectDeviceCapabilities, describeCapabilities, type DeviceCapabilities } from '../localAI/capabilities';
import { MODEL_CANDIDATES, isApproved, meetsQualityBar, whyNotApproved, assessFitness, type ModelCandidate } from '../localAI/modelCatalog';
import { downloadModel, isInstalled, removeModel, MODEL_CACHE } from '../localAI/modelStore';
import { chooseEngine } from '../localAI/engineChoice';

const strong: DeviceCapabilities = { webgpu: true, wasmSimd: true, threads: true, cores: 8, memoryGB: 8, storageFreeMB: 50000, mobile: false, browserProofreader: false };

function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const storage = {
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        async put(url: string, response: Response) { store.set(url, response); },
        async match(url: string) { return store.get(url); },
        async delete(url: string) { return store.delete(url); },
      };
    },
  } as unknown as CacheStorage;
  return { storage, stores };
}
const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
async function sha(text: string) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytesOf(text))), (b) => b.toString(16).padStart(2, '0')).join(''); }
async function approvedModel(): Promise<ModelCandidate> {
  return { id: 'test', name: 'Test', source: 'org/test', licence: 'MIT', commercialUseAllowed: true, runtime: 'onnx-wasm', downloadMB: 1, memoryMB: 10,
    measured: { heldOutFixed: 0.9, correctChanged: 1, correctSentences: 88, msPerSentence: 5 },
    files: [{ path: 'a.onnx', bytes: 5, sha256: await sha('model') }, { path: 'b.json', bytes: 2, sha256: await sha('{}') }] };
}

describe('device capabilities', () => {
  it('reads what the browser exposes and never needs the network', async () => {
    const caps = await detectDeviceCapabilities({
      navigator: { gpu: { requestAdapter: async () => ({}) }, hardwareConcurrency: 8, deviceMemory: 4, userAgent: 'Mozilla/5.0 (Macintosh)', storage: { estimate: async () => ({ quota: 2e9, usage: 5e8 }) } as StorageManager },
      WebAssembly, crossOriginIsolated: false, SharedArrayBuffer,
    });
    expect(caps).toEqual({ webgpu: true, wasmSimd: true, threads: false, cores: 8, memoryGB: 4, storageFreeMB: 1500, mobile: false, browserProofreader: false });
  });
  it('degrades to "unknown" rather than failing', async () => {
    const caps = await detectDeviceCapabilities({ navigator: { gpu: { requestAdapter: async () => { throw new Error('blocked'); } }, userAgent: 'iPhone' } });
    expect(caps).toMatchObject({ webgpu: false, wasmSimd: false, cores: null, memoryGB: null, storageFreeMB: null, mobile: true });
    expect(describeCapabilities(caps).join(' ')).toContain('cannot run here');
  });
});

describe('model catalogue', () => {
  it('approves no model today: every candidate changes too many correct sentences', () => {
    expect(MODEL_CANDIDATES.length).toBeGreaterThanOrEqual(3);
    for (const model of MODEL_CANDIDATES) {
      expect(isApproved(model)).toBe(false);
      expect(whyNotApproved(model).length).toBeGreaterThan(0);
    }
  });
  it('the bar is 2% of correct sentences changed, plus a commercial licence and checksums', async () => {
    const model = await approvedModel();
    expect(isApproved(model)).toBe(true);
    expect(meetsQualityBar({ ...model, measured: { ...model.measured, correctChanged: 2 } })).toBe(false);
    expect(isApproved({ ...model, commercialUseAllowed: false, licence: 'CC-BY-NC-4.0' })).toBe(false);
    expect(whyNotApproved({ ...model, commercialUseAllowed: false, licence: 'CC-BY-NC-4.0' })[0]).toContain('restricts commercial use');
    expect(isApproved({ ...model, files: [] })).toBe(false);
  });
  it('says why a device cannot run a model', async () => {
    const model = { ...(await approvedModel()), downloadMB: 400, memoryMB: 1300, runtime: 'onnx-webgpu' as const };
    expect(assessFitness(model, strong)).toEqual({ canRun: true, reasons: [] });
    const phone = assessFitness(model, { ...strong, webgpu: false, memoryGB: 1, storageFreeMB: 300, mobile: true });
    expect(phone.canRun).toBe(false);
    expect(phone.reasons).toHaveLength(4);
  });
});

describe('model downloads', () => {
  it('refuses a model that is not approved, without any request', async () => {
    let requests = 0;
    await expect(downloadModel(MODEL_CANDIDATES[0], { fetch: (async () => { requests++; return new Response(''); }) as typeof fetch, caches: fakeCaches().storage })).rejects.toThrow(/quality and licence/);
    expect(requests).toBe(0);
  });
  it('stores verified files, reports progress, and removes them', async () => {
    const model = await approvedModel();
    const { storage, stores } = fakeCaches();
    const urls: string[] = [];
    const progress: number[] = [];
    const fetcher = (async (url: string) => { urls.push(url); return new Response(url.endsWith('a.onnx') ? 'model' : '{}'); }) as unknown as typeof fetch;
    await downloadModel(model, { fetch: fetcher, caches: storage, onProgress: (done) => progress.push(done) });
    expect(urls).toEqual(['https://huggingface.co/org/test/resolve/main/a.onnx', 'https://huggingface.co/org/test/resolve/main/b.json']);
    expect(progress).toEqual([5, 7]);
    expect(await isInstalled(model, { caches: storage })).toBe(true);
    await removeModel(model, { caches: storage });
    expect(await isInstalled(model, { caches: storage })).toBe(false);
    expect(stores.get(MODEL_CACHE)!.size).toBe(0);
  });
  it('a file that fails its checksum leaves nothing behind', async () => {
    const model = await approvedModel();
    const { storage, stores } = fakeCaches();
    const fetcher = (async (url: string) => new Response(url.endsWith('a.onnx') ? 'model' : '[]')) as unknown as typeof fetch;
    await expect(downloadModel(model, { fetch: fetcher, caches: storage })).rejects.toThrow(/checksum/);
    expect(stores.get(MODEL_CACHE)!.size).toBe(0);
    expect(await isInstalled(model, { caches: storage })).toBe(false);
  });
  it('a failed request or a wrong size keeps nothing', async () => {
    const model = await approvedModel();
    const { storage } = fakeCaches();
    await expect(downloadModel(model, { fetch: (async () => new Response('', { status: 503 })) as unknown as typeof fetch, caches: storage })).rejects.toThrow(/503/);
    await expect(downloadModel(model, { fetch: (async () => new Response('too long for this')) as unknown as typeof fetch, caches: storage })).rejects.toThrow(/wrong size/);
  });
});

describe('engine choice and fallback', () => {
  it('spelling and grammar always use the rules, even with a model or online AI available', () => {
    for (const task of ['proofread', 'spelling', 'grammar'] as const) {
      expect(chooseEngine({ task, localModelReady: true, onlineAllowed: true, onlineReachable: true })).toEqual({ engine: 'rules', sendsText: false });
    }
  });
  it('rewrites prefer a local model, then online AI the user allowed, then the rules', () => {
    expect(chooseEngine({ task: 'rewrite', localModelReady: true, onlineAllowed: true, onlineReachable: true }).engine).toBe('local-model');
    expect(chooseEngine({ task: 'rewrite', localModelReady: false, onlineAllowed: true, onlineReachable: true })).toEqual({ engine: 'online', sendsText: true });
    const off = chooseEngine({ task: 'summarise', localModelReady: false, onlineAllowed: false, onlineReachable: true });
    expect(off.engine).toBe('rules'); expect(off.sendsText).toBe(false); expect(off.note).toContain('off');
    expect(chooseEngine({ task: 'rewrite', localModelReady: false, onlineAllowed: true, onlineReachable: false }).note).toContain('unavailable');
  });
});
