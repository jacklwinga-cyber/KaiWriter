/**
 * The .kaipresent file: a ZIP with `presentation.json` (the presentation, pictures replaced by
 * keys), each picture once under `assets/`, and a small `manifest.json`. Opening a file always
 * makes a new presentation, so an existing one is never overwritten, and the file is checked
 * (sizes, entry count, compression ratio, paths, JSON) before anything is read into the app.
 */
import { packAssets, unpackAssets } from './assets';
import { newId } from '../brand/brandProfile';
import { copySlides, normalizePresentation, type NormalizeReport, type Presentation } from './model';

export const NATIVE_EXT = 'kaipresent';
export const NATIVE_MIME = 'application/vnd.kaiwriter.kaipresent+zip';
const MAX_FILE = 300 * 1024 * 1024;
const MAX_UNPACKED = 600 * 1024 * 1024;
const MAX_ENTRIES = 5000;
const MAX_RATIO = 200;

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' };
const MIME: Record<string, string> = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));

function dataUrlParts(url: string): { mime: string; bytes: Uint8Array } | null {
  const m = /^data:([a-z0-9.+/-]+)(;base64)?,(.*)$/is.exec(url);
  if (!m) return null;
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 255;
  return { mime: m[1].toLowerCase(), bytes };
}
function toDataUrl(mime: string, bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

export async function writeNativeFile(p: Presentation): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const packed = packAssets(p);
  const { assets = {}, ...doc } = packed;
  const files: Record<string, string> = {};
  for (const [key, url] of Object.entries(assets)) {
    const parts = dataUrlParts(url);
    const ext = parts ? EXT[parts.mime] : undefined;
    if (!parts || !ext) { files[key] = ''; continue; }
    const name = `assets/${key}.${ext}`;
    zip.file(name, parts.bytes, { compression: ext === 'svg' ? 'DEFLATE' : 'STORE' });
    files[key] = name;
  }
  // Pictures that are not data URLs of a known type stay inside the JSON.
  const inline = Object.fromEntries(Object.entries(assets).filter(([k]) => !files[k]));
  zip.file('mimetype', NATIVE_MIME, { compression: 'STORE' });
  zip.file('manifest.json', JSON.stringify({ format: 'kaipresent-file', version: 1, app: 'KaiWriter', slides: p.deck.artboards.length, assets: files }, null, 1));
  zip.file('presentation.json', JSON.stringify(Object.keys(inline).length ? { ...doc, assets: inline } : doc));
  return zip.generateAsync({ type: 'blob', mimeType: NATIVE_MIME, compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export interface NativeImport { presentation: Presentation; warnings: string[] }

/** Reads a .kaipresent file into a new presentation (new ids), with any problems listed. */
export async function readNativeFile(file: Blob): Promise<NativeImport> {
  if (file.size > MAX_FILE) throw new Error('This file is larger than 300 MB, so it was not opened.');
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(file).catch(() => { throw new Error('This is not a KaiPresent file (it could not be read as one).'); });
  const entries = Object.values(zip.files);
  if (entries.length > MAX_ENTRIES) throw new Error('This file holds too many parts to be a KaiPresent file, so it was not opened.');
  let total = 0;
  for (const e of entries) {
    if (e.name.startsWith('/') || e.name.split('/').includes('..') || e.name.includes('\\')) throw new Error('This file has unsafe paths inside it, so it was not opened.');
    const sizes = (e as unknown as { _data?: { uncompressedSize?: number; compressedSize?: number } })._data;
    const u = sizes?.uncompressedSize ?? 0, c = sizes?.compressedSize ?? 0;
    total += u;
    if (c > 0 && u / c > MAX_RATIO && u > 1_000_000) throw new Error('This file unpacks to far more than its size (a possible “zip bomb”), so it was not opened.');
  }
  if (total > MAX_UNPACKED) throw new Error('This file unpacks to more than 600 MB, so it was not opened.');
  const main = zip.file('presentation.json');
  if (!main) throw new Error('This is not a KaiPresent file (presentation.json is missing).');
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(await main.async('string')); } catch { throw new Error('The presentation inside this file is damaged and could not be read.'); }
  let manifest: { assets?: Record<string, string> } = {};
  try { const m = zip.file('manifest.json'); if (m) manifest = JSON.parse(await m.async('string')); } catch { /* the manifest only lists pictures */ }
  const warnings: string[] = [];
  const assets: Record<string, string> = { ...((raw.assets && typeof raw.assets === 'object') ? raw.assets as Record<string, string> : {}) };
  for (const [key, path] of Object.entries(manifest.assets ?? {})) {
    if (typeof path !== 'string' || !path.startsWith('assets/')) continue;
    const f = zip.file(path);
    const mime = MIME[path.split('.').pop()!.toLowerCase()];
    if (!f || !mime) { warnings.push(`A picture (${path}) is missing from the file.`); continue; }
    const bytes = await f.async('uint8array');
    if (mime === 'image/svg+xml') {
      const { sanitizeSvg, svgDataUrl } = await import('../brand/logoArt');
      try { assets[key] = svgDataUrl(sanitizeSvg(new TextDecoder().decode(bytes))); } catch { warnings.push(`A picture (${path}) could not be used safely and was left out.`); continue; }
    } else assets[key] = toDataUrl(mime, bytes);
  }
  const report: NormalizeReport = { droppedSlides: 0 };
  const p = normalizePresentation(unpackAssets({ ...raw, assets }), report);
  if (!p) throw new Error('This file does not hold a KaiPresent presentation that KaiWriter can open.');
  if (report.droppedSlides) warnings.push(`${report.droppedSlides} slide${report.droppedSlides === 1 ? '' : 's'} beyond the limit could not be opened.`);
  // A new presentation with new ids, so opening a file never replaces one already on this device.
  const copies = copySlides(p, p.deck.artboards.map((a) => a.id));
  const ids = new Map(p.deck.artboards.map((a, i) => [a.id, copies[i].artboard.id]));
  const objects = new Map<string, string>();
  p.deck.artboards.forEach((a, i) => a.children.forEach((n, j) => { const c = copies[i].artboard.children[j]; if (c) objects.set(n.id, c.id); }));
  const now = Date.now();
  // Comments, the last rehearsal and storyboard links follow their slides (and objects) to the new ids.
  const comments = p.comments?.map((c) => {
    const { objectId, ...rest } = c;
    const to = objectId ? objects.get(objectId) : undefined;
    return { ...rest, slideId: ids.get(c.slideId) ?? c.slideId, ...(to ? { objectId: to } : {}) };
  });
  const rehearsal = p.rehearsal ? { ...p.rehearsal, seconds: Object.fromEntries(Object.entries(p.rehearsal.seconds).map(([id, s]) => [ids.get(id) ?? id, s])) } : undefined;
  const story = p.story ? { ...p.story, cards: p.story.cards.map((c) => (c.link ? { ...c, link: { ...c.link, slideId: ids.get(c.link.slideId) ?? c.link.slideId } } : c)) } : undefined;
  return {
    presentation: {
      ...p, id: newId(), createdAt: now, updatedAt: now, folder: undefined, favourite: undefined,
      ...(comments ? { comments } : {}), ...(rehearsal ? { rehearsal } : {}), ...(story ? { story } : {}),
      deck: { ...p.deck, id: newId(), artboards: copies.map((c) => c.artboard) },
      slides: Object.fromEntries(copies.map((c) => [c.artboard.id, c.meta])),
      sections: p.sections.map((s) => ({ ...s, id: newId(), startSlideId: ids.get(s.startSlideId) ?? s.startSlideId })),
    },
    warnings,
  };
}
