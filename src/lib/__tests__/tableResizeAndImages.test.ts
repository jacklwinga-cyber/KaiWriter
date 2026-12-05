import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import type { ContentTable } from 'pdfmake/interfaces';
import {
  $createParagraphNode,
  $createNodeSelection,
  $createTextNode,
  $getRoot,
  $setSelection,
  $isElementNode,
  createEditor,
} from 'lexical';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { $createImageNode, $isImageNode } from '../../components/editor/nodes/ImageNode';
import { $insertImage } from '../../components/editor/imageInsert';
import { docxColumnWidths, MIN_COLUMN_WIDTH, pdfColumnWidths, resizeColumns, storedColumnWidths, storedRowHeight } from '../tableLayout';
import { altTextFromFileName, fitWithin, isImageFile } from '../imageProcessing';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPdfDefinition } from '../pdfDocument';

const text = (t: string) => ({ type: 'text', text: t, format: 0 });
const cell = (t: string, extra: object = {}) => ({ type: 'tablecell', headerState: 0, children: [{ type: 'paragraph', children: [text(t)] }], ...extra });

describe('resizeColumns', () => {
  it('moves an inner border between its two columns, keeping the table width', () => {
    expect(resizeColumns([200, 200, 200], 0, 50)).toEqual([250, 150, 200]);
    expect(resizeColumns([200, 200, 200], 1, -30)).toEqual([200, 170, 230]);
  });

  it('never makes a column narrower than the minimum', () => {
    expect(resizeColumns([200, 200], 0, 500)).toEqual([400 - MIN_COLUMN_WIDTH, MIN_COLUMN_WIDTH]);
    expect(resizeColumns([200, 200], 0, -500)).toEqual([MIN_COLUMN_WIDTH, 400 - MIN_COLUMN_WIDTH]);
  });

  it('changes the table width from the last border, up to the page width', () => {
    expect(resizeColumns([200, 200], 1, -50)).toEqual([200, 150]);
    expect(resizeColumns([200, 200], 1, 500, 600)).toEqual([200, 400]);
  });
});

describe('table layout conversion', () => {
  it('accepts only complete, positive widths', () => {
    expect(storedColumnWidths([100, 200], 2)).toEqual([100, 200]);
    expect(storedColumnWidths([100], 2)).toBeNull();
    expect(storedColumnWidths([100, 0], 2)).toBeNull();
    expect(storedColumnWidths(undefined, 2)).toBeNull();
    expect(storedRowHeight(48)).toBe(48);
    expect(storedRowHeight(undefined)).toBeNull();
  });

  it('converts px to points (scaled to fit the page) and to twips', () => {
    expect(pdfColumnWidths([100, 300], 2, 1000)).toEqual([75, 225]);
    expect(pdfColumnWidths([400, 400], 2, 300)).toEqual([150, 150]);
    expect(docxColumnWidths([100, 300], 2)).toEqual([1500, 4500]);
  });
});

describe('exports keep resized tables', () => {
  const table = {
    type: 'table',
    colWidths: [100, 300, 200],
    children: [
      { type: 'tablerow', height: 60, children: [cell('A', { colSpan: 2, backgroundColor: '#ffeeaa' }), cell('C', { rowSpan: 2 })] },
      { type: 'tablerow', children: [cell('D'), cell('E')] },
    ],
  };
  const state = { root: { type: 'root', children: [table] } };

  it('writes column widths, row height, merged cells and shading to Word', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(state, 'Doc'));
    const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';
    expect(xml).toMatch(/<w:gridCol w:w="1500"\/>\s*<w:gridCol w:w="4500"\/>\s*<w:gridCol w:w="3000"\/>/);
    expect(xml).toMatch(/<w:trHeight[^>]*w:val="900"/);
    expect(xml).toContain('<w:gridSpan w:val="2"/>');
    expect(xml).toMatch(/<w:vMerge w:val="restart"\/>/);
    expect(xml).toMatch(/<w:shd[^>]*w:fill="FFEEAA"/);
    // The first cell spans columns 1–2: 1500 + 4500 twips.
    expect(xml).toMatch(/<w:tcW w:type="dxa" w:w="6000"\/>/);
  });

  it('uses the widths and row height in the PDF', () => {
    const def = lexicalToPdfDefinition(state, { title: 'T' });
    const t = (def.content as ContentTable[]).find((c) => 'table' in c)!;
    expect(t.table.widths).toEqual([75, 225, 150]);
    const heights = t.table.heights as (row: number) => number | 'auto';
    expect(heights(0)).toBe(45);
    expect(heights(1)).toBe('auto');
  });

  it('shares the width equally when the table was never resized', async () => {
    const plain = { root: { type: 'root', children: [{ ...table, colWidths: undefined }] } };
    const t = (lexicalToPdfDefinition(plain, { title: 'T' }).content as ContentTable[]).find((c) => 'table' in c)!;
    expect(t.table.widths).toEqual(['*', '*', '*']);
  });
});

describe('inserting images', () => {
  const setup = () => {
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    let firstKey = '';
    editor.update(() => {
      const image = $createImageNode({ src: 'data:image/png;base64,AAA', altText: 'first' });
      firstKey = image.getKey();
      $getRoot().append($createParagraphNode().append($createTextNode('Text '), image));
    }, { discrete: true });
    return { editor, firstKey };
  };
  const images = (editor: ReturnType<typeof createEditor>): string[] =>
    editor.getEditorState().read(() => $getRoot().getAllTextNodes() && $getRoot().getChildren()
      .flatMap((p) => ($isElementNode(p) ? p.getChildren() : []))
      .filter($isImageNode)
      .map((n) => n.getAltText()));

  it('adds after a selected image instead of replacing it', () => {
    const { editor, firstKey } = setup();
    editor.update(() => {
      const selection = $createNodeSelection();
      selection.add(firstKey);
      $setSelection(selection);
      $insertImage({ src: 'data:image/png;base64,BBB', altText: 'second' });
    }, { discrete: true });
    expect(images(editor)).toEqual(['first', 'second']);
  });

  it('adds at the end when nothing is selected', () => {
    const { editor } = setup();
    editor.update(() => {
      $setSelection(null);
      $insertImage({ src: 'data:image/png;base64,CCC', altText: 'third' });
    }, { discrete: true });
    const all = editor.getEditorState().read(() => $getRoot().getTextContent());
    expect(all).toContain('Text');
    expect(editor.getEditorState().toJSON().root.children.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(editor.getEditorState().toJSON())).toContain('"altText":"third"');
  });
});

describe('image file helpers', () => {
  it('fits large photos within the limit and never enlarges', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1500, height: 2000 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('recognises image files and makes alt text from the name', () => {
    expect(isImageFile({ type: 'image/png', name: 'a.png' })).toBe(true);
    expect(isImageFile({ type: '', name: 'IMG_0042.HEIC' })).toBe(true);
    expect(isImageFile({ type: 'application/pdf', name: 'a.pdf' })).toBe(false);
    expect(altTextFromFileName('IMG_0042.jpg')).toBe('IMG_0042');
  });
});
