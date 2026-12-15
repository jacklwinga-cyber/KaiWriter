/** KaiStudio project browser (search, folders, previews) and version history. */
import { useEffect, useMemo, useState } from 'react';
import type { Design } from '../../lib/design/model';
import { duplicateProject, listVersions, moveToFolder, projectFolders, saveVersion, searchProjects, type DesignVersion } from '../../lib/design/projects';

const when = (t: number) => new Date(t).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });

export function ProjectsDialog({ designs, currentId, onOpen, onSave, onDelete, onClose }: {
  designs: Design[]; currentId: string;
  onOpen: (d: Design) => void; onSave: (d: Design) => Promise<void>; onDelete: (d: Design) => Promise<void>; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('*');
  const folders = useMemo(() => projectFolders(designs), [designs]);
  const shown = useMemo(() => searchProjects(designs, query, folder), [designs, query, folder]);
  const move = async (d: Design, to: string) => {
    let name = to;
    if (to === '+new') {
      name = (window.prompt('New folder name') ?? '').trim();
      if (!name) return;
    }
    await onSave(moveToFolder(d, name));
  };
  return (
    <div className="kw-ks-dialog" role="dialog" aria-modal="true" aria-label="Projects" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="kw-ks-dialog-head">
        <h3>Projects</h3>
        <input type="search" aria-label="Search projects" placeholder="Search by name, folder or artboard" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        <label className="kw-ds-text">Folder<select value={folder} onChange={(e) => setFolder(e.target.value)}>
          <option value="*">All projects</option><option value="">Not in a folder</option>
          {folders.map((f) => <option key={f} value={f}>{f}</option>)}
        </select></label>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <p className="kw-ds-hint">{shown.length} of {designs.length} project{designs.length === 1 ? '' : 's'} on this device, in this workspace.</p>
      <ul className="kw-ks-projects">
        {shown.map((d) => (
          <li key={d.id} className={d.id === currentId ? 'is-current' : undefined}>
            <button type="button" className="kw-ks-thumb" onClick={() => onOpen(d)} aria-label={`Open ${d.name}`}>
              {d.thumb ? <img src={d.thumb} alt="" /> : <span aria-hidden>No preview yet</span>}
            </button>
            <strong>{d.name}</strong>
            <small>{d.folder ? `${d.folder} · ` : ''}{d.artboards.length} artboard{d.artboards.length === 1 ? '' : 's'} · {when(d.updatedAt)}</small>
            <div className="kw-ds-row">
              <label className="kw-ds-text">Move to<select value={d.folder ?? ''} aria-label={`Folder for ${d.name}`} onChange={(e) => void move(d, e.target.value)}>
                <option value="">No folder</option>
                {folders.map((f) => <option key={f} value={f}>{f}</option>)}
                <option value="+new">New folder…</option>
              </select></label>
              <button type="button" onClick={() => void onSave(duplicateProject(d))}>Duplicate</button>
              <button type="button" disabled={d.id === currentId} title={d.id === currentId ? 'Open another project to delete this one' : undefined} onClick={() => { if (window.confirm(`Delete “${d.name}” from this device? This cannot be undone.`)) void onDelete(d); }}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
      {!shown.length && <p>No projects match.</p>}
    </div>
  );
}

export function VersionsDialog({ design, onRestore, onOpenCopy, onClose }: {
  design: Design; onRestore: (v: DesignVersion) => void; onOpenCopy: (v: DesignVersion) => void; onClose: () => void;
}) {
  const [versions, setVersions] = useState<DesignVersion[] | null>(null);
  const [label, setLabel] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    void listVersions(design.id).then((v) => { if (live) setVersions(v); }).catch(() => { if (live) setVersions([]); });
    return () => { live = false; };
  }, [design.id]);
  const saveNow = async () => {
    try {
      await saveVersion(design, label);
      setLabel(''); setVersions(await listVersions(design.id)); setMsg('Version saved.');
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not save a version.'); }
  };
  return (
    <div className="kw-ks-dialog" role="dialog" aria-modal="true" aria-label="Version history" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="kw-ks-dialog-head">
        <h3>Version history · {design.name}</h3>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <p className="kw-ds-hint">KaiStudio keeps a version automatically every 10 minutes while you edit, and before each restore. The newest 30 are kept; named versions are kept first.</p>
      <div className="kw-ds-row">
        <input aria-label="Version name" placeholder="Name this version (optional)" maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} autoFocus />
        <button type="button" className="kw-ds-primary" onClick={() => void saveNow()}>Save version now</button>
      </div>
      {msg && <p role="status">{msg}</p>}
      {versions === null ? <p>Loading…</p> : !versions.length ? <p>No versions yet.</p> : (
        <ul className="kw-ks-versions">
          {versions.map((v) => (
            <li key={v.id}>
              <span><strong>{v.label}</strong> <small>{when(v.at)}{v.auto ? ' · automatic' : ''} · {v.design.artboards.length} artboard{v.design.artboards.length === 1 ? '' : 's'}</small></span>
              <button type="button" onClick={() => onRestore(v)}>Restore</button>
              <button type="button" onClick={() => onOpenCopy(v)}>Open as copy</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
