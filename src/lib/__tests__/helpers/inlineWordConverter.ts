/**
 * For tests: the Word converter's worker steps, run in place (jsdom has no
 * Worker). Same safety check, review preparation and conversion as
 * docxImport.worker.ts.
 */
import { convertToHtml } from 'mammoth';
import { prepareWordReview, applyWordReview } from '../../wordReview';
import { wordTypography } from '../../wordTypography';
import { inspectWordArchive } from '../../wordPreflight';

export async function convertWordFileInline(arrayBuffer: ArrayBuffer, _signal?: AbortSignal, _progress?: unknown, styleMap: string[] = []) {
  const xml = await inspectWordArchive(arrayBuffer);
  const review = await prepareWordReview(arrayBuffer, xml);
  const typography = wordTypography();
  const result = await convertToHtml({ buffer: Buffer.from(review.data as ArrayBuffer) } as never, {
    externalFileAccess: false, includeEmbeddedStyleMap: false, ignoreEmptyParagraphs: false,
    styleMap: [...review.styleMap, ...styleMap, 'u => u', "br[type='page'] => br.kw-word-pagebreak", ...typography.styleMap],
    transformDocument: typography.transformDocument,
  } as never);
  result.value = applyWordReview(typography.apply(result.value), review.revisions);
  return { ...result, xml };
}
