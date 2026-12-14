/**
 * Table ▸ Draw Table: drag a rectangle on the page; a table of that size goes
 * there, about one row per 28 px and one column per 120 px.
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNearestNodeFromDOMNode, $getRoot, type LexicalNode } from 'lexical';
import { $insertNodeToNearestRoot } from '@lexical/utils';
import { $isTableRowNode } from '@lexical/table';
import { $createDesignedTable } from './tableActions';

function textWidth(root: HTMLElement | null): number {
  if (!root) return 600;
  const cs = getComputedStyle(root);
  return root.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
}

export function DrawTableOverlay({ onDone }: { onDone: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [rect, setRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const finish = (r: NonNullable<typeof rect>, overlay: HTMLElement) => {
    const w = Math.abs(r.x1 - r.x0);
    const h = Math.abs(r.y1 - r.y0);
    onDone();
    if (w < 20 || h < 12) return;
    overlay.style.pointerEvents = 'none';
    const hit = document.elementFromPoint(Math.min(r.x0, r.x1) + 2, Math.min(r.y0, r.y1) + 2);
    const root = editor.getRootElement();
    const cols = Math.max(1, Math.min(30, Math.round(w / 120)));
    const rows = Math.max(1, Math.min(60, Math.round(h / 28)));
    const maxW = textWidth(root);
    editor.update(() => {
      let anchor: LexicalNode | null = hit && root?.contains(hit) ? $getNearestNodeFromDOMNode(hit) : null;
      while (anchor && anchor.getParent() && !anchor.getParent()!.is($getRoot())) anchor = anchor.getParent();
      const table = $createDesignedTable(rows, cols, false);
      const width = Math.min(maxW, w);
      table.setColWidths(Array.from({ length: cols }, () => Math.round(width / cols)));
      table.getChildren().forEach((row) => { if ($isTableRowNode(row)) row.setHeight(Math.max(20, Math.round(h / rows))); });
      if (anchor && anchor.getParent()) anchor.insertAfter(table);
      else $insertNodeToNearestRoot(table);
      table.selectStart();
    });
  };
  return createPortal(
    <div role="application" aria-label="Draw a table: drag a rectangle on the page. Press Escape to stop." tabIndex={-1}
      ref={(el) => el?.focus()}
      onKeyDown={(e) => { if (e.key === 'Escape') onDone(); }}
      onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); setRect({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY }); }}
      onPointerMove={(e) => { if (rect) setRect({ ...rect, x1: e.clientX, y1: e.clientY }); }}
      onPointerUp={(e) => { if (rect) finish({ ...rect, x1: e.clientX, y1: e.clientY }, e.currentTarget); else onDone(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 950, cursor: 'crosshair', outline: 'none' }}>
      <div style={{ position: 'fixed', top: 8, left: '50%', transform: 'translateX(-50%)', background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 6, padding: '4px 10px', fontSize: 12, pointerEvents: 'none' }}>
        Drag to draw the table · Esc to cancel
      </div>
      {rect && (
        <div style={{ position: 'fixed', left: Math.min(rect.x0, rect.x1), top: Math.min(rect.y0, rect.y1), width: Math.abs(rect.x1 - rect.x0), height: Math.abs(rect.y1 - rect.y0), border: '1px solid #000', pointerEvents: 'none',
          backgroundImage: `repeating-linear-gradient(90deg, transparent 0 ${Math.max(1, Math.abs(rect.x1 - rect.x0) / Math.max(1, Math.round(Math.abs(rect.x1 - rect.x0) / 120))) - 1}px, rgba(0,0,0,0.4) 0 ${Math.max(1, Math.abs(rect.x1 - rect.x0) / Math.max(1, Math.round(Math.abs(rect.x1 - rect.x0) / 120)))}px)` }} />
      )}
    </div>,
    document.body,
  );
}
