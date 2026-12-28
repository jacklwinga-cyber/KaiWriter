/**
 * The Table Design and Table Layout tabs (shown while the cursor is in a table): design (styles,
 * style options, shading, borders) and layout (rows and columns, merge,
 * size, alignment, sort, header repeat).
 */
import { useCallback, useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isTableRowNode, getDOMCellFromTarget, getTableElement, getTableObserverFromTableElement } from '@lexical/table';
import {
  ArrowDownAZ, ArrowUpZA, MousePointer2, Settings2, Eraser, Minus, Square, ArrowRightLeft, ArrowDownWideNarrow, ArrowUpWideNarrow, ArrowUpToLine, ArrowDownToLine, ArrowLeftToLine, ArrowRightToLine, Maximize2,
  Columns3, Combine, Rows3, SplitSquareHorizontal, Trash2, PaintBucket, Grid3x3,
  SplitSquareVertical, Pilcrow, PenLine, Brush, Check, PencilRuler, Table2,
} from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import '../table/tableRibbon.css';
import { Dropdown } from './RibbonDropdown';
import {
  $applyBorders,
  $bordersState,
  $cycleTextDirection,
  $cellTextAlign,
  $selectTablePart,
  $setCellTextAlign,
  $setCellSize,
  $setDesign,
  $setShading,
  $setVerticalAlign,
  $tableContext,
  type BorderPreset,
} from '../table/tableActions';
import {
  $getCellTextDir,
  $getRowCantSplit,
  $getTableDesign,
  cellLook,
  DEFAULT_DESIGN,
  TABLE_STYLE_IDS,
  TABLE_STYLES,
  borderCss,
  type BorderStyle,
  type TableDesign,
  type TableStyleId,
} from '../table/tableDesign';
import { $measureColumnWidths } from '../table/tableDom';
import { useTableCommand } from '../table/useTableCommand';
import { BORDER_STYLES_GALLERY, DEFAULT_PEN, LINE_STYLES, WEIGHTS, lineSample, penLabel, useBorderPainter, useTableEraser } from '../table/tableDesignParts';
import { ColourPalette } from '../table/ColourPalette';
import { BordersShadingDialog } from '../table/BordersShadingDialog';
import { INSERT_HORIZONTAL_RULE_COMMAND } from '@lexical/react/LexicalHorizontalRuleNode';
import { CellMarginsPanel, FormulaPanel, TablePropertiesPanel } from '../table/TableLayoutPanels';
import { showEditorNotice } from '../editorNotice';
import { DrawTableOverlay } from '../table/DrawTableOverlay';
import { usePageGuides } from '../../../lib/usePageGuides';

const PX_PER_CM = 96 / 2.54;

interface Snapshot {
  design: TableDesign;
  valign: string;
  halign: string;
  textDir: string;
  cantSplit: boolean;
  widthCm: string;
  heightCm: string;
  /** Where the table sits across the page: '' (left), 'center' or 'right'. */
  tableAlign: string;
}

function StylePreview({ id, design }: { id: TableStyleId; design: TableDesign }) {
  const rows = 4;
  const cols = 3;
  const d = { ...design, style: id };
  return (
    <table style={{ borderCollapse: 'collapse', width: 54, height: 34, tableLayout: 'fixed' }} aria-hidden>
      <tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r}>
            {Array.from({ length: cols }, (_, c) => {
              const look = cellLook(d, { row: r, col: c, rowSpan: 1, colSpan: 1, rows, cols }, {});
              return (
                <td
                  key={c}
                  style={{
                    padding: 0, height: 7, background: look.fill ?? '#ffffff',
                    borderTop: borderCss(look.borders.top), borderBottom: borderCss(look.borders.bottom),
                    borderLeft: borderCss(look.borders.left), borderRight: borderCss(look.borders.right),
                  }}
                />
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Word's two table tabs: Table Design (options, styles, shading, borders) and Table Layout (rows, columns, merge, size, alignment, data). */
export function TableRibbon({ trackChanges = false, part = 'design' }: { trackChanges?: boolean; part?: 'design' | 'layout' }) {
  const [editor] = useLexicalComposerContext();
  const runCommand = useTableCommand(trackChanges);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [border, setBorder] = useState<{ width: number; color: string; style: BorderStyle }>(DEFAULT_PEN);
  const [painting, setPainting] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [ticks, setTicks] = useState<Partial<Record<BorderPreset, boolean>>>({});
  const { guides, update: updateGuides } = usePageGuides();
  const stopPainting = useCallback(() => setPainting(false), []);
  // Choosing a line style, weight or colour picks up the pen, as in Word: say so, and how to use it.
  const pickPen = (next: { width: number; color: string; style: BorderStyle }) => {
    setBorder(next);
    setPainting(true);
    showEditorNotice(`Border Painter is on (${penLabel(next)}): click or drag along cell lines to draw them. Borders ▸ All Borders draws every line of the selected cells. Press Esc to stop.`);
  };
  useBorderPainter(editor, painting && part === 'design', border, stopPainting);
  const [erasing, setErasing] = useState(false);
  const [bordersDialog, setBordersDialog] = useState(false);
  const stopErasing = useCallback(() => setErasing(false), []);
  const eraseRefused = useCallback(() => showEditorNotice('The Eraser merges two cells that line up exactly; these two don\'t.'), []);
  useTableEraser(editor, erasing && part === 'layout', stopErasing, eraseRefused);

  // Follow the cursor's table.
  useEffect(() => {
    const read = () => editor.read(() => {
      const ctx = $tableContext();
      if (!ctx) {
        setSnap(null);
        return;
      }
      setTicks($bordersState());
      const widths = $measureColumnWidths(editor, ctx.table);
      const row = ctx.anchor.getParent();
      const cellEl = editor.getElementByKey(ctx.anchor.getKey());
      setSnap({
        design: $getTableDesign(ctx.table) ?? { ...DEFAULT_DESIGN, headerRow: ctx.table.getFirstDescendant() ? ctx.anchor.hasHeader() : false, bandedRows: false },
        valign: ctx.anchor.getVerticalAlign() ?? 'top',
        halign: $cellTextAlign(ctx.anchor),
        textDir: $getCellTextDir(ctx.anchor) ?? '',
        cantSplit: $isTableRowNode(row) ? $getRowCantSplit(row) : false,
        widthCm: ((widths[0] && cellEl ? cellEl.offsetWidth : 0) / PX_PER_CM).toFixed(2),
        heightCm: (((row && editor.getElementByKey(row.getKey())?.offsetHeight) || 0) / PX_PER_CM).toFixed(2),
        tableAlign: ctx.table.getFormatType() === 'center' || ctx.table.getFormatType() === 'right' ? ctx.table.getFormatType() : '',
      });
    });
    read();
    // Braces matter: Lexical treats a listener's return value as a cleanup function.
    return editor.registerUpdateListener(() => { read(); });
  }, [editor]);

  if (!snap) {
    return (
      <div className={styles.ribbonToolbar}>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)', alignSelf: 'center', padding: '0 12px' }}>
          Put the cursor in a table to see table tools.
        </span>
      </div>
    );
  }

  const design = snap.design;
  const update = (fn: () => void) => editor.update(fn);
  // Select through the table's own observer, as a mouse drag does, so the cells are shaded.
  const selectPart = (part: 'cell' | 'row' | 'column' | 'table') => {
    editor.focus();
    update(() => {
      const picked = $selectTablePart(part);
      if (!picked) return;
      const tableEl = getTableElement(picked.table, editor.getElementByKey(picked.table.getKey()));
      const observer = tableEl ? getTableObserverFromTableElement(tableEl) : null;
      const a = getDOMCellFromTarget(editor.getElementByKey(picked.anchor.getKey()));
      const f = getDOMCellFromTarget(editor.getElementByKey(picked.focus.getKey()));
      if (!observer || !a || !f) return;
      observer.$setAnchorCellForSelection(a);
      observer.$setFocusCellForSelection(f, true);
    });
    // A table selection has no DOM caret, so editor.focus() can leave the keyboard on
    // the ribbon tab; put it back in the page so Delete, Backspace and typing reach it.
    editor.getRootElement()?.focus({ preventScroll: true });
  };
  const setOption = (key: keyof TableDesign, value: boolean) => update(() => $setDesign({ [key]: value }));
  const applyBorder = (preset: BorderPreset) => update(() => $applyBorders(preset, border));
  const small: React.CSSProperties = { fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' };

  const lineItem: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 24, padding: '4px 8px', margin: '2px 0', border: '1px solid var(--border-color)', borderRadius: 3, background: 'var(--bg-paper, #fff)', color: '#172c42', cursor: 'pointer', fontSize: 12 };
  const styleButton = (id: TableStyleId) => (
    <button
      key={id}
      type="button"
      title={TABLE_STYLES[id].label}
      aria-label={`Table style: ${TABLE_STYLES[id].label}`}
      aria-pressed={design.style === id}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => update(() => $setDesign({ style: id }))}
      className="kw-td-style"
    >
      <StylePreview id={id} design={design} />
    </button>
  );

  return (
    <div className={styles.ribbonToolbar} style={{ alignItems: 'stretch', gap: 6, overflowX: 'auto' }}>
      {part === 'design' && (
        <>
      {/* Table Style Options, as in Word: three rows of two */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Table style options" style={{ display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 14, rowGap: 4, alignContent: 'center' }}>
        {([
          ['headerRow', 'Header Row'], ['firstColumn', 'First Column'],
          ['totalRow', 'Total Row'], ['lastColumn', 'Last Column'],
          ['bandedRows', 'Banded Rows'], ['bandedColumns', 'Banded Columns'],
        ] as const).map(([key, label]) => (
          <label key={key} style={small}>
            <input type="checkbox" checked={design[key]} onChange={(e) => setOption(key, e.target.checked)} /> {label}
          </label>
        ))}
      </div>

      {/* Table Styles gallery, with the rest under its arrow */}
      <div className={`${styles.compactRibbonGroup} kw-td-styles`} role="group" aria-label="Table styles" style={{ display: 'flex', alignItems: 'stretch', gap: 0 }}>
        <div className="kw-td-gallery">
          {TABLE_STYLE_IDS.map((id) => styleButton(id))}
        </div>
        <Dropdown small label="" icon={<span aria-hidden style={{ fontSize: 10 }}>▾</span>} title="All table styles">
          {(close) => (
            <div style={{ width: 420, padding: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', padding: '2px 4px 6px' }}>Table Styles</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
                {TABLE_STYLE_IDS.map((id) => (
                  <div key={id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, fontSize: 10, textAlign: 'center' }} onClick={close}>
                    {styleButton(id)}<span>{TABLE_STYLES[id].label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Dropdown>
      </div>

      {/* Shading */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Shading" style={{ alignItems: 'center' }}>
        <Dropdown label="Shading" icon={<PaintBucket size={24} />} title="Fill the selected cells with a colour">
          {(close) => <ColourPalette label="Shading" noColour="No Colour" onPick={(c) => { update(() => $setShading(c)); close(); }} />}
        </Dropdown>
      </div>

      {/* Borders: Border Styles · line style and weight · Pen Colour · Borders · Border Painter */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Borders" style={{ alignItems: 'center', gap: 6, borderRight: 'none' }}>
        <Dropdown label="Border Styles" caption={<>Border<br />Styles</>} icon={<span className="kw-td-pen" aria-hidden style={{ borderTop: borderCss(border) }} />} title="Ready-made borders; choosing one turns on the Border Painter">
          {(close) => (
            <div role="menu" aria-label="Border Styles" style={{ padding: 6, width: 260 }}>
              {BORDER_STYLES_GALLERY.map((pen) => (
                <button key={`${pen.style}-${pen.width}-${pen.color}`} type="button" role="menuitem" title={penLabel(pen)} aria-label={`Border style: ${penLabel(pen)}`}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => { pickPen(pen); close(); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '6px 8px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12 }}>
                  <span aria-hidden style={{ width: 70, borderTop: borderCss(pen) }} />{penLabel(pen)}
                </button>
              ))}
            </div>
          )}
        </Dropdown>
        <div className={styles.ribbonColumn} style={{ gap: 4 }}>
          <Dropdown small label="" icon={<span aria-label={`Line style: ${LINE_STYLES.find(([v]) => v === border.style)?.[1]}`} style={lineSample(border, 110)} />} title="Line style">
            {(close) => (
              <div role="menu" aria-label="Line style" style={{ width: 150, padding: 4 }}>
                <button type="button" role="menuitem" style={lineItem} onMouseDown={(e) => e.preventDefault()} onClick={() => { update(() => $applyBorders('none', border)); close(); }}>No Border</button>
                {LINE_STYLES.map(([v, l]) => (
                  <button key={v} type="button" role="menuitemradio" aria-checked={border.style === v} aria-label={l} title={l} style={{ ...lineItem, outline: border.style === v ? '2px solid var(--accent-primary)' : undefined }}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => { pickPen({ ...border, style: v }); close(); }}>
                    <span style={lineSample({ ...border, style: v, width: Math.max(1, border.width) }, 110)} />
                  </button>
                ))}
              </div>
            )}
          </Dropdown>
          <Dropdown small label="" icon={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, width: 110 }}><span style={{ minWidth: 34 }}>{WEIGHTS.find(([w]) => w === border.width)?.[1] ?? `${border.width}px`}</span><span style={lineSample(border, 64)} /></span>} title="Line weight">
            {(close) => (
              <div role="menu" aria-label="Line weight" style={{ width: 150, padding: 4 }}>
                {WEIGHTS.map(([w, l]) => (
                  <button key={w} type="button" role="menuitemradio" aria-checked={border.width === w} aria-label={l} style={{ ...lineItem, outline: border.width === w ? '2px solid var(--accent-primary)' : undefined }}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => { pickPen({ ...border, width: w }); close(); }}>
                    <span style={{ minWidth: 40, textAlign: 'right' }}>{l}</span><span style={lineSample({ ...border, width: w, style: 'solid' }, 70)} />
                  </button>
                ))}
              </div>
            )}
          </Dropdown>
        </div>
        <Dropdown label="Pen Colour" icon={<span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }}><PenLine size={20} aria-hidden /><span style={{ width: 22, height: 4, background: border.color, marginTop: 1 }} /></span>} title="Pen colour for borders">
          {(close) => <ColourPalette label="Pen colour" value={border.color} onPick={(c) => { pickPen({ ...border, color: c ?? '#000000' }); close(); }} />}
        </Dropdown>
        <Dropdown label="Borders" icon={<Grid3x3 size={24} />} title="Apply the line style, weight and pen colour to the selected cells">
          {(close) => {
            const row = (v: BorderPreset | null, l: string, run: () => void, on?: boolean, icon?: React.ReactNode) => (
              <button key={l} type="button" role={v ? 'menuitemcheckbox' : 'menuitem'} aria-checked={v ? Boolean(on) : undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => { run(); close(); }}
                style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', textAlign: 'left', padding: '4px 8px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 }}>
                <span style={{ width: 16, display: 'inline-flex' }}>{icon ?? (on ? <Check size={14} aria-hidden /> : null)}</span>{l}
              </button>
            );
            const preset = (v: BorderPreset, l: string) => row(v, l, () => applyBorder(v), ticks[v]);
            const sep = (k: string) => <div key={k} style={{ height: 1, background: 'var(--border-color)', margin: '4px 6px' }} />;
            return (
              <div role="menu" aria-label="Borders" style={{ width: 230, padding: 4 }}>
                {preset('bottom', 'Bottom Border')}{preset('top', 'Top Border')}{preset('left', 'Left Border')}{preset('right', 'Right Border')}
                {sep('a')}
                {preset('none', 'No Border')}{preset('all', 'All Borders')}{preset('outside', 'Outside Borders')}{preset('inside', 'Inside Borders')}
                {sep('b')}
                {preset('insideH', 'Inside Horizontal Border')}{preset('insideV', 'Inside Vertical Border')}
                {sep('c')}
                {preset('diagDown', 'Diagonal Down Border')}{preset('diagUp', 'Diagonal Up Border')}
                {sep('d')}
                {row(null, 'Horizontal Line', () => editor.dispatchCommand(INSERT_HORIZONTAL_RULE_COMMAND, undefined), false, <Minus size={14} aria-hidden />)}
                {row(null, 'Draw Table', () => setDrawing(true), false, <PencilRuler size={14} aria-hidden />)}
                {row(null, guides.tableGridlines !== false ? 'Hide Gridlines' : 'View Gridlines', () => updateGuides('tableGridlines', guides.tableGridlines === false), false, <Table2 size={14} aria-hidden />)}
                {row(null, 'Borders and Shading…', () => setBordersDialog(true), false, <PaintBucket size={14} aria-hidden />)}
              </div>
            );
          }}
        </Dropdown>
        <button type="button" className={styles.largeToolBtn} aria-pressed={painting} onMouseDown={(e) => e.preventDefault()} onClick={() => setPainting((p) => !p)}
          title={painting ? 'Border Painter is on: click a cell edge to draw on it. Press Esc or click here to stop.' : 'Draw borders by clicking cell edges with the pen'}
          style={{ border: 'none', background: painting ? 'var(--bg-hover)' : 'transparent', color: 'inherit', boxShadow: painting ? 'inset 0 0 0 1px var(--accent-primary)' : undefined, borderRadius: 6 }}>
          <Brush size={24} aria-hidden /><span>Border<br />Painter</span>
        </button>
      </div>

        {drawing && <DrawTableOverlay onDone={() => setDrawing(false)} />}
        {bordersDialog && <BordersShadingDialog initialPen={border} onClose={() => setBordersDialog(false)} />}
        </>
      )}
      {part === 'layout' && (
        <>
      {/* Table: Select, gridlines, properties-like position */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Table" style={{ display: 'flex', flexDirection: 'column', gap: 1, justifyContent: 'center' }}>
        <Dropdown small label="Select" icon={<MousePointer2 size={14} />} title="Select the cell, row, column or table">
          {(close) => (
            <>
              {([['cell', 'Select Cell'], ['column', 'Select Column'], ['row', 'Select Row'], ['table', 'Select Table']] as const).map(([part2, label]) => (
                <button key={part2} type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); selectPart(part2); }}>{label}</button>
              ))}
            </>
          )}
        </Dropdown>
        <button type="button" className="kw-tl-small" aria-pressed={guides.tableGridlines !== false} onMouseDown={(e) => e.preventDefault()} onClick={() => updateGuides('tableGridlines', guides.tableGridlines === false)}>
          <Table2 size={14} aria-hidden /> View Gridlines
        </button>
        <Dropdown small label="Properties" icon={<Settings2 size={14} />} title="Table, row, column and cell settings">
          {(close) => <TablePropertiesPanel close={close} />}
        </Dropdown>
      </div>

      {/* Draw */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Draw" style={{ display: 'flex', flexDirection: 'column', gap: 1, justifyContent: 'center' }}>
        <button type="button" className="kw-tl-small" aria-pressed={drawing} onMouseDown={(e) => e.preventDefault()} onClick={() => setDrawing((d) => !d)}>
          <PencilRuler size={14} aria-hidden /> Draw Table
        </button>
        <button type="button" className="kw-tl-small" aria-pressed={erasing} title="Click the line between two cells to merge them (Esc to stop)" onMouseDown={(e) => e.preventDefault()} onClick={() => setErasing((on) => !on)}>
          <Eraser size={14} aria-hidden /> Eraser
        </button>
      </div>

      {/* Rows & Columns */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Rows and columns" style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
        <Dropdown target="editor.table.delete" label="Delete" caption="Delete" icon={<Trash2 size={22} />} title="Delete cells, rows, columns or the table">
          {(close) => (
            <>
              <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); runCommand('deleteColumn'); }}><Columns3 size={14} /> Delete Columns</button>
              <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); runCommand('deleteRow'); }}><Rows3 size={14} /> Delete Rows</button>
              <button type="button" data-kw-target="editor.table.deleteTable" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); runCommand('deleteTable'); }}><Trash2 size={14} /> Delete Table</button>
              <button type="button" className="kw-tl-small" title="Empty the selected cells; the table, its sizes, colours and lines stay" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); runCommand('clearCells'); }}><Eraser size={14} /> Clear Cell Text</button>
            </>
          )}
        </Dropdown>
        <button type="button" className="kw-tl-big" aria-label="Insert row above" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('insertRowAbove')}><ArrowUpToLine size={22} aria-hidden />Insert<br />Above</button>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <button type="button" className="kw-tl-small" data-kw-target="editor.table.insertRowBelow" aria-label="Insert row below" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('insertRowBelow')}><ArrowDownToLine size={14} aria-hidden /> Insert Below</button>
          <button type="button" className="kw-tl-small" aria-label="Insert column left" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('insertColumnLeft')}><ArrowLeftToLine size={14} aria-hidden /> Insert Left</button>
          <button type="button" className="kw-tl-small" aria-label="Insert column right" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('insertColumnRight')}><ArrowRightToLine size={14} aria-hidden /> Insert Right</button>
        </div>
      </div>

      {/* Merge */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Merge" style={{ display: 'flex', flexDirection: 'column', gap: 1, justifyContent: 'center' }}>
        <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('merge')}><Combine size={14} aria-hidden /> Merge Cells</button>
        <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('split')}><SplitSquareHorizontal size={14} aria-hidden /> Split Cells</button>
        <button type="button" className="kw-tl-small" title="Split the table above this row (Ctrl+Shift+Enter)" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('splitTable')}><SplitSquareVertical size={14} aria-hidden /> Split Table</button>
      </div>

      {/* Cell Size */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Cell size" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <Dropdown label="AutoFit" caption="AutoFit" icon={<Maximize2 size={22} />} title="Size the columns to their contents or to the page">
          {(close) => (
            <>
              <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); runCommand('autofitContents'); }}>AutoFit Contents</button>
              <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); runCommand('autofitWindow'); }}>AutoFit Window</button>
            </>
          )}
        </Dropdown>
        <SizeFields
          key={`${snap.widthCm}-${snap.heightCm}`}
          widthCm={snap.widthCm}
          heightCm={snap.heightCm}
          onApply={(w, h) => update(() => {
            const ctx = $tableContext();
            if (!ctx) return;
            $setCellSize($measureColumnWidths(editor, ctx.table), w ? w * PX_PER_CM : null, h ? h * PX_PER_CM : null);
          })}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('distributeRows')}><Rows3 size={14} aria-hidden /> Distribute Rows</button>
          <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('distributeColumns')}><Columns3 size={14} aria-hidden /> Distribute Columns</button>
        </div>
      </div>

      {/* Alignment: Word's 3×3 grid (vertical × horizontal) */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Alignment" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <div className="kw-tl-align">
          {(['top', 'middle', 'bottom'] as const).flatMap((v) => (['left', 'center', 'right'] as const).map((h) => {
            const on = snap.valign === v && snap.halign === h;
            const label = `Align ${v} ${h === 'center' ? 'centre' : h}`;
            return (
              <button key={`${v}-${h}`} type="button" title={label} aria-label={label} aria-pressed={on}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => update(() => { $setVerticalAlign(v); $setCellTextAlign(h); })}>
                <AlignGlyph v={v} h={h} />
              </button>
            );
          }))}
        </div>
        <button type="button" className="kw-tl-big" title="Change the direction of the text in the selected cells" onMouseDown={(e) => e.preventDefault()} onClick={() => update(() => $cycleTextDirection())}>
          <span aria-hidden style={{ display: 'inline-flex', height: 22, alignItems: 'center', color: 'var(--accent-primary)' }}>
            {snap.textDir === 'tbrl' ? <ArrowDownWideNarrow size={22} /> : snap.textDir === 'btlr' ? <ArrowUpWideNarrow size={22} /> : <ArrowRightLeft size={22} />}
          </span>Text<br />Direction
        </button>
        <Dropdown label="Cell Margins" caption={<>Cell<br />Margins</>} icon={<Square size={22} />} title="Space between the cell edges and the text">
          {(close) => <CellMarginsPanel close={close} />}
        </Dropdown>
      </div>

      {/* Data */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Data" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <Dropdown label="Sort" caption="Sort" icon={<ArrowDownAZ size={22} />} title="Sort the rows by the column with the cursor">
          {(close) => (
            <>
              <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); runCommand('sortAsc'); }}><ArrowDownAZ size={14} /> Sort A to Z</button>
              <button type="button" className="kw-tl-small" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); runCommand('sortDesc'); }}><ArrowUpZA size={14} /> Sort Z to A</button>
            </>
          )}
        </Dropdown>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <button type="button" className="kw-tl-small" aria-pressed={design.repeatHeader} disabled={!design.headerRow}
            title={design.headerRow ? 'Repeat the header row at the top of each page' : 'Turn on Header Row on the Table Design tab first'}
            onMouseDown={(e) => e.preventDefault()} onClick={() => setOption('repeatHeader', !design.repeatHeader)}>
            <Rows3 size={14} aria-hidden /> Repeat Header Rows
          </button>
          <button type="button" className="kw-tl-small" title="Convert the table to text, cells separated by tabs" onMouseDown={(e) => e.preventDefault()} onClick={() => runCommand('toText')}>
            <Pilcrow size={14} aria-hidden /> Convert to Text
          </button>
          <Dropdown small label="Formula" icon={<span aria-hidden style={{ fontSize: 13, fontStyle: 'italic', fontFamily: 'serif', color: 'var(--accent-primary)', width: 14 }}>fx</span>} title="Work out a sum, average and more from the numbers in the table">
            {(close) => <FormulaPanel close={close} />}
          </Dropdown>
        </div>
      </div>
      {drawing && <DrawTableOverlay onDone={() => setDrawing(false)} />}
        </>
      )}
    </div>
  );
}

function SizeFields({ widthCm, heightCm, onApply }: { widthCm: string; heightCm: string; onApply: (w: number | null, h: number | null) => void }) {
  const [w, setW] = useState(widthCm);
  const [h, setH] = useState(heightCm);
  const commit = () => {
    const wn = Number(w);
    const hn = Number(h);
    onApply(wn > 0 && w !== widthCm ? wn : null, hn > 0 && h !== heightCm ? hn : null);
  };
  const field: React.CSSProperties = { width: 46, fontSize: 11, padding: '1px 3px' };
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11 }}>
      <label>W <input aria-label="Column width in centimetres" type="number" step="0.1" min="0.6" value={w} onChange={(e) => setW(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} style={field} /> cm</label>
      <label>H <input aria-label="Row height in centimetres" type="number" step="0.1" min="0.5" value={h} onChange={(e) => setH(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} style={field} /> cm</label>
    </div>
  );
}

/** The little picture on each button of the cell alignment grid. */
function AlignGlyph({ v, h }: { v: 'top' | 'middle' | 'bottom'; h: 'left' | 'center' | 'right' }) {
  const y = v === 'top' ? 2 : v === 'middle' ? 6 : 10;
  const line = (yy: number, w: number) => {
    const x = h === 'left' ? 2 : h === 'center' ? 8 - w / 2 : 14 - w;
    return <rect x={x} y={yy} width={w} height={1.6} rx={0.6} fill="currentColor" />;
  };
  return (
    <svg width={16} height={14} viewBox="0 0 16 14" aria-hidden>
      {line(y, 12)}{line(y + 2.5, 8)}
    </svg>
  );
}
