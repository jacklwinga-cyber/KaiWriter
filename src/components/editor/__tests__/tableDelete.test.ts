import { describe, expect, it } from 'vitest';
import { $createParagraphNode, $createTextNode, $getNodeByKey, $getRoot, $getSelection, $isRangeSelection, $setSelection, createEditor, type LexicalEditor } from 'lexical';
import { $createTableCellNode, $createTableNode, $createTableRowNode, $createTableSelectionFrom, $isTableNode, type TableCellNode, type TableNode } from '@lexical/table';
import { EDITOR_NODES } from '../nodes/editorNodes';
import { $clearCellText, $deleteFullySelectedTable, $deleteTable } from '../table/tableActions';

/** Before / 3×3 table / After, or only the table when `alone`. */
function setup(alone = false): { editor: LexicalEditor; table: string; cells: string[][] } {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  const cells: string[][] = [];
  let table = '';
  editor.update(() => {
    const t = $createTableNode();
    for (let r = 0; r < 3; r++) {
      const row = $createTableRowNode();
      cells.push([]);
      for (let c = 0; c < 3; c++) {
        const cell = $createTableCellNode();
        cell.append($createParagraphNode().append($createTextNode(`r${r}c${c}`)));
        row.append(cell);
        cells[r].push(cell.getKey());
      }
      t.append(row);
    }
    table = t.getKey();
    if (alone) $getRoot().append(t);
    else $getRoot().append($createParagraphNode().append($createTextNode('Before')), t, $createParagraphNode().append($createTextNode('After')));
  }, { discrete: true });
  return { editor, table, cells };
}

const select = (editor: LexicalEditor, table: string, from: string, to: string) => editor.update(() => {
  $setSelection($createTableSelectionFrom($getNodeByKey(table) as TableNode, $getNodeByKey(from) as TableCellNode, $getNodeByKey(to) as TableCellNode));
}, { discrete: true });
const hasTable = (editor: LexicalEditor) => editor.getEditorState().read(() => $getRoot().getChildren().some($isTableNode));
const caret = (editor: LexicalEditor) => editor.getEditorState().read(() => {
  const s = $getSelection();
  return $isRangeSelection(s) ? { text: s.anchor.getNode().getTextContent(), offset: s.anchor.offset } : null;
});

describe('Deleting a whole table', () => {
  it('removes the table when every cell is selected and puts the caret in the next paragraph', () => {
    const { editor, table, cells } = setup();
    select(editor, table, cells[0][0], cells[2][2]);
    let removed = false;
    editor.update(() => { removed = $deleteFullySelectedTable(); }, { discrete: true });
    expect(removed).toBe(true);
    expect(hasTable(editor)).toBe(false);
    expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toBe('Before\n\nAfter');
    expect(caret(editor)).toEqual({ text: 'After', offset: 0 });
  });

  it('works whichever corner the selection started from', () => {
    const { editor, table, cells } = setup();
    select(editor, table, cells[2][2], cells[0][0]);
    let removed = false;
    editor.update(() => { removed = $deleteFullySelectedTable(); }, { discrete: true });
    expect(removed).toBe(true);
    expect(hasTable(editor)).toBe(false);
  });

  it('leaves a partly selected table alone (Lexical then clears those cells)', () => {
    const { editor, table, cells } = setup();
    select(editor, table, cells[0][0], cells[1][2]);
    let removed = true;
    editor.update(() => { removed = $deleteFullySelectedTable(); }, { discrete: true });
    expect(removed).toBe(false);
    expect(hasTable(editor)).toBe(true);
  });

  it('does nothing for an ordinary caret in a cell', () => {
    const { editor, cells } = setup();
    editor.update(() => { ($getNodeByKey(cells[1][1]) as TableCellNode).selectStart(); }, { discrete: true });
    let removed = true;
    editor.update(() => { removed = $deleteFullySelectedTable(); }, { discrete: true });
    expect(removed).toBe(false);
    expect(hasTable(editor)).toBe(true);
  });

  it('leaves an empty paragraph to type in when the table was the whole document', () => {
    const { editor, table, cells } = setup(true);
    select(editor, table, cells[0][0], cells[2][2]);
    editor.update(() => { $deleteFullySelectedTable(); }, { discrete: true });
    editor.getEditorState().read(() => {
      expect($getRoot().getChildrenSize()).toBe(1);
      expect($getRoot().getFirstChild()?.getType()).toBe('paragraph');
    });
    expect(caret(editor)).toEqual({ text: '', offset: 0 });
  });

  it('Delete Table does not add a blank paragraph between the neighbours', () => {
    const { editor, cells } = setup();
    editor.update(() => { ($getNodeByKey(cells[1][1]) as TableCellNode).selectStart(); }, { discrete: true });
    editor.update(() => { $deleteTable(); }, { discrete: true });
    editor.getEditorState().read(() => expect($getRoot().getChildrenSize()).toBe(2));
    expect(caret(editor)).toEqual({ text: 'After', offset: 0 });
  });
});

describe('Clear cell text', () => {
  const texts = (editor: LexicalEditor, table: string) => editor.getEditorState().read(() =>
    ($getNodeByKey(table) as TableNode).getChildren().map((row) => (row as TableNode).getChildren().map((c) => c.getTextContent())));

  it('empties the selected cells and keeps the table, its rows and the other cells', () => {
    const { editor, table, cells } = setup();
    select(editor, table, cells[0][0], cells[1][1]);
    let n = 0;
    editor.update(() => { n = $clearCellText(); }, { discrete: true });
    expect(n).toBe(4);
    expect(hasTable(editor)).toBe(true);
    expect(texts(editor, table)).toEqual([['', '', 'r0c2'], ['', '', 'r1c2'], ['r2c0', 'r2c1', 'r2c2']]);
  });

  it('clears every cell but keeps the table when the whole table is selected', () => {
    const { editor, table, cells } = setup();
    select(editor, table, cells[0][0], cells[2][2]);
    editor.update(() => { $clearCellText(); }, { discrete: true });
    expect(hasTable(editor)).toBe(true);
    expect(texts(editor, table).flat().every((t) => t === '')).toBe(true);
  });

  it('clears only the cursor cell when no cells are selected, keeping its alignment and cell colour', () => {
    const { editor, table, cells } = setup();
    editor.update(() => {
      const cell = $getNodeByKey(cells[1][2]) as TableCellNode;
      cell.setBackgroundColor('#ffcc00');
      (cell.getFirstChild() as ReturnType<typeof $createParagraphNode>).setFormat('right');
      cell.selectEnd();
    }, { discrete: true });
    editor.update(() => { $clearCellText(); }, { discrete: true });
    expect(texts(editor, table)[1]).toEqual(['r1c0', 'r1c1', '']);
    editor.getEditorState().read(() => {
      const cell = $getNodeByKey(cells[1][2]) as TableCellNode;
      expect(cell.getBackgroundColor()).toBe('#ffcc00');
      expect(cell.getChildrenSize()).toBe(1);
      expect((cell.getFirstChild() as ReturnType<typeof $createParagraphNode>).getFormatType()).toBe('right');
    });
  });
});
