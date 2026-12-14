import { useLexicalEditable } from '@lexical/react/useLexicalEditable';
/**
 * TableContextMenuPlugin.tsx
 *
 * Renders a small floating toolbar whenever the cursor is inside a table cell.
 * Uses @lexical/table's selection-based helpers so row/column modifications
 * work correctly with merged cells.
 *
 * Commands provided:
 *   Insert row above / below
 *   Insert column left / right
 *   Delete row
 *   Delete column
 *   Delete table
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { SELECTION_CHANGE_COMMAND, COMMAND_PRIORITY_LOW, $getSelection, $isRangeSelection } from 'lexical';
import {
  $getTableCellNodeFromLexicalNode,
  $getTableNodeFromLexicalNodeOrThrow,
  $insertTableRowAtSelection,
  $insertTableColumnAtSelection,
  $deleteTableRowAtSelection,
  $deleteTableColumnAtSelection,
} from '@lexical/table';
import {
  RowsIcon, Columns2, Trash2,
} from 'lucide-react';

interface TableToolbarPos {
  top: number;
  left: number;
}

function Separator() {
  return <div style={{ width: 1, height: 16, background: 'var(--border-color)', margin: '0 2px' }} />;
}

function ToolBtn({
  title, onClick, children,
}: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        padding: '3px 5px', borderRadius: 3, display: 'flex', alignItems: 'center',
        color: 'var(--text-primary)', fontSize: 11, gap: 3, whiteSpace: 'nowrap',
      }}
      onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
      onMouseLeave={e => (e.currentTarget.style.background = 'none')}
    >
      {children}
    </button>
  );
}

export function TableContextMenuPlugin(): React.ReactPortal | null {
  const [editor] = useLexicalComposerContext();
  const editable=useLexicalEditable();
  const [pos, setPos]         = useState<TableToolbarPos | null>(null);
  const [inTable, setInTable] = useState(false);
  const toolbarRef            = useRef<HTMLDivElement>(null);

  // Track whether cursor is in a table and compute toolbar position
  useEffect(() => {
    return editor.registerCommand(
      SELECTION_CHANGE_COMMAND,
      () => {
        editor.getEditorState().read(() => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection)) { setInTable(false); return; }

          const anchorNode = selection.anchor.getNode();
          const cell = $getTableCellNodeFromLexicalNode(anchorNode);
          if (!cell) { setInTable(false); return; }

          setInTable(true);

          // Position toolbar above the selected cell's DOM element
          const cellKey = cell.getKey();
          const cellDOM = editor.getElementByKey(cellKey);
          if (!cellDOM) return;

          const rect = cellDOM.getBoundingClientRect();
          const editorRoot = editor.getRootElement();
          if (!editorRoot) return;
          const editorRect = editorRoot.getBoundingClientRect();

          setPos({
            top:  rect.top  - editorRect.top  - 36, // 36px above cell
            left: rect.left - editorRect.left,
          });
        });
        return false;
      },
      COMMAND_PRIORITY_LOW,
    );
  }, [editor]);

  if (!editable || !inTable || !pos) return null;

  const run = (fn: () => void) => {
    editor.update(() => {
      try { fn(); } catch { /* swallow if called outside table context */ }
    });
  };

  const deleteTable = () => {
    editor.update(() => {
      try {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return;
        const node = $getTableNodeFromLexicalNodeOrThrow(selection.anchor.getNode());
        node.remove();
      } catch { /* already removed */ }
    });
    setInTable(false);
  };

  const editorRoot = editor.getRootElement();
  if (!editorRoot) return null;

  return createPortal(
    <div
      ref={toolbarRef}
      data-editor-chrome="table-tools"
      style={{
        position: 'absolute',
        top: Math.max(0, pos.top),
        left: pos.left,
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        background: '#f8fafc',
        border: '1px solid #a6b7c7',
        borderRadius: 6,
        padding: '2px 4px',
        boxShadow: '0 2px 10px rgba(0,0,0,0.4)',
        gap: 1,
        pointerEvents: 'auto',
        userSelect: 'none',
      }}
    >
      <ToolBtn title="Insert row above" onClick={() => run(() => $insertTableRowAtSelection(false))}>
        <RowsIcon size={12} /> Row ↑
      </ToolBtn>
      <ToolBtn title="Insert row below" onClick={() => run(() => $insertTableRowAtSelection(true))}>
        <RowsIcon size={12} /> Row ↓
      </ToolBtn>
      <Separator />
      <ToolBtn title="Insert column left" onClick={() => run(() => $insertTableColumnAtSelection(false))}>
        <Columns2 size={12} /> Col ←
      </ToolBtn>
      <ToolBtn title="Insert column right" onClick={() => run(() => $insertTableColumnAtSelection(true))}>
        <Columns2 size={12} /> Col →
      </ToolBtn>
      <Separator />
      <ToolBtn title="Delete row" onClick={() => run(() => $deleteTableRowAtSelection())}>
        <Trash2 size={11} /> Del Row
      </ToolBtn>
      <ToolBtn title="Delete column" onClick={() => run(() => $deleteTableColumnAtSelection())}>
        <Trash2 size={11} /> Del Col
      </ToolBtn>
      <Separator />
      <ToolBtn title="Delete table" onClick={deleteTable}>
        <Trash2 size={11} style={{ color: 'var(--text-error, #dc2626)' }} />
        <span style={{ color: 'var(--text-error, #dc2626)' }}>Table</span>
      </ToolBtn>
    </div>,
    editorRoot.parentElement ?? editorRoot,
  );
}
