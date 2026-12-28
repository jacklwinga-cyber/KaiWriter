import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Safari regression: after leaving a document, a write held over from that page could keep the
 * recovery store busy so reads never finished, and a presentation stayed on "Opening presentation…".
 */
describe('recovery store that never answers', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });

  it('a read gives up after a few seconds instead of waiting for ever', async () => {
    // A database whose transactions never complete, like one held by a page kept for the Back button.
    const stuckTx = { objectStore: () => ({ get: () => ({}) }), oncomplete: null, onerror: null, onabort: null };
    const db = { transaction: () => stuckTx, close: vi.fn(), onversionchange: null };
    vi.stubGlobal('indexedDB', {
      open: () => {
        const req: Record<string, unknown> = { result: db };
        setTimeout(() => (req.onsuccess as () => void)?.(), 0);
        return req;
      },
    });
    vi.useFakeTimers();
    const { spillGet, SPILL_READ_TIMEOUT_MS } = await import('../recoverySpill');
    let settled: string | null | undefined;
    void spillGet('kaiwriter-present-draft:x').then((v) => { settled = v; });
    await vi.advanceTimersByTimeAsync(SPILL_READ_TIMEOUT_MS - 100);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(settled).toBeNull();
  });

  it('lets go of its connection when the page is hidden', async () => {
    const db = { transaction: () => ({ objectStore: () => ({ get: () => ({ result: 'saved' }) }), set oncomplete(f: () => void) { setTimeout(f, 0); } }), close: vi.fn(), onversionchange: null };
    let opens = 0;
    vi.stubGlobal('indexedDB', { open: () => { opens++; const req: Record<string, unknown> = { result: db }; setTimeout(() => (req.onsuccess as () => void)?.(), 0); return req; } });
    const { spillGet } = await import('../recoverySpill');
    expect(await spillGet('a')).toBe('saved');
    window.dispatchEvent(new Event('pagehide'));
    await Promise.resolve(); await Promise.resolve();
    expect(db.close).toHaveBeenCalled();
    expect(await spillGet('a')).toBe('saved');
    expect(opens).toBe(2);
  });

  it('clearing a copy that was never written makes no write (most saves fit in localStorage)', async () => {
    const modes: string[] = [];
    const store: Record<string, string> = { 'old-big-copy': '{}' };
    const db = {
      transaction: (_: string, mode: string) => {
        modes.push(mode);
        const tx: Record<string, unknown> = {};
        tx.objectStore = () => ({
          getAllKeys: () => ({ result: Object.keys(store) }),
          get: (k: string) => ({ result: store[k] }),
          put: (v: string, k: string) => { store[k] = v; return {}; },
          delete: (k: string) => { delete store[k]; return {}; },
        });
        setTimeout(() => (tx.oncomplete as () => void)?.(), 0);
        return tx;
      },
      close: vi.fn(), onversionchange: null,
    };
    vi.stubGlobal('indexedDB', { open: () => { const req: Record<string, unknown> = { result: db }; setTimeout(() => (req.onsuccess as () => void)?.(), 0); return req; } });
    const { spillDelete, spillPut } = await import('../recoverySpill');
    await spillDelete('never-written');
    await spillDelete('never-written');
    expect(modes.filter((m) => m === 'readwrite')).toEqual([]);
    await spillDelete('old-big-copy');
    expect(store).toEqual({});
    await spillPut('new', 'x');
    await spillDelete('new');
    expect(modes.filter((m) => m === 'readwrite').length).toBe(3);
  });
});
