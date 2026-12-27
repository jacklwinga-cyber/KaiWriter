import { describe, expect, it } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, $getSelection, $isRangeSelection, createEditor, type LexicalEditor } from 'lexical';
import { $createTableCellNode, $createTableNode, $createTableRowNode, $isTableNode, TableCellNode, TableNode } from '@lexical/table';
import { EDITOR_NODES } from '../nodes/editorNodes';
import { $duplicateTable, $moveRow, $moveTable } from '../table/tableActions';

function setup(rows: number): { editor: LexicalEditor; cells: string[][] } {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  const cells: string[][] = [];
  editor.update(() => {
    const t = $createTableNode();
    t.setColWidths([120, 180]);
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
    $getRoot().append($createParagraphNode().append($createTextNode('Before')), t, $createParagraphNode().append($createTextNode('After')));
  }, { discrete: true });
  return { editor, cells };
}
const putCursorIn = (editor: LexicalEditor, key: string) => editor.update(() => { (editor.getEditorState()._nodeMap.get(key) as TableCellNode).getLatest().selectStart(); }, { discrete: true });
const blocks = (editor: LexicalEditor) => editor.getEditorState().read(() => $getRoot().getChildren().map((n) => ($isTableNode(n) ? `[${n.getTextContent().replace(/\s+/g, ' ').trim()}]` : n.getTextContent())));
const rowsOf = (editor: LexicalEditor) => editor.getEditorState().read(() => ($getRoot().getChildren().find($isTableNode) as TableNode).getChildren().map((r) => r.getTextContent().replace(/\s+/g, '')));
const caretText = (editor: LexicalEditor) => editor.getEditorState().read(() => { const s = $getSelection(); return $isRangeSelection(s) ? s.anchor.getNode().getTextContent() : ''; });

describe('Duplicate table', () => {
  it('inserts a copy after the table, separated by an empty paragraph, with the same widths', () => {
    const { editor, cells } = setup(2);
    putCursorIn(editor, cells[1][0]);
    editor.update(() => { $duplicateTable(); }, { discrete: true });
    const list = blocks(editor);
    expect(list).toEqual(['Before', list[1], '', list[1], 'After']);
    expect(list[1]).toContain('r1c1');
    editor.getEditorState().read(() => {
      const tables = $getRoot().getChildren().filter($isTableNode) as TableNode[];
      expect(tables[1].getColWidths()).toEqual([120, 180]);
      expect(tables[0].getKey()).not.toBe(tables[1].getKey());
    });
    expect(caretText(editor)).toBe('r0c0');
  });
});

describe('Move table', () => {
  it('moves above and below the neighbouring paragraph and stops at the ends', () => {
    const { editor, cells } = setup(2);
    putCursorIn(editor, cells[0][0]);
    let moved = false;
    editor.update(() => { moved = $moveTable('up'); }, { discrete: true });
    expect(moved).toBe(true);
    expect(blocks(editor)[0].startsWith('[')).toBe(true);
    editor.update(() => { moved = $moveTable('up'); }, { discrete: true });
    expect(moved).toBe(false);
    editor.update(() => { moved = $moveTable('down'); }, { discrete: true });
    editor.update(() => { moved = $moveTable('down'); }, { discrete: true });
    expect(blocks(editor).map((b) => (b.startsWith('[') ? 'T' : b))).toEqual(['Before', 'After', 'T']);
  });
});

describe('Move row', () => {
  it('swaps rows and keeps the caret in the moved row', () => {
    const { editor, cells } = setup(3);
    putCursorIn(editor, cells[1][1]);
    let result: string | null = null;
    editor.update(() => { result = $moveRow('up'); }, { discrete: true });
    expect(result).toBe('moved');
    expect(rowsOf(editor)).toEqual(['r1c0r1c1', 'r0c0r0c1', 'r2c0r2c1']);
    expect(caretText(editor)).toBe('r1c1');
    editor.update(() => { result = $moveRow('up'); }, { discrete: true });
    expect(result).toBe('edge');
    editor.update(() => { result = $moveRow('down'); }, { discrete: true });
    editor.update(() => { result = $moveRow('down'); }, { discrete: true });
    expect(rowsOf(editor)).toEqual(['r0c0r0c1', 'r2c0r2c1', 'r1c0r1c1']);
  });
  it('refuses to pull apart rows joined by a merged cell', () => {
    const { editor, cells } = setup(3);
    editor.update(() => {
      const top = editor.getEditorState()._nodeMap.get(cells[0][0]) as TableCellNode;
      top.getWritable().setRowSpan(2);
      (editor.getEditorState()._nodeMap.get(cells[1][0]) as TableCellNode).getLatest().remove();
    }, { discrete: true });
    putCursorIn(editor, cells[1][1]);
    let result: string | null = null;
    editor.update(() => { result = $moveRow('down'); }, { discrete: true });
    expect(result).toBe('merged');
    putCursorIn(editor, cells[2][1]);
    editor.update(() => { result = $moveRow('up'); }, { discrete: true });
    expect(result).toBe('merged');
  });
});
