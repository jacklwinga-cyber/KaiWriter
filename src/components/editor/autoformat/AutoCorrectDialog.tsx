/** AutoCorrect Options: turn each automatic change on or off (kept on this device). */
import { X } from 'lucide-react';
import { AUTOCORRECT_ENTRIES, AUTOFORMAT_LABELS, type AutoFormatOptions } from './autoFormatRules';
import { setAutoFormatOptions, useAutoFormatOptions } from './autoFormatSettings';

export function AutoCorrectDialog({ onClose }: { onClose: () => void }) {
  const options = useAutoFormatOptions();
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div
        role="dialog"
        aria-label="AutoCorrect Options"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        style={{ width: 'min(480px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 64px)', overflow: 'auto', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13 }}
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
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer' }}>Corrections list ({Object.keys(AUTOCORRECT_ENTRIES).length})</summary>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 16px', marginTop: 8, color: 'var(--text-secondary)' }}>
            {Object.entries(AUTOCORRECT_ENTRIES).map(([from, to]) => (
              <span key={from}>{from} → {to}</span>
            ))}
          </div>
        </details>
      </div>
    </div>
  );
}
