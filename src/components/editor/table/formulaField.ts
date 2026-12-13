/**
 * Table formula fields, like Word's { = SUM(ABOVE) \# "0.00" }: the result is ordinary text
 * (so search, word count, PDF and every export read it as text), kept as one unit
 * (token mode) with the formula stored beside it. Results recalculate when the table changes
 * and on F9; Word export writes a real formula field.
 */
import {
  $createTextNode, $getNodeByKey, $getState, $isTextNode, $setState, createState,
  type LexicalNode, type TextNode,
} from 'lexical';
import { $findMatchingParent } from '@lexical/utils';
import { $isTableCellNode, $isTableNode } from '@lexical/table';
import { $tableMap } from './tableActions';
import { evaluateFormula, formatResult, normalizeFormulaField, type FormulaField } from './tableFormula';

export { normalizeFormulaField, wordFormulaInstruction, formulaFromWord, type FormulaField } from './tableFormula';

export const formulaFieldState = createState('kwFormula', { parse: (v): FormulaField | null => normalizeFormulaField(v) });

export function $getFormulaField(node: LexicalNode): FormulaField | null {
  return $isTextNode(node) ? $getState(node, formulaFieldState) : null;
}

export function $createFormulaText(result: string, field: FormulaField): TextNode {
  const node = $createTextNode(result).setMode('token');
  return $setState(node, formulaFieldState, field);
}

/** The value this field should show now, or null when it isn't in a table any more. */
export function $formulaResult(node: TextNode, field: FormulaField): string | null {
  const cell = $findMatchingParent(node, $isTableCellNode);
  const table = cell && $findMatchingParent(cell, $isTableNode);
  if (!cell || !table) return null;
  const map = $tableMap(table);
  let row = -1;
  let col = -1;
  const grid = map.map((cells, r) => cells.map((m, c) => {
    if (row < 0 && m.cell.is(cell)) { row = r; col = c; }
    return m.startRow === r && m.startColumn === c ? m.cell.getTextContent() : '';
  }));
  if (row < 0) return null;
  // The field's own cell doesn't count towards itself.
  grid[row][col] = '';
  const value = evaluateFormula(field.formula, grid, row, col);
  return typeof value === 'number' ? formatResult(value, field.format) : '!Syntax Error';
}

/**
 * Recalculates the given fields (inside an update). Fields that feed others (a total of totals)
 * settle after a few passes. Returns true when any text changed.
 */
export function $recalculateFormulas(keys: Iterable<string>): boolean {
  let changed = false;
  const list = [...keys];
  for (let pass = 0; pass < 4; pass += 1) {
    let thisPass = false;
    for (const key of list) {
      const node = $getNodeByKey(key);
      if (!$isTextNode(node) || !node.isAttached()) continue;
      const field = $getFormulaField(node);
      if (!field) continue;
      const result = $formulaResult(node, field);
      if (result !== null && result !== node.getTextContent()) { node.setTextContent(result); thisPass = true; }
    }
    if (!thisPass) break;
    changed = true;
  }
  return changed;
}
