/**
 * Organise PDF pages on the device: reorder, rotate, delete, combine pages from
 * several PDFs and extract a selection. The originals are never changed; the
 * result is a new PDF.
 */
import { degrees, PDFDocument } from 'pdf-lib';

/** One page of the result: which source PDF, which page in it (0-based), and extra rotation. */
export interface PagePlan {
  source: number;
  index: number;
  rotation: number;
}

export class ProtectedPdfError extends Error {
  constructor() {
    super('This PDF is password-protected, so its pages cannot be rearranged. Open the original in its own app to remove the password first.');
    this.name = 'ProtectedPdfError';
  }
}

/** Turn by a quarter: -90 or +90, kept between 0 and 270. */
export function turn(rotation: number, by: 90 | -90): number {
  return (((rotation + by) % 360) + 360) % 360;
}

/** Move the selected pages one step earlier or later, keeping their order. */
export function movePages<T>(pages: T[], selected: (page: T) => boolean, dir: -1 | 1): T[] {
  const out = [...pages];
  const order = dir < 0 ? out.map((_, i) => i) : out.map((_, i) => out.length - 1 - i);
  for (const i of order) {
    const j = i + dir;
    if (j < 0 || j >= out.length || !selected(out[i]) || selected(out[j])) continue;
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Build a new PDF from the plan. Throws ProtectedPdfError for encrypted sources. */
export async function buildPdf(sources: (ArrayBuffer | Uint8Array)[], plan: PagePlan[], title?: string): Promise<Uint8Array> {
  if (!plan.length) throw new Error('Choose at least one page.');
  const loaded = await Promise.all(
    sources.map(async (bytes) => {
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      if (doc.isEncrypted) throw new ProtectedPdfError();
      return doc;
    }),
  );
  const out = await PDFDocument.create();
  if (title) out.setTitle(title);
  out.setProducer('KaiWriter');
  out.setCreator('KaiWriter');
  // Copy each source's pages once, in the order they are used.
  const copies = new Map<string, Awaited<ReturnType<typeof out.copyPages>>[number]>();
  for (let s = 0; s < loaded.length; s++) {
    const wanted = [...new Set(plan.filter((p) => p.source === s).map((p) => p.index))];
    if (!wanted.length) continue;
    const pages = await out.copyPages(loaded[s], wanted);
    wanted.forEach((index, k) => copies.set(`${s}:${index}`, pages[k]));
  }
  const used = new Set<string>();
  for (const p of plan) {
    const key = `${p.source}:${p.index}`;
    // A page used twice needs its own copy.
    const page = used.has(key) ? (await out.copyPages(loaded[p.source], [p.index]))[0] : copies.get(key)!;
    used.add(key);
    if (p.rotation) page.setRotation(degrees((page.getRotation().angle + p.rotation) % 360));
    out.addPage(page);
  }
  return out.save();
}
