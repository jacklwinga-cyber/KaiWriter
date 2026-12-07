/** References: numbering, cross-reference text, and Word export. */
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { crossRefText, indexDocument, lowerRoman, normalizeBookmarkName, noteMark } from '../references';
import { applyTocFields, lexicalToDocxBlob, renumberBookmarks } from '../exportDocx';

const t = (text: string) => ({ type: 'text', text, format: 0, style: '', mode: 'normal', detail: 0, version: 1 });
const p = (...children: unknown[]) => ({ type: 'paragraph', children, format: '', indent: 0, direction: null, version: 1 });

export const refDoc = {
  root: {
    type: 'root',
    children: [
      { type: 'toc', version: 1, levels: 3, entries: [{ level: 1, text: 'Introduction', anchor: 'introduction', page: '1' }, { level: 2, text: 'Methods', anchor: 'methods', page: '2' }] },
      { type: 'heading', tag: 'h1', children: [t('Introduction')], $: { kwAnchor: 'introduction' }, version: 1 },
      p(t('Text'), { type: 'note', version: 1, kind: 'footnote', noteId: 'n1', text: 'First note' }, t(' more'), { type: 'bookmark', version: 1, name: 'Here' }),
      p(t('End'), { type: 'note', version: 1, kind: 'endnote', noteId: 'e1', text: 'An endnote' }, { type: 'note', version: 1, kind: 'footnote', noteId: 'n2', text: 'Second' }),
      { ...p(t('Figure '), { type: 'caption-number', version: 1, label: 'Figure', captionId: 'c1' }, t(': A chart')), $: { kwStyle: 'Caption' } },
      { type: 'heading', tag: 'h2', children: [t('Methods')], $: { kwAnchor: 'methods' }, version: 1 },
      p(t('See '), { type: 'cross-ref', version: 1, target: { kind: 'caption', id: 'c1' }, show: 'labelNumber', cached: '' },
        t(' and '), { type: 'cross-ref', version: 1, target: { kind: 'heading', id: 'introduction' }, show: 'text', cached: '' },
        t(' on page '), { type: 'cross-ref', version: 1, target: { kind: 'heading', id: 'introduction' }, show: 'page', cached: '1' },
        t(', note '), { type: 'cross-ref', version: 1, target: { kind: 'note', id: 'n2' }, show: 'number', cached: '' }),
    ],
    format: '', indent: 0, direction: null, version: 1,
  },
};

describe('references', () => {
  it('numbers notes and captions by document order', () => {
    expect(lowerRoman(4)).toBe('iv');
    expect(noteMark('endnote', 2)).toBe('ii');
    expect(normalizeBookmarkName(' my place-1 ')).toBe('my_place_1');
    expect(normalizeBookmarkName('1abc')).toBe('');
    const index = indexDocument(refDoc.root);
    expect(index.notes.get('n1')).toMatchObject({ number: 1, mark: '1' });
    expect(index.notes.get('n2')).toMatchObject({ number: 2, mark: '2' });
    expect(index.notes.get('e1')).toMatchObject({ number: 1, mark: 'i' });
    expect(index.captions.get('c1')).toMatchObject({ label: 'Figure', number: 1, text: 'Figure 1: A chart' });
    expect(crossRefText(index, { kind: 'caption', id: 'c1' }, 'labelNumber')).toBe('Figure 1');
    expect(crossRefText(index, { kind: 'heading', id: 'methods' }, 'text')).toBe('Methods');
    expect(crossRefText(index, { kind: 'note', id: 'n2' }, 'number')).toBe('2');
    expect(crossRefText(index, { kind: 'bookmark', id: 'gone' }, 'text')).toBeNull();
  });

  it('exports Word fields, notes and a TOC field', async () => {
    const blob = await lexicalToDocxBlob(refDoc, 'Refs');
    const zip = await JSZip.loadAsync(blob);
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('w:fldCharType="begin"');
    expect(xml).toContain('TOC \\o "1-3" \\h \\z \\u');
    expect(xml).toContain('w:fldCharType="end"');
    expect(xml).not.toContain('KWTOC');
    expect(xml).toContain('w:instr="SEQ Figure \\* ARABIC"');
    expect(xml).toContain('w:instr="REF _Refcn_c1 \\h"');
    expect(xml).toContain('w:instr="REF introduction \\h"');
    expect(xml).toContain('w:instr="PAGEREF introduction \\h"');
    expect(xml).toContain('w:instr="NOTEREF _Refn_n2 \\h"');
    expect(xml).toMatch(/w:name="_Refct_c1"/);
    expect(xml).toMatch(/w:name="Here"/);
    const ids = [...xml.matchAll(/<w:bookmarkStart[^>]*w:id="(\d+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(xml).toMatch(/<w:footnoteReference w:id="1"\/>/);
    expect(xml).toMatch(/<w:endnoteReference w:id="1"\/>/);
    const footnotes = await zip.file('word/footnotes.xml')!.async('string');
    expect(footnotes).toContain('First note');
    expect(footnotes).toContain('Second');
    const endnotes = await zip.file('word/endnotes.xml')?.async('string');
    expect(endnotes).toContain('An endnote');
    const settings = await zip.file('word/settings.xml')!.async('string');
    expect(settings).toContain('updateFields');
  });

  it('gives nested bookmarks their own ids', () => {
    const xml = '<w:bookmarkStart w:name="a" w:id="1"/><w:bookmarkStart w:name="b" w:id="1"/><w:bookmarkEnd w:id="1"/><w:bookmarkEnd w:id="1"/><w:bookmarkStart w:name="c" w:id="1"/><w:bookmarkEnd w:id="1"/>';
    expect(renumberBookmarks(xml)).toBe('<w:bookmarkStart w:name="a" w:id="1"/><w:bookmarkStart w:name="b" w:id="2"/><w:bookmarkEnd w:id="2"/><w:bookmarkEnd w:id="1"/><w:bookmarkStart w:name="c" w:id="3"/><w:bookmarkEnd w:id="3"/>');
  });

  it('swaps TOC markers for field characters', () => {
    const out = applyTocFields('<w:p><w:r><w:t xml:space="preserve">KWTOCBEGIN2</w:t></w:r><w:r><w:t>A</w:t></w:r><w:r><w:t xml:space="preserve">KWTOCEND</w:t></w:r></w:p>');
    expect(out).toContain('TOC \\o "1-2"');
    expect(out).toContain('<w:r><w:t>A</w:t></w:r>');
    expect(out).not.toContain('KWTOC');
  });
});

describe('Word import of references', () => {
  it('round-trips notes, captions, cross-references, bookmarks and the TOC', async () => {
    const { importDocumentFile } = await import('../importDocument');
    const blob = await lexicalToDocxBlob(refDoc, 'Refs');
    const bytes = await (await JSZip.loadAsync(blob)).generateAsync({ type: 'arraybuffer' });
    const file = new File([bytes as BlobPart], 'refs.docx');
    const { content } = await importDocumentFile(file);
    const state = JSON.parse(content) as { root: { children: Array<Record<string, unknown> & { children?: Array<Record<string, unknown>> }> } };
    const all: Array<Record<string, unknown>> = [];
    const walk = (n: { children?: unknown[] }) => { for (const c of (n.children ?? []) as Array<Record<string, unknown>>) { all.push(c); walk(c as { children?: unknown[] }); } };
    walk(state.root);
    expect(content).not.toContain('KWR|');
    const toc = state.root.children[0];
    expect(toc.type).toBe('toc');
    expect(toc.levels).toBe(3);
    expect((toc.entries as Array<{ text: string }>).map((e) => e.text)).toEqual(['Introduction', 'Methods']);
    const notes = all.filter((n) => n.type === 'note');
    expect(notes.map((n) => [n.kind, n.text, n.noteId])).toEqual([['footnote', 'First note', 'n1'], ['endnote', 'An endnote', 'e1'], ['footnote', 'Second', 'n2']]);
    expect(all.find((n) => n.type === 'caption-number')).toMatchObject({ label: 'Figure', captionId: 'c1' });
    expect(all.find((n) => n.type === 'bookmark')).toMatchObject({ name: 'Here' });
    const refs = all.filter((n) => n.type === 'cross-ref');
    expect(refs.map((r) => [r.target, r.show])).toEqual([
      [{ kind: 'caption', id: 'c1' }, 'number'],
      [{ kind: 'heading', id: 'introduction' }, 'text'],
      [{ kind: 'heading', id: 'introduction' }, 'page'],
      [{ kind: 'note', id: 'n2' }, 'number'],
    ]);
    const index = indexDocument(state.root);
    expect(index.captions.get('c1')?.text).toBe('Figure 1: A chart');
  });

  it('reads Word’s own complex fields', async () => {
    const { markReferenceFields } = await import('../docxReferenceImport');
    const run = (inner: string) => `<w:r>${inner}</w:r>`;
    const xml = `<w:body><w:p>${run('<w:t>See </w:t>')}${run('<w:fldChar w:fldCharType="begin"/>')}${run('<w:instrText xml:space="preserve"> REF _Ref123 \\h </w:instrText>')}${run('<w:fldChar w:fldCharType="separate"/>')}${run('<w:t>Table 2</w:t>')}${run('<w:fldChar w:fldCharType="end"/>')}</w:p>`
      + `<w:p>${run('<w:fldChar w:fldCharType="begin"/>')}${run('<w:instrText> TOC \\o "1-2" \\h </w:instrText>')}${run('<w:fldChar w:fldCharType="separate"/>')}${run('<w:t>A</w:t>')}</w:p><w:p>${run('<w:t>B</w:t>')}${run('<w:fldChar w:fldCharType="end"/>')}</w:p><w:p>${run('<w:t>After</w:t>')}</w:p></w:body>`;
    const out = markReferenceFields(xml)!;
    expect(out).toContain('⁣KWR|ref|_Ref123|Table%202⁣');
    expect(out).toContain('⁣KWR|toc|2⁣');
    expect(out).not.toContain('<w:t>A</w:t>');
    expect(out).not.toContain('<w:t>B</w:t>');
    expect(out).toContain('<w:t>After</w:t>');
    expect(out).toContain('<w:t>See </w:t>');
  });
});

describe('PDF references', () => {
  const filler = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. '.repeat(6);
  const children = [...refDoc.root.children];
  for (let k = 0; k < 12; k += 1) children.push(p(t(`Para ${k}. ${filler}`), { type: 'note', version: 1, kind: 'footnote', noteId: `x${k}`, text: `Filler note ${k}` }));
  const long = { root: { ...refDoc.root, children } };

  it('lays out until footnote pages settle, then prints each on its page', async () => {
    const { lexicalToPdfDefinition } = await import('../pdfDocument');
    const { prepareReferences, footnotesByPage } = await import('../pdfReferences');
    const pages = new Map([['kwref-1', [1]], ['kwref-2', [1, 2]]]);
    const refs = prepareReferences(long.root as never, pages);
    expect(refs.footnotes.map((n) => n.text).slice(0, 2)).toEqual(['First note', 'Second']);
    // The note at the end of a paragraph over pages 1–2 goes on page 2.
    expect([...footnotesByPage(refs)].map(([page, notes]) => [page, notes.map((n) => n.text)])).toEqual([[1, ['First note']], [2, ['Second']]]);
    const recorded = new Map<string, number[]>();
    const def = lexicalToPdfDefinition(long, { title: 'Refs', blockPages: pages, recordBlockPages: recorded });
    expect(typeof def.pageBreakBefore).toBe('function');
    const footer = (def.footer as (p: number, t: number) => unknown)(1, 3);
    expect(JSON.stringify(footer)).toContain('First note');
    const text = JSON.stringify(def.content);
    expect(text).toContain('"text":"Contents"');
    expect(text).toContain('An endnote');
    expect(text).toContain('"text":"Figure 1"');
  });

  it('renders the PDF', async () => {
    const { lexicalToPdfBlob } = await import('../exportPdf');
    const blob = await lexicalToPdfBlob(long, 'Refs');
    const raw = await new Promise<string>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as string); r.readAsBinaryString(blob); });
    expect(raw.startsWith('%PDF')).toBe(true);
    expect(raw).toMatch(/\/Type \/Pages[\s\S]*?\/Count 4/);
  }, 60000);
});
