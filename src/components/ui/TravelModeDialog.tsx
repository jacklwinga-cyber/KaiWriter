import { useRef, useState } from 'react';
import { useDialogFocus } from './useDialogFocus';
import { downloadBlob } from '../../lib/exportPlainText';
import { openTravelFile, lockWorkspace, writeToHandle, TRAVEL_FILE_NAME, type WritableHandle } from '../../lib/travelMode';
import './WorkspaceTools.css';

type PickerWindow = Window & {
  showOpenFilePicker?: (o: object) => Promise<(WritableHandle & { getFile(): Promise<File> })[]>;
  showSaveFilePicker?: (o: object) => Promise<WritableHandle>;
};
const pickerTypes = [{ description: 'KaiWriter travel file', accept: { 'application/octet-stream': ['.kwbackup'] } }];

interface Props { onClose: () => void }

/** Open a travel file from a flash disk, or make one from this computer's documents. */
export function TravelModeDialog({ onClose }: Props) {
  const [mode, setMode] = useState<'choose' | 'open' | 'create'>('choose');
  const [file, setFile] = useState<{ bytes: Uint8Array<ArrayBuffer>; name: string; handle: WritableHandle | null } | null>(null);
  const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState(''); const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [done, setDone] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useDialogFocus(() => { if (!busy) onClose(); });
  const w = window as PickerWindow;

  const take = async (picked: File, handle: WritableHandle | null) => {
    setFile({ bytes: new Uint8Array(await picked.arrayBuffer()), name: picked.name, handle }); setMode('open'); setError('');
  };
  const chooseFile = async () => {
    setError('');
    if (!w.showOpenFilePicker) { input.current?.click(); return; }
    try {
      const [handle] = await w.showOpenFilePicker({ types: pickerTypes, excludeAcceptAllOption: false, id: 'kaiwriter-travel' });
      // Ask now, while the click still counts, so later saves can go straight back to the flash disk.
      const allowed = handle.requestPermission ? (await handle.requestPermission({ mode: 'readwrite' }).catch(() => 'denied')) === 'granted' : true;
      await take(await handle.getFile(), allowed ? handle : null);
    } catch (e) { if ((e as Error)?.name !== 'AbortError') setError(e instanceof Error ? e.message : String(e)); }
  };

  const unlock = async () => {
    if (!file || busy) return;
    setBusy(true); setError('');
    try {
      await openTravelFile(file.bytes, password, file.name, file.handle);
      setPassword('');
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  const create = async () => {
    if (busy) return;
    if (Array.from(password).length < 12 || password !== confirm || !ack) { setError('Use at least 12 characters, type the same password twice and tick the warning.'); return; }
    setBusy(true); setError('');
    try {
      let handle: WritableHandle | null = null;
      if (w.showSaveFilePicker) {
        try { handle = await w.showSaveFilePicker({ suggestedName: TRAVEL_FILE_NAME, types: pickerTypes, id: 'kaiwriter-travel' }); }
        catch (e) { if ((e as Error)?.name === 'AbortError') { setBusy(false); return; } throw e; }
      }
      const bytes = await lockWorkspace(password);
      if (handle) { await writeToHandle(handle, bytes); setDone(`Saved “${handle.name}”. Keep the flash disk and the password apart.`); }
      else if (await downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), TRAVEL_FILE_NAME)) setDone(`Downloaded “${TRAVEL_FILE_NAME}”. Move it onto your flash disk, then delete the downloaded copy.`);
      else { setBusy(false); return; }
      setPassword(''); setConfirm('');
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  return <div className="kw-overlay"><section className="kw-dialog kw-travel" role="dialog" aria-modal="true" aria-labelledby="travel-title">
    <header><h2 id="travel-title">Travel mode</h2><button disabled={busy} onClick={onClose} aria-label="Close travel mode">×</button></header>
    <input ref={input} type="file" accept=".kwbackup" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void take(f, null); }} />
    {mode === 'choose' && <>
      <p>Carry your documents on a flash disk in one password-locked file, and work on them on any computer through this website. Nothing stays on the other computer when you finish.</p>
      <div className="kw-travel-choices">
        <button className="kw-primary" onClick={() => void chooseFile()}><strong>Open a travel file</strong><span>Plug in your flash disk and choose its KaiWriter travel file.</span></button>
        <button onClick={() => { setMode('create'); setError(''); }}><strong>Make a travel file</strong><span>Lock this computer’s documents into a file for your flash disk.</span></button>
      </div>
    </>}
    {mode === 'open' && file && <>
      <p>Unlock <strong>{file.name}</strong>. Its documents open in a separate travel workspace; this computer’s own documents stay hidden and untouched.</p>
      <label className="kw-field">Travel file password<input type="password" autoComplete="current-password" value={password} disabled={busy} autoFocus onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && password) void unlock(); }} /></label>
      {!file.handle && <p className="kw-muted">This browser can’t save straight back to the flash disk. When you save, KaiWriter downloads the updated file; move it onto the flash disk in place of the old one.</p>}
    </>}
    {mode === 'create' && !done && <>
      <p>Everything in this workspace (documents, history, folders, business details, calendar, fonts and designs) is locked with your password on this device and saved as one file.</p>
      <label className="kw-field">Travel file password<input type="password" autoComplete="new-password" value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} /></label>
      <label className="kw-field">Type it again<input type="password" autoComplete="new-password" value={confirm} disabled={busy} onChange={(e) => setConfirm(e.target.value)} /></label>
      <label><input type="checkbox" checked={ack} disabled={busy} onChange={(e) => setAck(e.target.checked)} /> I understand that no one can open this file without the password, and a forgotten password can’t be recovered.</label>
      <p className="kw-muted">Keep a second copy of the file somewhere safe: flash disks can fail or get lost. Without the password the file is unreadable (AES-256).</p>
    </>}
    {busy && <p role="status">{mode === 'open' ? 'Unlocking…' : 'Locking and checking…'}</p>}
    {error && <p role="alert">{error}</p>}
    {done && <p role="status" className="kw-notice">{done}</p>}
    <div className="kw-tools">
      {mode === 'open' && <button className="kw-primary" disabled={busy || !password} onClick={() => void unlock()}>Unlock and open</button>}
      {mode === 'create' && !done && <button className="kw-primary" disabled={busy} onClick={() => void create()}>{w.showSaveFilePicker ? 'Save to flash disk…' : 'Download travel file'}</button>}
      {mode !== 'choose' && !done && <button disabled={busy} onClick={() => { setMode('choose'); setFile(null); setPassword(''); setConfirm(''); setError(''); }}>Back</button>}
      <button disabled={busy} onClick={onClose}>{done ? 'Done' : 'Cancel'}</button>
    </div>
  </section></div>;
}
