/** The table menu (right-click in a table). */
import { useTableCommand, type TableCommand } from './useTableCommand';

export interface TableMenuItem {
  label: string;
  command?: TableCommand;
  run?: () => void;
  separator?: boolean;
  danger?: boolean;
}

const ITEMS: TableMenuItem[] = [
  { label: 'Select cell', command: 'selectCell' },
  { label: 'Select row', command: 'selectRow' },
  { label: 'Select column', command: 'selectColumn' },
  { label: 'Select table', command: 'selectTable' },
  { label: '', separator: true },
  { label: 'Copy table', command: 'copyTable' },
  { label: 'Cut table', command: 'cutTable' },
  { label: 'Duplicate table', command: 'duplicateTable' },
  { label: 'Move table up', command: 'moveTableUp' },
  { label: 'Move table down', command: 'moveTableDown' },
  { label: '', separator: true },
  { label: 'Insert row above', command: 'insertRowAbove' },
  { label: 'Insert row below', command: 'insertRowBelow' },
  { label: 'Insert column left', command: 'insertColumnLeft' },
  { label: 'Insert column right', command: 'insertColumnRight' },
  { label: 'Move row up (Alt+Shift+↑)', command: 'moveRowUp' },
  { label: 'Move row down (Alt+Shift+↓)', command: 'moveRowDown' },
  { label: '', separator: true },
  { label: 'Merge cells', command: 'merge' },
  { label: 'Split cell', command: 'split' },
  { label: '', separator: true },
  { label: 'Distribute rows evenly', command: 'distributeRows' },
  { label: 'Distribute columns evenly', command: 'distributeColumns' },
  { label: 'AutoFit to contents', command: 'autofitContents' },
  { label: 'AutoFit to window', command: 'autofitWindow' },
  { label: '', separator: true },
  { label: 'Sort A → Z', command: 'sortAsc' },
  { label: 'Sort Z → A', command: 'sortDesc' },
  { label: '', separator: true },
  { label: 'Clear cell text', command: 'clearCells' },
  { label: 'Delete row', command: 'deleteRow', danger: true },
  { label: 'Delete column', command: 'deleteColumn', danger: true },
  { label: 'Delete table', command: 'deleteTable', danger: true },
];

export function TableMenuItems({ trackChanges, onDone, extra = [] }: { trackChanges: boolean; onDone: () => void; extra?: TableMenuItem[] }) {
  const runCommand = useTableCommand(trackChanges);
  const items = extra.length ? [...ITEMS, { label: '', separator: true }, ...extra] : ITEMS;
  return (
    <>
      {items.map((item, i) => item.separator ? (
        <div key={`sep-${i}`} role="separator" style={{ height: 1, background: 'var(--border-color, #ddd)', margin: '4px 6px' }} />
      ) : (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onDone();
            if (item.command) runCommand(item.command);
            else item.run?.();
          }}
          style={{
            display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', borderRadius: 4,
            background: 'transparent', color: item.danger ? 'var(--accent-error, #dc2626)' : 'inherit', cursor: 'pointer', fontSize: 13,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover, rgba(0,0,0,0.06))'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
        >
          {item.label}
        </button>
      ))}
    </>
  );
}
