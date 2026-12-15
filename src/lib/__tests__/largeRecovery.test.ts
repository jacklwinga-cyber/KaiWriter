import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setStorageOwner } from '../idb';
import { clearRecoverySnapshot, findNewerRecovery, loadRecoverySnapshot, saveRecoverySnapshot } from '../recoveryStore';
import { clearRecoveryDraft, readRecoveryDraft, readRecoveryDraftAsync, writeRecoveryDraft } from '../design/projects';
import { newDesign } from '../design/model';
import { spillGet } from '../recoverySpill';
import { storageUseFrom, formatBytes } from '../scopedLocal';

const flush = () => new Promise((r) => setTimeout(r, 30));
/** localStorage that refuses any value over `limit` characters, like a full or capped browser store. */
function capLocalStorage(limit: number) {
  const real = Storage.prototype.setItem;
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
    if (v.length > limit) throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    return real.call(this, k, v);
  });
}

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); setStorageOwner('guest'); });

describe('crash recovery for documents too large for localStorage', () => {
  it('keeps the snapshot in IndexedDB and offers it on reopen', async () => {
    setStorageOwner('cloud:big-' + crypto.randomUUID());
    capLocalStorage(10_000);
    const content = JSON.stringify({ root: 'x'.repeat(50_000) });
    saveRecoverySnapshot({ documentId: 'big', name: 'Long report', content, savedAt: 0, snapshotAt: Date.now() });
    await flush();
    expect(loadRecoverySnapshot('big')).toBeNull(); // not in localStorage…
    const snap = await findNewerRecovery('big', 0, 'older saved content'); // …but still recovered
    expect(snap?.content).toBe(content);
    expect(snap?.name).toBe('Long report');
    // Once a save matching that content finishes, the overflow copy is cleared.
    clearRecoverySnapshot('big', undefined, 'something else');
    await flush();
    expect(await findNewerRecovery('big', 0, 'older')).not.toBeNull();
    clearRecoverySnapshot('big', undefined, content);
    await flush();
    expect(await findNewerRecovery('big', 0, 'older')).toBeNull();
  });

  it('small snapshots still use localStorage and clear any older overflow copy', async () => {
    setStorageOwner('cloud:small-' + crypto.randomUUID());
    const cap = capLocalStorage(100);
    saveRecoverySnapshot({ documentId: 'd', name: 'D', content: 'y'.repeat(500), savedAt: 0, snapshotAt: 1 });
    await flush();
    cap.mockRestore();
    saveRecoverySnapshot({ documentId: 'd', name: 'D', content: 'short', savedAt: 0, snapshotAt: 2 });
    await flush();
    expect(loadRecoverySnapshot('d')?.content).toBe('short');
    expect((await findNewerRecovery('d', 0, 'other'))?.content).toBe('short');
  });
});

describe('KaiStudio recovery drafts over 3 MB', () => {
  it('are kept in IndexedDB instead of being dropped', async () => {
    setStorageOwner('cloud:art-' + crypto.randomUUID());
    const d = newDesign('Huge scene');
    const big = { ...d, description: 'z'.repeat(3_100_000) } as typeof d;
    expect(writeRecoveryDraft(big, 1000)).toBe(true);
    await flush();
    expect(readRecoveryDraft()).toBeNull();
    const back = await readRecoveryDraftAsync();
    expect(back?.design.id).toBe(d.id);
    expect(back?.savedAt).toBe(1000);
    clearRecoveryDraft(500); // an older save does not clear a newer draft
    await flush();
    expect(await readRecoveryDraftAsync()).not.toBeNull();
    clearRecoveryDraft(1000);
    await flush();
    expect(await readRecoveryDraftAsync()).toBeNull();
    expect(await spillGet(`kaiwriter-kaistudio-recovery:${'x'}`)).toBeNull();
  });
});

describe('storage use warning', () => {
  it('reports levels and formats sizes', () => {
    expect(storageUseFrom(undefined, 100)).toBeNull();
    expect(storageUseFrom(10, 0)).toBeNull();
    expect(storageUseFrom(50, 100)?.level).toBe('ok');
    expect(storageUseFrom(85, 100)?.level).toBe('high');
    expect(storageUseFrom(99, 100)?.level).toBe('critical');
    expect(formatBytes(2_500_000)).toBe('2.5 MB');
    expect(formatBytes(3_200_000_000)).toBe('3.2 GB');
  });
});
