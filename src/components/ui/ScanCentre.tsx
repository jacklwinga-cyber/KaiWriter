import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import { FileText, ImagePlus, ScanLine, ScanText, Smartphone } from 'lucide-react';
import { CameraDialog } from '../editor/insert/CameraDialog';
import { EditOcrModal } from './EditOcrModal';
import { extractScannedImages } from '../../lib/documentOcr';
import { listScans, phoneScanLink, pictureFile, saveScan, saveScanText, scanPictures, scanTextPreview, type ScanPicture } from '../../lib/scanLibrary';
import { listPhoneAddresses, startPhoneSession, pollPhoneSession, finishPhoneSession, phoneScanFiles, type PhoneAddress, type PhoneSession } from '../../lib/phoneScanReceiver';
import { getStorageOwner } from '../../lib/idb';
import type { StoredDocument } from '../../lib/documentStore';
import styles from './ScanCentre.module.css';

type Camera = null | 'scan' | 'text';

const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const pages = (n: number) => `${n} page${n === 1 ? '' : 's'}`;

/** The QR code a phone points its camera at to open KaiWriter's scanner. */
function PhoneCode({ link, label = 'QR code for sending scans to this computer' }: { link: string; label?: string }) {
  const svg = useMemo(() => { const q = qrcode(0, 'M'); q.addData(link); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }, [link]);
  // The SVG is made here from our own link, never from outside text.
  return <div className={styles.qr} role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />;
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
  const [photos, setPhotos] = useState<File[] | null>(null);
  const [ocrFile, setOcrFile] = useState<File | null | undefined>(undefined);
  const [status, setStatus] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const [networks, setNetworks] = useState<PhoneAddress[]>([]);
  const [address, setAddress] = useState('');
  const [startingPhone, setStartingPhone] = useState(false);
  const [receiver, setReceiver] = useState<PhoneSession | null>(null);
  const [reviewingPhone, setReviewingPhone] = useState(false);
  const phoneRef = useRef<PhoneSession | null>(null);
  const mounted = useRef(false);
  const owner = useRef(getStorageOwner());
  const blocked = busy || startingPhone || !!receiver;

  useEffect(() => {
    mounted.current = true;
    let live = true;
    void listPhoneAddresses().then(values => { if (live) { setNetworks(values); setAddress(values[0]?.address ?? ''); } });
    return () => { live = false; mounted.current = false; const active = phoneRef.current; phoneRef.current = null; if (active) void finishPhoneSession(active, false).catch(() => {}); };
  }, []);

  const cancelPhone = () => {
    const active = phoneRef.current;
    phoneRef.current = null; setReceiver(null); setReviewingPhone(false); setPhotos(null);
    if (active) void finishPhoneSession(active, false).catch(() => {});
    setStatus('Phone receiving session cancelled.');
  };
  const receivePhone = async () => {
    if (!address || blocked || camera || photos || ocrFile !== undefined) return;
    setStartingPhone(true); setProblem(''); setStatus('');
    try {
      const session = await startPhoneSession(address);
      if (!mounted.current || owner.current !== getStorageOwner()) { void finishPhoneSession(session, false).catch(() => {}); return; }
      phoneRef.current = session; setReceiver(session); setReviewingPhone(false);
      setStatus('Ready to receive. Scan the QR code with your phone.');
    } catch (e) { if (mounted.current) setProblem(e instanceof Error ? e.message : 'Could not start phone reception.'); }
    finally { if (mounted.current) setStartingPhone(false); }
  };
  useEffect(() => {
    if (!receiver || reviewingPhone) return;
    let live = true; let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const reply = await pollPhoneSession(receiver);
        if (!live || phoneRef.current !== receiver || owner.current !== getStorageOwner()) return;
        if (reply.status === 'received') {
          setPhotos(phoneScanFiles(reply)); setReviewingPhone(true); setStatus('Received from your phone. Review the pages and choose Save scan.'); return;
        }
        if (reply.status !== 'waiting') throw new Error('The receiving session ended.');
        timer = setTimeout(() => void poll(), 1200);
      } catch (e) {
        if (live && phoneRef.current === receiver) {
          phoneRef.current = null; setReceiver(null); setStatus('');
          setProblem(e instanceof Error ? e.message : 'The phone receiving session ended. Start a new one.');
          void finishPhoneSession(receiver, false).catch(() => {});
        }
      }
    };
    void poll();
    return () => { live = false; clearTimeout(timer); };
  }, [receiver, reviewingPhone]);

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

  const keep = async (pictures: ScanPicture[], phone?: PhoneSession) => {
    setProblem(''); setBusy(true);
    try {
      if (phone && (phoneRef.current !== phone || owner.current !== getStorageOwner())) throw new Error('The receiving workspace changed.');
      await saveScan(pictures, new Date(), owner.current);
      setStatus(`Scan saved (${pages(pictures.length)}). It is under Saved scans below.`);
      if (phone) {
        phoneRef.current = null; setReceiver(null); setReviewingPhone(false);
        try { await finishPhoneSession(phone, true); }
        catch { setStatus('Scan saved on this computer. The phone confirmation expired; check Saved scans.'); }
      }
      await refresh();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'The scan could not be saved.');
      if (phone && phoneRef.current === phone) setReviewingPhone(false);
    } finally { setBusy(false); }
  };

  /** Saves the pages, reads each one as text on this device, then opens the text to check. */
  const keepAsText = async (pictures: ScanPicture[]) => {
    setProblem(''); setBusy(true);
    const controller = new AbortController(); abort.current = controller; setReading(true);
    try {
      await saveScan(pictures);
      const result = await extractScannedImages(pictures.length, i => pictureFile(pictures[i].src, `Scanned page ${i + 1}.jpg`), controller.signal, setStatus);
      if (controller.signal.aborted) return;
      const text = result.text.trim();
      if (!text) { setStatus(''); setProblem('No words could be read. The scan is saved under Saved scans; try again in better light, with the page flat.'); await refresh(); return; }
      setReading(false);
      const id = await saveScanText(text);
      if (!controller.signal.aborted) navigate(`/doc/${id}`);
    } catch (e) {
      if (!controller.signal.aborted) { setStatus(''); setProblem(e instanceof Error ? e.message : 'The text could not be read.'); await refresh(); }
    } finally { if (controller.signal.aborted) { setStatus('Stopped. Any saved scan remains under Saved scans.'); await refresh(); } abort.current = null; setBusy(false); setReading(false); }
  };

  const fromFiles = async (files: FileList | null) => {
    const list = [...(files ?? [])];
    if (!list.length) return;
    const pdf = list.find((f) => /\.pdf$/i.test(f.name));
    if (pdf) { setOcrFile(pdf); return; }
    // Photos go through the same corners and filter steps as a camera scan.
    setProblem('');
    setPhotos(list);
  };

  return (
    <section className={styles.centre} aria-label="Scans">

      {status && <p className={styles.status} role="status">{status}</p>}
      {problem && <p className={styles.problem} role="alert">{problem}</p>}

      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={blocked} onClick={() => setCamera('scan')}><ScanLine size={18} aria-hidden />Scan document</button>
        <button type="button" disabled={blocked} onClick={() => setCamera('text')}><ScanText size={18} aria-hidden />Scan to text</button>
        <label className={styles.fileBtn}><ImagePlus size={18} aria-hidden />Add a scan from a file<input type="file" multiple disabled={blocked} accept="image/*,.heic,.heif,.dng,.tif,.tiff,.pdf" aria-label="Add a scan from a file" onChange={(e) => { void fromFiles(e.target.files); e.target.value = ''; }} /></label>
        <button type="button" disabled={blocked} onClick={() => setOcrFile(null)}><FileText size={18} aria-hidden />Read a PDF or picture as text</button>
        {reading && <button type="button" onClick={() => { abort.current?.abort(); setStatus('Stopping recognition…'); }}>Stop reading</button>}
      </div>

      <div className={styles.phone}>
        <div>
          <h3><Smartphone size={17} aria-hidden style={{ verticalAlign: '-3px', marginRight: 6 }} />Scan with your phone</h3>
          {networks.length > 0 ? <>
            <p>Send photos directly to this computer over the same private Wi-Fi network. Review and save them here, not on the phone.</p>
            <p>Local HTTP is not encrypted. Use a trusted network; for sensitive scans prefer Continuity Camera or a cable.</p>
            {!receiver && <div className={styles.actions}>
              <label>Computer network <select aria-label="Computer network" value={address} disabled={blocked} onChange={e => setAddress(e.target.value)}>{networks.map(n => <option key={n.address} value={n.address}>{n.name} · {n.address}</option>)}</select></label>
              <button type="button" disabled={blocked || !address || !!camera || !!photos || ocrFile !== undefined} onClick={() => void receivePhone()}>{startingPhone ? 'Starting receiver…' : 'Receive from phone'}</button>
            </div>}
            {receiver && <button type="button" disabled={busy} onClick={cancelPhone}>Cancel phone receiving</button>}
          </> : <p>Scan on the phone itself: point the phone’s camera at the code to open KaiWriter’s scanner there. Those scans are saved on the phone; to get one onto this computer, open it on the phone and use Send. (Sending straight to this computer works when KaiWriter runs on the computer itself.)</p>}
          <p><strong>Phone as this computer’s camera:</strong> on a Mac, use iPhone Continuity Camera. On Windows 11, link an Android phone with Phone Link and enable connected camera. Choose Scan document and select the phone.</p>
        </div>
        {receiver && <div className={styles.qrBox}>
          <PhoneCode link={receiver.url} />
          <p className={styles.qrCaption}>Scan this temporary code (10 minutes)</p>
          <a className={styles.qrCaption} href={receiver.url} target="_blank" rel="noreferrer">Open phone link</a>
        </div>}
        {!receiver && networks.length === 0 && <div className={styles.qrBox}>
          <PhoneCode link={phoneScanLink(window.location.origin)} label="QR code that opens KaiWriter's scanner on a phone" />
          <p className={styles.qrCaption}>Opens the scanner on a phone</p>
        </div>}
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
      {photos && <CameraDialog mode="scan" replacing={false} showSize={false} saveLabel="Save scan" files={photos} onCancel={() => { if (reviewingPhone) cancelPhone(); else setPhotos(null); }} onInsert={(pictures) => { const phone = reviewingPhone ? phoneRef.current ?? undefined : undefined; setPhotos(null); void keep(pictures.map(({ src, width, height }) => ({ src, width, height })), phone); }} />}
      {ocrFile !== undefined && <EditOcrModal initialFile={ocrFile ?? undefined} autoStart={Boolean(ocrFile)} onClose={() => { setOcrFile(undefined); void refresh(); }} />}
    </section>
  );
}
