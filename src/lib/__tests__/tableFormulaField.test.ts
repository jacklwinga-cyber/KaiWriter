import { describe, it, expect, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import JSZip from 'jszip';
import { createEditor, $getRoot, $createParagraphNode, $isTextNode, type LexicalEditor } from 'lexical';
import { $createTableNodeWithDimensions, $isTableNode, TableCellNode, TableNode, TableRowNode, type TableNode as TN } from '@lexical/table';
import { formulaFromWord, normalizeFormulaField, wordFormulaInstruction } from '../../components/editor/table/tableFormula';
import { $createFormulaText, $getFormulaField, $recalculateFormulas } from '../../components/editor/table/formulaField';
import { importDocumentFile } from '../importDocument';
import { lexicalToDocxBlob } from '../exportDocx';

vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));
const readBlob = (blob: Blob) => new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });

describe('formula field helpers', () => {
  it('normalises formulas and formats, and rejects anything else', () => {
    expect(normalizeFormulaField({ formula: ' sum( above ) ', format: '#,##0.00' })).toEqual({ formula: '=SUM(ABOVE)', format: '#,##0.00' });
    expect(normalizeFormulaField({ formula: 'sum( a1 : b2 )' })).toEqual({ formula: '=SUM(A1:B2)', format: '' });
    expect(normalizeFormulaField({ formula: '=A1/B1' })).toEqual({ formula: '=A1/B1', format: '' });
    expect(normalizeFormulaField({ formula: '=TOTAL(ABOVE)' })).toBeNull();
    expect(normalizeFormulaField({ formula: '=alert(1);' })).toBeNull();
    expect(normalizeFormulaField({ formula: '=SUM(ABOVE)', format: '<b>' })).toEqual({ formula: '=SUM(ABOVE)', format: '' });
  });
  it('writes and reads Word = field instructions', () => {
    const f = { formula: '=AVERAGE(LEFT)', format: '0.00' };
    expect(wordFormulaInstruction(f)).toBe('= AVERAGE(LEFT) \\# "0.00"');
    expect(formulaFromWord(wordFormulaInstruction(f))).toEqual(f);
    expect(formulaFromWord('=SUM(ABOVE)')).toEqual({ formula: '=SUM(ABOVE)', format: '' });
    expect(formulaFromWord('SEQ Figure')).toBeNull();
    expect(formulaFromWord('= B2*C2 \\# "#,##0.00" \\* MERGEFORMAT')).toEqual({ formula: '=B2*C2', format: '#,##0.00' });
    expect(formulaFromWord('=ROUND(A1;2)')).toEqual({ formula: '=ROUND(A1,2)', format: '' });
  });
});

function tableEditor(formula = '=SUM(ABOVE)'): { editor: LexicalEditor; key: string } {
  const editor = createEditor({ nodes: [TableNode, TableRowNode, TableCellNode], onError: (e) => { throw e; } });
  let key = '';
  editor.update(() => {
    const table = $createTableNodeWithDimensions(3, 1, false) as TN;
    $getRoot().append(table, $createParagraphNode());
    const cells = table.getChildren().map((r) => (r as TableRowNode).getFirstChild() as TableCellNode);
    // rows: 120, 30, =SUM(ABOVE)
    (cells[0].getFirstChildOrThrow() as ReturnType<typeof $createParagraphNode>).select().insertText('120');
    (cells[1].getFirstChildOrThrow() as ReturnType<typeof $createParagraphNode>).select().insertText('30');
    const field = $createFormulaText('0', { formula, format: '0.00' });
    (cells[2].getFirstChildOrThrow() as ReturnType<typeof $createParagraphNode>).append(field);
    key = field.getKey();
  }, { discrete: true });
  return { editor, key };
}

describe('formula fields in a table', () => {
  it('recalculate when the numbers change, and keep the formula', () => {
    const { editor, key } = tableEditor();
    editor.update(() => { $recalculateFormulas([key]); }, { discrete: true });
    const text = () => editor.getEditorState().read(() => $getRoot().getTextContent());
    expect(text()).toContain('150.00');
    editor.update(() => {
      const table = $getRoot().getFirstChild();
      if (!$isTableNode(table)) throw new Error('no table');
      const cell = (table.getChildAtIndex(1) as TableRowNode).getFirstChild() as TableCellNode;
      const t = cell.getAllTextNodes()[0];
      if ($isTextNode(t)) t.setTextContent('80');
      $recalculateFormulas([key]);
    }, { discrete: true });
    expect(text()).toContain('200.00');
    const json = JSON.stringify(editor.getEditorState().toJSON());
    expect(json).toContain('"kwFormula":{"formula":"=SUM(ABOVE)","format":"0.00"}');
    expect(editor.getEditorState().read(() => !!$getFormulaField(editor.getEditorState()._nodeMap.get(key)!))).toBe(true);
  });

  it('save to Word as a = field and come back as a formula field', async () => {
    const { editor, key } = tableEditor();
    editor.update(() => { $recalculateFormulas([key]); }, { discrete: true });
    const bytes = new Uint8Array(await readBlob(await lexicalToDocxBlob(editor.getEditorState().toJSON() as never)));
    const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')!.async('string');
    expect(xml).toMatch(/w:instr="= SUM\(ABOVE\) \\# &quot;0.00&quot;"/);
    expect(xml).toContain('150.00');
    const opened = await importDocumentFile(new NodeFile([bytes], 'f.docx') as unknown as File);
    expect(opened.content).toContain('"kwFormula":{"formula":"=SUM(ABOVE)","format":"0.00"}');
    expect(opened.content).toMatch(/"text":"150.00"[^}]*"mode":"token"|"mode":"token"[^}]*"text":"150.00"/);
  });

  it('with cell references update and survive a Word round trip', async () => {
    const { editor, key } = tableEditor('=A1*2+A2');
    editor.update(() => { $recalculateFormulas([key]); }, { discrete: true });
    expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toContain('270.00');
    const bytes = new Uint8Array(await readBlob(await lexicalToDocxBlob(editor.getEditorState().toJSON() as never)));
    const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')!.async('string');
    expect(xml).toMatch(/w:instr="= A1\*2\+A2 \\# &quot;0.00&quot;"/);
    const opened = await importDocumentFile(new NodeFile([bytes], 'f.docx') as unknown as File);
    expect(opened.content).toContain('"kwFormula":{"formula":"=A1*2+A2","format":"0.00"}');
  });

  it('with comparisons are written to Word as valid XML', async () => {
    const { editor, key } = tableEditor('=IF(A1>A2,A1,A2)');
    editor.update(() => { $recalculateFormulas([key]); }, { discrete: true });
    const bytes = new Uint8Array(await readBlob(await lexicalToDocxBlob(editor.getEditorState().toJSON() as never)));
    const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')!.async('string');
    expect(xml).toContain('w:instr="= IF(A1&gt;A2,A1,A2) \\# &quot;0.00&quot;"');
    const opened = await importDocumentFile(new NodeFile([bytes], 'f.docx') as unknown as File);
    expect(opened.content).toContain('"kwFormula":{"formula":"=IF(A1>A2,A1,A2)","format":"0.00"}');
    expect(opened.content).toContain('120.00');
  });
});

