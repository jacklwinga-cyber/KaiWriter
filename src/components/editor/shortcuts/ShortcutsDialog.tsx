/** Help ▸ Keyboard Shortcuts (Ctrl+/): every shortcut, searchable, with Mac keys on a Mac. */
import { useMemo, useState } from 'react';
import { Shell } from '../dialogShell';
import { isApplePlatform } from '../../../lib/platform';
import { SHORTCUTS, shortcutKeysFor } from './shortcutList';
import { setShortcutsDialogOpen, useShortcutsDialogOpen } from './shortcutsDialogState';

export function ShortcutsDialog() {
  const open = useShortcutsDialogOpen();
  const [query, setQuery] = useState('');
  const apple = useMemo(() => isApplePlatform(), []);
  if (!open) return null;
  const close = () => { setShortcutsDialogOpen(false); setQuery(''); };
  const q = query.trim().toLowerCase();
  const matches = SHORTCUTS.filter((s) => !q || s.label.toLowerCase().includes(q) || shortcutKeysFor(s, apple).toLowerCase().includes(q));
  const groups = [...new Set(matches.map((s) => s.group))];
  return (
    <Shell title="Keyboard shortcuts" onClose={close} width={520}>
      <input autoFocus type="search" aria-label="Search shortcuts" placeholder="Search, e.g. heading or Ctrl+E" value={query} onChange={(e) => setQuery(e.target.value)}
        style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'inherit', font: 'inherit' }} />
      <div tabIndex={0} role="region" aria-label="Shortcut list" style={{ maxHeight: '60vh', overflow: 'auto' }}>
        {groups.length === 0 && <p style={{ color: 'var(--text-secondary)' }}>No shortcut matches “{query}”.</p>}
        {groups.map((group) => (
          <section key={group}>
            <h3 style={{ fontSize: 12, margin: '10px 0 4px', color: 'var(--text-secondary)' }}>{group}</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                {matches.filter((s) => s.group === group).map((s) => (
                  <tr key={s.keys + s.label} style={{ borderTop: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '5px 0' }}>
                      {s.label}
                      {s.browserMayKeep && <span style={{ display: 'block', fontSize: 11, color: 'var(--text-secondary)' }}>Some browsers keep this one for themselves; it works in the installed app.</span>}
                    </td>
                    <td style={{ padding: '5px 0', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {shortcutKeysFor(s, apple).split('+').map((k, i) => (
                        <span key={i}>{i > 0 && '+'}<kbd style={{ fontFamily: 'inherit', fontSize: 12, padding: '1px 6px', border: '1px solid var(--border-color)', borderRadius: 4, background: 'var(--bg-primary)' }}>{k}</kbd></span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </Shell>
  );
}
