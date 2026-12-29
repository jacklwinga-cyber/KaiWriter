import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import { FileText, ImagePlus, ScanLine, ScanText, Smartphone } from 'lucide-react';
import { CameraDialog } from '../editor/insert/CameraDialog';
import { EditOcrModal } from './EditOcrModal';
import { prepareImageFile } from '../../lib/imageImport';
import { extractDocumentText } from '../../lib/documentOcr';
import { listScans, phoneScanLink, pictureFile, saveScan, saveScanText, scanPictures, scanTextPreview, type ScanPicture } from '../../lib/scanLibrary';
import type { StoredDocument } from '../../lib/documentStore';
import styles from './ScanCentre.module.css';

type Camera = null | 'scan' | 'text';

const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const pages = (n: number) => `${n} page${n === 1 ? '' : 's'}`;

/** The QR code a phone points its camera at to open KaiWriter's scanner. */
function PhoneCode({ link }: { link: string }) {
  const svg = useMemo(() => { const q = qrcode(0, 'M'); q.addData(link); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }, [link]);
  // The SVG is made here from our own link, never from outside text.
  return <div className={styles.qr} role="img" aria-label="QR code that opens KaiWriter's scanner on a phone" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/**
 * Scans: scan a document with any camera (a phone's own, or a phone used as the computer's
 * camera), keep the scans, read them as text, and open them again later.
 */
export function ScanCentre({ startScanning = false }: { startScanning?: boolean }) {
  const navigate = useNavigate();
  const [scans, setScans] = useState<StoredDocument[]>([]);
  const [texts, setTexts] = useState<StoredDocument[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [camera, setCamera] = useState<Camera>(startScanning ? 'scan' : null);
  const [ocrFile, setOcrFile] = useState<File | null | undefined>(undefined);
  const [status, setStatus] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const link = phoneScanLink(window.location.origin);

  const refresh = useCallback(async () => {
    try { const r = await listScans(); setScans(r.scans); setTexts(r.texts); } catch (e) { setProblem(e instanceof Error ? e.message : 'Could not read your saved scans.'); }
    setLoaded(true);
  }, []);
  useEffect(() => {
    let live = true;
    listScans().then((r) => { if (live) { setScans(r.scans); setTexts(r.texts); setLoaded(true); } })
      .catch((e: unknown) => { if (live) { setProblem(e instanceof Error ? e.message : 'Could not read your saved scans.'); setLoaded(true); } });
    const reader = abort;
    return () => { live = false; reader.current?.abort(); };
  }, []);

  const keep = async (pictures: ScanPicture[]) => {
    setProblem(''); setBusy(true);
    try { await saveScan(pictures); setStatus(`Scan saved (${pages(pictures.length)}). It is under Saved scans below.`); await refresh(); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'The scan could not be saved.'); }
    finally { setBusy(false); }
  };

  /** Saves the pages, reads each one as text on this device, then opens the text to check. */
  const keepAsText = async (pictures: ScanPicture[]) => {
    setProblem(''); setBusy(true);
    const controller = new AbortController(); abort.current = controller; setReading(true);
    try {
      await saveScan(pictures);
      const read: string[] = [];
      for (let i = 0; i < pictures.length; i += 1) {
        setStatus(`Reading page ${i + 1} of ${pictures.length}…`);
        const file = await pictureFile(pictures[i].src, `Scanned page ${i + 1}.jpg`);
        read.push((await extractDocumentText(file, { first: 1, last: 1, forceOcr: true }, controller.signal, () => undefined)).trim());
      }
      if (controller.signal.aborted) return;
      const text = read.filter(Boolean).join('\n\n');
      if (!text) { setStatus(''); setProblem('No words could be read. The scan is saved under Saved scans; try again in better light, with the page flat.'); await refresh(); return; }
      const id = await saveScanText(text);
      navigate(`/doc/${id}`);
    } catch (e) {
      if (!controller.signal.aborted) { setStatus(''); setProblem(e instanceof Error ? e.message : 'The text could not be read.'); await refresh(); }
    } finally { setBusy(false); setReading(false); }
  };

  const fromFiles = async (files: FileList | null) => {
    const list = [...(files ?? [])];
    if (!list.length) return;
    const pdf = list.find((f) => /\.pdf$/i.test(f.name));
    if (pdf) { setOcrFile(pdf); return; }
    setProblem(''); setBusy(true); setStatus('Adding…');
    try {
      const pictures: ScanPicture[] = [];
      for (const f of list) { const p = await prepareImageFile(f); pictures.push({ src: p.src, width: p.width, height: p.height }); }
      await saveScan(pictures);
      setStatus(`Added ${pages(pictures.length)} to Saved scans.`); await refresh();
    } catch (e) { setStatus(''); setProblem(e instanceof Error ? e.message : 'That file could not be added.'); }
    finally { setBusy(false); }
  };

  return (
    <section className={styles.centre} aria-label="Scans">

      {status && <p className={styles.status} role="status">{status}</p>}
      {problem && <p className={styles.problem} role="alert">{problem}</p>}

      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => setCamera('scan')}><ScanLine size={18} aria-hidden />Scan document</button>
        <button type="button" disabled={busy} onClick={() => setCamera('text')}><ScanText size={18} aria-hidden />Scan to text</button>
        <label className={styles.fileBtn}><ImagePlus size={18} aria-hidden />Add a scan from a file<input type="file" multiple disabled={busy} accept="image/*,.heic,.heif,.dng,.tif,.tiff,.pdf" aria-label="Add a scan from a file" onChange={(e) => { void fromFiles(e.target.files); e.target.value = ''; }} /></label>
        <button type="button" disabled={busy} onClick={() => setOcrFile(null)}><FileText size={18} aria-hidden />Read a PDF or picture as text</button>
        {reading && <button type="button" onClick={() => { abort.current?.abort(); setBusy(false); setReading(false); setStatus('Stopped. The scan is saved under Saved scans.'); void refresh(); }}>Stop reading</button>}
      </div>

      <div className={styles.phone}>
        <div>
          <h3><Smartphone size={17} aria-hidden style={{ verticalAlign: '-3px', marginRight: 6 }} />Scan with your phone</h3>
          <ul>
            <li><strong>Phone as this computer’s camera:</strong> on a Mac, an iPhone nearby is offered as a camera (Continuity Camera). On Windows 11, link an Android phone with Phone Link and turn on “Use as connected camera”. Then choose Scan document and pick the phone, marked 📱, from the camera list. The scan lands here straight away.</li>
            <li><strong>Scan on the phone itself:</strong> point the phone’s camera at the code to open KaiWriter’s scanner there. Scans made on the phone are saved on the phone. To get one onto this computer, open it on the phone and use Send to email it.</li>
          </ul>
        </div>
        <div className={styles.qrBox}>
          <PhoneCode link={link} />
          <p className={styles.qrCaption}>Opens the scanner on a phone</p>
        </div>
      </div>

      <div className={styles.section}>
        <h3>Saved scans {loaded && <span className={styles.count}>({scans.length})</span>}</h3>
        {loaded && !scans.length && <p className={styles.empty}>No scans yet. Choose Scan document to make your first one.</p>}
        <div className={styles.grid}>
          {scans.map((d) => { const pics = scanPictures(d); return (
            <button key={d.id} type="button" className={styles.scan} onClick={() => navigate(`/doc/${d.id}`)} aria-label={`Open ${d.name}, ${pages(pics.length)}`}>
              {pics[0] ? <img src={pics[0]} alt="" loading="lazy" /> : <span className={styles.noPicture}><ScanLine size={28} aria-hidden /></span>}
              <span className={styles.scanInfo}><strong>{d.name}</strong><span>{pages(pics.length)} · {when(d.lastModified)}</span></span>
            </button>); })}
        </div>
      </div>

      <div className={styles.section}>
        <h3>Scanned to text {loaded && <span className={styles.count}>({texts.length})</span>}</h3>
        {loaded && !texts.length && <p className={styles.empty}>No text yet. Choose Scan to text, or read a PDF or picture as text.</p>}
        <div className={styles.texts}>
          {texts.map((d) => (
            <button key={d.id} type="button" className={styles.text} onClick={() => navigate(`/doc/${d.id}`)}>
              <ScanText size={20} aria-hidden />
              <span><strong>{d.name}</strong><span>{scanTextPreview(d) || 'No text'} · {when(d.lastModified)}</span></span>
            </button>
          ))}
        </div>
      </div>

      {camera && <CameraDialog mode="scan" replacing={false} showSize={false} saveLabel={camera === 'text' ? 'Read the text' : 'Save scan'} onCancel={() => setCamera(null)} onInsert={(pictures) => { const kind = camera; setCamera(null); const p = pictures.map(({ src, width, height }) => ({ src, width, height })); void (kind === 'text' ? keepAsText(p) : keep(p)); }} />}
      {ocrFile !== undefined && <EditOcrModal initialFile={ocrFile ?? undefined} autoStart={Boolean(ocrFile)} onClose={() => { setOcrFile(undefined); void refresh(); }} />}
    </section>
  );
}
