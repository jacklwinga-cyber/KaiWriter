/**
 * Table commands shared by the right-click menu and the Table ribbon tab.
 * Structure changes aren't tracked, so they are refused (with a message)
 * while Track Changes is on.
 */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useCallback } from 'react';
import { showEditorNotice } from '../editorNotice';
import {
  $autofitWindow,
  $deleteColumns,
  $deleteRows,
  $deleteTable,
  $distributeColumns,
  $distributeRows,
  $insertColumn,
  $insertRow,
  $mergeSelectedCells,
  $setColumnWidths,
  $sortByColumn,
  $splitTable,
  $convertTableToText,
  $splitSelectedCell,
  $tableContext,
} from './tableActions';
import { $measureColumnWidths, $measureRowHeights, measureContentWidths, tableElementFor } from './tableDom';

const TRACKING_MESSAGE = 'Table rows, columns and merges can’t be tracked as changes. Turn off Track Changes (Review tab) to change the table’s structure.';

export type TableCommand =
  | 'insertRowAbove' | 'insertRowBelow' | 'insertColumnLeft' | 'insertColumnRight'
  | 'deleteRow' | 'deleteColumn' | 'deleteTable'
  | 'merge' | 'split'
  | 'distributeRows' | 'distributeColumns' | 'autofitContents' | 'autofitWindow'
  | 'sortAsc' | 'sortDesc' | 'splitTable' | 'toText';

const STRUCTURAL: ReadonlySet<TableCommand> = new Set([
  'insertRowAbove', 'insertRowBelow', 'insertColumnLeft', 'insertColumnRight',
  'deleteRow', 'deleteColumn', 'deleteTable', 'merge', 'split', 'sortAsc', 'sortDesc', 'splitTable', 'toText',
]);

/** Run a table command on the cursor's table (or selected cells). */
export function useTableCommand(trackChanges: boolean) {
  const [editor] = useLexicalComposerContext();
  return useCallback((command: TableCommand) => {
    if (trackChanges && STRUCTURAL.has(command)) {
      showEditorNotice(TRACKING_MESSAGE);
      return;
    }
    let message: string | null = null;
    editor.update(() => {
      const ctx = $tableContext();
      if (!ctx) {
        message = 'Put the cursor in a table first.';
        return;
      }
      switch (command) {
        case 'insertRowAbove': $insertRow(false); break;
        case 'insertRowBelow': $insertRow(true); break;
        case 'insertColumnLeft': $insertColumn(false); break;
        case 'insertColumnRight': $insertColumn(true); break;
        case 'deleteRow': $deleteRows(); break;
        case 'deleteColumn': $deleteColumns(); break;
        case 'deleteTable': $deleteTable(); break;
        case 'merge':
          if (!$mergeSelectedCells()) message = 'Select two or more cells to merge (drag across them).';
          break;
        case 'split':
          if (!$splitSelectedCell()) message = 'Only merged cells can be split.';
          break;
        case 'distributeColumns': $distributeColumns($measureColumnWidths(editor, ctx.table)); break;
        case 'distributeRows': $distributeRows($measureRowHeights(editor, ctx.table)); break;
        case 'autofitWindow': $autofitWindow(); break;
        case 'autofitContents': {
          const el = tableElementFor(editor, ctx.table);
          const root = editor.getRootElement();
          const pad = root ? getComputedStyle(root) : null;
          const maxTotal = root && pad ? root.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) : 0;
          const widths = el ? measureContentWidths(el, maxTotal) : null;
          if (widths && widths.length === ctx.table.getColumnCount()) $setColumnWidths(widths);
          break;
        }
        case 'splitTable': {
          const result = $splitTable();
          if (result === 'first-row') message = 'Put the cursor in the row that should start the second table (not the first row).';
          else if (result === 'merged') message = 'A merged cell spans this row. Split those cells first, then split the table.';
          break;
        }
        case 'toText': $convertTableToText(); break;
        case 'sortAsc':
        case 'sortDesc':
          if ($sortByColumn(command === 'sortDesc') === 'merged') message = 'Tables with merged cells can’t be sorted. Split the cells first.';
          break;
      }
    });
    if (message) showEditorNotice(message);
  }, [editor, trackChanges]);
}

