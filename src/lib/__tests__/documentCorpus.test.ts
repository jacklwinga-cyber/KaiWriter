/**
 * Document compatibility corpus: every Word file in fixtures/docx (feature fixtures),
 * fixtures/docx/genuine-word (files saved by Microsoft Word) and fixtures/corpus (realistic
 * business documents, scripts/generate-corpus.py) is opened, then saved and reopened as
 * Word, HTML, Markdown, Rich Text and plain text. Text, headings, tables, list items, pictures, quotes
 * and notes must survive each round trip, except the losses listed in KNOWN_LOSSES, which
 * docs/DOCUMENT_COMPATIBILITY.md explains. A new loss fails the test.
 */
import { describe, expect, it, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { importDocumentFile, htmlToEditorState } from '../importDocument';
import { lexicalToDocxBlob } from '../exportDocx';
import { editorStateToHtml, editorStateToMarkdown, markdownToEditorState } from '../markdownDocument';
import { lexicalToPlainText } from '../exportPlainText';
import { editorStateToRtf } from '../rtfDocument';

vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));
const readBlob = (blob: Blob) => new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });
const asFile = (b: Uint8Array | ArrayBuffer | string, n: string) => new NodeFile([typeof b === 'string' ? b : b instanceof Uint8Array ? b : new Uint8Array(b)], n) as unknown as File;

interface N { type: string; text?: string; children?: N[] }
type State = { root: N };
const all = (n: N): N[] => [n, ...(n.children ?? []).flatMap(all)];
const words = (s: string) => s.normalize('NFC').replace(/[\u00a0\u2007\u202f]/g, ' ').split(/[^\p{L}\p{N}£€$%]+/u).filter(Boolean);

type Format = 'docx' | 'html' | 'md' | 'rtf' | 'txt';
type Measure = 'words' | 'heading' | 'table' | 'listitem' | 'image' | 'quote' | 'notes';
function measure(state: State): Record<Measure, string> {
  const nodes = all(state.root);
  const count = (t: string) => String(nodes.filter((n) => n.type === t).length);
  return {
    words: words(lexicalToPlainText(state as never)).join(' '),
    heading: count('heading'), table: count('table'), listitem: count('listitem'), image: count('image'), quote: count('quote'),
    notes: nodes.filter((n) => n.type === 'note').map((n) => n.text).join(' | '),
  };
}

/** What each format cannot carry, per file: format → measures that may change. */
const KNOWN_LOSSES: Record<string, Partial<Record<Format, Measure[]>>> = {};
// Plain text keeps only words: structure and notes are not part of a .txt file.
const TXT_KEEPS: Measure[] = ['words'];

const DIRS = ['fixtures/docx', 'fixtures/docx/genuine-word', 'fixtures/corpus'];
const FILES = DIRS.flatMap((d) => readdirSync(path.resolve(__dirname, d)).filter((f) => f.endsWith('.docx')).map((f) => ({ dir: d, file: f })));

async function roundTrip(format: Format, state: State, layout: unknown, name: string): Promise<State> {
  switch (format) {
    case 'docx': return JSON.parse((await importDocumentFile(asFile(await readBlob(await lexicalToDocxBlob(state as never, name, null, layout as never)), name))).content);
    case 'html': return JSON.parse(htmlToEditorState(editorStateToHtml(state, name)));
    case 'md': return JSON.parse(markdownToEditorState(editorStateToMarkdown(state)));
    case 'rtf': return JSON.parse((await importDocumentFile(asFile((await editorStateToRtf(state)).rtf, name.replace(/\.docx$/, '.rtf')))).content);
    case 'txt': return JSON.parse((await importDocumentFile(asFile(lexicalToPlainText(state as never), name.replace(/\.docx$/, '.txt')))).content);
  }
}

describe('document compatibility corpus', () => {
  it('has at least 30 documents, including genuine Word files and realistic business documents', () => {
    expect(FILES.length).toBeGreaterThanOrEqual(30);
    expect(FILES.filter((f) => f.dir.endsWith('genuine-word')).length).toBeGreaterThanOrEqual(5);
    expect(FILES.filter((f) => f.dir.endsWith('corpus')).length).toBeGreaterThanOrEqual(10);
  });

  it.each(FILES)('$file keeps its content through Word, HTML, Markdown, Rich Text and plain text', async ({ dir, file }) => {
    const opened = await importDocumentFile(asFile(readFileSync(path.resolve(__dirname, dir, file)), file));
    const state = JSON.parse(opened.content) as State;
    const before = measure(state);
    for (const format of ['docx', 'html', 'md', 'rtf', 'txt'] as const) {
      const after = measure(await roundTrip(format, state, opened.pageLayout, file));
      const may = KNOWN_LOSSES[file]?.[format] ?? [];
      const keeps = format === 'txt' ? TXT_KEEPS : (Object.keys(before) as Measure[]);
      for (const m of keeps) if (!may.includes(m)) expect(`${format} ${m}: ${after[m]}`).toBe(`${format} ${m}: ${before[m]}`);
      // A listed loss must still keep every original word (a contents list only adds text).
      if (may.includes('words')) for (const w of new Set(before.words.split(' '))) expect(after.words.split(' ')).toContain(w);
    }
  }, 120000);
});

describe('structures found missing by the corpus', () => {
  it('opens lists whose numbering comes from a Word paragraph style ("List Bullet", "List Number")', async () => {
    const st = JSON.parse((await importDocumentFile(asFile(readFileSync(path.resolve(__dirname, 'fixtures/corpus/03-cv.docx')), 'cv.docx'))).content) as State;
    const lists = all(st.root).filter((n) => n.type === 'list') as Array<N & { listType?: string }>;
    expect(lists.length).toBeGreaterThan(0);
    expect(lists.every((l) => l.listType === 'bullet')).toBe(true);
    expect(all(st.root).filter((n) => n.type === 'listitem').length).toBe(9);
    const minutes = JSON.parse((await importDocumentFile(asFile(readFileSync(path.resolve(__dirname, 'fixtures/corpus/04-meeting-minutes.docx')), 'm.docx'))).content) as State;
    expect((all(minutes.root).filter((n) => n.type === 'list') as Array<N & { listType?: string }>).map((l) => l.listType)).toEqual(['number']);
  });

  it('keeps footnote text through HTML and Markdown', async () => {
    const st = JSON.parse((await importDocumentFile(asFile(readFileSync(path.resolve(__dirname, 'fixtures/docx/11-footnotes.docx')), 'f.docx'))).content) as State;
    const html = editorStateToHtml(st, 'f');
    expect(html).toContain('data-notes="footnote"');
    expect(html).toContain('The first footnote.');
    expect(editorStateToMarkdown(st)).toContain('[^1]: The first footnote.');
    for (const back of [htmlToEditorState(html), markdownToEditorState(editorStateToMarkdown(st))]) {
      const notes = all((JSON.parse(back) as State).root).filter((n) => n.type === 'note').map((n) => n.text);
      expect(notes).toEqual(['The first footnote.', 'The second footnote.']);
      expect(back).not.toContain('[^1]');
    }
  });

  it('defines the Quote style in exported Word files so quotes stay quotes', async () => {
    const st = { root: { type: 'root', children: [{ type: 'quote', children: [{ type: 'text', text: 'Quoted words', format: 0 }] }] } };
    const back = JSON.parse((await importDocumentFile(asFile(await readBlob(await lexicalToDocxBlob(st as never, 'q')), 'q.docx'))).content) as State;
    expect(all(back.root).some((n) => n.type === 'quote')).toBe(true);
  });
});

describe('table of contents through HTML and Markdown', () => {
  it('reopens as a table of contents with its entries', async () => {
    const file = '12-toc.docx';
    const opened = await importDocumentFile(asFile(readFileSync(path.resolve(__dirname, 'fixtures/docx', file)), file));
    const state = JSON.parse(opened.content) as State;
    const toc = (s: State) => all(s.root).filter((n) => n.type === 'toc').map((n) => JSON.stringify((n as unknown as { entries: unknown }).entries));
    expect(toc(state).length).toBe(1);
    for (const format of ['html', 'md', 'rtf'] as const) expect(toc(await roundTrip(format, state, opened.pageLayout, file))).toEqual(toc(state));
    // Markdown viewers show the entries as a list; the settings sit in a hidden comment.
    const md = editorStateToMarkdown(state);
    expect(md).toMatch(/^<!-- kw:toc \{/m);
    expect(md).toMatch(/^- \S/m);
  });
});
