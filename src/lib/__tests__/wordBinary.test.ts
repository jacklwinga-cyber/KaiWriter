/**
 * Word 97–2003 (.doc) import, checked against files saved by Word (Apache POI test data),
 * LibreOffice's own reading of them, and the .docx corpus saved as .doc by LibreOffice.
 * See fixtures/doc/README.md.
 */
import { describe, expect, it, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { importDocumentFile, htmlToEditorState } from '../importDocument';
import { lexicalToPlainText } from '../exportPlainText';
import { wordBinaryToHtml } from '../wordBinary';

vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));

interface N { type: string; text?: string; tag?: string; listType?: string; url?: string; colSpan?: number; rowSpan?: number; src?: string; width?: number; children?: N[] }
const all = (n: N): N[] => [n, ...(n.children ?? []).flatMap(all)];
const FIX = path.resolve(__dirname, 'fixtures/doc');
const read = (dir: string, f: string) => new Uint8Array(readFileSync(path.join(FIX, dir, f)));
// Comment and drawing markers are turned into comment marks and drawings by importDocumentFile; these checks read the HTML directly.
const open = async (dir: string, f: string) => (JSON.parse(htmlToEditorState((await wordBinaryToHtml(read(dir, f))).html.replace(/\u2063KW(?:[RD]\||-SECT:)[^\u2063]*\u2063/g, ''))) as { root: N }).root;
// The same split as Python's re.split(r'[\W_]+') used for libreoffice-words.json.
const words = (s: string) => s.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
const LO = JSON.parse(readFileSync(path.join(FIX, 'word/libreoffice-words.json'), 'utf8')) as Record<string, string[]>;
// LibreOffice's text export writes list numbers as words and glues note marks onto the word before them.
const LO_ADJUST: Record<string, (w: string[]) => string[]> = {
  'footnote.doc': () => ['Test', 'text'],
  'endingnote.doc': () => ['Text', 'text', 'text'],
  'test-fields.doc': (w) => w.map((x) => (x === 'endnotei' ? 'endnote' : x === 'footnote1' ? 'footnote' : x)),
};
const LIST_FILES = new Set(['simple-list.doc', 'lists-margins.doc']);
/** LibreOffice's words with one list number per list item removed, matched against ours in order. */
function withoutListNumbers(lo: string[], ours: string[], items: number): string[] | null {
  const out: string[] = [];
  let removed = 0, k = 0;
  for (const w of lo) {
    if (ours[k] === w) { out.push(w); k += 1; } else if (/^\d+$/.test(w) && removed < items) removed += 1; else return null;
  }
  return removed === items ? out : null;
}

describe('Word 97–2003 files saved by Word', () => {
  const refused: Record<string, RegExp> = {
    'Word6.doc': /older version of Word/,
    'word2.doc': /older version of Word/,
    'PasswordProtected.doc': /password-protected/,
  };
  const files = readdirSync(path.join(FIX, 'word')).filter((f) => f.endsWith('.doc'));

  it.each(files.filter((f) => LO[f] && !refused[f] && !f.startsWith('clusterfuzz')))('%s has the same words LibreOffice reads', async (f) => {
    const root = await open('word', f);
    const ours = words(lexicalToPlainText({ root } as never));
    if (LIST_FILES.has(f)) expect(withoutListNumbers(LO[f], ours, all(root).filter((n) => n.type === 'listitem').length)).toEqual(ours);
    else expect(ours).toEqual((LO_ADJUST[f] ?? ((w) => w))(LO[f]));
  });

  it.each(Object.entries(refused))('%s is refused with a clear message', async (f, message) => {
    await expect(wordBinaryToHtml(read('word', f))).rejects.toThrow(message);
  });

  it('refuses damaged files without crashing', async () => {
    for (const f of files.filter((x) => x.startsWith('clusterfuzz'))) {
      try { await wordBinaryToHtml(read('word', f)); } catch (e) { expect((e as Error).message).toMatch(/damaged|not a Word|older version/); }
    }
  });

  it('keeps lists, tables, links, notes, pictures, formatting and page breaks', async () => {
    const list = all(await open('word', 'simple-list.doc'));
    expect(list.filter((n) => n.type === 'list').map((n) => n.listType)).toEqual(['number']);
    expect(list.filter((n) => n.type === 'listitem').length).toBe(3);

    const table = all(await open('word', 'simple-table.doc'));
    expect(table.filter((n) => n.type === 'tablerow').length).toBe(2);
    expect(table.filter((n) => n.type === 'tablecell').length).toBe(6);

    // Merged cells match LibreOffice's reading: rows of 3+2, 1+1+2+1, 1+1+2+1 and 5 columns.
    const merges = all(await open('word', 'table-merges.doc'));
    expect(merges.filter((n) => n.type === 'tablerow').map((r) => (r.children ?? []).map((c) => c.colSpan ?? 1).join('+'))).toEqual(['3+2', '1+1+2+1', '1+1+2+1', '5']);

    expect(all(await open('word', 'hyperlink.doc')).find((n) => n.type === 'link')?.url).toBe('http://testuri.org/');

    const notes = all(await open('word', 'footnote.doc')).filter((n) => n.type === 'note');
    expect(notes.map((n) => n.text)).toEqual(['TestFootnote', 'TestEndnote']);

    const images = all(await open('word', 'two_images.doc')).filter((n) => n.type === 'image');
    expect(images.map((n) => n.src?.slice(0, 22))).toEqual(['data:image/jpeg;base64', 'data:image/png;base64,']);
    expect(images[0].width).toBe(27); // 0.71 cm, as LibreOffice shows it
    expect(all(await open('word', 'PngPicture.doc')).filter((n) => n.type === 'image').length).toBe(1); // a floating picture

    const text = all(await open('word', 'test2.doc')).filter((n) => n.type === 'text') as (N & { format: number })[];
    expect(text.find((n) => n.text === 'bold')!.format & 1).toBe(1);
    expect(text.find((n) => n.text === 'italic')!.format & 2).toBe(2);
    expect(text.find((n) => n.text === 'underlined')!.format & 8).toBe(8);

    const sample = all(await open('word', 'SampleDoc.doc'));
    expect(sample.filter((n) => n.type === 'pagebreak').length).toBe(1);
  });

  it('opens a .doc file from the Open dialog with an import report', async () => {
    const opened = await importDocumentFile(new NodeFile([read('word', 'two_images.doc')], 'Report.doc') as unknown as File);
    expect(opened.name).toBe('Report');
    expect(opened.warnings.join(' ')).toMatch(/Word 97–2003/);
  });
});

interface Measure { words: string; heading: number; table: number; listitem: number; image: number; quote: number; notes: string }
function measure(root: N): Measure {
  const ns = all(root);
  const c = (t: string) => ns.filter((n) => n.type === t).length;
  return {
    words: lexicalToPlainText({ root } as never).normalize('NFC').replace(/[\u00a0\u2007\u202f\u2011]/g, ' ').split(/[^\p{L}\p{N}£€$%]+/u).filter(Boolean).join(' '),
    heading: c('heading'), table: c('table'), listitem: c('listitem'), image: c('image'), quote: c('quote'),
    notes: ns.filter((n) => n.type === 'note').map((n) => n.text).join(' | '),
  };
}

describe('the .docx corpus saved as .doc by LibreOffice', () => {
  const ORIGINALS = ['docx', 'docx/genuine-word', 'corpus'].flatMap((d) => readdirSync(path.resolve(__dirname, 'fixtures', d)).filter((f) => f.endsWith('.docx')).map((f) => ({ dir: d, file: f })));
  // LibreOffice drops this file's checkbox content controls when it saves .doc; its own reading of the .doc lacks them too.
  const LIBREOFFICE_LOSS = new Set(['checkboxes.docx']);

  it('covers every corpus file', () => {
    expect(readdirSync(path.join(FIX, 'converted')).length).toBe(ORIGINALS.length);
  });

  it.each(ORIGINALS)('$file opens with the same content as the .docx', async ({ dir, file }) => {
    const docx = await importDocumentFile(new NodeFile([readFileSync(path.resolve(__dirname, 'fixtures', dir, file))], file) as unknown as File);
    const a = measure((JSON.parse(docx.content) as { root: N }).root);
    const b = measure(await open('converted', file.replace(/\.docx$/, '.doc')));
    if (LIBREOFFICE_LOSS.has(file)) { expect({ ...b, words: '' }).toEqual({ ...a, words: '' }); return; }
    expect(b).toEqual(a);
  }, 60000);
});

describe('sections from .doc', () => {
  type S = N & { start?: string; settings?: Record<string, unknown> };
  const breaks = (content: string) => (all((JSON.parse(content) as { root: N }).root) as S[]).filter((n) => n.type === 'sectionbreak')
    .map((n) => ({ start: n.start, ...Object.fromEntries(['pageSize', 'orientation', 'margins', 'columns', 'headerText', 'footerText'].filter((k) => n.settings?.[k] !== undefined).map((k) => [k, n.settings![k]])) }));
  it('reads a Word file whose second section is continuous with three columns (as LibreOffice reads it)', async () => {
    const opened = await importDocumentFile(new NodeFile([read('word', 'Bug53453Section.doc')], 'a.doc') as unknown as File);
    expect(breaks(opened.content)).toEqual([{ start: 'continuous', columns: 3 }]);
    expect(opened.pageLayout).toMatchObject({ pageSize: 'A4', orientation: 'Portrait' });
    expect(opened.warnings.join(' ')).toMatch(/2 sections/);
  }, 60000);

  it.each(['09-headers-footers-sections.docx', '15-columns.docx', '16-section-breaks.docx', '07-newsletter-columns.docx', '08-report-picture-landscape.docx', 'Headers.docx'])('%s keeps the same section breaks and their settings as the .docx', async (file) => {
    const dir = ['docx', 'docx/genuine-word', 'corpus'].find((d) => readdirSync(path.resolve(__dirname, 'fixtures', d)).includes(file))!;
    const docx = await importDocumentFile(new NodeFile([readFileSync(path.resolve(__dirname, 'fixtures', dir, file))], file) as unknown as File);
    const doc = await importDocumentFile(new NodeFile([read('converted', file.replace(/\.docx$/, '.doc'))], 'a.doc') as unknown as File);
    expect(doc.content).not.toContain('KW-SECT:');
    expect(breaks(doc.content).length).toBeGreaterThan(0);
    // LibreOffice saves 16-section-breaks' continuous break as a new page (its own reading of the .doc says nextPage too).
    const expected = breaks(docx.content).map((x) => (file === '16-section-breaks.docx' && x.start === 'continuous' ? { ...x, start: 'nextPage' } : x));
    expect(breaks(doc.content)).toEqual(expected);
    for (const k of ['pageSize', 'orientation', 'margins', 'columns'] as const) expect([k, doc.pageLayout[k] ?? 1]).toEqual([k, docx.pageLayout[k] ?? 1]);
  }, 60000);
});

describe('headers, footers and page layout from .doc', () => {
  // Expected values are LibreOffice's reading of each file, saved as .docx and opened by KaiWriter's .docx import.
  it.each([
    ['SimpleHeadThreeColFoot.doc', { headerText: 'I am some simple header text here', footerText: 'Footer Left\tFooter Middle Footer Right' }],
    ['ThreeColHeadFoot.doc', { headerText: 'First header column!\tMid header Right header!', footerText: 'Footer Left\tFooter Middle Footer Right' }],
    ['FancyFoot.doc', { headerText: undefined, footerText: 'This is a fancy alphabet footer, with page number and everything\tPage {page}' }],
    ['HeaderWithMacros.doc', { headerText: 'HEADER GOES HERE. 8/12/2008 Eric Roch', footerText: 'FOOTER GOES HERE.' }],
    ['NoHeadFoot.doc', { headerText: undefined, footerText: undefined }],
  ])('%s', async (f, expected) => {
    const { pageLayout } = await wordBinaryToHtml(read('word', f));
    expect({ headerText: pageLayout?.headerText, footerText: pageLayout?.footerText }).toEqual(expected);
    expect(pageLayout).toMatchObject({ pageSize: 'Letter', orientation: 'Portrait' });
  });

  it('reads first-page, odd and even headers, margins and page numbering the same as the original .docx', async () => {
    const docx = await importDocumentFile(new NodeFile([readFileSync(path.join(FIX, 'headers/firstoddeven.docx'))], 'a.docx') as unknown as File);
    const doc = await importDocumentFile(new NodeFile([read('headers', 'firstoddeven.doc')], 'a.doc') as unknown as File);
    expect(doc.pageLayout).toMatchObject({
      pageSize: 'A4', margins: 'Custom', customMargins: { top: 1080, right: 1800, bottom: 1080, left: 1800 },
      headerText: 'Odd page header', footerText: '\t\tPage {page}',
      differentFirstPage: true, firstHeaderText: 'Cover header', firstFooterText: 'Confidential',
      differentOddEven: true, evenHeaderText: '\tEven page header', evenFooterText: 'Page {page} of {pages}',
      pageNumberStart: 3, pageNumberFormat: 'lowerRoman',
    });
    const keys = ['pageSize', 'orientation', 'margins', 'customMargins', 'headerText', 'footerText', 'differentFirstPage', 'firstHeaderText', 'firstFooterText', 'differentOddEven', 'evenHeaderText', 'evenFooterText', 'pageNumberStart', 'pageNumberFormat'] as const;
    for (const k of keys) expect([k, doc.pageLayout[k]]).toEqual([k, docx.pageLayout[k]]);
  }, 60000);

  it.each(['09-headers-footers-sections.docx', '10-page-numbers.docx', 'Headers.docx', 'IllustrativeCases.docx'])('%s keeps its headers, footers and page numbering when saved as .doc', async (file) => {
    const dir = ['docx', 'docx/genuine-word', 'corpus'].find((d) => readdirSync(path.resolve(__dirname, 'fixtures', d)).includes(file))!;
    const docx = await importDocumentFile(new NodeFile([readFileSync(path.resolve(__dirname, 'fixtures', dir, file))], file) as unknown as File);
    const doc = await importDocumentFile(new NodeFile([read('converted', file.replace(/x$/, ''))], file.replace(/x$/, '')) as unknown as File);
    const pick = (l: typeof doc.pageLayout) => ({ pageSize: l.pageSize, margins: l.margins, customMargins: l.customMargins, headerText: l.headerText, footerText: l.footerText, pageNumberStart: l.pageNumberStart, pageNumberFormat: l.pageNumberFormat, differentFirstPage: l.differentFirstPage });
    expect(pick(doc.pageLayout)).toEqual(pick(docx.pageLayout));
    expect(doc.pageLayout.headerText || doc.pageLayout.footerText || doc.pageLayout.pageNumberStart).toBeTruthy();
  }, 60000);
});

describe('comments from .doc', () => {
  // Expected values are LibreOffice's reading of each file (saved as .docx: author, text, and whether the comment covers text).
  it.each([
    ['word', 'footnote.doc', [{ authorName: 'Maxim Valyanskiy', body: 'TestComment', quote: undefined }]],
    ['word', 'test-fields.doc', [{ authorName: 'Fridrich Strba', body: 'Field in comment: 19/11/2010', quote: 'here' }]],
    ['word', 'MarkAuthorsTable.doc', [
      { authorName: 'Ryan Lauck', body: 'Test comment', quote: undefined },
      { authorName: 'Unknown', body: 'Who are the Project Managers?', quote: undefined },
      { authorName: 'Unknown', body: 'What Diagram', quote: undefined },
    ]],
    // LibreOffice keeps only the first comment of the thread when it saves .doc; the reply is its loss.
    ['converted', '13-comments.doc', [{ authorName: 'Ana Reviewer', body: 'Is this figure right?', quote: '40 percent' }]],
  ])('%s/%s', async (dir, f, expected) => {
    const opened = await importDocumentFile(new NodeFile([read(dir, f)], f) as unknown as File);
    expect((opened.comments ?? []).map((c) => ({ authorName: c.authorName, body: c.body, quote: c.quote }))).toEqual(expected);
    expect(opened.content).not.toContain('KWR|');
    expect(opened.warnings).toContain(`Imported ${expected.length} comment${expected.length === 1 ? '' : 's'} from Word.`);
    const marks = all((JSON.parse(opened.content) as { root: N }).root).filter((n) => n.type === 'mark');
    expect(marks.length > 0).toBe(expected.some((c) => c.quote));
  });

  it('reads comment dates (Word 2002 and later) as LibreOffice does', async () => {
    const dates = async (dir: string, f: string) => ((await importDocumentFile(new NodeFile([read(dir, f)], f) as unknown as File)).comments ?? []).map((c) => new Date(c.createdAt).toISOString().slice(0, 16));
    expect(await dates('word', 'footnote.doc')).toEqual(['2009-06-22T14:46']);
    expect(await dates('word', 'test-fields.doc')).toEqual(['2010-11-19T14:56']);
    expect(await dates('converted', '13-comments.doc')).toEqual(['2026-01-02T10:00']);
    // The other two comments have no date (LibreOffice shows 0-00-00); they get the time the file was opened.
    const before = Date.now();
    const marks = (await importDocumentFile(new NodeFile([read('word', 'MarkAuthorsTable.doc')], 'a.doc') as unknown as File)).comments!;
    expect(new Date(marks[0].createdAt).toISOString().slice(0, 16)).toBe('2010-05-26T09:12');
    expect(marks.slice(1).every((c) => c.createdAt >= before)).toBe(true);
  });

  it('ties a ranged comment to exactly its text', async () => {
    const opened = await importDocumentFile(new NodeFile([read('converted', '13-comments.doc')], 'a.doc') as unknown as File);
    const docx = await importDocumentFile(new NodeFile([readFileSync(path.resolve(__dirname, 'fixtures/docx/13-comments.docx'))], 'a.docx') as unknown as File);
    const marked = (content: string) => all((JSON.parse(content) as { root: N }).root).filter((n) => n.type === 'mark').map((m) => all(m).map((n) => n.text ?? '').join(''));
    expect(marked(opened.content)).toEqual(marked(docx.content));
  });
});

describe('text boxes from .doc', () => {
  type D = N & { drawing?: { shape: string; text: string; fill: string | null; stroke: string | null }; height?: number; layout?: { wrap: string; offsetX: number; offsetY: number } };
  const boxes = async (f: string) => {
    const opened = await importDocumentFile(new NodeFile([read('word', f)], f) as unknown as File);
    expect(opened.content).not.toContain('KWD|');
    return { opened, boxes: (all((JSON.parse(opened.content) as { root: N }).root) as D[]).filter((n) => n.drawing) };
  };

  it('keeps text boxes as editable text boxes with their text, size, wrapping and outline (as LibreOffice reads them)', async () => {
    const { boxes: b } = await boxes('Bug46817.doc');
    expect(b).toHaveLength(2);
    // LibreOffice's text for the first box (its .docx): a two-column table, one row per line here.
    const lo = ['Nazwa', 'Nazwisko osoby upoważnionej do kontaktów', 'Gmina Cekcyn', 'Elżbieta Czubak, Teresa Jaśtak', 'Adres', 'Kod pocztowy', 'ul. Szkolna 2', '89-511', 'Miejscowość', 'Województwo', 'Cekcyn', 'kujawsko-pomorskie', 'Telefon', 'Faks', '052 3347550', '052 3364087', 'Poczta elektroniczna (e-mail)', 'Adres internetowy (URL)', 'inwestycje.cekcyn@las.pl', 'www.cekcyn.las.pl'];
    expect(b[0].drawing!.text).toBe(lo.map((c, i) => (i % 2 ? `${c}\n` : `${c}\t`)).join('').trim());
    expect(b[1].drawing!.text).toContain('Przedsiębiorstwo Robót Melioracyjnych i Ochrony Środowiska „EKOMEL” Sp. z o.o.');
    expect(b.map((n) => [n.drawing!.shape, n.width, n.drawing!.fill, n.drawing!.stroke, n.layout!.wrap])).toEqual([['textbox', 605, '#FFFFFF', null, 'front'], ['textbox', 605, '#FFFFFF', null, 'front']]);
  }, 60000);

  it('places a text box where Word anchors it', async () => {
    const { boxes: b, opened } = await boxes('test-fields.doc');
    // LibreOffice: 241 × 34 px, in front of the text, 187 px from the column; field results are kept as Word saved them.
    expect(b.map((n) => [n.drawing!.text, n.width, n.height, n.layout!.wrap, n.layout!.offsetX, n.drawing!.stroke])).toEqual([['Field in text box: 2', 240, 33, 'front', 187, '#000000']]);
    expect(opened.warnings.join(' ')).toMatch(/text boxes/);
    expect(opened.warnings.join(' ')).not.toMatch(/floating picture or shape was left out/);
  }, 60000);

  it('draws the text boxes inside a group where they sit in it (as LibreOffice reads them)', async () => {
    const { boxes: b, opened } = await boxes('Bug41898.doc');
    // LibreOffice: a 552 × 324 px drawing canvas (no fill, no outline) holding two 288 × 36 px text boxes at (48, 48) and (48, 108).
    expect(b.map((n) => [n.drawing!.text, n.width, n.height, (n as N & { offsetX: number }).offsetX, (n as N & { offsetY: number }).offsetY]))
      .toEqual([['すれはテキスト行です。', 288, 36, 48, 48], ['This is a line of text.', 288, 36, 48, 108]]);
    expect(opened.warnings.join(' ')).not.toMatch(/left out/);
  }, 60000);
});

describe('drawn shapes and lines from .doc', () => {
  type D = N & { drawing?: { shape: string; text: string; fill: string | null; stroke: string | null; strokeWidth: number; dir?: string }; height?: number; layout?: { wrap: string } };
  const drawn = async (dir: string, f: string) => {
    const opened = await importDocumentFile(new NodeFile([read(dir, f)], f) as unknown as File);
    expect(opened.content).not.toContain('KWD|');
    return { opened, shapes: (all((JSON.parse(opened.content) as { root: N }).root) as D[]).filter((n) => n.drawing) };
  };

  it('keeps Word lines with their colour, weight and length (as LibreOffice reads them)', async () => {
    const { shapes, opened } = await drawn('word', 'Bug47286.doc');
    // LibreOffice: two flat green lines, 6471285 and 6377940 EMU long, 69840 EMU thick, no wrapping.
    expect(shapes.map((n) => [n.drawing!.shape, n.drawing!.stroke, n.drawing!.strokeWidth, n.width, n.drawing!.dir ?? 'ltr', n.layout!.wrap]))
      .toEqual([['line', '#008000', 7.5, 679, 'ltr', 'front'], ['line', '#008000', 7.5, 670, 'ltr', 'front']]);
    expect(opened.warnings.join(' ')).toMatch(/drawn shapes and lines/);
  }, 60000);

  it('keeps Word rectangles and ovals, alone and in a group, with their fill, outline and places', async () => {
    const { shapes, opened } = await drawn('word', 'WithArtShapes.doc');
    // LibreOffice: a 99ccff rectangle with a thin black outline, then a group of a 187 × 84 px rectangle
    // at (0, 60) and a 224 × 120 px oval at (97, 0) in the group.
    expect(shapes.map((n) => [n.drawing!.shape, n.drawing!.fill, n.drawing!.stroke, n.drawing!.strokeWidth, n.width, n.height]))
      .toEqual([['rect', '#99CCFF', '#000000', 1, 241, 116], ['rect', '#99CCFF', '#000000', 1, 187, 84], ['ellipse', '#99CCFF', '#000000', 1, 224, 120]]);
    const at = (n: D) => [(n as N & { offsetX: number }).offsetX, (n as N & { offsetY: number }).offsetY];
    const [gx, gy] = at(shapes[1]).map((v, i) => v - [0, 60][i]);
    expect(Math.abs(at(shapes[2])[0] - gx - 97)).toBeLessThanOrEqual(1);
    expect(at(shapes[2])[1]).toBe(gy);
    expect(shapes.slice(1).every((n) => n.layout!.wrap === 'front')).toBe(true);
    expect(opened.warnings.join(' ')).not.toMatch(/left out/);
  }, 60000);

  it('draws each line the way it runs, with its arrowheads', async () => {
    const { shapes } = await drawn('shapes', 'lines.doc');
    // lines.docx: flat; down-right with an end arrow; flipped across with both; flipped up with an end arrow;
    // flipped across with a start arrow only (so it points up and right). The connector is a custom shape and left out.
    expect(shapes.map((n) => [n.drawing!.shape, n.drawing!.dir ?? 'ltr', n.drawing!.stroke])).toEqual([
      ['line', 'ltr', '#FF0000'], ['arrow', 'tl-br', '#FF0000'], ['doubleArrow', 'tr-bl', '#FF0000'], ['arrow', 'bl-tr', '#FF0000'], ['arrow', 'bl-tr', '#FF0000'],
    ]);
    // Each is drawn where Word anchors it: 1417 twips (about 94 px) further right each time.
    expect(shapes.map((n) => (n as N & { offsetX?: number }).offsetX)).toEqual([0, 94, 189, 283, 378]);
  }, 60000);

  it('draws a grouped diagram with all its lines and text boxes (as LibreOffice reads it)', async () => {
    const { shapes, opened } = await drawn('word', 'saved-by-table.doc');
    // LibreOffice: 18 lines and 15 text boxes (one empty) in the organisation chart. Empty text boxes with
    // no fill or outline cannot be seen, so KaiWriter leaves them out.
    expect(shapes.filter((n) => n.drawing!.shape === 'line')).toHaveLength(18);
    const boxes = shapes.filter((n) => n.drawing!.shape === 'textbox');
    expect(boxes).toHaveLength(14);
    expect(boxes.every((n) => n.drawing!.text.trim())).toBe(true);
    expect(boxes.map((n) => n.drawing!.text.replace(/\s+/g, ' ').trim())).toContain('SADDAM AND HIS SONS');
    expect(opened.warnings.join(' ')).not.toMatch(/shapes? (was|were) left out/);
  }, 60000);

  it('maps Word shape types to the same shapes LibreOffice reads', async () => {
    const { shapes } = await drawn('shapes', 'shapes.doc');
    expect(shapes.map((n) => n.drawing!.shape)).toEqual(['ellipse', 'rightArrow', 'star5', 'can', 'pentagon', 'leftArrow', 'downArrow', 'upArrow', 'leftRightArrow', 'lightning', 'rect', 'flowTerminator']);
    expect(shapes.every((n) => n.drawing!.fill === '#00FF00' && n.drawing!.stroke === '#FF0000' && n.width === 73)).toBe(true);
  }, 60000);
});
