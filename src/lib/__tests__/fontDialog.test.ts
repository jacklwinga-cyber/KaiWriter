import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor, type TextNode } from 'lexical';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { $applyFontSettings, $readFontSettings } from '../../components/editor/textTools/fontSettings';
import { runFormat } from '../textFormatting';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPdfDefinition } from '../pdfDocument';

describe('Font dialog', () => {
  it('reads the selection and applies only what changed', () => {
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    let style = '';
    let bold = false;
    editor.update(() => {
      const t = $createTextNode('Heading text').toggleFormat('bold').setStyle('font-size: 14pt');
      $getRoot().append($createParagraphNode().append(t));
      t.select(0, 7);
      const before = $readFontSettings()!;
      expect(before).toMatchObject({ size: '14', bold: true, smallCaps: false, spacing: 0 });
      $applyFontSettings({ ...before, smallCaps: true, spacing: 1.5 }, before);
      const first = $getRoot().getAllTextNodes()[0] as TextNode;
      style = first.getStyle();
      bold = first.hasFormat('bold');
    }, { discrete: true });
    expect(runFormat(style)).toMatchObject({ sizePt: 14, smallCaps: true, letterSpacingPt: 1.5 });
    expect(bold).toBe(true); // unchanged
  });

  it('ignores the next paragraph a triple-click reaches into', () => {
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    let italics: boolean[] = [];
    editor.update(() => {
      const first = $createParagraphNode().append($createTextNode('First line'));
      const second = $createParagraphNode().append($createTextNode('Second'));
      $getRoot().append(first, second);
      const selection = first.select(0, 0);
      selection.anchor.set(first.getFirstChildOrThrow<TextNode>().getKey(), 0, 'text');
      selection.focus.set(second.getKey(), 0, 'element');
      const before = $readFontSettings()!;
      expect(before.italic).toBe(false);
      $applyFontSettings({ ...before, italic: true }, before);
      italics = $getRoot().getAllTextNodes().map((t) => (t as TextNode).hasFormat('italic'));
    }, { discrete: true });
    expect(italics[0]).toBe(true);
  });

  it('exports small caps, all caps and character spacing', async () => {
    const doc = { root: { type: 'root', children: [{ type: 'paragraph', children: [
      { type: 'text', text: 'Small', format: 0, style: 'font-variant: small-caps; letter-spacing: 2pt' },
      { type: 'text', text: 'caps', format: 0, style: 'text-transform: uppercase; letter-spacing: -0.5pt' },
    ] }] } };
    const xml = await (await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'D'))).file('word/document.xml')!.async('string');
    expect(xml).toContain('<w:smallCaps/>');
    expect(xml).toContain('<w:caps/>');
    expect(xml).toContain('<w:spacing w:val="40"/>');
    expect(xml).toContain('<w:spacing w:val="-10"/>');
    const pdf = JSON.stringify(lexicalToPdfDefinition(doc, { title: 'T' }).content);
    expect(pdf).toContain('"text":"CAPS"');
    expect(pdf).toContain('"characterSpacing":2');
  });
});
