import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, RotateCcw, ScanLine, Trash2 } from 'lucide-react';
import { detectPage, finishShot, snapshot, type ProcessedPicture } from '../../../lib/pictureProcess';
import { prepareImageFile } from '../../../lib/imageImport';
import type { CropFrame } from '../nodes/imageCrop';
import type { CameraMode, PicturesPerRow } from './insertPictureFiles';

const CAMERA_KEY = 'kaiwriter.camera';
const SIZES: Array<{ perRow: PicturesPerRow; label: string }> = [
  { perRow: 1, label: 'Full width' },
  { perRow: 2, label: 'Half width' },
  { perRow: 3, label: 'Third width' },
];

interface Shot { canvas: HTMLCanvasElement; page: CropFrame | null }

const remembered = () => { try { return localStorage.getItem(CAMERA_KEY) ?? ''; } catch { return ''; } };
const remember = (id: string) => { try { localStorage.setItem(CAMERA_KEY, id); } catch { /* private window */ } };

/** A camera that is a phone: an iPhone through Continuity Camera, or a phone's own back camera. */
const isPhoneCamera = (d: MediaDeviceInfo) => /iphone|ipad|continuity|android|phone|back|rear|environment/i.test(d.label);

/**
 * Take Photo / Scan Document. Uses any camera the device has. On a Mac an
 * iPhone shows up here as a camera (Continuity Camera), so photos taken with
 * the phone go straight into the document; on a phone or tablet it uses the
 * back camera. Scans are cut to the sheet and cleaned up to white paper.
 */
export function CameraDialog({ mode: startMode, replacing, onInsert, onCancel }: {
  mode: CameraMode;
  replacing: boolean;
  onInsert: (pictures: ProcessedPicture[], perRow: PicturesPerRow) => void;
  onCancel: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<CameraMode>(startMode);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState<string>(remembered);
  const [live, setLive] = useState(false);
  const [problem, setProblem] = useState('');
  const [shots, setShots] = useState<ProcessedPicture[]>([]);
  const [review, setReview] = useState<Shot | null>(null);
  const [clean, setClean] = useState(true);
  const [colour, setColour] = useState(false);
  const [wholePhoto, setWholePhoto] = useState(false);
  const [perRow, setPerRow] = useState<PicturesPerRow>(startMode === 'scan' ? 1 : 2);
  const scan = mode === 'scan';

  const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  const message = media?.getUserMedia ? problem : 'This browser cannot use a camera here. Use “Take with device camera” or choose a photo instead.';
  // Start (or switch) the camera.
  useEffect(() => {
    if (review || !media?.getUserMedia) return undefined;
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
  }, [cameraId, review, media]);

  // The picture to insert, re-made when the scan options change.
  const result = useMemo(() => (review ? finishShot(review.canvas, { scan, page: wholePhoto ? null : review.page, clean, colour }) : null), [review, scan, wholePhoto, clean, colour]);

  const take = (source: HTMLVideoElement | HTMLImageElement) => {
    const canvas = snapshot(source);
    const page = scan ? detectPage(canvas) : null;
    setWholePhoto(false);
    setReview({ canvas, page });
  };

  const fromFile = async (file: File) => {
    try {
      const picture = await prepareImageFile(file);
      const img = new Image();
      img.src = picture.src;
      await img.decode();
      take(img);
    } catch (error) { setProblem(error instanceof Error ? error.message : 'That photo could not be read.'); }
  };

  const keep = () => {
    if (!result) return;
    if (replacing) { onInsert([result], 1); return; }
    setShots((s) => [...s, result]);
    setLive(false);
    setReview(null);
  };
  const insertAll = (extra?: ProcessedPicture | null) => {
    const all = extra ? [...shots, extra] : shots;
    if (all.length) onInsert(all, perRow);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); if (review) { setLive(false); setReview(null); } else onCancel(); }
    else if ((e.key === ' ' || e.key === 'Enter') && !review && live && (e.target as HTMLElement).tagName !== 'SELECT' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); if (video.current) take(video.current); }
  };

  const pill = (on: boolean): React.CSSProperties => ({ padding: '6px 12px', border: '1px solid var(--border-color)', borderRadius: 999, background: on ? 'var(--accent-color, #2b6cb0)' : 'var(--bg-surface)', color: on ? '#fff' : 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 });
  const shownPage = review?.page && !wholePhoto ? review.page : null;

  return createPortal(
    <div className="kw-overlay" onKeyDown={onKey}>
      <section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="camera-title" style={{ maxWidth: 720, width: 'min(720px, calc(100vw - 24px))' }} tabIndex={-1}>
        <header><h2 id="camera-title">{scan ? 'Scan Document' : 'Take Photo'}</h2><button onClick={onCancel} aria-label="Close">×</button></header>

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

        <div style={{ position: 'relative', background: '#111', borderRadius: 8, overflow: 'hidden', aspectRatio: '4 / 3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {review ? (
            <div style={{ position: 'relative', maxWidth: '100%', maxHeight: '100%' }}>
              <img src={result?.src} alt={scan ? 'Scanned page' : 'Photo taken'} style={{ display: 'block', maxWidth: '100%', maxHeight: 'min(54vh, 520px)', objectFit: 'contain', background: '#fff' }} />
            </div>
          ) : (
            <>
              <video ref={video} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'contain', display: live ? 'block' : 'none' }} />
              {scan && live && <div aria-hidden style={{ position: 'absolute', inset: '8% 14%', border: '2px dashed rgba(255,255,255,0.7)', borderRadius: 6, pointerEvents: 'none' }} />}
              {!live && <p style={{ color: '#ddd', padding: 24, textAlign: 'center', margin: 0 }}>{message || 'Starting the camera…'}</p>}
            </>
          )}
        </div>

        {review && scan && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 8 }}>
            <label><input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} /> Clean up page (white paper, dark writing)</label>
            {clean && <label><input type="checkbox" checked={colour} onChange={(e) => setColour(e.target.checked)} /> Keep colour</label>}
            {review.page && <label><input type="checkbox" checked={wholePhoto} onChange={(e) => setWholePhoto(e.target.checked)} /> Use the whole photo</label>}
            {!review.page && <small style={{ color: 'var(--text-secondary)' }}>No sheet edge found, so the whole photo is kept. Crop it afterwards if needed.</small>}
            {shownPage && <small style={{ color: 'var(--text-secondary)' }}>Cut to the sheet of paper.</small>}
          </div>
        )}

        {!replacing && (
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

        <input ref={fileInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void fromFile(f); }} />

        <footer style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
          {review ? (
            <>
              <button type="button" onClick={() => { setLive(false); setReview(null); }}><RotateCcw size={14} aria-hidden /> Retake</button>
              {replacing ? <button type="button" className="kw-primary" onClick={keep}>Replace picture</button> : (
                <>
                  <button type="button" onClick={keep}>Keep and take another</button>
                  <button type="button" className="kw-primary" onClick={() => insertAll(result)}>Insert {shots.length ? `${shots.length + 1} ${scan ? 'pages' : 'photos'}` : ''}</button>
                </>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={() => fileInput.current?.click()} style={{ marginRight: 'auto' }}>Take with device camera</button>
              {shots.length > 0 && <button type="button" onClick={() => insertAll()}>Insert {shots.length} {scan ? (shots.length === 1 ? 'page' : 'pages') : (shots.length === 1 ? 'photo' : 'photos')}</button>}
              <button type="button" className="kw-primary" disabled={!live} onClick={() => video.current && take(video.current)} aria-keyshortcuts="Space"><Camera size={15} aria-hidden /> {scan ? 'Scan' : 'Take photo'}</button>
            </>
          )}
        </footer>
      </section>
    </div>,
    document.body,
  );
}
