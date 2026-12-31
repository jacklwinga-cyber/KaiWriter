/** Input checks and parsed-object inspection. Not a malware scanner or sanitiser. */
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFObject, PDFRef, PDFStream } from 'pdf-lib';
import { FORM_MAX_BYTES, FORM_MAX_PAGES } from './limits';

const MESSAGES = {
  encrypted: 'Password-protected PDFs cannot be filled.',
  signed: 'Digitally signed PDFs cannot be filled because editing may invalidate signatures.',
  javascript: 'PDFs with JavaScript cannot be filled.',
  active_content: 'This PDF contains active actions, attachments or unsupported interactive content. Form editing is blocked.',
  xfa: 'XFA forms are not supported.',
  user_unit: 'PDFs with a UserUnit other than 1 cannot be filled.',
  too_large: 'This PDF exceeds the 25 MiB form-fill limit.',
  too_many_pages: 'Only PDFs with 1–100 pages can be filled.',
  invalid_pdf: 'The PDF is invalid or its structure could not be safely inspected.',
  existing_form: 'This PDF already has form fields. Use Fill PDF form; redesign is not enabled.',
  no_acroform: 'This PDF has no standard interactive AcroForm to fill.',
} as const;
export type FormPreflightBlockReason = keyof typeof MESSAGES;
export type FormPreflightResult = { ok: true; pageCount: number } | { ok: false; reason: FormPreflightBlockReason; message: string };
const blocked = (reason: FormPreflightBlockReason): FormPreflightResult & { ok: false } => ({ ok: false, reason, message: MESSAGES[reason] });

/** Cheap, bounded preflight before parsing. The parsed-object inspection below is mandatory. */
export function inspectPdfForFormFill(bytes: Uint8Array, options: { maxBytes?: number; maxPages?: number; pageCount?: number } = {}): FormPreflightResult {
  if (!bytes.byteLength || bytes.byteLength > (options.maxBytes ?? FORM_MAX_BYTES)) return blocked('too_large');
  if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')) return blocked('invalid_pdf');
  // Retain the upstream raw JavaScript guard across the bounded input, including malformed trailing bytes.
  // Compressed/escaped names are handled by parsed-object inspection, not this scan.
  if (/\/JavaScript(?=[\s/<>()[\]{}%]|$)|\/JS(?=[\s/<>()[\]{}%]|$)/.test(new TextDecoder('latin1').decode(bytes))) return blocked('javascript');
  if (options.pageCount != null && (!Number.isInteger(options.pageCount) || options.pageCount < 1 || options.pageCount > (options.maxPages ?? FORM_MAX_PAGES))) return blocked('too_many_pages');
  return { ok: true, pageCount: options.pageCount ?? 0 };
}

const activeKeys = new Set(['AA', 'OpenAction', 'EmbeddedFiles', 'EF', 'RichMediaContent', 'RichMediaSettings', 'Collection', 'Perms', 'DocMDP']);
const actionNames = new Set(['Launch', 'URI', 'GoToR', 'GoToE', 'SubmitForm', 'ImportData', 'ResetForm', 'Rendition', 'Movie', 'Sound', 'JavaScript', 'Named', 'SetOCGState', 'Hide', 'Thread', 'Trans']);
const activeSubtypes = new Set(['FileAttachment', 'RichMedia', '3D', 'Screen', 'Movie', 'Sound']);
const nameOf = (value: PDFObject | undefined) => value instanceof PDFName ? value.decodeText() : undefined;

/** Inspect every parsed indirect object and nested dictionaries before calling getForm (which may strip XFA). */
export function inspectParsedForm(doc: PDFDocument, mode: 'fill' | 'create' | 'page-copy' = 'fill'): FormPreflightResult {
  try {
    if (doc.isEncrypted || doc.context.trailerInfo.Encrypt) return blocked('encrypted');
    const pageCopy=mode==='page-copy';
    const count = doc.getPageCount();
    if (count < 1 || (!pageCopy && count > FORM_MAX_PAGES)) return blocked('too_many_pages');
    const objects = doc.context.enumerateIndirectObjects();
    if (objects.length > 100_000) return blocked('invalid_pdf');
    const pending: PDFObject[] = [doc.catalog, ...objects.map(([, obj]) => obj)];
    const seen = new Set<PDFObject>();
    const resolve = (value: PDFObject | undefined) => value instanceof PDFRef ? doc.context.lookup(value) : value;
    while (pending.length) {
      const object = pending.pop()!;
      if (seen.has(object) || object instanceof PDFRef) continue;
      seen.add(object);
      if (seen.size > 500_000) return blocked('invalid_pdf');
      if (object instanceof PDFStream) { pending.push(object.dict); continue; }
      if (object instanceof PDFArray) {
        for (let i = 0; i < object.size(); i++) pending.push(object.get(i));
        continue;
      }
      if (!(object instanceof PDFDict)) continue;
      for (const [key, value] of object.entries()) {
        const name = key.decodeText();
        if (name === 'XFA') return blocked('xfa');
        if (!pageCopy && (name === 'JavaScript' || name === 'JS')) return blocked('javascript');
        if (name === 'ByteRange') return blocked('signed');
        if (pageCopy && (name==='Perms'||name==='DocMDP')) return blocked('signed');
        if (!pageCopy && activeKeys.has(name)) return blocked('active_content');
        if (!pageCopy && name === 'UserUnit') {
          const unit = resolve(value);
          if (!(unit instanceof PDFNumber) || unit.asNumber() !== 1) return blocked('user_unit');
        }
        if (!pageCopy && name === 'S' && actionNames.has(nameOf(resolve(value)) ?? '')) return blocked('active_content');
        if (!pageCopy && name === 'Subtype' && activeSubtypes.has(nameOf(resolve(value)) ?? '')) return blocked('active_content');
        if (name === 'Type' && nameOf(resolve(value)) === 'Sig') return blocked('signed');
        if (name === 'FT' && nameOf(resolve(value)) === 'Sig' && object.has(PDFName.of('V'))) return blocked('signed');
        if ((mode === 'create'||pageCopy) && (name === 'AcroForm' || name === 'FT' || (name === 'Subtype' && nameOf(resolve(value)) === 'Widget'))) return blocked('existing_form');
        pending.push(value);
      }
    }
    if (mode !== 'fill') return { ok: true, pageCount: count };
    const acroform = resolve(doc.catalog.get(PDFName.of('AcroForm')));
    if (!(acroform instanceof PDFDict) || !(resolve(acroform.get(PDFName.of('Fields'))) instanceof PDFArray)) return blocked('no_acroform');
    return { ok: true, pageCount: count };
  } catch { return blocked('invalid_pdf'); }
}

export async function loadFormPdf(bytes: Uint8Array): Promise<PDFDocument> {
  const raw = inspectPdfForFormFill(bytes);
  if (!raw.ok) throw new Error(raw.message);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false, throwOnInvalidObject: true });
  const parsed = inspectParsedForm(doc);
  if (!parsed.ok) throw new Error(parsed.message);
  return doc;
}
