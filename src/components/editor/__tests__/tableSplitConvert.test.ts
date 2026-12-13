import { describe, expect, it } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, $isTabNode, createEditor, type LexicalEditor, type TextNode } from 'lexical';
import { $createTableCellNode, $createTableNode, $createTableRowNode, $isTableNode, TableCellNode, TableNode } from '@lexical/table';
import { EDITOR_NODES } from '../nodes/editorNodes';
import { $convertTableToText, $splitTable } from '../table/tableActions';

function setup(rows: number): { editor: LexicalEditor; cells: string[][] } {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  const cells: string[][] = [];
  editor.update(() => {
    const t = $createTableNode();
    t.setColWidths([120, 180]);
    t.setFormat('center');
    for (let r = 0; r < rows; r++) {
      const row = $createTableRowNode();
      cells.push([]);
      for (let c = 0; c < 2; c++) {
        const cell = $createTableCellNode();
        cell.append($createParagraphNode().append($createTextNode(`r${r}c${c}`)));
        row.append(cell);
        cells[r].push(cell.getKey());
      }
      t.append(row);
    }
    $getRoot().append($createParagraphNode(), t, $createParagraphNode());
  }, { discrete: true });
  return { editor, cells };
}
const putCursorIn = (editor: LexicalEditor, key: string) => editor.update(() => { (editor.getEditorState()._nodeMap.get(key) as TableCellNode).getLatest().selectStart(); }, { discrete: true });
const tables = (editor: LexicalEditor) => editor.getEditorState().read(() => $getRoot().getChildren().filter($isTableNode) as TableNode[]);

describe('Split Table', () => {
  it('starts a second table at the cursor row, keeping widths and position', () => {
    const { editor, cells } = setup(4);
    putCursorIn(editor, cells[2][1]);
    let result = '';
    editor.update(() => { result = $splitTable(); }, { discrete: true });
    expect(result).toBe('ok');
    const [a, b] = tables(editor);
    editor.getEditorState().read(() => {
      expect(a.getChildrenSize()).toBe(2);
      expect(b.getChildrenSize()).toBe(2);
      expect(b.getTextContent()).toContain('r2c0');
      expect(b.getColWidths()).toEqual([120, 180]);
      expect(b.getFormatType()).toBe('center');
      // An empty paragraph between them.
      expect(a.getNextSibling()?.getTextContent()).toBe('');
      expect(a.getNextSibling()?.getNextSibling()?.is(b)).toBe(true);
    });
  });

  it('refuses on the first row and across a merged cell', () => {
    const { editor, cells } = setup(3);
    putCursorIn(editor, cells[0][0]);
    let result = '';
    editor.update(() => { result = $splitTable(); }, { discrete: true });
    expect(result).toBe('first-row');
    editor.update(() => { (editor.getEditorState()._nodeMap.get(cells[0][0]) as TableCellNode).getWritable().setRowSpan(2); }, { discrete: true });
    putCursorIn(editor, cells[1][1]);
    editor.update(() => { result = $splitTable(); }, { discrete: true });
    expect(result).toBe('merged');
    expect(tables(editor)).toHaveLength(1);
  });
});

describe('Convert Table to Text', () => {
  it('turns each row into a paragraph with tabs between the cells', () => {
    const { editor, cells } = setup(2);
    putCursorIn(editor, cells[0][0]);
    editor.update(() => { $convertTableToText(); }, { discrete: true });
    expect(tables(editor)).toHaveLength(0);
    editor.getEditorState().read(() => {
      const blocks = $getRoot().getChildren().map((n) => n.getTextContent());
      expect(blocks).toEqual(['', 'r0c0\tr0c1', 'r1c0\tr1c1', '']);
      const second = $getRoot().getChildAtIndex(1)!;
      expect((second as unknown as { getChildren(): TextNode[] }).getChildren().some($isTabNode)).toBe(true);
    });
  });
});
