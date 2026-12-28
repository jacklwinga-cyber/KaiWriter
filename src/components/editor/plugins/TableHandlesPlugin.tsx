/**
 * Word's two table handles, shown while the pointer or the cursor is in a table:
 * - top-left (⊞): click to select the whole table; drag to move the table
 *   above or below another paragraph, or across to the left, centre or right;
 * - bottom-right (□): drag to resize the whole table (Shift keeps its shape).
 * Column and row borders are dragged in TableCellResizerPlugin.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createTableSelectionFrom, $isTableCellNode, $isTableNode, $isTableRowNode, type TableNode } from '@lexical/table';
import { $findMatchingParent, mergeRegister } from '@lexical/utils';
import { $getNearestNodeFromDOMNode, $getNodeByKey, $getRoot, $getSelection, $setSelection, COMMAND_PRIORITY_CRITICAL, KEY_BACKSPACE_COMMAND, KEY_DELETE_COMMAND, type NodeKey } from 'lexical';
import { $deleteFullySelectedTable } from '../table/tableActions';
import { isTracking } from '../trackChanges';
import { Move } from 'lucide-react';
import { MIN_ROW_HEIGHT, scaleTable } from '../../../lib/tableLayout';
import { $getTableIndent, $setTableIndent } from '../table/tableIndent';
import { smooth } from '../../../lib/ui/motion';

interface Box { key: NodeKey; left: number; top: number; right: number; bottom: number; showMove: boolean; showResize: boolean }

function $tableOf(node: ReturnType<typeof $getNearestNodeFromDOMNode>): TableNode | null {
  if (!node) return null;
  return ($isTableNode(node) ? node : $findMatchingParent(node, $isTableNode)) as TableNode | null;
}

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if (overflowY === 'auto' || overflowY === 'scroll') return p;
  }
  return null;
}

export function TableHandlesPlugin() {
  const [editor] = useLexicalComposerContext();

  // Whole table selected (handle, Select Table, or dragging over every cell):
  // Backspace and Delete remove the table, as in Word. Undo brings it back.
  // While tracking changes the table is left to the cell clear, which is tracked.
  useEffect(() => {
    const remove = (event: KeyboardEvent | null) => {
      if (isTracking() || !editor.isEditable()) return false;
      if (!$deleteFullySelectedTable()) return false;
      event?.preventDefault();
      event?.stopPropagation();
      return true;
    };
    return mergeRegister(
      editor.registerCommand(KEY_BACKSPACE_COMMAND, remove, COMMAND_PRIORITY_CRITICAL),
      editor.registerCommand(KEY_DELETE_COMMAND, remove, COMMAND_PRIORITY_CRITICAL),
    );
  }, [editor]);
  const [box, setBox] = useState<Box | null>(null);
  const hovered = useRef<NodeKey | null>(null);
  const dragging = useRef(false);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (dragging.current) return;
        if (!editor.isEditable()) { setBox(null); return; }
        // The table under the pointer wins; otherwise the one the cursor is in.
        const key = hovered.current ?? editor.getEditorState().read(() => {
          const selection = $getSelection();
          const node = selection ? selection.getNodes()[0] : null;
          return node ? $tableOf(node)?.getKey() ?? null : null;
        });
        const el = key ? editor.getElementByKey(key) : null;
        const table = el?.tagName === 'TABLE' ? el : el?.querySelector('table');
        if (!key || !table) { setBox(null); return; }
        const r = table.getBoundingClientRect();
        // Hidden while the table is scrolled out of the document area (under the ribbon or ruler).
        const scroller = scrollParent(table);
        const view = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
        // Each handle shows while its own corner is in view: the resize corner stays usable
        // on a long table whose top has scrolled away, as in Word.
        const showMove = r.top - 18 >= view.top && r.top <= view.bottom;
        const showResize = r.bottom >= view.top && r.bottom + 4 <= view.bottom;
        if (!showMove && !showResize) { setBox(null); return; }
        setBox((b) => (b && b.key === key && b.left === r.left && b.top === r.top && b.right === r.right && b.bottom === r.bottom && b.showMove === showMove && b.showResize === showResize
          ? b : { key, left: r.left, top: r.top, right: r.right, bottom: r.bottom, showMove, showResize }));
      });
    };
    const onPointer = (e: PointerEvent) => {
      if (e.buttons || dragging.current) return;
      const root = editor.getRootElement();
      const target = e.target as Element | null;
      if (target?.closest?.('[data-table-handle]')) return;
      const tableEl = root && target && root.contains(target) ? target.closest('table') : null;
      const key = tableEl ? editor.read(() => $tableOf($getNearestNodeFromDOMNode(tableEl))?.getKey() ?? null) : null;
      if (key !== hovered.current) { hovered.current = key; measure(); }
    };
    const unregister = editor.registerUpdateListener(() => { measure(); });
    const unregisterEditable = editor.registerEditableListener(() => { measure(); });
    document.addEventListener('pointermove', onPointer);
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      unregister();
      unregisterEditable();
      document.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [editor]);

  if (!box) return null;
  const { key } = box;

  const selectTable = () => editor.update(() => {
    const table = $getNodeByKey(key);
    if (!$isTableNode(table)) return;
    const cells = table.getChildren().flatMap((row) => ($isTableRowNode(row) ? row.getChildren() : []));
    const first = cells.find($isTableCellNode);
    const last = [...cells].reverse().find($isTableCellNode);
    if (first && last) $setSelection($createTableSelectionFrom(table, first, last));
  });

  /**
   * Drag the move handle, as in Word: an outline of the table follows the pointer.
   * Up or down moves the table between paragraphs (a line shows where); left or right
   * lines it up with the left, centre or right of the page's text area.
   */
  const startMove = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const root = editor.getRootElement();
    const tableEl = editor.getElementByKey(key);
    if (!root || !tableEl) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    let moved = false;
    let drop: { key: NodeKey; before: boolean } | null = null;
    let align: '' | 'center' | 'right' | null = null;
    const guide = document.createElement('div');
    Object.assign(guide.style, { position: 'fixed', height: '0', borderTop: '2px solid var(--brand-primary, #6d28d9)', zIndex: '1000', pointerEvents: 'none', display: 'none' });
    const ghost = document.createElement('div');
    Object.assign(ghost.style, { position: 'fixed', width: `${width}px`, height: `${height}px`, border: '1px dashed var(--brand-primary, #6d28d9)', background: 'rgba(109, 40, 217, 0.05)', zIndex: '1000', pointerEvents: 'none', display: 'none' });
    document.body.append(guide, ghost);
    const pad = getComputedStyle(root);
    const rootRect = root.getBoundingClientRect();
    const textLeft = rootRect.left + parseFloat(pad.paddingLeft || '0');
    const textRight = rootRect.right - parseFloat(pad.paddingRight || '0');
    const canAlign = width < textRight - textLeft - 4;
    // The document's top-level blocks, top to bottom, other than this table.
    const blocks = editor.read(() => $getRoot().getChildren().filter((n) => n.getKey() !== key).flatMap((n) => {
      const el = editor.getElementByKey(n.getKey());
      return el ? [{ key: n.getKey(), el }] : [];
    }));
    const ownIndex = editor.read(() => $getNodeByKey(key)?.getIndexWithinParent() ?? -1);
    // Near the top or bottom of the window the page scrolls, so a table can go anywhere.
    const scroller = scrollParent(root);
    let last: PointerEvent | null = null;
    let frame = 0;
    const autoScroll = () => {
      frame = 0;
      if (!last || !moved) return;
      const view = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
      const edge = 48;
      const y = last.clientY;
      const step = y < view.top + edge ? -Math.ceil((view.top + edge - y) / 3) : y > view.bottom - edge ? Math.ceil((y - (view.bottom - edge)) / 3) : 0;
      if (!step) return;
      if (scroller) scroller.scrollTop += step; else window.scrollBy(0, step);
      onMove(last, true);
      frame = requestAnimationFrame(autoScroll);
    };
    const onMove = (ev: PointerEvent, fromScroll = false) => {
      last = ev;
      if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
      moved = true;
      dragging.current = true;
      document.body.style.cursor = 'move';
      const left = box.left + ev.clientX - startX;
      const top = box.top + ev.clientY - startY;
      Object.assign(ghost.style, { display: 'block', left: `${left}px`, top: `${top}px` });
      // Where it goes in the text: the block under the pointer, or the first or last one.
      drop = null;
      const rects = blocks.map((b) => ({ ...b, r: b.el.getBoundingClientRect() }));
      const y = ev.clientY;
      const hit = rects.find((b) => y >= b.r.top && y <= b.r.bottom) ?? rects.find((b) => y < b.r.top) ?? rects[rects.length - 1];
      if (hit && Math.abs(ev.clientY - startY) > 8) {
        const before = y < hit.r.top + hit.r.height / 2;
        const index = editor.read(() => $getNodeByKey(hit.key)?.getIndexWithinParent() ?? -1);
        // Dropping right above or below itself is no move.
        const lands = before ? index : index + 1;
        if (lands !== ownIndex && lands !== ownIndex + 1) drop = { key: hit.key, before };
      }
      if (drop) {
        const r = editor.getElementByKey(drop.key)!.getBoundingClientRect();
        Object.assign(guide.style, { display: 'block', left: `${textLeft}px`, width: `${textRight - textLeft}px`, top: `${drop.before ? r.top - 2 : r.bottom + 1}px` });
      } else guide.style.display = 'none';
      // Across the page: whichever third of the text area the table's middle is in.
      align = null;
      if (canAlign && Math.abs(ev.clientX - startX) > 16) {
        const third = (textRight - textLeft) / 3;
        const middle = left + width / 2 - textLeft;
        align = middle < third ? '' : middle < 2 * third ? 'center' : 'right';
      }
      if (!fromScroll && !frame) frame = requestAnimationFrame(autoScroll);
    };
    const onPointerMove = (ev: PointerEvent) => onMove(ev);
    const onUp = (ev?: Event) => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (frame) cancelAnimationFrame(frame);
      if (ev?.type === 'pointercancel') { guide.remove(); ghost.remove(); document.body.style.cursor = ''; dragging.current = false; return; }
      guide.remove();
      ghost.remove();
      document.body.style.cursor = '';
      dragging.current = false;
      if (!moved) { selectTable(); return; }
      if (!drop && align === null) return;
      const target = drop;
      const format = align;
      editor.update(() => {
        const table = $getNodeByKey(key);
        if (!$isTableNode(table)) return;
        if (target) {
          const anchor = $getNodeByKey(target.key);
          if (anchor) {
            if (target.before) anchor.insertBefore(table);
            else anchor.insertAfter(table);
          }
        }
        if (format !== null) {
          if (table.getFormatType() !== format) table.setFormat(format);
          // Lined up with the left, centre or right: any indent from the left edge goes.
          if ($getTableIndent(table)) $setTableIndent(table, 0);
        }
        // The cursor goes with the table, into its first cell.
        table.selectStart();
      }, {
        // Show where it went: tables often look alike, and it may land off screen.
        onUpdate: () => {
          const el = editor.getElementByKey(key);
          if (!el) return;
          el.scrollIntoView?.({ block: 'nearest', behavior: smooth() });
          el.classList.add('kw-table-moved');
          window.setTimeout(() => el.classList.remove('kw-table-moved'), 1400);
        },
      });
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  /** Drag the corner handle: a dashed outline shows the new size. */
  const startResize = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    dragging.current = true;
    const startW = box.right - box.left;
    const startH = box.bottom - box.top;
    const outline = document.createElement('div');
    Object.assign(outline.style, { position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, width: `${startW}px`, height: `${startH}px`, border: '1px dashed var(--brand-primary, #6d28d9)', zIndex: '1000', pointerEvents: 'none' });
    document.body.appendChild(outline);
    document.body.style.cursor = 'nwse-resize';
    let sx = 1;
    let sy = 1;
    const onMove = (ev: PointerEvent) => {
      sx = Math.max(0.1, (startW + ev.clientX - e.clientX) / startW);
      sy = Math.max(0.1, (startH + ev.clientY - e.clientY) / startH);
      if (ev.shiftKey) sy = sx;
      outline.style.width = `${startW * sx}px`;
      outline.style.height = `${startH * sy}px`;
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      outline.remove();
      document.body.style.cursor = '';
      dragging.current = false;
      if (Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
      const root = editor.getRootElement();
      editor.update(() => {
        const table = $getNodeByKey(key);
        if (!$isTableNode(table)) return;
        const tableEl = editor.getElementByKey(key)?.querySelector('table') ?? editor.getElementByKey(key);
        if (!tableEl) return;
        const rows = table.getChildren().filter($isTableRowNode);
        const firstRow = tableEl.querySelector('tr');
        const stored = table.getColWidths();
        const widths = stored && stored.length === table.getColumnCount() && stored.every((w) => w > 0)
          ? [...stored]
          : [...(firstRow?.children ?? [])].flatMap((c) => {
            const span = (c as HTMLTableCellElement).colSpan || 1;
            return Array<number>(span).fill((c as HTMLElement).offsetWidth / span);
          });
        // Measured without the page view's spacing, which puts the gap between pages inside
        // the row that starts a page: that gap is not part of the row, so it is not scaled.
        const pageSheets = [...document.querySelectorAll<HTMLStyleElement>('style[data-kw-pages]')].filter((el) => !el.disabled);
        pageSheets.forEach((el) => { el.disabled = true; });
        const heights = rows.map((r) => editor.getElementByKey(r.getKey())?.offsetHeight ?? r.getHeight() ?? MIN_ROW_HEIGHT);
        pageSheets.forEach((el) => { el.disabled = false; });
        const pad = root ? getComputedStyle(root) : null;
        const textWidth = root && pad ? root.clientWidth - parseFloat(pad.paddingLeft || '0') - parseFloat(pad.paddingRight || '0') : 0;
        const next = scaleTable(widths, heights, sx, sy, textWidth > 0 ? textWidth : Infinity);
        if (Math.abs(sx - 1) >= 0.01 && next.widths.length === table.getColumnCount()) table.setColWidths(next.widths);
        if (Math.abs(sy - 1) >= 0.01) rows.forEach((r, i) => r.setHeight(next.heights[i]));
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };

  const handle: React.CSSProperties = { position: 'fixed', zIndex: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, border: '1px solid var(--text-secondary, #666)', background: 'var(--bg-surface, #fff)', color: 'var(--text-primary)' };
  return createPortal(
    <>
      {box.showMove && <button type="button" data-table-handle="move" aria-label="Select the table (drag to move it)" title="Click to select the table; drag to move it"
        onPointerDown={startMove}
        onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectTable(); } }}
        style={{ ...handle, left: box.left - 18, top: box.top - 18, width: 14, height: 14, cursor: 'move', borderRadius: 2 }}>
        <Move size={10} aria-hidden />
      </button>}
      {box.showResize && <div data-table-handle="resize" aria-hidden title="Drag to resize the table (Shift keeps its shape)"
        onPointerDown={startResize}
        style={{ ...handle, left: box.right - 3, top: box.bottom - 3, width: 7, height: 7, cursor: 'nwse-resize' }} />}
    </>,
    document.body,
  );
}
