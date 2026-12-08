import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { lexicalToDocxBlob } from '../exportDocx';
import type { DocumentComment } from '../commentStore';

const text = (t: string) => ({ type: 'text', text: t, format: 0, style: '', detail: 0, mode: 'normal', version: 1 });
const para = (...children: unknown[]) => ({ type: 'paragraph', children, format: '', indent: 0, direction: null, version: 1 });

async function xml(blob: Blob, file: string): Promise<string> {
  const zip = await JSZip.loadAsync(blob);
  return (await zip.file(file)?.async('string')) ?? '';
}

describe('Word export: Review tab', () => {
  it('writes tracked insertions, deletions, formatting and paragraph marks as Word revisions', async () => {
    const date = Date.UTC(2026, 11, 7, 10, 0);
    const state = { root: { type: 'root', children: [
      para(text('Keep '),
        { type: 'tracked-insert', author: 'Ada', date, children: [text('new ')] },
        { type: 'tracked-delete', author: 'Ada', date, children: [text('old ')] },
        { type: 'tracked-format', author: 'Ada', date, oldFormat: 0, oldStyle: '', children: [{ ...text('bold'), format: 1 }] },
        { type: 'tracked-insert', author: 'Ada', date, children: [{ type: 'para-mark', version: 1 }] }),
      para(text('Next')),
    ] } };
    const doc = await xml(await lexicalToDocxBlob(state, 'T'), 'word/document.xml');
    expect(doc).toMatch(/<w:ins [^>]*w:author="Ada"[^>]*>[\s\S]*?new /);
    expect(doc).toMatch(/<w:del [^>]*w:author="Ada"[^>]*>[\s\S]*?<w:delText[^>]*>old /);
    expect(doc).toContain('<w:rPrChange');
    expect(doc).toMatch(/<w:pPr>[\s\S]*?<w:rPr>[\s\S]*?<w:ins /);
  });

  it('writes comment threads with replies and their ranges', async () => {
    const state = { root: { type: 'root', children: [
      para(text('Before '), { type: 'mark', ids: ['t1'], children: [text('commented')] }, text(' after')),
    ] } };
    const comments: DocumentComment[] = [
      { id: 't1', documentId: 'd', authorName: 'Ada Lovelace', body: 'Is this right?', resolved: false, createdAt: 1, quote: 'commented' },
      { id: 'r1', documentId: 'd', authorName: 'Bob', body: 'Yes.', resolved: false, createdAt: 2, parentId: 't1' },
    ];
    const blob = await lexicalToDocxBlob(state, 'T', undefined, undefined, { comments });
    const doc = await xml(blob, 'word/document.xml');
    expect(doc).toMatch(/<w:commentRangeStart w:id="0"\/>[\s\S]*commented[\s\S]*<w:commentRangeEnd w:id="0"\/>/);
    const notes = await xml(blob, 'word/comments.xml');
    expect(notes).toContain('Is this right?');
    expect(notes).toContain('Yes.');
    expect(notes).toContain('w:initials="AL"');
  });
});
