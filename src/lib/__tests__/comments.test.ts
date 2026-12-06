import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { lexicalToDocxBlob } from '../exportDocx';
import type { DocumentComment } from '../commentStore';

const text = (t: string) => ({ type: 'text', text: t, format: 0, style: '', detail: 0, mode: 'normal', version: 1 });
const para = (...children: unknown[]) => ({ type: 'paragraph', children, format: '', indent: 0, version: 1, direction: null });
const mark = (ids: string[], ...children: unknown[]) => ({ type: 'mark', ids, children, version: 1 });

const doc = {
  root: {
    type: 'root', version: 1, children: [
      para(text('The quick '), mark(['t1'], text('brown')), text(' fox.')),
      para(mark(['t2'], text('Across')), text(' two')),
      para(mark(['t2'], text('paragraphs')), text(' here.')),
    ],
  },
};
const comment = (id: string, body: string, extra: Partial<DocumentComment> = {}): DocumentComment => ({ id, documentId: 'd', authorName: 'Ana Smith', body, resolved: false, createdAt: Date.UTC(2026, 0, 2), ...extra });
const comments = [
  comment('t1', 'Should this be red?'),
  comment('r1', 'Yes.\nDefinitely.', { parentId: 't1', authorName: 'Ben', createdAt: Date.UTC(2026, 0, 3) }),
  comment('t2', 'Spans paragraphs', { resolved: true }),
  comment('old', 'A comment on the whole document', { createdAt: Date.UTC(2025, 5, 1) }),
];

describe('comments in Word files', () => {
  it('exports ranges, replies and resolved state', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'C', null, null, { comments }));
    const xml = await zip.file('word/document.xml')!.async('string');
    const commentsXml = await zip.file('word/comments.xml')!.async('string');
    const extended = await zip.file('word/commentsExtended.xml')?.async('string');
    expect(commentsXml.match(/<w:comment /g)).toHaveLength(4);
    expect(commentsXml).toContain('w:author="Ana Smith"');
    expect(commentsXml).toContain('w:initials="AS"');
    // Each comment's range opens and closes once, with a reference mark after it.
    for (const id of [0, 1, 2, 3]) {
      expect(xml.match(new RegExp(`<w:commentRangeStart w:id="${id}"/>`, 'g'))).toHaveLength(1);
      expect(xml.match(new RegExp(`<w:commentRangeEnd w:id="${id}"/>`, 'g'))).toHaveLength(1);
      expect(xml).toContain(`<w:commentReference w:id="${id}"/>`);
    }
    // Comments are numbered by thread age: the whole-document one (0), then t1 (1) and its reply (2), then t2 (3).
    // t2 spans two paragraphs: starts in the 2nd, ends in the 3rd. The whole-document comment is a point at the start.
    const paras = xml.split('</w:p>');
    expect(paras.findIndex((p) => p.includes('<w:commentRangeStart w:id="3"/>'))).toBe(1);
    expect(paras.findIndex((p) => p.includes('<w:commentRangeEnd w:id="3"/>'))).toBe(2);
    expect(xml).toMatch(/<w:p><w:commentRangeStart w:id="0"\/><w:commentRangeEnd w:id="0"\/>/);
    expect(xml).toMatch(/<w:commentRangeStart w:id="1"\/><w:commentRangeStart w:id="2"\/><w:r>(?:(?!<\/w:r>).)*brown/);
    expect(extended).toBeDefined();
    expect(extended).toMatch(/w15:paraIdParent=/);
    expect(extended).toMatch(/w15:done="1"/);
  });

  it('imports Word comments as threads on their text', async () => {
    const { importDocumentFile } = await import('../importDocument');
    const blob = await lexicalToDocxBlob(doc, 'C', null, null, { comments });
    const bytes = await (await JSZip.loadAsync(blob)).generateAsync({ type: 'arraybuffer' });
    const imported = await importDocumentFile(new File([bytes as BlobPart], 'c.docx'));
    expect(imported.content).not.toContain('KWR|');
    const state = JSON.parse(imported.content);
    const marks: Array<{ ids: string[]; text: string }> = [];
    const walk = (n: { type?: string; ids?: string[]; children?: unknown[] }) => {
      if (n.type === 'mark') marks.push({ ids: n.ids!, text: (n.children as Array<{ text?: string }>).map((c) => c.text ?? '').join('') });
      (n.children as typeof n[] | undefined)?.forEach(walk);
    };
    walk(state.root);
    const got = imported.comments!;
    expect(got).toHaveLength(4);
    const first = got.find((c) => c.body === 'Should this be red?')!;
    const reply = got.find((c) => c.body.startsWith('Yes.'))!;
    const spanning = got.find((c) => c.body === 'Spans paragraphs')!;
    const whole = got.find((c) => c.body === 'A comment on the whole document')!;
    expect(reply.body).toBe('Yes.\nDefinitely.');
    expect(reply.parentId).toBe(first.id);
    expect(reply.authorName).toBe('Ben');
    expect(spanning.resolved).toBe(true);
    expect(first.resolved).toBe(false);
    expect(first.createdAt).toBe(Date.UTC(2026, 0, 2));
    expect(marks.filter((m) => m.ids.includes(first.id)).map((m) => m.text)).toEqual(['brown']);
    // A Word comment covers one continuous stretch of text.
    expect(marks.filter((m) => m.ids.includes(spanning.id)).map((m) => m.text)).toEqual(['Across two', 'paragraphs']);
    expect(first.quote).toBe('brown');
    // A whole-document comment has no text in Word, so it comes back not tied to any.
    expect(marks.some((m) => m.ids.includes(whole.id))).toBe(false);
    expect(marks.some((m) => m.ids.includes(reply.id))).toBe(false);
  });
});
