/** Format ▸ Tabs, as in Word: set, clear and clear all tab stops, with alignment and leader. */
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../useDialogFocus';
import { X } from 'lucide-react';
import { normalizeTabs, type TabAlign, type TabLeader, type TabStop } from '../../../lib/paragraphFormat';

const ALIGNS: Array<[TabAlign, string]> = [['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['decimal', 'Decimal']];
const LEADERS: Array<[TabLeader, string]> = [['none', 'None'], ['dot', '.......'], ['hyphen', '-------'], ['underscore', '_______']];

export function TabsDialog({ tabs, metric, onApply, onClose }: {
  tabs: TabStop[];
  metric: boolean;
  onApply: (tabs: TabStop[]) => void;
  onClose: () => void;
}) {
  const unit = metric ? 96 / 2.54 : 96;
  const fmt = (px: number) => String(Math.round((px / unit) * 100) / 100);
  const [list, setList] = useState<TabStop[]>(tabs);
  const boxRef = useRef<HTMLDivElement>(null);
  useDialogFocus(boxRef, onClose);
  const [position, setPosition] = useState(tabs[0] ? fmt(tabs[0].position) : '');
  const [align, setAlign] = useState<TabAlign>(tabs[0]?.align ?? 'left');
  const [leader, setLeader] = useState<TabLeader>(tabs[0]?.leader ?? 'none');
  const [error, setError] = useState<string | null>(null);

  const set = () => {
    const value = Number(position.replace(',', '.'));
    if (!position.trim() || !Number.isFinite(value) || value < 0 || value > (metric ? 55 : 22)) {
      setError(`Type a position from 0 to ${metric ? '55 cm' : '22 in'}.`);
      return false;
    }
    const px = value * unit;
    setList((l) => normalizeTabs([...l.filter((t) => Math.abs(t.position - px) > 0.5), { position: px, align, ...(leader !== 'none' ? { leader } : {}) }]));
    setError(null);
    return true;
  };
  const pick = (t: TabStop) => { setPosition(fmt(t.position)); setAlign(t.align); setLeader(t.leader ?? 'none'); setError(null); };
  const field: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 };
  const button: React.CSSProperties = { ...field, cursor: 'pointer' };

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-label="Tabs" onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(400px, calc(100vw - 32px))', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Tabs</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={18} /></button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 4 }} htmlFor="kw-tab-position">Tab stop position ({metric ? 'cm' : 'in'})</label>
            <input id="kw-tab-position" value={position} onChange={(e) => { setPosition(e.target.value); setError(null); }} style={{ ...field, width: '100%', boxSizing: 'border-box' }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); set(); } }} />
            <ul aria-label="Tab stops" style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, border: '1px solid var(--border-color)', borderRadius: 6, height: 110, overflow: 'auto' }}>
              {list.length === 0 && <li style={{ padding: '4px 8px', color: 'var(--text-secondary)' }}>None (every 0.5 in)</li>}
              {list.map((t) => (
                <li key={t.position}>
                  <button type="button" onClick={() => pick(t)} style={{ width: '100%', textAlign: 'left', padding: '4px 8px', border: 'none', background: fmt(t.position) === position ? 'var(--bg-hover)' : 'transparent', color: 'inherit', cursor: 'pointer' }}>
                    {fmt(t.position)} {metric ? 'cm' : 'in'} · {ALIGNS.find(([a]) => a === t.align)?.[1]}{t.leader && t.leader !== 'none' ? ' · leader' : ''}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <fieldset style={{ border: 'none', margin: 0, padding: 0 }}>
              <legend style={{ marginBottom: 4 }}>Alignment</legend>
              {ALIGNS.map(([a, label]) => (
                <label key={a} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input type="radio" name="kw-tab-align" checked={align === a} onChange={() => setAlign(a)} /> {label}
                </label>
              ))}
            </fieldset>
            <fieldset style={{ border: 'none', margin: '10px 0 0', padding: 0 }}>
              <legend style={{ marginBottom: 4 }}>Leader</legend>
              {LEADERS.map(([l, label]) => (
                <label key={l} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input type="radio" name="kw-tab-leader" checked={leader === l} onChange={() => setLeader(l)} aria-label={`Leader ${l}`} /> {label}
                </label>
              ))}
            </fieldset>
          </div>
        </div>
        {error && <p role="alert" style={{ margin: '10px 0 0', color: 'var(--accent-error, #dc2626)' }}>{error}</p>}
        <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          <button type="button" style={button} onClick={set}>Set</button>
          <button type="button" style={button} onClick={() => {
            const px = Number(position.replace(',', '.')) * unit;
            setList((l) => l.filter((t) => Math.abs(t.position - px) > 0.5));
          }}>Clear</button>
          <button type="button" style={button} onClick={() => setList([])}>Clear All</button>
          <span style={{ flex: 1 }} />
          <button type="button" style={button} onClick={onClose}>Cancel</button>
          <button type="button" style={{ ...button, background: 'var(--accent-primary)', color: 'var(--on-accent)', border: 'none' }} onClick={() => {
            // A position typed but not yet set is set too, as in Word.
            let next = list;
            const typed = Number(position.replace(',', '.'));
            if (position.trim() && Number.isFinite(typed) && !list.some((t) => Math.abs(t.position - typed * unit) < 0.5)) {
              if (!set()) return;
              next = normalizeTabs([...list, { position: typed * unit, align, ...(leader !== 'none' ? { leader } : {}) }]);
            }
            onApply(next);
            onClose();
          }}>OK</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
