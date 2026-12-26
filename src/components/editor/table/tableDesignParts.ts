/** Pieces of Word's Table Design tab: colour palettes, line styles and weights, and the Border Painter. */
import { useCallback, useEffect, useRef } from 'react';
import { $getNearestNodeFromDOMNode, type LexicalEditor } from 'lexical';
import { $findMatchingParent } from '@lexical/utils';
import { $isTableCellNode, type TableCellNode } from '@lexical/table';
import { borderCss, type BorderSide, type BorderStyle } from './tableDesign';
import { $eraseCellEdge, $paintCellEdge } from './tableActions';

const THEME = ['#ffffff', '#000000', '#e7e6e6', '#44546a', '#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];
export const STANDARD_COLOURS = ['#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0'];
const mix = (hex: string, to: number, amount: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * amount));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
/** Word's theme colours: each colour, then lighter and darker shades of it (columns). */
export const THEME_COLOURS: string[][] = THEME.map((c, i) => {
  const dark = i === 1 || i === 3;
  const shades = i === 0 ? [mix(c, 0, 0.05), mix(c, 0, 0.15), mix(c, 0, 0.25), mix(c, 0, 0.35), mix(c, 0, 0.5)]
    : i === 1 ? [mix(c, 255, 0.5), mix(c, 255, 0.35), mix(c, 255, 0.25), mix(c, 255, 0.15), mix(c, 255, 0.05)]
      : [mix(c, 255, 0.8), mix(c, 255, 0.6), mix(c, 255, 0.4), mix(c, 0, dark ? 0.15 : 0.25), mix(c, 0, 0.5)];
  return [c, ...shades];
});


/** Theme colours, standard colours, No Colour and More Colours, as in Word's Shading and Pen Color menus. */
/** Word's line weights, in points; stored as CSS pixels. */
export const WEIGHTS: Array<[number, string]> = ([[0.25, '¼ pt'], [0.5, '½ pt'], [0.75, '¾ pt'], [1, '1 pt'], [1.5, '1 ½ pt'], [2.25, '2 ¼ pt'], [3, '3 pt'], [4.5, '4 ½ pt'], [6, '6 pt']] as Array<[number, string]>)
  .map(([pt, l]) => [Math.round(pt * 4 / 3 * 100) / 100, l]);
export const weightLabel = (px: number) => WEIGHTS.reduce((best, w) => (Math.abs(w[0] - px) < Math.abs(best[0] - px) ? w : best))[1];
export const LINE_STYLES: Array<[BorderStyle, string]> = [['solid', 'Single line'], ['dotted', 'Dotted'], ['dashed', 'Dashed'], ['double', 'Double']];
export const DEFAULT_PEN: BorderSide = { width: WEIGHTS[1][0], color: '#000000', style: 'solid' };

/** Ready-made borders for the Border Styles gallery. */
export const BORDER_STYLES_GALLERY: BorderSide[] = [
  ...[WEIGHTS[1][0], WEIGHTS[3][0], WEIGHTS[5][0]].map((width) => ({ width, color: '#000000', style: 'solid' as const })),
  { width: WEIGHTS[1][0], color: '#000000', style: 'double' }, { width: WEIGHTS[1][0], color: '#000000', style: 'dotted' }, { width: WEIGHTS[1][0], color: '#000000', style: 'dashed' },
  ...['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'].flatMap((color) => [{ width: WEIGHTS[1][0], color, style: 'solid' as const }, { width: WEIGHTS[5][0], color, style: 'solid' as const }]),
];
export const penLabel = (pen: BorderSide) => `${LINE_STYLES.find(([s]) => s === pen.style)?.[1] ?? 'Line'}, ${weightLabel(pen.width)}, ${pen.color}`;
export const lineSample = (pen: BorderSide, width = 90): React.CSSProperties => ({ display: 'inline-block', width, borderTop: borderCss({ ...pen, width: Math.max(pen.width, pen.style === 'double' ? 3 : 1) }), verticalAlign: 'middle' });

/**
 * While on, clicking near a cell's edge draws the pen there (as Word's Border
 * Painter); Esc stops it.
 */
/**
 * A click on a cell edge while a table tool is on (the Border Painter or the
 * Eraser): finds the nearest edge of the clicked cell and hands it on.
 * Esc turns the tool off.
 */
function useCellEdgeTool(editor: LexicalEditor, on: boolean, mode: string, act: (cell: TableCellNode, side: 'top' | 'right' | 'bottom' | 'left') => void, stop: () => void, reach = 0): void {
  // Kept across re-renders: drawing a line updates the table, which can set this effect up again mid-drag.
  const paintedRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const root = editor.getRootElement();
    if (!on || !root) return;
    const previous = root.style.cursor;
    root.style.cursor = 'crosshair';
    root.setAttribute('data-kw-border-painter', mode);
    // Which edge of the cell under the pointer is nearest, and how far away it is.
    const edgeAt = (e: MouseEvent) => {
      const cellEl = (e.target as Element | null)?.closest?.('td,th') as HTMLElement | null;
      if (!cellEl || !root.contains(cellEl)) return null;
      const r = cellEl.getBoundingClientRect();
      const d = { top: e.clientY - r.top, bottom: r.bottom - e.clientY, left: e.clientX - r.left, right: r.right - e.clientX };
      const side = (Object.keys(d) as Array<keyof typeof d>).reduce((a, b) => (d[b] < d[a] ? b : a));
      return { cellEl, side, distance: d[side] };
    };
    const apply = (cellEl: HTMLElement, side: 'top' | 'right' | 'bottom' | 'left') => {
      editor.update(() => {
        const node = $getNearestNodeFromDOMNode(cellEl);
        const cell = node && ($isTableCellNode(node) ? node : $findMatchingParent(node, $isTableCellNode));
        if (cell && $isTableCellNode(cell)) act(cell, side);
      });
    };
    // The painter also draws while dragging along the lines, as in Word; each edge once per drag.
    const edgeKey = (cellEl: HTMLElement, side: string) => {
      const row = cellEl.parentElement as HTMLTableRowElement | null;
      return `${row?.rowIndex ?? -1}:${(cellEl as HTMLTableCellElement).cellIndex}:${side}`;
    };
    const down = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const hit = edgeAt(e);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      apply(hit.cellEl, hit.side);
      if (mode === 'painter') paintedRef.current = new Set([edgeKey(hit.cellEl, hit.side)]);
    };
    const move = (e: MouseEvent) => {
      const painted = paintedRef.current;
      if (!painted) return;
      if (!(e.buttons & 1)) { paintedRef.current = null; return; }
      // Keep the drag for drawing: the table would otherwise start selecting the cells it crosses.
      e.stopPropagation();
      const hit = edgeAt(e);
      // Only lines the pointer passes close to, so crossing a cell doesn't paint its other sides
      // (allowing for the thick line just drawn, which makes the row a little taller).
      if (!hit || hit.distance > 6 + reach) return;
      const k = edgeKey(hit.cellEl, hit.side);
      if (painted.has(k)) return;
      painted.add(k);
      e.preventDefault();
      apply(hit.cellEl, hit.side);
    };
    const up = () => { paintedRef.current = null; };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') stop(); };
    root.addEventListener('pointerdown', down, true);
    root.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up);
    document.addEventListener('keydown', key);
    return () => {
      root.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up);
      root.style.cursor = previous;
      root.removeAttribute('data-kw-border-painter');
      root.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key);
    };
  }, [editor, on, mode, act, stop, reach]);
}

/** Border Painter: paints the clicked cell edge with the pen. */
export function useBorderPainter(editor: LexicalEditor, on: boolean, pen: BorderSide, stop: () => void): void {
  const act = useCallback((cell: TableCellNode, side: 'top' | 'right' | 'bottom' | 'left') => { $paintCellEdge(cell, side, pen); }, [pen]);
  useCellEdgeTool(editor, on, 'painter', act, stop, pen.width);
}

/** Eraser, as in Word: clicking the line between two cells merges them. */
export function useTableEraser(editor: LexicalEditor, on: boolean, stop: () => void, refused: () => void): void {
  const act = useCallback((cell: TableCellNode, side: 'top' | 'right' | 'bottom' | 'left') => { if (!$eraseCellEdge(cell, side)) refused(); }, [refused]);
  useCellEdgeTool(editor, on, 'eraser', act, stop);
}
