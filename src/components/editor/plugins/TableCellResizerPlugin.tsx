/**
 * Drag table borders to resize, as in Word:
 * - an inner column border moves between its two columns (the table keeps its width);
 * - the right edge of the last column changes that column, and so the table width;
 * - the bottom edge of a row sets the row's height;
 * - the table's left edge moves the table's left side: it indents the table and
 *   widens or narrows the first column, while the right edge stays where it is.
 *
 * Widths and heights are stored on the table (TableNode colWidths, TableRowNode
 * height), so they are saved, synced, undoable and exported.
 */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $computeTableMap,
  $getTableNodeFromLexicalNodeOrThrow,
  $isTableCellNode,
  $isTableRowNode,
  TableNode,
  type TableCellNode,
} from '@lexical/table';
import { $getNearestNodeFromDOMNode, $getNodeByKey, type LexicalEditor } from 'lexical';
import { useEffect } from 'react';
import { MIN_ROW_HEIGHT, resizeColumns } from '../../../lib/tableLayout';
import { $getTableIndent, $setTableIndent, showTableIndent } from '../table/tableIndent';

/** The narrowest a column can become by dragging the table's left edge. */
const MIN_COLUMN = 24;

/** How close (px) the pointer must be to a border to grab it. */
const GRAB_DISTANCE = 4;

type Edge = { kind: 'column' | 'row' | 'left'; cell: HTMLTableCellElement };

/** The table cell of this editor at a point on screen, if any. */
function cellAtPoint(x: number, y: number, root: HTMLElement): HTMLTableCellElement | null {
  for (const el of document.elementsFromPoint(x, y)) {
    if (el.closest('[data-table-handle]')) return null;
    const cell = el.closest('td, th');
    if (cell instanceof HTMLTableCellElement && root.contains(cell)) return cell;
  }
  return null;
}

/**
 * Where a cell's bottom line is drawn, in client px. Usually its box's bottom, but where a table
 * runs onto the next page the space between the pages is a wide border shared by the rows either
 * side of it, so the box reaches far past the line the reader sees.
 */
function lineBottom(cell: HTMLElement): number {
  const rect = cell.getBoundingClientRect();
  const scale = cell.offsetHeight ? rect.height / cell.offsetHeight : 1;
  return rect.top + (cell.clientTop + cell.clientHeight) * (scale || 1);
}

/** A row's own height: without the room page view adds where the table runs onto the next page. */
function naturalHeight(rowEl: HTMLElement): number {
  const sheets = Array.from(document.querySelectorAll<HTMLStyleElement>('style[data-kw-pages]')).filter((s) => !s.disabled);
  sheets.forEach((s) => { s.disabled = true; });
  try {
    return rowEl.offsetHeight;
  } finally {
    sheets.forEach((s) => { s.disabled = false; });
  }
}

/**
 * The border under the pointer, if any. Each border belongs to the cell on its
 * left (columns) or above it (rows), and can be grabbed from either side, including
 * the table's outer right and bottom edges from just outside the table.
 */
function edgeAt(event: PointerEvent, root: HTMLElement): Edge | null {
  const { clientX: x, clientY: y } = event;
  const left = cellAtPoint(x - GRAB_DISTANCE, y, root);
  const above = cellAtPoint(x, y - GRAB_DISTANCE, root);
  const leftRect = left?.getBoundingClientRect();
  const dx = leftRect ? Math.abs(x - leftRect.right) : Infinity;
  const dy = above ? Math.abs(y - lineBottom(above)) : Infinity;
  if (dx > GRAB_DISTANCE && dy > GRAB_DISTANCE) {
    // The table's left edge: a first cell just to the right, nothing of the table to the left.
    const right = cellAtPoint(x + GRAB_DISTANCE, y, root);
    const table = right?.closest('table');
    if (right && table && Math.abs(x - table.getBoundingClientRect().left) <= GRAB_DISTANCE) return { kind: 'left', cell: right };
    return null;
  }
  // Near a corner, the nearer border wins.
  return dx <= dy ? { kind: 'column', cell: left! } : { kind: 'row', cell: above! };
}

/** Current rendered width of every column, in unscaled CSS px. */
function $measureColumns(editor: LexicalEditor, cellNode: TableCellNode): number[] {
  const table = $getTableNodeFromLexicalNodeOrThrow(cellNode);
  const stored = table.getColWidths();
  const columnCount = table.getColumnCount();
  if (stored && stored.length === columnCount && stored.every((w) => w > 0)) return stored.slice();
  const [map] = $computeTableMap(table, cellNode, cellNode);
  const tableElement = editor.getElementByKey(table.getKey());
  const tableWidth = tableElement?.querySelector('table')?.offsetWidth ?? tableElement?.offsetWidth ?? 600;
  const widths: number[] = [];
  for (let col = 0; col < columnCount; col += 1) {
    // Prefer a cell that spans only this column.
    let width = 0;
    for (const row of map) {
      const entry = row[col];
      if (entry && entry.cell.getColSpan() === 1) {
        width = editor.getElementByKey(entry.cell.getKey())?.offsetWidth ?? 0;
        if (width) break;
      }
    }
    widths.push(width || tableWidth / columnCount);
  }
  return widths;
}

export function TableCellResizerPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    let cleanupRoot: (() => void) | null = null;

    const attach = (root: HTMLElement) => {
      let drag: null | {
        edge: Edge;
        startX: number;
        startY: number;
        scale: number;
        guide: HTMLDivElement;
        startLine: number;
      } = null;

      const onHover = (event: PointerEvent) => {
        if (drag || event.buttons) return;
        // The Border Painter and the Eraser use clicks on the lines themselves.
        if (root.hasAttribute('data-kw-border-painter')) return;
        // Only near a table: elsewhere there is nothing to grab and nothing to measure.
        const near = event.target instanceof Element && (event.target.closest('table') || root.contains(event.target));
        const edge = near ? edgeAt(event, root) : null;
        const cursor = edge ? (edge.kind === 'row' ? 'row-resize' : 'col-resize') : '';
        if (root.style.cursor !== cursor) root.style.cursor = cursor;
      };

      const onDown = (event: PointerEvent) => {
        if (event.button !== 0 || !editor.isEditable() || root.hasAttribute('data-kw-border-painter')) return;
        const edge = edgeAt(event, root);
        if (!edge) return;
        // Don't start a text or cell selection.
        event.preventDefault();
        event.stopPropagation();
        const tableEl = edge.cell.closest('table') as HTMLTableElement;
        const tableRect = tableEl.getBoundingClientRect();
        const scale = tableEl.offsetWidth ? tableRect.width / tableEl.offsetWidth : 1; // zoom
        const guide = document.createElement('div');
        guide.setAttribute('data-table-resize-guide', edge.kind);
        Object.assign(guide.style, edge.kind !== 'row'
          ? { left: `${event.clientX}px`, top: `${tableRect.top}px`, width: '0', height: `${tableRect.height}px`, borderLeft: '2px dashed var(--brand-primary, #6d28d9)' }
          : { left: `${tableRect.left}px`, top: `${lineBottom(edge.cell)}px`, width: `${tableRect.width}px`, height: '0', borderTop: '2px dashed var(--brand-primary, #6d28d9)' });
        Object.assign(guide.style, { position: 'fixed', zIndex: '1000', pointerEvents: 'none' });
        document.body.appendChild(guide);
        drag = { edge, startX: event.clientX, startY: event.clientY, scale: scale || 1, guide, startLine: lineBottom(edge.cell) };
        document.body.style.cursor = edge.kind === 'row' ? 'row-resize' : 'col-resize';
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp, { once: true });
      };

      const onMove = (event: PointerEvent) => {
        if (!drag) return;
        if (drag.edge.kind !== 'row') drag.guide.style.left = `${event.clientX}px`;
        else drag.guide.style.top = `${drag.startLine + (event.clientY - drag.startY)}px`;
      };

      const onUp = (event: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        if (!drag) return;
        const { edge, startX, startY, scale, guide } = drag;
        drag = null;
        guide.remove();
        document.body.style.cursor = '';
        root.style.cursor = '';
        const delta = edge.kind !== 'row' ? (event.clientX - startX) / scale : (event.clientY - startY) / scale;
        if (Math.abs(delta) < 1) return;

        editor.update(() => {
          const cellNode = $getNearestNodeFromDOMNode(edge.cell);
          if (!$isTableCellNode(cellNode)) return;
          const table = $getTableNodeFromLexicalNodeOrThrow(cellNode);
          const [, cellMap] = $computeTableMap(table, cellNode, cellNode);
          if (edge.kind === 'left') {
            // Measured before anything changes: the table's place on the line and its columns.
            const widths = $measureColumns(editor, cellNode);
            const pad = getComputedStyle(root);
            const textLeft = root.getBoundingClientRect().left + parseFloat(pad.paddingLeft || '0');
            const tableEl = edge.cell.closest('table') as HTMLTableElement;
            const current = Math.max(0, (tableEl.getBoundingClientRect().left - textLeft) / scale);
            // The right edge stays put: what the indent gains, the first column loses (and back).
            const indent = Math.max(0, Math.min(current + delta, current + widths[0] - MIN_COLUMN));
            const next = [...widths];
            next[0] = widths[0] - (indent - current);
            table.setColWidths(next);
            // A centred or right-hand table becomes a left one with this indent, as in Word.
            if (table.getFormatType() !== '' && table.getFormatType() !== 'left') table.setFormat('');
            $setTableIndent(table, indent);
          } else if (edge.kind === 'column') {
            const widths = $measureColumns(editor, cellNode);
            const index = cellMap.startColumn + cellNode.getColSpan() - 1;
            // A table can't grow wider than the page's text area.
            const pad = getComputedStyle(root);
            const textWidth = root.clientWidth - parseFloat(pad.paddingLeft || '0') - parseFloat(pad.paddingRight || '0');
            const maxTotal = textWidth > 0 ? textWidth : Infinity;
            table.setColWidths(resizeColumns(widths, index, delta, maxTotal));
          } else {
            const rowIndex = cellMap.startRow + cellNode.getRowSpan() - 1;
            const row = table.getChildren()[rowIndex];
            if (!$isTableRowNode(row)) return;
            const rowEl = editor.getElementByKey(row.getKey());
            const current = rowEl ? naturalHeight(rowEl) : row.getHeight() ?? MIN_ROW_HEIGHT;
            row.setHeight(Math.max(MIN_ROW_HEIGHT, Math.round(current + delta)));
          }
        });
      };

      // On the document rather than the editor, so the outer edges answer just outside it too.
      document.addEventListener('pointermove', onHover);
      document.addEventListener('pointerdown', onDown, true);
      return () => {
        document.removeEventListener('pointermove', onHover);
        document.removeEventListener('pointerdown', onDown, true);
        window.removeEventListener('pointermove', onMove);
        root.style.cursor = '';
      };
    };

    // Show each table's indent on the page (Lexical's table element has no place for it).
    const unregisterIndent = editor.registerMutationListener(TableNode, (mutations) => {
      editor.getEditorState().read(() => {
        for (const [key, type] of mutations) {
          if (type === 'destroyed') continue;
          const node = $getNodeByKey(key);
          if (node) showTableIndent(editor.getElementByKey(key), $getTableIndent(node));
        }
      });
    }, { skipInitialization: false });

    const unregister = editor.registerRootListener((root) => {
      cleanupRoot?.();
      cleanupRoot = root ? attach(root) : null;
    });
    return () => {
      unregister();
      unregisterIndent();
      cleanupRoot?.();
    };
  }, [editor]);

  return null;
}
