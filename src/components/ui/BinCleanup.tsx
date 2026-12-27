import { useState } from 'react';
import { cleanUp, scanForCleanup, type CleanupItem, type CleanupKind } from '../../lib/binCleanup';
import { formatBytes } from '../../lib/scopedLocal';
import './WorkspaceTools.css';

const GROUPS: Array<{ kind: CleanupKind; title: string; about: string }> = [
  { kind: 'cache', title: 'Cache', about: 'Things KaiWriter can make again. Your documents are never in here.' },
  { kind: 'clutter', title: 'Clutter', about: 'Blank documents and documents that have been in the bin for more than 30 days.' },
  { kind: 'dead', title: 'Dead files', about: 'Leftovers of documents deleted for good, and documents too damaged to open.' },
];

/** Finds cache, clutter and dead files, shows each one, and cleans only the ticked ones after a confirmation. */
export function BinCleanup({ onCleaned }: { onCleaned: () => void | Promise<void> }) {
  const [items, setItems] = useState<CleanupItem[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const scan = async () => {
    setBusy(true); setMessage('');
    try { const found = await scanForCleanup(); setItems(found); setPicked(new Set(found.filter((i) => i.kind === 'cache').map((i) => i.id))); }
    catch { setMessage('The check could not finish. Nothing was changed.'); }
    finally { setBusy(false); }
  };
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const clean = async () => {
    const chosen = (items ?? []).filter((i) => picked.has(i.id));
    if (!chosen.length) return;
    const gone = chosen.filter((i) => i.action === 'remove').length, binned = chosen.length - gone;
    const lines = chosen.map((i) => `• ${i.label}${i.action === 'bin' ? ' (to the bin)' : ''}`).join('\n');
    if (!window.confirm(`Clean up ${chosen.length} item${chosen.length === 1 ? '' : 's'}?\n\n${lines}\n\n${gone ? `${gone} will be removed for good. ` : ''}${binned ? `${binned} will go to the bin, where you can restore ${binned === 1 ? 'it' : 'them'}.` : ''}`)) return;
    setBusy(true);
    try {
      const n = await cleanUp(chosen.map((i) => i.id));
      setMessage(`Cleaned ${n} item${n === 1 ? '' : 's'}.`);
      await onCleaned();
      const found = await scanForCleanup(); setItems(found); setPicked(new Set());
    } catch { setMessage('Something went wrong part-way; anything not cleaned is still there.'); }
    finally { setBusy(false); }
  };

  return (
    <section className="kw-notice kw-bin-clean" aria-labelledby="kw-bin-clean-title">
      <strong id="kw-bin-clean-title">Clean up</strong>
      <p>Clear cache, clutter and dead files from this device. You see every item first and choose what goes.</p>
      <div className="kw-tools"><button type="button" onClick={() => void scan()} disabled={busy}>{items ? 'Check again' : 'Check for cache, clutter and dead files'}</button></div>
      {items && items.length === 0 && <p role="status">Nothing to clean: no cache, clutter or dead files found.</p>}
      {items && items.length > 0 && <>
        {GROUPS.map((g) => {
          const list = items.filter((i) => i.kind === g.kind);
          return (
            <fieldset key={g.kind} className="kw-bin-group">
              <legend>{g.title} {list.length ? `(${list.length})` : '— nothing found'}</legend>
              <p className="kw-muted">{g.about}</p>
              {list.map((i) => (
                <label key={i.id} className="kw-bin-item">
                  <input type="checkbox" checked={picked.has(i.id)} onChange={() => toggle(i.id)} />
                  <span><b>{i.label}</b>{i.bytes ? ` · ${formatBytes(i.bytes)}` : ''}<br /><span className="kw-muted">{i.detail}</span></span>
                </label>
              ))}
            </fieldset>
          );
        })}
        <div className="kw-tools"><button type="button" className="kw-primary" onClick={() => void clean()} disabled={busy || picked.size === 0}>Clean up {picked.size || ''} selected</button></div>
      </>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
