/** Save the thesaurus and dictionary on this device, so look-ups work with no connection. */
import { useCallback, useEffect, useState } from 'react';
import { megabytes, offlineLexiconFiles, offlineLexiconStatus, saveLexiconOffline, type OfflineLexiconStatus } from '../../lib/offlineLexicon';

export function OfflineLexiconPanel({ compact = false }: { compact?: boolean }) {
  const [files, setFiles] = useState<{ path: string; bytes: number }[] | null>(null);
  const [status, setStatus] = useState<OfflineLexiconStatus | null>(null);
  const [progress, setProgress] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async (list: { path: string; bytes: number }[]) => setStatus(await offlineLexiconStatus(list)), []);
  useEffect(() => {
    let live = true;
    offlineLexiconFiles().then((list) => { if (live) { setFiles(list); void refresh(list); } }).catch(() => { if (live) setProgress('Connect once to see how much of the dictionary is saved on this device.'); });
    return () => { live = false; };
  }, [refresh]);
  const offlineCopy = typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller;
  const save = async () => {
    if (!files) return;
    setBusy(true); setProgress('Saving…');
    try {
      await saveLexiconOffline(files, (done, total) => setProgress(`Saving… ${done} of ${total} files`));
      setProgress('Saved. The thesaurus and dictionary now work with no connection.');
    } catch (error) {
      setProgress(`${error instanceof Error ? error.message : 'Saving stopped.'} What was saved is kept; try again when you are connected.`);
    } finally { setBusy(false); await refresh(files); }
  };
  const all = status && status.saved === status.total && status.total > 0;
  return (
    <div role="group" aria-label="Thesaurus and dictionary offline" style={{ fontSize: compact ? 11 : 12, margin: '8px 0' }}>
      {!compact && <strong style={{ display: 'block' }}>Thesaurus and dictionary offline</strong>}
      {status && <div>{all ? `Saved on this device (${megabytes(status.bytes)}).` : `${status.saved} of ${status.total} files saved on this device. The rest download when first used, or all at once here.`}</div>}
      {status && !all && (offlineCopy
        ? <button type="button" disabled={busy || !files} onClick={() => void save()} style={{ marginTop: 4 }}>Save for offline use ({megabytes(status.bytes - status.savedBytes)})</button>
        : <div>Offline saving starts after KaiWriter has been opened once with a connection and reloaded.</div>)}
      <div aria-live="polite">{progress}</div>
    </div>
  );
}
