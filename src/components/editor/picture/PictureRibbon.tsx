/**
 * The Picture Format tab, shown while a picture is selected (as in Word):
 * wrap text, rotate and flip, crop, border, alt text and size, caption and delete.
 */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey } from 'lexical';
import {
  Crop, FlipHorizontal2, FlipVertical2, MessageSquareText, RotateCcw, RotateCw, Square, Trash2, Type, Undo2, WrapText, Pencil,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import styles from '../../layout/MainLayout.module.css';
import { $isImageNode, type ImageNode } from '../nodes/ImageNode';
import { rotate } from '../nodes/imageLayout';
import { openImagePanel } from '../nodes/imagePanelEvent';
import { OPEN_DRAWING_DIALOG_COMMAND } from '../insert/drawingCommands';
import { pictureSize, usePictureSelection } from './pictureSelection';

const icon = { size: 24, style: { color: 'var(--accent-primary)' } } as const;
const large: React.CSSProperties = { border: 'none', background: 'transparent', color: 'inherit' };
const pressed: React.CSSProperties = { background: 'var(--accent-light)', boxShadow: 'inset 0 0 0 1px var(--accent-primary)', borderRadius: 6 };

export function PictureRibbon() {
  const [editor] = useLexicalComposerContext();
  const [, key] = usePictureSelection(editor);
  const [, setVersion] = useState(0);
  // Braces matter: Lexical treats a listener's return value as a cleanup function.
  useEffect(() => editor.registerUpdateListener(() => { setVersion((v) => v + 1); }), [editor]);

  const info = key ? editor.read(() => {
    const n = $getNodeByKey(key);
    return $isImageNode(n)
      ? { drawing: n.getDrawing()?.kind ?? null, caption: n.getCaption(), border: Boolean(n.getBorder()), turned: Boolean(n.getRotation() || n.getFlip().flipH || n.getFlip().flipV || n.getBorder()) }
      : null;
  }) : null;

  if (!key || !info) {
    return <div className={styles.ribbonToolbar}><span style={{ padding: '0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>Select a picture to format it.</span></div>;
  }
  const update = (fn: (n: ImageNode) => void) => editor.update(() => { const n = $getNodeByKey(key); if ($isImageNode(n)) fn(n); });
  /** Turning needs a fixed size, so the page can make room for the turned picture. */
  const turn = (by: 90 | -90) => {
    const size = pictureSize(editor, key);
    update((n) => {
      const d = n.getDimensions();
      if (size && (typeof d.width !== 'number' || typeof d.height !== 'number' || !d.width || !d.height)) n.setDimensions(size.width, size.height);
      n.setRotation(rotate(n.getRotation(), by));
    });
  };
  const btn = (label: string, glyph: React.ReactNode, run: () => void, on?: boolean, title?: string) => (
    <button type="button" className={styles.largeToolBtn} onClick={run} aria-pressed={on} title={title ?? label}
      style={{ ...large, ...(on ? pressed : {}) }}>
      {glyph}<span>{label}</span>
    </button>
  );

  return (
    <div className={`${styles.ribbonToolbar} ${styles.denseRibbon}`} style={{ flex: '1 1 auto', overflow: 'visible' }}>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Adjust">
        {info.drawing
          ? btn(info.drawing === 'chart' ? 'Edit Data' : 'Format Shape', <Pencil {...icon} />, () => editor.dispatchCommand(OPEN_DRAWING_DIALOG_COMMAND, key))
          : btn('Crop', <Crop {...icon} />, () => openImagePanel(key, 'crop'), false, 'Crop: drag over the part of the picture to keep')}
        {btn('Reset Picture', <Undo2 {...icon} />, () => update((n) => { n.clearShape(); n.setRotation(0); n.setFlip(false, false); n.setBorder(null); }), false, 'Remove shape, rotation, flips and border')}
      </div>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Picture Styles">
        {btn('Border', <Square {...icon} />, () => openImagePanel(key, 'border'), info.border, 'Picture border: weight and colour')}
      </div>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Accessibility">
        {btn('Alt Text', <Type {...icon} />, () => openImagePanel(key, 'picture'), false, 'Alt text and size')}
        {btn(info.caption ? 'Edit Caption' : 'Add Caption', <MessageSquareText {...icon} />, () => openImagePanel(key, 'caption'), Boolean(info.caption))}
      </div>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Arrange">
        {btn('Wrap Text', <WrapText {...icon} />, () => openImagePanel(key, 'wrap'))}
        {btn('Rotate Left', <RotateCcw {...icon} />, () => turn(-90), false, 'Rotate left 90°')}
        {btn('Rotate Right', <RotateCw {...icon} />, () => turn(90), false, 'Rotate right 90°')}
        {btn('Flip Horizontal', <FlipHorizontal2 {...icon} />, () => update((n) => n.setFlip(!n.getFlip().flipH, n.getFlip().flipV)))}
        {btn('Flip Vertical', <FlipVertical2 {...icon} />, () => update((n) => n.setFlip(n.getFlip().flipH, !n.getFlip().flipV)))}
      </div>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Delete" style={{ borderRight: 'none' }}>
        {btn('Delete', <Trash2 {...icon} />, () => editor.update(() => { $getNodeByKey(key)?.remove(); }), false, 'Delete picture')}
      </div>
    </div>
  );
}
