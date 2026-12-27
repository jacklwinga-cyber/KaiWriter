import { describe, expect, it } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, $insertNodes, $isParagraphNode, createEditor, type LexicalEditor } from 'lexical';
import { $createTableCellNode, $createTableNode, $createTableRowNode, $isTableNode, TableNode } from '@lexical/table';
import { EDITOR_NODES } from '../nodes/editorNodes';
import { $needsParagraphAfter } from '../table/tableSpacing';

function editorWithRule(): LexicalEditor {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  // The same rule TableSpacingPlugin registers.
  editor.registerNodeTransform(TableNode, (t) => { if ($needsParagraphAfter(t)) t.insertAfter($createParagraphNode()); });
  return editor;
}
const table = (label: string) => {
  const t = $createTableNode(), row = $createTableRowNode(), cell = $createTableCellNode();
  cell.append($createParagraphNode().append($createTextNode(label)));
  return t.append(row.append(cell));
};
const kinds = (e: LexicalEditor) => e.getEditorState().read(() => $getRoot().getChildren().map((n) => ($isTableNode(n) ? 'table' : $isParagraphNode(n) ? (n.getTextContent() ? 'text' : 'empty') : n.getType())));

describe('a paragraph after a table, as in Word', () => {
  it('a table pasted or inserted at the end gets an empty line below it to click into', () => {
    const e = editorWithRule();
    e.update(() => { $getRoot().append($createParagraphNode().append($createTextNode('Intro'))); $getRoot().getFirstChild()!.selectEnd(); $insertNodes([table('one')]); }, { discrete: true });
    expect(kinds(e).slice(-2)).toEqual(['table', 'empty']);
  });
  it('a second and a third table can be pasted below, one after another', () => {
    const e = editorWithRule();
    e.update(() => { $getRoot().append(table('one')); }, { discrete: true });
    for (const label of ['two', 'three']) {
      e.update(() => { ($getRoot().getLastChild() as ReturnType<typeof $createParagraphNode>).select(); $insertNodes([table(label)]); }, { discrete: true });
    }
    const k = kinds(e);
    expect(k.filter((x) => x === 'table')).toHaveLength(3);
    expect(k[k.length - 1]).toBe('empty');
  });
  it('tables placed directly one after another (as in templates) are left alone', () => {
    const e = editorWithRule();
    e.update(() => { $getRoot().append(table('items'), table('totals'), $createParagraphNode().append($createTextNode('Thanks'))); }, { discrete: true });
    expect(kinds(e)).toEqual(['table', 'table', 'text']);
  });
});
