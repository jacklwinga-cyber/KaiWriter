/**
 * Tables in the editor: paints each cell's look (table style, shading,
 * borders), fills cells from pasted spreadsheet text, and shows a right-click
 * menu for table operations.
 */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $isTableCellNode,
  $isTableNode,
  TableCellNode,
  TableNode,
  TableRowNode,
} from '@lexical/table';
import { $findMatchingParent, mergeRegister } from '@lexical/utils';
import {
  $getNearestNodeFromDOMNode,
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_CRITICAL,
  COMMAND_PRIORITY_HIGH,
  KEY_TAB_COMMAND,
  PASTE_COMMAND,
} from 'lexical';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { $paintTable } from '../table/tableDom';
import { $pasteGrid, $tableContext } from '../table/tableActions';
import { TableMenuItems, type TableMenuItem } from '../table/TableMenu';
import { useTableCommand } from '../table/useTableCommand';

interface Props {
  /** Table structure changes aren't tracked; they're refused while Track Changes is on. */
  trackChanges: boolean;
  onOpenTableTab?: () => void;
}

export function TableDesignPlugin({ trackChanges, onOpenTableTab }: Props) {
  const [editor] = useLexicalComposerContext();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const runCommand = useTableCommand(trackChanges);

  // Alt+Shift+↑/↓ moves the cursor's row, as in Word. Listened for on the page itself,
  // before the table library's own arrow-key handling sees it.
  useEffect(() => {
    let cleanup: (() => void) | null = null;
    const unregister = editor.registerRootListener((root) => {
      cleanup?.();
      cleanup = null;
      if (!root) return;
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        if (!event.shiftKey || !event.altKey || event.metaKey || event.ctrlKey) return;
        const inTable = editor.getEditorState().read(() => Boolean($tableContext()));
        if (!inTable) return;
        event.preventDefault();
        event.stopPropagation();
        runCommand(event.key === 'ArrowUp' ? 'moveRowUp' : 'moveRowDown');
      };
      root.addEventListener('keydown', onKey, true);
      cleanup = () => root.removeEventListener('keydown', onKey, true);
    });
    return () => { unregister(); cleanup?.(); };
  }, [editor, runCommand]);

  useEffect(() => {
    // Tab in the last cell adds a row and moves into it, as in Word.
    const tab = (event: KeyboardEvent) => {
      if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false;
      const last = editor.getEditorState().read(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
        const ctx = $tableContext();
        if (!ctx) return false;
        return ctx.table.getLastDescendant() !== null && $findMatchingParent(ctx.table.getLastDescendant()!, $isTableCellNode)?.is(ctx.anchor) === true;
      });
      if (!last) return false;
      if (trackChanges) return false;
      event.preventDefault();
      runCommand('insertRowBelow');
      editor.update(() => {
        const ctx = $tableContext();
        const row = ctx?.table.getLastChild();
        const first = row && 'getFirstChild' in row ? (row as TableRowNode).getFirstChild() : null;
        if ($isTableCellNode(first)) first.selectStart();
      });
      return true;
    };
    return editor.registerCommand(KEY_TAB_COMMAND, tab, COMMAND_PRIORITY_CRITICAL);
  }, [editor, runCommand, trackChanges]);

  // Paint cells whenever a table, row or cell changes (and once for existing tables).
  useEffect(() => {
    const pending = new Set<string>();
    let scheduled = false;
    const schedule = (keys: Iterable<string>) => {
      for (const k of keys) pending.add(k);
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        const keys = [...pending];
        pending.clear();
        editor.read(() => {
          const tables = new Map<string, TableNode>();
          for (const key of keys) {
            const node = $getNodeByKey(key);
            const table = node && ($isTableNode(node) ? node : ($findMatchingParent(node, $isTableNode) as TableNode | null));
            if (table) tables.set(table.getKey(), table);
          }
          for (const table of tables.values()) $paintTable(editor, table);
        });
      });
    };
    const listener = (mutations: Map<string, string>) => {
      schedule([...mutations].filter(([, m]) => m !== 'destroyed').map(([k]) => k));
    };
    return mergeRegister(
      editor.registerMutationListener(TableNode, listener),
      editor.registerMutationListener(TableRowNode, listener),
      editor.registerMutationListener(TableCellNode, listener),
      // Spreadsheet text (tab-separated) pasted into a table fills the cells.
      editor.registerCommand(
        PASTE_COMMAND,
        (event) => {
          if (!(event instanceof ClipboardEvent) || !event.clipboardData) return false;
          if (event.clipboardData.types.includes('text/html')) return false; // tables in HTML are handled by Lexical
          const text = event.clipboardData.getData('text/plain');
          if (!text.includes('\t')) return false;
          // Command handlers run inside an editor update, so edit directly.
          const handled = $tableContext() !== null && $pasteGrid(text);
          if (handled) event.preventDefault();
          return handled;
        },
        COMMAND_PRIORITY_HIGH,
      ),
    );
  }, [editor]);

  // Right-click in a table: the table menu.
  useEffect(() => {
    let cleanup: (() => void) | null = null;
    const unregister = editor.registerRootListener((root) => {
      cleanup?.();
      cleanup = null;
      if (!root) return;
      const onContext = (e: MouseEvent) => {
        if (!(e.target instanceof Node) || e.shiftKey) return; // Shift+right-click: the browser's own menu
        const inTable = editor.read(() => {
          const node = $getNearestNodeFromDOMNode(e.target as Node);
          return Boolean(node && ($isTableCellNode(node) || $findMatchingParent(node, $isTableCellNode)));
        });
        if (!inTable) return;
        e.preventDefault();
        // Put the cursor in the cell that was right-clicked, unless cells are already selected there.
        editor.update(() => {
          const ctx = $tableContext();
          const node = $getNearestNodeFromDOMNode(e.target as Node);
          const cell = node && ($isTableCellNode(node) ? node : $findMatchingParent(node, $isTableCellNode));
          if (cell && !(ctx && ctx.cells.length > 1 && ctx.cells.some((c) => c.is(cell)))) cell.selectStart();
        });
        setMenu({ x: e.clientX, y: e.clientY });
      };
      root.addEventListener('contextmenu', onContext);
      cleanup = () => root.removeEventListener('contextmenu', onContext);
    });
    return () => {
      unregister();
      cleanup?.();
    };
  }, [editor]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (e.type === 'mousedown' && (e.target as Element | null)?.closest?.('[data-kw-table-menu]')) return;
      setMenu(null);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  if (!menu) return null;
  return createPortal(
    <div
      data-kw-table-menu
      role="menu"
      aria-label="Table"
      style={{
        position: 'fixed', left: Math.min(menu.x, window.innerWidth - 240), top: Math.max(8, Math.min(menu.y, window.innerHeight - Math.min(820, window.innerHeight - 16) - 8)), zIndex: 1000, maxHeight: 'calc(100vh - 16px)', overflowY: 'auto',
        minWidth: 220, background: 'var(--bg-surface)', color: 'var(--text-primary, #111)',
        border: '1px solid var(--border-color, #ddd)', borderRadius: 8, padding: 4, boxShadow: '0 8px 28px rgba(0,0,0,0.25)', fontSize: 13,
      }}
    >
      <TableMenuItems
        trackChanges={trackChanges}
        onDone={() => setMenu(null)}
        extra={onOpenTableTab ? [{ label: 'Table design and layout…', run: () => onOpenTableTab() } as TableMenuItem] : []}
      />
    </div>,
    document.body,
  );
}
