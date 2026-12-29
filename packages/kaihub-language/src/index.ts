/**
 * KaiHub language platform (KaiHub brief, section 14).
 *
 * One manifest, published at https://kaiwriter.kainoter.com/language/manifest.json, says which
 * version of each shared language resource is current (the KaiProofread engine and rules, the
 * KaiLexicon word list, thesaurus and subject packs, the KaiKeys keyboard pack) and which files
 * each platform should use within its memory limits. Apps use `planUpdate` and `applyUpdate` to
 * move to a new release in a controlled way:
 *
 * - nothing is installed unless every file matches its published size and SHA-256;
 * - files are staged first and switched in one step, so a failed update leaves the old release;
 * - the previous release is kept so `rollback` can return to it;
 * - an app that is too old for a release, or an unknown manifest format, is refused, not guessed;
 * - requests carry no cookies, user identifiers or query strings, and nothing typed is ever sent.
 *
 * Personal dictionaries and learned words are never part of a release. Moving them between apps
 * needs the person's explicit choice (see docs/KAIHUB_LANGUAGE_PLATFORM.md).
 */

export const MANIFEST_FORMAT = 'kaihub-language-manifest';
export const MANIFEST_VERSION = 1;

export const PLATFORMS = ['web', 'desktop', 'server', 'ios', 'macos', 'android'] as const;
export type Platform = (typeof PLATFORMS)[number];

export type ArtefactKind = 'engine' | 'rules' | 'words' | 'thesaurus' | 'subject-pack' | 'keyboard-pack' | 'benchmark' | 'contract' | 'catalog';

export interface Artefact {
  id: string;
  kind: ArtefactKind;
  /** Path under the manifest's site (e.g. /lexicon/keyboard/words-en.txt), or null when the file
   *  lives in another repository and is shipped inside that app (see `source`). */
  path: string | null;
  bytes: number;
  sha256: string;
  /** Loaded only when a feature needs it (e.g. one thesaurus letter). */
  onDemand?: boolean;
  /** Where the file is built, for files that are not served from the manifest's site. */
  source?: { repository: string; path: string };
}

export interface PlatformTarget {
  artefacts: string[];
  /** Largest total download this platform should take up front, in bytes. */
  budgetBytes: number;
  note: string;
}

export interface Manifest {
  format: typeof MANIFEST_FORMAT;
  version: typeof MANIFEST_VERSION;
  release: string;
  built: string;
  components: Record<string, { version: string; source: string }>;
  artefacts: Artefact[];
  platforms: Record<Platform, PlatformTarget>;
  /** Oldest app version that understands this release, per app id. */
  minimumApp?: Record<string, string>;
}

const SHA = /^[0-9a-f]{64}$/;
const SEMVER = /^\d+\.\d+\.\d+$/;

export class ManifestError extends Error {}

/** Checks a downloaded manifest. Throws a ManifestError with a plain reason; never guesses. */
export function validateManifest(value: unknown): Manifest {
  const m = value as Manifest;
  if (!m || typeof m !== 'object' || m.format !== MANIFEST_FORMAT) throw new ManifestError('This is not a KaiHub language manifest.');
  if (typeof m.version !== 'number' || m.version > MANIFEST_VERSION) throw new ManifestError('This language update was made for a newer app. Update the app first.');
  if (m.version !== MANIFEST_VERSION) throw new ManifestError('Unsupported language manifest version.');
  if (typeof m.release !== 'string' || !SEMVER.test(m.release)) throw new ManifestError('The language release has no valid version.');
  if (!Array.isArray(m.artefacts) || !m.platforms || typeof m.platforms !== 'object') throw new ManifestError('The language manifest is incomplete.');
  const ids = new Set<string>();
  for (const a of m.artefacts) {
    if (!a || typeof a.id !== 'string' || ids.has(a.id)) throw new ManifestError('The language manifest lists a file twice or without a name.');
    ids.add(a.id);
    if (!SHA.test(a.sha256) || !Number.isInteger(a.bytes) || a.bytes < 0) throw new ManifestError(`The language file ${a.id} has no valid checksum.`);
    if (a.path !== null && (typeof a.path !== 'string' || !/^\/[A-Za-z0-9/_.-]+$/.test(a.path) || a.path.includes('..'))) throw new ManifestError(`The language file ${a.id} has an unsafe path.`);
  }
  for (const platform of PLATFORMS) {
    const target = m.platforms[platform];
    if (!target || !Array.isArray(target.artefacts)) throw new ManifestError(`The language manifest has no files for ${platform}.`);
    for (const id of target.artefacts) if (!ids.has(id)) throw new ManifestError(`The ${platform} files name an unknown file ${id}.`);
  }
  return m;
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

export function artefactsFor(manifest: Manifest, platform: Platform): Artefact[] {
  const byId = new Map(manifest.artefacts.map((a) => [a.id, a]));
  return manifest.platforms[platform].artefacts.map((id) => byId.get(id)!);
}

/** What an app has installed: the release and the checksum of each file it holds. */
export interface InstalledState { release: string; files: Record<string, string> }

export interface UpdatePolicy {
  /** The person allowed automatic language updates. When false, an available update is offered, not applied. */
  automatic: boolean;
}

export type UpdatePlan =
  | { action: 'none'; reason: string }
  | { action: 'blocked'; reason: string }
  | { action: 'ask' | 'update'; release: string; download: Artefact[]; keep: string[]; downloadBytes: number };

export function planUpdate({ manifest, installed, platform, app, appVersion, policy }: {
  manifest: Manifest; installed: InstalledState | null; platform: Platform; app: string; appVersion: string; policy: UpdatePolicy;
}): UpdatePlan {
  const minimum = manifest.minimumApp?.[app];
  if (minimum && compareVersions(appVersion, minimum) < 0) return { action: 'blocked', reason: `This language release needs ${app} ${minimum} or newer.` };
  if (installed && compareVersions(manifest.release, installed.release) <= 0) return { action: 'none', reason: 'Language data is up to date.' };
  // Files shipped inside another app (path null) and on-demand files are not fetched up front.
  const wanted = artefactsFor(manifest, platform).filter((a) => a.path !== null && !a.onDemand);
  const download = wanted.filter((a) => installed?.files[a.id] !== a.sha256);
  const keep = wanted.filter((a) => installed?.files[a.id] === a.sha256).map((a) => a.id);
  const downloadBytes = download.reduce((sum, a) => sum + a.bytes, 0);
  if (downloadBytes > manifest.platforms[platform].budgetBytes) return { action: 'blocked', reason: `This update is larger than ${platform} allows (${Math.ceil(downloadBytes / 1e6)} MB).` };
  return { action: policy.automatic ? 'update' : 'ask', release: manifest.release, download, keep, downloadBytes };
}

/** Where an app keeps its language files. Implementations must make `commit` a single switch. */
export interface LanguageStore {
  installed(): Promise<InstalledState | null>;
  stage(id: string, bytes: Uint8Array): Promise<void>;
  /** Makes the staged files plus `keep` the current release, and keeps the old one for rollback. */
  commit(state: InstalledState, keep: string[]): Promise<void>;
  discardStaged(): Promise<void>;
  rollback(): Promise<InstalledState | null>;
}

export type Digest = (bytes: Uint8Array) => Promise<string>;
export const sha256Hex: Digest = async (bytes) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Fetches a manifest with no cookies, identifiers or cache. */
export async function fetchManifest(site: string, fetchImpl: typeof fetch = fetch): Promise<Manifest> {
  const response = await fetchImpl(new URL('/language/manifest.json', site).toString(), { credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new ManifestError(`Language updates are unavailable (${response.status}).`);
  return validateManifest(await response.json());
}

export async function applyUpdate(plan: Extract<UpdatePlan, { action: 'update' | 'ask' }>, { site, store, fetchImpl = fetch, digest = sha256Hex, onProgress }: {
  site: string; store: LanguageStore; fetchImpl?: typeof fetch; digest?: Digest; onProgress?: (done: number, total: number) => void;
}): Promise<InstalledState> {
  const previous = await store.installed();
  const files: Record<string, string> = {};
  for (const id of plan.keep) files[id] = previous!.files[id];
  let done = 0;
  try {
    for (const artefact of plan.download) {
      const response = await fetchImpl(new URL(artefact.path!, site).toString(), { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new ManifestError(`Could not download ${artefact.id} (${response.status}). The current language data is unchanged.`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength !== artefact.bytes || (await digest(bytes)) !== artefact.sha256) throw new ManifestError(`${artefact.id} did not match its checksum. The current language data is unchanged.`);
      await store.stage(artefact.id, bytes);
      files[artefact.id] = artefact.sha256;
      done += artefact.bytes;
      onProgress?.(done, plan.downloadBytes);
    }
  } catch (error) {
    await store.discardStaged();
    throw error;
  }
  const state = { release: plan.release, files };
  await store.commit(state, plan.keep);
  return state;
}

/** An in-memory store, for tests and for apps that keep language data only for one session. */
export function createMemoryStore(initial: { state: InstalledState; files: Record<string, Uint8Array> } | null = null) {
  let current = initial ? { state: initial.state, files: { ...initial.files } } : null;
  let previous: typeof current = null;
  let staged: Record<string, Uint8Array> = {};
  const store: LanguageStore & { file(id: string): Uint8Array | undefined; stagedCount(): number } = {
    async installed() { return current?.state ?? null; },
    async stage(id, bytes) { staged[id] = bytes; },
    async commit(state, keep) {
      const files: Record<string, Uint8Array> = { ...staged };
      for (const id of keep) files[id] = current!.files[id];
      previous = current;
      current = { state, files };
      staged = {};
    },
    async discardStaged() { staged = {}; },
    async rollback() { if (previous) { current = previous; previous = null; } return current?.state ?? null; },
    file: (id) => current?.files[id],
    stagedCount: () => Object.keys(staged).length,
  };
  return store;
}

/** Fingerprint of a vendored engine file, ignoring the one change copies may make: dropping the
 *  `.js` ending from relative imports (Next.js apps) and Windows line endings. */
export async function sourceFingerprint(text: string, digest: Digest = sha256Hex): Promise<string> {
  const normal = text.replace(/\r\n/g, '\n').replace(/(from\s+['"]\.{1,2}\/[^'"]+?)\.js(['"])/g, '$1$2');
  return digest(new TextEncoder().encode(normal));
}
