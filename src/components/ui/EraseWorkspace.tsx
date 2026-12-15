import { useState } from 'react';
import { eraseWorkspaceData } from '../../lib/workspaceErase';
import { LOCAL_WORKSPACE_KEY } from '../../lib/deploymentMode';

/**
 * "Delete this workspace from this device": a deliberate, typed confirmation, a reminder to back
 * up first, and a clear statement of what is and is not removed.
 */
export function EraseWorkspace({ scope }: { scope: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const cloud = scope.startsWith('cloud:');
  const erase = async () => {
    setBusy(true); setMessage('');
    try {
      const r = await eraseWorkspaceData(scope);
      setMessage(`Deleted from this device: ${r.databases} databases, ${r.settings} settings, ${r.recoveryCopies} recovery copies, ${r.checkpoints} checkpoints and ${r.imports} cached imports. Reloading…`);
      try { if (scope !== 'guest') localStorage.setItem(LOCAL_WORKSPACE_KEY, 'guest'); } catch { /* reload still clears the session */ }
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      setBusy(false);
      setMessage(`Nothing was deleted for that part: ${err instanceof Error ? err.message : 'device storage refused.'} Try again.`);
    }
  };
  if (!open) return <div className="kw-tools"><button type="button" onClick={() => setOpen(true)}>Delete this workspace from this device…</button></div>;
  return (
    <section aria-label="Delete this workspace from this device" style={{ border: '1px solid var(--danger, #b42318)', borderRadius: 8, padding: 12, margin: '8px 0' }}>
      <p><strong>This permanently deletes, from this device only:</strong> every document, version, comment and folder in this workspace, its brand profiles, designs and printer profiles, crash-recovery copies, encrypted checkpoints, cached imports, signatures, dictionary and writing settings.</p>
      <p>{cloud ? 'Copies in your cloud account are not deleted.' : 'There is no copy anywhere else unless you exported a backup.'} Other workspaces and device settings such as the theme are kept. Export a backup first if you might need anything.</p>
      <label>Type DELETE to confirm{' '}
        <input aria-label="Type DELETE to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-proofreading="off" />
      </label>
      <div className="kw-tools">
        <button type="button" disabled={typed !== 'DELETE' || busy} onClick={() => void erase()} style={{ color: 'var(--danger, #b42318)' }}>{busy ? 'Deleting…' : 'Delete permanently'}</button>
        <button type="button" disabled={busy} onClick={() => { setOpen(false); setTyped(''); setMessage(''); }}>Cancel</button>
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
