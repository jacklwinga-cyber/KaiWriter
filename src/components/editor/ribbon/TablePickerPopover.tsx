/**
 * TablePickerPopover.tsx
 *
 * Interactive table-size picker.
 *  • 10×8 hover grid, expandable to 20×20 as pointer approaches edges
 *  • Live "N × M Table" label
 *  • Custom Size… panel with validated row/column inputs
 *  • Keyboard: arrows move selection, Enter inserts, Escape closes
 *  • Accessible aria-label includes current selection
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  TABLE_GRID_DEFAULT_COLS,
  TABLE_GRID_DEFAULT_ROWS,
  TABLE_PICKER_HARD_MAX,
  TABLE_PICKER_MIN,
  computeGridSize,
  tableSizeLabel,
  validateTableSize,
} from '../../../lib/tablePickerLogic';

interface TablePickerPopoverProps {
  onInsert: (rows: number, columns: number) => void;
  onClose: () => void;
}

export function TablePickerPopover({ onInsert, onClose }: TablePickerPopoverProps) {
  // Hover selection (0-indexed)
  const [hoverCol, setHoverCol]   = useState(-1);
  const [hoverRow, setHoverRow]   = useState(-1);
  // Visible grid dimensions
  const [gridCols, setGridCols]   = useState(TABLE_GRID_DEFAULT_COLS);
  const [gridRows, setGridRows]   = useState(TABLE_GRID_DEFAULT_ROWS);
  // Custom size panel
  const [showCustom, setShowCustom] = useState(false);
  const [customRows, setCustomRows] = useState('');
  const [customCols, setCustomCols] = useState('');
  const [customError, setCustomError] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const customRowsRef = useRef<HTMLInputElement>(null);

  // Focus first input when custom panel opens
  useEffect(() => {
    if (showCustom) customRowsRef.current?.focus();
  }, [showCustom]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  // Keyboard navigation on the grid
  const handleGridKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return; }
    const col = hoverCol < 0 ? 0 : hoverCol;
    const row = hoverRow < 0 ? 0 : hoverRow;
    if (e.key === 'ArrowRight') { e.preventDefault(); setHoverCol(Math.min(col + 1, gridCols - 1)); }
    if (e.key === 'ArrowLeft')  { e.preventDefault(); setHoverCol(Math.max(col - 1, 0)); }
    if (e.key === 'ArrowDown')  { e.preventDefault(); setHoverRow(Math.min(row + 1, gridRows - 1)); }
    if (e.key === 'ArrowUp')    { e.preventDefault(); setHoverRow(Math.max(row - 1, 0)); }
    if (e.key === 'Enter' && hoverCol >= 0 && hoverRow >= 0) {
      e.preventDefault();
      onInsert(hoverRow + 1, hoverCol + 1);
      onClose();
    }
  }, [hoverCol, hoverRow, gridCols, gridRows, onInsert, onClose]);

  const handleCellHover = (col: number, row: number) => {
    setHoverCol(col);
    setHoverRow(row);
    const next = computeGridSize(col, row, gridCols, gridRows);
    setGridCols(next.cols);
    setGridRows(next.rows);
  };

  const handleCellClick = (col: number, row: number) => {
    onInsert(row + 1, col + 1);
    onClose();
  };

  const handleCustomInsert = () => {
    const v = validateTableSize(customRows, customCols);
    if (!v.valid) {
      setCustomError(v.error ?? 'Invalid size.');
      return;
    }
    if (v.error) setCustomError(v.error); // soft warning but still insert
    onInsert(v.rows, v.columns);
    onClose();
  };

  const selectedLabel =
    hoverCol >= 0 && hoverRow >= 0
      ? tableSizeLabel(hoverRow + 1, hoverCol + 1)
      : 'Table';

  return (
    <div
      ref={containerRef}
      style={popoverStyle}
      role="dialog"
      aria-label={`Table picker — ${selectedLabel}`}
    >
      {!showCustom ? (
        <>
          {/* ── Grid ─────────────────────────────────────────── */}
          <div
            style={gridContainer}
            onKeyDown={handleGridKeyDown}
            tabIndex={0}
            aria-label="Table size grid"
            onMouseLeave={() => { setHoverCol(-1); setHoverRow(-1); }}
          >
            {Array.from({ length: gridRows }, (_, row) => (
              <div key={row} style={{ display: 'flex' }}>
                {Array.from({ length: gridCols }, (_, col) => {
                  const active = col <= hoverCol && row <= hoverRow;
                  return (
                    <div
                      key={col}
                      role="gridcell"
                      aria-selected={active}
                      style={{
                        width: 16, height: 16,
                        border: '1px solid',
                        borderColor: active
                          ? 'var(--brand-primary, #6c63ff)'
                          : 'var(--border-color, #444)',
                        background: active
                          ? 'rgba(108,99,255,0.25)'
                          : 'transparent',
                        cursor: 'pointer',
                        boxSizing: 'border-box',
                        margin: 1,
                        borderRadius: 2,
                        transition: 'background 0.05s',
                      }}
                      onMouseEnter={() => handleCellHover(col, row)}
                      onClick={() => handleCellClick(col, row)}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          {/* ── Live label ───────────────────────────────────── */}
          <div style={labelStyle}>
            {hoverCol >= 0 && hoverRow >= 0
              ? selectedLabel
              : <span style={{ color: 'var(--text-secondary)' }}>Hover to select size</span>
            }
          </div>

          <div style={divider} />

          {/* ── Custom size link ─────────────────────────────── */}
          <button
            type="button"
            style={customLinkStyle}
            onClick={() => setShowCustom(true)}
          >
            Custom size…
          </button>
        </>
      ) : (
        /* ── Custom size panel ─────────────────────────────────── */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 12 }}>Custom table size</div>

          <label style={customLabelStyle}>
            <span style={customSpanStyle}>Columns</span>
            <input
              ref={customRowsRef}
              type="number"
              min={TABLE_PICKER_MIN}
              max={TABLE_PICKER_HARD_MAX}
              value={customCols}
              onChange={e => { setCustomCols(e.target.value); setCustomError(''); }}
              onKeyDown={e => e.key === 'Enter' && handleCustomInsert()}
              style={customInputStyle}
              placeholder="e.g. 5"
            />
          </label>

          <label style={customLabelStyle}>
            <span style={customSpanStyle}>Rows</span>
            <input
              type="number"
              min={TABLE_PICKER_MIN}
              max={TABLE_PICKER_HARD_MAX}
              value={customRows}
              onChange={e => { setCustomRows(e.target.value); setCustomError(''); }}
              onKeyDown={e => e.key === 'Enter' && handleCustomInsert()}
              style={customInputStyle}
              placeholder="e.g. 8"
            />
          </label>

          {customError && (
            <div style={{ fontSize: 11, color: 'var(--text-error, #dc2626)' }}>
              {customError}
            </div>
          )}

          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" style={insertBtnStyle} onClick={handleCustomInsert}>
              Insert
            </button>
            <button
              type="button"
              style={{ ...insertBtnStyle, background: 'transparent', color: 'var(--text-secondary)' }}
              onClick={() => { setShowCustom(false); setCustomError(''); }}
            >
              ← Grid
            </button>
          </div>

          <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
            Min {TABLE_PICKER_MIN}×{TABLE_PICKER_MIN} · Max {TABLE_PICKER_HARD_MAX}×{TABLE_PICKER_HARD_MAX}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

const popoverStyle: React.CSSProperties = {
  position: 'absolute', top: '100%', left: 0, zIndex: 300,
  background: 'var(--bg-surface, #1e1e2e)',
  border: '1px solid var(--border-color, #333)',
  borderRadius: 8, padding: 10,
  boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
  display: 'flex', flexDirection: 'column', gap: 8,
  minWidth: 220,
};

const gridContainer: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 0, outline: 'none',
};

const labelStyle: React.CSSProperties = {
  fontSize: 11, fontWeight: 600, textAlign: 'center',
  color: 'var(--text-primary)', minHeight: 16,
};

const divider: React.CSSProperties = {
  borderTop: '1px solid var(--border-color)', margin: '2px 0',
};

const customLinkStyle: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer',
  fontSize: 12, color: 'var(--brand-primary, #6c63ff)',
  textAlign: 'left', padding: '2px 0', textDecoration: 'underline',
};

const customLabelStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 8,
};

const customSpanStyle: React.CSSProperties = {
  fontSize: 12, width: 58, color: 'var(--text-secondary)', flexShrink: 0,
};

const customInputStyle: React.CSSProperties = {
  flex: 1, height: 26, border: '1px solid var(--border-color)',
  borderRadius: 4, background: 'var(--bg-surface)',
  color: 'var(--text-primary)', fontSize: 12, padding: '0 8px',
};

const insertBtnStyle: React.CSSProperties = {
  flex: 1, height: 28, border: '1px solid var(--brand-primary)',
  borderRadius: 4, background: 'var(--brand-primary)',
  color: '#fff', fontSize: 12, cursor: 'pointer', fontWeight: 600,
};
