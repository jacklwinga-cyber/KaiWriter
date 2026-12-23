import { $getNodeByKey, type LexicalEditor, type NodeKey } from 'lexical';
import { $isImageNode } from './ImageNode';
import { borderSignature, cropToShape, type PictureShape } from '../../../lib/pictureShape';
import { showEditorNotice } from '../editorNotice';

/** Crop to Shape (or back to the plain rectangle with `null`). One undo step. */
export async function applyPictureShape(editor: LexicalEditor, key: NodeKey, kind: PictureShape | null): Promise<void> {
  const info = editor.getEditorState().read(() => {
    const node = $getNodeByKey(key);
    if (!$isImageNode(node)) return null;
    const shape = node.getShape();
    const w = node.getLatest().__width;
    return { source: shape?.source ?? node.getSrc(), border: node.getBorder(), width: typeof w === 'number' ? w : undefined, current: shape?.kind ?? null };
  });
  if (!info) return;
  if (!kind) {
    if (info.current) editor.update(() => { const node = $getNodeByKey(key); if ($isImageNode(node)) node.clearShape(); });
    return;
  }
  let src: string;
  try {
    src = await cropToShape(info.source, kind, info.border, info.width);
  } catch {
    showEditorNotice('This picture couldn’t be cropped to a shape. Try Change Picture and insert it again.');
    return;
  }
  editor.update(() => {
    const node = $getNodeByKey(key);
    if ($isImageNode(node)) node.setShape({ kind, source: info.source, border: borderSignature(info.border) }, src);
  });
}
