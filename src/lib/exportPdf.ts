/**
 * Renders a document to a real PDF (selectable text, page numbers, headers and
 * footers) with pdfmake. Loaded on demand so pdfmake and its fonts stay out of
 * the main bundle.
 */
import * as pdfMakeModule from 'pdfmake/build/pdfmake';
import robotoFonts from 'pdfmake/build/fonts/Roboto';
import type { DocumentBranding } from './branding';
import type { PageSetup } from './pageSetup';
import { collectImageVariants, lexicalToPdfDefinition, type PdfComment } from './pdfDocument';
import { needsPageLayout, samePages, type BlockPages } from './pdfReferences';
import { renderEquationsForPdf } from './equationRender';

type PdfMake = typeof import('pdfmake/build/pdfmake');
const pdfMake: PdfMake = ((pdfMakeModule as unknown as { default?: PdfMake }).default ?? pdfMakeModule) as PdfMake;
pdfMake.addFontContainer(robotoFonts);

const SUPPORTED_DATA_URL = /^data:image\/(png|jpe?g);base64,/i;

/**
 * pdfmake embeds only PNG/JPEG data and can't rotate or flip pictures, so
 * convert anything else, and bake rotation and flip into the pixels, via a
 * canvas. Null if the picture can't be loaded (exported as its alt text).
 */
async function toEmbeddableImage(variant: { src: string; rotation: number; flipH: boolean; flipV: boolean }): Promise<string | null> {
  const { src, rotation, flipH, flipV } = variant;
  const transformed = rotation !== 0 || flipH || flipV;
  if (SUPPORTED_DATA_URL.test(src) && !transformed) return src;
  try {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('image failed to load'));
      image.src = src;
    });
    const w = image.naturalWidth || 1;
    const h = image.naturalHeight || 1;
    const turned = rotation === 90 || rotation === 270;
    const canvas = document.createElement('canvas');
    canvas.width = turned ? h : w;
    canvas.height = turned ? w : h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(image, -w / 2, -h / 2);
    return /^data:image\/jpe?g/i.test(src) ? canvas.toDataURL('image/jpeg', 0.92) : canvas.toDataURL('image/png');
  } catch {
    return null; // unreachable or cross-origin image: exported as its alt text
  }
}

export async function lexicalToPdfBlob(
  editorStateJson: unknown,
  title: string,
  branding?: DocumentBranding | null,
  pageSetup?: PageSetup | null,
  extras: { markup?: boolean; comments?: PdfComment[] } = {},
): Promise<Blob> {
  const variants = collectImageVariants(editorStateJson);
  const resolved = await Promise.all(variants.map(toEmbeddableImage));
  const images = Object.fromEntries(variants.map((v, i) => [v.key, resolved[i]]));

  // Footnotes print on the page their mark lands on, and page numbers in the text are
  // known only after a layout: lay out again with what the last one found until nothing moves.
  const repeat = needsPageLayout(editorStateJson);
  const equations = JSON.stringify(editorStateJson).includes('"type":"equation"') ? await renderEquationsForPdf(editorStateJson) : {};
  let blockPages: BlockPages = new Map();
  let buffer: unknown;
  for (let pass = 0; pass < 4; pass += 1) {
    const recorded: BlockPages = new Map();
    const definition = lexicalToPdfDefinition(editorStateJson, { title, branding, pageSetup, images, ...extras, equations, blockPages, ...(repeat ? { recordBlockPages: recorded } : {}) });
    buffer = await pdfMake.createPdf(definition).getBuffer();
    if (!repeat || samePages(blockPages, recorded)) break;
    blockPages = recorded;
  }
  return new Blob([buffer as unknown as BlobPart], { type: 'application/pdf' });
}
