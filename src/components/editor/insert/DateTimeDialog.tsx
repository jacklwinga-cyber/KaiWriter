/** Insert ▸ Date & Time: pick a format (UK day/month/year first), inserted as text. */
import { useState } from 'react';
import { Shell } from '../dialogShell';
import { button, primary } from '../dialogStyles';
import { DATE_FORMATS, formatWordDate } from '../../../lib/dateFormat';

export function DateTimeDialog({ onInsert, onClose }: { onInsert: (text: string) => void; onClose: () => void }) {
  const now = new Date();
  const [picked, setPicked] = useState(DATE_FORMATS[0]);
  return (
    <Shell title="Date and Time" onClose={onClose} width={340}>
      <div role="listbox" aria-label="Available formats" style={{ maxHeight: 320, overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 6 }}>
        {DATE_FORMATS.map((f) => (
          <div key={f} role="option" aria-selected={picked === f} tabIndex={0}
            onClick={() => setPicked(f)} onDoubleClick={() => { onInsert(formatWordDate(now, f)); onClose(); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { onInsert(formatWordDate(now, f)); onClose(); } }}
            style={{ padding: '5px 10px', cursor: 'pointer', background: picked === f ? 'var(--accent-light, rgba(20,184,166,.15))' : 'transparent' }}>
            {formatWordDate(now, f)}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" style={button} onClick={onClose}>Cancel</button>
        <button type="button" style={primary} onClick={() => { onInsert(formatWordDate(now, picked)); onClose(); }}>OK</button>
      </div>
    </Shell>
  );
}
