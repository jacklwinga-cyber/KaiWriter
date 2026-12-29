import { useMemo, useState } from 'react';
import { useDialogFocus } from './useDialogFocus';
import { downloadBlob } from '../../lib/exportPlainText';
import { storageKey } from '../../lib/idb';
import { MANUAL_CHECKS, buildReport, deviceFacts, reportText, runDeviceChecks, type AutoCheck, type DeviceReport, type ManualResult } from '../../lib/deviceCheck';
import { browserCheckTools } from '../../lib/deviceCheckTools';
import './WorkspaceTools.css';

const KEY = () => storageKey('kaiwriter-device-checks');
const MAX_KEPT = 10;
function readDeviceReports(): DeviceReport[] {
  try { const v = JSON.parse(localStorage.getItem(KEY()) ?? '[]'); return Array.isArray(v) ? v.filter((r) => r?.format === 'kaiwriter-device-check') : []; } catch { return []; }
}
const MARK: Record<string, string> = { pass: '✓ Passed', fail: '✗ Failed', info: 'ℹ Note' };
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Owner device check: runs KaiWriter's features on this device and records which device it is,
 * so the owner can show that the Mac, the installed app and the iPhone really work.
 */
export function DeviceCheckDialog({ onClose }: { onClose: () => void }) {
  const facts = useMemo(() => deviceFacts(), []);
  const [device, setDevice] = useState(facts.looksLike);
  const [running, setRunning] = useState<{ done: number; total: number } | null>(null);
  const [auto, setAuto] = useState<AutoCheck[] | null>(null);
  const [manual, setManual] = useState<Record<string, { result: ManualResult; note: string }>>({});
  const [saved, setSaved] = useState('');
  const [history, setHistory] = useState(readDeviceReports);
  useDialogFocus(() => { if (!running) onClose(); });

  const run = async () => {
    setSaved(''); setAuto(null); setRunning({ done: 0, total: 10 });
    try { setAuto(await runDeviceChecks(browserCheckTools, (done, total) => setRunning({ done, total }), navigator.onLine)); }
    finally { setRunning(null); }
  };
  const save = () => {
    if (!auto) return;
    const report = buildReport(facts, device, auto, manual, import.meta.env.VITE_APP_VERSION ?? 'development');
    const next = [report, ...history].slice(0, MAX_KEPT);
    try { localStorage.setItem(KEY(), JSON.stringify(next)); setHistory(next); } catch { /* the file below is the record */ }
    const stamp = report.when.slice(0, 10);
    downloadBlob(new Blob([reportText(report)], { type: 'text/plain' }), `KaiWriter device check ${stamp} ${device.replace(/[^\w ]+/g, '').trim() || 'device'}.txt`);
    setSaved('Report saved as a text file, and kept in KaiWriter on this device. It contains no document text.');
  };
  const passed = auto?.filter((c) => c.result === 'pass').length ?? 0;
  const failed = auto?.filter((c) => c.result === 'fail').length ?? 0;

  return <div className="kw-overlay"><section className="kw-dialog kw-device-check" role="dialog" aria-modal="true" aria-labelledby="device-check-title" style={{ maxWidth: 760, maxHeight: '90vh', overflowY: 'auto' }}>
    <header><h2 id="device-check-title">Device check</h2><button disabled={!!running} onClick={onClose} aria-label="Close device check">×</button></header>
    <p>Checks that KaiWriter really works on <strong>this</strong> device. Run it on your Mac in Safari, in the installed app, and on your iPhone. Nothing is sent anywhere, and your documents and dictionary are not changed.</p>
    <dl aria-label="This device" className="kw-muted" style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '2px 12px', margin: '8px 0' }}>
      <dt>Browser reports</dt><dd>{facts.looksLike}, {facts.installed ? 'installed app' : 'browser tab'}</dd>
      <dt>Screen</dt><dd>{facts.screen}{facts.touch ? ', touch screen' : ''}</dd>
      <dt>Internet</dt><dd>{facts.online ? 'Connected' : 'Not connected'}</dd>
    </dl>
    <label className="kw-field">Which device is this? (as you would describe it)<input value={device} maxLength={120} onChange={(e) => setDevice(e.target.value)} /></label>
    <p><button className="kw-primary" disabled={!!running} onClick={() => void run()}>{running ? `Checking… ${running.done} of ${running.total}` : auto ? 'Run the checks again' : 'Run the checks'}</button></p>

    {auto && <section aria-label="Automatic results">
      <h3>Checked on this device: {passed} passed{failed ? `, ${failed} failed` : ''}</h3>
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {auto.map((c) => <li key={c.id} data-result={c.result} style={{ margin: '6px 0' }}><strong>{MARK[c.result]}: {c.name}.</strong> {c.detail}</li>)}
      </ul>
    </section>}

    <details open={!!auto}>
      <summary>Checks to do by hand ({MANUAL_CHECKS.length})</summary>
      <p className="kw-muted">KaiWriter cannot see Mail, Word or the KaiKeys keyboard, so these need you. Record each one as you try it.</p>
      {MANUAL_CHECKS.map((c) => {
        const v = manual[c.id] ?? { result: 'not-tried' as ManualResult, note: '' };
        const set = (p: Partial<typeof v>) => setManual((m) => ({ ...m, [c.id]: { ...v, ...p } }));
        return <fieldset key={c.id} aria-label={c.name} style={{ margin: '8px 0', border: '1px solid var(--kw-border, #ccc)', borderRadius: 6, padding: '6px 10px' }}>
          <legend><strong>{c.name}</strong></legend>
          <p style={{ margin: '2px 0 6px' }}>{c.steps}</p>
          <div role="radiogroup" aria-label={`${c.name} result`} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {(['pass', 'fail', 'not-tried'] as const).map((r) => <label key={r}><input type="radio" name={`dc-${c.id}`} checked={v.result === r} onChange={() => set({ result: r })} /> {r === 'pass' ? 'Worked' : r === 'fail' ? 'Did not work' : 'Not tried'}</label>)}
          </div>
          {v.result === 'fail' && <label className="kw-field">What went wrong?<input value={v.note} maxLength={500} onChange={(e) => set({ note: e.target.value })} /></label>}
        </fieldset>;
      })}
    </details>

    <p><button disabled={!auto || !!running} onClick={save}>Save the report</button>{!auto && <span className="kw-muted"> Run the checks first.</span>}</p>
    {saved && <p role="status">{saved}</p>}

    {history.length > 0 && <details>
      <summary>Earlier reports on this device ({history.length})</summary>
      <ul>{history.map((r) => <li key={r.when}>{when(r.when)}: {r.confirmedDevice || r.device.looksLike}, {r.automatic.filter((c) => c.result === 'pass').length} of {r.automatic.length} automatic checks passed, {r.manual.filter((c) => c.result === 'pass').length} of {r.manual.length} by hand</li>)}</ul>
    </details>}
  </section></div>;
}
