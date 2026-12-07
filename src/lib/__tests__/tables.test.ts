import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import type { ContentTable } from 'pdfmake/interfaces';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $setSelection,
  createEditor,
  type LexicalEditor,
} from 'lexical';
import {
  $createTableSelectionFrom,
  $isTableCellNode,
  $isTableNode,
  $isTableRowNode,
  type TableNode,
} from '@lexical/table';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import {
  $applyBorders,
  $convertTextToTable,
  $createDesignedTable,
  $deleteColumns,
  $distributeColumns,
  $insertColumn,
  $mergeSelectedCells,
  $pasteGrid,
  $setDesign,
  $sortByColumn,
  $splitSelectedCell,
  compareCellText,
} from '../../components/editor/table/tableActions';
import {
  $getCellBorders,
  $getTableDesign,
  cellLook,
  contrastText,
  DEFAULT_DESIGN,
  designFromJson,
  normalizeDesign,
} from '../../components/editor/table/tableDesign';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPdfDefinition } from '../pdfDocument';

const pos = (row: number, col: number, rows = 4, cols = 3) => ({ row, col, rowSpan: 1, colSpan: 1, rows, cols });

describe('cellLook (table styles)', () => {
  it('Table Grid: thin black borders everywhere and nothing else, as in Word', () => {
    const look = cellLook({ ...DEFAULT_DESIGN, bandedRows: false }, pos(0, 1), {});
    expect(look.bold).toBe(false);
    expect(look.borders.top?.color).toBe('#000000');
    expect(look.fill).toBeNull();
    expect(Object.values(look.borders).every((b) => b && b.width === 1)).toBe(true);
  });

  it('Banded Blue: coloured header, banded rows, white header text', () => {
    const design = { ...DEFAULT_DESIGN, style: 'banded-blue' as const };
    expect(cellLook(design, pos(0, 0), {})).toMatchObject({ fill: '#4472c4', color: '#ffffff', bold: true });
    expect(cellLook(design, pos(1, 0), {}).fill).toBe('#d9e2f3');
    expect(cellLook(design, pos(2, 0), {}).fill).toBeNull();
    expect(cellLook({ ...design, bandedRows: false }, pos(1, 0), {}).fill).toBeNull();
  });

  it('total row, first column, plain, lines and list styles', () => {
    const total = cellLook({ ...DEFAULT_DESIGN, style: 'banded-blue', totalRow: true }, pos(3, 1), {});
    expect(total.bold).toBe(true);
    expect(total.borders.top?.width).toBe(2);
    expect(cellLook({ ...DEFAULT_DESIGN, style: 'grid-light', firstColumn: true, headerRow: false }, pos(2, 0), {}).bold).toBe(true);
    expect(Object.values(cellLook({ ...DEFAULT_DESIGN, style: 'plain' }, pos(1, 1), {}).borders).every((b) => b === null)).toBe(true);
    const lines = cellLook({ ...DEFAULT_DESIGN, style: 'lines' }, pos(2, 1), {});
    expect(lines.borders.left).toBeNull();
    expect(lines.borders.top).not.toBeNull();
    const list = cellLook({ ...DEFAULT_DESIGN, style: 'list-blue' }, pos(2, 1), {});
    expect(list.borders.left).toBeNull(); // no inner lines
    expect(cellLook({ ...DEFAULT_DESIGN, style: 'list-blue' }, pos(2, 0), {}).borders.left).not.toBeNull(); // outer edge
  });

  it('a cell’s own shading and borders win over the style', () => {
    const look = cellLook({ ...DEFAULT_DESIGN, style: 'banded-blue' }, pos(1, 1), {
      backgroundColor: '#ffd966',
      borders: { top: { width: 3, color: '#ff0000', style: 'dashed' }, left: { width: 0, color: '#000000', style: 'none' } },
    });
    expect(look.fill).toBe('#ffd966');
    expect(look.borders.top).toMatchObject({ width: 3, style: 'dashed' });
    expect(look.borders.left).toBeNull();
  });

  it('older tables (no design) keep the grid look and their header cells', () => {
    expect(cellLook(null, pos(0, 0), { isHeader: true }).bold).toBe(true);
    expect(cellLook(null, pos(0, 0), { isHeader: false }).bold).toBe(false);
    expect(cellLook(null, pos(1, 0), {}).fill).toBeNull();
  });

  it('keeps text readable on any fill', () => {
    expect(contrastText('#d9e2f3')).toBe('#000000');
    expect(contrastText('#4472c4')).toBe('#ffffff');
    expect(contrastText('#fff')).toBe('#000000');
  });

  it('normalises saved designs', () => {
    expect(normalizeDesign({ style: 'nope', headerRow: false })).toMatchObject({ style: 'grid', headerRow: false, bandedRows: true });
    expect(normalizeDesign(null)).toBeNull();
    expect(designFromJson({ $: { kwTable: { style: 'plain' } } })?.style).toBe('plain');
  });

  it('sorts numbers, dates and text sensibly', () => {
    expect(['10', '9', '£2.50', '100'].sort(compareCellText)).toEqual(['£2.50', '9', '10', '100']);
    expect(['2026-03-01', '2025-12-31'].sort(compareCellText)).toEqual(['2025-12-31', '2026-03-01']);
    expect(['pear', 'Apple', 'banana'].sort(compareCellText)).toEqual(['Apple', 'banana', 'pear']);
  });
});

// ── Editing operations on a real editor ───────────────────────────────────

function setup(rows: string[][], headerRow = true): { editor: LexicalEditor; key: string } {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  let key = '';
  editor.update(() => {
    const table = $createDesignedTable(rows.length, rows[0].length, headerRow);
    key = table.getKey();
    table.getChildren().forEach((row, r) => {
      if (!$isTableRowNode(row)) return;
      row.getChildren().forEach((cell, c) => {
        if (!$isTableCellNode(cell)) return;
        cell.clear();
        cell.append($createParagraphNode().append($createTextNode(rows[r][c])));
      });
    });
    $getRoot().append(table);
  }, { discrete: true });
  return { editor, key };
}

function run(editor: LexicalEditor, fn: (table: TableNode) => void) {
  editor.update(() => {
    const table = $getRoot().getChildren().find($isTableNode)!;
    fn(table);
  }, { discrete: true });
}

const cellAt = (table: TableNode, r: number, c: number) => {
  const row = table.getChildren()[r];
  return $isTableRowNode(row) ? row.getChildren()[c] : null;
};

function grid(editor: LexicalEditor): string[][] {
  return editor.read(() => {
    const table = $getRoot().getChildren().find($isTableNode);
    return table ? table.getChildren().filter($isTableRowNode).map((r) => r.getChildren().map((c) => c.getTextContent())) : [];
  });
}

describe('table operations', () => {
  const data = [['Name', 'Qty'], ['Pears', '10'], ['Apples', '3'], ['Cherries', '25']];

  it('sorts body rows by the cursor’s column and keeps the header on top', () => {
    const { editor } = setup(data);
    run(editor, (t) => { (cellAt(t, 1, 1) as never as { selectStart: () => void }).selectStart(); expect($sortByColumn(false)).toBe('ok'); });
    expect(grid(editor).map((r) => r[0])).toEqual(['Name', 'Apples', 'Pears', 'Cherries']);
    run(editor, (t) => { (cellAt(t, 1, 0) as never as { selectStart: () => void }).selectStart(); $sortByColumn(true); });
    expect(grid(editor).map((r) => r[0])).toEqual(['Name', 'Pears', 'Cherries', 'Apples']);
  });

  it('merges selected cells, refuses to sort merged tables, and splits them again', () => {
    const { editor } = setup(data);
    run(editor, (t) => {
      const a = cellAt(t, 1, 0); const b = cellAt(t, 2, 0);
      if (!$isTableCellNode(a) || !$isTableCellNode(b)) throw new Error('cells');
      $setSelection($createTableSelectionFrom(t, a, b));
      expect($mergeSelectedCells()).toBe(true);
    });
    expect(editor.read(() => { const t = $getRoot().getChildren().find($isTableNode)!; const c = cellAt(t, 1, 0); return $isTableCellNode(c) ? c.getRowSpan() : 0; })).toBe(2);
    run(editor, () => { expect($sortByColumn(false)).toBe('merged'); });
    run(editor, (t) => { (cellAt(t, 1, 0) as never as { selectStart: () => void }).selectStart(); expect($splitSelectedCell()).toBe(true); });
    expect(grid(editor).map((r) => r.length)).toEqual([2, 2, 2, 2]);
  });

  it('keeps resized column widths in step when columns are added or removed', () => {
    const { editor } = setup(data);
    run(editor, (t) => { t.setColWidths([300, 200]); (cellAt(t, 1, 0) as never as { selectStart: () => void }).selectStart(); $insertColumn(true); });
    let widths = editor.read(() => $getRoot().getChildren().find($isTableNode)!.getColWidths());
    expect(widths).toHaveLength(3);
    expect(widths!.reduce((a, b) => a + b, 0)).toBeCloseTo(500, -1);
    run(editor, (t) => { (cellAt(t, 1, 1) as never as { selectStart: () => void }).selectStart(); $deleteColumns(); });
    widths = editor.read(() => $getRoot().getChildren().find($isTableNode)!.getColWidths());
    expect(widths).toHaveLength(2);
    run(editor, (t) => { (cellAt(t, 0, 0) as never as { selectStart: () => void }).selectStart(); $distributeColumns([300, 100]); });
    expect(editor.read(() => $getRoot().getChildren().find($isTableNode)!.getColWidths())).toEqual([200, 200]);
  });

  it('applies outside borders around a selection only', () => {
    const { editor } = setup([['a', 'b', 'c'], ['d', 'e', 'f'], ['g', 'h', 'i']]);
    run(editor, (t) => {
      const a = cellAt(t, 0, 0); const b = cellAt(t, 1, 1);
      if (!$isTableCellNode(a) || !$isTableCellNode(b)) throw new Error('cells');
      $setSelection($createTableSelectionFrom(t, a, b));
      $applyBorders('outside', { width: 2, color: '#ff0000', style: 'solid' });
    });
    const borders = editor.read(() => {
      const t = $getRoot().getChildren().find($isTableNode)!;
      return [[0, 0], [0, 1], [1, 0], [1, 1], [2, 2]].map(([r, c]) => Object.keys($getCellBorders(cellAt(t, r, c)!)).sort().join(','));
    });
    expect(borders).toEqual(['left,top', 'right,top', 'bottom,left', 'bottom,right', '']);
  });

  it('turns the header row option on and off (header cells follow)', () => {
    const { editor } = setup(data);
    run(editor, (t) => { (cellAt(t, 1, 0) as never as { selectStart: () => void }).selectStart(); $setDesign({ headerRow: false, style: 'banded-green' }); });
    const state = editor.read(() => {
      const t = $getRoot().getChildren().find($isTableNode)!;
      const c = cellAt(t, 0, 0);
      return { design: $getTableDesign(t), header: $isTableCellNode(c) && c.hasHeader() };
    });
    expect(state.design).toMatchObject({ style: 'banded-green', headerRow: false });
    expect(state.header).toBe(false);
  });

  it('pastes tab-separated text into cells, adding rows', () => {
    const { editor } = setup([['h1', 'h2'], ['', '']]);
    run(editor, (t) => { (cellAt(t, 1, 0) as never as { selectStart: () => void }).selectStart(); expect($pasteGrid('A\tB\nC\tD\nE\tF\n')).toBe(true); });
    expect(grid(editor)).toEqual([['h1', 'h2'], ['A', 'B'], ['C', 'D'], ['E', 'F']]);
  });

  it('converts tab- or comma-separated lines to a table', () => {
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    editor.update(() => {
      const root = $getRoot();
      root.append($createParagraphNode().append($createTextNode('Name, Qty')), $createParagraphNode().append($createTextNode('Pears, 10')));
      const first = root.getFirstChildOrThrow();
      const last = root.getLastChildOrThrow();
      const sel = first.selectStart();
      const lastText = $isElementNode(last) ? last.getFirstDescendant() : null;
      sel.focus.set(lastText!.getKey(), 3, 'text');
      expect($convertTextToTable()).toBe(true);
    }, { discrete: true });
    expect(grid(editor)).toEqual([['Name', 'Qty'], ['Pears', '10']]);
  });
});

// ── Export ────────────────────────────────────────────────────────────────

const tcell = (text: string, extra: object = {}) => ({ type: 'tablecell', headerState: 0, colSpan: 1, rowSpan: 1, children: [{ type: 'paragraph', children: [{ type: 'text', text, format: 0 }] }], ...extra });
const designed = {
  root: {
    type: 'root',
    children: [{
      type: 'table',
      $: { kwTable: { ...DEFAULT_DESIGN, style: 'banded-blue' } },
      children: [
        { type: 'tablerow', $: { kwRow: { cantSplit: true } }, children: [tcell('Name', { headerState: 1 }), tcell('Qty', { headerState: 1 })] },
        { type: 'tablerow', children: [tcell('Pears', { verticalAlign: 'middle' }), tcell('10', { $: { kwCell: { borders: { top: { width: 3, color: '#ff0000', style: 'dashed' } } } } })] },
        { type: 'tablerow', children: [tcell('Apples'), tcell('3')] },
      ],
    }],
  },
};

describe('exporting designed tables', () => {
  it('writes the style’s fills, text colour, borders and row options to Word', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(designed, 'Doc'));
    const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';
    expect(xml).toContain('<w:tblHeader');
    expect(xml).toContain('<w:cantSplit');
    expect(xml).toMatch(/<w:shd[^>]*w:fill="4472C4"/); // header fill
    expect(xml).toMatch(/<w:shd[^>]*w:fill="D9E2F3"/); // band
    expect(xml).toMatch(/<w:color w:val="FFFFFF"\/>/); // white header text
    expect(xml).toMatch(/<w:top w:val="dashed"[^>]*w:color="FF0000"/);
    expect(xml).toMatch(/<w:vAlign w:val="center"\/>/);
  });

  it('draws the same look in the PDF', () => {
    const def = lexicalToPdfDefinition(designed, { title: 'T' });
    const t = (def.content as ContentTable[]).find((c) => 'table' in c)!;
    const [header, body1] = t.table.body;
    expect(header[0]).toMatchObject({ fillColor: '#4472c4', color: '#ffffff', bold: true });
    expect(body1[0]).toMatchObject({ fillColor: '#d9e2f3' });
    expect(body1[1]).toMatchObject({ borderColor: expect.arrayContaining(['#ff0000']) });
    expect(t.table.headerRows).toBe(1);
    expect(t.table.dontBreakRows).toBe(true);
  });

  it('does not repeat the header when that option is off', () => {
    const off = JSON.parse(JSON.stringify(designed));
    off.root.children[0].$.kwTable.repeatHeader = false;
    const t = (lexicalToPdfDefinition(off, { title: 'T' }).content as ContentTable[]).find((c) => 'table' in c)!;
    expect(t.table.headerRows).toBe(0);
  });
});

describe('opening Word tables', () => {
  it('keeps merged cells, column widths, shading and vertical alignment', async () => {
    const { importDocumentFile } = await import('../importDocument');
    const tc = (text: string, extra: object = {}) => ({ type: 'tablecell', headerState: 0, colSpan: 1, rowSpan: 1, children: [{ type: 'paragraph', children: [{ type: 'text', text, format: 0 }] }], ...extra });
    const state = { root: { type: 'root', children: [{ type: 'table', colWidths: [100, 200, 300], $: { kwTable: { ...DEFAULT_DESIGN, style: 'plain' } }, children: [
      { type: 'tablerow', children: [tc('A', { colSpan: 2, backgroundColor: '#ffd966' }), tc('C', { rowSpan: 2, verticalAlign: 'bottom' })] },
      { type: 'tablerow', children: [tc('D'), tc('E', { verticalAlign: 'middle' })] },
    ] }] } };
    const blob = await lexicalToDocxBlob(state, 'Doc');
    const buffer = await new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });
    const result = await importDocumentFile(new File([buffer], 'Doc.docx'));
    const table = (JSON.parse(result.content) as { root: { children: Array<Record<string, unknown>> } }).root.children.find((c) => c.type === 'table') as Record<string, unknown>;
    expect(table.colWidths).toEqual([100, 200, 300]);
    const rows = table.children as Array<{ children: Array<Record<string, unknown>> }>;
    expect(rows[0].children[0]).toMatchObject({ colSpan: 2, backgroundColor: '#ffd966' });
    expect(rows[0].children[1]).toMatchObject({ rowSpan: 2, verticalAlign: 'bottom' });
    expect(rows[1].children[1]).toMatchObject({ verticalAlign: 'middle' });
  });
});

describe('scaleTable (corner handle)', async () => {
  const { scaleTable, MIN_COLUMN_WIDTH, MIN_ROW_HEIGHT } = await import('../tableLayout');
  it('scales widths and heights, keeps within the text width and the minimums', () => {
    expect(scaleTable([100, 200], [40, 40], 1.5, 0.5)).toEqual({ widths: [150, 300], heights: [MIN_ROW_HEIGHT, MIN_ROW_HEIGHT] });
    expect(scaleTable([100, 200], [40], 3, 1, 600).widths).toEqual([200, 400]);
    expect(scaleTable([100, 200], [40], 0.01, 1).widths.every((w) => w >= MIN_COLUMN_WIDTH)).toBe(true);
  });
});
