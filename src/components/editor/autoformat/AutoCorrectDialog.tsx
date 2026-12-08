/** AutoCorrect Options: turn each automatic change on or off, and edit the corrections list (kept on this device). */
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, X } from 'lucide-react';
import { AUTOFORMAT_LABELS, type AutoFormatOptions } from './autoFormatRules';
import { setAutoFormatOptions, useAutoFormatOptions } from './autoFormatSettings';
import { deleteCorrection, normalizeKey, resetCorrections, setCorrection, useAutoCorrectEntries } from './autoCorrectList';

export function AutoCorrectDialog({ onClose }: { onClose: () => void }) {
  const options = useAutoFormatOptions();
  const entries = useAutoCorrectEntries();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  const rows = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return Object.entries(entries)
      .filter(([k, v]) => !f || k.includes(f) || v.toLowerCase().includes(f))
      .sort(([a], [b]) => a.localeCompare(b));
  }, [entries, filter]);

  const field: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13, minWidth: 0 };
  const existing = from.trim() ? entries[normalizeKey(from)] : undefined;

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div
        role="dialog"
        aria-label="AutoCorrect Options"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        style={{ width: 'min(520px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 64px)', overflow: 'auto', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>AutoCorrect Options</h2>
          <button type="button" onClick={onClose} aria-label="Close" autoFocus style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={18} /></button>
        </div>
        <p style={{ margin: '0 0 12px', color: 'var(--text-secondary)' }}>
          Changes made as you type. Press Ctrl+Z (⌘Z) straight after one to undo it. These settings stay on this device.
        </p>
        {(Object.keys(AUTOFORMAT_LABELS) as Array<keyof AutoFormatOptions>).map((key) => (
          <label key={key} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '5px 0', cursor: 'pointer' }}>
            <input type="checkbox" checked={options[key]} onChange={(e) => setAutoFormatOptions({ [key]: e.target.checked })} style={{ marginTop: 2 }} />
            <span>{AUTOFORMAT_LABELS[key]}</span>
          </label>
        ))}

        <h3 style={{ margin: '16px 0 4px', fontSize: 14 }}>Replace text as you type</h3>
        <p style={{ margin: '0 0 8px', color: 'var(--text-secondary)' }}>
          Words in your personal dictionary are never replaced. Everything happens on this device.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const err = setCorrection(from, to);
            setError(err);
            if (!err) { setFrom(''); setTo(''); }
          }}
          style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 6, alignItems: 'center' }}
        >
          <input aria-label="Replace" placeholder="Replace" value={from} onChange={(e) => { setFrom(e.target.value); setError(null); }} style={field} maxLength={40} />
          <input aria-label="With" placeholder="With" value={to} onChange={(e) => { setTo(e.target.value); setError(null); }} style={field} maxLength={200} />
          <button type="submit" style={{ ...field, cursor: 'pointer', background: 'var(--brand-primary)', color: '#fff', border: 'none' }}>
            {existing !== undefined ? 'Replace' : 'Add'}
          </button>
        </form>
        {error && <p role="alert" style={{ margin: '6px 0 0', color: 'var(--accent-error, #dc2626)' }}>{error}</p>}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0 6px' }}>
          <input aria-label="Search corrections" placeholder={`Search ${Object.keys(entries).length} corrections`} value={filter} onChange={(e) => setFilter(e.target.value)} style={{ ...field, flex: 1 }} />
          <button type="button" onClick={() => resetCorrections()} style={{ ...field, cursor: 'pointer' }}>Reset list</button>
        </div>
        <div role="list" aria-label="Corrections" style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 6 }}>
          {rows.map(([k, v]) => (
            <div key={k} role="listitem" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, padding: '3px 8px', alignItems: 'center', borderBottom: '1px solid var(--border-color)' }}>
              <button type="button" onClick={() => { setFrom(k); setTo(v); }} title="Edit"
                style={{ background: 'none', border: 'none', color: 'inherit', textAlign: 'left', cursor: 'pointer', padding: 0, fontSize: 13 }}>{k}</button>
              <span style={{ color: 'var(--text-secondary)' }}>{v}</span>
              <button type="button" aria-label={`Delete ${k}`} onClick={() => deleteCorrection(k)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 2 }}><Trash2 size={13} /></button>
            </div>
          ))}
          {!rows.length && <div style={{ padding: 8, color: 'var(--text-muted)' }}>No corrections match.</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
