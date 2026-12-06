/** Insert ▸ Date & Time, as in Word: pick a format; optionally keep it up to date. */
import { useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Shell } from '../dialogShell';
import { button, primary } from '../dialogStyles';
import { DATE_FORMATS, formatWordDate } from '../../../lib/dateFormat';
import { INSERT_DATE_COMMAND } from './insertCommands';

export function DateTimeDialog({ onClose }: { onClose: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [now] = useState(() => new Date());
  const [format, setFormat] = useState(DATE_FORMATS[0]);
  const [auto, setAuto] = useState(false);
  const insert = () => { editor.dispatchCommand(INSERT_DATE_COMMAND, { format, auto }); onClose(); };
  return (
    <Shell title="Date and Time" onClose={onClose} width={360}>
      <div role="listbox" aria-label="Available formats" style={{ border: '1px solid var(--border-color)', borderRadius: 6, height: 260, overflowY: 'auto' }}>
        {DATE_FORMATS.map((f) => (
          <div key={f} role="option" aria-selected={f === format} title={f} onClick={() => setFormat(f)} onDoubleClick={() => { setFormat(f); editor.dispatchCommand(INSERT_DATE_COMMAND, { format: f, auto }); onClose(); }}
            style={{ padding: '4px 8px', cursor: 'pointer', background: f === format ? 'var(--bg-hover)' : undefined }}>{formatWordDate(now, f)}</div>
        ))}
      </div>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Update automatically
      </label>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" style={button} onClick={onClose}>Cancel</button>
        <button type="button" style={primary} onClick={insert}>OK</button>
      </div>
    </Shell>
  );
}
