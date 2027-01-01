import { PDFDocument } from 'pdf-lib';
import { inspectParsedForm, inspectPdfForFormFill } from './preflight';
import type { AuthoringPage, AuthoringSource } from './author-types';

class AuthoringSourceError extends Error {}

/** Never call getForm on source bytes before parsed-object checks. */
export async function loadAuthoringSource(bytes: Uint8Array): Promise<{ doc: PDFDocument; pages: AuthoringPage[] }> {
  const raw = inspectPdfForFormFill(bytes);
  if (!raw.ok) throw new AuthoringSourceError(raw.message);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false, throwOnInvalidObject: true }).catch(() => { throw new AuthoringSourceError('The PDF could not be opened safely for form design.'); });
  const parsed = inspectParsedForm(doc, 'create');
  if (!parsed.ok) throw new AuthoringSourceError(parsed.message);
  const pages = doc.getPages().map(page => {
    const crop = page.getCropBox(), media = page.getMediaBox();
    if (page.getRotation().angle % 360 !== 0) throw new AuthoringSourceError('Rotated PDF pages are not supported by the designer yet.');
    if (![crop.x,crop.y,crop.width,crop.height,media.x,media.y,media.width,media.height].every(Number.isFinite) || crop.width < 50 || crop.height < 50 || crop.width > 20000 || crop.height > 20000 || crop.x < media.x || crop.y < media.y || crop.x+crop.width > media.x+media.width || crop.y+crop.height > media.y+media.height) throw new AuthoringSourceError('This PDF has unsupported page geometry.');
    return crop;
  });
  return { doc, pages };
}
export async function discoverAuthoringSource(bytes: Uint8Array): Promise<AuthoringSource> {
  try {
    const { pages } = await loadAuthoringSource(bytes);
    return { ok: true, pages };
  } catch (error) { return { ok: false, message: error instanceof AuthoringSourceError ? error.message : 'This PDF cannot be safely designed.' }; }
}
