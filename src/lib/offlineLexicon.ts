/**
 * Saving the whole thesaurus and word catalogue on the device, so look-ups work with no
 * connection. The offline copy (sw.js) keeps every /lexicon/ file it serves; normally that is
 * only the letters already looked up. This fetches the rest, when the person asks, because
 * together they are about 16 MB, too much to download on a phone without asking.
 */
interface ManifestFile { path: string | null; bytes: number; kind: string }

export interface OfflineLexiconStatus { saved: number; total: number; bytes: number; savedBytes: number }

const KINDS = new Set(['thesaurus', 'catalog', 'subject-pack', 'words']);

/** The files to keep, from the shared language manifest. */
export async function offlineLexiconFiles(fetcher: typeof fetch = fetch): Promise<{ path: string; bytes: number }[]> {
  const res = await fetcher('/language/manifest.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('The list of language files could not be read.');
  const manifest = await res.json() as { artefacts?: ManifestFile[] };
  return (manifest.artefacts ?? []).filter((a) => a.path && KINDS.has(a.kind) && a.path.startsWith('/lexicon/')).map((a) => ({ path: a.path!, bytes: a.bytes }));
}

/** How many of the files are already on this device. */
export async function offlineLexiconStatus(files: { path: string; bytes: number }[], store: CacheStorage | undefined = globalThis.caches): Promise<OfflineLexiconStatus> {
  const total = files.length, bytes = files.reduce((n, f) => n + f.bytes, 0);
  if (!store) return { saved: 0, total, bytes, savedBytes: 0 };
  let saved = 0, savedBytes = 0;
  for (const f of files) if (await store.match(f.path, { ignoreVary: true })) { saved += 1; savedBytes += f.bytes; }
  return { saved, total, bytes, savedBytes };
}

/**
 * Fetches each missing file through the offline copy, which stores it. Stops at the first
 * failure and says which file, so a half-finished save is reported, not hidden.
 */
export async function saveLexiconOffline(files: { path: string; bytes: number }[], onProgress: (done: number, total: number) => void,
  store: CacheStorage | undefined = globalThis.caches, fetcher: typeof fetch = fetch, signal?: AbortSignal): Promise<void> {
  let done = 0;
  for (const f of files) {
    if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
    if (!store || !(await store.match(f.path, { ignoreVary: true }))) {
      const res = await fetcher(f.path, { signal });
      if (!res.ok) throw new Error(`Could not save ${f.path} (${res.status}).`);
      await res.arrayBuffer(); // read it all, so the offline copy has finished storing it
    }
    done += 1;
    onProgress(done, files.length);
  }
}

export const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`;
