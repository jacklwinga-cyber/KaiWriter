/** Print and PDF export options: page ranges, tracked-change markup and comments. */
import { describe, expect, it } from 'vitest';
import { describePages, parsePageRange } from '../pageRange';
import { lexicalToPdfDefinition } from '../pdfDocument';

describe('page ranges', () => {
  it('reads pages and ranges, open-ended and in any order, once each', () => {
    expect(parsePageRange('1-3, 5', 10)).toEqual({ pages: [1, 2, 3, 5] });
    expect(parsePageRange('8-', 10)).toEqual({ pages: [8, 9, 10] });
    expect(parsePageRange('-2', 10)).toEqual({ pages: [1, 2] });
    expect(parsePageRange('5, 2–3; 3', 10)).toEqual({ pages: [2, 3, 5] });
    expect(parsePageRange('4-20', 6)).toEqual({ pages: [4, 5, 6] });
  });

  it('explains what it can’t read', () => {
    expect(parsePageRange('', 5)).toHaveProperty('error');
    expect(parsePageRange('abc', 5)).toHaveProperty('error');
    expect(parsePageRange('3-1', 5)).toHaveProperty('error');
    expect(parsePageRange('0', 5)).toHaveProperty('error');
    expect(parsePageRange('7', 5)).toEqual({ error: 'The document has 5 pages.' });
  });

  it('describes a list of pages', () => {
    expect(describePages([1, 2, 3, 5, 7, 8])).toBe('1–3, 5, 7–8');
  });
});

const doc = {
  root: {
    type: 'root',
    children: [{
      type: 'paragraph',
      children: [
        { type: 'text', text: 'Keep ', format: 0 },
        { type: 'tracked-insert', author: 'Ann', children: [{ type: 'text', text: 'added', format: 0 }] },
        { type: 'tracked-delete', author: 'Ann', children: [{ type: 'text', text: 'removed', format: 0 }] },
      ],
    }],
  },
};

describe('PDF options', () => {
  it('prints the final text by default, and the changes marked up when asked', () => {
    const plain = JSON.stringify(lexicalToPdfDefinition(doc, { title: 'T' }).content);
    expect(plain).toContain('added');
    expect(plain).not.toContain('removed');
    const marked = JSON.stringify(lexicalToPdfDefinition(doc, { title: 'T', markup: true }).content);
    expect(marked).toMatch(/"text":"added"[^}]*"decoration":"underline"/);
    expect(marked).toMatch(/"text":"removed"[^}]*"decoration":"lineThrough"/);
    // The option doesn't stick to the next document.
    expect(JSON.stringify(lexicalToPdfDefinition(doc, { title: 'T' }).content)).not.toContain('removed');
  });

  it('lists comments at the end, on a new page', () => {
    const def = lexicalToPdfDefinition(doc, {
      title: 'T',
      comments: [{ authorName: 'Ben', body: 'Check this figure', createdAt: Date.UTC(2026, 0, 2) }],
    });
    const content = def.content as Array<{ text?: unknown; pageBreak?: string }>;
    const heading = content.findIndex((c) => c.text === 'Comments');
    expect(heading).toBeGreaterThan(0);
    expect(content[heading].pageBreak).toBe('before');
    expect(JSON.stringify(content.slice(heading))).toContain('Check this figure');
    expect(JSON.stringify(lexicalToPdfDefinition(doc, { title: 'T' }).content)).not.toContain('Comments');
  });
});
