/** Saving the thesaurus and word catalogue for offline use: only missing files are fetched, failures are reported. */
import { describe, expect, it, vi } from 'vitest';
import { megabytes, offlineLexiconFiles, offlineLexiconStatus, saveLexiconOffline } from '../offlineLexicon';

const manifest = { artefacts: [
  { kind: 'engine', path: null, bytes: 10 },
  { kind: 'rules', path: '/language/kaiproofread-rules.json', bytes: 5 },
  { kind: 'thesaurus', path: '/lexicon/thesaurus/a.json', bytes: 2_000_000 },
  { kind: 'thesaurus', path: '/lexicon/thesaurus/b.json', bytes: 1_000_000 },
  { kind: 'catalog', path: '/lexicon/catalog/a.tsv', bytes: 300_000 },
] };
const store = (have: string[]) => ({ match: vi.fn(async (p: string) => (have.includes(p) ? new Response('x') : undefined)) }) as unknown as CacheStorage;

describe('offline word data', () => {
  it('lists the word files from the language manifest, not the engine or rules', async () => {
    const files = await offlineLexiconFiles((async () => new Response(JSON.stringify(manifest))) as typeof fetch);
    expect(files.map((f) => f.path)).toEqual(['/lexicon/thesaurus/a.json', '/lexicon/thesaurus/b.json', '/lexicon/catalog/a.tsv']);
  });
  it('counts what is already saved', async () => {
    const files = await offlineLexiconFiles((async () => new Response(JSON.stringify(manifest))) as typeof fetch);
    expect(await offlineLexiconStatus(files, store(['/lexicon/thesaurus/a.json']))).toEqual({ saved: 1, total: 3, bytes: 3_300_000, savedBytes: 2_000_000 });
    expect(megabytes(3_300_000)).toBe('3.3 MB');
  });
  it('fetches only the missing files and reports progress', async () => {
    const files = [{ path: '/lexicon/thesaurus/a.json', bytes: 1 }, { path: '/lexicon/thesaurus/b.json', bytes: 1 }];
    const fetcher = vi.fn(async () => new Response('{}'));
    const progress: number[] = [];
    await saveLexiconOffline(files, (done) => progress.push(done), store(['/lexicon/thesaurus/a.json']), fetcher as unknown as typeof fetch);
    expect(fetcher.mock.calls.map((c) => (c as unknown[])[0])).toEqual(['/lexicon/thesaurus/b.json']);
    expect(progress).toEqual([1, 2]);
  });
  it('stops and says which file failed', async () => {
    const files = [{ path: '/lexicon/thesaurus/a.json', bytes: 1 }];
    await expect(saveLexiconOffline(files, () => {}, store([]), (async () => new Response('', { status: 503 })) as typeof fetch)).rejects.toThrow('/lexicon/thesaurus/a.json (503)');
  });
});
