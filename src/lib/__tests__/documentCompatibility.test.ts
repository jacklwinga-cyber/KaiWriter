/**
 * The web page, Markdown and plain-text exports read as if every tracked change were accepted,
 * keep footnotes and merged-table columns, and the compatibility report says what each loses.
 */
import { describe, expect, it, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createEditor, $getRoot, $createParagraphNode, $createTextNode } from 'lexical';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { $createEquationNode } from '../../components/editor/equations/EquationNode';
import { importDocumentFile } from '../importDocument';
import { createHtmlDocument } from '../exportDocument';
import { editorStateToMarkdown } from '../markdownDocument';
import { lexicalToPlainText } from '../exportPlainText';
import { compatibilityReport, layoutInUse } from '../documentCompatibility';
vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));

async function open(name: string) {
  const out = await importDocumentFile(new NodeFile([readFileSync(path.resolve(__dirname, `fixtures/docx/${name}.docx`))], `${name}.docx`) as unknown as File);
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  editor.setEditorState(editor.parseEditorState(out.content));
  const json = JSON.parse(out.content);
  return { editor, json, html: createHtmlDocument(editor, name), md: editorStateToMarkdown(json), txt: lexicalToPlainText(json, { notes: true }) };
}
const report = (json: unknown, format: string, layout = {}) => compatibilityReport(json, layout).find((r) => r.format.startsWith(format))!.notes;

describe('exports', () => {
  it('leave out text deleted in Word and keep the inserted text', async () => {
    const { json, html, md, txt } = await open('14-tracked-changes');
    for (const out of [html, md, txt]) { expect(out).toContain('The '); expect(out).toContain('slow'); expect(out).not.toContain('quick'); }
    expect(report(json, 'Markdown')).toContain('Tracked changes are saved as if accepted: deleted text is left out and inserted text kept.');
    expect(lexicalToPlainText(json)).toBe('The slow brown fox.\n\nMade bold later.\n\nNext paragraph.');
  });
  it('keep footnotes in Markdown and plain text', async () => {
    const { md, txt, json } = await open('11-footnotes');
    expect(md).toContain('A claim[^1] and another[^2].');
    expect(md).toContain('[^1]: The first footnote.\n[^2]: The second footnote.');
    expect(txt).toContain('A claim[1] and another[2].');
    expect(txt.endsWith('[1] The first footnote.\n[2] The second footnote.')).toBe(true);
    expect(lexicalToPlainText(json)).not.toContain('[1]'); // checks and mail merge leave notes out
  });
  it('keep columns aligned when table cells are merged', async () => {
    const { md, txt, json } = await open('04-tables');
    expect(md).toContain('| Merged across two |  | Spans two rows |\n| Apples | 3 |  |');
    expect(txt).toContain('Merged across two\t\tSpans two rows\nApples\t3\t');
    expect(report(json, 'Markdown')).toEqual(expect.arrayContaining(['Merged table cells are split into separate cells.', 'Table shading and borders are left out.']));
  });
  it('write equations as LaTeX', () => {
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    editor.update(() => { $getRoot().append($createParagraphNode().append($createTextNode('Area '), $createEquationNode('\\pi r^2', false), $createTextNode(' done.'))); }, { discrete: true });
    const json = editor.getEditorState().toJSON();
    expect(editorStateToMarkdown(json)).toContain('Area \\pi r^2 done.');
    expect(lexicalToPlainText(json)).toBe('Area \\pi r^2 done.');
    expect(report(json, 'Web page')).toContain('1 equation is written as LaTeX code, not drawn.');
  });
});

describe('compatibility report', () => {
  it('lists only what the document uses', async () => {
    const { json } = await open('13-comments');
    expect(report(json, 'Web page')).toEqual(['Page size and margins are left out: this format has no pages.', '1 comment is left out.']);
    expect(report(json, 'Word')).toEqual([]);
  });
  it('names the page features in use and the formatting Markdown and plain text lose', async () => {
    const { json } = await open('02-fonts-colours');
    const layout = layoutInUse({ headerText: 'Acme', showPageNumbers: true, watermark: 'DRAFT', pageColor: '#ffffff' });
    expect(report(json, 'Web page', layout)[0]).toBe('Page size, margins, headers, page numbers and the watermark are left out: this format has no pages.');
    expect(report(json, 'Markdown', layout)).toContain('Text formatting is left out: underline, subscript and superscript, colours and highlights, fonts and font sizes. Bold, italic and strikethrough are kept.');
    expect(report(json, 'Plain text', layout)[0]).toMatch(/^All formatting is left out/);
  });
  it('covers links, pictures and breaks in plain text', async () => {
    expect(report((await open('08-hyperlinks')).json, 'Plain text')).toContain('2 links keep only their text, not the web address.');
    expect(report((await open('05-images-inline')).json, 'Plain text')).toContain('1 picture is left out.');
    expect(report((await open('17-page-breaks')).json, 'Web page')).toContain('Page and section breaks only take effect when the page is printed.');
  });
});
