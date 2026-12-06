import { describe, expect, it } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor, type LexicalEditor } from 'lexical';
import { $createHeadingNode } from '@lexical/rich-text';
import { $createTableCellNode, $createTableNode, $createTableRowNode, TableCellHeaderStates } from '@lexical/table';
import { EDITOR_NODES } from '../nodes/editorNodes';
import { $createImageNode } from '../nodes/ImageNode';
import { $checkAccessibility, contrastRatio, parseColor } from '../review/accessibility';
import { $giveTableHeaderRow } from '../table/tableActions';

function build(fn: () => void): LexicalEditor {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  editor.update(fn, { discrete: true });
  return editor;
}
const check = (editor: LexicalEditor, page?: string) => editor.getEditorState().read(() => $checkAccessibility(page));
const table = (header: boolean) => {
  const t = $createTableNode();
  for (let r = 0; r < 2; r++) {
    const row = $createTableRowNode();
    for (let c = 0; c < 2; c++) row.append($createTableCellNode(header && r === 0 ? TableCellHeaderStates.ROW : TableCellHeaderStates.NO_STATUS).append($createParagraphNode().append($createTextNode(`r${r}c${c}`))));
    t.append(row);
  }
  return t;
};

describe('accessibility checker', () => {
  it('computes WCAG contrast', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 0);
    expect(contrastRatio(parseColor('#777777')!, [255, 255, 255])).toBeCloseTo(4.48, 1);
    expect(parseColor('rgb(10, 20, 30)')).toEqual([10, 20, 30]);
    expect(parseColor('rgba(0,0,0,0.1)')).toBeNull();
  });

  it('finds pictures without alt text, but not decorative ones', () => {
    const editor = build(() => {
      $getRoot().append($createParagraphNode().append(
        $createImageNode({ src: 'a.png', altText: '' }),
        $createImageNode({ src: 'b.png', altText: 'A chart of sales' }),
        $createImageNode({ src: 'c.png', altText: '', decorative: true }),
      ));
    });
    expect(check(editor).map((i) => i.rule)).toEqual(['alt-text']);
  });

  it('finds empty headings and skipped levels', () => {
    const editor = build(() => {
      $getRoot().append(
        $createHeadingNode('h1').append($createTextNode('Title')),
        $createHeadingNode('h3').append($createTextNode('Too deep')),
        $createHeadingNode('h2'),
        $createHeadingNode('h2').append($createTextNode('Fine')),
      );
    });
    const issues = check(editor);
    expect(issues.map((i) => i.rule)).toEqual(['heading-order', 'empty-heading']);
    expect(issues[0].suggestedLevel).toBe(2);
  });

  it('finds tables without a header row; the fix adds one', () => {
    const editor = build(() => { $getRoot().append(table(true), table(false), $createParagraphNode()); });
    const issues = check(editor);
    expect(issues.map((i) => i.rule)).toEqual(['table-header']);
    editor.update(() => { $giveTableHeaderRow($getRoot().getChildAtIndex(1) as never); }, { discrete: true });
    expect(check(editor)).toEqual([]);
  });

  it('finds low-contrast text against the page or its highlight', () => {
    const editor = build(() => {
      $getRoot().append(
        $createParagraphNode().append($createTextNode('pale').setStyle('color: #bbbbbb'), $createTextNode(' fine').setStyle('color: #333333')),
        $createParagraphNode().append($createTextNode('big pale').setStyle('color: #949494; font-size: 32px')),
        $createParagraphNode().append($createTextNode('yellow on white').setStyle('color: #ffff00; background-color: #ffffff')),
      );
    });
    expect(check(editor).map((i) => i.title.split('”')[0])).toEqual(['“pale', '“yellow on white']);
    // On a dark page, dark text is the problem.
    expect(check(editor, '#000000').some((i) => i.title.startsWith('“fine'))).toBe(true);
  });
});
