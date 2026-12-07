/** Insert ▸ Symbol: recent symbols, More Symbols… (searchable, special characters, emoji). */
import { useMemo, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Omega, Smile } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { insertCharacter } from './insertText';
import { Dropdown } from '../ribbon/PageBackgroundMenus';
import { Shell } from '../dialogShell';
import { button, field, primary } from '../dialogStyles';
import { EMOJI, SPECIAL_CHARACTERS, SYMBOLS, charCode, recentSymbols, searchSymbols, type SymbolItem } from '../../../lib/symbols';

const icon = { size: 24, style: { color: 'var(--brand-primary)' } } as const;
const cell: React.CSSProperties = { width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, border: '1px solid var(--border-color)', borderRadius: 4, background: 'var(--bg-primary)', color: 'var(--text-primary)', cursor: 'pointer', padding: 0 };

export function SymbolMenu() {
  const [editor] = useLexicalComposerContext();
  const [dialog, setDialog] = useState<null | 'symbols' | 'emoji'>(null);
  return (
    <>
      <Dropdown label="Symbol" icon={<Omega {...icon} />}>
        {(close) => (
          <div style={{ width: 196 }}>
            <div role="listbox" aria-label="Recent symbols" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 36px)', gap: 3 }}>
              {recentSymbols().map((c) => (
                <button key={c} type="button" role="option" aria-selected={false} aria-label={`Insert ${c}`} title={charCode(c)} style={cell}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => { insertCharacter(editor, c); close(); }}>{c}</button>
              ))}
            </div>
            <button type="button" style={{ ...button, width: '100%', marginTop: 8 }} onClick={() => { close(); setDialog('symbols'); }}>More Symbols…</button>
          </div>
        )}
      </Dropdown>
      <button type="button" className={styles.largeToolBtn} style={{ border: 'none', background: 'transparent', color: 'inherit' }}
        title="Insert an emoji" onClick={() => setDialog('emoji')}>
        <Smile {...icon} />
        <span>Emoji</span>
      </button>
      {dialog && <SymbolDialog start={dialog === 'emoji' ? 'emoji' : 'symbols'} onClose={() => setDialog(null)} />}
    </>
  );
}

type Tab = 'symbols' | 'special' | 'emoji';

export function SymbolDialog({ start, onClose }: { start: Tab; onClose: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [tab, setTab] = useState<Tab>(start);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<SymbolItem | null>(null);
  const [recent, setRecent] = useState(recentSymbols);
  const items = useMemo(() => searchSymbols(query, tab === 'symbols' ? SYMBOLS : tab === 'special' ? SPECIAL_CHARACTERS : EMOJI), [query, tab]);
  const groups = useMemo(() => [...new Set(items.map((i) => i.group))], [items]);

  const insert = (item: SymbolItem | null) => {
    if (!item) return;
    insertCharacter(editor, item.char);
    setRecent(recentSymbols());
  };

  return (
    <Shell title={tab === 'emoji' ? 'Emoji' : 'Symbol'} onClose={onClose} width={520}>
      <div role="tablist" style={{ display: 'flex', gap: 4 }}>
        {([['symbols', 'Symbols'], ['special', 'Special Characters'], ['emoji', 'Emoji']] as Array<[Tab, string]>).map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setPicked(null); }}
            style={{ ...button, ...(tab === t ? { borderColor: 'var(--brand-primary)', fontWeight: 600 } : {}) }}>{l}</button>
        ))}
      </div>
      <input autoFocus aria-label="Search symbols" placeholder="Search (e.g. euro, arrow, pi, heart)" style={field} value={query} onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') insert(picked ?? items[0] ?? null); }} />
      <div style={{ height: 260, overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 6, padding: 6 }}>
        {items.length === 0 && <div style={{ padding: 8, opacity: 0.7 }}>No symbols match “{query}”.</div>}
        {tab === 'special' ? (
          <div role="listbox" aria-label="Special characters">
            {items.map((s) => (
              <div key={s.name} role="option" aria-selected={picked === s} onClick={() => setPicked(s)} onDoubleClick={() => insert(s)}
                style={{ display: 'flex', gap: 12, padding: '4px 8px', cursor: 'pointer', background: picked === s ? 'var(--bg-hover)' : undefined }}>
                <span style={{ width: 24, textAlign: 'center' }}>{/\s|\u00AD|\u200B|\u200D|\u2011/.test(s.char) ? '·' : s.char}</span>
                <span style={{ flex: 1 }}>{s.name}</span>
                <span style={{ opacity: 0.6 }}>{s.shortcut ?? ''}</span>
              </div>
            ))}
          </div>
        ) : groups.map((g) => (
          <div key={g}>
            <div style={{ fontSize: 11, opacity: 0.7, margin: '6px 0 4px' }}>{g.replace('Emoji: ', '')}</div>
            <div role="listbox" aria-label={g} style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
              {items.filter((i) => i.group === g).map((s) => (
                <button key={s.char + s.name} type="button" role="option" aria-selected={picked === s} aria-label={s.name} title={`${s.name} (${charCode(s.char)})`}
                  style={{ ...cell, ...(picked === s ? { borderColor: 'var(--brand-primary)', boxShadow: '0 0 0 1px var(--brand-primary)' } : {}) }}
                  onClick={() => setPicked(s)} onDoubleClick={() => insert(s)}>{s.char}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {tab !== 'special' && (
        <div>
          <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>Recently used symbols</div>
          <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            {recent.slice(0, 16).map((c) => <button key={c} type="button" aria-label={`Recent ${c}`} style={cell} onClick={() => setPicked({ char: c, name: charCode(c), group: 'Recent' })} onDoubleClick={() => insert({ char: c, name: '', group: '' })}>{c}</button>)}
          </div>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ flex: 1, fontSize: 12, opacity: 0.8 }} aria-live="polite">{picked ? `${picked.name} · ${charCode(picked.char)}` : 'Click a symbol, then Insert (or double-click it).'}</span>
        <button type="button" style={button} onClick={onClose}>Close</button>
        <button type="button" style={primary} disabled={!picked} onClick={() => insert(picked)}>Insert</button>
      </div>
    </Shell>
  );
}
