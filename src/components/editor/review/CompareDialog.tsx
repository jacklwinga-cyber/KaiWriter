/**
 * Review ▸ Compare: Compare (this document with a saved version, another
 * document or a file, shown as tracked changes) and Combine (another copy's
 * changes added to this document's). The result opens as a new document;
 * nothing existing is changed.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import type { PageSetup } from '../../../lib/pageSetup';

type Mode = 'compare' | 'combine';
type Source = { kind: 'version' | 'document'; id: string } | { kind: 'file'; file: File };
interface Choice { id: string; label: string }

interface CompareDialogProps {
  documentId: string;
  documentName: string;
  /** The current document, as editor state JSON. */
  getContent: () => string;
  pageSetup?: PageSetup;
  author: string;
  isPro: boolean;
  onRequestUpgrade?: () => void;
  onClose: () => void;
}

export function CompareDialog({ documentId, documentName, getContent, pageSetup, author, isPro, onRequestUpgrade, onClose }: CompareDialogProps) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('compare');
  const [versions, setVersions] = useState<Choice[]>([]);
  const [documents, setDocuments] = useState<Choice[]>([]);
  const [pick, setPick] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [otherIsOriginal, setOtherIsOriginal] = useState(true);
  const [label, setLabel] = useState(author);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; name: string; changes: number; notices: string[] } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const [{ listVersions }, { listDocuments }] = await Promise.all([import('../../../lib/versionStore'), import('../../../lib/documentStore')]);
      const [vs, ds] = await Promise.all([isPro ? listVersions(documentId) : Promise.resolve([]), listDocuments()]);
      if (!live) return;
      setVersions(vs.map((v) => ({ id: v.id, label: `${new Date(v.createdAt).toLocaleString()} · ${v.source === 'manual' ? 'Manual' : 'Auto'}` })));
      setDocuments(ds.filter((d) => d.id !== documentId && !d.deletedAt).map((d) => ({ id: d.id, label: d.name || 'Untitled' })));
    })();
    return () => { live = false; };
  }, [documentId, isPro]);

  const source: Source | null = file ? { kind: 'file', file } : pick.startsWith('v:') ? { kind: 'version', id: pick.slice(2) } : pick.startsWith('d:') ? { kind: 'document', id: pick.slice(2) } : null;
  const otherName = file?.name ?? (pick.startsWith('v:') ? 'saved version' : documents.find((d) => `d:${d.id}` === pick)?.label ?? '');

  const run = async () => {
    if (!source) return;
    setBusy(true);
    setError(null);
    try {
      const store = await import('../../../lib/documentStore');
      if (!isPro) {
        const { FREE_DOCUMENT_LIMIT } = await import('../../../lib/stripe');
        if ((await store.countDocuments()) >= FREE_DOCUMENT_LIMIT) {
          setError(`The result opens as a new document, and the free plan allows ${FREE_DOCUMENT_LIMIT}. Upgrade to Pro, or move a document to Trash, to compare.`);
          return;
        }
      }
      let other: string;
      if (source.kind === 'file') {
        const { importDocumentFile } = await import('../../../lib/importDocument');
        other = (await importDocumentFile(source.file)).content;
      } else if (source.kind === 'version') {
        const { listVersions } = await import('../../../lib/versionStore');
        const version = (await listVersions(documentId)).find((v) => v.id === source.id);
        if (!version) throw new Error('That version is no longer saved.');
        other = version.content;
      } else {
        const doc = await store.getDocument(source.id);
        if (!doc) throw new Error('That document is no longer available.');
        other = doc.content;
      }
      const current = getContent();
      const { compareDocuments, commentMarkIds, remapCommentMarks } = await import('../../../lib/compareDocuments');
      const options = { author: label.trim() || 'Unknown', date: Date.now() };
      const useOther = mode === 'compare' && (source.kind === 'version' || otherIsOriginal);
      const result = mode === 'combine'
        ? compareDocuments(current, other, { ...options, mode: 'combine' })
        : useOther ? compareDocuments(other, current, options) : compareDocuments(current, other, options);
      const { createDocumentId } = await import('../../../lib/ids');
      const id = createDocumentId();
      const name = `${mode === 'combine' ? 'Combined' : 'Comparison'}: ${documentName || 'Untitled'}`;
      let content = result.content;
      const { listComments, replaceCommentsForDocument } = await import('../../../lib/commentStore');
      let comments: Awaited<ReturnType<typeof listComments>> = [];
      let ids = new Map<string, string>();
      if (mode === 'combine') {
        // This document's comments come along, under new ids.
        const used = commentMarkIds(content);
        comments = (await listComments(documentId)).filter((c) => used.has(c.parentId ?? c.id));
        ids = new Map(comments.map((c) => [c.id, crypto.randomUUID()]));
        if (comments.length) content = remapCommentMarks(content, ids);
      }
      await store.saveDocument({ id, name, content, lastModified: Date.now(), ...(pageSetup ? { pageSetup } : {}) });
      if (comments.length) {
        await replaceCommentsForDocument(id, comments.map((c) => ({ ...c, id: ids.get(c.id)!, documentId: id, parentId: c.parentId ? ids.get(c.parentId) ?? null : null })));
      }
      setDone({ id, name, changes: result.changes, notices: result.notices });
    } catch (err) {
      const { UnsupportedFileError } = await import('../../../lib/importDocument');
      setError(err instanceof UnsupportedFileError || (err instanceof Error && /no longer/.test(err.message)) ? (err as Error).message : 'Couldn’t compare these documents. The file may be damaged or password-protected.');
      if (!(err instanceof UnsupportedFileError)) console.error('[KaiWriter] compare failed:', err);
    } finally {
      setBusy(false);
    }
  };

  const field: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13, width: '100%', boxSizing: 'border-box' };
  const button: React.CSSProperties = { padding: '7px 14px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 13 };
  const primary: React.CSSProperties = { ...button, background: 'var(--brand-primary)', color: '#fff', border: 'none' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div role="dialog" aria-label="Compare documents" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        style={{ width: 'min(500px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 64px)', overflow: 'auto', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{done ? 'Ready' : 'Compare documents'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={18} /></button>
        </div>

        {done ? (
          <>
            <p style={{ margin: '0 0 8px' }}>
              “{done.name}” was created with {done.changes === 0 ? 'no differences' : `${done.changes} tracked change${done.changes === 1 ? '' : 's'}`}.
              {' '}Review them with Accept and Reject. “{documentName || 'Untitled'}” is unchanged.
            </p>
            {done.notices.length > 0 && (
              <ul style={{ margin: '0 0 8px', paddingLeft: 18, color: 'var(--text-secondary)' }}>
                {done.notices.map((n) => <li key={n}>{n}</li>)}
              </ul>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
              <button type="button" style={button} onClick={onClose}>Stay here</button>
              <button type="button" style={primary} autoFocus onClick={() => { onClose(); navigate(`/doc/${done.id}`); }}>Open it</button>
            </div>
          </>
        ) : (
          <>
            <div role="radiogroup" aria-label="Compare or combine" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
                <input type="radio" name="kw-compare-mode" checked={mode === 'compare'} onChange={() => setMode('compare')} style={{ marginTop: 2 }} />
                <span><strong>Compare</strong>: show the differences between two versions as tracked changes.</span>
              </label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
                <input type="radio" name="kw-compare-mode" checked={mode === 'combine'} onChange={() => { setMode('combine'); if (pick.startsWith('v:')) setPick(''); }} style={{ marginTop: 2 }} />
                <span><strong>Combine</strong>: add another reviser’s copy to this document, keeping this document’s tracked changes and comments.</span>
              </label>
            </div>

            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }} htmlFor="kw-compare-source">{mode === 'compare' ? 'Compare “' + (documentName || 'Untitled') + '” with' : 'Reviser’s copy'}</label>
            <select id="kw-compare-source" value={file ? 'file' : pick} style={field}
              onChange={(e) => { const v = e.target.value; if (v === 'file') { fileInput.current?.click(); return; } setFile(null); setPick(v); }}>
              <option value="">Choose…</option>
              {mode === 'compare' && versions.length > 0 && (
                <optgroup label="Saved versions of this document">
                  {versions.map((v) => <option key={v.id} value={`v:${v.id}`}>{v.label}</option>)}
                </optgroup>
              )}
              {documents.length > 0 && (
                <optgroup label="Other documents">
                  {documents.map((d) => <option key={d.id} value={`d:${d.id}`}>{d.label}</option>)}
                </optgroup>
              )}
              <option value="file">{file ? `File: ${file.name}` : 'A file on this device (Word, text, HTML)…'}</option>
            </select>
            <input ref={fileInput} type="file" accept=".docx,.txt,.text,.md,.markdown,.html,.htm" style={{ display: 'none' }}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setFile(f); setPick(''); } }} />
            {mode === 'compare' && !isPro && (
              <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)' }}>Comparing with saved versions needs version history (Pro).</p>
            )}

            {mode === 'compare' && source && source.kind !== 'version' && (
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, cursor: 'pointer' }}>
                <input type="checkbox" checked={otherIsOriginal} onChange={(e) => setOtherIsOriginal(e.target.checked)} />
                <span>“{otherName}” is the older version (this document is the revision)</span>
              </label>
            )}

            <label style={{ display: 'block', margin: '12px 0 4px', fontWeight: 600 }} htmlFor="kw-compare-author">Label changes with</label>
            <input id="kw-compare-author" value={label} onChange={(e) => setLabel(e.target.value)} style={field} />

            <p style={{ margin: '12px 0 0', color: 'var(--text-secondary)' }}>
              The result opens as a new document. Comparing happens on this device; nothing is sent anywhere.
            </p>
            {error && (
              <p role="alert" style={{ margin: '8px 0 0', color: '#d14343' }}>
                {error}{' '}
                {/free plan/.test(error) && onRequestUpgrade && <button type="button" style={{ ...button, padding: '2px 8px' }} onClick={onRequestUpgrade}>Upgrade</button>}
              </p>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button type="button" style={button} onClick={onClose}>Cancel</button>
              <button type="button" style={primary} disabled={!source || busy} onClick={() => void run()}>
                {busy ? 'Working…' : mode === 'compare' ? 'Compare' : 'Combine'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
