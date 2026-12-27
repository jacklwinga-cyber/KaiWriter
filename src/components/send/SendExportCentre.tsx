/**
 * Send & Export Centre: choose what to send (the document as PDF or Word, its
 * pictures one by one, in one PDF or in a ZIP), prepare the files, check each
 * one opens, preview them, rename them, then share, download or start an email.
 *
 * Wording matters here. "Prepared" means the file exists in this window.
 * "Download started" means the browser was asked to save it. "Share menu
 * opened" means the device's share menu took the files. An email draft opened
 * from here never carries attachments. KaiWriter never says a file was sent:
 * only the person's own mail app can do that.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { $getRoot, type LexicalEditor } from 'lexical';
import { Check, Download, Eye, FileArchive, FileText, Image as ImageIcon, Mail, RotateCcw, Share2, Trash2, X, AlertTriangle } from 'lucide-react';
import {
  checkFile, collectDocumentPictures, compressPicture, emailDraftLink, EMAIL_LIMIT_BYTES, extensionForType, formatSize,
  pictureBlob, picturesToPdf, QUALITY, safeFileName, uniqueNames, zipFiles, type FileCheck, type PictureQuality,
} from '../../lib/sendExport/attachments';
import { parsePageRange } from '../../lib/pageRange';
import { unfilledPlaceholders } from '../../lib/placeholders';
import { downloadBlob } from '../../lib/exportPlainText';
import { shareFiles, canShareFiles } from '../../lib/sendExport/shareFiles';
import styles from './SendExportCentre.module.css';

type PictureMode = 'separate' | 'pdf' | 'zip';
type Kind = 'pdf' | 'docx' | 'picture' | 'pictures-pdf' | 'zip';
type Delivery = 'prepared' | 'download-started' | 'saved' | 'shared';

interface Prepared {
  id: string;
  kind: Kind;
  file: File;
  check: FileCheck;
  delivery: Delivery;
}

interface Props {
  editor: LexicalEditor;
  documentName: string;
  /** The whole document as a PDF, made from the editor as it is now. */
  makePdf: () => Promise<Blob>;
  /** The whole document as a Word file, made from the editor as it is now. */
  makeDocx: () => Promise<Blob>;
  onClose: () => void;
}

const KIND_LABEL: Record<Kind, string> = { pdf: 'PDF document', docx: 'Word document', picture: 'Picture', 'pictures-pdf': 'Pictures in one PDF', zip: 'ZIP archive' };
const DELIVERY_LABEL: Record<Delivery, string> = { prepared: 'Prepared', 'download-started': 'Download started', saved: 'Saved', shared: 'Given to the share menu' };

const cancelled = () => new DOMException('Cancelled', 'AbortError');
const isCancel = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

export function SendExportCentre({ editor, documentName, makePdf, makeDocx, onClose }: Props) {
  const pictures = useMemo(() => collectDocumentPictures(editor.getEditorState().toJSON()), [editor]);
  const [includePdf, setIncludePdf] = useState(true);
  const [includeDocx, setIncludeDocx] = useState(false);
  const [includePictures, setIncludePictures] = useState(false);
  const [pageChoice, setPageChoice] = useState<'all' | 'range'>('all');
  const [pageRange, setPageRange] = useState('');
  const [pictureMode, setPictureMode] = useState<PictureMode>('separate');
  const [quality, setQuality] = useState<PictureQuality>('medium');
  const [chosen, setChosen] = useState<Set<number>>(() => new Set(pictures.map(p => p.index)));
  const [packAsZip, setPackAsZip] = useState(false);
  const [baseName, setBaseName] = useState(documentName.replace(/\.[a-z0-9]{2,5}$/i, '') || 'Document');
  const [files, setFiles] = useState<Prepared[]>([]);
  const [progress, setProgress] = useState<{ step: string; done: number; total: number } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [stale, setStale] = useState(false);
  const [gaps, setGaps] = useState(() => editor.getEditorState().read(() => unfilledPlaceholders($getRoot().getTextContent())));
  const [preview, setPreview] = useState<{ id: string; urls: string[]; note?: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const preparedState = useRef<string>('');
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => { dialogRef.current?.focus(); }, []);
  useEffect(() => () => abortRef.current?.abort(), []);
  // Files must hold the latest version: any edit after preparing makes them out of date.
  useEffect(() => editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
    if (dirtyElements.size || dirtyLeaves.size) setGaps(editorState.read(() => unfilledPlaceholders($getRoot().getTextContent())));
    if (!preparedState.current || (!dirtyElements.size && !dirtyLeaves.size)) return;
    if (JSON.stringify(editorState.toJSON()) !== preparedState.current) setStale(true);
  }), [editor]);
  useEffect(() => () => { preview?.urls.forEach(url => URL.revokeObjectURL(url)); }, [preview]);

  const busy = progress !== null;
  const nothingChosen = !includePdf && !includeDocx && !(includePictures && chosen.size);
  const totalSize = files.reduce((sum, f) => sum + f.file.size, 0);
  const allOk = files.length > 0 && files.every(f => f.check.ok);
  const ready = allOk && !stale && !busy;

  const prepare = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const signal = controller.signal;
    const failures: string[] = [];
    setProblems([]);
    setStatus('');
    setStale(false);
    setPreview(null);
    const state = JSON.stringify(editor.getEditorState().toJSON());
    const chosenPictures = includePictures ? pictures.filter(p => chosen.has(p.index)) : [];
    const steps = (includePdf ? 1 : 0) + (includeDocx ? 1 : 0) + chosenPictures.length + (pictureMode !== 'separate' && chosenPictures.length ? 1 : 0) + (packAsZip ? 1 : 0) + 1;
    let done = 0;
    const step = (label: string) => { if (signal.aborted) throw cancelled(); setProgress({ step: label, done: done++, total: steps }); };
    const out: { kind: Kind; blob: Blob; name: string }[] = [];
    const base = baseName.trim() || 'Document';
    try {
      if (includePdf) {
        step('Making the PDF…');
        try {
          let pdf = await makePdf();
          if (signal.aborted) throw cancelled();
          if (pageChoice === 'range') {
            const { PDFDocument } = await import('pdf-lib');
            const total = (await PDFDocument.load(await pdf.arrayBuffer(), { updateMetadata: false })).getPageCount();
            const parsed = parsePageRange(pageRange, total);
            if ('error' in parsed) throw new Error(parsed.error);
            const { selectPdfPages } = await import('../../lib/pdfPreview');
            pdf = await selectPdfPages(pdf, parsed.pages);
          }
          out.push({ kind: 'pdf', blob: pdf, name: safeFileName(base, 'pdf') });
        } catch (error) { if (isCancel(error)) throw error; failures.push(`PDF: ${error instanceof Error ? error.message : 'could not be made.'}`); }
      }
      if (includeDocx) {
        step('Making the Word document…');
        try { out.push({ kind: 'docx', blob: await makeDocx(), name: safeFileName(base, 'docx') }); }
        catch (error) { if (isCancel(error)) throw error; failures.push(`Word: ${error instanceof Error ? error.message : 'could not be made.'}`); }
      }
      const pictureFiles: { blob: Blob; name: string; caption: string }[] = [];
      for (const picture of chosenPictures) {
        step(`Preparing picture ${picture.index} of ${pictures.length}…`);
        try {
          const original = await pictureBlob(picture.src);
          // A PDF can hold only JPEG and PNG, so pictures for one PDF are always re-encoded.
          const blob = pictureMode === 'pdf' && quality === 'original' && !/jpe?g|png/i.test(original.type)
            ? await compressPicture(original, 'high', signal)
            : await compressPicture(original, quality, signal);
          const label = picture.caption || picture.altText || `Picture ${picture.index}`;
          pictureFiles.push({ blob, name: safeFileName(`${base} - ${label}`.slice(0, 100), extensionForType(blob.type)), caption: picture.caption });
        } catch (error) { if (isCancel(error)) throw error; failures.push(`Picture ${picture.index}: ${error instanceof Error ? error.message : 'could not be read.'} It was not included.`); }
      }
      if (pictureFiles.length) {
        const names = uniqueNames(pictureFiles.map(p => p.name));
        if (pictureMode === 'separate') pictureFiles.forEach((p, i) => out.push({ kind: 'picture', blob: p.blob, name: names[i] }));
        else if (pictureMode === 'pdf') {
          step('Putting the pictures in one PDF…');
          const parts = await Promise.all(pictureFiles.map(async p => ({ bytes: new Uint8Array(await p.blob.arrayBuffer()), type: p.blob.type, caption: p.caption })));
          out.push({ kind: 'pictures-pdf', blob: await picturesToPdf(parts, `${base} – pictures`, signal), name: safeFileName(`${base} - pictures`, 'pdf') });
        } else {
          step('Packing the pictures into a ZIP…');
          const zip = await zipFiles(pictureFiles.map((p, i) => new File([p.blob], names[i], { type: p.blob.type })));
          out.push({ kind: 'zip', blob: zip, name: safeFileName(`${base} - pictures`, 'zip') });
        }
      }
      let finalFiles = out;
      if (packAsZip && out.length) {
        step('Packing everything into one ZIP…');
        const names = uniqueNames(out.map(o => o.name));
        const zip = await zipFiles(out.map((o, i) => new File([o.blob], names[i], { type: o.blob.type })));
        finalFiles = [{ kind: 'zip', blob: zip, name: safeFileName(base, 'zip') }];
      }
      step('Checking every file opens…');
      const names = uniqueNames(finalFiles.map(f => f.name));
      const prepared: Prepared[] = [];
      for (let i = 0; i < finalFiles.length; i++) {
        if (signal.aborted) throw cancelled();
        const file = new File([finalFiles[i].blob], names[i], { type: finalFiles[i].blob.type || 'application/octet-stream' });
        const check = await checkFile(file, readPictureSize);
        if (!check.ok) failures.push(`${file.name}: ${check.error}`);
        prepared.push({ id: crypto.randomUUID(), kind: finalFiles[i].kind, file, check, delivery: 'prepared' });
      }
      preparedState.current = state;
      setStale(JSON.stringify(editor.getEditorState().toJSON()) !== state);
      setFiles(prepared);
      setProblems(failures);
      setStatus(prepared.length ? `${prepared.length} file${prepared.length === 1 ? '' : 's'} prepared and checked. Nothing has been sent.` : 'No files could be prepared.');
    } catch (error) {
      if (isCancel(error)) setStatus('Preparing was cancelled. No files were kept.');
      else setStatus(error instanceof Error ? error.message : 'The files could not be prepared.');
      setProblems(failures);
    } finally {
      if (abortRef.current === controller) { abortRef.current = null; setProgress(null); }
    }
  };

  const rename = (id: string, name: string) => {
    setFiles(list => list.map(item => {
      if (item.id !== id) return item;
      const ext = item.file.name.split('.').pop() ?? '';
      const wanted = safeFileName(name, ext);
      const unique = uniqueNames([...list.filter(other => other.id !== id).map(other => other.file.name), wanted]).at(-1) ?? wanted;
      return { ...item, file: new File([item.file], unique, { type: item.file.type }), delivery: 'prepared' };
    }));
  };

  const remove = (id: string) => setFiles(list => list.filter(item => item.id !== id));

  const showPreview = async (item: Prepared) => {
    if (preview?.id === item.id) { setPreview(null); return; }
    if (item.kind === 'picture') { setPreview({ id: item.id, urls: [URL.createObjectURL(item.file)] }); return; }
    if (item.kind === 'pdf' || item.kind === 'pictures-pdf') {
      setPreview({ id: item.id, urls: [], note: 'Drawing the first pages…' });
      try {
        const lib = await import('../../lib/pdfPreview');
        const doc = await lib.openPdf(item.file);
        const urls: string[] = [];
        for (let page = 1; page <= Math.min(3, doc.numPages); page++) urls.push((await lib.renderPage(doc, page, 0.6)).url);
        const more = doc.numPages > 3 ? `Showing 3 of ${doc.numPages} pages.` : undefined;
        void doc.destroy();
        setPreview({ id: item.id, urls, note: more });
      } catch { setPreview({ id: item.id, urls: [], note: 'This preview could not be drawn. The file itself passed its check.' }); }
      return;
    }
    if (item.kind === 'zip') {
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(item.file);
      setPreview({ id: item.id, urls: [], note: `Contains: ${Object.values(zip.files).filter(f => !f.dir).map(f => f.name).join(', ')}` });
      return;
    }
    setPreview({ id: item.id, urls: [], note: 'A Word document with the text, tables, pictures, links and captions as they are now. Open it in Word, Pages or Google Docs to see it.' });
  };

  const download = async (items: Prepared[]) => {
    let started = 0;
    for (const item of items) {
      // Several downloads at once are blocked by some browsers; space them out.
      if (started) await new Promise(r => setTimeout(r, 400));
      const ok = await downloadBlob(item.file, item.file.name);
      if (ok) { started++; setFiles(list => list.map(f => (f.id === item.id ? { ...f, delivery: isDesktopApp() ? 'saved' : 'download-started' } : f))); }
    }
    setStatus(started
      ? (isDesktopApp() ? `${started} file${started === 1 ? '' : 's'} saved.` : `Download started for ${started} file${started === 1 ? '' : 's'}. Check your Downloads folder before attaching them.`)
      : 'Saving was cancelled.');
  };

  const share = () => {
    // Called straight from the click, so the device keeps the permission to open its share menu.
    void shareFiles(files.map(f => f.file), baseName).then(result => {
      if (result === 'shared') {
        setFiles(list => list.map(f => ({ ...f, delivery: 'shared' })));
        setStatus('The share menu took the files. Finish in the app you chose: KaiWriter cannot see whether it was sent.');
      } else if (result === 'cancelled') setStatus('Sharing was cancelled. Nothing was sent.');
      else setStatus('This device cannot share these files directly. Download them, then attach them to your email.');
    }).catch(error => setStatus(error instanceof Error ? error.message : 'The share menu could not be opened.'));
  };

  const emailDraft = () => {
    window.location.href = emailDraftLink(baseName, files.map(f => f.file.name));
    setStatus('An email draft was opened in your mail app without attachments. Attach the downloaded files there before sending.');
  };

  const shareAvailable = files.length > 0 && canShareFiles(files.map(f => f.file));
  const oversize = totalSize > EMAIL_LIMIT_BYTES;

  return createPortal(
    <div className="kw-overlay" onKeyDown={event => { if (event.key === 'Escape' && !busy) onClose(); }}>
      <section ref={dialogRef} tabIndex={-1} className={`kw-dialog ${styles.centre}`} role="dialog" aria-modal="true" aria-labelledby="send-centre-title">
        <header>
          <div>
            <h2 id="send-centre-title">Send &amp; Export</h2>
            <p className="kw-muted" style={{ margin: '4px 0 0' }}>Prepare files to attach to an email or share. Nothing is sent from here without your say.</p>
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Close Send & Export"><X size={18} /></button>
        </header>

        {gaps.total > 0 && (
          <div className={styles.warning} role="alert" aria-label="Parts still to fill in">
            <p><AlertTriangle size={16} aria-hidden /> {gaps.total === 1 ? 'One part' : `${gaps.total} parts`} in [brackets] still need{gaps.total === 1 ? 's' : ''} your words before you send this:</p>
            <ul>{gaps.distinct.slice(0, 6).map(g => <li key={g}>{g}</li>)}{gaps.distinct.length > 6 && <li>and {gaps.distinct.length - 6} more</li>}</ul>
          </div>
        )}

        <fieldset className={styles.group} disabled={busy}>
          <legend>What to include</legend>
          <label className={styles.option}><input type="checkbox" checked={includePdf} onChange={e => setIncludePdf(e.target.checked)} /><FileText size={18} aria-hidden /> <span><strong>Document as PDF</strong><small>Looks the same on every device. Best for sending.</small></span></label>
          {includePdf && (
            <div className={styles.sub} role="radiogroup" aria-label="PDF pages">
              <label><input type="radio" name="send-pages" checked={pageChoice === 'all'} onChange={() => setPageChoice('all')} /> All pages</label>
              <label><input type="radio" name="send-pages" checked={pageChoice === 'range'} onChange={() => setPageChoice('range')} /> Pages</label>
              <input aria-label="Pages to include" placeholder="e.g. 1-3, 5" value={pageRange} onFocus={() => setPageChoice('range')} onChange={e => { setPageRange(e.target.value); setPageChoice('range'); }} />
            </div>
          )}
          <label className={styles.option}><input type="checkbox" checked={includeDocx} onChange={e => setIncludeDocx(e.target.checked)} /><FileText size={18} aria-hidden /> <span><strong>Document as Word (.docx)</strong><small>For people who need to edit it.</small></span></label>
          <label className={styles.option}><input type="checkbox" checked={includePictures} disabled={!pictures.length} onChange={e => setIncludePictures(e.target.checked)} /><ImageIcon size={18} aria-hidden /> <span><strong>Pictures from the document</strong><small>{pictures.length ? `${pictures.length} picture${pictures.length === 1 ? '' : 's'} found.` : 'This document has no pictures.'}</small></span></label>
          {includePictures && pictures.length > 0 && (
            <div className={styles.sub}>
              <div className={styles.row}>
                <label>Send them <select value={pictureMode} onChange={e => setPictureMode(e.target.value as PictureMode)}>
                  <option value="separate">as separate pictures</option>
                  <option value="pdf">together in one PDF</option>
                  <option value="zip">together in a ZIP</option>
                </select></label>
                <label>Size <select value={quality} onChange={e => setQuality(e.target.value as PictureQuality)}>
                  {(Object.keys(QUALITY) as PictureQuality[]).map(q => <option key={q} value={q}>{QUALITY[q].label}</option>)}
                </select></label>
              </div>
              <div className={styles.thumbs} role="group" aria-label="Pictures to include">
                {pictures.map(p => (
                  <label key={p.index} className={styles.thumb} title={p.caption || p.altText || `Picture ${p.index}`}>
                    <input type="checkbox" checked={chosen.has(p.index)} onChange={e => setChosen(set => { const next = new Set(set); if (e.target.checked) next.add(p.index); else next.delete(p.index); return next; })} />
                    <img src={p.src} alt={p.altText || `Picture ${p.index}`} loading="lazy" />
                    <span>{p.index}</span>
                  </label>
                ))}
              </div>
              <div className={styles.row}>
                <button type="button" onClick={() => setChosen(new Set(pictures.map(p => p.index)))}>Select all</button>
                <button type="button" onClick={() => setChosen(new Set())}>Select none</button>
                <span className="kw-muted">{chosen.size} of {pictures.length} chosen</span>
              </div>
            </div>
          )}
        </fieldset>

        <fieldset className={styles.group} disabled={busy}>
          <legend>Files</legend>
          <div className={styles.row}>
            <label className={styles.grow}>File name <input value={baseName} onChange={e => setBaseName(e.target.value)} aria-label="File name" /></label>
            <label className={styles.inline}><input type="checkbox" checked={packAsZip} onChange={e => setPackAsZip(e.target.checked)} /> <FileArchive size={16} aria-hidden /> Put everything in one ZIP</label>
          </div>
        </fieldset>

        <div className={styles.row}>
          <button className="kw-primary" disabled={busy || nothingChosen} onClick={() => void prepare()}>{files.length ? 'Prepare again' : 'Prepare files'}</button>
          {busy && <button onClick={() => abortRef.current?.abort()}>Cancel</button>}
        </div>

        {progress && (
          <div className={styles.progress} role="status" aria-live="polite">
            <progress max={progress.total} value={progress.done} aria-label="Preparing files" />
            <span>{progress.step}</span>
          </div>
        )}

        {stale && files.length > 0 && (
          <p className={styles.warning} role="alert"><AlertTriangle size={16} aria-hidden /> The document changed after these files were prepared. Prepare again so they include your latest changes.</p>
        )}

        {problems.length > 0 && (
          <div className={styles.warning} role="alert">
            <p><AlertTriangle size={16} aria-hidden /> Some items could not be prepared:</p>
            <ul>{problems.map(p => <li key={p}>{p}</li>)}</ul>
            <button type="button" onClick={() => void prepare()} disabled={busy}><RotateCcw size={14} aria-hidden /> Try again</button>
          </div>
        )}

        {files.length > 0 && (
          <div className={styles.files}>
            <ul aria-label="Prepared files">
              {files.map(item => (
                <li key={item.id} className={styles.file}>
                  <div className={styles.fileMain}>
                    <input className={styles.fileName} aria-label={`Name of ${KIND_LABEL[item.kind]}`} defaultValue={item.file.name} key={item.file.name} onBlur={e => { if (e.target.value !== item.file.name) rename(item.id, e.target.value); }} disabled={busy} />
                    <span className={styles.meta}>
                      {KIND_LABEL[item.kind]} · {formatSize(item.file.size)}
                      {item.check.pages ? ` · ${item.check.pages} page${item.check.pages === 1 ? '' : 's'}` : ''}
                      {item.check.entries ? ` · ${item.check.entries} file${item.check.entries === 1 ? '' : 's'} inside` : ''}
                      {item.check.width ? ` · ${item.check.width}×${item.check.height}` : ''}
                    </span>
                    <span className={item.check.ok ? styles.ok : styles.bad}>
                      {item.check.ok ? <><Check size={14} aria-hidden /> Checked: opens correctly</> : <><AlertTriangle size={14} aria-hidden /> {item.check.error}</>}
                      {item.delivery !== 'prepared' && <> · {DELIVERY_LABEL[item.delivery]}</>}
                    </span>
                  </div>
                  <div className={styles.fileActions}>
                    <button type="button" onClick={() => void showPreview(item)} aria-label={`Preview ${item.file.name}`} aria-pressed={preview?.id === item.id}><Eye size={15} aria-hidden /></button>
                    <button type="button" onClick={() => void download([item])} disabled={!item.check.ok || stale} aria-label={`Download ${item.file.name}`}><Download size={15} aria-hidden /></button>
                    <button type="button" onClick={() => remove(item.id)} aria-label={`Remove ${item.file.name}`}><Trash2 size={15} aria-hidden /></button>
                  </div>
                  {preview?.id === item.id && (
                    <div className={styles.preview}>
                      {preview.urls.map(url => <img key={url} src={url} alt={`Preview of ${item.file.name}`} />)}
                      {preview.note && <p className="kw-muted">{preview.note}</p>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <p className={oversize ? styles.warning : 'kw-muted'}>
              Total {formatSize(totalSize)} in {files.length} file{files.length === 1 ? '' : 's'}.
              {oversize && ' This is more than most email services accept (about 20 MB). Choose a smaller picture size, fewer pages or fewer pictures, or share a link from cloud storage instead.'}
            </p>
            <div className={styles.row}>
              <button className="kw-primary" onClick={share} disabled={!ready || !shareAvailable} title={shareAvailable ? 'Open your device share menu with these files attached' : 'This device or browser cannot hand files to other apps. Download them instead.'}><Share2 size={16} aria-hidden /> Share…</button>
              <button onClick={() => void download(files)} disabled={!ready}><Download size={16} aria-hidden /> {files.length > 1 ? 'Download all' : 'Download'}</button>
              <button onClick={emailDraft} disabled={!ready}><Mail size={16} aria-hidden /> Start an email</button>
            </div>
            {!shareAvailable && <p className="kw-muted">This browser cannot attach files to another app directly. Download the files, then attach them in your email. On a phone or tablet, Share attaches them for you.</p>}
          </div>
        )}

        {status && <p role="status" className={styles.status}>{status}</p>}
      </section>
    </div>,
    document.body,
  );
}

function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function readPictureSize(blob: Blob): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(blob);
  try { return { width: bitmap.width, height: bitmap.height }; } finally { bitmap.close(); }
}
