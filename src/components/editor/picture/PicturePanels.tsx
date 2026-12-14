/**
 * The picture dialogs, as in Word: Wrap Text, Border, Alt Text and Size, and
 * Caption. Opened from the Picture Format tab, the picture's own toolbar and
 * its right-click menu.
 */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, type NodeKey } from 'lexical';
import { useEffect, useState } from 'react';
import { Shell } from '../dialogShell';
import { $isImageNode, type ImageNode } from '../nodes/ImageNode';
import { OPEN_IMAGE_PANEL_EVENT, type ImagePanel } from '../nodes/imagePanelEvent';
import { pictureSize } from './pictureSelection';
import { WRAP_LABELS, type ImageHAlign, type ImageWrap } from '../nodes/imageLayout';

type Open = { key: NodeKey; panel: Exclude<ImagePanel, 'crop'> };

const field: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '6px 8px', borderRadius: 6, fontSize: 13,
  border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)',
};
const button = (primary = false): React.CSSProperties => ({
  padding: '6px 14px', borderRadius: 6, cursor: 'pointer', fontSize: 13,
  border: primary ? 'none' : '1px solid var(--border-color)',
  background: primary ? 'var(--brand-primary)' : 'transparent', color: primary ? '#fff' : 'var(--text-primary)',
});

const WRAP_CHOICES: { label: string; wrap: ImageWrap; align: ImageHAlign }[] = [
  { label: WRAP_LABELS.inline, wrap: 'inline', align: 'left' },
  { label: 'Square, on the left', wrap: 'square', align: 'left' },
  { label: 'Square, on the right', wrap: 'square', align: 'right' },
  { label: 'Top and bottom, left', wrap: 'topBottom', align: 'left' },
  { label: 'Top and bottom, centred', wrap: 'topBottom', align: 'center' },
  { label: 'Top and bottom, right', wrap: 'topBottom', align: 'right' },
  { label: WRAP_LABELS.behind, wrap: 'behind', align: 'left' },
  { label: WRAP_LABELS.front, wrap: 'front', align: 'left' },
];

const BORDER_WIDTHS = [0, 1, 2, 3, 4, 6];
const BORDER_COLOURS = ['#000000', '#595959', '#ffffff', '#1f4e79', '#2e75b6', '#c00000', '#548235', '#bf8f00'];

export function PicturePanels() {
  const [editor] = useLexicalComposerContext();
  const [open, setOpen] = useState<Open | null>(null);

  useEffect(() => {
    const onPanel = (e: Event) => {
      const { key, panel } = (e as CustomEvent<{ key: NodeKey; panel: ImagePanel }>).detail;
      if (panel !== 'crop') setOpen({ key, panel });
    };
    window.addEventListener(OPEN_IMAGE_PANEL_EVENT, onPanel);
    return () => window.removeEventListener(OPEN_IMAGE_PANEL_EVENT, onPanel);
  }, []);

  if (!open) return null;
  const read = <T,>(fn: (n: ImageNode) => T): T | null =>
    editor.read(() => { const n = $getNodeByKey(open.key); return $isImageNode(n) ? fn(n) : null; });
  const update = (fn: (n: ImageNode) => void) =>
    editor.update(() => { const n = $getNodeByKey(open.key); if ($isImageNode(n)) fn(n); });
  const close = () => setOpen(null);
  const info = read((n) => ({
    layout: n.getLayout(), border: n.getBorder(), alt: n.getAltText(), decorative: n.isDecorative(),
    caption: n.getCaption(),
  }));
  if (!info) return null;

  switch (open.panel) {
    case 'wrap':
      return (
        <Shell title="Wrap Text" onClose={close} width={320}>
          <div role="radiogroup" aria-label="Wrap text" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {WRAP_CHOICES.map((c) => {
              const on = info.layout.wrap === c.wrap && (c.wrap === 'inline' || c.wrap === 'behind' || c.wrap === 'front' || info.layout.align === c.align);
              return (
                <button key={c.label} type="button" role="radio" aria-checked={on}
                  onClick={() => { update((n) => n.setLayout({ wrap: c.wrap, align: c.align })); close(); }}
                  style={{ ...button(on), textAlign: 'left' }}>
                  {c.label}
                </button>
              );
            })}
          </div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
            Behind or in front of text: drag the picture’s Move handle to place it.
          </p>
        </Shell>
      );
    case 'border':
      return <BorderDialog key={open.key} initial={info.border} onClose={close} onApply={(b) => { update((n) => n.setBorder(b)); close(); }} />;
    case 'caption':
      return <CaptionDialog key={open.key} initial={info.caption} onClose={close} onApply={(c) => { update((n) => n.setCaption(c)); close(); }} />;
    default: {
      const size = pictureSize(editor, open.key);
      return (
        <AltTextDialog key={open.key} alt={info.alt} decorative={info.decorative}
          width={Math.round(size?.width ?? 0)}
          height={Math.round(size?.height ?? 0)}
          onClose={close}
          onApply={(alt, decorative, w, h) => {
            update((n) => {
              n.setAltText(alt, decorative);
              // Only a size the person could see and change is saved (a picture with no size keeps fitting the page).
              if (size && (w !== Math.round(size.width) || h !== Math.round(size.height))) n.setDimensions(w, h);
            });
            close();
          }} />
      );
    }
  }
}

function BorderDialog({ initial, onApply, onClose }: { initial: { width: number; color: string } | null; onApply: (b: { width: number; color: string } | null) => void; onClose: () => void }) {
  const [width, setWidth] = useState(initial?.width ?? 1);
  const [color, setColor] = useState(initial?.color ?? '#000000');
  return (
    <Shell title="Picture Border" onClose={onClose} width={340}>
      <div>Weight</div>
      <div style={{ display: 'flex', gap: 4 }}>
        {BORDER_WIDTHS.map((w) => (
          <button key={w} type="button" aria-pressed={width === w} onClick={() => setWidth(w)} style={{ ...button(width === w), flex: 1, padding: '4px 0' }}>
            {w ? `${w} px` : 'None'}
          </button>
        ))}
      </div>
      <div>Colour</div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {BORDER_COLOURS.map((c) => (
          <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={color === c} onClick={() => setColor(c)}
            style={{ width: 22, height: 22, borderRadius: 4, cursor: 'pointer', background: c, border: color === c ? '2px solid var(--brand-primary)' : '1px solid #888' }} />
        ))}
        <input type="color" aria-label="Other colour" value={color} onChange={(e) => setColor(e.target.value)} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" style={button()} onClick={onClose}>Cancel</button>
        <button type="button" style={button(true)} onClick={() => onApply(width ? { width, color } : null)}>OK</button>
      </div>
    </Shell>
  );
}

function CaptionDialog({ initial, onApply, onClose }: { initial: string; onApply: (caption: string) => void; onClose: () => void }) {
  const [text, setText] = useState(initial);
  return (
    <Shell title="Caption" onClose={onClose} width={380}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Caption (shown as “Figure N: …”)
        <input autoFocus style={field} value={text} maxLength={500} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') onApply(text); }} />
      </label>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        {initial && <button type="button" style={{ ...button(), marginRight: 'auto' }} onClick={() => onApply('')}>Remove caption</button>}
        <button type="button" style={button()} onClick={onClose}>Cancel</button>
        <button type="button" style={button(true)} onClick={() => onApply(text)}>OK</button>
      </div>
    </Shell>
  );
}

function AltTextDialog({ alt, decorative, width, height, onApply, onClose }: {
  alt: string; decorative: boolean; width: number; height: number;
  onApply: (alt: string, decorative: boolean, width: number, height: number) => void; onClose: () => void;
}) {
  const [text, setText] = useState(alt);
  const [deco, setDeco] = useState(decorative);
  const [w, setW] = useState(width);
  const [h, setH] = useState(height);
  const [lock, setLock] = useState(true);
  const ratio = width && height ? width / height : 0;
  return (
    <Shell title="Alt Text and Size" onClose={onClose} width={400}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Alt text (read aloud by screen readers)
        <textarea style={{ ...field, minHeight: 64 }} value={text} disabled={deco} maxLength={1000} onChange={(e) => setText(e.target.value)} />
      </label>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input type="checkbox" checked={deco} onChange={(e) => setDeco(e.target.checked)} /> Mark as decorative
      </label>
      {width > 0 && height > 0 && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <label style={{ flex: 1 }}>Width (px)
            <input type="number" min={8} max={2000} style={field} value={w}
              onChange={(e) => { const v = Math.max(0, Number(e.target.value) || 0); setW(v); if (lock && ratio) setH(Math.round(v / ratio)); }} />
          </label>
          <label style={{ flex: 1 }}>Height (px)
            <input type="number" min={8} max={2000} style={field} value={h}
              onChange={(e) => { const v = Math.max(0, Number(e.target.value) || 0); setH(v); if (lock && ratio) setW(Math.round(v * ratio)); }} />
          </label>
          <label style={{ display: 'flex', gap: 4, alignItems: 'center', paddingBottom: 6 }}>
            <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> Keep shape
          </label>
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" style={button()} onClick={onClose}>Cancel</button>
        <button type="button" style={button(true)} onClick={() => onApply(deco ? '' : text.trim(), deco, Math.min(2000, Math.max(8, w || width)), Math.min(2000, Math.max(8, h || height)))}>OK</button>
      </div>
    </Shell>
  );
}
