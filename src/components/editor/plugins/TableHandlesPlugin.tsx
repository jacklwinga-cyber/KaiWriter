/**
 * Word's two table handles, shown while the pointer or the cursor is in a table:
 * - top-left (⊞): click to select the whole table; drag to move the table
 *   above or below another paragraph;
 * - bottom-right (□): drag to resize the whole table (Shift keeps its shape).
 * Column and row borders are dragged in TableCellResizerPlugin.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createTableSelectionFrom, $isTableCellNode, $isTableNode, $isTableRowNode, type TableNode } from '@lexical/table';
import { $findMatchingParent } from '@lexical/utils';
import { $getNearestNodeFromDOMNode, $getNodeByKey, $getRoot, $getSelection, $setSelection, type NodeKey } from 'lexical';
import { Move } from 'lucide-react';
import { MIN_ROW_HEIGHT, scaleTable } from '../../../lib/tableLayout';

interface Box { key: NodeKey; left: number; top: number; right: number; bottom: number }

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
        if (r.bottom < view.top || r.top - 18 < view.top || r.top > view.bottom) { setBox(null); return; }
        setBox((b) => (b && b.key === key && b.left === r.left && b.top === r.top && b.right === r.right && b.bottom === r.bottom
          ? b : { key, left: r.left, top: r.top, right: r.right, bottom: r.bottom }));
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

  /** Drag the move handle: a guide line shows where the table will go. */
  const startMove = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;
    let drop: { key: NodeKey; before: boolean } | null = null;
    const guide = document.createElement('div');
    Object.assign(guide.style, { position: 'fixed', height: '0', borderTop: '2px solid var(--brand-primary, #6d28d9)', zIndex: '1000', pointerEvents: 'none', display: 'none' });
    document.body.appendChild(guide);
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
      moved = true;
      dragging.current = true;
      document.body.style.cursor = 'move';
      const hit = document.elementFromPoint(ev.clientX, ev.clientY);
      const root = editor.getRootElement();
      drop = null;
      if (hit && root?.contains(hit)) {
        drop = editor.read(() => {
          let node = $getNearestNodeFromDOMNode(hit);
          while (node && node.getParent() && !node.getParent()!.is($getRoot())) node = node.getParent();
          if (!node || node.getKey() === key || !node.getParent()) return null;
          const el = editor.getElementByKey(node.getKey());
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { key: node.getKey(), before: ev.clientY < r.top + r.height / 2 };
        });
      }
      const el = drop ? editor.getElementByKey(drop.key) : null;
      if (el && drop) {
        const r = el.getBoundingClientRect();
        Object.assign(guide.style, { display: 'block', left: `${r.left}px`, width: `${r.width}px`, top: `${drop.before ? r.top - 2 : r.bottom + 1}px` });
      } else guide.style.display = 'none';
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      guide.remove();
      document.body.style.cursor = '';
      dragging.current = false;
      if (!moved) { selectTable(); return; }
      if (!drop) return;
      const target = drop;
      editor.update(() => {
        const table = $getNodeByKey(key);
        const anchor = $getNodeByKey(target.key);
        if (!$isTableNode(table) || !anchor) return;
        if (target.before) anchor.insertBefore(table);
        else anchor.insertAfter(table);
        // The cursor goes with the table, into its first cell.
        table.selectStart();
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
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
        const heights = rows.map((r) => editor.getElementByKey(r.getKey())?.offsetHeight ?? r.getHeight() ?? MIN_ROW_HEIGHT);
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
      <button type="button" data-table-handle="move" aria-label="Select the table (drag to move it)" title="Click to select the table; drag to move it"
        onPointerDown={startMove}
        onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectTable(); } }}
        style={{ ...handle, left: box.left - 18, top: box.top - 18, width: 14, height: 14, cursor: 'move', borderRadius: 2 }}>
        <Move size={10} aria-hidden />
      </button>
      <div data-table-handle="resize" aria-hidden title="Drag to resize the table (Shift keeps its shape)"
        onPointerDown={startResize}
        style={{ ...handle, left: box.right - 3, top: box.bottom - 3, width: 7, height: 7, cursor: 'nwse-resize' }} />
    </>,
    document.body,
  );
}
