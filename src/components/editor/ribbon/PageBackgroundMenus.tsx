/** Layout ▸ Page Background: page colour, page borders and watermark, as on Word's Design tab. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Droplet, Square, Stamp } from 'lucide-react';
import type { PageBorder, PageSetup, Watermark } from '../../../lib/pageSetup';
import { prepareImageFile } from '../../../lib/imageProcessing';
import styles from '../../layout/MainLayout.module.css';

const PAGE_COLORS = [
  '#FFFFFF', '#F2F2F2', '#FFF2CC', '#FCE4D6', '#FBE5F0', '#E2EFDA', '#DDEBF7', '#E7E6F7', '#EDEDED', '#FFFDE7',
];
const WATERMARKS = ['CONFIDENTIAL', 'DRAFT', 'DO NOT COPY', 'SAMPLE', 'URGENT'];
const BORDER_WIDTHS = [0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];

const panelStyle: React.CSSProperties = {
  position: 'absolute', top: '100%', left: 0, zIndex: 200, minWidth: 220, padding: 10,
  background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8,
  boxShadow: '0 4px 16px rgba(0,0,0,0.2)', color: 'var(--text-primary)', fontSize: 13,
  display: 'flex', flexDirection: 'column', gap: 8,
};
const itemStyle: React.CSSProperties = {
  display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4,
  background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13,
};
const fieldStyle: React.CSSProperties = {
  padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13,
};

export function Dropdown({ label, icon, children, active, small, title }: {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  /** A small inline button (icon, label and arrow on one line), as Word's Line Numbers and Hyphenation. */
  small?: boolean;
  title?: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Keep the panel on screen: shift it left when it would run off the right edge.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    el.style.left = '0px';
    const overflow = el.getBoundingClientRect().right - (window.innerWidth - 8);
    if (overflow > 0) el.style.left = `${-overflow}px`;
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {small ? (
        <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-pressed={active} title={title}
          onClick={() => setOpen((o) => !o)}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 6px', border: 'none', borderRadius: 4, background: active || open ? 'var(--bg-hover)' : 'transparent', color: 'inherit', font: 'inherit', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          {icon}
          <span>{label}</span>
          <ChevronDown size={10} aria-hidden />
        </button>
      ) : (
        <button type="button" className={styles.largeToolBtn} aria-haspopup="dialog" aria-expanded={open} aria-pressed={active} title={title}
          onClick={() => setOpen((o) => !o)} style={{ border: 'none', background: active || open ? 'var(--bg-hover)' : 'transparent', color: 'inherit' }}>
          {icon}
          <span>{label} <ChevronDown size={10} /></span>
        </button>
      )}
      {open && <div ref={panel} role="dialog" aria-label={label} style={panelStyle}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

/** A picture blended with white so text over it stays readable (Word's "Washout"). */
async function washOut(src: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 0.3;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function PageBackgroundMenus({ pageSetup, onChange }: { pageSetup: PageSetup; onChange: (patch: Partial<PageSetup>) => void }) {
  const [watermarkText, setWatermarkText] = useState(pageSetup.watermark?.text ?? '');
  const [watermarkError, setWatermarkError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const border: PageBorder = pageSetup.pageBorder ?? { style: 'single', width: 1, color: '#000000' };
  const setWatermark = (w: Watermark | undefined) => onChange({ watermark: w });

  return (
    <>
      <Dropdown label="Page Color" icon={<Droplet size={24} />} active={Boolean(pageSetup.pageColor)}>
        {(close) => (
          <>
            <div role="group" aria-label="Page colours" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 28px)', gap: 6 }}>
              {PAGE_COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Page colour ${c}`} title={c}
                  onClick={() => { onChange({ pageColor: c === '#FFFFFF' ? undefined : c }); close(); }}
                  style={{ width: 28, height: 28, borderRadius: 4, border: pageSetup.pageColor === c ? '2px solid var(--brand-primary)' : '1px solid var(--border-color)', background: c, cursor: 'pointer' }} />
              ))}
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              More colours
              <input type="color" aria-label="Custom page colour" value={pageSetup.pageColor ?? '#ffffff'} onChange={(e) => onChange({ pageColor: e.target.value })} />
            </label>
            <button type="button" style={itemStyle} onClick={() => { onChange({ pageColor: undefined }); close(); }}>No colour</button>
          </>
        )}
      </Dropdown>

      <Dropdown label="Page Borders" icon={<Square size={24} />} active={Boolean(pageSetup.pageBorder)}>
        {() => (
          <>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              Style
              <select aria-label="Page border style" value={pageSetup.pageBorder ? border.style : 'none'} style={fieldStyle}
                onChange={(e) => onChange({ pageBorder: e.target.value === 'none' ? undefined : { ...border, style: e.target.value as PageBorder['style'] } })}>
                <option value="none">None</option>
                <option value="single">Single line</option>
                <option value="double">Double line</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
              </select>
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              Width
              <select aria-label="Page border width" value={border.width} style={fieldStyle} disabled={!pageSetup.pageBorder}
                onChange={(e) => onChange({ pageBorder: { ...border, width: Number(e.target.value) } })}>
                {BORDER_WIDTHS.map((w) => <option key={w} value={w}>{w} pt</option>)}
              </select>
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              Colour
              <input type="color" aria-label="Page border colour" value={border.color} disabled={!pageSetup.pageBorder}
                onChange={(e) => onChange({ pageBorder: { ...border, color: e.target.value } })} />
            </label>
          </>
        )}
      </Dropdown>

      <Dropdown label="Watermark" icon={<Stamp size={24} />} active={Boolean(pageSetup.watermark)}>
        {(close) => (
          <>
            {WATERMARKS.map((w) => (
              <button key={w} type="button" style={itemStyle} onClick={() => { setWatermark({ text: w, layout: 'diagonal', color: '#c0c0c0' }); setWatermarkText(w); close(); }}>{w}</button>
            ))}
            <form style={{ display: 'flex', gap: 6 }} onSubmit={(e) => {
              e.preventDefault();
              const text = watermarkText.trim();
              if (!text) { setWatermarkError('Type the watermark text.'); return; }
              setWatermark({ text: text.slice(0, 40), layout: pageSetup.watermark?.layout ?? 'diagonal', color: pageSetup.watermark?.color ?? '#c0c0c0' });
              close();
            }}>
              <input aria-label="Watermark text" placeholder="Custom text" maxLength={40} value={watermarkText}
                onChange={(e) => { setWatermarkText(e.target.value); setWatermarkError(null); }} style={{ ...fieldStyle, flex: 1, minWidth: 0 }} />
              <button type="submit" style={{ ...fieldStyle, cursor: 'pointer' }}>Set</button>
            </form>
            {pageSetup.watermark?.text && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select aria-label="Watermark layout" value={pageSetup.watermark.layout ?? 'diagonal'} style={fieldStyle}
                  onChange={(e) => setWatermark({ ...pageSetup.watermark, layout: e.target.value as Watermark['layout'] })}>
                  <option value="diagonal">Diagonal</option>
                  <option value="horizontal">Horizontal</option>
                </select>
                <input type="color" aria-label="Watermark colour" value={pageSetup.watermark.color ?? '#c0c0c0'}
                  onChange={(e) => setWatermark({ ...pageSetup.watermark, color: e.target.value })} />
              </div>
            )}
            <button type="button" style={itemStyle} onClick={() => fileInput.current?.click()}>Picture watermark…</button>
            {watermarkError && <p role="alert" style={{ margin: 0, color: 'var(--accent-error, #dc2626)' }}>{watermarkError}</p>}
            <button type="button" style={itemStyle} onClick={() => { setWatermark(undefined); close(); }}>Remove watermark</button>
            <input ref={fileInput} type="file" accept="image/*" style={{ display: 'none' }} onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                const prepared = await prepareImageFile(file);
                setWatermark({ image: await washOut(prepared.src) });
                close();
              } catch (err) {
                setWatermarkError(err instanceof Error ? err.message : 'That picture couldn’t be used.');
              }
            }} />
          </>
        )}
      </Dropdown>
    </>
  );
}
