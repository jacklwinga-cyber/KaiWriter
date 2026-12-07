/**
 * The Picture Format tab, shown while a picture is selected (as in Word):
 * wrap text, crop, border, rotate and flip, caption, alt text and size, delete.
 * The same commands are on the picture's own toolbar and right-click menu.
 */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, type NodeKey } from 'lexical';
import { Crop, FlipHorizontal2, FlipVertical2, MessageSquareText, RotateCcw, RotateCw, Square, Trash2, WrapText, Type, Pencil } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { $isImageNode, type ImageNode } from '../nodes/ImageNode';
import { rotate } from '../nodes/imageLayout';
import { openImagePanel } from '../nodes/imagePanelEvent';
import { OPEN_DRAWING_DIALOG_COMMAND } from '../insert/drawingCommands';

export function PictureRibbon({ imageKey }: { imageKey: NodeKey | null }) {
  const [editor] = useLexicalComposerContext();
  const [, setVersion] = useState(0);
  // Braces matter: Lexical treats a listener's return value as a cleanup function.
  useEffect(() => editor.registerUpdateListener(() => { setVersion((v) => v + 1); }), [editor]);
  const info = imageKey ? editor.getEditorState().read(() => {
    const node = $getNodeByKey(imageKey);
    return $isImageNode(node) ? { drawing: node.getDrawing()?.kind ?? null, caption: Boolean(node.getCaption()) } : null;
  }) : null;

  if (!imageKey || !info) {
    return <div className={styles.ribbonToolbar}><span style={{ padding: '0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>Select a picture to format it.</span></div>;
  }
  const update = (fn: (n: ImageNode) => void) => editor.update(() => { const n = $getNodeByKey(imageKey); if ($isImageNode(n)) fn(n); });
  const btn = (label: string, icon: React.ReactNode, run: () => void, pressed?: boolean) => (
    <button type="button" className={styles.largeToolBtn} onClick={run} aria-pressed={pressed}>
      {icon}
      <span>{label}</span>
    </button>
  );
  return (
    <div className={styles.ribbonToolbar}>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Arrange">
        {btn('Wrap Text', <WrapText size={24} />, () => openImagePanel(imageKey, 'wrap'))}
        {btn('Rotate Left', <RotateCcw size={24} />, () => update((n) => n.setRotation(rotate(n.getRotation(), -90))))}
        {btn('Rotate Right', <RotateCw size={24} />, () => update((n) => n.setRotation(rotate(n.getRotation(), 90))))}
        {btn('Flip Horizontal', <FlipHorizontal2 size={24} />, () => update((n) => n.setFlip(!n.getFlip().flipH, n.getFlip().flipV)))}
        {btn('Flip Vertical', <FlipVertical2 size={24} />, () => update((n) => n.setFlip(n.getFlip().flipH, !n.getFlip().flipV)))}
      </div>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Picture styles and size">
        {info.drawing
          ? btn(info.drawing === 'chart' ? 'Edit Data' : 'Format Shape', <Pencil size={24} />, () => editor.dispatchCommand(OPEN_DRAWING_DIALOG_COMMAND, imageKey))
          : btn('Crop', <Crop size={24} />, () => openImagePanel(imageKey, 'crop'))}
        {btn('Border', <Square size={24} />, () => openImagePanel(imageKey, 'border'))}
        {btn('Alt Text and Size', <Type size={24} />, () => openImagePanel(imageKey, 'picture'))}
        {btn(info.caption ? 'Remove Caption' : 'Add Caption', <MessageSquareText size={24} />, () => update((n) => n.setCaption(n.getCaption() ? '' : 'Caption')), info.caption)}
      </div>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Delete" style={{ borderRight: 'none' }}>
        {btn('Delete', <Trash2 size={24} />, () => editor.update(() => $getNodeByKey(imageKey)?.remove()))}
      </div>
    </div>
  );
}
