// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { $createListItemNode, $createListNode, $isListNode, type ListNode } from '@lexical/list';
import { $createParagraphNode, $createTextNode, $getRoot, $getState, createEditor, type LexicalEditor } from 'lexical';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { $listItemNumbers, $runListCommand } from '../../components/editor/lists/listActions';
import { listLevels, listStyleState } from '../../components/editor/lists/listStyles';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPdfDefinition } from '../pdfDocument';
import { readDocxListFormats, styleFromWordLevel } from '../docxListImport';
import { importDocumentFile } from '../importDocument';

function makeEditor(): LexicalEditor {
  return createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
}

/** A numbered list of `texts`, a paragraph, then another numbered list. */
function setup(editor: LexicalEditor) {
  editor.update(() => {
    const list = (texts: string[]) => $createListNode('number').append(
      ...texts.map((t) => $createListItemNode().append($createTextNode(t))));
    $getRoot().append(
      list(['One', 'Two', 'Three']),
      $createParagraphNode().append($createTextNode('Between')),
      list(['Four', 'Five']),
    );
  }, { discrete: true });
}

function lists(editor: LexicalEditor) {
  return editor.read(() => $getRoot().getChildren().filter($isListNode).map((l: ListNode) => ({
    start: l.getStart(),
    style: $getState(l, listStyleState),
    items: l.getChildren().map((c) => c.getTextContent()),
  })));
}

function selectText(editor: LexicalEditor, text: string) {
  editor.update(() => {
    const node = $getRoot().getAllTextNodes().find((t) => t.getTextContent() === text)!;
    node.select(1, 1);
  }, { discrete: true });
}

describe('List commands', () => {
  it('sets a numbering format on the list at the cursor', () => {
    const editor = makeEditor();
    setup(editor);
    selectText(editor, 'Two');
    editor.update(() => { expect($runListCommand({ action: 'style', style: 'upper-roman' })).toBe(true); }, { discrete: true });
    expect(lists(editor)[0].style).toBe('upper-roman');
    expect(lists(editor)[1].style).toBeNull();
  });

  it('switches a numbered list to bullets when a bullet is chosen', () => {
    const editor = makeEditor();
    setup(editor);
    selectText(editor, 'Four');
    editor.update(() => { $runListCommand({ action: 'style', style: 'check' }); }, { discrete: true });
    const type = editor.read(() => ($getRoot().getChildren().filter($isListNode)[1] as ListNode).getListType());
    expect(type).toBe('bullet');
  });

  it('continues numbering from the previous list, and restarts at 1', () => {
    const editor = makeEditor();
    setup(editor);
    selectText(editor, 'Four');
    editor.update(() => { expect($runListCommand({ action: 'continue' })).toBe(true); }, { discrete: true });
    expect(lists(editor)[1].start).toBe(4);
    editor.update(() => { $runListCommand({ action: 'restart' }); }, { discrete: true });
    expect(lists(editor)[1].start).toBe(1);
  });

  it('restarts or sets the number partway down a list, and continues again', () => {
    const editor = makeEditor();
    setup(editor);
    selectText(editor, 'Two');
    editor.update(() => { expect($runListCommand({ action: 'setValue', value: 10 })).toBe(true); }, { discrete: true });
    const numbers = () => editor.read(() => $listItemNumbers($getRoot().getFirstChildOrThrow<ListNode>()).map((n) => n.number));
    expect(numbers()).toEqual([1, 10, 11]);
    // The saved document keeps it.
    const again = makeEditor();
    again.setEditorState(again.parseEditorState(JSON.stringify(editor.getEditorState().toJSON())));
    expect(again.read(() => $listItemNumbers($getRoot().getFirstChildOrThrow<ListNode>()).map((n) => n.number))).toEqual([1, 10, 11]);
    editor.update(() => { $runListCommand({ action: 'continue' }); }, { discrete: true });
    expect(numbers()).toEqual([1, 2, 3]);
    // At the first item, the list's own start changes.
    selectText(editor, 'One');
    editor.update(() => { $runListCommand({ action: 'setValue', value: 5 }); }, { discrete: true });
    expect(numbers()).toEqual([5, 6, 7]);
  });

  it('joins with the list just before it when continuing', () => {
    const editor = makeEditor();
    editor.update(() => {
      $getRoot().append(
        $createListNode('number').append($createListItemNode().append($createTextNode('A'))),
        $createListNode('number', 1).append($createListItemNode().append($createTextNode('B'))),
      );
    }, { discrete: true });
    selectText(editor, 'B');
    editor.update(() => { $runListCommand({ action: 'continue' }); }, { discrete: true });
    expect(lists(editor)).toEqual([{ start: 1, style: null, items: ['A', 'B'] }]);
  });

  it('keeps the format in the saved document', () => {
    const editor = makeEditor();
    setup(editor);
    selectText(editor, 'One');
    editor.update(() => { $runListCommand({ action: 'style', style: 'decimal-paren' }); }, { discrete: true });
    const json = JSON.stringify(editor.getEditorState().toJSON());
    const again = makeEditor();
    again.setEditorState(again.parseEditorState(json));
    expect(lists(again)[0].style).toBe('decimal-paren');
  });
});

const savedDoc = {
  root: { type: 'root', children: [
    { type: 'list', listType: 'number', start: 1, $: { kwList: 'upper-roman' }, children: [
      { type: 'listitem', children: [{ type: 'text', text: 'First', format: 0 }] },
      { type: 'listitem', children: [{ type: 'list', listType: 'bullet', $: { kwList: 'dash' }, children: [
        { type: 'listitem', children: [{ type: 'text', text: 'Nested', format: 0 }] },
      ] }] },
    ] },
    { type: 'paragraph', children: [{ type: 'text', text: 'Between', format: 0 }] },
    { type: 'list', listType: 'number', start: 3, $: { kwList: 'lower-alpha-paren' }, children: [
      { type: 'listitem', children: [{ type: 'text', text: 'Third', format: 0 }] },
    ] },
    { type: 'list', listType: 'check', children: [
      { type: 'listitem', checked: true, children: [{ type: 'text', text: 'Done', format: 0 }] },
    ] },
  ] },
};

describe('List levels', () => {
  it('takes each level from the first list at that depth, defaults below', () => {
    const levels = listLevels(savedDoc.root.children[0]);
    expect(levels).toHaveLength(9);
    expect(levels[0].style.key).toBe('upper-roman');
    expect(levels[1].style.key).toBe('dash');
    expect(levels[2].style.key).toBe('lower-roman'); // Word's default at the third level
  });
});

describe('List export', () => {
  it('writes each list as its own Word numbering, with formats, glyphs and starts', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(savedDoc, 'D'));
    const numbering = await zip.file('word/numbering.xml')!.async('string');
    const document = await zip.file('word/document.xml')!.async('string');
    expect(numbering).toContain('w:val="upperRoman"');
    expect(numbering).toContain('<w:lvlText w:val="–"/>');
    expect(numbering).toContain('<w:lvlText w:val="%1)"/>');
    expect(numbering).toContain('<w:start w:val="3"/>');
    // Three lists → three separate numbering instances.
    expect(new Set(document.match(/<w:numId w:val="\d+"\/>/g)).size).toBe(3);
    expect(document).toContain('☑');
    // The item that only holds a nested list is not numbered itself.
    expect(document.match(/<w:numPr>/g)).toHaveLength(4);
  });

  it('starts a new Word numbering where a number is set partway down', async () => {
    const doc = { root: { type: 'root', children: [
      { type: 'list', listType: 'number', start: 1, children: [
        { type: 'listitem', children: [{ type: 'text', text: 'A', format: 0 }] },
        { type: 'listitem', $: { kwRestart: 7 }, children: [{ type: 'text', text: 'B', format: 0 }] },
        { type: 'listitem', children: [{ type: 'text', text: 'C', format: 0 }] },
      ] },
    ] } };
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'D'));
    const numbering = await zip.file('word/numbering.xml')!.async('string');
    const document = await zip.file('word/document.xml')!.async('string');
    expect(numbering).toContain('<w:start w:val="7"/>');
    const ids = document.match(/<w:numId w:val="(\d+)"\/>/g)!;
    expect(ids[0]).not.toBe(ids[1]);
    expect(ids[1]).toBe(ids[2]);
    const pdf = JSON.stringify(lexicalToPdfDefinition(doc, { title: 'T' }).content);
    expect(pdf).toContain('"counter":7');
    expect(pdf).toContain('"counter":8');
  });

  it('prints formats, starts and glyphs in the PDF', () => {
    const content = JSON.stringify(lexicalToPdfDefinition(savedDoc, { title: 'T' }).content);
    expect(content).toContain('"type":"upper-roman"');
    expect(content).toContain('"separator":")"');
    expect(content).toContain('"start":3');
    expect(content).toContain('"text":"–  "');
  });
});

describe('List import', () => {
  it('maps Word levels to list formats', () => {
    expect(styleFromWordLevel('lowerLetter', '%1)')).toBe('lower-alpha-paren');
    expect(styleFromWordLevel('upperRoman', '%1.')).toBe('upper-roman');
    expect(styleFromWordLevel('bullet', 'o')).toBe('circle');
    expect(styleFromWordLevel('bullet', '§')).toBe('square');
    expect(styleFromWordLevel('bullet', '•')).toBe('disc');
  });

  it('continues numbering across lists that share a Word list', () => {
    const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const numbering = `<w:numbering ${w}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
    const p = (num: boolean) => `<w:p>${num ? '<w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>' : ''}<w:r><w:t>x</w:t></w:r></w:p>`;
    const document = `<w:document ${w}><w:body>${p(true)}${p(true)}${p(false)}${p(true)}</w:body></w:document>`;
    expect(readDocxListFormats(document, numbering)).toEqual([{ style: 'decimal', start: 1 }, { style: 'decimal', start: 3 }]);
  });

  it('round-trips list formats through a Word file', async () => {
    const blob = await lexicalToDocxBlob(savedDoc, 'D');
    const bytes = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(blob);
    });
    const result = await importDocumentFile(new File([bytes], 'lists.docx'));
    const root = JSON.parse(result.content).root as { children: Array<{ type: string; listType?: string; start?: number; $?: { kwList?: string } }> };
    const imported = root.children.filter((n) => n.type === 'list');
    expect(imported[0].$?.kwList).toBe('upper-roman');
    expect(imported[1]).toMatchObject({ start: 3, $: { kwList: 'lower-alpha-paren' } });
  });
});
