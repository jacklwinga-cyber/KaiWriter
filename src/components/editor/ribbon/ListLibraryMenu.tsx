/** Bullet / numbering library dropdown, as beside Word's list buttons. */
import { useEffect, useRef, useState } from 'react';
import type { LexicalEditor } from 'lexical';
import { ChevronDown } from 'lucide-react';
import { BULLET_STYLES, NUMBER_STYLES } from '../lists/listStyles';
import { LIST_FORMAT_COMMAND, type ListCommand } from '../lists/listActions';
import styles from '../../layout/MainLayout.module.css';

const itemStyle: React.CSSProperties = {
  display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', borderRadius: 4,
  background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13,
};
const hover = {
  onMouseEnter: (e: React.MouseEvent<HTMLElement>) => { e.currentTarget.style.background = 'var(--bg-hover)'; },
  onMouseLeave: (e: React.MouseEvent<HTMLElement>) => { e.currentTarget.style.background = 'transparent'; },
};

export function ListLibraryMenu({ editor, kind }: { editor: LexicalEditor; kind: 'bullet' | 'number' }) {
  const [open, setOpen] = useState(false);
  const [settingValue, setSettingValue] = useState(false);
  const [value, setValue] = useState('1');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const run = (cmd: ListCommand) => {
    setOpen(false);
    setSettingValue(false);
    editor.dispatchCommand(LIST_FORMAT_COMMAND, cmd);
    editor.focus();
  };
  const library = kind === 'bullet' ? BULLET_STYLES : NUMBER_STYLES;
  const label = kind === 'bullet' ? 'Bullet library' : 'Numbering library';

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" className={styles.toolbarBtn} title={label} aria-label={label}
        aria-haspopup="menu" aria-expanded={open} style={{ width: 14, padding: 0 }}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => { setOpen((o) => !o); setSettingValue(false); }}>
        <ChevronDown size={9} />
      </button>
      {open && (
        <div role="menu" aria-label={label} style={{
          position: 'absolute', top: '100%', left: 0, zIndex: 200, width: 200, padding: 6,
          background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8,
          boxShadow: '0 4px 16px rgba(0,0,0,0.2)', color: 'var(--text-primary)',
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: kind === 'bullet' ? 'repeat(4, 1fr)' : '1fr 1fr', gap: 4 }}>
            {library.map((s) => (
              <button key={s.key} type="button" role="menuitem" title={s.name} aria-label={s.name}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => run({ action: 'style', style: s.key })}
                style={{ ...itemStyle, textAlign: 'center', border: '1px solid var(--border-color)', fontSize: kind === 'bullet' ? 16 : 12 }}
                {...hover}>
                {s.label}
              </button>
            ))}
          </div>
          {kind === 'number' && (
            <div style={{ borderTop: '1px solid var(--border-color)', marginTop: 6, paddingTop: 4 }}>
              <button type="button" role="menuitem" style={itemStyle} {...hover}
                onMouseDown={(e) => e.preventDefault()} onClick={() => run({ action: 'restart' })}>Restart at 1</button>
              <button type="button" role="menuitem" style={itemStyle} {...hover}
                onMouseDown={(e) => e.preventDefault()} onClick={() => run({ action: 'continue' })}>Continue numbering</button>
              {settingValue ? (
                <form style={{ display: 'flex', gap: 4, padding: '4px 6px', alignItems: 'center' }}
                  onSubmit={(e) => { e.preventDefault(); const n = Number(value); if (Number.isFinite(n)) run({ action: 'setValue', value: n }); }}>
                  <input type="number" min={0} max={32767} autoFocus aria-label="Numbering value" value={value}
                    onChange={(e) => setValue(e.target.value)}
                    style={{ width: 70, padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'inherit' }} />
                  <button type="submit" style={{ ...itemStyle, width: 'auto', border: '1px solid var(--border-color)' }}>OK</button>
                </form>
              ) : (
                <button type="button" role="menuitem" style={itemStyle} {...hover}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => setSettingValue(true)}>Set numbering value…</button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
