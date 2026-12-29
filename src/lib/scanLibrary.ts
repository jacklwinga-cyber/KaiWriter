/**
 * Saved scans. A scan is an ordinary KaiWriter document marked with a template id, so it is
 * saved, backed up, restored, moved to the Bin and recovered exactly like any other document.
 *
 * - `kw-scan`: the scanned pages as pictures.
 * - `kw-scan-text`: the text read from a scan (OCR), ready to edit.
 */
import { lexicalBuilder as b } from './lexicalBuilder';
import { listDocuments, saveDocument, type StoredDocument } from './documentStore';
import { getStorageOwner } from './idb';

export const SCAN_TEMPLATE = 'kw-scan';
export const SCAN_TEXT_TEMPLATE = 'kw-scan-text';

/** Width a scanned page is shown at in the document: the text width of an A4 page. */
const PAGE_WIDTH = 600;

export interface ScanPicture { src: string; width: number; height: number }

const pad = (n: number) => String(n).padStart(2, '0');

/** "Scan 29/12/2026 14:53": UK date and time, so scans sort and read naturally. */
export function scanName(when: Date, kind: 'scan' | 'text' = 'scan'): string {
  const stamp = `${pad(when.getDate())}/${pad(when.getMonth() + 1)}/${when.getFullYear()} ${pad(when.getHours())}:${pad(when.getMinutes())}`;
  return `${kind === 'text' ? 'Scanned text' : 'Scan'} ${stamp}`;
}

/** The document for a set of scanned pages: one page picture per paragraph, full text width. */
export function scanDocumentContent(pictures: ScanPicture[]): string {
  const blocks = pictures.map((p, i) => {
    const width = Math.min(PAGE_WIDTH, p.width || PAGE_WIDTH);
    const height = p.width && p.height ? Math.round((p.height * width) / p.width) : 0;
    const image = { type: 'image', version: 1, src: p.src, altText: `Scanned page ${i + 1}`, width, height, maxWidth: PAGE_WIDTH };
    return { ...b.paragraph(), children: [image] } as unknown as ReturnType<typeof b.paragraph>;
  });
  return b.buildEditorState(...blocks);
}

/** The document for text read from a scan: one paragraph per line. */
export function scanTextContent(text: string): string {
  return b.buildEditorState(...text.split(/\r?\n/).map((line) => b.paragraph(b.text(line))));
}

/** The page pictures in a saved scan, for thumbnails. */
export function scanPictures(doc: Pick<StoredDocument, 'content'>): string[] {
  const out: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    const node = n as { type?: string; src?: string; children?: unknown[] };
    if (node.type === 'image' && typeof node.src === 'string') out.push(node.src);
    node.children?.forEach(walk);
  };
  try { walk((JSON.parse(doc.content) as { root?: unknown }).root); } catch { /* not a KaiWriter document */ }
  return out;
}

/** The first words of a scanned-text document, for the list. */
export function scanTextPreview(doc: Pick<StoredDocument, 'content'>, max = 120): string {
  const words: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    const node = n as { type?: string; text?: string; children?: unknown[] };
    if (node.type === 'text' && node.text) words.push(node.text);
    node.children?.forEach(walk);
  };
  try { walk((JSON.parse(doc.content) as { root?: unknown }).root); } catch { return ''; }
  const text = words.join(' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export const isScan = (d: Pick<StoredDocument, 'templateId'>) => d.templateId === SCAN_TEMPLATE;
export const isScanText = (d: Pick<StoredDocument, 'templateId'>) => d.templateId === SCAN_TEXT_TEMPLATE;

/** Saves scanned pages as a new scan and returns its id. */
export async function saveScan(pictures: ScanPicture[], when = new Date(), scope = getStorageOwner()): Promise<string> {
  if (!pictures.length) throw new Error('There are no scanned pages to save.');
  const id = crypto.randomUUID();
  await saveDocument({ id, name: scanName(when), content: scanDocumentContent(pictures), lastModified: when.getTime(), templateId: SCAN_TEMPLATE }, scope);
  return id;
}

/** Saves text read from a scan as a new editable document and returns its id. */
export async function saveScanText(text: string, name?: string, when = new Date(), scope = getStorageOwner()): Promise<string> {
  if (!text.trim()) throw new Error('No text was read from the scan.');
  const id = crypto.randomUUID();
  await saveDocument({ id, name: name?.trim() || scanName(when, 'text'), content: scanTextContent(text), lastModified: when.getTime(), templateId: SCAN_TEXT_TEMPLATE }, scope);
  return id;
}

/** Saved scans and scanned text, newest first. Items in the Bin are left out. */
export async function listScans(scope = getStorageOwner()): Promise<{ scans: StoredDocument[]; texts: StoredDocument[] }> {
  const all = (await listDocuments(scope)).filter((d) => !d.deletedAt).sort((x, y) => y.lastModified - x.lastModified);
  return { scans: all.filter(isScan), texts: all.filter(isScanText) };
}

/** The link a phone opens to start scanning straight away. */
export function phoneScanLink(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/app?view=scans&scan=1`;
}

/** A picture's data URL as a file, so it can be read as text (OCR). */
export async function pictureFile(src: string, name: string): Promise<File> {
  const blob = await (await fetch(src)).blob();
  return new File([blob], name, { type: blob.type || 'image/jpeg' });
}
