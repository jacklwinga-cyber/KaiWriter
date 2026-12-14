/** Lets people choose their own KaiStudio shortcuts for tools and view commands. */
import { useEffect, useRef, useState } from 'react';
import { clashes, comboOf, COMMAND_LIST, DEFAULT_SHORTCUTS, FIXED_SHORTCUTS, TOOL_LIST, type ShortcutId } from './studioPrefs';

export function ShortcutsDialog({ shortcuts, onChange, onClose }: {
  shortcuts: Record<ShortcutId, string>;
  onChange: (next: Record<ShortcutId, string>) => void;
  onClose: () => void;
}) {
  const [recording, setRecording] = useState<ShortcutId | null>(null);
  const [note, setNote] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLButtonElement>('button')?.focus(); }, []);

  const record = (id: ShortcutId, e: React.KeyboardEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { setRecording(null); setNote(''); return; }
    if (e.key === 'Backspace' || e.key === 'Delete') { onChange({ ...shortcuts, [id]: '' }); setRecording(null); setNote('Shortcut removed.'); return; }
    const combo = comboOf(e.nativeEvent);
    if (!combo) return;
    const fixed = FIXED_SHORTCUTS.find(([k]) => k.toLowerCase() === combo.toLowerCase());
    if (fixed) { setNote(`${combo} is already ${fixed[1]}. Choose another key.`); return; }
    onChange({ ...shortcuts, [id]: combo });
    setRecording(null);
    setNote(`${combo} set.`);
  };
  const clash = clashes(shortcuts);
  const row = (id: ShortcutId, label: string) => {
    const k = shortcuts[id];
    const taken = k && clash.has(k.toLowerCase());
    return (
      <tr key={id}>
        <td>{label}</td>
        <td>
          <button type="button" className={`kw-ks-key${recording === id ? ' is-recording' : ''}`} aria-label={`${label}: ${k || 'no shortcut'}. Press to change.`}
            onClick={() => { setRecording(id); setNote('Press the new key or combination. Escape cancels, Delete removes it.'); }}
            onKeyDown={(e) => { if (recording === id) record(id, e); }} onBlur={() => { if (recording === id) setRecording(null); }}>
            {recording === id ? 'Press a key…' : k || '—'}
          </button>
          {taken && <span className="kw-ds-warn" title="Another command uses this key; only the first one runs."> Used twice</span>}
        </td>
      </tr>
    );
  };
  return (
    <div className="kw-ds-export kw-ks-shortcuts" role="dialog" aria-modal="false" aria-label="Keyboard shortcuts" ref={ref}
      onKeyDown={(e) => { if (e.key === 'Escape' && !recording) onClose(); }}>
      <h3>Keyboard shortcuts</h3>
      <p className="kw-ds-hint">Click a shortcut, then press the keys you want. They are saved in this browser.</p>
      <table className="kw-ks-shortcut-table">
        <thead><tr><th scope="col">Tools</th><th scope="col">Key</th></tr></thead>
        <tbody>{TOOL_LIST.map((t) => row(t.id, t.label))}</tbody>
        <thead><tr><th scope="col">View</th><th scope="col">Key</th></tr></thead>
        <tbody>{COMMAND_LIST.map((c) => row(c.id, c.label))}</tbody>
      </table>
      <details><summary>Fixed shortcuts</summary>
        <ul className="kw-ks-fixed">{FIXED_SHORTCUTS.map(([k, l]) => <li key={k}><kbd>{k}</kbd> {l}</li>)}</ul>
      </details>
      <p className="kw-ds-hint" role="status" aria-live="polite">{note}</p>
      <div className="kw-ds-row">
        <button type="button" onClick={() => { onChange(DEFAULT_SHORTCUTS); setNote('Shortcuts reset.'); }}>Reset to defaults</button>
        <span className="kw-ds-spacer" />
        <button type="button" className="kw-ds-primary" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
