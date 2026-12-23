/**
 * Proofread a whole document offline. In the browser the work runs in the background language
 * worker a chunk at a time, so the editor stays responsive and progress can be shown; without
 * workers (tests, very old browsers) the same pipeline runs here.
 */
import type { WritingIssue } from './writingAssist';
import { loadProofContext, offlineIssues } from './offlineProofreading';
import { languageRequest, languageWorkerAvailable } from './languageClient';
import { offlineSpelling } from './offlineSpelling';
import { splitIntoChunks, makeLiteralSlicer } from '../../packages/kaiproofread/src/index';

export async function offlineDocumentIssues(text: string, language: string, options: { includeSuggestions?: boolean; onProgress?: (fraction: number) => void; signal?: AbortSignal } = {}): Promise<WritingIssue[]> {
  const ctx = loadProofContext(language, options.includeSuggestions ?? true);
  if (!language.startsWith('en')) throw new Error('The offline spelling dictionary currently supports English. Choose British or American English to use it.');
  if (!languageWorkerAvailable()) {
    const spelling = await offlineSpelling(text, language);
    const chunks = splitIntoChunks(text);
    const out: WritingIssue[] = [];
    const sliceLiterals=makeLiteralSlicer(text);
    for (const [i, { start, text: part }] of chunks.entries()) {
      if (options.signal?.aborted) throw new DOMException('The check was cancelled.', 'AbortError');
      const mine = spelling.filter((m) => m.offset >= start && m.offset < start + part.length).map((m) => ({ ...m, offset: m.offset - start }));
      out.push(...offlineIssues(part, ctx, mine,sliceLiterals(start,part.length)).map((issue) => ({ ...issue, offset: issue.offset + start })));
      options.onProgress?.((i + 1) / chunks.length);
    }
    return out;
  }
  const out: WritingIssue[] = [];
  await languageRequest({ op: 'document', text, ctx }, (reply) => {
    if ('progress' in reply) { out.push(...reply.issues); options.onProgress?.(reply.progress.done / reply.progress.total); }
    return 'done' in reply;
  }, options.signal);
  return out;
}
