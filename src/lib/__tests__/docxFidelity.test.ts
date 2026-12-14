/**
 * Word fidelity corpus: each .docx in fixtures/docx (made by
 * scripts/generate-docx-fixtures.mjs) is imported, checked, exported to .docx,
 * imported again and checked again, so nothing important is lost either way.
 */
import { describe, expect, it, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { importDocumentFile, type ImportedDocument } from '../importDocument';
import { lexicalToDocxBlob } from '../exportDocx';

// jsdom has no Worker: run the converter's worker steps in place.
vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));
const readBlob = (blob: Blob) => new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });
const asFile = (bytes: Uint8Array | ArrayBuffer, name: string) => new NodeFile([bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)], name) as unknown as File;

interface N { type: string; text?: string; children?: N[]; [key: string]: unknown }

const DIR = path.resolve(__dirname, 'fixtures/docx');

function all(node: N): N[] {
  return [node, ...(node.children ?? []).flatMap(all)];
}
const ofType = (root: N, type: string) => all(root).filter((n) => n.type === type);
const textOf = (node: N): string => (node.type === 'text' ? node.text ?? '' : (node.children ?? []).map(textOf).join(''));
const textNode = (root: N, text: string) => all(root).find((n) => n.type === 'text' && n.text === text);
const blockWith = (root: N, text: string) => all(root).find((n) => n.type !== 'text' && n.type !== 'root' && textOf(n) === text);

interface Pass { root: N; doc: ImportedDocument }

/** What must hold after the first import and again after export + re-import. */
const CHECKS: Record<string, (p: Pass) => void> = {
  '01-styles': ({ root }) => {
    expect(blockWith(root, 'Fidelity: styles')?.$).toMatchObject({ kwStyle: 'Title' });
    expect(blockWith(root, 'Heading one')).toMatchObject({ type: 'heading', tag: 'h1' });
    expect(blockWith(root, 'Heading two')).toMatchObject({ type: 'heading', tag: 'h2' });
    expect(blockWith(root, 'Heading three')).toMatchObject({ type: 'heading', tag: 'h3' });
    const quote = ofType(root, 'quote')[0];
    expect(textOf(quote)).toBe('A quoted line.');
    // The quote's look stays a style, not direct formatting.
    expect(textNode(root, 'A quoted line.')?.style ?? '').toBe('');
    expect(blockWith(root, 'A paragraph in the custom Note style.')?.$).toMatchObject({ kwStyle: 'Note' });
    expect(blockWith(root, 'Centred paragraph.')).toMatchObject({ format: 'center' });
  },
  '02-fonts-colours': ({ root }) => {
    expect(textNode(root, 'Bold')?.format).toBe(1);
    expect(textNode(root, 'Italic')?.format).toBe(2);
    expect(textNode(root, 'Underline')?.format).toBe(8);
    expect(textNode(root, 'Strike')?.format).toBe(4);
    expect(textNode(root, 'Sub')?.format).toBe(32);
    expect(textNode(root, 'Super')?.format).toBe(64);
    const red = String(textNode(root, 'Red Arial 14pt')?.style);
    expect(red).toContain('font-family: Arial');
    expect(red).toContain('font-size: 14pt');
    expect(red).toContain('color: #c00000');
    expect(textNode(root, 'Highlighted')?.style).toContain('background-color: #ffff00');
    expect(textNode(root, 'Small caps')?.style).toContain('font-variant: small-caps');
  },
  '03-lists': ({ root }) => {
    const lists = ofType(root, 'list');
    const numbered = lists[0];
    expect(numbered).toMatchObject({ listType: 'number' });
    expect(numbered.$).toMatchObject({ kwList: 'decimal' });
    // Three levels deep.
    const nested = ofType(numbered, 'list');
    expect(nested.length).toBe(3);
    expect(textOf(nested[2])).toBe('Deeply nested');
    const bullets = lists.find((l) => l.listType === 'bullet');
    expect(bullets && textOf(bullets)).toContain('Bullet nested');
    expect(blockWith(root, 'Between the lists.')?.type).toBe('paragraph');
  },
  '04-tables': ({ root }) => {
    const table = ofType(root, 'table')[0];
    expect(table.colWidths).toEqual([200, 133, 267]);
    const rows = ofType(table, 'tablerow');
    expect(rows.length).toBe(3);
    const header = ofType(rows[0], 'tablecell');
    expect(header.every((c) => ((c.headerState as number) & 1) === 1)).toBe(true);
    expect(header[0].backgroundColor).toBe('#d9e2f3');
    const merged = ofType(rows[1], 'tablecell');
    expect(merged[0]).toMatchObject({ colSpan: 2 });
    expect(merged[1]).toMatchObject({ rowSpan: 2 });
    expect(textOf(merged[0])).toBe('Merged across two');
    expect(blockWith(root, 'After the table.')).toBeTruthy();
  },
  '05-images-inline': ({ root }) => {
    const image = ofType(root, 'image')[0];
    expect(image).toMatchObject({ altText: 'Red and blue', width: 120, height: 60, layout: { wrap: 'inline' } });
    expect(String(image.src)).toMatch(/^data:image\/png;base64,/);
    // The spaces either side of the picture survive.
    const paragraph = ofType(root, 'paragraph')[0];
    expect(textOf(paragraph)).toBe('Inline picture:  after.');
    expect(textNode(root, 'Inline picture: ')).toBeTruthy();
  },
  '06-images-floating': ({ root }) => {
    const image = ofType(root, 'image')[0];
    expect(image).toMatchObject({ altText: 'Floating picture', width: 120, height: 60, layout: { wrap: 'square', align: 'right' } });
  },
  '07-images-cropped': ({ root }) => {
    // Cropping isn't supported: the picture keeps its shown size and alt text.
    const image = ofType(root, 'image')[0];
    expect(image).toMatchObject({ altText: 'Cropped to the red half', width: 60, height: 60 });
  },
  '08-hyperlinks': ({ root }) => {
    const links = ofType(root, 'link');
    expect(links.map((l) => l.url)).toEqual(['https://example.com/page', '#target']);
    expect(blockWith(root, 'Link target heading')?.$).toMatchObject({ kwAnchor: 'target' });
  },
  '09-headers-footers-sections': ({ root, doc }) => {
    expect(blockWith(root, 'Section one body.')).toBeTruthy();
    expect(blockWith(root, 'Section two body.')).toBeTruthy();
    expect(doc.pageLayout.headerText).toContain('Header of section one');
    const breaks = ofType(root, 'sectionbreak');
    expect(breaks.length).toBe(1);
    expect(JSON.stringify(breaks[0].settings)).toContain('Header of section two');
    expect(JSON.stringify(breaks[0].settings)).toContain('Footer of section two');
  },
  '10-page-numbers': ({ root, doc }) => {
    expect(blockWith(root, 'A document whose pages start at 5.')).toBeTruthy();
    expect(doc.pageLayout.pageNumberStart).toBe(5);
    expect(doc.pageLayout.footerText).toContain('{page}');
    expect(doc.pageLayout.footerText).toContain('{pages}');
  },
  '11-footnotes': ({ root }) => {
    const notes = ofType(root, 'note');
    expect(notes.map((n) => [n.kind, n.text])).toEqual([
      ['footnote', 'The first footnote.'],
      ['footnote', 'The second footnote.'],
    ]);
  },
  '12-toc': ({ root }) => {
    const toc = ofType(root, 'toc')[0];
    expect(toc).toBeTruthy();
    expect(root.children?.[0]?.type).toBe('toc');
    expect(blockWith(root, 'Introduction')).toMatchObject({ type: 'heading', tag: 'h1' });
    expect(blockWith(root, 'Background')).toMatchObject({ type: 'heading', tag: 'h2' });
  },
  '13-comments': ({ root, doc }) => {
    const mark = ofType(root, 'mark')[0];
    expect(textOf(mark)).toBe('40 percent');
    const comments = doc.comments ?? [];
    expect(comments.length).toBe(2);
    const first = comments.find((c) => !c.parentId);
    const reply = comments.find((c) => c.parentId);
    expect(first).toMatchObject({ authorName: 'Ana Reviewer', body: 'Is this figure right?' });
    expect((mark.ids as string[])).toContain(first?.id);
    expect(reply?.parentId).toBe(first?.id);
  },
  // Word changes stay as this app's revisions (Review ▸ Word changes accepts or rejects them).
  '14-tracked-changes': ({ root }) => {
    const rev = (text: string) => (textNode(root, text)?.$ as { wordRevision?: Record<string, unknown> } | undefined)?.wordRevision;
    expect(rev('quick')).toMatchObject({ kind: 'delete', author: 'Ana Reviewer' });
    expect(rev('slow')).toMatchObject({ kind: 'insert', author: 'Ana Reviewer' });
    expect(blockWith(root, 'Next paragraph.')).toBeTruthy();
  },
  '15-columns': ({ root }) => {
    expect(blockWith(root, 'Single-column introduction.')).toBeTruthy();
    const brk = ofType(root, 'sectionbreak')[0];
    expect(brk).toMatchObject({ start: 'continuous' });
    expect((brk.settings as { columns?: number }).columns).toBe(2);
  },
  '16-section-breaks': ({ root }) => {
    expect(['Portrait section.', 'Landscape section.', 'Continuous section after it.'].every((t) => blockWith(root, t))).toBe(true);
    const breaks = ofType(root, 'sectionbreak');
    expect(breaks.map((b) => b.start)).toEqual(['nextPage', 'continuous']);
    expect((breaks[0].settings as { orientation?: string }).orientation).toBe('Landscape');
    expect((breaks[1].settings as { orientation?: string }).orientation).toBe('Portrait');
    expect(textOf(root)).not.toContain('KW-SECT');
  },
  '17-page-breaks': ({ root }) => {
    expect((root.children ?? []).map((c) => (c.type === 'pagebreak' ? '|' : textOf(c)))).toEqual([
      'Page one.', '|', 'Page two.', '|', 'Page three, by page break before.',
    ]);
  },
  '18-borders-spacing': ({ root }) => {
    const p = blockWith(root, 'Spaced and indented paragraph with 1.5 line spacing.');
    const css = String((p?.$ as { paragraphStyle?: string } | undefined)?.paragraphStyle);
    expect(css).toContain('margin-left: 48px');
    expect(css).toContain('text-indent: 24px');
    expect(css).toContain('margin-top: 16px');
    expect(css).toContain('margin-bottom: 16px');
    expect(css).toContain('line-height: 1.5');
    // Paragraph borders aren't supported; the text is kept.
    expect(blockWith(root, 'Paragraph with a bottom border.')).toBeTruthy();
  },
};

const files = readdirSync(DIR).filter((n) => n.endsWith('.docx')).sort();

describe('Word fidelity corpus', () => {
  it('has a check for every fixture (and at least 15)', () => {
    expect(files.length).toBeGreaterThanOrEqual(15);
    expect(files.map((f) => f.replace(/\.docx$/, ''))).toEqual(Object.keys(CHECKS).sort());
  });

  for (const file of files) {
    const check = CHECKS[file.replace(/\.docx$/, '')];
    it(`${file}: import, export and re-import`, async () => {
      const first = await importDocumentFile(asFile(readFileSync(path.join(DIR, file)), file));
      const firstRoot = (JSON.parse(first.content) as { root: N }).root;
      check({ root: firstRoot, doc: first });
      expect(first.content).not.toMatch(/⁣/); // no import markers left behind

      const comments = (first.comments ?? []).map((c) => ({ ...c, documentId: 'doc', parentId: c.parentId ?? null }));
      const blob = await lexicalToDocxBlob(JSON.parse(first.content), file, null, first.pageLayout, { comments } as never);
      const second = await importDocumentFile(asFile(await readBlob(blob), file));
      const secondRoot = (JSON.parse(second.content) as { root: N }).root;
      check({ root: secondRoot, doc: second });
      expect(second.content).not.toMatch(/⁣/);
      // The text survives the round trip unchanged.
      expect(textOf(secondRoot)).toBe(textOf(firstRoot));
    }, 20000);
  }

  it('exports links with the Hyperlink style, defined in styles.xml', async () => {
    const file = '08-hyperlinks.docx';
    const first = await importDocumentFile(asFile(readFileSync(path.join(DIR, file)), file));
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(JSON.parse(first.content), file, null, first.pageLayout));
    const documentXml = await zip.file('word/document.xml')!.async('string');
    const stylesXml = await zip.file('word/styles.xml')!.async('string');
    expect(documentXml).toContain('<w:rStyle w:val="Hyperlink"/>');
    expect(stylesXml).toContain('w:styleId="Hyperlink"');
  });
});

describe('Imported Word comments', () => {
  it('get fresh ids each time, marks and replies included', async () => {
    const { freshCommentIds } = await import('../docxFidelity');
    const content = JSON.stringify({ root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'mark', ids: ['a1'], children: [] }] }] } });
    const comments = [
      { id: 'a1', authorName: 'Ana', body: 'Q', createdAt: 1, resolved: false },
      { id: 'b2', authorName: 'Ben', body: 'A', createdAt: 2, resolved: true, parentId: 'a1' },
    ];
    let n = 0;
    const fresh = freshCommentIds(content, comments, () => `new${++n}`);
    expect(fresh.content).toContain('"ids":["new1"]');
    expect(fresh.comments.map((c) => [c.id, c.parentId])).toEqual([['new1', undefined], ['new2', 'new1']]);
  });
});
