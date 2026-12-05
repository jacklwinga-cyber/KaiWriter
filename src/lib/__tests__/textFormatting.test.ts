import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor, type ElementNode } from 'lexical';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { $getBlockStyle, $setBlockStyle } from '../../components/editor/paragraphStyleState';
import { blockFormat, cssColorToHex, docxParagraphLayout, primaryFontFamily, runFormat } from '../textFormatting';
import { buildParagraphStyle } from '../paragraphFormat';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPdfDefinition } from '../pdfDocument';

describe('reading formatting', () => {
  it('turns CSS colours into Word colours', () => {
    expect(cssColorToHex('#abc')).toBe('AABBCC');
    expect(cssColorToHex('#1a56db')).toBe('1A56DB');
    expect(cssColorToHex('rgb(255, 0, 10)')).toBe('FF000A');
    expect(cssColorToHex('rgba(0,0,0,0)')).toBeNull();
    expect(cssColorToHex('transparent')).toBeNull();
    expect(cssColorToHex('var(--text)')).toBeNull();
    expect(cssColorToHex('Red')).toBe('FF0000');
  });

  it('picks the first real font family', () => {
    expect(primaryFontFamily('"Times New Roman", serif')).toBe('Times New Roman');
    expect(primaryFontFamily("'Georgia'")).toBe('Georgia');
    expect(primaryFontFamily('sans-serif')).toBeNull();
  });

  it('reads font, size, colour and highlight from a text style', () => {
    expect(runFormat('font-family: Arial, sans-serif; font-size: 16px; color: #ff0000; background-color: #ffff00')).toEqual({
      font: 'Arial', sizePt: 12, color: 'FF0000', background: 'FFFF00',
    });
    expect(runFormat('font-size: 11pt')).toEqual({ sizePt: 11 });
  });

  it('reads saved paragraph format, and old line spacing set on text', () => {
    const style = buildParagraphStyle({ spaceBefore: 12, spaceAfter: 8, indentLeft: 48, firstLine: -24, lineHeight: 2 });
    expect(blockFormat({ $: { kwPara: style } })).toMatchObject({ spaceBefore: 12, spaceAfter: 8, indentLeft: 48, firstLine: -24, lineHeight: 2 });
    expect(blockFormat({ children: [{ type: 'text', style: 'line-height: 1.15' }] }).lineHeight).toBe(1.15);
  });

  it('converts paragraph format to Word twips', () => {
    expect(docxParagraphLayout({ spaceBefore: 12, spaceAfter: 8, indentLeft: 48, indentRight: 0, firstLine: -24, lineHeight: 1.5 }, 1)).toEqual({
      spacing: { before: 180, after: 120, line: 360 },
      indent: { left: 48 * 15 + 720, hanging: 360 },
    });
    expect(docxParagraphLayout({ spaceBefore: 0, spaceAfter: 0, indentLeft: 0, indentRight: 0, firstLine: 0, lineHeight: 0 })).toEqual({});
  });
});

describe('paragraph format is saved', () => {
  it('survives saving and reopening the document', () => {
    const make = () => createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    const editor = make();
    editor.update(() => {
      const p = $createParagraphNode();
      p.append($createTextNode('Hello'));
      $getRoot().append(p);
      $setBlockStyle(p, buildParagraphStyle({ spaceBefore: 12, indentLeft: 36, lineHeight: 2 }));
    }, { discrete: true });
    const json = JSON.stringify(editor.getEditorState().toJSON());
    const reopened = make();
    reopened.setEditorState(reopened.parseEditorState(json));
    const css = reopened.read(() => $getBlockStyle($getRoot().getFirstChildOrThrow<ElementNode>()));
    expect(blockFormat({ style: css })).toMatchObject({ spaceBefore: 12, indentLeft: 36, lineHeight: 2 });
  });
});

const formattedDoc = {
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        $: { kwPara: buildParagraphStyle({ spaceBefore: 12, spaceAfter: 6, indentLeft: 48, firstLine: 24, lineHeight: 2 }) },
        children: [
          { type: 'text', text: 'Big red ', format: 1, style: 'font-family: "Times New Roman", serif; font-size: 24px; color: #c00000' },
          { type: 'text', text: 'marked', format: 0, style: 'background-color: #ffff00' },
          { type: 'text', text: '2', format: 64 },
          { type: 'text', text: 'x', format: 32 },
        ],
      },
      { type: 'quote', children: [{ type: 'text', text: 'Quoted words', format: 0 }] },
    ],
  },
};

describe('exporting formatting', () => {
  it('writes fonts, sizes, colours, highlights, sub/superscript, spacing and indents to Word', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(formattedDoc, 'Doc'));
    const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';
    expect(xml).toMatch(/<w:spacing [^>]*w:before="180"[^>]*w:after="90"[^>]*w:line="480"|<w:spacing [^>]*w:line="480"/);
    expect(xml).toMatch(/<w:ind [^>]*w:left="720"[^>]*w:firstLine="360"|<w:ind [^>]*w:firstLine="360"[^>]*w:left="720"/);
    expect(xml).toMatch(/<w:rFonts [^>]*w:ascii="Times New Roman"/);
    expect(xml).toContain('<w:sz w:val="36"/>');
    expect(xml).toContain('<w:color w:val="C00000"/>');
    expect(xml).toMatch(/<w:shd [^>]*w:fill="FFFF00"/);
    expect(xml).toContain('<w:vertAlign w:val="superscript"/>');
    expect(xml).toContain('<w:vertAlign w:val="subscript"/>');
    // Quotes used to be dropped.
    expect(xml).toContain('Quoted words');
  });

  it('applies spacing, indents and line spacing in the PDF', () => {
    const def = lexicalToPdfDefinition(formattedDoc, { title: 'T' });
    const para = (def.content as unknown as Array<Record<string, unknown>>)[0];
    expect(para.margin).toEqual([36, 9, 0, 4.5]);
    expect(para.lineHeight).toBe(2);
    expect(para.leadingIndent).toBe(18);
  });
});
