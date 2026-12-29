import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Camera, Crop, Maximize, RotateCcw, RotateCw, ScanLine, Trash2, Wand2 } from 'lucide-react';
import { detectCorners, finishScan, finishShot, SCAN_FILTERS, snapshot, type ProcessedPicture, type ScanFilter } from '../../../lib/pictureProcess';
import { FULL_QUAD, type Quad } from '../../../lib/pageCorners';
import { prepareImageFile } from '../../../lib/imageImport';
import { ScanCorners } from './ScanCorners';
import type { CameraMode, PicturesPerRow } from './insertPictureFiles';

const CAMERA_KEY = 'kaiwriter.camera';
const SIZES: Array<{ perRow: PicturesPerRow; label: string }> = [
  { perRow: 1, label: 'Full width' },
  { perRow: 2, label: 'Half width' },
  { perRow: 3, label: 'Third width' },
];

/** A photo being checked before it is kept. */
interface Shot { canvas: HTMLCanvasElement }
/** A page being scanned: the photo, a quick copy to show, and the page's corners on it. */
interface Page { canvas: HTMLCanvasElement; preview: string; quad: Quad; found: boolean; auto: Quad | null }

const remembered = () => { try { return localStorage.getItem(CAMERA_KEY) ?? ''; } catch { return ''; } };
const remember = (id: string) => { try { localStorage.setItem(CAMERA_KEY, id); } catch { /* private window */ } };

/** A camera that is a phone: an iPhone through Continuity Camera, or a phone's own back camera. */
const isPhoneCamera = (d: MediaDeviceInfo) => /iphone|ipad|continuity|android|phone|back|rear|environment/i.test(d.label);

/** When no page is found, the corners start a little inside the photo, ready to drag. */
const INSET: Quad = [{ x: 0.08, y: 0.08 }, { x: 0.92, y: 0.08 }, { x: 0.92, y: 0.92 }, { x: 0.08, y: 0.92 }];

/** Eases the live outline towards each new reading, so it does not jitter. */
const blend = (a: Quad, b: Quad): Quad => {
  const far = a.some((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y) > 0.08);
  return far ? b : (a.map((p, i) => ({ x: p.x * 0.4 + b[i].x * 0.6, y: p.y * 0.4 + b[i].y * 0.6 })) as Quad);
};

function previewOf(canvas: HTMLCanvasElement): string {
  const s = Math.min(1, 1600 / Math.max(canvas.width, canvas.height));
  if (s === 1) return canvas.toDataURL('image/jpeg', 0.85);
  const c = document.createElement('canvas');
  c.width = Math.round(canvas.width * s); c.height = Math.round(canvas.height * s);
  c.getContext('2d')?.drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

/**
 * Take Photo / Scan Document. Uses any camera the device has. On a Mac an
 * iPhone shows up here as a camera (Continuity Camera); on a phone or tablet
 * it uses the back camera.
 *
 * Scanning works like a phone scanner app: the page's outline is found live
 * on the camera picture; after taking the shot its four corners can be
 * dragged onto the page's corners; the page is then cut out, flattened as if
 * scanned from straight above, and finished with a filter (Document, Photo,
 * Greyscale or Black and white).
 */
export function CameraDialog({ mode: startMode, replacing, onInsert, onCancel, saveLabel, showSize = true, files }: {
  mode: CameraMode;
  replacing: boolean;
  onInsert: (pictures: ProcessedPicture[], perRow: PicturesPerRow) => void;
  onCancel: () => void;
  /** Wording of the final button (“Insert” in a document, “Save scan” in Scans). */
  saveLabel?: string;
  /** Offer “Size on the page” (only meaningful when inserting into a document). */
  showSize?: boolean;
  /** Photos already taken (e.g. with the phone's camera app): each goes through the corners and filter steps in turn, without the live camera. */
  files?: File[];
}) {
  const video = useRef<HTMLVideoElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<CameraMode>(startMode);
  const fromFiles = Boolean(files?.length);
  const [queue, setQueue] = useState<File[]>(() => files?.slice(1) ?? []);
  const [loading, setLoading] = useState(fromFiles);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState<string>(remembered);
  const [live, setLive] = useState(false);
  const [videoSize, setVideoSize] = useState({ width: 0, height: 0 });
  const [liveQuad, setLiveQuad] = useState<Quad | null>(null);
  const [problem, setProblem] = useState('');
  const [shots, setShots] = useState<ProcessedPicture[]>([]);
  const [review, setReview] = useState<Shot | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [step, setStep] = useState<'corners' | 'finish'>('corners');
  const [filter, setFilter] = useState<ScanFilter>('document');
  const [turns, setTurns] = useState(0);
  const [finished, setFinished] = useState<{ key: string; picture: ProcessedPicture } | null>(null);
  const [perRow, setPerRow] = useState<PicturesPerRow>(startMode === 'scan' ? 1 : 2);
  const scan = mode === 'scan';
  const busy = Boolean(review || page || fromFiles);

  const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  const message = media?.getUserMedia ? problem : 'This browser cannot use a camera here. Use “Take with device camera” or choose a photo instead.';
  // Start (or switch) the camera.
  useEffect(() => {
    if (busy || fromFiles || !media?.getUserMedia) return undefined;
    let stream: MediaStream | null = null;
    let stopped = false;
    const video4k = { width: { ideal: 3840 }, height: { ideal: 2160 } };
    media.getUserMedia({ audio: false, video: cameraId ? { deviceId: { exact: cameraId }, ...video4k } : { facingMode: { ideal: 'environment' }, ...video4k } })
      .catch(() => media.getUserMedia({ audio: false, video: true }))
      .then(async (s) => {
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        setProblem('');
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => undefined); }
        setLive(true);
        const list = (await media.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        setCameras(list);
        // First time on a computer with an iPhone nearby: switch to the phone.
        if (!cameraId && !remembered()) {
          const phone = list.find((d) => /iphone|continuity/i.test(d.label));
          const current = s.getVideoTracks()[0]?.getSettings().deviceId;
          if (phone && phone.deviceId !== current) setCameraId(phone.deviceId);
        }
      })
      .catch((error: unknown) => {
        const name = error instanceof DOMException ? error.name : '';
        setProblem(name === 'NotAllowedError'
          ? 'KaiWriter was not allowed to use the camera. Allow the camera for this site in your browser settings, or use “Take with device camera”.'
          : 'No camera was found. On a Mac, keep your iPhone nearby (same Apple ID, Wi-Fi and Bluetooth on) and it will appear as a camera; or use “Take with device camera” / choose a photo.');
      });
    return () => { stopped = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [cameraId, busy, media, fromFiles]);

  // While scanning, find the page in the camera picture a few times a second
  // (in the background, so the picture stays smooth) and outline it.
  useEffect(() => {
    if (!scan || !live || busy || typeof Worker === 'undefined') return undefined;
    let worker: Worker;
    try { worker = new Worker(new URL('../../../lib/pageCorners.worker.ts', import.meta.url), { type: 'module' }); } catch { return undefined; }
    let waiting = false, misses = 0, stopped = false;
    const canvas = document.createElement('canvas');
    worker.onmessage = (e: MessageEvent<{ found: { quad: Quad } | null }>) => {
      waiting = false;
      if (stopped) return;
      const found = e.data.found;
      if (found) { misses = 0; setLiveQuad((prev) => (prev ? blend(prev, found.quad) : found.quad)); }
      else if (++misses >= 2) setLiveQuad(null);
    };
    const timer = window.setInterval(() => {
      const v = video.current;
      if (waiting || !v || !v.videoWidth) return;
      setVideoSize((s) => (s.width === v.videoWidth && s.height === v.videoHeight ? s : { width: v.videoWidth, height: v.videoHeight }));
      const k = Math.min(1, 320 / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.max(1, Math.round(v.videoWidth * k)); canvas.height = Math.max(1, Math.round(v.videoHeight * k));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      waiting = true;
      worker.postMessage({ id: 0, data: img.data, width: img.width, height: img.height }, [img.data.buffer]);
    }, 300);
    return () => { stopped = true; window.clearInterval(timer); worker.terminate(); };
  }, [scan, live, busy]);

  // The finished page, made when the corners, filter or turn change.
  const finishKey = page && step === 'finish' ? `${page.quad.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`).join(';')}|${filter}|${turns}` : '';
  useEffect(() => {
    if (!page || !finishKey) return undefined;
    // A moment's pause so “Straightening the page…” shows before the work starts.
    const t = window.setTimeout(() => {
      try { setFinished({ key: finishKey, picture: finishScan(page.canvas, page.quad, filter, turns) }); }
      catch (error) { setProblem(error instanceof Error ? error.message : 'The page could not be straightened.'); }
    }, 30);
    return () => window.clearTimeout(t);
  }, [page, finishKey, filter, turns]);
  const pagePicture = finished && finished.key === finishKey ? finished.picture : null;

  const photoResult = useMemo(() => (review ? finishShot(review.canvas, { scan: false }) : null), [review]);
  const result = scan ? pagePicture : photoResult;

  const take = (source: HTMLVideoElement | HTMLImageElement) => {
    const canvas = snapshot(source);
    if (!scan) { setReview({ canvas }); return; }
    const found = detectCorners(canvas);
    const auto = found?.quad ?? null;
    // Use the page found in the shot; if none, where it was last seen live; else start just inside the photo.
    // A picture from a file may already be cropped to the page, so it starts as the whole picture.
    const quad = auto ?? (source instanceof HTMLVideoElement ? liveQuad : null) ?? (fromFiles ? FULL_QUAD : INSET);
    setPage({ canvas, preview: previewOf(canvas), quad, found: Boolean(auto), auto });
    setStep('corners');
    setTurns(0);
    setLiveQuad(null);
  };

  const fromFile = async (file: File) => {
    setLoading(true);
    try {
      const picture = await prepareImageFile(file);
      const img = new Image();
      img.src = picture.src;
      await img.decode();
      take(img);
    } catch (error) { setProblem(`${file.name}: ${error instanceof Error ? error.message : 'that photo could not be read.'}`); }
    finally { setLoading(false); }
  };

  // Open the first chosen photo straight away.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !files?.length) return;
    started.current = true;
    void fromFile(files[0]);
  });

  /** Goes on to the next chosen photo, if any are left. */
  const nextFile = (): boolean => {
    if (!queue.length) return false;
    const [next, ...rest] = queue;
    setQueue(rest);
    setPage(null); setFinished(null);
    void fromFile(next);
    return true;
  };

  const backToCamera = () => { setLive(false); setReview(null); setPage(null); setFinished(null); };
  const keep = () => {
    if (!result) return;
    if (replacing) { onInsert([result], 1); return; }
    setShots((s) => [...s, result]);
    if (!nextFile()) backToCamera();
  };
  /** Files mode: leave this photo out and go on. */
  const skip = () => {
    if (nextFile()) return;
    if (shots.length) onInsert(shots, perRow); else onCancel();
  };
  const insertAll = (extra?: ProcessedPicture | null) => {
    const all = extra ? [...shots, extra] : shots;
    if (all.length) onInsert(all, perRow);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (page && step === 'finish') setStep('corners');
      else if (busy) backToCamera();
      else onCancel();
    } else if ((e.key === ' ' || e.key === 'Enter') && !busy && live && tag !== 'SELECT' && tag !== 'BUTTON') {
      e.preventDefault();
      if (video.current) take(video.current);
    }
  };

  const pill = (on: boolean): React.CSSProperties => ({ padding: '6px 12px', border: '1px solid var(--border-color)', borderRadius: 999, background: on ? 'var(--accent-color, #2b6cb0)' : 'var(--bg-surface)', color: on ? '#fff' : 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 });
  const count = shots.length + (result ? 1 : 0);
  const noun = scan ? (count === 1 ? 'page' : 'pages') : (count === 1 ? 'photo' : 'photos');
  const finalLabel = `${saveLabel ?? 'Insert'}${shots.length ? ` (${count} ${noun})` : ''}`;
  const left = queue.length ? ` Photo ${(files?.length ?? 0) - queue.length} of ${files?.length}.` : fromFiles && (files?.length ?? 0) > 1 ? ` Photo ${files?.length} of ${files?.length}.` : '';
  const hint = loading ? 'Opening the photo…' : scan && !busy && live
    ? (liveQuad ? 'Page found. Hold steady and tap Scan.' : 'Looking for the page… A darker surface behind it helps.')
    : page && step === 'corners'
      ? (page.found ? 'Check the corners sit on the page’s corners; drag any that don’t.' : 'No page edges found. Drag the four corners onto the corners of the page.')
      : '';
  const status = hint && page ? hint + left : hint;

  return createPortal(
    <div className="kw-overlay" onKeyDown={onKey}>
      <section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="camera-title" style={{ maxWidth: 720, width: 'min(720px, calc(100vw - 24px))' }} tabIndex={-1}>
        <header><h2 id="camera-title">{scan ? 'Scan Document' : 'Take Photo'}</h2><button onClick={onCancel} aria-label="Close">×</button></header>

        {!busy && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <div role="radiogroup" aria-label="What to take" style={{ display: 'flex', gap: 6 }}>
              <button type="button" role="radio" aria-checked={!scan} style={pill(!scan)} onClick={() => setMode('photo')}><Camera size={15} aria-hidden />Photo</button>
              <button type="button" role="radio" aria-checked={scan} style={pill(scan)} onClick={() => setMode('scan')}><ScanLine size={15} aria-hidden />Scan document</button>
            </div>
            {cameras.length > 1 && (
              <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginLeft: 'auto' }}>Camera
                <select value={cameraId} onChange={(e) => { setLive(false); setCameraId(e.target.value); remember(e.target.value); }} style={{ maxWidth: 220 }}>
                  {!cameraId && <option value="">Default camera</option>}
                  {cameras.map((c, i) => <option key={c.deviceId || i} value={c.deviceId}>{c.label || `Camera ${i + 1}`}{isPhoneCamera(c) ? ' 📱' : ''}</option>)}
                </select>
              </label>
            )}
          </div>
        )}

        <div style={{ position: 'relative', background: '#111', borderRadius: 8, overflow: 'hidden', height: 'min(50vh, 540px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {page && step === 'corners' ? (
            <ScanCorners src={page.preview} width={page.canvas.width} height={page.canvas.height} quad={page.quad} onChange={(quad) => setPage((p) => (p ? { ...p, quad } : p))} />
          ) : page ? (
            pagePicture
              ? <img src={pagePicture.src} alt="Scanned page" style={{ display: 'block', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', background: '#fff' }} />
              : <p style={{ color: '#ddd', margin: 0 }} role="status">Straightening the page…</p>
          ) : review ? (
            <img src={photoResult?.src} alt="Photo taken" style={{ display: 'block', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          ) : (
            <>
              <video ref={video} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'contain', display: live ? 'block' : 'none' }} />
              {scan && live && liveQuad && videoSize.width > 0 && (
                <svg aria-hidden viewBox={`0 0 ${videoSize.width} ${videoSize.height}`} preserveAspectRatio="xMidYMid meet" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
                  <polygon points={liveQuad.map((p) => `${p.x * videoSize.width},${p.y * videoSize.height}`).join(' ')}
                    fill="rgba(59,130,246,0.18)" stroke="#3b82f6" strokeWidth={Math.max(videoSize.width, videoSize.height) / 200} strokeLinejoin="round" />
                </svg>
              )}
              {!live && <p style={{ color: '#ddd', padding: 24, textAlign: 'center', margin: 0 }}>{fromFiles ? (problem || 'Opening the photo…') : (message || 'Starting the camera…')}</p>}
            </>
          )}
        </div>

        {status && <p role="status" style={{ margin: '8px 0 0', color: 'var(--text-secondary)' }}>{status}</p>}

        {page && step === 'corners' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {page.auto && <button type="button" onClick={() => setPage({ ...page, quad: page.auto as Quad })}><Wand2 size={14} aria-hidden /> Find the page again</button>}
            <button type="button" onClick={() => setPage({ ...page, quad: FULL_QUAD })}><Maximize size={14} aria-hidden /> Whole photo</button>
          </div>
        )}

        {page && step === 'finish' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, alignItems: 'center' }}>
            <div role="radiogroup" aria-label="Filter" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {SCAN_FILTERS.map((f) => <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} title={f.hint} style={pill(filter === f.id)} onClick={() => setFilter(f.id)}>{f.label}</button>)}
            </div>
            <button type="button" onClick={() => setTurns((t) => (t + 1) % 4)} aria-label="Turn the page a quarter turn" style={{ marginLeft: 'auto' }}><RotateCw size={14} aria-hidden /> Rotate</button>
          </div>
        )}

        {!replacing && showSize && (!scan || !page || step === 'finish') && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 10 }}>
            <span>Size on the page:</span>
            <div role="radiogroup" aria-label="Size on the page" style={{ display: 'flex', gap: 6 }}>
              {SIZES.map((s) => <button key={s.perRow} type="button" role="radio" aria-checked={perRow === s.perRow} style={pill(perRow === s.perRow)} onClick={() => setPerRow(s.perRow)}>{s.label}</button>)}
            </div>
          </div>
        )}

        {shots.length > 0 && (
          <div aria-label="Taken so far" style={{ display: 'flex', gap: 6, marginTop: 10, overflowX: 'auto' }}>
            {shots.map((s, i) => (
              <span key={i} style={{ position: 'relative', flex: '0 0 auto' }}>
                <img src={s.src} alt={`${scan ? 'Page' : 'Photo'} ${i + 1}`} style={{ height: 56, borderRadius: 4, border: '1px solid var(--border-color)', background: '#fff' }} />
                <button type="button" aria-label={`Remove ${i + 1}`} onClick={() => setShots((all) => all.filter((_, j) => j !== i))} style={{ position: 'absolute', top: 2, right: 2, padding: 2, lineHeight: 0, borderRadius: 4, border: 0, background: 'rgba(0,0,0,0.6)', color: '#fff', cursor: 'pointer' }}><Trash2 size={12} /></button>
              </span>
            ))}
          </div>
        )}

        {problem && busy && <p role="alert" style={{ color: 'var(--danger-color, #c0392b)', margin: '8px 0 0' }}>{problem}</p>}

        <input ref={fileInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void fromFile(f); }} />

        <footer style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
          {page && step === 'corners' ? (
            <>
              {fromFiles
                ? <button type="button" onClick={skip} style={{ marginRight: 'auto' }}>Leave this photo out</button>
                : <button type="button" onClick={backToCamera} style={{ marginRight: 'auto' }}><RotateCcw size={14} aria-hidden /> Retake</button>}
              <button type="button" className="kw-primary" onClick={() => setStep('finish')}>Next</button>
            </>
          ) : busy ? (
            <>
              {page && <button type="button" onClick={() => setStep('corners')} style={{ marginRight: 'auto' }}><Crop size={14} aria-hidden /> Corners</button>}
              {!fromFiles && <button type="button" onClick={backToCamera} style={page ? undefined : { marginRight: 'auto' }}>{page ? <ArrowLeft size={14} aria-hidden /> : <RotateCcw size={14} aria-hidden />} Retake</button>}
              {replacing ? <button type="button" className="kw-primary" disabled={!result} onClick={keep}>Replace picture</button> : queue.length ? (
                <button type="button" className="kw-primary" disabled={!result} onClick={keep}>Next photo ({queue.length} left)</button>
              ) : fromFiles ? (
                <button type="button" className="kw-primary" disabled={!result} onClick={() => insertAll(result)}>{finalLabel}</button>
              ) : (
                <>
                  <button type="button" disabled={!result} onClick={keep}>Keep and {scan ? 'scan' : 'take'} another</button>
                  <button type="button" className="kw-primary" disabled={!result} onClick={() => insertAll(result)}>{finalLabel}</button>
                </>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={() => fileInput.current?.click()} style={{ marginRight: 'auto' }}>Take with device camera</button>
              {shots.length > 0 && <button type="button" onClick={() => insertAll()}>{saveLabel ?? 'Insert'} ({shots.length} {scan ? (shots.length === 1 ? 'page' : 'pages') : (shots.length === 1 ? 'photo' : 'photos')})</button>}
              <button type="button" className="kw-primary" disabled={!live} onClick={() => video.current && take(video.current)} aria-keyshortcuts="Space"><Camera size={15} aria-hidden /> {scan ? 'Scan' : 'Take photo'}</button>
            </>
          )}
        </footer>
      </section>
    </div>,
    document.body,
  );
}
