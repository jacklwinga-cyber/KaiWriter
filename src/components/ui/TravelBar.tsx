import { useCallback, useEffect, useRef, useState } from 'react';
import { activeTravel, TRAVEL_CHANGE_EVENT, type TravelSession } from '../../lib/travelSession';
import { useDialogFocus } from './useDialogFocus';
import './WorkspaceTools.css';

type Travel = typeof import('../../lib/travelMode');
const travelModule = () => import('../../lib/travelMode');
const time = (t?: number) => (t ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

/** Shown on every screen while a travel file is open: save back to the flash disk, or finish. */
export function TravelBar() {
  const [session, setSession] = useState<TravelSession | null>(activeTravel);
  const [dialog, setDialog] = useState<null | 'save' | 'finish'>(null);
  const [status, setStatus] = useState('');
  const finishing = useRef(false);

  useEffect(() => {
    const on = (e: Event) => setSession((e as CustomEvent<TravelSession | null>).detail);
    window.addEventListener(TRAVEL_CHANGE_EVENT, on);
    return () => window.removeEventListener(TRAVEL_CHANGE_EVENT, on);
  }, []);

  // Fonts from the travel file are shown, never installed on this computer.
  useEffect(() => {
    if (!session || typeof FontFace === 'undefined') return;
    let faces: FontFace[] = [];
    void travelModule().then((m) => m.travelFontFaces(session.scope)).then(async (fonts) => {
      faces = await Promise.all(fonts.map(async (f) => { const face = new FontFace(f.family, f.data); await face.load(); document.fonts.add(face); return face; }));
    }).catch(() => undefined);
    return () => { for (const f of faces) document.fonts.delete(f); };
  }, [session?.scope]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save straight back to the flash disk every few minutes when the browser allows it.
  useEffect(() => {
    if (!session) return;
    let running = false;
    const id = setInterval(() => {
      if (running) return; running = true;
      void travelModule().then(async (m) => { if (m.canSaveSilently()) { await m.saveTravel(); setStatus(''); } })
        .catch((e) => setStatus(`Automatic save failed: ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => { running = false; });
    }, 5 * 60_000);
    return () => clearInterval(id);
  }, [session?.scope]); // eslint-disable-line react-hooks/exhaustive-deps

  // Closing the tab without finishing leaves the documents on this computer: warn first.
  useEffect(() => {
    if (!session) return;
    const warn = (e: BeforeUnloadEvent) => { if (finishing.current) return; e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [session]);

  const leave = useCallback(() => { finishing.current = true; window.location.assign('/app'); }, []);

  if (!session) return null;
  return <>
    <div className="kw-travel-bar" role="region" aria-label="Travel mode">
      <span><strong>Travel mode</strong> · {session.fileName}{session.savedAt ? ` · saved ${time(session.savedAt)}` : ' · not saved yet'}{status && <em> · {status}</em>}</span>
      <button onClick={() => setDialog('save')}>Save to flash disk</button>
      <button className="kw-primary" onClick={() => setDialog('finish')}>Finish</button>
    </div>
    {dialog && <TravelSaveDialog finish={dialog === 'finish'} session={session} onClose={() => setDialog(null)} onFinished={leave} />}
  </>;
}

function TravelSaveDialog({ finish, session, onClose, onFinished }: { finish: boolean; session: TravelSession; onClose: () => void; onFinished: () => void }) {
  const [m, setM] = useState<Travel | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [downloaded, setDownloaded] = useState(false); const [saved, setSaved] = useState(false);
  useDialogFocus(() => { if (!busy) onClose(); });
  useEffect(() => { void travelModule().then(setM); }, []);

  const needPassword = m ? !m.hasTravelPassword() : false;
  const inPlace = m ? m.travelSavesInPlace() : false;

  const save = async () => {
    if (!m || busy) return;
    setBusy(true); setError('');
    try {
      const { bytes, inPlace: wrote } = await m.saveTravel(needPassword ? { password } : {});
      if (!wrote) {
        const { downloadBlob } = await import('../../lib/exportPlainText');
        if (!await downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), session.fileName.endsWith('.kwbackup') ? session.fileName : m.TRAVEL_FILE_NAME)) { setBusy(false); return; }
        setDownloaded(true);
      }
      setSaved(true); setPassword('');
      if (finish && wrote) { m.finishTravelOnRestart(session.scope); onFinished(); }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const erase = async () => {
    if (!m || busy) return;
    setBusy(true); setError('');
    try { m.finishTravelOnRestart(session.scope); onFinished(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(false); }
  };

  return <div className="kw-overlay"><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="travel-save-title">
    <header><h2 id="travel-save-title">{finish ? 'Finish travel mode' : 'Save to flash disk'}</h2><button disabled={busy} onClick={onClose} aria-label="Close">×</button></header>
    {!saved && <p>{finish ? 'Save your documents back to the travel file, then erase them from this computer.' : 'Lock your documents with the travel file password and save them back to the flash disk.'}</p>}
    {!saved && !inPlace && <p className="kw-muted">This browser saves by downloading the updated file. Move it onto your flash disk in place of the old one.</p>}
    {!saved && needPassword && <label className="kw-field">Travel file password<input type="password" autoComplete="current-password" autoFocus value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} /></label>}
    {downloaded && <p role="status" className="kw-notice">Downloaded the updated travel file. Move it onto your flash disk now, and delete it from this computer’s Downloads folder.</p>}
    {saved && !downloaded && !finish && <p role="status" className="kw-notice">Saved to the flash disk.</p>}
    {busy && <p role="status">Working…</p>}
    {error && <p role="alert">{error}</p>}
    <div className="kw-tools">
      {!saved && <button className="kw-primary" disabled={busy || !m || (needPassword && Array.from(password).length < 12)} onClick={() => void save()}>{finish ? 'Save and finish' : 'Save'}</button>}
      {finish && (saved
        ? <button className="kw-primary" disabled={busy} onClick={() => void erase()}>I’ve moved it: erase from this computer</button>
        : <button disabled={busy || !m} onClick={() => { if (window.confirm('Erase the travel documents from this computer without saving? Changes since your last save will be lost.')) void erase(); }}>Erase without saving</button>)}
      <button disabled={busy} onClick={onClose}>{saved && !finish ? 'Done' : 'Cancel'}</button>
    </div>
  </section></div>;
}
