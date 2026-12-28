/**
 * Phase 11, collaboration stage 2: a Word file KaiWriter made for review (one comment, one
 * tracked insertion; example data) opens again with both, and without confusing messages
 * about KaiWriter's own temporary marks.
 */
import { describe, expect, it, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { importDocumentFile } from '../importDocument';
vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));

describe('a KaiWriter review copy opened again (Phase 11)', () => {
  it('keeps the comment and the tracked change, and shows no message about KWRevision styles', async () => {
    const file = new NodeFile([readFileSync(path.resolve(__dirname, 'fixtures/review/kaiwriter-review.docx'))], 'review.docx') as unknown as File;
    const out = await importDocumentFile(file);
    const json = JSON.stringify(out.content);
    expect(JSON.stringify(out.comments)).toMatch(/Please confirm with Alex Example/);
    expect(json).toMatch(/Materials are included\./);
    expect(out.warnings.join('\n')).toMatch(/Imported 1 comment from Word/);
    expect(out.warnings.join('\n')).not.toMatch(/KWRevision/);
  });
});
