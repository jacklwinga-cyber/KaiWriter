/**
 * Table commands shared by the right-click menu and the Table ribbon tab.
 * Structure changes aren't tracked, so they are refused (with a message)
 * while Track Changes is on.
 */
import { copyToClipboard } from '@lexical/clipboard';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useCallback } from 'react';
import { showEditorNotice } from '../editorNotice';
import {
  $autofitWindow,
  $deleteColumns,
  $deleteRows,
  $clearCellText, $deleteTable,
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
  $duplicateTable,
  $moveRow,
  $moveTable,
  $selectTablePart,
} from './tableActions';
import { $measureColumnWidths, $measureRowHeights, measureContentWidths, tableElementFor } from './tableDom';

const TRACKING_MESSAGE = 'Table rows, columns and merges can’t be tracked as changes. Turn off Track Changes (Review tab) to change the table’s structure.';

export type TableCommand =
  | 'insertRowAbove' | 'insertRowBelow' | 'insertColumnLeft' | 'insertColumnRight'
  | 'deleteRow' | 'deleteColumn' | 'deleteTable' | 'clearCells'
  | 'merge' | 'split'
  | 'distributeRows' | 'distributeColumns' | 'autofitContents' | 'autofitWindow'
  | 'sortAsc' | 'sortDesc' | 'splitTable' | 'toText'
  | 'selectCell' | 'selectRow' | 'selectColumn' | 'selectTable'
  | 'copyTable' | 'cutTable' | 'duplicateTable'
  | 'moveTableUp' | 'moveTableDown' | 'moveRowUp' | 'moveRowDown';

const STRUCTURAL: ReadonlySet<TableCommand> = new Set([
  'insertRowAbove', 'insertRowBelow', 'insertColumnLeft', 'insertColumnRight',
  'deleteRow', 'deleteColumn', 'deleteTable', 'clearCells', 'merge', 'split', 'sortAsc', 'sortDesc', 'splitTable', 'toText',
  'cutTable', 'duplicateTable', 'moveTableUp', 'moveTableDown', 'moveRowUp', 'moveRowDown',
]);

/** Run a table command on the cursor's table (or selected cells). */
export function useTableCommand(trackChanges: boolean) {
  const [editor] = useLexicalComposerContext();
  return useCallback((command: TableCommand) => {
    if (trackChanges && STRUCTURAL.has(command)) {
      showEditorNotice(TRACKING_MESSAGE);
      return;
    }
    // Copy and Cut put the whole table on the clipboard in the forms Word, email and
    // KaiWriter read (the same as selecting it and pressing Ctrl+C).
    if (command === 'copyTable' || command === 'cutTable') {
      let found = false;
      editor.update(() => { found = Boolean($selectTablePart('table')); }, { discrete: true });
      if (!found) { showEditorNotice('Put the cursor in a table first.'); return; }
      void copyToClipboard(editor, null).then((copied) => {
        if (!copied) { showEditorNotice('The browser blocked copying. The table is selected: press Ctrl+C (⌘C on Mac).'); return; }
        if (command === 'cutTable') editor.update(() => { $deleteTable(); });
        showEditorNotice(command === 'cutTable' ? 'Table cut. Paste it anywhere with Ctrl+V (⌘V).' : 'Table copied. Paste it with Ctrl+V (⌘V), here, in Word or in an email.');
      }, () => showEditorNotice('The browser blocked copying. The table is selected: press Ctrl+C (⌘C on Mac).'));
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
        case 'clearCells': $clearCellText(); break;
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
        case 'selectCell': $selectTablePart('cell'); break;
        case 'selectRow': $selectTablePart('row'); break;
        case 'selectColumn': $selectTablePart('column'); break;
        case 'selectTable': $selectTablePart('table'); break;
        case 'duplicateTable': $duplicateTable(); message = 'Table duplicated below.'; break;
        case 'moveTableUp':
        case 'moveTableDown':
          if (!$moveTable(command === 'moveTableUp' ? 'up' : 'down')) message = command === 'moveTableUp' ? 'The table is already at the top.' : 'The table is already at the end.';
          break;
        case 'moveRowUp':
        case 'moveRowDown': {
          const result = $moveRow(command === 'moveRowUp' ? 'up' : 'down');
          if (result === 'edge') message = command === 'moveRowUp' ? 'This is already the first row.' : 'This is already the last row.';
          else if (result === 'merged') message = 'A merged cell joins this row to the next one. Split those cells first, then move the row.';
          break;
        }
        case 'sortAsc':
        case 'sortDesc':
          if ($sortByColumn(command === 'sortDesc') === 'merged') message = 'Tables with merged cells can’t be sorted. Split the cells first.';
          break;
      }
    });
    if (message) showEditorNotice(message);
  }, [editor, trackChanges]);
}

