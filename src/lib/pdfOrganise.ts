/**
 * Organise PDF pages on the device: reorder, rotate, delete, combine pages from
 * several PDFs and extract a selection. The originals are never changed; the
 * result is a new PDF.
 */
import { degrees, PDFDocument } from 'pdf-lib';
import { applyPageLayout, hasPageLayout, inspectProductionSource, validatePageLayout, verifyProductionOutput, PRODUCTION_MAX_BYTES, PRODUCTION_MAX_AGGREGATE_BYTES, PRODUCTION_MAX_PAGES, PRODUCTION_MAX_SOURCES, type PageLayoutOptions } from '../../packages/kaidocs-engine/src/page-production/layout';
import { inspectParsedForm } from '../../packages/kaidocs-engine/src/forms/preflight';
import { rotationOf, validateRect } from '../../packages/kaidocs-engine/src/page-production/geometry';

/** One page of the result: which source PDF, which page in it (0-based), and extra rotation. */
export interface PagePlan {
  source: number;
  index: number;
  rotation: number;
  /** A new blank sheet, source -1. */
  blank?: { width: number; height: number };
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
export async function buildPdf(sources: (ArrayBuffer | Uint8Array)[], plan: PagePlan[], title?: string, layout: PageLayoutOptions = {}, strictSources = false): Promise<Uint8Array> {
  if (!plan.length) throw new Error('Choose at least one page.');
  const advanced=hasPageLayout(layout)||plan.some(p=>p.blank);
  if (advanced || strictSources) {
    validatePageLayout(layout);
    if(plan.length>PRODUCTION_MAX_PAGES)throw new Error('Page layout supports up to 100 output pages.');
  }
  for (const p of plan) {
    rotationOf(p.rotation);
    if(p.blank) {
      if(p.source!==-1)throw new Error('Invalid blank page.');
      validateRect({x:0,y:0,...p.blank});
    } else if(!Number.isInteger(p.source)||p.source<0||p.source>=sources.length||!Number.isInteger(p.index)||p.index<0)throw new Error('Invalid source page selection.');
  }
  const usedSources=[...new Set(plan.filter(p=>!p.blank).map(p=>p.source))];
  if((advanced||strictSources)&&(usedSources.length>PRODUCTION_MAX_SOURCES||usedSources.some(i=>sources[i].byteLength>PRODUCTION_MAX_BYTES)||usedSources.reduce((sum,i)=>sum+sources[i].byteLength,0)>PRODUCTION_MAX_AGGREGATE_BYTES))throw new Error('Page layout supports up to 10 PDFs, 25 MiB each and 75 MiB in total.');
  const loaded = new Map<number, PDFDocument>();
  // Parse only the sources included in this export. Strict checks for advanced operations
  // happen on original bytes before copyPages can discard document-level structure.
  for (const s of usedSources) {
    const bytes=sources[s];
    const doc=await PDFDocument.load(bytes,{ignoreEncryption:true,updateMetadata:false,...(advanced||strictSources?{throwOnInvalidObject:true}:{})});
    if (doc.isEncrypted) throw new ProtectedPdfError();
    if(advanced||strictSources)inspectProductionSource(bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),doc);
    else {
      // PDF page copies omit the catalog AcroForm. Do not silently orphan interactive widgets
      // or invalidate signatures, including ones found inside parsed compressed objects.
      const safety=inspectParsedForm(doc,'page-copy');
      if(!safety.ok)throw new Error(safety.reason==='existing_form'||safety.reason==='xfa'?'Interactive PDFs cannot be rearranged without losing field behavior. Fill and flatten an eligible copy first.':safety.reason==='signed'?'Digitally signed PDFs cannot be rearranged because signatures would be invalidated.':'The PDF could not be safely inspected for page copying.');
    }
    if(plan.some(p=>!p.blank&&p.source===s&&p.index>=doc.getPageCount()))throw new Error('A source page is out of range.');
    loaded.set(s,doc);
  }
  const out = await PDFDocument.create();
  if (title) out.setTitle(title);
  out.setProducer('KaiWriter');
  out.setCreator('KaiWriter');
  const copies = new Map<string, Awaited<ReturnType<typeof out.copyPages>>[number]>();
  for (const [s,doc] of loaded) {
    const wanted = [...new Set(plan.filter(p=>!p.blank&&p.source===s).map(p=>p.index))];
    const pages = await out.copyPages(doc,wanted);
    wanted.forEach((index,k)=>copies.set(`${s}:${index}`,pages[k]));
  }
  const used = new Set<string>();
  for (const p of plan) {
    if(p.blank){
      const page=out.addPage([p.blank.width,p.blank.height]);
      if(p.rotation)page.setRotation(degrees(rotationOf(p.rotation)));
      continue;
    }
    const key = `${p.source}:${p.index}`;
    const page = used.has(key) ? (await out.copyPages(loaded.get(p.source)!,[p.index]))[0] : copies.get(key)!;
    used.add(key);
    if(p.rotation)page.setRotation(degrees(rotationOf(page.getRotation().angle+p.rotation)));
    out.addPage(page);
  }
  if(advanced)await applyPageLayout(out,layout);
  const expected=advanced||strictSources?out.getPages().map(page=>({box:page.getCropBox(),rotation:rotationOf(page.getRotation().angle)})):null;
  const result=await out.save();
  if(expected)await verifyProductionOutput(result,expected);
  return result;
}
