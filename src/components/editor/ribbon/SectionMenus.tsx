/** Layout ▸ Columns and Layout ▸ Breaks, as in Word. */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Columns2, SeparatorHorizontal } from 'lucide-react';
import { INSERT_PAGE_BREAK_COMMAND } from '../nodes/PageBreakNode';
import { INSERT_COLUMN_BREAK_COMMAND, INSERT_SECTION_BREAK_COMMAND } from '../nodes/SectionBreakNode';
import type { Columns, PageSetup } from '../../../lib/pageSetup';
import { Dropdown } from './PageBackgroundMenus';

const itemStyle: React.CSSProperties = {
  display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4,
  background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13,
};

const PRESETS: Array<{ label: string; columns: Columns | undefined; hint: string }> = [
  { label: 'One', columns: undefined, hint: 'One column' },
  { label: 'Two', columns: { count: 2 }, hint: 'Two equal columns' },
  { label: 'Three', columns: { count: 3 }, hint: 'Three equal columns' },
  { label: 'Left', columns: { count: 2, preset: 'left' }, hint: 'A narrow column on the left' },
  { label: 'Right', columns: { count: 2, preset: 'right' }, hint: 'A narrow column on the right' },
];

const same = (a?: Columns, b?: Columns) => (a?.count ?? 1) === (b?.count ?? 1) && a?.preset === b?.preset;

export function ColumnsMenu({ pageSetup, onChange }: { pageSetup: PageSetup; onChange: (patch: Partial<PageSetup>) => void }) {
  const current = pageSetup.columns;
  return (
    <Dropdown label="Columns" icon={<Columns2 size={24} />} active={Boolean(current && current.count > 1)}>
      {(close) => (
        <>
          {PRESETS.map((p) => (
            <button key={p.label} type="button" role="menuitemradio" aria-checked={same(current, p.columns)} title={p.hint}
              style={{ ...itemStyle, fontWeight: same(current, p.columns) ? 600 : 400 }}
              onClick={() => { onChange({ columns: p.columns ? { ...p.columns, ...(current?.separator ? { separator: true } : {}), ...(current?.spacing !== undefined ? { spacing: current.spacing } : {}) } : undefined }); close(); }}>
              {p.label}
            </button>
          ))}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 8px' }}>
            <input type="checkbox" checked={Boolean(current?.separator)} disabled={!current || current.count < 2}
              onChange={(e) => current && onChange({ columns: { ...current, separator: e.target.checked || undefined } })} />
            Line between
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', padding: '4px 8px' }}>
            Spacing
            <select aria-label="Column spacing" disabled={!current || current.count < 2} value={String(current?.spacing ?? 0.5)}
              onChange={(e) => current && onChange({ columns: { ...current, spacing: Number(e.target.value) } })}
              style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
              {[0.25, 0.5, 0.75, 1].map((v) => <option key={v} value={v}>{v} in</option>)}
            </select>
          </label>
        </>
      )}
    </Dropdown>
  );
}

export function BreaksMenu() {
  const [editor] = useLexicalComposerContext();
  const items: Array<{ label: string; hint: string; run: () => void }> = [
    { label: 'Page', hint: 'Start the next page here (Ctrl+Enter)', run: () => editor.dispatchCommand(INSERT_PAGE_BREAK_COMMAND, undefined) },
    { label: 'Column', hint: 'Start the next column here (Ctrl+Shift+Enter)', run: () => editor.dispatchCommand(INSERT_COLUMN_BREAK_COMMAND, undefined) },
    { label: 'Section break: Next page', hint: 'Start a new section on the next page', run: () => editor.dispatchCommand(INSERT_SECTION_BREAK_COMMAND, 'nextPage') },
    { label: 'Section break: Continuous', hint: 'Start a new section on the same page (e.g. to change columns)', run: () => editor.dispatchCommand(INSERT_SECTION_BREAK_COMMAND, 'continuous') },
  ];
  return (
    <Dropdown label="Breaks" icon={<SeparatorHorizontal size={24} />}>
      {(close) => (
        <>
          {items.map((it) => (
            <button key={it.label} type="button" style={itemStyle} title={it.hint} onClick={() => { close(); editor.focus(); it.run(); }}>
              <span style={{ display: 'block' }}>{it.label}</span>
              <span style={{ display: 'block', fontSize: 11, color: 'var(--text-secondary)' }}>{it.hint}</span>
            </button>
          ))}
        </>
      )}
    </Dropdown>
  );
}

